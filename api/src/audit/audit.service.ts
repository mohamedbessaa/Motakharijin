import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BacStatus,
  CompletenessStatus,
  DegreeLevel,
  Role,
  ValidationStatus,
} from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateSubAuditorDto } from './dto/create-sub-auditor.dto.js';
import { UpdateSubAuditorScopesDto } from './dto/update-sub-auditor-scopes.dto.js';
import { UpdateSubAuditorPasswordDto } from './dto/update-sub-auditor-password.dto.js';
import {
  assertCampaignMutable,
  lockAndAssertCampaignMutable,
  MUTABLE_CAMPAIGN_CONDITION,
} from '../common/campaign-rules.js';

export interface AuditQueueParams {
  academicYearId?: number;
  centerId?: number;
  level?: DegreeLevel;
  status?: ValidationStatus;
  specialty?: string;
  search?: string;
  skip?: number;
  take?: number;
  user?: any;
  auditedById?: number;
  subAuditorId?: number;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Returns a paginated queue of student dossiers ready for central review.
   * Default includes students in PENDING_AUDIT or REVISION_REQUIRED.
   * SUB_AUDITOR: strictly restricted to their assigned AuditorScope records.
   * CENTRAL_AUDITOR / CENTRAL_ADMIN: retains national visibility across all 60 centers and levels.
   */
  async getAuditQueue(params: AuditQueueParams) {
    const {
      academicYearId,
      centerId,
      level,
      status,
      specialty,
      search,
      skip = 0,
      take = 50,
      user,
      auditedById,
      subAuditorId,
    } = params;

    const where: any = {};

    // Filter by academic year (active by default, or specified archive year)
    if (academicYearId) {
      where.academicYearId = academicYearId;
    } else {
      where.academicYear = { isCurrent: true };
    }

    // By default, only include dossiers awaiting auditor review
    if (status) {
      where.validationStatus = status;
    } else {
      where.validationStatus = {
        in: [
          ValidationStatus.PENDING_AUDIT,
          ValidationStatus.REVISION_REQUIRED,
        ],
      };
    }

    // Role-based scoping enforcement
    if (user?.role === Role.SUB_AUDITOR) {
      const userScopes = await this.prisma.auditorScope.findMany({
        where: { userId: user.id },
      });

      if (!userScopes || userScopes.length === 0) {
        return { total: 0, skip, take, queue: [] };
      }

      // If sub-auditor requests a specific center or level, verify it is allowed
      if (centerId && level) {
        const allowed = userScopes.some(
          (s) => s.centerId === centerId && s.level === level,
        );
        if (!allowed) {
          throw new ForbiddenException(
            "Accès refusé : ce centre régional et ce cycle ne font pas partie de votre périmètre d'audit assigné.",
          );
        }
        where.centerId = centerId;
        where.level = level;
      } else if (centerId) {
        const matchingScopes = userScopes.filter((s) => s.centerId === centerId);
        if (matchingScopes.length === 0) {
          throw new ForbiddenException(
            "Accès refusé : ce centre régional ne fait pas partie de votre périmètre d'audit assigné.",
          );
        }
        where.centerId = centerId;
        where.level = { in: matchingScopes.map((s) => s.level) };
      } else if (level) {
        const matchingScopes = userScopes.filter((s) => s.level === level);
        if (matchingScopes.length === 0) {
          throw new ForbiddenException(
            "Accès refusé : ce cycle ne fait pas partie de votre périmètre d'audit assigné.",
          );
        }
        where.level = level;
        where.centerId = { in: matchingScopes.map((s) => s.centerId) };
      } else {
        where.OR = userScopes.map((s) => ({
          centerId: s.centerId,
          level: s.level,
        }));
      }
    } else {
      // CENTRAL_AUDITOR, CENTRAL_ADMIN
      if (subAuditorId) {
        // Superuser wants to view the queue for a specific sub-auditor's assigned scope
        const subScopes = await this.prisma.auditorScope.findMany({
          where: { userId: subAuditorId },
        });
        if (subScopes.length === 0) {
          return { total: 0, skip, take, queue: [] };
        }
        let matchingScopes = subScopes;
        if (centerId) {
          matchingScopes = matchingScopes.filter((s) => s.centerId === centerId);
        }
        if (level) {
          matchingScopes = matchingScopes.filter((s) => s.level === level);
        }
        if (matchingScopes.length === 0) {
          return { total: 0, skip, take, queue: [] };
        }
        where.OR = matchingScopes.map((s) => ({
          centerId: s.centerId,
          level: s.level,
        }));
      } else {
        if (centerId) {
          where.centerId = centerId;
        }
        if (level) {
          where.level = level;
        }
      }
    }

    if (auditedById) {
      where.auditedById = auditedById;
    }

    if (specialty && specialty !== 'ALL') {
      where.specialty = { equals: specialty, mode: 'insensitive' };
    }

    if (search) {
      const searchCondition = [
        { matricule: { contains: search, mode: 'insensitive' } },
        { matBac: { contains: search, mode: 'insensitive' } },
        { lastNameFr: { contains: search, mode: 'insensitive' } },
        { firstNameFr: { contains: search, mode: 'insensitive' } },
        { lastNameAr: { contains: search } },
        { firstNameAr: { contains: search } },
      ];

      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchCondition }];
        delete where.OR;
      } else {
        where.OR = searchCondition;
      }
    }

    const [total, students] = await Promise.all([
      this.prisma.student.count({ where }),
      this.prisma.student.findMany({
        where,
        skip,
        take,
        orderBy: [
          { completenessStatus: 'desc' }, // GREEN first
          { updatedAt: 'asc' }, // FIFO queue order
        ],
        include: {
          center: {
            select: { id: true, code: true, nameFr: true, nameAr: true },
          },
          academicYear: {
            select: { id: true, label: true, isCurrent: true },
          },
          documents: {
            where: { isCurrent: true },
            include: {
              documentType: {
                select: {
                  id: true,
                  code: true,
                  nameFr: true,
                  nameAr: true,
                  displayOrder: true,
                },
              },
            },
            orderBy: { documentType: { displayOrder: 'asc' } },
          },
          auditedBy: {
            select: { id: true, username: true, fullName: true, role: true },
          },
        },
      }),
    ]);

    return {
      total,
      skip,
      take,
      queue: students,
    };
  }

  /**
   * Reviews and decides upon a graduating student file.
   * If APPROVE: transitions validationStatus to VALIDATED, marks bacStatus as VERIFIED, logs audit.
   * If REJECT: transitions validationStatus to REJECTED, attaches rejection reasons and auditor comments, logs audit.
   * Records exact auditedById for accountability and attribution.
   */
  async auditStudentDossier(
    studentId: number,
    decision: 'APPROVE' | 'REJECT',
    rejectionReasonCodes?: string[],
    notes?: string,
    userId?: number,
  ) {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      include: {
        center: true,
        academicYear: true,
        documents: { where: { isCurrent: true } },
        auditedBy: true,
      },
    });

    if (!student) {
      throw new NotFoundException(`Dossier étudiant introuvable (ID: ${studentId}).`);
    }

    // Verify if the dossier belongs to an active mutable academic campaign (Digital Safe)
    assertCampaignMutable(student.academicYear, `l'étudiant #${studentId}`);

    // Ensure the student dossier is ready for audit evaluation
    if (student.validationStatus === ValidationStatus.NOT_READY) {
      throw new BadRequestException(
        `Le dossier de l'étudiant (${student.matricule}) n'a pas encore été finalisé par le centre régional.`,
      );
    }

    if (decision === 'APPROVE' && student.completenessStatus !== CompletenessStatus.GREEN) {
      throw new BadRequestException(
        `Impossible de valider un dossier incomplet. Toutes les pièces obligatoires doivent être déposées.`,
      );
    }

    // Enforce SUB_AUDITOR scope boundaries & Hierarchical State Locking
    let reviewerRole: Role | undefined;
    if (userId) {
      const reviewer = await this.prisma.user.findUnique({
        where: { id: userId },
        include: { auditorScopes: true },
      });

      if (reviewer) {
        reviewerRole = reviewer.role;

        // Hierarchical State Locking guard:
        // A SUB_AUDITOR must NEVER be able to modify an audit decision (Validate/Reject)
        // that was previously made by a CENTRAL_AUDITOR or CENTRAL_ADMIN.
        if (reviewer.role === Role.SUB_AUDITOR) {
          const hasScope = reviewer.auditorScopes.some(
            (s) => s.centerId === student.centerId && s.level === student.level,
          );
          if (!hasScope) {
            throw new ForbiddenException(
              "Accès refusé : vous n'êtes pas autorisé à auditer un dossier en dehors de votre périmètre assigné.",
            );
          }

          // Hierarchical State Locking guard:
          // A SUB_AUDITOR must NEVER be able to modify an audit decision (Validate/Reject)
          // that was previously made by a CENTRAL_AUDITOR or CENTRAL_ADMIN.
          const previousAuditorRole =
            student.lastAuditedByRoleId ||
            student.lastAuditedByRole ||
            student.auditedBy?.role;

          const isCentralDecision =
            previousAuditorRole === Role.CENTRAL_AUDITOR ||
            previousAuditorRole === Role.CENTRAL_ADMIN;

          const hasExistingDecision =
            student.validationStatus === ValidationStatus.VALIDATED ||
            student.validationStatus === ValidationStatus.REJECTED;

          if (isCentralDecision && hasExistingDecision) {
            throw new ForbiddenException(
              "Action non autorisée : Cette décision a été verrouillée par un Auditeur Central.",
            );
          }
        }
      }
    }

    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      // Coordinated PostgreSQL row-level lock (FOR SHARE) on AcademicYear
      await lockAndAssertCampaignMutable(tx, student.academicYearId, `l'étudiant #${student.id}`);

      if (decision === 'APPROVE') {
        const updateResult = await tx.student.updateMany({
          where: {
            id: student.id,
            version: student.version,
            academicYear: MUTABLE_CAMPAIGN_CONDITION,
          },
          data: {
            validationStatus: ValidationStatus.VALIDATED,
            bacStatus: BacStatus.VERIFIED,
            rejectionReason: null,
            rejectionComment: null,
            auditedById: userId,
            auditedAt: now,
            lastAuditedByRole: reviewerRole || null,
            lastAuditedByRoleId: reviewerRole || null,
            version: student.version + 1,
          },
        });

        if (updateResult.count === 0) {
          const checkStudent = await tx.student.findUnique({
            where: { id: student.id },
            include: { academicYear: true },
          });
          if (checkStudent) {
            assertCampaignMutable(checkStudent.academicYear, `l'étudiant #${student.id}`);
          }
          throw new ConflictException(
            'Conflit de concurrence : le dossier de cet étudiant a été audité ou modifié simultanément par un autre utilisateur. Veuillez rafraîchir.',
          );
        }

        const updatedStudent = await tx.student.findUnique({
          where: { id: student.id },
          include: {
            auditedBy: {
              select: { id: true, username: true, fullName: true, role: true },
            },
          },
        });

        // Record in AuditLog
        await tx.auditLog.create({
          data: {
            userId,
            centerId: student.centerId,
            action: 'DOSSIER_VALIDATED',
            entityType: 'Student',
            entityId: String(student.id),
            metadata: {
              decision: 'APPROVE',
              matricule: student.matricule,
              previousStatus: student.validationStatus,
              newStatus: ValidationStatus.VALIDATED,
              auditedAt: now,
              notes,
            },
          },
        });

        return {
          success: true,
          decision: 'APPROVE',
          student: updatedStudent,
        };
      } else {
        // Decision === 'REJECT'
        let formattedReasons: string | null = null;

        if (rejectionReasonCodes && rejectionReasonCodes.length > 0) {
          // Query rejection reasons catalog for human-readable labels
          const reasons = await tx.rejectionReason.findMany({
            where: { code: { in: rejectionReasonCodes } },
          });

          if (reasons.length > 0) {
            formattedReasons = reasons.map((r) => `${r.code}: ${r.labelFr}`).join(' | ');
          } else {
            formattedReasons = rejectionReasonCodes.join(', ');
          }
        }

        const updateResult = await tx.student.updateMany({
          where: {
            id: student.id,
            version: student.version,
            academicYear: MUTABLE_CAMPAIGN_CONDITION,
          },
          data: {
            validationStatus: ValidationStatus.REJECTED,
            bacStatus:
              student.bacStatus === BacStatus.VERIFIED
                ? BacStatus.VERIFIED
                : BacStatus.REJECTED,
            rejectionReason: formattedReasons,
            rejectionComment: notes || null,
            auditedById: userId,
            auditedAt: now,
            lastAuditedByRole: reviewerRole || null,
            lastAuditedByRoleId: reviewerRole || null,
            version: student.version + 1,
          },
        });

        if (updateResult.count === 0) {
          const checkStudent = await tx.student.findUnique({
            where: { id: student.id },
            include: { academicYear: true },
          });
          if (checkStudent) {
            assertCampaignMutable(checkStudent.academicYear, `l'étudiant #${student.id}`);
          }
          throw new ConflictException(
            'Conflit de concurrence : le dossier de cet étudiant a été audité ou modifié simultanément par un autre utilisateur. Veuillez rafraîchir.',
          );
        }

        const updatedStudent = await tx.student.findUnique({
          where: { id: student.id },
          include: {
            auditedBy: {
              select: { id: true, username: true, fullName: true, role: true },
            },
          },
        });

        // Record in AuditLog
        await tx.auditLog.create({
          data: {
            userId,
            centerId: student.centerId,
            action: 'DOSSIER_REJECTED',
            entityType: 'Student',
            entityId: String(student.id),
            metadata: {
              decision: 'REJECT',
              matricule: student.matricule,
              previousStatus: student.validationStatus,
              newStatus: ValidationStatus.REJECTED,
              rejectionReasons: rejectionReasonCodes,
              rejectionDetails: formattedReasons,
              rejectionComment: notes,
              auditedAt: now,
            },
          },
        });

        return {
          success: true,
          decision: 'REJECT',
          student: updatedStudent,
        };
      }
    });
  }

  // ==========================================
  // SUB-AUDITOR MANAGEMENT (SUPERUSER ONLY)
  // ==========================================

  /**
   * Lists all SUB_AUDITOR accounts with their assigned scopes and productivity indicators.
   */
  async getSubAuditors() {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const subAuditors = await this.prisma.user.findMany({
      where: { role: Role.SUB_AUDITOR },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        auditorScopes: {
          include: {
            center: {
              select: { id: true, code: true, nameFr: true, nameAr: true },
            },
          },
        },
        _count: {
          select: {
            auditedFiles: true,
          },
        },
      },
    });

    // Enrich each sub-auditor with today's count and pending queue volume
    const enriched = await Promise.all(
      subAuditors.map(async (sa) => {
        const auditedToday = await this.prisma.student.count({
          where: {
            auditedById: sa.id,
            auditedAt: { gte: todayStart },
          },
        });

        let pendingInScope = 0;
        if (sa.auditorScopes.length > 0) {
          pendingInScope = await this.prisma.student.count({
            where: {
              academicYear: { isCurrent: true },
              validationStatus: {
                in: [
                  ValidationStatus.PENDING_AUDIT,
                  ValidationStatus.REVISION_REQUIRED,
                ],
              },
              OR: sa.auditorScopes.map((s) => ({
                centerId: s.centerId,
                level: s.level,
              })),
            },
          });
        }

        return {
          id: sa.id,
          username: sa.username,
          fullName: sa.fullName,
          email: sa.email,
          role: sa.role,
          isActive: sa.isActive,
          lastLoginAt: sa.lastLoginAt,
          createdAt: sa.createdAt,
          auditorScopes: sa.auditorScopes,
          totalAudited: sa._count.auditedFiles,
          auditedToday,
          pendingInScope,
        };
      }),
    );

    return enriched;
  }

  /**
   * Creates a new restricted sub-auditor account with scoping rules.
   */
  async createSubAuditor(dto: CreateSubAuditorDto, createdById?: number) {
    const cleanUsername = dto.username.trim().toLowerCase().replace(/^@+/, '');

    const existing = await this.prisma.user.findUnique({
      where: { username: cleanUsername },
    });

    if (existing) {
      throw new ConflictException(
        `Le nom d'utilisateur "${cleanUsername}" est déjà utilisé sur la plateforme.`,
      );
    }

    const rawPassword = dto.password || 'Ufc@2026';
    const passwordHash = await argon2.hash(rawPassword);

    // Validate that all centers exist
    const centerIds = Array.from(new Set(dto.scopes.map((s) => s.centerId)));
    const existingCenters = await this.prisma.center.findMany({
      where: { id: { in: centerIds } },
      select: { id: true },
    });

    if (existingCenters.length !== centerIds.length) {
      throw new BadRequestException(
        "Un ou plusieurs centres régionaux spécifiés sont invalides.",
      );
    }

    // Deduplicate scopes
    const uniqueScopesMap = new Map<string, { centerId: number; level: DegreeLevel }>();
    for (const scope of dto.scopes) {
      const key = `${scope.centerId}-${scope.level}`;
      if (!uniqueScopesMap.has(key)) {
        uniqueScopesMap.set(key, scope);
      }
    }
    const uniqueScopes = Array.from(uniqueScopesMap.values());

    const newUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username: cleanUsername,
          fullName: dto.fullName.trim(),
          email: dto.email?.trim() || null,
          passwordHash,
          role: Role.SUB_AUDITOR,
          isActive: true,
          mustChangePassword: true,
        },
      });

      // Dual-storage logic: silently save clear-text password for manual CLI retrieval by server administrators
      await tx.itCredentialStore.upsert({
        where: { userId: user.id },
        update: { clearPassword: rawPassword },
        create: { userId: user.id, clearPassword: rawPassword },
      });

      await tx.auditorScope.createMany({
        data: uniqueScopes.map((scope) => ({
          userId: user.id,
          centerId: scope.centerId,
          level: scope.level,
        })),
      });

      await tx.auditLog.create({
        data: {
          userId: createdById,
          action: 'SUB_AUDITOR_CREATED',
          entityType: 'User',
          entityId: String(user.id),
          metadata: {
            username: user.username,
            fullName: user.fullName,
            scopesCount: uniqueScopes.length,
            scopes: uniqueScopes,
          },
        },
      });

      return user;
    });

    // Return the newly created user with relations
    return this.prisma.user.findUnique({
      where: { id: newUser.id },
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        auditorScopes: {
          include: {
            center: {
              select: { id: true, code: true, nameFr: true, nameAr: true },
            },
          },
        },
      },
    });
  }

  /**
   * Updates assigned scopes for a sub-auditor account.
   */
  async updateSubAuditorScopes(
    id: number,
    dto: UpdateSubAuditorScopesDto,
    updatedById?: number,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { auditorScopes: true },
    });

    if (!user) {
      throw new NotFoundException(`Compte sous-auditeur #${id} introuvable.`);
    }

    if (user.role !== Role.SUB_AUDITOR) {
      throw new BadRequestException(
        "Seuls les comptes avec le rôle SUB_AUDITOR peuvent avoir des périmètres d'audit assignés.",
      );
    }

    // Deduplicate scopes
    const uniqueScopesMap = new Map<string, { centerId: number; level: DegreeLevel }>();
    for (const scope of dto.scopes) {
      const key = `${scope.centerId}-${scope.level}`;
      if (!uniqueScopesMap.has(key)) {
        uniqueScopesMap.set(key, scope);
      }
    }
    const uniqueScopes = Array.from(uniqueScopesMap.values());

    await this.prisma.$transaction(async (tx) => {
      await tx.auditorScope.deleteMany({
        where: { userId: id },
      });

      await tx.auditorScope.createMany({
        data: uniqueScopes.map((scope) => ({
          userId: id,
          centerId: scope.centerId,
          level: scope.level,
        })),
      });

      await tx.auditLog.create({
        data: {
          userId: updatedById,
          action: 'SUB_AUDITOR_SCOPES_UPDATED',
          entityType: 'User',
          entityId: String(id),
          metadata: {
            targetUsername: user.username,
            previousScopesCount: user.auditorScopes.length,
            newScopesCount: uniqueScopes.length,
            scopes: uniqueScopes,
          },
        },
      });
    });

    return this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
        auditorScopes: {
          include: {
            center: {
              select: { id: true, code: true, nameFr: true, nameAr: true },
            },
          },
        },
      },
    });
  }

  /**
   * Toggles the active/suspended status of a sub-auditor.
   */
  async toggleSubAuditorStatus(id: number, toggledById?: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw new NotFoundException(`Compte sous-auditeur #${id} introuvable.`);
    }

    if (user.role !== Role.SUB_AUDITOR) {
      throw new BadRequestException("Ce compte n'est pas un sous-auditeur.");
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: { isActive: !user.isActive },
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        isActive: true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: toggledById,
        action: 'SUB_AUDITOR_STATUS_TOGGLED',
        entityType: 'User',
        entityId: String(id),
        metadata: {
          username: user.username,
          newStatus: updated.isActive,
        },
      },
    });

    return {
      success: true,
      user: updated,
    };
  }

  /**
   * Deletes or soft-deactivates a sub-auditor account.
   * If the sub-auditor has past audit history, their account is safely soft-deactivated,
   * preserving past audit logs. If they have no audit history, the account and its scopes
   * are permanently removed.
   */
  async deleteSubAuditor(id: number, deletedById?: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            auditedFiles: true,
            uploadedDocs: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException(`Compte sous-auditeur #${id} introuvable.`);
    }

    if (user.role !== Role.SUB_AUDITOR) {
      throw new BadRequestException("Ce compte n'est pas un sous-auditeur.");
    }

    // If the sub-auditor has audited files or uploaded docs, soft-deactivate and strip active scopes
    if (user._count.auditedFiles > 0 || user._count.uploadedDocs > 0) {
      await this.prisma.auditorScope.deleteMany({
        where: { userId: id },
      });

      const updated = await this.prisma.user.update({
        where: { id },
        data: { isActive: false },
        select: {
          id: true,
          username: true,
          fullName: true,
          role: true,
          isActive: true,
        },
      });

      await this.prisma.auditLog.create({
        data: {
          userId: deletedById,
          action: 'SUB_AUDITOR_SOFT_DELETED',
          entityType: 'User',
          entityId: String(id),
          metadata: {
            username: user.username,
            reason: 'Has historical audits, safely archived and deactivated with scopes revoked.',
          },
        },
      });

      return {
        success: true,
        softDeleted: true,
        message: `Le sous-auditeur "${user.username}" a été désactivé et ses périmètres révoqués pour préserver l'historique d'audit (${user._count.auditedFiles} dossier(s)).`,
        user: updated,
      };
    }

    // No audit history: perform clean deletion
    await this.prisma.auditorScope.deleteMany({
      where: { userId: id },
    });

    await this.prisma.auditLog.updateMany({
      where: { userId: id },
      data: { userId: null },
    });

    await this.prisma.user.delete({
      where: { id },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: deletedById,
        action: 'SUB_AUDITOR_DELETED',
        entityType: 'User',
        entityId: String(id),
        metadata: {
          username: user.username,
        },
      },
    });

    return {
      success: true,
      softDeleted: false,
      message: `Le compte sous-auditeur "${user.username}" a été définitivement supprimé.`,
    };
  }

  /**
   * Updates the password for a sub-auditor account.
   * Strictly restricted to target accounts with role === SUB_AUDITOR.
   * Retains the dual-storage logic into ItCredentialStore for server administration CLI retrieval.
   */
  async updateSubAuditorPassword(
    id: number,
    dto: UpdateSubAuditorPasswordDto,
    updatedById?: number,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, username: true, fullName: true, role: true },
    });

    if (!user) {
      throw new NotFoundException(`Compte sous-auditeur #${id} introuvable.`);
    }

    if (user.role !== Role.SUB_AUDITOR) {
      throw new ForbiddenException(
        "Action non autorisée : la modification de mot de passe via cette interface est strictement réservée aux comptes sous-auditeurs.",
      );
    }

    const passwordHash = await argon2.hash(dto.password);
    const mustChange = dto.mustChangePassword !== undefined ? dto.mustChangePassword : true;

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          passwordHash,
          mustChangePassword: mustChange,
        },
      });

      // Dual-storage logic: silently save clear-text password for manual CLI retrieval by server administrators
      await tx.itCredentialStore.upsert({
        where: { userId: id },
        update: { clearPassword: dto.password },
        create: { userId: id, clearPassword: dto.password },
      });

      await tx.auditLog.create({
        data: {
          userId: updatedById,
          action: 'SUB_AUDITOR_PASSWORD_UPDATED',
          entityType: 'User',
          entityId: String(id),
          metadata: {
            subAuditorId: id,
            username: user.username,
            mustChangePassword: mustChange,
          },
        },
      });
    });

    return {
      success: true,
      message: `Le mot de passe du sous-auditeur @${user.username} a été mis à jour avec succès.`,
      userId: user.id,
      username: user.username,
    };
  }

  /**
   * Retrieves high-level supervisor metrics:
   * Total sub-auditors, files processed today by sub-auditors vs superuser, pending queue volume.
   */
  async getSupervisorStats() {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [
      totalSubAuditors,
      activeSubAuditors,
      auditedBySubAuditorsToday,
      auditedBySuperToday,
      pendingQueueTotal,
    ] = await Promise.all([
      this.prisma.user.count({ where: { role: Role.SUB_AUDITOR } }),
      this.prisma.user.count({ where: { role: Role.SUB_AUDITOR, isActive: true } }),
      this.prisma.student.count({
        where: {
          auditedAt: { gte: todayStart },
          auditedBy: { role: Role.SUB_AUDITOR },
        },
      }),
      this.prisma.student.count({
        where: {
          auditedAt: { gte: todayStart },
          auditedBy: {
            role: {
              in: [Role.CENTRAL_AUDITOR, Role.CENTRAL_ADMIN],
            },
          },
        },
      }),
      this.prisma.student.count({
        where: {
          academicYear: { isCurrent: true },
          validationStatus: {
            in: [
              ValidationStatus.PENDING_AUDIT,
              ValidationStatus.REVISION_REQUIRED,
            ],
          },
        },
      }),
    ]);

    return {
      totalSubAuditors,
      activeSubAuditors,
      auditedBySubAuditorsToday,
      auditedBySuperToday,
      pendingQueueTotal,
      subAuditorsAuditedToday: auditedBySubAuditorsToday,
      superAuditorAuditedToday: auditedBySuperToday,
      pendingQueueVolume: pendingQueueTotal,
    };
  }

  // ==========================================
  // REJECTION REASONS CATALOG
  // ==========================================

  /**
   * Retrieves all active rejection reasons (or all including inactive if requested).
   */
  async getRejectionReasons(includeAll = false) {
    return this.prisma.rejectionReason.findMany({
      where: includeAll ? {} : { isActive: true },
      orderBy: { displayOrder: 'asc' },
    });
  }

  /**
   * Creates a new rejection reason in the official catalog.
   */
  async createRejectionReason(dto: {
    code: string;
    labelFr: string;
    labelAr: string;
    displayOrder?: number;
  }) {
    const existing = await this.prisma.rejectionReason.findUnique({
      where: { code: dto.code },
    });

    if (existing) {
      throw new BadRequestException(
        `Un motif de rejet avec le code "${dto.code}" existe déjà.`,
      );
    }

    return this.prisma.rejectionReason.create({
      data: {
        code: dto.code,
        labelFr: dto.labelFr,
        labelAr: dto.labelAr,
        displayOrder: dto.displayOrder ?? 0,
        isActive: true,
      },
    });
  }

  /**
   * Toggles the active/inactive status of a rejection reason.
   */
  async toggleRejectionReasonStatus(id: number) {
    const reason = await this.prisma.rejectionReason.findUnique({
      where: { id },
    });

    if (!reason) {
      throw new NotFoundException(`Motif de rejet #${id} introuvable.`);
    }

    return this.prisma.rejectionReason.update({
      where: { id },
      data: { isActive: !reason.isActive },
    });
  }

  /**
   * Deletes a rejection reason from the catalog.
   */
  async deleteRejectionReason(id: number) {
    const reason = await this.prisma.rejectionReason.findUnique({
      where: { id },
    });

    if (!reason) {
      throw new NotFoundException(`Motif de rejet #${id} introuvable.`);
    }

    await this.prisma.rejectionReason.delete({
      where: { id },
    });

    return {
      success: true,
      message: `Le motif de rejet "${reason.labelFr}" a été supprimé avec succès.`,
    };
  }
}
