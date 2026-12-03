import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role, YearStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { DocumentsService } from '../documents/documents.service.js';
import { lockAndAssertCampaignMutable } from '../common/campaign-rules.js';
import { recomputeStudentStatus } from '../common/document-requirements.js';

@Injectable()
export class ForeignStudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documentsService: DocumentsService,
  ) {}

  /**
   * Marks (or un-marks) students as foreign and immediately recomputes their dossier:
   * new foreign-only mandatory pieces can make a complete / validated dossier incomplete,
   * and un-marking can make it complete again.
   */
  async setForeignStatus(studentIds: number[], isForeign: boolean, userId: number, userRole?: Role | string) {
    const ids = Array.from(new Set(studentIds.filter((n) => Number.isInteger(n) && n > 0)));
    if (ids.length === 0) {
      throw new BadRequestException('Aucun étudiant sélectionné.');
    }

    // Sub-auditors may only change students inside their assigned center/level scope
    const subScopes =
      userRole === Role.SUB_AUDITOR
        ? await this.prisma.auditorScope.findMany({ where: { userId }, select: { centerId: true, level: true } })
        : null;

    const results: {
      id: number;
      matricule: string;
      updated: boolean;
      error?: string;
      before?: { completenessStatus: string; validationStatus: string };
      after?: { completenessStatus: string; validationStatus: string };
    }[] = [];

    for (const id of ids) {
      try {
        const outcome = await this.prisma.$transaction(async (tx) => {
          const student = await tx.student.findUnique({
            where: { id },
            select: { id: true, matricule: true, academicYearId: true, centerId: true, level: true, isForeign: true },
          });
          if (!student) throw new NotFoundException(`Étudiant introuvable (ID: ${id}).`);
          if (subScopes && !subScopes.some((s) => s.centerId === student.centerId && s.level === student.level)) {
            throw new ForbiddenException(
              `Accès refusé : l'étudiant ${student.matricule} n'est pas dans votre périmètre d'audit assigné.`,
            );
          }

          await lockAndAssertCampaignMutable(tx, student.academicYearId, `l'étudiant #${id}`);

          if (student.isForeign === isForeign) {
            return { matricule: student.matricule, updated: false };
          }

          await tx.student.update({ where: { id }, data: { isForeign } });
          const recompute = await recomputeStudentStatus(tx, id);

          await tx.auditLog.create({
            data: {
              userId,
              centerId: student.centerId,
              action: isForeign ? 'STUDENT_MARKED_FOREIGN' : 'STUDENT_UNMARKED_FOREIGN',
              entityType: 'Student',
              entityId: String(id),
              metadata: {
                matricule: student.matricule,
                isForeign,
                before: recompute?.before,
                after: recompute?.after,
              },
            },
          });

          return {
            matricule: student.matricule,
            updated: true,
            before: recompute?.before,
            after: recompute?.after,
          };
        });
        results.push({ id, ...outcome });
      } catch (err: any) {
        results.push({ id, matricule: '', updated: false, error: err?.message || 'Erreur' });
      }
    }

    return {
      updatedCount: results.filter((r) => r.updated).length,
      failedCount: results.filter((r) => r.error).length,
      statusChangedCount: results.filter(
        (r) => r.updated && r.before && r.after && r.before.validationStatus !== r.after.validationStatus,
      ).length,
      results,
    };
  }

  /** Foreign-only document types (with their L3/M2 rules and specialty exceptions). */
  async listForeignDocumentTypes() {
    const all = await this.documentsService.findDocumentTypes();
    return all.filter((dt: any) => dt.isForeignOnly);
  }

  async createForeignDocumentType(
    dto: { code?: string; nameFr: string; nameAr: string; isMandatoryForL3?: boolean; isMandatoryForM2?: boolean },
    userId: number,
  ) {
    const code =
      (dto.code && dto.code.trim()) ||
      'FOREIGN_' +
        dto.nameFr
          .normalize('NFD')
          .replace(/[̀-ͯ]/g, '')
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 40);

    const created = await this.documentsService.createDocumentType(
      {
        code,
        nameFr: dto.nameFr,
        nameAr: dto.nameAr,
        isMandatoryForL3: dto.isMandatoryForL3,
        isMandatoryForM2: dto.isMandatoryForM2,
        isForeignOnly: true,
      },
      userId,
    );
    const recomputed = await this.recomputeForeignStudents();
    return { documentType: created, ...recomputed };
  }

  async updateForeignDocumentType(
    id: number,
    dto: { isMandatoryForL3?: boolean; isMandatoryForM2?: boolean; isActive?: boolean },
    userId: number,
  ) {
    await this.assertForeignOnly(id);
    const updated = await this.documentsService.updateDocumentType(id, dto, userId);
    const recomputed = await this.recomputeForeignStudents();
    return { documentType: updated, ...recomputed };
  }

  async deleteForeignDocumentType(id: number, userId: number) {
    await this.assertForeignOnly(id);
    const result = await this.documentsService.deleteDocumentType(id, userId);
    const recomputed = await this.recomputeForeignStudents();
    return { ...result, ...recomputed };
  }

  private async assertForeignOnly(id: number) {
    const dt = await this.prisma.documentType.findUnique({ where: { id }, select: { isForeignOnly: true } });
    if (!dt) throw new NotFoundException(`Type de document introuvable (ID: ${id}).`);
    if (!dt.isForeignOnly) {
      throw new BadRequestException(
        'Ce document n’est pas spécifique aux étudiants étrangers : il se gère depuis la configuration des documents (administration).',
      );
    }
  }

  /**
   * Foreign-only requirements changed: re-evaluate every foreign student of the current,
   * still-open campaign (archived campaigns stay sealed).
   */
  private async recomputeForeignStudents() {
    const year = await this.prisma.academicYear.findFirst({
      where: { isCurrent: true, status: YearStatus.ACTIVE },
      select: { id: true },
    });
    if (!year) return { recomputedStudents: 0, statusChangedCount: 0 };

    const students = await this.prisma.student.findMany({
      where: { academicYearId: year.id, isForeign: true },
      select: { id: true },
    });

    let statusChangedCount = 0;
    for (const s of students) {
      const r = await this.prisma.$transaction(async (tx) => {
        await lockAndAssertCampaignMutable(tx, year.id, `l'étudiant #${s.id}`);
        return recomputeStudentStatus(tx, s.id);
      });
      if (r?.changed && r.before.validationStatus !== r.after.validationStatus) statusChangedCount++;
    }
    return { recomputedStudents: students.length, statusChangedCount };
  }
}
