import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CompletenessStatus,
  DegreeLevel,
  ValidationStatus,
  YearStatus,
  TransferStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateSpecialtyDto } from './dto/create-specialty.dto.js';
import { CreateCenterDto } from './dto/create-center.dto.js';
import { UpdateCenterDto } from './dto/update-center.dto.js';
import { LocalStorageService } from '../documents/local-storage.service.js';

@Injectable()
export class CentersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: LocalStorageService,
  ) {}

  /**
   * Queries all regional centers with aggregated student and active operator counts.
   * If includeInactive is false, filters strictly by isActive: true.
   */
  async findAllCenters(includeInactive = true) {
    const centers = await this.prisma.center.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: {
        nameFr: 'asc',
      },
      include: {
        _count: {
          select: {
            students: true,
            imports: true,
            users: {
              where: {
                isActive: true,
              },
            },
          },
        },
      },
    });

    return centers.map((center) => ({
      ...center,
      studentCount: center._count?.students ?? 0,
      importBatchCount: (center as any)._count?.imports ?? 0,
      operatorCount: center._count?.users ?? 0,
    }));
  }

  /**
   * Inserts a new regional center into the Center table (CENTRAL_ADMIN only).
   */
  async createCenter(dto: CreateCenterDto, userId?: number) {
    const normalizedCode = dto.code.trim().toUpperCase().replace(/\s+/g, '_');
    const normalizedNameAr = dto.nameAr.trim();
    const normalizedNameFr = dto.nameFr.trim();

    // Check duplicate code
    const existingCode = await this.prisma.center.findUnique({
      where: { code: normalizedCode },
    });
    if (existingCode) {
      throw new ConflictException(
        `Un centre régional portant le code "${normalizedCode}" existe déjà.`,
      );
    }

    // Check duplicate nameAr
    const existingNameAr = await this.prisma.center.findUnique({
      where: { nameAr: normalizedNameAr },
    });
    if (existingNameAr) {
      throw new ConflictException(
        `Un centre régional portant la dénomination arabe "${normalizedNameAr}" existe déjà.`,
      );
    }

    const center = await this.prisma.center.create({
      data: {
        code: normalizedCode,
        nameFr: normalizedNameFr,
        nameAr: normalizedNameAr,
        level: dto.level || null,
        isActive: dto.isActive !== undefined ? dto.isActive : true,
      },
      include: {
        _count: {
          select: {
            students: true,
            imports: true,
            users: {
              where: { isActive: true },
            },
          },
        },
      },
    });

    if (userId) {
      await this.prisma.auditLog.create({
        data: {
          userId,
          action: 'CENTER_CREATED',
          entityType: 'Center',
          entityId: String(center.id),
          metadata: {
            code: center.code,
            nameFr: center.nameFr,
            nameAr: center.nameAr,
            level: center.level,
            isActive: center.isActive,
          },
        },
      });
    }

    return {
      ...center,
      studentCount: center._count?.students ?? 0,
      importBatchCount: (center as any)._count?.imports ?? 0,
      operatorCount: center._count?.users ?? 0,
    };
  }

  /**
   * Updates an existing regional center (CENTRAL_ADMIN only).
   */
  async updateCenter(id: number, dto: UpdateCenterDto, userId?: number) {
    const center = await this.prisma.center.findUnique({
      where: { id },
    });
    if (!center) {
      throw new NotFoundException(`Centre régional #${id} introuvable.`);
    }

    const normalizedNameAr = dto.nameAr?.trim();
    const normalizedNameFr = dto.nameFr?.trim();

    // If changing nameAr, ensure no collision
    if (normalizedNameAr && normalizedNameAr !== center.nameAr) {
      const existingNameAr = await this.prisma.center.findUnique({
        where: { nameAr: normalizedNameAr },
      });
      if (existingNameAr && existingNameAr.id !== id) {
        throw new ConflictException(
          `Un autre centre régional porte déjà la dénomination arabe "${normalizedNameAr}".`,
        );
      }
    }

    const updated = await this.prisma.center.update({
      where: { id },
      data: {
        ...(normalizedNameFr ? { nameFr: normalizedNameFr } : {}),
        ...(normalizedNameAr ? { nameAr: normalizedNameAr } : {}),
        ...(dto.level !== undefined ? { level: dto.level } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        _count: {
          select: {
            students: true,
            imports: true,
            users: {
              where: { isActive: true },
            },
          },
        },
      },
    });

    if (userId) {
      await this.prisma.auditLog.create({
        data: {
          userId,
          action: 'CENTER_UPDATED',
          entityType: 'Center',
          entityId: String(id),
          metadata: {
            previous: {
              nameFr: center.nameFr,
              nameAr: center.nameAr,
              isActive: center.isActive,
            },
            updated: {
              nameFr: updated.nameFr,
              nameAr: updated.nameAr,
              isActive: updated.isActive,
            },
          },
        },
      });
    }

    return {
      ...updated,
      studentCount: updated._count?.students ?? 0,
      importBatchCount: (updated as any)._count?.imports ?? 0,
      operatorCount: updated._count?.users ?? 0,
    };
  }

  /**
   * Toggles the active status of a regional center (CENTRAL_ADMIN only).
   */
  async toggleCenterStatus(id: number, userId?: number) {
    const center = await this.prisma.center.findUnique({
      where: { id },
    });
    if (!center) {
      throw new NotFoundException(`Centre régional #${id} introuvable.`);
    }

    const updated = await this.prisma.center.update({
      where: { id },
      data: {
        isActive: !center.isActive,
      },
      include: {
        _count: {
          select: {
            students: true,
            users: {
              where: { isActive: true },
            },
          },
        },
      },
    });

    if (userId) {
      await this.prisma.auditLog.create({
        data: {
          userId,
          action: 'CENTER_STATUS_TOGGLED',
          entityType: 'Center',
          entityId: String(id),
          metadata: {
            code: updated.code,
            nameFr: updated.nameFr,
            previousStatus: center.isActive,
            newStatus: updated.isActive,
          },
        },
      });
    }

    return {
      ...updated,
      studentCount: updated._count?.students ?? 0,
      operatorCount: updated._count?.users ?? 0,
    };
  }

  /**
   * Retrieves single regional center by ID with aggregated student, document, and operator metrics.
   */
  async findCenterById(id: number) {
    const center = await this.prisma.center.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            students: true,
            imports: true,
            users: {
              where: { isActive: true },
            },
          },
        },
      },
    });

    if (!center) {
      throw new NotFoundException(`Centre régional #${id} introuvable.`);
    }

    const documentsCount = await this.prisma.studentDocument.count({
      where: {
        student: {
          centerId: id,
        },
      },
    });

    const l3Count = await this.prisma.student.count({
      where: {
        centerId: id,
        level: DegreeLevel.L3,
      },
    });

    const m2Count = await this.prisma.student.count({
      where: {
        centerId: id,
        level: DegreeLevel.M2,
      },
    });

    return {
      ...center,
      studentCount: center._count?.students ?? 0,
      documentsCount,
      importBatchCount: (center as any)._count?.imports ?? 0,
      operatorCount: center._count?.users ?? 0,
      l3Count,
      m2Count,
    };
  }

  /**
   * Action 1 Danger Zone: Vider le Coffre-Fort Documentaire
   * Deletes all scanned PDFs/files for this center, keeping the students.
   * Resets student completeness status to RED and validation to NOT_READY.
   */
  async clearCenterDocuments(id: number, userId?: number) {
    const center = await this.prisma.center.findUnique({ where: { id } });
    if (!center) {
      throw new NotFoundException(`Centre régional #${id} introuvable.`);
    }

    const activeYear = await this.prisma.academicYear.findFirst({
      where: { isCurrent: true, status: YearStatus.ACTIVE },
    });
    if (!activeYear) {
      throw new BadRequestException(
        "Aucune campagne académique active modifiable n'est configurée pour autoriser la suppression.",
      );
    }

    // 1. Find physical files for active year only and scrub from disk
    const docsToDelete = await this.prisma.studentDocument.findMany({
      where: {
        student: {
          centerId: id,
          academicYearId: activeYear.id,
        },
      },
      select: { storagePath: true },
    });

    for (const doc of docsToDelete) {
      if (doc.storagePath) {
        await this.storageService.deleteObject(doc.storagePath).catch(() => {});
      }
    }

    // 2. Delete database records strictly for active year
    const deleted = await this.prisma.studentDocument.deleteMany({
      where: {
        student: {
          centerId: id,
          academicYearId: activeYear.id,
        },
      },
    });

    await this.prisma.student.updateMany({
      where: {
        centerId: id,
        academicYearId: activeYear.id,
      },
      data: {
        completenessStatus: CompletenessStatus.RED,
        validationStatus: ValidationStatus.NOT_READY,
      },
    });

    if (userId) {
      await this.prisma.auditLog.create({
        data: {
          userId,
          centerId: id,
          action: 'CENTER_VAULT_DOCUMENTS_CLEARED',
          entityType: 'Center',
          entityId: String(id),
          metadata: {
            centerCode: center.code,
            academicYearId: activeYear.id,
            deletedDocumentsCount: deleted.count,
            clearedAt: new Date().toISOString(),
          },
        },
      });
    }

    return {
      success: true,
      deletedCount: deleted.count,
      message: `Le coffre-fort documentaire du centre ${center.nameFr} (campagne active ${activeYear.label}) a été vidé (${deleted.count} documents supprimés).`,
    };
  }

  /**
   * Action 2 Danger Zone: Supprimer la Cohorte (Excel)
   * Deletes the imported students and associated documents for this center for the active campaign only.
   */
  async deleteCenterCohort(id: number, userId?: number) {
    const center = await this.prisma.center.findUnique({ where: { id } });
    if (!center) {
      throw new NotFoundException(`Centre régional #${id} introuvable.`);
    }

    const activeYear = await this.prisma.academicYear.findFirst({
      where: { isCurrent: true, status: YearStatus.ACTIVE },
    });
    if (!activeYear) {
      throw new BadRequestException(
        "Aucune campagne académique active modifiable n'est configurée pour autoriser la suppression.",
      );
    }

    // 1. Scrub physical document files for active year
    const docsToDelete = await this.prisma.studentDocument.findMany({
      where: {
        student: {
          centerId: id,
          academicYearId: activeYear.id,
        },
      },
      select: { storagePath: true },
    });

    for (const doc of docsToDelete) {
      if (doc.storagePath) {
        await this.storageService.deleteObject(doc.storagePath).catch(() => {});
      }
    }

    await this.prisma.studentComment.deleteMany({
      where: {
        student: {
          centerId: id,
          academicYearId: activeYear.id,
        },
      },
    });

    const deletedDocs = await this.prisma.studentDocument.deleteMany({
      where: {
        student: {
          centerId: id,
          academicYearId: activeYear.id,
        },
      },
    });

    const deletedStudents = await this.prisma.student.deleteMany({
      where: {
        centerId: id,
        academicYearId: activeYear.id,
      },
    });

    if (userId) {
      await this.prisma.auditLog.create({
        data: {
          userId,
          centerId: id,
          action: 'CENTER_COHORT_DELETED',
          entityType: 'Center',
          entityId: String(id),
          metadata: {
            centerCode: center.code,
            academicYearId: activeYear.id,
            deletedStudentsCount: deletedStudents.count,
            deletedDocumentsCount: deletedDocs.count,
            deletedAt: new Date().toISOString(),
          },
        },
      });
    }

    return {
      success: true,
      deletedStudentsCount: deletedStudents.count,
      deletedDocumentsCount: deletedDocs.count,
      message: `La cohorte étudiante du centre ${center.nameFr} (campagne active ${activeYear.label}) a été supprimée (${deletedStudents.count} étudiants, ${deletedDocs.count} documents).`,
    };
  }

  /**
   * Action 3 Danger Zone: Réinitialisation Totale (Les deux)
   * Deletes everything in the center's active vault: comments, documents, students, and import batches.
   * Strictly preserves sealed archived campaigns.
   */
  async resetCenterVault(id: number, userId?: number) {
    const center = await this.prisma.center.findUnique({ where: { id } });
    if (!center) {
      throw new NotFoundException(`Centre régional #${id} introuvable.`);
    }

    const activeYear = await this.prisma.academicYear.findFirst({
      where: { isCurrent: true, status: YearStatus.ACTIVE },
    });
    if (!activeYear) {
      throw new BadRequestException(
        "Aucune campagne académique active modifiable n'est configurée pour autoriser la réinitialisation.",
      );
    }

    // 1. Scrub physical document files for active year
    const docsToDelete = await this.prisma.studentDocument.findMany({
      where: {
        student: {
          centerId: id,
          academicYearId: activeYear.id,
        },
      },
      select: { storagePath: true },
    });

    for (const doc of docsToDelete) {
      if (doc.storagePath) {
        await this.storageService.deleteObject(doc.storagePath).catch(() => {});
      }
    }

    await this.prisma.studentComment.deleteMany({
      where: {
        student: {
          centerId: id,
          academicYearId: activeYear.id,
        },
      },
    });

    const deletedDocs = await this.prisma.studentDocument.deleteMany({
      where: {
        student: {
          centerId: id,
          academicYearId: activeYear.id,
        },
      },
    });

    const deletedStudents = await this.prisma.student.deleteMany({
      where: {
        centerId: id,
        academicYearId: activeYear.id,
      },
    });

    const deletedBatches = await (this.prisma as any).importBatch?.deleteMany({
      where: {
        centerId: id,
        academicYearId: activeYear.id,
      },
    }).catch(() => ({ count: 0 }));

    if (userId) {
      await this.prisma.auditLog.create({
        data: {
          userId,
          centerId: id,
          action: 'CENTER_VAULT_RESET_TOTAL',
          entityType: 'Center',
          entityId: String(id),
          metadata: {
            centerCode: center.code,
            academicYearId: activeYear.id,
            deletedStudentsCount: deletedStudents.count,
            deletedDocumentsCount: deletedDocs.count,
            deletedBatchesCount: deletedBatches?.count || 0,
            resetAt: new Date().toISOString(),
          },
        },
      });
    }

    return {
      success: true,
      deletedStudentsCount: deletedStudents.count,
      deletedDocumentsCount: deletedDocs.count,
      deletedBatchesCount: deletedBatches?.count || 0,
      message: `Le coffre-fort du centre ${center.nameFr} (campagne active ${activeYear.label}) a été entièrement réinitialisé (${deletedStudents.count} étudiants, ${deletedDocs.count} documents).`,
    };
  }

  /**
   * Global Danger Zone Action 1: Vider les coffres documentaires de TOUS les centres.
   * Permanently disabled to protect digital safe archives across all academic campaigns.
   */
  async clearAllCentersDocuments(userId?: number) {
    throw new ForbiddenException(
      'Opération désactivée : La suppression globale de tous les centres est désactivée par mesure de sécurité institutionnelle (Coffre-fort numérique scellé).',
    );
  }

  /**
   * Global Danger Zone Action 2: Supprimer les cohortes de TOUS les centres.
   * Permanently disabled to protect digital safe archives across all academic campaigns.
   */
  async deleteAllCentersCohorts(userId?: number) {
    throw new ForbiddenException(
      'Opération désactivée : La suppression globale de tous les centres est désactivée par mesure de sécurité institutionnelle (Coffre-fort numérique scellé).',
    );
  }

  /**
   * Global Danger Zone Action 3: Réinitialisation nationale totale.
   * Purges all student cohorts, decisions, comments, transfers, import batches, and physical documents
   * across all regional centers for the active academic campaign.
   */
  async resetAllCentersVaults(userId?: number) {
    const activeYear = await this.prisma.academicYear.findFirst({
      where: { isCurrent: true, status: YearStatus.ACTIVE },
    });
    if (!activeYear) {
      throw new BadRequestException(
        "Aucune campagne académique active modifiable n'est configurée pour autoriser la réinitialisation.",
      );
    }

    // 1. Scrub physical document files for active year across all centers
    const docsToDelete = await this.prisma.studentDocument.findMany({
      where: {
        student: {
          academicYearId: activeYear.id,
        },
      },
      select: { storagePath: true },
    });

    for (const doc of docsToDelete) {
      if (doc.storagePath) {
        await this.storageService.deleteObject(doc.storagePath).catch(() => {});
      }
    }

    // 2. Delete comments
    await this.prisma.studentComment.deleteMany({
      where: {
        student: {
          academicYearId: activeYear.id,
        },
      },
    });

    // 3. Delete transfers
    await this.prisma.transfer.deleteMany({
      where: {
        student: {
          academicYearId: activeYear.id,
        },
      },
    });

    // 4. Delete documents
    const deletedDocs = await this.prisma.studentDocument.deleteMany({
      where: {
        student: {
          academicYearId: activeYear.id,
        },
      },
    });

    // 5. Delete students
    const deletedStudents = await this.prisma.student.deleteMany({
      where: {
        academicYearId: activeYear.id,
      },
    });

    // 6. Delete import batches
    const deletedBatches = await (this.prisma as any).importBatch?.deleteMany({
      where: {
        academicYearId: activeYear.id,
      },
    }).catch(() => ({ count: 0 }));

    if (userId) {
      await this.prisma.auditLog.create({
        data: {
          userId,
          action: 'GLOBAL_VAULT_RESET_TOTAL',
          entityType: 'AcademicYear',
          entityId: String(activeYear.id),
          metadata: {
            academicYearId: activeYear.id,
            academicYearLabel: activeYear.label,
            deletedStudentsCount: deletedStudents.count,
            deletedDocumentsCount: deletedDocs.count,
            deletedBatchesCount: deletedBatches?.count || 0,
            resetAt: new Date().toISOString(),
          },
        },
      });
    }

    return {
      success: true,
      deletedStudentsCount: deletedStudents.count,
      deletedDocumentsCount: deletedDocs.count,
      deletedBatchesCount: deletedBatches?.count || 0,
      message: `La réinitialisation nationale totale pour la campagne ${activeYear.label} a été exécutée avec succès (${deletedStudents.count} étudiants et ${deletedDocs.count} documents supprimés).`,
    };
  }

  /**
   * Queries active specialties, optionally filtered by degree level (L3 or M2).
   */
  async findSpecialties(level?: DegreeLevel | 'L3' | 'M2') {
    return this.prisma.specialty.findMany({
      where: {
        isActive: true,
        ...(level ? { level: level as DegreeLevel } : {}),
      },
      orderBy: [
        { level: 'asc' },
        { nameFr: 'asc' },
      ],
      select: {
        id: true,
        code: true,
        nameFr: true,
        nameAr: true,
        level: true,
        domainAr: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  /**
   * Inserts a new specialty record into the Specialty table for the Central Admin.
   */
  async createSpecialty(dto: {
    code: string;
    nameFr: string;
    nameAr: string;
    level: DegreeLevel | 'L3' | 'M2';
    domainAr: string;
  }) {
    const existing = await this.prisma.specialty.findUnique({
      where: { code: dto.code },
    });

    if (existing) {
      throw new ConflictException(
        `Une spécialité portant le code "${dto.code}" existe déjà.`,
      );
    }

    return this.prisma.specialty.create({
      data: {
        code: dto.code,
        nameFr: dto.nameFr,
        nameAr: dto.nameAr,
        level: dto.level as DegreeLevel,
        domainAr: dto.domainAr,
        isActive: true,
      },
    });
  }

  /**
   * Returns all academic years with live aggregated statistics.
   */
  async findAcademicYears() {
    const years = await this.prisma.academicYear.findMany({
      where: {
        NOT: [
          { label: { startsWith: 'TEST' } },
          { label: { startsWith: 'ARCHIVE-TEST' } },
        ],
      },
      orderBy: [
        { isCurrent: 'desc' },
        { label: 'desc' },
      ],
    });

    const results = await Promise.all(
      years.map(async (year) => {
        const [
          totalStudents,
          completCount,
          validatedCount,
          rejectedCount,
          pendingAuditCount,
          documentsCount,
        ] = await Promise.all([
          this.prisma.student.count({ where: { academicYearId: year.id } }),
          this.prisma.student.count({
            where: { academicYearId: year.id, completenessStatus: CompletenessStatus.GREEN },
          }),
          this.prisma.student.count({
            where: { academicYearId: year.id, validationStatus: ValidationStatus.VALIDATED },
          }),
          this.prisma.student.count({
            where: {
              academicYearId: year.id,
              validationStatus: { in: [ValidationStatus.REJECTED, ValidationStatus.REVISION_REQUIRED] },
            },
          }),
          this.prisma.student.count({
            where: { academicYearId: year.id, validationStatus: ValidationStatus.PENDING_AUDIT },
          }),
          this.prisma.studentDocument.count({
            where: { student: { academicYearId: year.id }, isCurrent: true },
          }),
        ]);

        return {
          id: year.id,
          label: year.label,
          isCurrent: year.isCurrent,
          status: year.status,
          archivedAt: year.archivedAt,
          createdAt: year.createdAt,
          updatedAt: year.updatedAt,
          totalStudents,
          completCount,
          validatedCount,
          rejectedCount,
          pendingAuditCount,
          documentsCount,
        };
      }),
    );

    return results;
  }

  /**
   * Executes academic year rollover:
   * Archives current campaign, creates/activates the new campaign, and copies requirement rules.
   */
  async rolloverAcademicYear(dto: { newYearLabel: string }, userId?: number) {
    const label = dto.newYearLabel?.trim();
    if (!label) {
      throw new BadRequestException("Le libellé de la nouvelle année universitaire est obligatoire (ex. '2027-2028').");
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Get currently active academic year
      const currentYear = await tx.academicYear.findFirst({
        where: { isCurrent: true },
      });

      let archivedSummary: any = null;

      // 2. Archive current year if it exists with coordinated exclusive row lock (FOR UPDATE)
      if (currentYear) {
        if (typeof tx.$queryRawUnsafe === 'function') {
          await tx.$queryRawUnsafe(
            'SELECT id FROM "AcademicYear" WHERE id = $1 FOR UPDATE',
            currentYear.id,
          );
        }

        const [totalStudents, validatedCount, rejectedCount, documentsCount] = await Promise.all([
          tx.student.count({ where: { academicYearId: currentYear.id } }),
          tx.student.count({ where: { academicYearId: currentYear.id, validationStatus: ValidationStatus.VALIDATED } }),
          tx.student.count({
            where: {
              academicYearId: currentYear.id,
              validationStatus: { in: [ValidationStatus.REJECTED, ValidationStatus.REVISION_REQUIRED] },
            },
          }),
          tx.studentDocument.count({ where: { student: { academicYearId: currentYear.id } } }),
        ]);

        archivedSummary = {
          yearId: currentYear.id,
          label: currentYear.label,
          totalStudents,
          validatedCount,
          rejectedCount,
          documentsCount,
          archivedAt: new Date().toISOString(),
        };

        await tx.academicYear.update({
          where: { id: currentYear.id },
          data: {
            isCurrent: false,
            status: YearStatus.ARCHIVED,
            archivedAt: new Date(),
          },
        });

        // Close / resolve any pending transfers belonging to the archived promotion
        await tx.transfer.updateMany({
          where: {
            status: TransferStatus.PENDING,
            student: { academicYearId: currentYear.id },
          },
          data: {
            status: TransferStatus.REJECTED,
            reason: "Campagne universitaire clôturée et archivée",
          },
        });
      }

      // 3. Mark any other active years as inactive and sealed
      await tx.academicYear.updateMany({
        where: { isCurrent: true },
        data: { isCurrent: false, status: YearStatus.ARCHIVED, archivedAt: new Date() },
      });

      // 4. Create or activate the new year (enforces one-way archive flow: DRAFT -> ACTIVE -> ARCHIVED)
      let newYear = await tx.academicYear.findUnique({
        where: { label },
      });

      if (newYear) {
        if (
          newYear.status === YearStatus.ARCHIVED ||
          newYear.status === YearStatus.CLOSED ||
          newYear.archivedAt !== null
        ) {
          throw new BadRequestException(
            `Impossible de réactiver une année universitaire clôturée et archivée (${newYear.label}). Le registre de cette promotion est scellé de manière définitive et irréversible.`,
          );
        }
        newYear = await tx.academicYear.update({
          where: { id: newYear.id },
          data: {
            isCurrent: true,
            status: YearStatus.ACTIVE,
          },
        });
      } else {
        newYear = await tx.academicYear.create({
          data: {
            label,
            isCurrent: true,
            status: YearStatus.ACTIVE,
          },
        });
      }

      // 5. Clone requirements from currentYear into newYear if newYear has no requirements
      if (currentYear) {
        const existingReqCount = await tx.requirement.count({
          where: { academicYearId: newYear.id },
        });

        if (existingReqCount === 0) {
          const previousRequirements = await tx.requirement.findMany({
            where: { academicYearId: currentYear.id },
          });

          for (const req of previousRequirements) {
            await tx.requirement.create({
              data: {
                academicYearId: newYear.id,
                level: req.level,
                specialty: req.specialty,
                documentTypeId: req.documentTypeId,
                isRequired: req.isRequired,
              },
            });
          }
        }
      }

      // 6. Record in AuditLog
      await tx.auditLog.create({
        data: {
          userId,
          action: 'ACADEMIC_YEAR_ROLLOVER',
          entityType: 'AcademicYear',
          entityId: String(newYear.id),
          metadata: {
            previousYear: currentYear ? { id: currentYear.id, label: currentYear.label } : null,
            newYear: { id: newYear.id, label: newYear.label },
            archivedSummary,
            timestamp: new Date().toISOString(),
          },
        },
      });

      return {
        success: true,
        message: `Clôture effectuée avec succès. L'année universitaire ${newYear.label} est désormais active.`,
        newYear,
        archivedSummary,
      };
    });
  }

  /**
   * Activates a specific academic year (CENTRAL_ADMIN only).
   * Enforces strict, one-way digital safe archiving:
   * An academic year state can only flow forward: DRAFT/NEW -> ACTIVE -> ARCHIVED.
   * Once CLOSED or ARCHIVED, it is permanently read-only and sealed.
   */
  async activateAcademicYear(yearId: number, userId?: number) {
    return this.prisma.$transaction(async (tx) => {
      const targetYear = await tx.academicYear.findUnique({
        where: { id: yearId },
      });

      if (!targetYear) {
        throw new NotFoundException(`Année universitaire introuvable (ID: ${yearId}).`);
      }

      // Enforce strict one-way archive guard:
      // If the target academic year's current status is ARCHIVED or CLOSED, reject immediately.
      if (
        targetYear.status === YearStatus.ARCHIVED ||
        targetYear.status === YearStatus.CLOSED ||
        targetYear.archivedAt !== null
      ) {
        throw new BadRequestException(
          `Impossible de réactiver une année universitaire clôturée et archivée (${targetYear.label}). Le coffre-fort numérique de cette promotion est scellé de manière définitive et irréversible.`
        );
      }

      if (targetYear.isCurrent && targetYear.status === YearStatus.ACTIVE) {
        return {
          success: true,
          message: `L'année universitaire ${targetYear.label} est déjà active.`,
          year: targetYear,
        };
      }

      // Set all other active years to archived and record archivedAt timestamp
      await tx.academicYear.updateMany({
        where: { id: { not: yearId }, isCurrent: true },
        data: { isCurrent: false, status: YearStatus.ARCHIVED, archivedAt: new Date() },
      });

      const updatedYear = await tx.academicYear.update({
        where: { id: yearId },
        data: { isCurrent: true, status: YearStatus.ACTIVE },
      });

      await tx.auditLog.create({
        data: {
          userId,
          action: 'ACADEMIC_YEAR_ACTIVATED',
          entityType: 'AcademicYear',
          entityId: String(yearId),
          metadata: {
            activatedYear: { id: updatedYear.id, label: updatedYear.label },
            timestamp: new Date().toISOString(),
          },
        },
      });

      return {
        success: true,
        message: `L'année universitaire ${updatedYear.label} est désormais définie comme active.`,
        year: updatedYear,
      };
    });
  }

  /**
   * Deletes a specialty from the catalog.
   */
  async deleteSpecialty(id: number) {
    const specialty = await this.prisma.specialty.findUnique({
      where: { id },
    });

    if (!specialty) {
      throw new NotFoundException(`Spécialité #${id} introuvable.`);
    }

    // Delete any exceptions referencing this specialty
    await this.prisma.documentSpecialtyException.deleteMany({
      where: { specialtyId: id },
    });

    await this.prisma.specialty.delete({
      where: { id },
    });

    return {
      success: true,
      message: `La spécialité "${specialty.nameFr}" a été supprimée avec succès.`,
    };
  }

  /**
   * Deletes an academic year.
   */
  async deleteAcademicYear(id: number) {
    const year = await this.prisma.academicYear.findUnique({
      where: { id },
      include: {
        _count: {
          select: { students: true },
        },
      },
    });

    if (!year) {
      throw new NotFoundException(`Année universitaire #${id} introuvable.`);
    }

    if (
      year.status === YearStatus.ARCHIVED ||
      year.status === YearStatus.CLOSED ||
      year.archivedAt !== null
    ) {
      throw new BadRequestException("Impossible de supprimer une année universitaire clôturée et archivée.");
    }

    if (year.isCurrent) {
      throw new BadRequestException("Impossible de supprimer la campagne universitaire actuellement active.");
    }

    if (year._count.students > 0) {
      throw new BadRequestException(
        `Impossible de supprimer l'année "${year.label}" car elle contient ${year._count.students} dossier(s) étudiant(s).`,
      );
    }

    // Delete related requirements
    await this.prisma.requirement.deleteMany({
      where: { academicYearId: id },
    });

    await this.prisma.academicYear.delete({
      where: { id },
    });

    return {
      success: true,
      message: `L'année universitaire "${year.label}" a été supprimée avec succès.`,
    };
  }
}
