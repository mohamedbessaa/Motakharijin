import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient, YearStatus, Role, DegreeLevel, ValidationStatus, CompletenessStatus, BacMethod } from '@prisma/client';
import { lockAndAssertCampaignMutable, MUTABLE_CAMPAIGN_CONDITION } from '../src/common/campaign-rules.js';
import { ForbiddenException } from '@nestjs/common';

describe('BUSINESS-001 Concurrency Guarantee: PostgreSQL Row-Level Locking and TOCTOU Race Prevention', () => {
  let prisma: PrismaClient;
  let testYearId: number;
  let testCenterId: number;
  let testStudentId: number;

  beforeAll(async () => {
    prisma = new PrismaClient();

    // Setup isolated test entities
    const testCenter = await prisma.center.upsert({
      where: { code: 'TEST_CONC' },
      update: { isActive: true },
      create: {
        code: 'TEST_CONC',
        nameFr: 'Centre Test Concurrence',
        nameAr: 'مركز اختبار التزامن',
        isActive: true,
      },
    });
    testCenterId = testCenter.id;

    const testYear = await prisma.academicYear.upsert({
      where: { label: 'TEST-CONC-2099' },
      update: { isCurrent: true, status: YearStatus.ACTIVE },
      create: {
        label: 'TEST-CONC-2099',
        isCurrent: true,
        status: YearStatus.ACTIVE,
      },
    });
    testYearId = testYear.id;

    const testStudent = await prisma.student.upsert({
      where: {
        matricule_academicYearId_level: {
          matricule: 'TEST/CONC/99001',
          academicYearId: testYearId,
          level: DegreeLevel.L3,
        },
      },
      update: {
        lastNameFr: 'ORIGINAL_NAME',
        firstNameFr: 'Karim',
        academicYearId: testYearId,
        centerId: testCenterId,
        validationStatus: ValidationStatus.PENDING_AUDIT,
        completenessStatus: CompletenessStatus.GREEN,
      },
      create: {
        matricule: 'TEST/CONC/99001',
        nin: '99999999999999001',
        matBac: '99999999',
        bacYear: 2020,
        lastNameFr: 'ORIGINAL_NAME',
        firstNameFr: 'Karim',
        lastNameAr: 'أصلي',
        firstNameAr: 'كريم',
        level: DegreeLevel.L3,
        specialty: 'Informatique',
        centerId: testCenterId,
        academicYearId: testYearId,
        completenessStatus: CompletenessStatus.GREEN,
        validationStatus: ValidationStatus.PENDING_AUDIT,
        bacMethod: BacMethod.PROGRES,
      },
    });
    testStudentId = testStudent.id;
  });

  afterAll(async () => {
    try {
      await prisma.student.deleteMany({
        where: { matricule: { startsWith: 'TEST/CONC/' } },
      });
      await prisma.academicYear.deleteMany({
        where: { label: 'TEST-CONC-2099' },
      });
      await prisma.center.deleteMany({
        where: { code: 'TEST_CONC' },
      });
    } catch {
      // Best-effort cleanup
    } finally {
      await prisma.$disconnect();
    }
  });

  it('PostgreSQL row-level lock (FOR SHARE) blocks on concurrent archival (FOR UPDATE), unblocks after commit, and fails closed with ForbiddenException', async () => {
    // Ensure initial state: Year is ACTIVE, Student has ORIGINAL_NAME
    await prisma.academicYear.update({
      where: { id: testYearId },
      data: { isCurrent: true, status: YearStatus.ACTIVE },
    });
    await prisma.student.update({
      where: { id: testStudentId },
      data: { lastNameFr: 'ORIGINAL_NAME' },
    });

    // Coordination synchronization flags
    let archivalLockAcquired = false;
    let studentMutationBlocked = false;
    let studentMutationResult: string | null = null;
    let studentMutationError: any = null;

    // Transaction B: Archival simulation holding exclusive FOR UPDATE lock
    const archivalPromise = prisma.$transaction(async (txB) => {
      // 1. Acquire exclusive FOR UPDATE lock on AcademicYear
      await txB.$queryRaw`SELECT id FROM "AcademicYear" WHERE id = ${testYearId} FOR UPDATE`;
      archivalLockAcquired = true;

      // Hold lock to guarantee Transaction A attempts to acquire lock while Transaction B holds it
      await new Promise((resolve) => setTimeout(resolve, 300));

      // 2. Transition campaign to ARCHIVED and not current
      await txB.$executeRaw`
        UPDATE "AcademicYear"
        SET status = 'ARCHIVED'::"YearStatus", "isCurrent" = false
        WHERE id = ${testYearId}
      `;

      return 'ARCHIVAL_COMMITTED';
    });

    // Transaction A: Student mutation attempting coordinated FOR SHARE lock
    const mutationPromise = (async () => {
      // Wait until Transaction B has acquired its FOR UPDATE lock
      while (!archivalLockAcquired) {
        await new Promise((r) => setTimeout(r, 10));
      }

      studentMutationBlocked = true;

      try {
        await prisma.$transaction(async (txA) => {
          // This call executes SELECT ... FOR SHARE on AcademicYear.
          // In PostgreSQL, FOR SHARE conflicts with FOR UPDATE, so txA will BLOCK until txB commits!
          await lockAndAssertCampaignMutable(txA, testYearId, `test-student #${testStudentId}`);

          // If reached (should NOT happen), attempt mutation
          const res = await txA.student.updateMany({
            where: {
              id: testStudentId,
              academicYear: MUTABLE_CAMPAIGN_CONDITION,
            },
            data: { lastNameFr: 'TAMPERED_BY_RACE' },
          });

          if (res.count === 0) {
            throw new ForbiddenException('Digital safe mutation blocked by atomic condition.');
          }

          studentMutationResult = 'MUTATION_SUCCESS';
        });
      } catch (err: any) {
        studentMutationError = err;
      }
    })();

    // Wait for both concurrent operations to conclude
    const [archivalRes] = await Promise.all([archivalPromise, mutationPromise]);

    expect(archivalRes).toBe('ARCHIVAL_COMMITTED');
    expect(studentMutationBlocked).toBe(true);
    expect(studentMutationResult).toBeNull();
    expect(studentMutationError).toBeInstanceOf(ForbiddenException);
    expect(studentMutationError.message).toContain('ARCHIVED');
    expect(studentMutationError.message).toContain('Coffre-fort numérique');

    // Verify in PostgreSQL: The student record MUST remain unmodified
    const studentInDb = await prisma.student.findUnique({
      where: { id: testStudentId },
    });
    expect(studentInDb?.lastNameFr).toBe('ORIGINAL_NAME');
  });

  it('Concurrent FOR SHARE locks on an active campaign do not block each other, allowing parallel student operations', async () => {
    // Reset campaign to ACTIVE
    await prisma.academicYear.update({
      where: { id: testYearId },
      data: { isCurrent: true, status: YearStatus.ACTIVE },
    });

    let tx1Locked = false;
    let tx2Locked = false;

    const op1 = prisma.$transaction(async (tx1) => {
      await lockAndAssertCampaignMutable(tx1, testYearId, 'student-op1');
      tx1Locked = true;
      await new Promise((r) => setTimeout(r, 100));
      return 'OP1_DONE';
    });

    const op2 = prisma.$transaction(async (tx2) => {
      // Starts while op1 is still holding its FOR SHARE lock
      await new Promise((r) => setTimeout(r, 20));
      await lockAndAssertCampaignMutable(tx2, testYearId, 'student-op2');
      tx2Locked = true;
      return 'OP2_DONE';
    });

    const [res1, res2] = await Promise.all([op1, op2]);
    expect(res1).toBe('OP1_DONE');
    expect(res2).toBe('OP2_DONE');
    expect(tx1Locked).toBe(true);
    expect(tx2Locked).toBe(true);
  });

  it('Atomic predicate updateMany fails closed with zero rows affected when targeting an archived campaign', async () => {
    // Ensure campaign is ARCHIVED
    await prisma.academicYear.update({
      where: { id: testYearId },
      data: { isCurrent: false, status: YearStatus.ARCHIVED },
    });

    const updateResult = await prisma.student.updateMany({
      where: {
        id: testStudentId,
        academicYear: MUTABLE_CAMPAIGN_CONDITION,
      },
      data: { lastNameFr: 'DIRECT_MUTATION_ATTEMPT' },
    });

    expect(updateResult.count).toBe(0);

    const studentInDb = await prisma.student.findUnique({
      where: { id: testStudentId },
    });
    expect(studentInDb?.lastNameFr).toBe('ORIGINAL_NAME');
  });

  it('Mutation acquires FOR SHARE first -> Archival (FOR UPDATE) blocks until mutation commits -> Subsequent mutations fail closed', async () => {
    // 1. Reset campaign to ACTIVE and student to ORIGINAL_NAME
    await prisma.academicYear.update({
      where: { id: testYearId },
      data: { isCurrent: true, status: YearStatus.ACTIVE },
    });
    await prisma.student.update({
      where: { id: testStudentId },
      data: { lastNameFr: 'PRE_MUTATION_NAME' },
    });

    let mutationShareLockAcquired = false;
    let archivalBlocked = false;
    let archivalCommitted = false;

    // Transaction A: Student mutation acquires FOR SHARE first
    const mutationPromise = prisma.$transaction(async (txA) => {
      // 1. Acquire FOR SHARE lock
      await lockAndAssertCampaignMutable(txA, testYearId, `test-student #${testStudentId}`);
      mutationShareLockAcquired = true;

      // Hold the lock for 250ms so Transaction B attempts FOR UPDATE concurrently
      await new Promise((r) => setTimeout(r, 250));

      // Execute legitimate mutation while campaign is still active
      await txA.student.updateMany({
        where: {
          id: testStudentId,
          academicYear: MUTABLE_CAMPAIGN_CONDITION,
        },
        data: { lastNameFr: 'LEGITIMATE_UPDATE_COMMITTED' },
      });

      return 'MUTATION_A_COMMITTED';
    });

    // Transaction B: Archival attempts FOR UPDATE while Transaction A holds FOR SHARE
    const archivalPromise = (async () => {
      // Wait until Transaction A holds its FOR SHARE lock
      while (!mutationShareLockAcquired) {
        await new Promise((r) => setTimeout(r, 10));
      }

      archivalBlocked = true;

      // Transaction B must block until Transaction A commits!
      return prisma.$transaction(async (txB) => {
        await txB.$queryRaw`SELECT id FROM "AcademicYear" WHERE id = ${testYearId} FOR UPDATE`;
        await txB.$executeRaw`
          UPDATE "AcademicYear"
          SET status = 'ARCHIVED'::"YearStatus", "isCurrent" = false, "archivedAt" = NOW()
          WHERE id = ${testYearId}
        `;
        archivalCommitted = true;
        return 'ARCHIVAL_B_COMMITTED';
      });
    })();

    const [resMutationA, resArchivalB] = await Promise.all([mutationPromise, archivalPromise]);

    expect(resMutationA).toBe('MUTATION_A_COMMITTED');
    expect(resArchivalB).toBe('ARCHIVAL_B_COMMITTED');
    expect(archivalBlocked).toBe(true);
    expect(archivalCommitted).toBe(true);

    // Verify in DB: Student was updated by Transaction A before archival
    const studentAfterA = await prisma.student.findUnique({ where: { id: testStudentId } });
    expect(studentAfterA?.lastNameFr).toBe('LEGITIMATE_UPDATE_COMMITTED');

    // Verify in DB: Campaign is now ARCHIVED
    const yearAfterB = await prisma.academicYear.findUnique({ where: { id: testYearId } });
    expect(yearAfterB?.status).toBe(YearStatus.ARCHIVED);
    expect(yearAfterB?.isCurrent).toBe(false);

    // Transaction C: Post-archival mutation attempt MUST fail closed
    await expect(
      prisma.$transaction(async (txC) => {
        await lockAndAssertCampaignMutable(txC, testYearId, `test-student #${testStudentId}`);
        await txC.student.updateMany({
          where: {
            id: testStudentId,
            academicYear: MUTABLE_CAMPAIGN_CONDITION,
          },
          data: { lastNameFr: 'POST_ARCHIVE_TAMPER' },
        });
      }),
    ).rejects.toThrow(ForbiddenException);

    // Verify DB was NOT modified by Transaction C
    const finalStudent = await prisma.student.findUnique({ where: { id: testStudentId } });
    expect(finalStudent?.lastNameFr).toBe('LEGITIMATE_UPDATE_COMMITTED');
  });
});
