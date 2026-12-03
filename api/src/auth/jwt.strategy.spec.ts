import { UnauthorizedException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtStrategy } from './jwt.strategy.js';

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;
  let prismaService: any;

  beforeEach(() => {
    prismaService = {
      user: {
        findUnique: vi.fn(),
      },
    };
    const mockConfigService = {
      getOrThrow: vi.fn().mockReturnValue('35e36e3524332f7fb8a063712db9ffa1f67345d90e18c558db2ac365707d1064'),
    } as any;
    strategy = new JwtStrategy(prismaService, mockConfigService);
  });

  it('should validate and return user claims for an active user', async () => {
    const mockUser = {
      id: 1,
      username: 'admin.sded',
      fullName: 'SDED Admin',
      email: 'admin@ufc.dz',
      role: Role.CENTRAL_ADMIN,
      isActive: true,
      centerId: null,
      center: null,
    };
    prismaService.user.findUnique.mockResolvedValue(mockUser);

    const result = await strategy.validate({
      sub: 1,
      username: 'admin.sded',
      role: Role.CENTRAL_ADMIN,
    });

    expect(result).toEqual({
      id: 1,
      username: 'admin.sded',
      fullName: 'SDED Admin',
      email: 'admin@ufc.dz',
      role: Role.CENTRAL_ADMIN,
      centerId: null,
      center: null,
      auditorScopes: [],
    });
  });

  it('should throw UnauthorizedException when user does not exist', async () => {
    prismaService.user.findUnique.mockResolvedValue(null);

    await expect(
      strategy.validate({ sub: 999, username: 'ghost', role: 'UNKNOWN' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should throw UnauthorizedException when user is inactive', async () => {
    prismaService.user.findUnique.mockResolvedValue({
      id: 2,
      username: 'disabled.user',
      isActive: false,
    });

    await expect(
      strategy.validate({ sub: 2, username: 'disabled.user', role: 'CENTER_LICENCE' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should throw UnauthorizedException when associated center is inactive', async () => {
    prismaService.user.findUnique.mockResolvedValue({
      id: 3,
      username: 'l3.user',
      isActive: true,
      center: {
        id: 5,
        isActive: false,
      },
    });

    await expect(
      strategy.validate({ sub: 3, username: 'l3.user', role: 'CENTER_LICENCE' }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
