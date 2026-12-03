import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { JwtStrategy } from '../src/auth/jwt.strategy.js';
import { AuthController } from '../src/auth/auth.controller.js';

describe('SECURITY REMEDIATION 03: Authentication Hardening & JWT Secret Security', () => {
  const VALID_64_HEX_SECRET = '35e36e3524332f7fb8a063712db9ffa1f67345d90e18c558db2ac365707d1064';
  const FORGED_64_HEX_SECRET = '1111111122222222333333334444444455555555666666667777777788888888';

  // The validator function as defined in AppModule
  const validateEnvConfig = (config: Record<string, any>) => {
    const secret = config.JWT_SECRET;
    if (
      typeof secret !== 'string' ||
      !/^[a-fA-F0-9]{64}$/.test(secret)
    ) {
      throw new Error(
        'FATAL SECURITY CONFIGURATION: JWT_SECRET must be a 64-character hexadecimal secret generated using a cryptographically secure random generator.',
      );
    }
    return config;
  };

  describe('AUTH-001: JWT Secret Strength & Startup Validation', () => {
    it('should successfully validate a 64-character hexadecimal secret (256 bits)', () => {
      const config = { JWT_SECRET: VALID_64_HEX_SECRET };
      expect(() => validateEnvConfig(config)).not.toThrow();
    });

    it('should reject missing or undefined JWT_SECRET', () => {
      expect(() => validateEnvConfig({})).toThrow(
        'FATAL SECURITY CONFIGURATION: JWT_SECRET must be a 64-character hexadecimal secret',
      );
    });

    it('should reject a short secret (e.g. legacy fallback or weak passwords)', () => {
      expect(() => validateEnvConfig({ JWT_SECRET: 'super-secret-key-123' })).toThrow(
        'FATAL SECURITY CONFIGURATION: JWT_SECRET must be a 64-character hexadecimal secret',
      );
      expect(() => validateEnvConfig({ JWT_SECRET: 'a'.repeat(32) })).toThrow(
        'FATAL SECURITY CONFIGURATION: JWT_SECRET must be a 64-character hexadecimal secret',
      );
    });

    it('should reject a 64-character secret with non-hexadecimal characters', () => {
      // 64 chars but contains 'z'
      const nonHex = 'z'.repeat(64);
      expect(() => validateEnvConfig({ JWT_SECRET: nonHex })).toThrow(
        'FATAL SECURITY CONFIGURATION: JWT_SECRET must be a 64-character hexadecimal secret',
      );
    });

    it('should reject secrets that exceed 64 characters', () => {
      const tooLong = VALID_64_HEX_SECRET + 'ab';
      expect(() => validateEnvConfig({ JWT_SECRET: tooLong })).toThrow(
        'FATAL SECURITY CONFIGURATION: JWT_SECRET must be a 64-character hexadecimal secret',
      );
    });
  });

  describe('AUTH-001 & Cryptographic Token Verification (Claims & Algorithm Restrictions)', () => {
    let jwtService: JwtService;

    beforeEach(() => {
      jwtService = new JwtService({
        secret: VALID_64_HEX_SECRET,
        signOptions: {
          expiresIn: '1h',
          algorithm: 'HS256',
          issuer: 'motakharijin-api',
          audience: 'motakharijin-client',
        },
        verifyOptions: {
          algorithms: ['HS256'],
          issuer: 'motakharijin-api',
          audience: 'motakharijin-client',
        },
      });
    });

    it('should verify a properly signed token with expected issuer and audience', () => {
      const token = jwtService.sign({ sub: 10, username: 'testuser', role: 'CENTRAL_ADMIN' });
      const decoded = jwtService.verify(token);

      expect(decoded.sub).toBe(10);
      expect(decoded.username).toBe('testuser');
      expect(decoded.iss).toBe('motakharijin-api');
      expect(decoded.aud).toBe('motakharijin-client');
    });

    it('should reject token signed with an unauthorized or forged key', () => {
      const attackerJwtService = new JwtService({
        secret: FORGED_64_HEX_SECRET,
        signOptions: {
          expiresIn: '1h',
          algorithm: 'HS256',
          issuer: 'motakharijin-api',
          audience: 'motakharijin-client',
        },
      });

      const forgedToken = attackerJwtService.sign({ sub: 10, username: 'victim' });

      expect(() => jwtService.verify(forgedToken)).toThrow(/invalid signature/i);
    });

    it('should reject expired tokens (ignoreExpiration: false)', () => {
      const expiredJwtService = new JwtService({
        secret: VALID_64_HEX_SECRET,
        signOptions: {
          expiresIn: '-1s',
          algorithm: 'HS256',
          issuer: 'motakharijin-api',
          audience: 'motakharijin-client',
        },
      });

      const expiredToken = expiredJwtService.sign({ sub: 10, username: 'expired' });

      expect(() => jwtService.verify(expiredToken)).toThrow(/jwt expired/i);
    });

    it('should reject token with incorrect issuer (defense against token substitution)', () => {
      const foreignIssuerJwtService = new JwtService({
        secret: VALID_64_HEX_SECRET,
        signOptions: {
          expiresIn: '1h',
          algorithm: 'HS256',
          issuer: 'unauthorized-external-service',
          audience: 'motakharijin-client',
        },
      });

      const foreignToken = foreignIssuerJwtService.sign({ sub: 10, username: 'testuser' });

      expect(() => jwtService.verify(foreignToken)).toThrow(/jwt issuer invalid/i);
    });

    it('should reject token with incorrect audience', () => {
      const foreignAudienceJwtService = new JwtService({
        secret: VALID_64_HEX_SECRET,
        signOptions: {
          expiresIn: '1h',
          algorithm: 'HS256',
          issuer: 'motakharijin-api',
          audience: 'third-party-consumer',
        },
      });

      const foreignToken = foreignAudienceJwtService.sign({ sub: 10, username: 'testuser' });

      expect(() => jwtService.verify(foreignToken)).toThrow(/jwt audience invalid/i);
    });
  });

  describe('AUTH-002: Token Transmission Hardening (No URL Query Parameters)', () => {
    let strategy: JwtStrategy;
    let mockPrisma: any;

    beforeEach(() => {
      mockPrisma = {
        user: { findUnique: vi.fn() },
      };
      const mockConfig = {
        getOrThrow: vi.fn().mockReturnValue(VALID_64_HEX_SECRET),
      } as any;
      strategy = new JwtStrategy(mockPrisma, mockConfig);
    });

    it('should extract token from Authorization: Bearer <token> header', () => {
      const jwtFromRequest = (strategy as any)._jwtFromRequest;
      const req = {
        headers: {
          authorization: 'Bearer sample.jwt.token',
        },
      };

      const extracted = jwtFromRequest(req);
      expect(extracted).toBe('sample.jwt.token');
    });

    it('should extract token from access_token cookie', () => {
      const jwtFromRequest = (strategy as any)._jwtFromRequest;
      const req = {
        cookies: {
          access_token: 'cookie.jwt.token',
        },
      };

      const extracted = jwtFromRequest(req);
      expect(extracted).toBe('cookie.jwt.token');
    });

    it('should extract token from raw Cookie header string', () => {
      const jwtFromRequest = (strategy as any)._jwtFromRequest;
      const req = {
        headers: {
          cookie: 'session=abc; access_token=raw.cookie.token; theme=dark',
        },
      };

      const extracted = jwtFromRequest(req);
      expect(extracted).toBe('raw.cookie.token');
    });

    it('should strictly return null and refuse extraction from URL query parameters (?token=... or ?access_token=...)', () => {
      const jwtFromRequest = (strategy as any)._jwtFromRequest;
      const req = {
        headers: {},
        query: {
          token: 'leak.in.url.query',
          access_token: 'leak.in.url.query',
        },
        url: '/api/documents/stream/123?token=leak.in.url.query',
      };

      const extracted = jwtFromRequest(req);
      expect(extracted).toBeNull();
    });

    it('should return null when no authorization header or cookie is present', () => {
      const jwtFromRequest = (strategy as any)._jwtFromRequest;
      const req = { headers: {} };
      expect(jwtFromRequest(req)).toBeNull();
    });
  });

  describe('Active Account & Center Validation in Strategy', () => {
    let strategy: JwtStrategy;
    let mockPrisma: any;

    beforeEach(() => {
      mockPrisma = {
        user: { findUnique: vi.fn() },
      };
      const mockConfig = {
        getOrThrow: vi.fn().mockReturnValue(VALID_64_HEX_SECRET),
      } as any;
      strategy = new JwtStrategy(mockPrisma, mockConfig);
    });

    it('should throw UnauthorizedException if token payload lacks sub', async () => {
      await expect(
        strategy.validate({ sub: 0 as any, username: 'bad', role: 'ADMIN' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should immediately revoke access if user is deactivated (isActive === false)', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 42,
        username: 'fired.worker',
        isActive: false,
        center: { id: 1, isActive: true },
      });

      await expect(
        strategy.validate({ sub: 42, username: 'fired.worker', role: 'CENTER_LICENCE' }),
      ).rejects.toThrow('Utilisateur introuvable ou compte inactif');
    });

    it('should immediately revoke access if user center is deactivated (center.isActive === false)', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 43,
        username: 'center.operator',
        isActive: true,
        center: { id: 9, isActive: false },
      });

      await expect(
        strategy.validate({ sub: 43, username: 'center.operator', role: 'CENTER_LICENCE' }),
      ).rejects.toThrow('Le centre rattaché à ce compte est inactif');
    });

    it('should allow active user belonging to an active center', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 44,
        username: 'valid.operator',
        fullName: 'Valid Operator',
        email: 'operator@ufc.dz',
        role: Role.CENTER_LICENCE,
        isActive: true,
        centerId: 5,
        center: { id: 5, code: 'C05', nameFr: 'Batna', nameAr: 'باتنة', isActive: true },
        auditorScopes: [],
      });

      const user = await strategy.validate({ sub: 44, username: 'valid.operator', role: Role.CENTER_LICENCE });
      expect(user.id).toBe(44);
      expect(user.centerId).toBe(5);
    });

    it('should allow central user with no center attached (centerId === null)', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 1,
        username: 'central.admin',
        fullName: 'Central Administrator',
        email: 'admin@ufc.dz',
        role: Role.CENTRAL_ADMIN,
        isActive: true,
        centerId: null,
        center: null,
        auditorScopes: [],
      });

      const user = await strategy.validate({ sub: 1, username: 'central.admin', role: Role.CENTRAL_ADMIN });
      expect(user.id).toBe(1);
      expect(user.centerId).toBeNull();
    });
  });

  describe('AUTH-004: Dual-Mode Token Cookie Emission & Clearing', () => {
    let controller: AuthController;
    let mockAuthService: any;

    beforeEach(() => {
      mockAuthService = {
        login: vi.fn(),
        logout: vi.fn(),
        updateInitialPassword: vi.fn(),
      };
      controller = new AuthController(mockAuthService);
    });

    it('should emit HttpOnly, SameSite=Lax cookie upon successful login', async () => {
      const mockResult = {
        accessToken: 'issued.jwt.token',
        access_token: 'issued.jwt.token',
        user: { id: 1, username: 'admin', role: 'CENTRAL_ADMIN' },
      };
      mockAuthService.login.mockResolvedValue(mockResult);

      const mockRes = {
        cookie: vi.fn(),
      } as any;
      const mockReq = { headers: {}, ip: '127.0.0.1' } as any;

      const response = await controller.login(
        { username: 'admin', password: 'password123' },
        mockReq,
        mockRes,
      );

      expect(response).toBe(mockResult);
      expect(mockRes.cookie).toHaveBeenCalledWith(
        'access_token',
        'issued.jwt.token',
        expect.objectContaining({
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          maxAge: 24 * 60 * 60 * 1000,
        }),
      );
    });

    it('should clear authentication cookies upon logout', async () => {
      mockAuthService.logout.mockResolvedValue({ message: 'Logged out' });

      const mockRes = {
        clearCookie: vi.fn(),
      } as any;
      const mockUser = { id: 1, username: 'admin' };

      await controller.logout(mockUser, mockRes);

      expect(mockAuthService.logout).toHaveBeenCalledWith(1);
      expect(mockRes.clearCookie).toHaveBeenCalledWith(
        'access_token',
        expect.objectContaining({
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
        }),
      );
      expect(mockRes.clearCookie).toHaveBeenCalledWith(
        'accessToken',
        expect.objectContaining({
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
        }),
      );
    });

    it('should delegate updateInitialPassword to authService and refresh cookie', async () => {
      mockAuthService.updateInitialPassword.mockResolvedValue({
        success: true,
        message: 'Mot de passe initial mis a jour avec succes.',
        accessToken: 'new.refreshed.jwt.token',
        user: { id: 1, username: 'admin', mustChangePassword: false },
      });

      const mockRes = {
        cookie: vi.fn(),
      } as any;
      const mockUser = { id: 1, username: 'admin', mustChangePassword: true };

      const response = await controller.updateInitialPassword(
        mockUser,
        {
          currentPassword: 'TemporaryPass123',
          newPassword: 'BrandNewSecurePass@2026',
        },
        mockRes,
      );

      expect(mockAuthService.updateInitialPassword).toHaveBeenCalledWith(
        1,
        'TemporaryPass123',
        'BrandNewSecurePass@2026',
      );
      expect(response.success).toBe(true);
      expect(response.user.mustChangePassword).toBe(false);
      expect(mockRes.cookie).toHaveBeenCalledWith(
        'access_token',
        'new.refreshed.jwt.token',
        expect.objectContaining({
          httpOnly: true,
          path: '/',
        }),
      );
    });
  });
});

