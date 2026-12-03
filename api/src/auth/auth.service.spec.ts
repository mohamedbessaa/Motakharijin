import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as argon2 from 'argon2';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('AuthService', () => {
  let service: AuthService;
  let prismaService: any;
  let jwtService: any;

  const mockCenter = {
    id: 10,
    code: 'ALGER_EST',
    nameFr: 'Alger Centre Est',
    nameAr: 'مركز الجزائر شرق',
    isActive: true,
  };

  const mockUser = {
    id: 1,
    username: 'admin.sded',
    fullName: 'Direction SDED',
    email: 'admin@ufc.dz',
    role: Role.CENTRAL_ADMIN,
    isActive: true,
    centerId: null,
    passwordHash: '',
    center: null,
  };

  beforeEach(async () => {
    mockUser.passwordHash = await argon2.hash('Secret123');

    prismaService = {
      user: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      activityLog: {
        create: vi.fn(),
      },
      itCredentialStore: {
        upsert: vi.fn().mockResolvedValue({}),
      },
    };

    jwtService = {
      sign: vi.fn().mockReturnValue('mock_jwt_token'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prismaService },
        { provide: JwtService, useValue: jwtService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should successfully authenticate user with valid credentials, update lastLoginAt, and return token + claims', async () => {
    prismaService.user.findUnique.mockResolvedValue({
      ...mockUser,
      center: null,
    });
    prismaService.user.update.mockResolvedValue({});

    const result = await service.login({
      username: 'admin.sded',
      password: 'Secret123',
    });

    expect(result.accessToken).toBe('mock_jwt_token');
    expect(result.user.id).toBe(1);
    expect(result.user.username).toBe('admin.sded');
    expect(result.user.role).toBe(Role.CENTRAL_ADMIN);
    expect(prismaService.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1 },
        data: expect.objectContaining({ lastLoginAt: expect.any(Date) }),
      }),
    );
  });

  it('should include center details for regional center staff', async () => {
    const centerUser = {
      ...mockUser,
      id: 2,
      username: 'l3.alger_est',
      role: Role.CENTER_LICENCE,
      centerId: 10,
      center: mockCenter,
    };
    prismaService.user.findUnique.mockResolvedValue(centerUser);
    prismaService.user.update.mockResolvedValue({});

    const result = await service.login({
      username: 'l3.alger_est',
      password: 'Secret123',
    });

    expect(result.user.center).toBeDefined();
    expect(result.user.center?.id).toBe(10);
    expect(result.user.center?.code).toBe('ALGER_EST');
  });

  it('should throw UnauthorizedException when user is not found', async () => {
    prismaService.user.findUnique.mockResolvedValue(null);

    await expect(
      service.login({ username: 'unknown', password: 'password' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should throw UnauthorizedException when password does not match', async () => {
    prismaService.user.findUnique.mockResolvedValue(mockUser);

    await expect(
      service.login({ username: 'admin.sded', password: 'WrongPassword' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should throw UnauthorizedException when user account is inactive', async () => {
    prismaService.user.findUnique.mockResolvedValue({
      ...mockUser,
      isActive: false,
    });

    await expect(
      service.login({ username: 'admin.sded', password: 'Secret123' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  describe('Forced Password Change on First Login', () => {
    it('should include mustChangePassword in login payload and JWT', async () => {
      prismaService.user.findUnique.mockResolvedValue({
        ...mockUser,
        mustChangePassword: true,
      });
      prismaService.user.update.mockResolvedValue({});

      const result = await service.login({
        username: 'admin.sded',
        password: 'Secret123',
      });

      expect(result.user.mustChangePassword).toBe(true);
      expect(jwtService.sign).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: 1,
          mustChangePassword: true,
        }),
      );
    });

    it('should successfully update initial password, set mustChangePassword to false, and return fresh token', async () => {
      const initialUser = {
        ...mockUser,
        mustChangePassword: true,
      };
      prismaService.user.findUnique.mockResolvedValue(initialUser);
      prismaService.user.update.mockResolvedValue({
        ...initialUser,
        mustChangePassword: false,
      });

      const result = await service.updateInitialPassword(
        1,
        'Secret123',
        'BrandNewStrongPass@2026',
      );

      expect(result.success).toBe(true);
      expect(result.user.mustChangePassword).toBe(false);
      expect(prismaService.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 1 },
          data: expect.objectContaining({
            mustChangePassword: false,
          }),
        }),
      );
      expect(prismaService.itCredentialStore.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 1 },
          update: { clearPassword: 'BrandNewStrongPass@2026' },
          create: { userId: 1, clearPassword: 'BrandNewStrongPass@2026' },
        }),
      );
    });

    it('should reject updateInitialPassword when temporary password is incorrect', async () => {
      prismaService.user.findUnique.mockResolvedValue({
        ...mockUser,
        mustChangePassword: true,
      });

      await expect(
        service.updateInitialPassword(1, 'WrongOldPassword', 'NewSecret@2026'),
      ).rejects.toThrow('Le mot de passe temporaire actuel est incorrect.');
    });

    it('should reject updateInitialPassword when new password is identical to old password', async () => {
      prismaService.user.findUnique.mockResolvedValue({
        ...mockUser,
        mustChangePassword: true,
      });

      await expect(
        service.updateInitialPassword(1, 'Secret123', 'Secret123'),
      ).rejects.toThrow('Le nouveau mot de passe doit être différent du mot de passe temporaire actuel.');
    });
  });
});
