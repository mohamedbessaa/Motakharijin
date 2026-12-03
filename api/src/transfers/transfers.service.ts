import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { InitiateTransferDto } from './dto/initiate-transfer.dto.js';
import { Role, TransferStatus, DegreeLevel } from '@prisma/client';
import {
  assertCampaignMutable,
  lockAndAssertCampaignMutable,
  MUTABLE_CAMPAIGN_CONDITION,
} from '../common/campaign-rules.js';

@Injectable()
export class TransfersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Initiates and executes a student transfer directly.
   * Both Center operators and Auditors / Admins perform transfers directly
   * without requiring prior approval from the Central Auditor (SDED).
   * The student's official center is immediately reassigned to the destination center,
   * and the complete transfer ledger and audit trail are logged for auditor oversight.
   */
  async initiateTransfer(dto: InitiateTransferDto, user: any) {
    // 1. Validate destination center
    const destinationCenter = await this.prisma.center.findUnique({
      where: { id: dto.toCenterId },
    });

    if (!destinationCenter || !destinationCenter.isActive) {
      throw new BadRequestException('Le centre de destination spécifié est introuvable ou inactif.');
    }

    // 2. Validate student exists and belongs to active academic year
    const student = await this.prisma.student.findUnique({
      where: { id: dto.studentId },
      include: { center: true, academicYear: true },
    });

    if (!student) {
      throw new NotFoundException("L'étudiant spécifié est introuvable.");
    }

    assertCampaignMutable(student.academicYear, `l'étudiant #${student.id}`);

    // 3. Prevent transferring to the current center
    if (student.centerId === dto.toCenterId) {
      throw new BadRequestException(
        "Le centre de destination doit être différent du centre actuel de l'étudiant."
      );
    }

    // 4. Role-based checks
    if (user.role === Role.CENTER_LICENCE || user.role === Role.CENTER_MASTER) {
      if (!user.centerId || student.centerId !== user.centerId) {
        throw new ForbiddenException(
          'Vous ne pouvez effectuer un transfert que pour les étudiants de votre propre centre régional.'
        );
      }
      if (user.role === Role.CENTER_LICENCE && student.level !== DegreeLevel.L3) {
        throw new ForbiddenException(
          "En tant qu'opérateur Licence, vous ne pouvez transférer que des étudiants de Licence."
        );
      }
      if (user.role === Role.CENTER_MASTER && student.level !== DegreeLevel.M2) {
        throw new ForbiddenException(
          "En tant qu'opérateur Master, vous ne pouvez transférer que des étudiants de Master."
        );
      }
    } else if (user.role === Role.SUPER_OPERATOR) {
      if (!user.centerId || student.centerId !== user.centerId) {
        throw new ForbiddenException(
          'Vous ne pouvez effectuer un transfert que pour les étudiants de votre propre centre régional.'
        );
      }
    } else if (
      user.role === Role.CENTRAL_AUDITOR ||
      user.role === Role.CENTRAL_ADMIN
    ) {
      // Central administration possess national jurisdiction across all centers
    } else if (user.role === Role.SUB_AUDITOR) {
      // Sub-Auditors are strictly restricted to their assigned perimeters in AuditorScope
      const scopes = await this.prisma.auditorScope.findMany({
        where: { userId: user.id },
      });
      const allowedOrigin = scopes.some(
        (s) => s.centerId === student.centerId && s.level === student.level,
      );
      const allowedDestination = scopes.some(
        (s) => s.centerId === dto.toCenterId && s.level === student.level,
      );
      if (!allowedOrigin && !allowedDestination) {
        throw new ForbiddenException(
          "Accès refusé : ce transfert concerne un étudiant et un centre hors de votre périmètre d'audit assigné.",
        );
      }
    } else {
      throw new ForbiddenException(
        "Vous n'êtes pas autorisé à initier un transfert d'étudiant."
      );
    }

    // 5. Direct execution for all authorized roles using coordinated row-level locking
    const directTransfer = await this.prisma.$transaction(async (tx) => {
      // Coordinated PostgreSQL row-level lock (FOR SHARE) on AcademicYear
      await lockAndAssertCampaignMutable(tx, student.academicYearId, `l'étudiant #${student.id}`);

      const transfer = await tx.transfer.create({
        data: {
          studentId: student.id,
          fromCenterId: student.centerId,
          toCenterId: dto.toCenterId,
          initiatedById: user.id,
          approvedById: user.id,
          status: TransferStatus.APPROVED,
          reason: dto.reason?.trim() || null,
        },
        include: {
          student: true,
          fromCenter: true,
          toCenter: true,
          initiatedBy: {
            select: { id: true, fullName: true, username: true, role: true },
          },
          approvedBy: {
            select: { id: true, fullName: true, username: true, role: true },
          },
        },
      });

      // Update student's actual center immediately with atomic digital safe check
      const updateResult = await tx.student.updateMany({
        where: {
          id: student.id,
          academicYear: MUTABLE_CAMPAIGN_CONDITION,
        },
        data: { centerId: dto.toCenterId },
      });

      if (updateResult.count === 0) {
        throw new ForbiddenException(
          "Opération rejetée : la campagne académique de cet étudiant est scellée ou non modifiable (Coffre-fort numérique)."
        );
      }

      // Log the direct transfer in the audit trail
      await tx.auditLog.create({
        data: {
          userId: user.id,
          centerId: user.centerId || student.centerId,
          action: 'STUDENT_TRANSFER_DIRECT',
          entityType: 'Transfer',
          entityId: String(transfer.id),
          metadata: {
            studentId: student.id,
            studentMatricule: student.matricule,
            studentNameFr: `${student.lastNameFr} ${student.firstNameFr}`,
            fromCenterId: student.centerId,
            fromCenterCode: student.center?.code,
            toCenterId: dto.toCenterId,
            toCenterCode: destinationCenter.code,
            reason: dto.reason,
            executedByRole: user.role,
            executedByUsername: user.username,
            directTransfer: true,
          } as any,
        },
      });

      return transfer;
    });

    return directTransfer;
  }

  /**
   * Retrieves transfer ledger records.
   * Centers only see transfers involving their own center (as origin or destination).
   * Auditors / Admins see all transfers.
   */
  async findAll(user: any, filters?: { status?: TransferStatus; search?: string; academicYearId?: number }) {
    const where: any = {};

    // Center filtering: Restricted to Center Supervisor (SUPER_OPERATOR)
    if (user.role === Role.CENTER_LICENCE || user.role === Role.CENTER_MASTER) {
      throw new ForbiddenException(
        'La consultation du registre des transferts est réservée au directeur de centre.'
      );
    }

    if (user.role === Role.SUPER_OPERATOR) {
      if (!user.centerId) {
        throw new ForbiddenException('Directeur de centre sans centre régional assigné.');
      }
      where.OR = [
        { fromCenterId: user.centerId },
        { toCenterId: user.centerId },
      ];
    } else if (user.role === Role.SUB_AUDITOR) {
      const scopes = await this.prisma.auditorScope.findMany({
        where: { userId: user.id },
      });
      const centerIds = [...new Set(scopes.map((s) => s.centerId))];
      where.OR = [
        { fromCenterId: { in: centerIds } },
        { toCenterId: { in: centerIds } },
      ];
    }

    // Status filter
    if (filters?.status) {
      where.status = filters.status;
    }

    // Academic Year scoping:
    // If specific academicYearId is provided, filter by it.
    // Otherwise, default to the currently active academic year so the active section stays clean after archive!
    const studentFilter: any = {};
    if (filters?.academicYearId) {
      studentFilter.academicYearId = filters.academicYearId;
    } else {
      studentFilter.academicYear = { isCurrent: true };
    }

    // Search filter
    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim();
      studentFilter.OR = [
        { matricule: { contains: q, mode: 'insensitive' } },
        { matBac: { contains: q, mode: 'insensitive' } },
        { lastNameFr: { contains: q, mode: 'insensitive' } },
        { firstNameFr: { contains: q, mode: 'insensitive' } },
        { lastNameAr: { contains: q } },
        { firstNameAr: { contains: q } },
      ];
    }

    where.student = studentFilter;

    return this.prisma.transfer.findMany({
      where,
      include: {
        student: {
          select: {
            id: true,
            matricule: true,
            nin: true,
            matBac: true,
            bacYear: true,
            lastNameFr: true,
            firstNameFr: true,
            lastNameAr: true,
            firstNameAr: true,
            level: true,
            specialty: true,
            completenessStatus: true,
            validationStatus: true,
            centerId: true,
            academicYearId: true,
            academicYear: {
              select: {
                id: true,
                label: true,
                isCurrent: true,
              },
            },
          },
        },
        fromCenter: true,
        toCenter: true,
        initiatedBy: {
          select: { id: true, fullName: true, username: true, role: true },
        },
        approvedBy: {
          select: { id: true, fullName: true, username: true, role: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
