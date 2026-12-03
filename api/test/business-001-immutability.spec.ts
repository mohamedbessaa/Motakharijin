import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  ForbiddenException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import {
  Role,
  DegreeLevel,
  YearStatus,
  ValidationStatus,
  CompletenessStatus,
  TransferStatus,
  BacStatus,
} from '@prisma/client';
import { StudentsService } from '../src/students/students.service.js';
import { DocumentsService } from '../src/documents/documents.service.js';
import { TransfersService } from '../src/transfers/transfers.service.js';
import { CentersService } from '../src/centers/centers.service.js';
import { ImportService } from '../src/students/import.service.js';
import { ExcelService } from '../src/import/excel.service.js';
import { AuditService } from '../src/audit/audit.service.js';
import {
  assertCampaignMutable,
  MUTABLE_CAMPAIGN_CONDITION,
} from '../src/common/campaign-rules.js';

describe('BUSINESS-001: Archived Academic Campaign Mutation & Digital Safe Immutability', () => {
  let mockPrisma: any;
  let studentsService: StudentsService;
  let transfersService: TransfersService;
  let centersService: CentersService;
  let documentsService: DocumentsService;
  let importService: ImportService;
  let excelService: ExcelService;
  let auditService: AuditService;
  let mockStorage: any;

  const activeCampaign = {
    id: 1,
    label: '2026-2027',
    isCurrent: true,
    status: YearStatus.ACTIVE,
  };

  const archivedCampaign = {
    id: 2,
    label: '2021-2022',
    isCurrent: false,
    status: YearStatus.ARCHIVED,
  };

  const closedCampaign = {
    id: 3,
    label: '2024-2025',
    isCurrent: true,
    status: YearStatus.CLOSED,
  };

  const operatorUser = {
    id: 10,
    username: 'op.alger',
    role: Role.CENTER_LICENCE,
    centerId: 16,
  };

  const auditorUser = {
    id: 20,
    username: 'auditor.central',
    role: Role.CENTRAL_AUDITOR,
    centerId: null,
  };

  beforeEach(() => {
    mockStorage = {
      deleteObject: vi.fn().mockResolvedValue(undefined),
      putObject: vi.fn().mockResolvedValue('students/16/doc.pdf'),
    };

    mockPrisma = {
      student: {
        findUnique: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        deleteMany: vi.fn(),
        count: vi.fn(),
      },
      academicYear: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      center: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
      },
      studentDocument: {
        findMany: vi.fn(),
        create: vi.fn(),
        updateMany: vi.fn(),
        deleteMany: vi.fn(),
      },
      documentType: {
        findUnique: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
      },
      requirement: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
      },
      studentComment: {
        deleteMany: vi.fn(),
      },
      transfer: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        deleteMany: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 1 }),
      },
      activityLog: {
        create: vi.fn().mockResolvedValue({ id: 1 }),
      },
      $executeRaw: vi.fn().mockResolvedValue(1),
      $executeRawUnsafe: vi.fn().mockResolvedValue(1),
      $queryRaw: vi.fn().mockResolvedValue([{ id: 1, isCurrent: true, status: YearStatus.ACTIVE }]),
      $transaction: vi.fn().mockImplementation((cb: any) => cb(mockPrisma)),
    };

    studentsService = new StudentsService(mockPrisma, {} as any);
    (studentsService as any).ensureStudentCommentTable = vi.fn().mockResolvedValue(undefined);
    (studentsService as any).ensureImportBatchInfrastructure = vi.fn().mockResolvedValue(undefined);

    transfersService = new TransfersService(mockPrisma);
    centersService = new CentersService(mockPrisma, mockStorage);
    documentsService = new DocumentsService(mockPrisma, mockStorage);
    importService = new ImportService(mockPrisma);
    excelService = new ExcelService(mockPrisma);
    auditService = new AuditService(mockPrisma);
  });

  // =========================================================================
  // SCENARIO 1: Update student in current ACTIVE campaign (Allowed)
  // =========================================================================
  it('Scenario 1: should allow update of student in current ACTIVE campaign', async () => {
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 100,
      centerId: 16,
      level: DegreeLevel.L3,
      academicYear: activeCampaign,
    });
    mockPrisma.student.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.student.findUniqueOrThrow.mockResolvedValue({
      id: 100,
      centerId: 16,
      level: DegreeLevel.L3,
      lastNameFr: 'BOUALEM',
      academicYear: activeCampaign,
    });

    const result = await studentsService.updateStudent(
      100,
      { lastNameFr: 'BOUALEM' },
      operatorUser,
    );

    expect(result.lastNameFr).toBe('BOUALEM');
    expect(mockPrisma.student.updateMany).toHaveBeenCalledWith({
      where: {
        id: 100,
        academicYear: MUTABLE_CAMPAIGN_CONDITION,
      },
      data: { lastNameFr: 'BOUALEM' },
    });
  });

  // =========================================================================
  // SCENARIO 2: Update student in non-current campaign (Rejected)
  // =========================================================================
  it('Scenario 2: should reject update of student in non-current campaign (isCurrent: false)', async () => {
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 101,
      centerId: 16,
      level: DegreeLevel.L3,
      academicYear: {
        id: 10,
        label: '2023-2024',
        isCurrent: false,
        status: YearStatus.ACTIVE,
      },
    });

    await expect(
      studentsService.updateStudent(
        101,
        { lastNameFr: 'TAMPERED' },
        operatorUser,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPrisma.student.updateMany).not.toHaveBeenCalled();
  });

  // =========================================================================
  // SCENARIO 3: Update student in CLOSED campaign (Rejected)
  // =========================================================================
  it('Scenario 3: should reject update of student in CLOSED campaign (status: CLOSED)', async () => {
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 102,
      centerId: 16,
      level: DegreeLevel.L3,
      academicYear: closedCampaign,
    });

    await expect(
      studentsService.updateStudent(
        102,
        { lastNameFr: 'TAMPERED' },
        operatorUser,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPrisma.student.updateMany).not.toHaveBeenCalled();
  });

  // =========================================================================
  // SCENARIO 4: Update student in ARCHIVED campaign (Rejected)
  // =========================================================================
  it('Scenario 4: should reject update of student in ARCHIVED campaign (status: ARCHIVED)', async () => {
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 103,
      centerId: 16,
      level: DegreeLevel.L3,
      academicYear: archivedCampaign,
    });

    await expect(
      studentsService.updateStudent(
        103,
        { lastNameFr: 'TAMPERED' },
        operatorUser,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPrisma.student.updateMany).not.toHaveBeenCalled();
  });

  // =========================================================================
  // SCENARIO 5: Missing academic year relation on student (Fail closed)
  // =========================================================================
  it('Scenario 5: should fail closed and reject modification when academicYear is missing or null', async () => {
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 104,
      centerId: 16,
      level: DegreeLevel.L3,
      academicYear: null,
    });

    await expect(
      studentsService.updateStudent(
        104,
        { lastNameFr: 'TAMPERED' },
        operatorUser,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPrisma.student.updateMany).not.toHaveBeenCalled();
  });

  // =========================================================================
  // SCENARIO 6: Resubmit archived dossier (Rejected)
  // =========================================================================
  it('Scenario 6: should reject dossier resubmission for an archived campaign student', async () => {
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 105,
      centerId: 16,
      level: DegreeLevel.L3,
      validationStatus: ValidationStatus.REJECTED,
      completenessStatus: CompletenessStatus.GREEN,
      academicYear: archivedCampaign,
    });

    await expect(
      studentsService.resubmitStudentDossier(105, operatorUser),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPrisma.student.updateMany).not.toHaveBeenCalled();
  });

  // =========================================================================
  // SCENARIO 7: Upload document to archived student (Rejected)
  // =========================================================================
  it('Scenario 7: should reject document upload for student in archived campaign', async () => {
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 106,
      centerId: 16,
      level: DegreeLevel.L3,
      academicYear: archivedCampaign,
    });

    const fakePdf = Buffer.from('%PDF-1.4 test document content');

    await expect(
      documentsService.uploadStudentDocument(
        106,
        1,
        fakePdf,
        'diploma.pdf',
        'application/pdf',
        operatorUser.id,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockStorage.putObject).not.toHaveBeenCalled();
    expect(mockPrisma.studentDocument.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // SCENARIO 8: Add comment to archived student (Rejected)
  // =========================================================================
  it('Scenario 8: should reject adding a comment to student in archived campaign', async () => {
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 107,
      centerId: 16,
      level: DegreeLevel.L3,
      academicYear: archivedCampaign,
    });

    await expect(
      studentsService.upsertStudentComment(107, operatorUser, 'Note on archived student'),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPrisma.$executeRaw).not.toHaveBeenCalled();
  });

  // =========================================================================
  // SCENARIO 9: Delete comment from archived student (Rejected)
  // =========================================================================
  it('Scenario 9: should reject deleting a comment from student in archived campaign', async () => {
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 108,
      centerId: 16,
      level: DegreeLevel.L3,
      academicYear: archivedCampaign,
    });

    await expect(
      studentsService.deleteStudentComment(108, operatorUser),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPrisma.$executeRaw).not.toHaveBeenCalled();
  });

  // =========================================================================
  // SCENARIO 10: Direct transfer for student in archived campaign (Rejected)
  // =========================================================================
  it('Scenario 10: should reject direct transfer for student in archived campaign', async () => {
    mockPrisma.center.findUnique.mockResolvedValue({ id: 31, isActive: true });
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 109,
      centerId: 16,
      level: DegreeLevel.L3,
      academicYear: archivedCampaign,
    });

    await expect(
      transfersService.initiateTransfer(
        { studentId: 109, toCenterId: 31, reason: 'Historical transfer attempt' },
        operatorUser,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPrisma.transfer.create).not.toHaveBeenCalled();
    expect(mockPrisma.student.updateMany).not.toHaveBeenCalled();
  });

  // =========================================================================
  // SCENARIO 11: Replacing a document in an archived campaign (Rejected)
  // =========================================================================
  it('Scenario 11: should reject replacing an existing document for a student in archived campaign', async () => {
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 110,
      centerId: 16,
      level: DegreeLevel.L3,
      academicYear: archivedCampaign,
      documents: [
        {
          id: 'existing-doc-uuid',
          documentTypeId: 1,
          version: 1,
          isCurrent: true,
        },
      ],
    });

    const fakePdf = Buffer.from('%PDF-1.4 updated replacement content');

    await expect(
      documentsService.uploadStudentDocument(
        110,
        1,
        fakePdf,
        'diploma_v2.pdf',
        'application/pdf',
        operatorUser.id,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockStorage.putObject).not.toHaveBeenCalled();
    expect(mockPrisma.studentDocument.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.studentDocument.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // SCENARIO 12: Deleting a document in an archived campaign (Rejected / Preserved)
  // =========================================================================
  it('Scenario 12: should preserve archived campaign documents during center cleanup and reject when no active campaign', async () => {
    // 1. When clearCenterDocuments is called, it strictly limits deletions to students belonging to activeYear
    mockPrisma.center.findUnique.mockResolvedValue({ id: 16, isActive: true });
    mockPrisma.academicYear.findFirst.mockResolvedValue(activeCampaign);
    mockPrisma.studentDocument.findMany.mockResolvedValue([
      { storagePath: '2026-2027/ALGER/L3/100/doc.pdf' },
    ]);
    mockPrisma.studentDocument.deleteMany.mockResolvedValue({ count: 1 });
    mockPrisma.student.updateMany.mockResolvedValue({ count: 1 });

    await centersService.clearCenterDocuments(16, operatorUser.id);

    // Verify query explicitly restricts deletion to activeYear.id, preserving archivedCampaign (id: 2)
    expect(mockPrisma.studentDocument.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          student: expect.objectContaining({
            centerId: 16,
            academicYearId: activeCampaign.id,
          }),
        }),
      }),
    );

    // 2. If no active mutable academic campaign exists, clearCenterDocuments throws BadRequestException
    mockPrisma.academicYear.findFirst.mockResolvedValue(null);
    await expect(
      centersService.clearCenterDocuments(16, operatorUser.id),
    ).rejects.toThrow(BadRequestException);
  });

  // =========================================================================
  // SCENARIO 13: Approving an audit review in an archived campaign (Rejected)
  // =========================================================================
  it('Scenario 13: should reject approving an audit review for a student in an archived campaign', async () => {
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 111,
      centerId: 16,
      level: DegreeLevel.L3,
      validationStatus: ValidationStatus.PENDING_AUDIT,
      completenessStatus: CompletenessStatus.GREEN,
      version: 1,
      academicYear: archivedCampaign,
    });

    await expect(
      auditService.auditStudentDossier(
        111,
        'APPROVE',
        undefined,
        'Legitimate looking approval',
        auditorUser.id,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPrisma.student.updateMany).not.toHaveBeenCalled();
  });

  // =========================================================================
  // SCENARIO 14: Rejecting an audit review in an archived campaign (Rejected)
  // =========================================================================
  it('Scenario 14: should reject performing a rejection audit review for a student in an archived campaign', async () => {
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 112,
      centerId: 16,
      level: DegreeLevel.L3,
      validationStatus: ValidationStatus.PENDING_AUDIT,
      completenessStatus: CompletenessStatus.GREEN,
      version: 1,
      academicYear: archivedCampaign,
    });

    await expect(
      auditService.auditStudentDossier(
        112,
        'REJECT',
        ['DOC_ILLEGIBLE'],
        'Reject note',
        auditorUser.id,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPrisma.student.updateMany).not.toHaveBeenCalled();
  });

  // =========================================================================
  // SCENARIO 15: Legitimate document replacement in ACTIVE current campaign (Allowed)
  // =========================================================================
  it('Scenario 15: should allow legitimate document replacement in ACTIVE current campaign, incrementing version and flipping isCurrent', async () => {
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 113,
      centerId: 16,
      level: DegreeLevel.L3,
      matricule: '2026/ALGER/113',
      specialty: 'Informatique',
      academicYearId: activeCampaign.id,
      academicYear: activeCampaign,
      center: { id: 16, code: 'ALGER', nameFr: 'Alger' },
    });
    mockPrisma.documentType.findUnique.mockResolvedValue({
      id: 1,
      code: 'BAC_CERTIFICATE',
      nameFr: 'Attestation du Bac',
      isActive: true,
    });
    mockPrisma.requirement.findFirst.mockResolvedValue({
      id: 10,
      academicYearId: activeCampaign.id,
      level: DegreeLevel.L3,
      documentTypeId: 1,
      isRequired: true,
      specialty: 'ALL',
    });
    // Existing version 1
    mockPrisma.studentDocument.findMany.mockResolvedValue([
      {
        id: 'doc-v1-uuid',
        studentId: 113,
        documentTypeId: 1,
        version: 1,
        isCurrent: true,
      },
    ]);
    mockPrisma.studentDocument.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.studentDocument.create.mockImplementation(({ data }: any) => ({
      ...data,
      student: { id: 113 },
      documentType: { id: 1, code: 'BAC_CERTIFICATE' },
      uploadedBy: { id: operatorUser.id, username: operatorUser.username },
    }));
    mockPrisma.requirement.findMany.mockResolvedValue([]);
    mockPrisma.student.update.mockResolvedValue({
      id: 113,
      matricule: '2026/ALGER/113',
      completenessStatus: CompletenessStatus.GREEN,
      validationStatus: ValidationStatus.PENDING_AUDIT,
    });

    const fakePdf = Buffer.from('%PDF-1.4 new corrected document content');

    const result = await documentsService.uploadStudentDocument(
      113,
      1,
      fakePdf,
      'bac_corrected.pdf',
      'application/pdf',
      operatorUser.id,
    );

    expect(result).toBeDefined();
    // Old version marked isCurrent: false
    expect(mockPrisma.studentDocument.updateMany).toHaveBeenCalledWith({
      where: {
        studentId: 113,
        documentTypeId: 1,
        isCurrent: true,
      },
      data: { isCurrent: false },
    });
    // New version created with version: 2 and isCurrent: true
    expect(mockPrisma.studentDocument.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          studentId: 113,
          documentTypeId: 1,
          version: 2,
          isCurrent: true,
        }),
      }),
    );
  });

  // =========================================================================
  // SCENARIO 16: Legitimate audit review in ACTIVE current campaign (Allowed)
  // =========================================================================
  it('Scenario 16: should allow legitimate audit review in ACTIVE current campaign and update validationStatus to VALIDATED', async () => {
    mockPrisma.student.findUnique.mockImplementation(({ where }: any) => {
      return Promise.resolve({
        id: where.id,
        centerId: 16,
        level: DegreeLevel.L3,
        matricule: '2026/ALGER/114',
        validationStatus: ValidationStatus.PENDING_AUDIT,
        completenessStatus: CompletenessStatus.GREEN,
        version: 1,
        academicYearId: activeCampaign.id,
        academicYear: activeCampaign,
        center: { id: 16, code: 'ALGER' },
        documents: [],
        auditedBy: null,
      });
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: auditorUser.id,
      role: Role.CENTRAL_AUDITOR,
      auditorScopes: [],
    });
    mockPrisma.student.updateMany.mockResolvedValue({ count: 1 });

    const result = await auditService.auditStudentDossier(
      114,
      'APPROVE',
      undefined,
      'Conforme aux règles académiques',
      auditorUser.id,
    );

    expect(result).toBeDefined();
    expect(mockPrisma.student.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 114,
          version: 1,
          academicYear: MUTABLE_CAMPAIGN_CONDITION,
        }),
        data: expect.objectContaining({
          validationStatus: ValidationStatus.VALIDATED,
          bacStatus: BacStatus.VERIFIED,
          version: 2,
        }),
      }),
    );
  });

  // =========================================================================
  // SCENARIO 17: Direct transfer execution in ACTIVE current campaign (Allowed)
  // =========================================================================
  it('Scenario 17: should allow legitimate direct transfer execution in ACTIVE current campaign and reassign student center', async () => {
    mockPrisma.center.findUnique.mockResolvedValue({ id: 31, code: 'ORAN', isActive: true });
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 115,
      matricule: '2026/ALGER/115',
      lastNameFr: 'HADJ',
      firstNameFr: 'Omar',
      centerId: 16,
      level: DegreeLevel.L3,
      center: { id: 16, code: 'ALGER' },
      academicYearId: activeCampaign.id,
      academicYear: activeCampaign,
    });
    mockPrisma.student.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.transfer.create.mockImplementation(({ data }: any) => ({
      id: 60,
      ...data,
      student: { id: 115 },
      fromCenter: { id: 16, code: 'ALGER' },
      toCenter: { id: 31, code: 'ORAN' },
    }));

    const result = await transfersService.initiateTransfer(
      { studentId: 115, toCenterId: 31, reason: 'Déménagement familial légitime' },
      operatorUser,
    );

    expect(result).toBeDefined();
    expect(result.status).toBe(TransferStatus.APPROVED);
    expect(mockPrisma.student.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 115,
          academicYear: MUTABLE_CAMPAIGN_CONDITION,
        },
        data: { centerId: 31 },
      }),
    );
  });

  // =========================================================================
  // SCENARIO 18: Import cohort into archived or closed campaign (Rejected)
  // =========================================================================
  it('Scenario 18: should reject importing cohort into archived campaign', async () => {
    mockPrisma.center.findUnique.mockResolvedValue({ id: 16, isActive: true });
    mockPrisma.academicYear.findUnique.mockResolvedValue(archivedCampaign);

    const fakeWorkbook = Buffer.from('dummy excel content');

    await expect(
      importService.importCohortFromExcel(
        16,
        archivedCampaign.id,
        fakeWorkbook,
        operatorUser.id,
        operatorUser.role,
        DegreeLevel.L3,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  // =========================================================================
  // SCENARIO 19: Read archived student dossier (Allowed without database mutation)
  // =========================================================================
  it('Scenario 19: should allow reading archived student dossier without mutating PostgreSQL', async () => {
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 112,
      matricule: '2021/ALGER/01',
      centerId: 16,
      level: DegreeLevel.L3,
      specialty: 'Informatique',
      completenessStatus: CompletenessStatus.RED,
      validationStatus: ValidationStatus.VALIDATED,
      academicYear: archivedCampaign,
      center: { code: 'ALGER', nameFr: 'Alger' },
      documents: [],
    });
    mockPrisma.requirement.findMany.mockResolvedValue([]);

    const studentDossier = await studentsService.findStudentById(112, operatorUser);

    expect(studentDossier).toBeDefined();
    expect(studentDossier.id).toBe(112);
    // Crucial digital safe verification: GET must NEVER execute update against PostgreSQL
    expect(mockPrisma.student.update).not.toHaveBeenCalled();
    expect(mockPrisma.student.updateMany).not.toHaveBeenCalled();
  });

  // =========================================================================
  // SCENARIO 20: Global destructive operations (Disabled / Rejected)
  // =========================================================================
  it('Scenario 20: should permanently disable global danger zone mass deletion operations', async () => {
    await expect(
      centersService.clearAllCentersDocuments(1),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      centersService.deleteAllCentersCohorts(1),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      centersService.resetAllCentersVaults(1),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPrisma.studentDocument.deleteMany).not.toHaveBeenCalled();
    expect(mockPrisma.student.deleteMany).not.toHaveBeenCalled();
  });

  // =========================================================================
  // SCENARIO 21: Concurrency TOCTOU test (Conditional update rejects if state changed)
  // =========================================================================
  it('Scenario 21: should reject update via atomic updateMany when campaign is archived concurrently (TOCTOU)', async () => {
    // Initial fetch sees active campaign
    mockPrisma.student.findUnique.mockResolvedValue({
      id: 115,
      centerId: 16,
      level: DegreeLevel.L3,
      academicYear: activeCampaign,
    });

    // Concurrently, campaign was archived before updateMany executes, resulting in 0 rows matched
    mockPrisma.student.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      studentsService.updateStudent(
        115,
        { lastNameFr: 'RACED_UPDATE' },
        operatorUser,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPrisma.student.updateMany).toHaveBeenCalledWith({
      where: {
        id: 115,
        academicYear: MUTABLE_CAMPAIGN_CONDITION,
      },
      data: { lastNameFr: 'RACED_UPDATE' },
    });
    // findUniqueOrThrow must not be reached
    expect(mockPrisma.student.findUniqueOrThrow).not.toHaveBeenCalled();
  });
});
