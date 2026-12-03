import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import {
  BacMethod,
  BacStatus,
  CompletenessStatus,
  DegreeLevel,
  Role,
  ValidationStatus,
  YearStatus,
} from '@prisma/client';
import * as xlsx from 'xlsx';
import { PrismaService } from '../prisma/prisma.service.js';
import { ImportService } from './import.service.js';
import {
  assertCampaignMutable,
  lockAndAssertCampaignMutable,
  MUTABLE_CAMPAIGN_CONDITION,
} from '../common/campaign-rules.js';

export interface CohortImportResult {
  totalRows: number;
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  errors: { row: number; matricule?: string; reason: string }[];
}

@Injectable()
export class StudentsService implements OnModuleInit {
  private readonly logger = new Logger(StudentsService.name);
  private tableEnsured = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly importService: ImportService,
  ) {}

  async onModuleInit() {
    await this.ensureStudentCommentTable();
    await this.ensureImportBatchInfrastructure();
  }

  private async ensureImportBatchInfrastructure() {
    try {
      await this.prisma.$executeRawUnsafe(`
        ALTER TABLE IF EXISTS "Center" ADD COLUMN IF NOT EXISTS "level" TEXT;
      `);
      await this.prisma.$executeRawUnsafe(`
        ALTER TABLE IF EXISTS "Student" ADD COLUMN IF NOT EXISTS "uploadedById" INTEGER;
      `);
      await this.prisma.$executeRawUnsafe(`
        ALTER TABLE IF EXISTS "Student" ADD COLUMN IF NOT EXISTS "importBatchId" TEXT;
      `);
      // Foreign students support
      await this.prisma.$executeRawUnsafe(`
        ALTER TABLE IF EXISTS "Student" ADD COLUMN IF NOT EXISTS "isForeign" BOOLEAN NOT NULL DEFAULT false;
      `);
      await this.prisma.$executeRawUnsafe(`
        ALTER TABLE IF EXISTS "DocumentType" ADD COLUMN IF NOT EXISTS "isForeignOnly" BOOLEAN NOT NULL DEFAULT false;
      `);
      await this.prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS "Student_academicYearId_isForeign_idx" ON "Student"("academicYearId", "isForeign");
      `);
      await this.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "ImportBatch" (
          "id" TEXT PRIMARY KEY,
          "centerId" INTEGER NOT NULL REFERENCES "Center"("id") ON DELETE CASCADE,
          "academicYearId" INTEGER NOT NULL REFERENCES "AcademicYear"("id") ON DELETE CASCADE,
          "level" TEXT NOT NULL DEFAULT 'L3',
          "filename" TEXT NOT NULL,
          "totalRows" INTEGER NOT NULL DEFAULT 0,
          "importedCount" INTEGER NOT NULL DEFAULT 0,
          "updatedCount" INTEGER NOT NULL DEFAULT 0,
          "skippedCount" INTEGER NOT NULL DEFAULT 0,
          "uploadedById" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);
      await this.prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS "ImportBatch_centerId_idx" ON "ImportBatch"("centerId");
      `);
      await this.prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS "ImportBatch_academicYearId_idx" ON "ImportBatch"("academicYearId");
      `);
    } catch (err: any) {
      this.logger.warn(`Initialisation infrastructure ImportBatch: ${err?.message || err}`);
    }
  }

  private async ensureStudentCommentTable() {
    if (this.tableEnsured) return;
    try {
      await this.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "StudentComment" (
          "id" SERIAL PRIMARY KEY,
          "content" TEXT NOT NULL,
          "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
          "studentId" INTEGER NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "StudentComment_userId_studentId_key" UNIQUE ("userId", "studentId")
        );
      `);
      await this.prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS "StudentComment_userId_idx" ON "StudentComment"("userId");
      `);
      await this.prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS "StudentComment_studentId_idx" ON "StudentComment"("studentId");
      `);
      this.tableEnsured = true;
      this.logger.log('Table StudentComment synchronisée avec succès.');
    } catch (err: any) {
      this.logger.warn(`Initialisation table StudentComment: ${err?.message || err}`);
    }
  }

  /**
   * Imports graduating students from regional center Excel file.
   * Delegates to ImportService which strictly enforces national Excel row filtering by Center and Degree Level.
   */
  async importCohortFromExcel(
    centerId: number,
    academicYearId: number,
    fileBuffer: Buffer,
    userId: number,
    userRole?: Role,
    targetLevel?: DegreeLevel,
  ): Promise<CohortImportResult> {
    return this.importService.importCohortFromExcel(
      centerId,
      academicYearId,
      fileBuffer,
      userId,
      userRole,
      targetLevel,
    );
  }

  /**
   * Helper to list students with strict center and level filtering.
   * Regional roles (CENTER_LICENCE, CENTER_MASTER) are strictly isolated to their degree and center.
   * Central roles (CENTRAL_ADMIN, CENTRAL_AUDITOR) retain full national access across both L3 and M2.
   * SUB_AUDITOR is strictly restricted to their assigned AuditorScope records.
   */
  async findStudents(params: {
    centerId?: number;
    academicYearId?: number;
    level?: DegreeLevel;
    completenessStatus?: CompletenessStatus;
    validationStatus?: ValidationStatus | string;
    specialty?: string;
    search?: string;
    skip?: number;
    take?: number;
    userRole?: Role;
    userCenterId?: number;
    userId?: number;
    auditedById?: number;
    subAuditorId?: number;
    nationality?: 'FOREIGN' | 'ALGERIAN' | string;
  }) {
    const {
      centerId,
      academicYearId,
      level,
      completenessStatus,
      validationStatus,
      specialty,
      search,
      skip = 0,
      take = 50,
      userRole,
      userCenterId,
      userId,
      auditedById,
      subAuditorId,
      nationality,
    } = params;

    let enforcedLevel = level;
    let enforcedCenterId = centerId;
    let subAuditorScopeConditions: { centerId: number; level: DegreeLevel }[] | null = null;

    // Strict degree level & center enforcement in service layer
    if (userRole === Role.CENTER_LICENCE) {
      if (level && level !== DegreeLevel.L3) {
        throw new ForbiddenException(
          'Accès refusé : votre compte est restreint au cycle Licence (L3). Vous ne pouvez pas accéder aux étudiants du cycle Master (M2).',
        );
      }
      if (centerId && userCenterId && centerId !== userCenterId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez consulter que les étudiants de votre centre régional.',
        );
      }
      enforcedLevel = DegreeLevel.L3;
      enforcedCenterId = userCenterId ?? centerId;
    } else if (userRole === Role.CENTER_MASTER) {
      if (level && level !== DegreeLevel.M2) {
        throw new ForbiddenException(
          'Accès refusé : votre compte est restreint au cycle Master (M2). Vous ne pouvez pas accéder aux étudiants du cycle Licence (L3).',
        );
      }
      if (centerId && userCenterId && centerId !== userCenterId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez consulter que les étudiants de votre centre régional.',
        );
      }
      enforcedLevel = DegreeLevel.M2;
      enforcedCenterId = userCenterId ?? centerId;
    } else if (userRole === Role.SUPER_OPERATOR) {
      if (centerId && userCenterId && centerId !== userCenterId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez consulter que les étudiants de votre centre régional.',
        );
      }
      enforcedCenterId = userCenterId ?? centerId;
      enforcedLevel = level;
    } else if (userRole === Role.SUB_AUDITOR && userId) {
      const userScopes = await this.prisma.auditorScope.findMany({
        where: { userId },
      });

      if (!userScopes || userScopes.length === 0) {
        return { total: 0, skip, take, students: [] };
      }

      if (centerId && level) {
        const allowed = userScopes.some(
          (s) => s.centerId === centerId && s.level === level,
        );
        if (!allowed) {
          throw new ForbiddenException(
            "Accès refusé : ce centre régional et ce cycle ne font pas partie de votre périmètre d'audit assigné.",
          );
        }
        enforcedCenterId = centerId;
        enforcedLevel = level;
      } else if (centerId) {
        const matching = userScopes.filter((s) => s.centerId === centerId);
        if (matching.length === 0) {
          throw new ForbiddenException(
            "Accès refusé : ce centre ne fait pas partie de votre périmètre d'audit assigné.",
          );
        }
        enforcedCenterId = centerId;
      } else if (level) {
        const matching = userScopes.filter((s) => s.level === level);
        if (matching.length === 0) {
          throw new ForbiddenException(
            "Accès refusé : ce cycle ne fait pas partie de votre périmètre d'audit assigné.",
          );
        }
        enforcedLevel = level;
      } else {
        subAuditorScopeConditions = userScopes.map((s) => ({
          centerId: s.centerId,
          level: s.level,
        }));
      }
    } else if (subAuditorId) {
      // Superuser filtering to a specific sub-auditor's assigned scope
      const subScopes = await this.prisma.auditorScope.findMany({
        where: { userId: subAuditorId },
      });
      if (!subScopes || subScopes.length === 0) {
        return { total: 0, skip, take, students: [] };
      }
      let matchingScopes = subScopes;
      if (enforcedCenterId) {
        matchingScopes = matchingScopes.filter((s) => s.centerId === enforcedCenterId);
      }
      if (enforcedLevel) {
        matchingScopes = matchingScopes.filter((s) => s.level === enforcedLevel);
      }
      if (matchingScopes.length === 0) {
        return { total: 0, skip, take, students: [] };
      }
      subAuditorScopeConditions = matchingScopes.map((s) => ({
        centerId: s.centerId,
        level: s.level,
      }));
    }

    const where: any = {};
    if (enforcedCenterId && !subAuditorId) where.centerId = enforcedCenterId;
    if (academicYearId) {
      where.academicYearId = academicYearId;
    } else {
      where.academicYear = { isCurrent: true };
    }
    if (enforcedLevel && !subAuditorId) where.level = enforcedLevel;
    if (completenessStatus) where.completenessStatus = completenessStatus;
    if (validationStatus) {
      if (validationStatus === 'CORRECTION_REQUIRED' || validationStatus === 'TO_CORRECT') {
        where.validationStatus = {
          in: [ValidationStatus.REJECTED, ValidationStatus.REVISION_REQUIRED],
        };
      } else if (typeof validationStatus === 'string' && validationStatus.includes(',')) {
        where.validationStatus = {
          in: validationStatus.split(',') as ValidationStatus[],
        };
      } else {
        where.validationStatus = validationStatus as ValidationStatus;
      }
    }

    if (auditedById) {
      where.auditedById = auditedById;
    }

    if (nationality === 'FOREIGN') {
      where.isForeign = true;
    } else if (nationality === 'ALGERIAN') {
      where.isForeign = false;
    }

    if (specialty && specialty !== 'ALL') {
      where.specialty = { equals: specialty, mode: 'insensitive' };
    }

    if (subAuditorScopeConditions) {
      where.OR = subAuditorScopeConditions;
    }

    if (search) {
      const searchConditions = [
        { matricule: { contains: search, mode: 'insensitive' } },
        { matBac: { contains: search, mode: 'insensitive' } },
        { lastNameFr: { contains: search, mode: 'insensitive' } },
        { firstNameFr: { contains: search, mode: 'insensitive' } },
        { lastNameAr: { contains: search } },
        { firstNameAr: { contains: search } },
      ];

      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchConditions }];
        delete where.OR;
      } else {
        where.OR = searchConditions;
      }
    }

    const [total, students] = await Promise.all([
      this.prisma.student.count({ where }),
      this.prisma.student.findMany({
        where,
        skip,
        take,
        orderBy: [{ lastNameFr: 'asc' }, { firstNameFr: 'asc' }],
        include: {
          center: {
            select: { id: true, code: true, nameFr: true, nameAr: true },
          },
          academicYear: {
            select: { id: true, label: true, isCurrent: true },
          },
          auditedBy: {
            select: { id: true, username: true, fullName: true, role: true },
          },
        },
      }),
    ]);

    return { total, skip, take, students };
  }

  /**
   * Retrieves summary statistics for students with strict regional and degree level isolation.
   */
  async getStudentStats(params: {
    centerId?: number;
    academicYearId?: number;
    level?: DegreeLevel;
    userRole?: Role;
    userCenterId?: number;
    userId?: number;
  }) {
    const { centerId, academicYearId, level, userRole, userCenterId, userId } = params;

    let enforcedLevel = level;
    let enforcedCenterId = centerId;
    let subAuditorScopeConditions: { centerId: number; level: DegreeLevel }[] | null = null;

    if (userRole === Role.CENTER_LICENCE) {
      if (level && level !== DegreeLevel.L3) {
        throw new ForbiddenException(
          'Accès refusé : votre compte est restreint aux statistiques du cycle Licence (L3).',
        );
      }
      if (centerId && userCenterId && centerId !== userCenterId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez pas accéder aux statistiques d’un autre centre régional.',
        );
      }
      enforcedLevel = DegreeLevel.L3;
      enforcedCenterId = userCenterId ?? centerId;
    } else if (userRole === Role.CENTER_MASTER) {
      if (level && level !== DegreeLevel.M2) {
        throw new ForbiddenException(
          'Accès refusé : votre compte est restreint aux statistiques du cycle Master (M2).',
        );
      }
      if (centerId && userCenterId && centerId !== userCenterId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez pas accéder aux statistiques d’un autre centre régional.',
        );
      }
      enforcedLevel = DegreeLevel.M2;
      enforcedCenterId = userCenterId ?? centerId;
    } else if (userRole === Role.SUPER_OPERATOR) {
      if (centerId && userCenterId && centerId !== userCenterId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez consulter que les étudiants de votre centre régional.',
        );
      }
      enforcedCenterId = userCenterId ?? centerId;
      enforcedLevel = level;
    } else if (userRole === Role.SUB_AUDITOR && userId) {
      const userScopes = await this.prisma.auditorScope.findMany({
        where: { userId },
      });
      if (!userScopes || userScopes.length === 0) {
        return {
          total: 0,
          level: level || 'ALL',
          centerId: centerId || 'ALL',
          byCompleteness: { RED: 0, GREY: 0, GREEN: 0 },
          byValidation: {
            NOT_READY: 0,
            PENDING_AUDIT: 0,
            VALIDATED: 0,
            REJECTED: 0,
            REVISION_REQUIRED: 0,
          },
        };
      }
      subAuditorScopeConditions = userScopes.map((s) => ({
        centerId: s.centerId,
        level: s.level,
      }));
    }

    const where: any = {};
    if (enforcedCenterId) where.centerId = enforcedCenterId;
    if (academicYearId) {
      where.academicYearId = academicYearId;
    } else {
      where.academicYear = { isCurrent: true };
    }
    if (enforcedLevel) where.level = enforcedLevel;
    if (subAuditorScopeConditions) {
      where.OR = subAuditorScopeConditions;
    }

    const [
      total,
      redCount,
      greyCount,
      greenCount,
      notReadyCount,
      pendingAuditCount,
      validatedCount,
      rejectedCount,
      revisionCount,
    ] = await Promise.all([
      this.prisma.student.count({ where }),
      this.prisma.student.count({ where: { ...where, completenessStatus: CompletenessStatus.RED } }),
      this.prisma.student.count({ where: { ...where, completenessStatus: CompletenessStatus.GREY } }),
      this.prisma.student.count({ where: { ...where, completenessStatus: CompletenessStatus.GREEN } }),
      this.prisma.student.count({ where: { ...where, validationStatus: ValidationStatus.NOT_READY } }),
      this.prisma.student.count({ where: { ...where, validationStatus: ValidationStatus.PENDING_AUDIT } }),
      this.prisma.student.count({ where: { ...where, validationStatus: ValidationStatus.VALIDATED } }),
      this.prisma.student.count({ where: { ...where, validationStatus: ValidationStatus.REJECTED } }),
      this.prisma.student.count({ where: { ...where, validationStatus: ValidationStatus.REVISION_REQUIRED } }),
    ]);

    return {
      total,
      level: enforcedLevel || 'ALL',
      centerId: enforcedCenterId || 'ALL',
      byCompleteness: {
        RED: redCount,
        GREY: greyCount,
        GREEN: greenCount,
      },
      byValidation: {
        NOT_READY: notReadyCount,
        PENDING_AUDIT: pendingAuditCount,
        VALIDATED: validatedCount,
        REJECTED: rejectedCount,
        REVISION_REQUIRED: revisionCount,
      },
    };
  }

  /**
   * Retrieves single student by ID with strict ownership and degree-level validation.
   */
  async findStudentById(
    studentId: number,
    user: { id: number; role: Role; centerId?: number | null },
  ) {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      include: {
        center: {
          select: { id: true, code: true, nameFr: true, nameAr: true },
        },
        academicYear: {
          select: { id: true, label: true, isCurrent: true },
        },
        documents: {
          include: {
            documentType: true,
          },
          orderBy: [{ documentTypeId: 'asc' }, { version: 'desc' }],
        },
        auditedBy: {
          select: { id: true, username: true, fullName: true, role: true },
        },
        transfers: {
          include: {
            fromCenter: { select: { id: true, code: true, nameFr: true, nameAr: true } },
            toCenter: { select: { id: true, code: true, nameFr: true, nameAr: true } },
            initiatedBy: { select: { id: true, fullName: true, username: true, role: true } },
            approvedBy: { select: { id: true, fullName: true, username: true, role: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!student) {
      throw new NotFoundException(`Étudiant introuvable (ID: ${studentId}).`);
    }

    if (user.role === Role.CENTER_LICENCE) {
      if (student.centerId !== user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez consulter que les étudiants de votre centre régional.',
        );
      }
      if (student.level !== DegreeLevel.L3) {
        throw new ForbiddenException(
          'Accès refusé : votre compte est restreint aux dossiers de Licence (L3). Vous ne pouvez pas accéder aux étudiants de niveau Master (M2).',
        );
      }
    } else if (user.role === Role.CENTER_MASTER) {
      if (student.centerId !== user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez consulter que les étudiants de votre centre régional.',
        );
      }
      if (student.level !== DegreeLevel.M2) {
        throw new ForbiddenException(
          'Accès refusé : votre compte est restreint aux dossiers de Master (M2). Vous ne pouvez pas accéder aux étudiants de niveau Licence (L3).',
        );
      }
    } else if (user.role === Role.SUPER_OPERATOR) {
      if (student.centerId !== user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez consulter que les étudiants de votre centre régional.',
        );
      }
    } else if (user.role === Role.SUB_AUDITOR) {
      const scopes = await this.prisma.auditorScope.findMany({
        where: { userId: user.id },
      });
      const allowed = scopes.some(
        (s) => s.centerId === student.centerId && s.level === student.level,
      );
      if (!allowed) {
        throw new ForbiddenException(
          "Accès refusé : ce dossier étudiant n'est pas dans votre périmètre d'audit assigné.",
        );
      }
    }

    // Calculate dynamic document requirements for this specific student's level and specialty
    const allRequirements = await this.prisma.requirement.findMany({
      where: {
        academicYearId: student.academicYearId,
        level: student.level,
        specialty: { in: ['ALL', student.specialty] },
      },
      include: { documentType: true },
    });

    const effectiveRules = new Map<number, boolean>();
    for (const req of allRequirements) {
      if (req.specialty === 'ALL') {
        effectiveRules.set(req.documentTypeId, req.isRequired);
      }
    }
    for (const req of allRequirements) {
      if (req.specialty !== 'ALL') {
        effectiveRules.set(req.documentTypeId, req.isRequired);
      }
    }

    const allDocTypes = await this.prisma.documentType.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: 'asc' },
    });

    // ONLY include document types that have an applicable rule and are not exempted
    const dynamicRequirements = allDocTypes
      .filter((dt) => {
        // Must have an active requirement rule for this student
        if (!effectiveRules.has(dt.id)) return false;
        // If an exception set it to false (exempted / non-requis), do NOT include it
        const isRequired = effectiveRules.get(dt.id);
        if (isRequired === false) return false;
        // Domain rules: L3 students NEVER have a Licence Diploma or Master transcripts
        if (student.level === DegreeLevel.L3) {
          if (dt.code === 'LICENCE_DIPLOMA') return false;
          if (dt.code === 'TRANSCRIPT_M1' || dt.code === 'TRANSCRIPT_M2') return false;
        }
        // Foreign-only pieces apply to foreign students only
        if (dt.isForeignOnly && !student.isForeign) return false;
        return true;
      })
      .map((dt) => ({
        id: dt.id,
        code: dt.code,
        nameFr: dt.nameFr,
        nameAr: dt.nameAr,
        displayOrder: dt.displayOrder,
        isForeignOnly: dt.isForeignOnly,
        isRequired: Boolean(effectiveRules.get(dt.id)),
        hasUploaded: student.documents.some((d) => d.documentTypeId === dt.id && d.isCurrent),
      }));

    // Self-healing synchronization: if active requirement rules changed in settings, keep student completeness in sync
    const totalMandatory = dynamicRequirements.filter((r) => r.isRequired).length;
    const satisfiedMandatory = dynamicRequirements.filter((r) => r.isRequired && r.hasUploaded).length;
    let actualCompleteness = student.completenessStatus;
    if (totalMandatory > 0) {
      if (satisfiedMandatory === 0) {
        actualCompleteness = CompletenessStatus.RED;
      } else if (satisfiedMandatory < totalMandatory) {
        actualCompleteness = CompletenessStatus.GREY;
      } else {
        actualCompleteness = CompletenessStatus.GREEN;
      }
    }
    if (actualCompleteness !== student.completenessStatus) {
      // In-memory reflection only. Read operations must never mutate student records or campaigns in the database.
      student.completenessStatus = actualCompleteness;
    }

    return {
      ...student,
      dynamicRequirements,
    };
  }

  /**
   * Updates student information with strict degree-level and regional isolation.
   */
  async updateStudent(
    studentId: number,
    data: {
      nin?: string;
      matBac?: string;
      bacYear?: number;
      lastNameFr?: string;
      firstNameFr?: string;
      lastNameAr?: string;
      firstNameAr?: string;
      dob?: Date;
      specialty?: string;
      domainAr?: string;
      level?: DegreeLevel;
    },
    user: { id: number; role: Role; centerId?: number | null },
  ) {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      include: { academicYear: true },
    });

    if (!student) {
      throw new NotFoundException(`Étudiant introuvable (ID: ${studentId}).`);
    }

    // Digital Safe Enforce: Sealed / Archived campaigns are strictly immutable
    assertCampaignMutable(student.academicYear, `l'étudiant #${studentId}`);

    if (user.role === Role.CENTER_LICENCE) {
      if (student.centerId !== user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez pas modifier un étudiant d’un autre centre.',
        );
      }
      if (student.level !== DegreeLevel.L3) {
        throw new ForbiddenException(
          'Accès refusé : votre compte est restreint aux dossiers de Licence (L3). Vous ne pouvez pas modifier un dossier de niveau Master (M2).',
        );
      }
      if (data.level && data.level !== DegreeLevel.L3) {
        throw new ForbiddenException(
          'Accès refusé : impossible de modifier le niveau d’un étudiant vers Master (M2).',
        );
      }
    } else if (user.role === Role.CENTER_MASTER) {
      if (student.centerId !== user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez pas modifier un étudiant d’un autre centre.',
        );
      }
      if (student.level !== DegreeLevel.M2) {
        throw new ForbiddenException(
          'Accès refusé : votre compte est restreint aux dossiers de Master (M2). Vous ne pouvez pas modifier un dossier de niveau Licence (L3).',
        );
      }
      if (data.level && data.level !== DegreeLevel.M2) {
        throw new ForbiddenException(
          'Accès refusé : impossible de modifier le niveau d’un étudiant vers Licence (L3).',
        );
      }
    } else if (user.role === Role.SUPER_OPERATOR) {
      if (student.centerId !== user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez pas modifier un étudiant d’un autre centre.',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      // Coordinated PostgreSQL row-level lock (FOR SHARE) on AcademicYear
      await lockAndAssertCampaignMutable(tx, student.academicYearId, `l'étudiant #${studentId}`);

      const updateResult = await tx.student.updateMany({
        where: {
          id: studentId,
          academicYear: MUTABLE_CAMPAIGN_CONDITION,
        },
        data,
      });

      if (updateResult.count === 0) {
        throw new ForbiddenException(
          'Opération rejetée : la campagne académique de cet étudiant est scellée ou non modifiable (Coffre-fort numérique).',
        );
      }

      const updated = await tx.student.findUniqueOrThrow({
        where: { id: studentId },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          centerId: student.centerId,
          action: 'STUDENT_UPDATED',
          entityType: 'Student',
          entityId: String(studentId),
          metadata: {
            updatedFields: Object.keys(data),
            previousLevel: student.level,
          },
        },
      });

      return updated;
    });
  }

  /**
   * Resubmits a rejected or revision-required student dossier back to PENDING_AUDIT.
   * Strictly enforces regional center and degree-level isolation.
   * Keeps rejectionReason and rejectionComment intact for auditor historical reference.
   */
  async resubmitStudentDossier(
    studentId: number,
    user: { id: number; role: Role; centerId?: number | null },
  ) {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      include: { academicYear: true },
    });

    if (!student) {
      throw new NotFoundException(`Étudiant introuvable (ID: ${studentId}).`);
    }

    // Digital Safe Enforce: Sealed / Archived campaigns are strictly immutable
    assertCampaignMutable(student.academicYear, `l'étudiant #${studentId}`);

    if (user.role === Role.CENTER_LICENCE) {
      if (student.centerId !== user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez renvoyer que les dossiers de votre propre centre régional.',
        );
      }
      if (student.level !== DegreeLevel.L3) {
        throw new ForbiddenException(
          'Accès refusé : votre compte est restreint aux dossiers de Licence (L3).',
        );
      }
    } else if (user.role === Role.CENTER_MASTER) {
      if (student.centerId !== user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez renvoyer que les dossiers de votre propre centre régional.',
        );
      }
      if (student.level !== DegreeLevel.M2) {
        throw new ForbiddenException(
          'Accès refusé : votre compte est restreint aux dossiers de Master (M2).',
        );
      }
    } else if (user.role === Role.SUPER_OPERATOR) {
      if (student.centerId !== user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez renvoyer que les dossiers de votre propre centre régional.',
        );
      }
    }

    if (student.validationStatus === ValidationStatus.VALIDATED) {
      throw new BadRequestException('Ce dossier est déjà validé par le SDED.');
    }

    if (student.completenessStatus !== CompletenessStatus.GREEN) {
      throw new BadRequestException(
        "Le dossier n'est pas encore complet (statut vert requis avant de renvoyer à l'audit SDED).",
      );
    }

    const previousStatus = student.validationStatus;

    return this.prisma.$transaction(async (tx) => {
      // Coordinated PostgreSQL row-level lock (FOR SHARE) on AcademicYear
      await lockAndAssertCampaignMutable(tx, student.academicYearId, `l'étudiant #${studentId}`);

      const updateResult = await tx.student.updateMany({
        where: {
          id: studentId,
          academicYear: MUTABLE_CAMPAIGN_CONDITION,
        },
        data: {
          validationStatus: ValidationStatus.PENDING_AUDIT,
          updatedAt: new Date(),
          // Note: rejectionReason and rejectionComment are intentionally left intact!
        },
      });

      if (updateResult.count === 0) {
        throw new ForbiddenException(
          'Opération rejetée : la campagne académique de cet étudiant est scellée ou non modifiable (Coffre-fort numérique).',
        );
      }

      const updatedStudent = await tx.student.findUniqueOrThrow({
        where: { id: studentId },
        include: {
          center: true,
          academicYear: true,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          centerId: student.centerId,
          action: 'DOSSIER_RESUBMITTED',
          entityType: 'Student',
          entityId: String(studentId),
          metadata: {
            matricule: student.matricule,
            previousStatus,
            newStatus: ValidationStatus.PENDING_AUDIT,
            rejectionReason: student.rejectionReason,
          },
        },
      });

      return {
        message: 'Dossier renvoyé avec succès pour ré-audit SDED.',
        student: updatedStudent,
      };
    });
  }

  /**
   * Retrieves all contextual reminder comments created by the authenticated user.
   */
  async getUserComments(userId: number) {
    await this.ensureStudentCommentTable();
    try {
      const rows = await this.prisma.$queryRaw<any[]>`
        SELECT "studentId", "content", "updatedAt"
        FROM "StudentComment"
        WHERE "userId" = ${userId}
        ORDER BY "updatedAt" DESC
      `;
      return rows || [];
    } catch (err: any) {
      this.logger.error(`Erreur getUserComments: ${err?.message || err}`);
      return [];
    }
  }

  /**
   * Upserts a contextual reminder comment for a specific student and user.
   * Strictly enforces regional center and degree-level authorization.
   */
  async upsertStudentComment(studentId: number, user: any, content: string) {
    await this.ensureStudentCommentTable();
    const trimmed = (content || '').trim();
    if (!trimmed) {
      throw new BadRequestException('Le contenu du commentaire ne peut pas être vide.');
    }

    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      select: {
        id: true,
        centerId: true,
        level: true,
        academicYearId: true,
        academicYear: true,
      },
    });
    if (!student) {
      throw new NotFoundException('Étudiant introuvable.');
    }

    assertCampaignMutable(student.academicYear, `l'étudiant #${studentId}`);

    if (
      user.role === Role.CENTER_LICENCE ||
      user.role === Role.CENTER_MASTER ||
      user.role === Role.SUPER_OPERATOR
    ) {
      if (user.centerId !== student.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez commenter que les dossiers de votre propre centre.',
        );
      }
      if (user.role === Role.CENTER_LICENCE && student.level !== DegreeLevel.L3) {
        throw new ForbiddenException(
          'Accès refusé : votre profil est restreint aux étudiants de niveau L3.',
        );
      }
      if (user.role === Role.CENTER_MASTER && student.level !== DegreeLevel.M2) {
        throw new ForbiddenException(
          'Accès refusé : votre profil est restreint aux étudiants de niveau M2.',
        );
      }
    } else if (user.role === Role.SUB_AUDITOR) {
      const scopes = await this.prisma.auditorScope.findMany({
        where: { userId: user.id },
      });
      const allowed = scopes.some(
        (s) => s.centerId === student.centerId && s.level === student.level,
      );
      if (!allowed) {
        throw new ForbiddenException(
          "Accès refusé : cet étudiant est hors de votre périmètre d'audit assigné.",
        );
      }
    }

    const userId = user.id;

    return this.prisma.$transaction(async (tx) => {
      // Coordinated PostgreSQL row-level lock (FOR SHARE) on AcademicYear
      await lockAndAssertCampaignMutable(tx, student.academicYearId, `l'étudiant #${studentId}`);

      await tx.$executeRaw`
        INSERT INTO "StudentComment" ("content", "userId", "studentId", "createdAt", "updatedAt")
        VALUES (${trimmed}, ${userId}, ${studentId}, NOW(), NOW())
        ON CONFLICT ("userId", "studentId")
        DO UPDATE SET "content" = ${trimmed}, "updatedAt" = NOW()
      `;

      const rows = await tx.$queryRaw<any[]>`
        SELECT "studentId", "content", "updatedAt"
        FROM "StudentComment"
        WHERE "userId" = ${userId} AND "studentId" = ${studentId}
        LIMIT 1
      `;

      return (
        rows?.[0] || {
          studentId,
          content: trimmed,
          updatedAt: new Date().toISOString(),
        }
      );
    });
  }

  /**
   * Deletes a contextual reminder comment for a specific student and user.
   * Strictly enforces regional center and degree-level authorization.
   */
  async deleteStudentComment(studentId: number, user: any) {
    await this.ensureStudentCommentTable();
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      select: {
        id: true,
        centerId: true,
        level: true,
        academicYearId: true,
        academicYear: true,
      },
    });
    if (!student) {
      throw new NotFoundException('Étudiant introuvable.');
    }

    assertCampaignMutable(student.academicYear, `l'étudiant #${studentId}`);

    if (
      user.role === Role.CENTER_LICENCE ||
      user.role === Role.CENTER_MASTER ||
      user.role === Role.SUPER_OPERATOR
    ) {
      if (user.centerId !== student.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez modifier les commentaires que de votre propre centre.',
        );
      }
    } else if (user.role === Role.SUB_AUDITOR) {
      const scopes = await this.prisma.auditorScope.findMany({
        where: { userId: user.id },
      });
      const allowed = scopes.some(
        (s) => s.centerId === student.centerId && s.level === student.level,
      );
      if (!allowed) {
        throw new ForbiddenException(
          "Accès refusé : cet étudiant est hors de votre périmètre d'audit assigné.",
        );
      }
    }

    const userId = user.id;
    return this.prisma.$transaction(async (tx) => {
      // Coordinated PostgreSQL row-level lock (FOR SHARE) on AcademicYear
      await lockAndAssertCampaignMutable(tx, student.academicYearId, `l'étudiant #${studentId}`);

      const deletedCount = await tx.$executeRaw`
        DELETE FROM "StudentComment"
        WHERE "userId" = ${userId} AND "studentId" = ${studentId}
      `;
      return {
        success: true,
        deletedCount: Number(deletedCount || 0),
      };
    });
  }

  /**
   * Retrieves student list for a regional center operator's vault.
   * Data Inheritance: Strictly filters by centerId (currentUser.centerId) rather than uploadedById,
   * guaranteeing that when operator accounts are replaced, all existing student records remain inherited.
   */
  async getCenterStudentList(params: {
    centerId?: number;
    level?: DegreeLevel;
    academicYearId?: number;
    search?: string;
    limit?: number;
  }) {
    const { centerId, level, academicYearId, search, limit } = params;

    const where: any = {};
    if (centerId) {
      where.centerId = centerId;
    }

    if (level) {
      where.level = level;
    }

    if (academicYearId) {
      where.academicYearId = academicYearId;
    } else {
      where.academicYear = { isCurrent: true };
    }

    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { matricule: { contains: q, mode: 'insensitive' } },
        { matBac: { contains: q, mode: 'insensitive' } },
        { lastNameFr: { contains: q, mode: 'insensitive' } },
        { firstNameFr: { contains: q, mode: 'insensitive' } },
        { lastNameAr: { contains: q, mode: 'insensitive' } },
        { firstNameAr: { contains: q, mode: 'insensitive' } },
      ];
    }

    const students = await this.prisma.student.findMany({
      where,
      take: limit || 100,
      orderBy: [
        { lastNameFr: 'asc' },
        { firstNameFr: 'asc' },
      ],
      include: {
        center: {
          select: { id: true, code: true, nameFr: true, nameAr: true },
        },
        academicYear: {
          select: { id: true, label: true, isCurrent: true },
        },
        documents: {
          select: {
            id: true,
            documentTypeId: true,
            documentType: { select: { code: true, nameFr: true, nameAr: true } },
            storagePath: true,
            originalFilename: true,
            sizeBytes: true,
            uploadedAt: true,
          },
        },
        uploadedBy: {
          select: { id: true, fullName: true, username: true },
        },
        importBatch: {
          select: { id: true, filename: true, createdAt: true },
        },
        transfers: {
          select: {
            id: true,
            status: true,
            reason: true,
            createdAt: true,
            fromCenter: { select: { id: true, code: true, nameFr: true, nameAr: true } },
            toCenter: { select: { id: true, code: true, nameFr: true, nameAr: true } },
          },
        },
      },
    });

    return {
      centerId,
      total: students.length,
      students,
    };
  }
}


