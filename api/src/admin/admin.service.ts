import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service.js';

export interface SdedCredentialItem {
  id: string | null;
  userId: number;
  username: string;
  fullName: string;
  email: string | null;
  role: Role;
  isActive: boolean;
  clearPassword: string;
  updatedAt: Date;
  lastLoginAt: Date | null;
  lastActiveAt: Date | null;
}

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Generates a strong, compliant temporary password for IT support provisioning.
   * Format example: Ufc#7x9K@2026
   */
  generateSecureTemporaryPassword(): string {
    const randomChars = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `Ufc#${randomChars}@2026`;
  }

  /**
   * Upserts the clear-text password in the dedicated ItCredentialStore.
   */
  async upsertClearPassword(userId: number, clearPassword: string) {
    return this.prisma.itCredentialStore.upsert({
      where: { userId },
      update: { clearPassword },
      create: {
        userId,
        clearPassword,
      },
    });
  }

  /**
   * Retrieves clear-text credentials for all SDED accounts (Auditors and Sub-Auditors).
   * Restricted strictly to CENTRAL_ADMIN.
   * Auto-populates missing credential records for existing accounts using standard platform default.
   */
  async getClearPasswords(): Promise<SdedCredentialItem[]> {
    const sdedUsers = await this.prisma.user.findMany({
      where: {
        role: {
          in: [Role.CENTRAL_AUDITOR, Role.SUB_AUDITOR, Role.CENTRAL_ADMIN],
        },
      },
      include: {
        itCredential: true,
      },
      orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
    });

    const results: SdedCredentialItem[] = [];

    for (const u of sdedUsers) {
      let clearPassword = u.itCredential?.clearPassword;
      let updatedAt = u.itCredential?.updatedAt || u.updatedAt;
      let storeId = u.itCredential?.id || null;

      // If existing user has no clear-text record, backfill default platform initial credential
      if (!clearPassword) {
        clearPassword = 'Ufc@2026';
        const createdStore = await this.prisma.itCredentialStore.upsert({
          where: { userId: u.id },
          update: { clearPassword },
          create: {
            userId: u.id,
            clearPassword,
          },
        });
        storeId = createdStore.id;
        updatedAt = createdStore.updatedAt;
      }

      results.push({
        id: storeId,
        userId: u.id,
        username: u.username,
        fullName: u.fullName,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        clearPassword,
        updatedAt,
        lastLoginAt: u.lastLoginAt,
        lastActiveAt: u.lastActiveAt,
      });
    }

    return results;
  }

  /**
   * Resets an SDED user's password to a newly generated secure string,
   * hashes it into User.passwordHash for runtime authentication,
   * stores the clear text in ItCredentialStore, and flags mustChangePassword.
   */
  async resetSdedPassword(
    userId: number,
    customPassword?: string,
  ): Promise<{
    success: boolean;
    userId: number;
    username: string;
    clearPassword: string;
    updatedAt: Date;
  }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException(`Utilisateur #${userId} introuvable.`);
    }

    const sdedRoles: Role[] = [
      Role.CENTRAL_AUDITOR,
      Role.SUB_AUDITOR,
      Role.CENTRAL_ADMIN,
    ];

    if (!sdedRoles.includes(user.role)) {
      throw new BadRequestException(
        `La réinitialisation par le coffre IT est réservée aux comptes SDED (Auditeurs et Administrateurs). Le compte #${userId} a pour rôle ${user.role}.`,
      );
    }

    const clearPassword =
      customPassword && customPassword.trim().length > 0
        ? customPassword.trim()
        : this.generateSecureTemporaryPassword();

    const passwordHash = await argon2.hash(clearPassword);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          passwordHash,
          mustChangePassword: true,
        },
      });

      await tx.itCredentialStore.upsert({
        where: { userId },
        update: { clearPassword },
        create: {
          userId,
          clearPassword,
        },
      });
    });

    const store = await this.prisma.itCredentialStore.findUnique({
      where: { userId },
    });

    return {
      success: true,
      userId: user.id,
      username: user.username,
      clearPassword,
      updatedAt: store?.updatedAt || new Date(),
    };
  }
}

