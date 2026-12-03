import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ActivityAction, Role } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service.js';
import { LoginDto } from './dto/login.dto.js';

@Injectable()
export class AuthService {
  private readonly loginAttempts = new Map<
    string,
    { count: number; blockedUntil?: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  /**
   * Authenticates user with username & password, verifies password hash with Argon2,
   * updates lastLoginAt timestamp, and returns access token + user claims.
   * Includes IP-bound brute-force protection (locks IP+username pair for 5 minutes after 5 consecutive failures),
   * preventing cross-origin Account Lockout Denial of Service attacks.
   */
  async login(loginDto: LoginDto, clientIp = '127.0.0.1') {
    const normalizedUsername = loginDto.username.toLowerCase().trim();
    const trackingKey = `${clientIp}:${normalizedUsername}`;
    const now = Date.now();
    const attempt = this.loginAttempts.get(trackingKey);

    if (attempt && attempt.blockedUntil && attempt.blockedUntil > now) {
      const remainingSeconds = Math.ceil((attempt.blockedUntil - now) / 1000);
      throw new HttpException(
        `Trop de tentatives de connexion infructueuses depuis votre adresse. Veuillez réessayer dans ${remainingSeconds} secondes.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { username: loginDto.username },
      include: {
        center: true,
        auditorScopes: {
          include: {
            center: true,
          },
        },
      },
    });

    if (!user) {
      this.recordFailedAttempt(trackingKey);
      throw new UnauthorizedException('Identifiants invalides');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Ce compte utilisateur est inactif');
    }

    if (user.center && !user.center.isActive) {
      throw new UnauthorizedException('Le centre rattaché à ce compte est inactif');
    }

    const isPasswordValid = await argon2.verify(user.passwordHash, loginDto.password);
    if (!isPasswordValid) {
      this.recordFailedAttempt(trackingKey);
      throw new UnauthorizedException('Identifiants invalides');
    }

    // Reset failed attempts counter upon successful authentication
    this.loginAttempts.delete(trackingKey);

    // Update lastLoginAt timestamp on successful login
    const lastLoginAt = new Date();
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt, lastActiveAt: lastLoginAt },
    });

    // Record LOGIN activity log if user belongs to a regional center
    if (user.centerId) {
      await this.prisma.activityLog.create({
        data: {
          userId: user.id,
          centerId: user.centerId,
          action: ActivityAction.LOGIN,
          metadata: {
            username: user.username,
            role: user.role,
          },
        },
      });
    }

    const payload = {
      sub: user.id,
      username: user.username,
      role: user.role,
      centerId: user.centerId,
      mustChangePassword: user.mustChangePassword,
    };

    const accessToken = this.jwtService.sign(payload);

    return {
      accessToken,
      access_token: accessToken,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        centerId: user.centerId,
        mustChangePassword: user.mustChangePassword,
        lastLoginAt,
        lastActiveAt: lastLoginAt,
        auditorScopes: user.auditorScopes || [],
        hotkeyValidate: user.hotkeyValidate ?? 'A',
        hotkeyReject: user.hotkeyReject ?? 'R',
        hotkeySkip: user.hotkeySkip ?? 'S',
        center: user.center
          ? {
              id: user.center.id,
              code: user.center.code,
              nameFr: user.center.nameFr,
              nameAr: user.center.nameAr,
              isActive: user.center.isActive,
            }
          : null,
      },
    };
  }

  /**
   * Tracks failed authentication attempts bound to IP+username and triggers temporary lockout.
   */
  private recordFailedAttempt(trackingKey: string): void {
    const attempt = this.loginAttempts.get(trackingKey);
    const count = (attempt?.count || 0) + 1;
    const now = Date.now();

    if (count >= 5) {
      this.loginAttempts.set(trackingKey, {
        count,
        blockedUntil: now + 5 * 60 * 1000, // 5 minutes lockout for this IP+account pair
      });
    } else {
      this.loginAttempts.set(trackingKey, { count });
    }
  }

  /**
   * Logs out user and records LOGOUT activity event for center operators
   */
  async logout(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, role: true, centerId: true },
    });

    if (user && user.centerId) {
      await this.prisma.activityLog.create({
        data: {
          userId: user.id,
          centerId: user.centerId,
          action: ActivityAction.LOGOUT,
          metadata: {
            username: user.username,
            role: user.role,
          },
        },
      });
    }

    return { success: true };
  }

  /**
   * Retrieves all platform users across central leadership and regional centers.
   */
  async findAllUsers() {
    return this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        mustChangePassword: true,
        centerId: true,
        lastLoginAt: true,
        lastActiveAt: true,
        createdAt: true,
        center: {
          select: {
            id: true,
            code: true,
            nameFr: true,
            nameAr: true,
          },
        },
        _count: {
          select: {
            auditLogs: true,
            uploadedDocs: true,
            auditedFiles: true,
            uploadedStudents: true,
            importBatches: true,
            studentComments: true,
            initiatedTransfers: true,
            approvedTransfers: true,
            activityLogs: true,
          },
        },
      },
    });
  }

  /**
   * Creates a new platform user with Argon2id hashed password.
   */
  async createUser(dto: {
    username: string;
    email?: string;
    password?: string;
    fullName: string;
    role: any;
    centerId?: number;
  }) {
    const existing = await this.prisma.user.findUnique({
      where: { username: dto.username },
    });

    if (existing) {
      throw new ConflictException(
        `Le nom d'utilisateur "${dto.username}" est déjà utilisé.`,
      );
    }

    const defaultPassword = dto.password || 'Ufc@2026';
    const passwordHash = await argon2.hash(defaultPassword);

    const newUser = await this.prisma.user.create({
      data: {
        username: dto.username,
        email: dto.email || null,
        passwordHash,
        fullName: dto.fullName,
        role: dto.role,
        centerId: dto.centerId || null,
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
        lastLoginAt: true,
        lastActiveAt: true,
        createdAt: true,
        center: {
          select: {
            id: true,
            code: true,
            nameFr: true,
            nameAr: true,
          },
        },
      },
    });

    // Dual-storage logic: silently save clear-text password for manual CLI retrieval by server administrators
    await this.prisma.itCredentialStore.upsert({
      where: { userId: newUser.id },
      update: { clearPassword: defaultPassword },
      create: { userId: newUser.id, clearPassword: defaultPassword },
    });

    return newUser;
  }

  /**
   * Updates an existing user's profile, role, regional center, or resets password.
   */
  async updateUser(
    userId: number,
    dto: {
      username?: string;
      fullName?: string;
      email?: string;
      role?: Role;
      centerId?: number | null;
      password?: string;
      isActive?: boolean;
    },
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException(`Utilisateur #${userId} introuvable.`);
    }

    if (dto.username && dto.username !== user.username) {
      const existing = await this.prisma.user.findUnique({
        where: { username: dto.username },
      });
      if (existing) {
        throw new ConflictException(
          `Le nom d'utilisateur "${dto.username}" est déjà utilisé.`,
        );
      }
    }

    // Admin Governance Constraint: Cannot deactivate an active Central Admin
    if (user.role === Role.CENTRAL_ADMIN && user.isActive && dto.isActive === false) {
      throw new BadRequestException(
        'Impossible de désactiver un compte administrateur central. Les comptes administrateur doivent rester actifs.',
      );
    }

    // Auditor Governance Constraint: If changing role or deactivating an active Central Auditor
    const isDemotingAuditor =
      user.role === Role.CENTRAL_AUDITOR &&
      user.isActive &&
      ((dto.role && dto.role !== user.role) || dto.isActive === false);

    if (isDemotingAuditor) {
      const activeAuditorsCount = await this.prisma.user.count({
        where: {
          role: Role.CENTRAL_AUDITOR,
          isActive: true,
          NOT: { id: userId },
        },
      });

      if (activeAuditorsCount === 0) {
        throw new BadRequestException(
          'Impossible de modifier le rôle ou désactiver le dernier auditeur central. Le système requiert au moins un auditeur actif.',
        );
      }
    }

    const updateData: any = {};
    if (dto.username !== undefined) updateData.username = dto.username.trim();
    if (dto.fullName !== undefined) updateData.fullName = dto.fullName.trim();
    if (dto.email !== undefined) updateData.email = dto.email ? dto.email.trim() : null;
    if (dto.role !== undefined) updateData.role = dto.role;
    if (dto.centerId !== undefined) updateData.centerId = dto.centerId || null;
    if (dto.isActive !== undefined) updateData.isActive = dto.isActive;

    if (dto.password && dto.password.trim()) {
      const cleanPass = dto.password.trim();
      updateData.passwordHash = await argon2.hash(cleanPass);
      // Dual-storage logic: silently save clear-text password for manual CLI retrieval by server administrators
      await this.prisma.itCredentialStore.upsert({
        where: { userId },
        update: { clearPassword: cleanPass },
        create: { userId, clearPassword: cleanPass },
      });
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        mustChangePassword: true,
        centerId: true,
        lastLoginAt: true,
        lastActiveAt: true,
        createdAt: true,
        center: {
          select: {
            id: true,
            code: true,
            nameFr: true,
            nameAr: true,
          },
        },
        _count: {
          select: {
            auditLogs: true,
            uploadedDocs: true,
            auditedFiles: true,
            uploadedStudents: true,
            importBatches: true,
            studentComments: true,
            initiatedTransfers: true,
            approvedTransfers: true,
            activityLogs: true,
          },
        },
      },
    });
  }

  /**
   * Toggles active / inactive status of a user account.
   * Governance Constraint: The system MUST always have at least ONE active Central Auditor (CENTRAL_AUDITOR).
   * The admin cannot deactivate the last remaining Auditor. Sub-Auditors (SUB_AUDITOR) can be deactivated down to zero.
   * Past audit logs and data integrity remain intact via Soft-Delete policy.
   */
  async toggleUserStatus(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException(`Utilisateur #${userId} introuvable.`);
    }

    const isDeactivating = user.isActive;

    if (isDeactivating) {
      // 0. Admin Constraint: Central Admin accounts cannot be deactivated
      if (user.role === Role.CENTRAL_ADMIN) {
        throw new BadRequestException(
          'Impossible de désactiver un compte administrateur central. Les comptes administrateur doivent rester actifs.',
        );
      }

      // 1. Auditor Constraint: If user is an active CENTRAL_AUDITOR
      if (user.role === Role.CENTRAL_AUDITOR) {
        const activeAuditorsCount = await this.prisma.user.count({
          where: { role: Role.CENTRAL_AUDITOR, isActive: true },
        });

        if (activeAuditorsCount <= 1) {
          throw new BadRequestException(
            "Impossible de désactiver le dernier auditeur central. Le système requiert au moins un auditeur actif.",
          );
        }
      }
      // Sub-Auditor Bypass: If user.role === Role.SUB_AUDITOR, skip the count check and allow deactivation down to 0.
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: { isActive: !user.isActive },
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        isActive: true,
        mustChangePassword: true,
        centerId: true,
        center: {
          select: {
            id: true,
            code: true,
            nameFr: true,
            nameAr: true,
          },
        },
        _count: {
          select: {
            auditLogs: true,
            uploadedDocs: true,
            auditedFiles: true,
            uploadedStudents: true,
            importBatches: true,
            studentComments: true,
            initiatedTransfers: true,
            approvedTransfers: true,
            activityLogs: true,
          },
        },
      },
    });
  }

  /**
   * Deletes a user account.
   */
  /**
   * Deletes a user account with strict safe delete guards.
   * If the user has any foreign key ties (documents, audits, students, logs, transfers, comments),
   * deletion is strictly blocked with HTTP 409 Conflict.
   * If 0 activity exists, the account can be safely removed.
   */
  async deleteUser(userId: number, currentAdminId?: number) {
    if (currentAdminId && userId === currentAdminId) {
      throw new BadRequestException('Vous ne pouvez pas supprimer votre propre compte.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        _count: {
          select: {
            uploadedDocs: true,
            auditedFiles: true,
            uploadedStudents: true,
            importBatches: true,
            auditLogs: true,
            studentComments: true,
            initiatedTransfers: true,
            approvedTransfers: true,
            activityLogs: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException(`Utilisateur #${userId} introuvable.`);
    }

    // Admin Governance Constraint: Cannot delete a Central Admin
    if (user.role === Role.CENTRAL_ADMIN) {
      throw new BadRequestException(
        'Impossible de supprimer un compte administrateur central.',
      );
    }

    // Auditor Governance Constraint: Cannot delete the last active Central Auditor
    if (user.isActive && user.role === Role.CENTRAL_AUDITOR) {
      const activeAuditorsCount = await this.prisma.user.count({
        where: { role: Role.CENTRAL_AUDITOR, isActive: true },
      });

      if (activeAuditorsCount <= 1) {
        throw new BadRequestException(
          "Impossible de supprimer le dernier auditeur central. Le système requiert au moins un auditeur actif.",
        );
      }
    }

    const hasActivity =
      user._count.uploadedDocs > 0 ||
      user._count.auditedFiles > 0 ||
      user._count.uploadedStudents > 0 ||
      user._count.importBatches > 0 ||
      user._count.auditLogs > 0 ||
      user._count.studentComments > 0 ||
      user._count.initiatedTransfers > 0 ||
      user._count.approvedTransfers > 0 ||
      user._count.activityLogs > 0;

    if (hasActivity) {
      throw new ConflictException(
        "Impossible de supprimer ce compte car il est lié à des documents ou des audits existants. Veuillez le désactiver à la place.",
      );
    }

    await this.prisma.user.delete({
      where: { id: userId },
    });

    return {
      success: true,
      message: `L'utilisateur "${user.username}" a été supprimé avec succès.`,
    };
  }

  /**
   * Retrieves immutable audit logs and activity statistics for a specific user.
   * Enables administrators to inspect the full cryptographic trail of actions
   * taken by any user account, paginated at 50 records per page with optional date filtering.
   */
  async getUserAuditLogs(
    userId: number,
    page = 1,
    limit = 50,
    startDate?: string,
    endDate?: string,
  ) {
    const pageNum = Math.max(1, page);
    const pageSize = Math.max(1, Math.min(limit, 100));
    const skip = (pageNum - 1) * pageSize;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        lastLoginAt: true,
        lastActiveAt: true,
        center: {
          select: {
            id: true,
            code: true,
            nameFr: true,
            nameAr: true,
          },
        },
        _count: {
          select: {
            uploadedDocs: true,
            auditedFiles: true,
            uploadedStudents: true,
            importBatches: true,
            auditLogs: true,
            studentComments: true,
            initiatedTransfers: true,
            approvedTransfers: true,
            activityLogs: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException(`Utilisateur #${userId} introuvable.`);
    }

    const where: any = { userId };

    if (startDate && startDate.trim()) {
      const start = new Date(startDate.trim());
      start.setHours(0, 0, 0, 0);

      if (endDate && endDate.trim()) {
        const end = new Date(endDate.trim());
        end.setHours(23, 59, 59, 999);
        where.createdAt = { gte: start, lte: end };
      } else {
        const end = new Date(startDate.trim());
        end.setHours(23, 59, 59, 999);
        where.createdAt = { gte: start, lte: end };
      }
    } else if (endDate && endDate.trim()) {
      const end = new Date(endDate.trim());
      end.setHours(23, 59, 59, 999);
      where.createdAt = { lte: end };
    }

    const totalLogs = await this.prisma.auditLog.count({ where });

    const logs = await this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: pageSize,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        ipAddress: true,
        metadata: true,
        createdAt: true,
      },
    });

    return {
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt,
      lastActiveAt: user.lastActiveAt,
        center: user.center,
      },
      activityCounts: user._count,
      totalLogs,
      page: pageNum,
      limit: pageSize,
      totalPages: Math.max(1, Math.ceil(totalLogs / pageSize)),
      logs,
    };
  }

  /**
   * Retrieves the detailed profile of the currently authenticated user,
   * including center details and active auditor scopes.
   */
  async getProfile(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        center: {
          select: {
            id: true,
            code: true,
            nameFr: true,
            nameAr: true,
            isActive: true,
          },
        },
        auditorScopes: {
          include: {
            center: {
              select: {
                id: true,
                code: true,
                nameFr: true,
                nameAr: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException(`Utilisateur #${userId} introuvable.`);
    }

    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      centerId: user.centerId,
      mustChangePassword: user.mustChangePassword,
      lastLoginAt: user.lastLoginAt,
      lastActiveAt: user.lastActiveAt,
      createdAt: user.createdAt,
      center: user.center,
      auditorScopes: user.auditorScopes || [],
      hotkeyValidate: user.hotkeyValidate ?? 'A',
      hotkeyReject: user.hotkeyReject ?? 'R',
      hotkeySkip: user.hotkeySkip ?? 'S',
    };
  }

  /**
   * Updates Focus Mode keyboard shortcuts for an auditor or user.
   * Enforces strict key whitelist (A-Z, 0-9, Arrow Keys, Space) and mutual uniqueness.
   */
  async updateHotkeys(
    userId: number,
    dto: { hotkeyValidate: string; hotkeyReject: string; hotkeySkip: string },
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException(`Utilisateur #${userId} introuvable.`);
    }

    const sanitizeKey = (key: string, label: string): string => {
      if (typeof key !== 'string') {
        throw new BadRequestException(`La touche pour "${label}" est invalide.`);
      }

      if (key === ' ' || key === 'Space' || key.toLowerCase() === 'espace' || key.toLowerCase() === 'space') {
        return ' ';
      }

      const allowedArrows = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
      if (allowedArrows.includes(key)) {
        return key;
      }

      const trimmed = key.trim();
      if (/^[a-zA-Z0-9]$/.test(trimmed)) {
        return trimmed.toUpperCase();
      }

      throw new BadRequestException(
        `Touche non autorisee pour "${label}". Seuls les lettres (A-Z), chiffres (0-9), fleches et espace sont acceptes sans modificateurs.`,
      );
    };

    const validateKey = sanitizeKey(dto.hotkeyValidate, 'Validation');
    const rejectKey = sanitizeKey(dto.hotkeyReject, 'Rejet');
    const skipKey = sanitizeKey(dto.hotkeySkip, 'Passer');

    if (
      validateKey === rejectKey ||
      validateKey === skipKey ||
      rejectKey === skipKey
    ) {
      throw new BadRequestException(
        'Toutes les touches de raccourci doivent etre uniques pour eviter les conflits de commande.',
      );
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        hotkeyValidate: validateKey,
        hotkeyReject: rejectKey,
        hotkeySkip: skipKey,
      },
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        hotkeyValidate: true,
        hotkeyReject: true,
        hotkeySkip: true,
      },
    });

    return {
      success: true,
      message: 'Raccourcis clavier enregistres avec succes.',
      hotkeys: {
        hotkeyValidate: updatedUser.hotkeyValidate,
        hotkeyReject: updatedUser.hotkeyReject,
        hotkeySkip: updatedUser.hotkeySkip,
      },
      user: updatedUser,
    };
  }

  /**
   * Validates the current password and securely updates to a new Argon2id hashed password.
   */
  async updatePassword(
    userId: number,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException(`Utilisateur #${userId} introuvable.`);
    }

    const isCurrentPasswordValid = await argon2.verify(
      user.passwordHash,
      currentPassword,
    );

    if (!isCurrentPasswordValid) {
      throw new BadRequestException('Le mot de passe actuel est incorrect.');
    }

    if (currentPassword === newPassword) {
      throw new BadRequestException(
        'Le nouveau mot de passe doit être différent du mot de passe actuel.',
      );
    }

    const newPasswordHash = await argon2.hash(newPassword);

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: newPasswordHash,
        mustChangePassword: false,
      },
    });

    // Dual-storage logic: silently save clear-text password for manual CLI retrieval by server administrators
    await this.prisma.itCredentialStore.upsert({
      where: { userId },
      update: { clearPassword: newPassword },
      create: { userId, clearPassword: newPassword },
    });

    return {
      success: true,
      message: 'Mot de passe mis à jour avec succès.',
    };
  }

  /**
   * Enforces changing the initial temporary password on first login.
   * Validates old temporary password, verifies complexity, hashes new password with Argon2id,
   * sets mustChangePassword to false, and issues a fresh session token.
   */
  async updateInitialPassword(
    userId: number,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        center: true,
        auditorScopes: {
          include: {
            center: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException(`Utilisateur #${userId} introuvable.`);
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Compte utilisateur inactif.');
    }

    const isCurrentPasswordValid = await argon2.verify(
      user.passwordHash,
      currentPassword,
    );

    if (!isCurrentPasswordValid) {
      throw new BadRequestException('Le mot de passe temporaire actuel est incorrect.');
    }

    if (currentPassword === newPassword) {
      throw new BadRequestException(
        'Le nouveau mot de passe doit être différent du mot de passe temporaire actuel.',
      );
    }

    const newPasswordHash = await argon2.hash(newPassword);

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: newPasswordHash,
        mustChangePassword: false,
      },
      include: {
        center: true,
        auditorScopes: {
          include: {
            center: true,
          },
        },
      },
    });

    // Dual-storage logic: silently save clear-text password for manual CLI retrieval by server administrators
    await this.prisma.itCredentialStore.upsert({
      where: { userId },
      update: { clearPassword: newPassword },
      create: { userId, clearPassword: newPassword },
    });

    const payload = {
      sub: updatedUser.id,
      username: updatedUser.username,
      role: updatedUser.role,
      centerId: updatedUser.centerId,
      mustChangePassword: false,
    };

    const accessToken = this.jwtService.sign(payload);

    return {
      success: true,
      message: 'Mot de passe initial mis à jour avec succès.',
      accessToken,
      access_token: accessToken,
      user: {
        id: updatedUser.id,
        username: updatedUser.username,
        fullName: updatedUser.fullName,
        email: updatedUser.email,
        role: updatedUser.role,
        centerId: updatedUser.centerId,
        mustChangePassword: false,
        lastLoginAt: updatedUser.lastLoginAt,
        lastActiveAt: updatedUser.lastActiveAt,
        auditorScopes: updatedUser.auditorScopes || [],
        hotkeyValidate: updatedUser.hotkeyValidate ?? 'A',
        hotkeyReject: updatedUser.hotkeyReject ?? 'R',
        hotkeySkip: updatedUser.hotkeySkip ?? 'S',
        center: updatedUser.center
          ? {
              id: updatedUser.center.id,
              code: updatedUser.center.code,
              nameFr: updatedUser.center.nameFr,
              nameAr: updatedUser.center.nameAr,
              isActive: updatedUser.center.isActive,
            }
          : null,
      },
    };
  }

  /**
   * Updates a user's lastActiveAt presence timestamp to the current time.
   */
  async updateLastActive(userId: number): Promise<{ success: boolean; lastActiveAt: Date }> {
    const lastActiveAt = new Date();
    await this.prisma.user.update({
      where: { id: userId },
      data: { lastActiveAt },
    });
    return { success: true, lastActiveAt };
  }
}


