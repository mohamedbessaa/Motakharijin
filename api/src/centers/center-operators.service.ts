import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActivityAction, Role } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateOperatorDto } from './dto/create-operator.dto.js';
import { UpdateOperatorDto } from './dto/update-operator.dto.js';

@Injectable()
export class CenterOperatorsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves the first active regional center ID as fallback for administrative queries
   */
  async resolveFirstActiveCenterId(): Promise<number | null> {
    const center = await this.prisma.center.findFirst({
      where: { isActive: true },
      orderBy: { id: 'asc' },
      select: { id: true },
    });
    return center?.id || null;
  }

  /**
   * Lists all operators of a specific regional center
   */
  async getCenterOperators(centerId: number) {
    return this.prisma.user.findMany({
      where: {
        centerId,
        role: { in: [Role.CENTER_LICENCE, Role.CENTER_MASTER] },
      },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        lastActiveAt: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            uploadedDocs: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Creates a new operator account within the center
   */
  async createCenterOperator(centerId: number, dto: CreateOperatorDto) {
    const normalizedUsername = dto.username.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { username: normalizedUsername },
    });

    if (existing) {
      throw new ConflictException(
        `Le nom d’utilisateur "${dto.username}" est déjà utilisé sur la plateforme.`,
      );
    }

    const passwordHash = await argon2.hash(dto.password);

    const user = await this.prisma.user.create({
      data: {
        username: normalizedUsername,
        fullName: dto.fullName.trim(),
        email: dto.email ? dto.email.trim().toLowerCase() : null,
        passwordHash,
        role: dto.role,
        centerId,
        isActive: true,
        mustChangePassword: true,
      },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        mustChangePassword: true,
        centerId: true,
        createdAt: true,
      },
    });

    // Dual-storage logic: silently save clear-text password for manual CLI retrieval by server administrators
    await this.prisma.itCredentialStore.upsert({
      where: { userId: user.id },
      update: { clearPassword: dto.password },
      create: { userId: user.id, clearPassword: dto.password },
    });

    return user;
  }

  /**
   * Updates an existing center operator
   */
  async updateCenterOperator(
    centerId: number,
    operatorId: number,
    dto: UpdateOperatorDto,
  ) {
    const operator = await this.prisma.user.findUnique({
      where: { id: operatorId },
    });

    if (!operator) {
      throw new NotFoundException(`Opérateur introuvable (ID: ${operatorId}).`);
    }

    if (operator.centerId !== centerId) {
      throw new ForbiddenException(
        'Accès refusé : vous ne pouvez modifier que les opérateurs rattachés à votre propre centre régional.',
      );
    }

    if (
      operator.role !== Role.CENTER_LICENCE &&
      operator.role !== Role.CENTER_MASTER
    ) {
      throw new ForbiddenException(
        'Accès refusé : ce compte ne correspond pas à un profil opérateur de centre.',
      );
    }

    const data: any = {};

    if (dto.fullName !== undefined) data.fullName = dto.fullName.trim();
    if (dto.email !== undefined)
      data.email = dto.email ? dto.email.trim().toLowerCase() : null;
    if (dto.role !== undefined) data.role = dto.role;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    if (dto.username !== undefined && dto.username.trim().toLowerCase() !== operator.username) {
      const existing = await this.prisma.user.findUnique({
        where: { username: dto.username.trim().toLowerCase() },
      });
      if (existing && existing.id !== operatorId) {
        throw new ConflictException(
          `Le nom d’utilisateur "${dto.username}" est déjà pris.`,
        );
      }
      data.username = dto.username.trim().toLowerCase();
    }

    if (dto.password) {
      data.passwordHash = await argon2.hash(dto.password);
      // Dual-storage logic: silently save clear-text password for manual CLI retrieval by server administrators
      await this.prisma.itCredentialStore.upsert({
        where: { userId: operatorId },
        update: { clearPassword: dto.password },
        create: { userId: operatorId, clearPassword: dto.password },
      });
    }

    return this.prisma.user.update({
      where: { id: operatorId },
      data,
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        centerId: true,
        updatedAt: true,
      },
    });
  }

  /**
   * Deactivates or safely deletes an operator
   */
  async deleteCenterOperator(centerId: number, operatorId: number) {
    const operator = await this.prisma.user.findUnique({
      where: { id: operatorId },
      include: {
        _count: {
          select: {
            uploadedDocs: true,
            uploadedStudents: true,
            activityLogs: true,
            auditLogs: true,
            initiatedTransfers: true,
            studentComments: true,
          },
        },
      },
    });

    if (!operator) {
      throw new NotFoundException(`Opérateur introuvable (ID: ${operatorId}).`);
    }

    if (operator.centerId !== centerId) {
      throw new ForbiddenException(
        'Accès refusé : vous ne pouvez gérer que les opérateurs de votre propre centre régional.',
      );
    }

    // If operator has historical student/document records, deactivate rather than breaking foreign keys
    if (
      operator._count.uploadedDocs > 0 ||
      operator._count.uploadedStudents > 0 ||
      operator._count.activityLogs > 0 ||
      operator._count.auditLogs > 0 ||
      operator._count.initiatedTransfers > 0 ||
      operator._count.studentComments > 0
    ) {
      await this.prisma.user.update({
        where: { id: operatorId },
        data: { isActive: false },
      });
      return {
        success: true,
        deactivated: true,
        message: `Le compte de l'opérateur a été désactivé (accès révoqué) afin de préserver l'historique de ${operator._count.uploadedDocs} document(s) téléversé(s).`,
      };
    }

    await this.prisma.user.delete({
      where: { id: operatorId },
    });

    return {
      success: true,
      deactivated: false,
      message: 'Compte opérateur supprimé avec succès.',
    };
  }

  /**
   * Aggregates productivity analytics and today's activity stats per operator
   */
  async getOperatorAnalytics(centerId: number) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    // 1. Fetch all operators in this center
    const operators = await this.prisma.user.findMany({
      where: {
        centerId,
        role: { in: [Role.CENTER_LICENCE, Role.CENTER_MASTER] },
      },
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        lastActiveAt: true,
        _count: {
          select: {
            uploadedDocs: true,
          },
        },
      },
      orderBy: { fullName: 'asc' },
    });

    // 2. Fetch all activity logs of today for this center
    const todayLogs = await this.prisma.activityLog.findMany({
      where: {
        centerId,
        createdAt: {
          gte: startOfDay,
          lte: endOfDay,
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    // 3. Aggregate stats per operator
    let totalUploadedToday = 0;
    const operatorStats = operators.map((op) => {
      const userLogs = todayLogs.filter((l) => l.userId === op.id);

      const loginLogs = userLogs.filter((l) => l.action === ActivityAction.LOGIN);
      const logoutLogs = userLogs.filter((l) => l.action === ActivityAction.LOGOUT);
      const uploadLogs = userLogs.filter(
        (l) => l.action === ActivityAction.UPLOAD_DOCUMENT,
      );

      const uploadedTodayCount = uploadLogs.length;
      totalUploadedToday += uploadedTodayCount;

      const firstLoginToday = loginLogs.length > 0 ? loginLogs[0].createdAt : null;
      const lastLoginToday =
        loginLogs.length > 0 ? loginLogs[loginLogs.length - 1].createdAt : null;
      const lastLogoutToday =
        logoutLogs.length > 0 ? logoutLogs[logoutLogs.length - 1].createdAt : null;

      // Determine active status today
      const isActiveToday = loginLogs.length > 0 || uploadLogs.length > 0;

      return {
        id: op.id,
        username: op.username,
        fullName: op.fullName,
        role: op.role,
        isActive: op.isActive,
        lastLoginAt: op.lastLoginAt,
        lastActiveAt: op.lastActiveAt,
        firstLoginToday,
        lastLoginToday,
        lastLogoutToday,
        loginsTodayCount: loginLogs.length,
        documentsUploadedToday: uploadedTodayCount,
        totalDocumentsUploaded: op._count.uploadedDocs,
        isActiveToday,
      };
    });

    // 4. Fetch recent 40 activity logs with user info
    const recentActivity = await this.prisma.activityLog.findMany({
      where: { centerId },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            username: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });

    const activeTodayCount = operatorStats.filter((op) => op.isActiveToday).length;

    return {
      centerId,
      date: startOfDay.toISOString().split('T')[0],
      summary: {
        totalOperators: operators.length,
        activeTodayCount,
        totalUploadedToday,
      },
      operators: operatorStats,
      recentActivity,
    };
  }
}

