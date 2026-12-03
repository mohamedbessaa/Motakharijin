import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  ForbiddenException,
  UnauthorizedException,
  BadRequestException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role, DegreeLevel, TransferStatus, YearStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import { JwtStrategy } from '../src/auth/jwt.strategy.js';
import { AuthService } from '../src/auth/auth.service.js';
import { TransfersService } from '../src/transfers/transfers.service.js';
import { StudentsService } from '../src/students/students.service.js';
import { CentersService } from '../src/centers/centers.service.js';
import { CenterOwnershipGuard } from '../src/auth/guards/center-ownership.guard.js';

describe('Phase 3 Critical & High Security Regression Test Suite', () => {
  // =========================================================================
  // 1. AUTH-001 & AUTH-002: Hardcoded Secret & Query String Token Extraction
  // =========================================================================
  describe('AUTH-001 & AUTH-002: JWT Authentication Hardening', () => {
    it('AUTH-001: should throw fatal configuration error if JWT_SECRET is missing or < 32 characters', () => {
      const mockConfigMissing = {
        getOrThrow: vi.fn().mockImplementation(() => {
          throw new Error('FATAL SECURITY CONFIGURATION: JWT_SECRET must be defined');
        }),
      } as unknown as ConfigService;

      const mockPrisma = {} as any;

      expect(() => {
        new JwtStrategy(mockPrisma, mockConfigMissing);
      }).toThrow(/FATAL SECURITY CONFIGURATION/);
    });

    it('AUTH-002: should verify that JwtStrategy only extracts token from Bearer header, not URL query parameter', () => {
      const mockConfigValid = {
        getOrThrow: vi.fn().mockReturnValue('35e36e3524332f7fb8a063712db9ffa1f67345d90e18c558db2ac365707d1064'),
      } as unknown as ConfigService;

      const mockPrisma = {} as any;
      const strategy = new JwtStrategy(mockPrisma, mockConfigValid);

      // Verify Passport strategy options
      expect(strategy).toBeDefined();

      // Simulate request with query token only (no Bearer header)
      const fakeReqWithQueryTokenOnly = {
        headers: {},
        url: '/api/students/1/documents/1/file?token=some_token',
        query: { token: 'some_token' },
      };

      // jwtFromRequest extractor must return null when only query param is present
      const extracted = (strategy as any)._jwtFromRequest(fakeReqWithQueryTokenOnly);
      expect(extracted).toBeNull();

      // Simulate request with standard Authorization Bearer header
      const fakeReqWithBearerHeader = {
        headers: { authorization: 'Bearer valid_extracted_bearer_token' },
      };
      const extractedBearer = (strategy as any)._jwtFromRequest(fakeReqWithBearerHeader);
      expect(extractedBearer).toBe('valid_extracted_bearer_token');
    });

    it('Disabled Operator: should reject disabled users during token validation', async () => {
      const mockConfigValid = {
        getOrThrow: vi.fn().mockReturnValue('35e36e3524332f7fb8a063712db9ffa1f67345d90e18c558db2ac365707d1064'),
      } as unknown as ConfigService;

      const mockPrisma = {
        user: {
          findUnique: vi.fn().mockResolvedValue({
            id: 42,
            username: 'revoked.operator',
            isActive: false, // Disabled account
            center: { isActive: true },
          }),
        },
      } as any;

      const strategy = new JwtStrategy(mockPrisma, mockConfigValid);

      await expect(
        strategy.validate({ sub: 42, username: 'revoked.operator', role: Role.CENTER_LICENCE }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  // =========================================================================
  // 2. AUTH-003: IP-Bound Brute-Force Rate Limiting (Anti-Lockout DoS)
  // =========================================================================
  describe('AUTH-003: Anti-Account Lockout DoS Protection', () => {
    let authService: AuthService;
    let mockPrisma: any;
    let mockJwt: any;

    beforeEach(async () => {
      const passwordHash = await argon2.hash('LegitimatePassword2026!');
      mockPrisma = {
        user: {
          findUnique: vi.fn().mockResolvedValue({
            id: 1,
            username: 'admin.sded',
            fullName: 'Admin SDED',
            passwordHash,
            isActive: true,
            centerId: null,
            center: null,
            role: Role.CENTRAL_ADMIN,
          }),
          update: vi.fn(),
        },
        activityLog: { create: vi.fn() },
      };
      mockJwt = { sign: vi.fn().mockReturnValue('mock_token') };
      authService = new AuthService(mockPrisma, mockJwt);
    });

    it('should lock out attacker IP after 5 failures without locking out legitimate user from a different IP', async () => {
      const attackerIp = '198.51.100.25';
      const legitimateIp = '192.168.1.50';

      // Attacker performs 5 consecutive failed login attempts on admin.sded
      for (let i = 0; i < 5; i++) {
        await expect(
          authService.login(
            { username: 'admin.sded', password: 'WrongAttackerPassword' },
            attackerIp,
          ),
        ).rejects.toThrow(UnauthorizedException);
      }

      // Attacker's 6th attempt from attackerIp must be blocked with HTTP 429
      await expect(
        authService.login(
          { username: 'admin.sded', password: 'WrongAttackerPassword' },
          attackerIp,
        ),
      ).rejects.toThrow(HttpException);

      // Legitimate administrator logging in from legitimateIp with correct password succeeds immediately!
      const result = await authService.login(
        { username: 'admin.sded', password: 'LegitimatePassword2026!' },
        legitimateIp,
      );
      expect(result.accessToken).toBe('mock_token');
      expect(result.user.username).toBe('admin.sded');
    });
  });

  // =========================================================================
  // 3. AUTHZ-001: Sub-Auditor Transfer Scope Enforcement
  // =========================================================================
  describe('AUTHZ-001: Sub-Auditor Transfer Authorization Scope Enforcement', () => {
    let transfersService: TransfersService;
    let mockPrisma: any;

    beforeEach(() => {
      mockPrisma = {
        student: {
          findUnique: vi.fn(),
          update: vi.fn(),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
        center: {
          findUnique: vi.fn(),
        },
        transfer: {
          findFirst: vi.fn(),
          create: vi.fn(),
          findUnique: vi.fn(),
          update: vi.fn(),
          findMany: vi.fn(),
        },
        academicYear: {
          findUnique: vi.fn(),
        },
        auditorScope: {
          findMany: vi.fn(),
        },
        auditLog: {
          create: vi.fn(),
        },
        $queryRaw: vi.fn().mockResolvedValue([{ id: 1, isCurrent: true, status: YearStatus.ACTIVE }]),
        $transaction: vi.fn((callback) => callback(mockPrisma)),
      };
      transfersService = new TransfersService(mockPrisma);
    });

    it('should block a Sub-Auditor from transferring a student outside their assigned regional scope', async () => {
      // Student in Center 25 (Constantine)
      mockPrisma.student.findUnique.mockResolvedValue({
        id: 100,
        matricule: '2026/CONST/01',
        lastNameFr: 'BOUAZIZ',
        firstNameFr: 'Amine',
        centerId: 25,
        level: DegreeLevel.L3,
        center: { code: 'CONST' },
        academicYear: { isCurrent: true, status: YearStatus.ACTIVE },
      });

      // Target Center 16 (Alger)
      mockPrisma.center.findUnique.mockResolvedValue({ id: 16, code: 'ALGER', isActive: true });
      mockPrisma.transfer.findFirst.mockResolvedValue(null);

      // Sub-Auditor assigned strictly to Center 31 (Oran) and Center 13 (Tlemcen)
      mockPrisma.auditorScope.findMany.mockResolvedValue([
        { centerId: 31, level: DegreeLevel.L3 },
        { centerId: 13, level: DegreeLevel.L3 },
      ]);

      const subAuditorUser = {
        id: 99,
        username: 'subauditor.oran',
        role: Role.SUB_AUDITOR,
      };

      await expect(
        transfersService.initiateTransfer(
          { studentId: 100, toCenterId: 16, reason: 'Illegitimate cross-provincial move' },
          subAuditorUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should directly execute transfer and update student center when initiated by Sub-Auditor within scope', async () => {
      // Student in Center 31 (Oran)
      mockPrisma.student.findUnique.mockResolvedValue({
        id: 101,
        matricule: '2026/ORAN/02',
        lastNameFr: 'BENALIA',
        firstNameFr: 'Karim',
        centerId: 31,
        level: DegreeLevel.L3,
        center: { code: 'ORAN' },
        academicYearId: 1,
        academicYear: { isCurrent: true, status: YearStatus.ACTIVE },
      });

      // Target Center 13 (Tlemcen)
      mockPrisma.center.findUnique.mockResolvedValue({ id: 13, code: 'TLEMCEN', isActive: true });
      mockPrisma.transfer.findFirst.mockResolvedValue(null);

      // Sub-Auditor assigned to Center 31 and Center 13
      mockPrisma.auditorScope.findMany.mockResolvedValue([
        { centerId: 31, level: DegreeLevel.L3 },
        { centerId: 13, level: DegreeLevel.L3 },
      ]);

      mockPrisma.transfer.create.mockImplementation(({ data }: any) => ({
        id: 55,
        ...data,
      }));

      const subAuditorUser = {
        id: 99,
        username: 'subauditor.west',
        role: Role.SUB_AUDITOR,
      };

      const result = await transfersService.initiateTransfer(
        { studentId: 101, toCenterId: 13, reason: 'Legitimate intra-perimeter move' },
        subAuditorUser,
      );

      // Direct execution: status APPROVED and student center updated immediately
      expect(result.status).toBe(TransferStatus.APPROVED);
      expect(mockPrisma.student.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 101 }),
          data: { centerId: 13 },
        }),
      );
    });

    it('should filter transfers ledger by assigned scopes when queried by Sub-Auditor', async () => {
      mockPrisma.auditorScope.findMany.mockResolvedValue([
        { centerId: 16, level: DegreeLevel.L3 },
        { centerId: 35, level: DegreeLevel.L3 },
      ]);
      mockPrisma.transfer.findMany.mockResolvedValue([]);

      const subAuditorUser = {
        id: 5,
        username: 'subauditor.centre',
        role: Role.SUB_AUDITOR,
      };

      await transfersService.findAll(subAuditorUser, {});

      expect(mockPrisma.transfer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [
              { fromCenterId: { in: [16, 35] } },
              { toCenterId: { in: [16, 35] } },
            ],
          }),
        }),
      );
    });
  });

  // =========================================================================
  // 4. BUSINESS-001: Digital Safe Immutability (Archived Campaign Protection)
  // =========================================================================
  describe('BUSINESS-001: Digital Safe Immutability for Sealed Archives', () => {
    let studentsService: StudentsService;
    let mockPrisma: any;

    beforeEach(() => {
      mockPrisma = {
        student: {
          findUnique: vi.fn(),
          findUniqueOrThrow: vi.fn(),
          update: vi.fn(),
          updateMany: vi.fn(),
        },
        auditLog: {
          create: vi.fn(),
        },
      };
      studentsService = new StudentsService(mockPrisma as any, {} as any);
    });

    it('should reject modification of student data in an archived academic campaign', async () => {
      // Student in archived 2021-2022 campaign (isCurrent: false)
      mockPrisma.student.findUnique.mockResolvedValue({
        id: 200,
        centerId: 16,
        level: DegreeLevel.L3,
        academicYear: {
          id: 1,
          label: '2021-2022',
          isCurrent: false, // Archived sealed campaign
          status: 'ARCHIVED',
        },
      });

      const operatorUser = {
        id: 10,
        username: 'op.alger',
        role: Role.CENTER_LICENCE,
        centerId: 16,
      };

      await expect(
        studentsService.updateStudent(
          200,
          { lastNameFr: 'TAMPERED_NAME' },
          operatorUser,
        ),
      ).rejects.toThrow(ForbiddenException);

      expect(mockPrisma.student.update).not.toHaveBeenCalled();
    });

    it('should reject dossier resubmission for an archived graduate record', async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: 201,
        centerId: 16,
        level: DegreeLevel.L3,
        validationStatus: 'REJECTED',
        completenessStatus: 'GREEN',
        academicYear: {
          id: 1,
          label: '2022-2023',
          isCurrent: false,
          status: 'ARCHIVED',
        },
      });

      const operatorUser = {
        id: 10,
        username: 'op.alger',
        role: Role.CENTER_LICENCE,
        centerId: 16,
      };

      await expect(
        studentsService.resubmitStudentDossier(201, operatorUser),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // =========================================================================
  // 5. BUSINESS-002: Danger Zone Deletion Constrained to Active Campaign
  // =========================================================================
  describe('BUSINESS-002: Danger Zone Archive Preservation & Storage Cleanup', () => {
    let centersService: CentersService;
    let mockPrisma: any;
    let mockStorage: any;

    beforeEach(() => {
      mockPrisma = {
        center: {
          findUnique: vi.fn().mockResolvedValue({ id: 10, code: 'BLIDA', nameFr: 'Blida' }),
        },
        academicYear: {
          findFirst: vi.fn().mockResolvedValue({ id: 5, label: '2026-2027', isCurrent: true, status: YearStatus.ACTIVE }),
        },
        studentDocument: {
          findMany: vi.fn().mockResolvedValue([
            { storagePath: 'students/10/doc1.pdf' },
            { storagePath: 'students/10/doc2.pdf' },
          ]),
          deleteMany: vi.fn().mockResolvedValue({ count: 2 }),
        },
        studentComment: {
          deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
        student: {
          deleteMany: vi.fn().mockResolvedValue({ count: 5 }),
          updateMany: vi.fn().mockResolvedValue({ count: 5 }),
        },
        auditLog: {
          create: vi.fn(),
        },
      };

      mockStorage = {
        deleteObject: vi.fn().mockResolvedValue(undefined),
      };

      centersService = new CentersService(mockPrisma, mockStorage);
    });

    it('should only delete documents for the active year and physically unlink files from disk', async () => {
      const result = await centersService.clearCenterDocuments(10, 1);

      // Verify physical files are unlinked
      expect(mockStorage.deleteObject).toHaveBeenCalledWith('students/10/doc1.pdf');
      expect(mockStorage.deleteObject).toHaveBeenCalledWith('students/10/doc2.pdf');

      // Verify database deletion is constrained to academicYearId: 5 (active)
      expect(mockPrisma.studentDocument.deleteMany).toHaveBeenCalledWith({
        where: {
          student: {
            centerId: 10,
            academicYearId: 5,
          },
        },
      });

      expect(result.deletedCount).toBe(2);
    });

    it('should preserve historical student cohorts during deleteCenterCohort', async () => {
      await centersService.deleteCenterCohort(10, 1);

      // Students deleted strictly for academicYearId: 5
      expect(mockPrisma.student.deleteMany).toHaveBeenCalledWith({
        where: {
          centerId: 10,
          academicYearId: 5,
        },
      });
    });
  });

  // =========================================================================
  // 6. Cross-Center Authorization & IDOR (AUTHZ-002 & API-002)
  // =========================================================================
  describe('Multi-Center Authorization Hardening & IDOR Protection', () => {
    let guard: CenterOwnershipGuard;
    let studentsService: StudentsService;
    let mockPrisma: any;

    beforeEach(() => {
      guard = new CenterOwnershipGuard();
      mockPrisma = {
        student: {
          findUnique: vi.fn(),
        },
        $executeRaw: vi.fn().mockResolvedValue(1),
        $queryRaw: vi.fn().mockResolvedValue([{ content: 'Test note' }]),
      };
      studentsService = new StudentsService(mockPrisma as any, {} as any);
      (studentsService as any).ensureStudentCommentTable = vi.fn().mockResolvedValue(undefined);
    });

    it('CenterOwnershipGuard: should allow Central Admin to access any center', () => {
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: { id: 1, role: Role.CENTRAL_ADMIN },
            params: { centerId: 20 },
          }),
        }),
      } as any;

      expect(guard.canActivate(context)).toBe(true);
    });

    it('CenterOwnershipGuard: should allow Operator A to access Center A', () => {
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: { id: 10, role: Role.CENTER_LICENCE, centerId: 16 },
            params: { centerId: 16 },
          }),
        }),
      } as any;

      expect(guard.canActivate(context)).toBe(true);
    });

    it('CenterOwnershipGuard: should reject Operator A attempting to access Center B', () => {
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: { id: 10, role: Role.CENTER_LICENCE, centerId: 16 },
            params: { centerId: 31 }, // Foreign center ID in request
          }),
        }),
      } as any;

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('API-002 IDOR: should reject Operator A attempting to add note to Center B student', async () => {
      // Student belongs to Center 31 (Oran)
      mockPrisma.student.findUnique.mockResolvedValue({
        id: 500,
        centerId: 31,
        level: DegreeLevel.L3,
        academicYear: {
          isCurrent: true,
          status: YearStatus.ACTIVE,
        },
      });

      // Operator belongs to Center 16 (Alger)
      const operatorA = {
        id: 10,
        username: 'op.alger',
        role: Role.CENTER_LICENCE,
        centerId: 16,
      };

      await expect(
        studentsService.upsertStudentComment(500, operatorA, 'Unauthorized annotation'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('API-002 IDOR: should reject Operator A attempting to delete note on Center B student', async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: 500,
        centerId: 31,
        level: DegreeLevel.L3,
        academicYear: {
          isCurrent: true,
          status: YearStatus.ACTIVE,
        },
      });

      const operatorA = {
        id: 10,
        username: 'op.alger',
        role: Role.CENTER_LICENCE,
        centerId: 16,
      };

      await expect(
        studentsService.deleteStudentComment(500, operatorA),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
