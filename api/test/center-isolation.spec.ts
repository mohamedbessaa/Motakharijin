import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient, Role, DegreeLevel, BacMethod, CompletenessStatus, ValidationStatus, YearStatus } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import * as fs from 'fs';
import * as path from 'path';

const BASE_URL = 'http://localhost:4000/api';
const prisma = new PrismaClient();
const JWT_SECRET = '35e36e3524332f7fb8a063712db9ffa1f67345d90e18c558db2ac365707d1064';

const jwtService = new JwtService({
  secret: JWT_SECRET,
  signOptions: {
    expiresIn: '1h',
    algorithm: 'HS256',
    issuer: 'motakharijin-api',
    audience: 'motakharijin-client',
  },
});

function createToken(user: { id: number; username: string; role: Role; centerId?: number | null }): string {
  return jwtService.sign({
    sub: user.id,
    username: user.username,
    role: user.role,
    centerId: user.centerId ?? null,
  });
}

describe('SECURITY REMEDIATION 04: Multi-Center Authorization & Data Isolation', () => {
  let adminToken: string;
  let centralAuditorToken: string;
  let subAuditorToken: string;
  let algerL3Token: string;
  let algerM2Token: string;
  let algerSupervisorToken: string;
  let blidaL3Token: string;
  let blidaSupervisorToken: string;

  let centerAlgerId: number;
  let centerBlidaId: number;

  let algerL3StudentId: number;
  let algerM2StudentId: number;
  let blidaL3StudentId: number;

  let blidaDocumentId: string;
  let blidaOperatorUserId: number;

  let deactivatedUserToken: string;
  let deactivatedUserId: number;

  let deactivatedCenterUserToken: string;
  let deactivatedCenterId: number;

  async function login(username: string, password = 'Ufc@2026'): Promise<string> {
    const res = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
      throw new Error(`Login failed for ${username}: ${res.status} ${await res.text()}`);
    }
    const data = await res.json();
    return data.accessToken || data.access_token;
  }

  beforeAll(async () => {
    const passwordHash = await argon2.hash('Ufc@2026');

    // 1. Resolve or create Centers
    const algerCenter = await prisma.center.upsert({
      where: { code: 'ALGER_EST' },
      update: { isActive: true },
      create: { code: 'ALGER_EST', nameFr: 'Centre Alger Est', nameAr: 'مركز الجزائر شرق', isActive: true },
    });
    centerAlgerId = algerCenter.id;

    const blidaCenter = await prisma.center.upsert({
      where: { code: 'BLIDA' },
      update: { isActive: true },
      create: { code: 'BLIDA', nameFr: 'Centre Blida', nameAr: 'مركز البليدة', isActive: true },
    });
    centerBlidaId = blidaCenter.id;

    // 2. Resolve or create Academic Year
    let currentYear = await prisma.academicYear.findFirst({
      where: { isCurrent: true, status: YearStatus.ACTIVE },
    });
    if (!currentYear) {
      currentYear = await prisma.academicYear.create({
        data: { label: '2026-2027-ISO', isCurrent: true, status: YearStatus.ACTIVE },
      });
    }

    // 3. Resolve or create Document Type
    let bacDocType = await prisma.documentType.findFirst({ where: { code: 'BAC_DIPLOMA' } });
    if (!bacDocType) {
      bacDocType = await prisma.documentType.create({
        data: { code: 'BAC_DIPLOMA', nameFr: 'Diplôme du Baccalauréat', nameAr: 'شهادة البكالوريا', displayOrder: 1 },
      });
    }

    // 4. Ensure Users representing Centers
    // Central Admin
    await prisma.user.upsert({
      where: { username: 'admin.sded' },
      update: { passwordHash, isActive: true },
      create: { username: 'admin.sded', fullName: 'Direction SDED', email: 'sded.admin@ufc.dz', passwordHash, role: Role.CENTRAL_ADMIN, isActive: true },
    });

    // Central Auditor
    await prisma.user.upsert({
      where: { username: 'auditeur.sded' },
      update: { passwordHash, isActive: true },
      create: { username: 'auditeur.sded', fullName: 'Auditeur Central SDED', email: 'sded.audit@ufc.dz', passwordHash, role: Role.CENTRAL_AUDITOR, isActive: true },
    });

    // Alger Operators
    await prisma.user.upsert({
      where: { username: 'l3.alger_est' },
      update: { passwordHash, centerId: centerAlgerId, isActive: true },
      create: { username: 'l3.alger_est', fullName: 'Opérateur L3 Alger', email: 'l3.alger@ufc.dz', passwordHash, role: Role.CENTER_LICENCE, centerId: centerAlgerId, isActive: true },
    });

    await prisma.user.upsert({
      where: { username: 'm2.alger_est' },
      update: { passwordHash, centerId: centerAlgerId, isActive: true },
      create: { username: 'm2.alger_est', fullName: 'Opérateur M2 Alger', email: 'm2.alger@ufc.dz', passwordHash, role: Role.CENTER_MASTER, centerId: centerAlgerId, isActive: true },
    });

    await prisma.user.upsert({
      where: { username: 'superviseur.alger_est' },
      update: { passwordHash, centerId: centerAlgerId, isActive: true },
      create: { username: 'superviseur.alger_est', fullName: 'Superviseur Alger', passwordHash, role: Role.SUPER_OPERATOR, centerId: centerAlgerId, isActive: true },
    });

    // Blida Operators
    const blidaOp = await prisma.user.upsert({
      where: { username: 'l3.blida' },
      update: { passwordHash, centerId: centerBlidaId, isActive: true },
      create: { username: 'l3.blida', fullName: 'Opérateur L3 Blida', email: 'l3.blida@ufc.dz', passwordHash, role: Role.CENTER_LICENCE, centerId: centerBlidaId, isActive: true },
    });
    blidaOperatorUserId = blidaOp.id;

    await prisma.user.upsert({
      where: { username: 'superviseur.blida' },
      update: { passwordHash, centerId: centerBlidaId, isActive: true },
      create: { username: 'superviseur.blida', fullName: 'Superviseur Blida', passwordHash, role: Role.SUPER_OPERATOR, centerId: centerBlidaId, isActive: true },
    });

    // Sub Auditor scoped strictly to Blida L3
    const subAud = await prisma.user.upsert({
      where: { username: 'sub.blida.l3' },
      update: { passwordHash, isActive: true },
      create: { username: 'sub.blida.l3', fullName: 'Sous-Auditeur Blida L3', email: 'sub.blida@ufc.dz', passwordHash, role: Role.SUB_AUDITOR, isActive: true },
    });

    await prisma.auditorScope.upsert({
      where: {
        userId_centerId_level: {
          userId: subAud.id,
          centerId: centerBlidaId,
          level: DegreeLevel.L3,
        },
      },
      update: {},
      create: {
        userId: subAud.id,
        centerId: centerBlidaId,
        level: DegreeLevel.L3,
      },
    });

    // Deactivated user fixture
    const deactUser = await prisma.user.upsert({
      where: { username: 'deactivated.op' },
      update: { passwordHash, isActive: true }, // temporarily active to issue token
      create: { username: 'deactivated.op', fullName: 'Opérateur Révoqué', passwordHash, role: Role.CENTER_LICENCE, centerId: centerAlgerId, isActive: true },
    });
    deactivatedUserId = deactUser.id;

    // Deactivated center user fixture
    const deactCenter = await prisma.center.upsert({
      where: { code: 'INACTIVE_CENTER' },
      update: { isActive: true }, // active initially to issue token
      create: { code: 'INACTIVE_CENTER', nameFr: 'Centre Inactif', nameAr: 'مركز غير نشط', isActive: true },
    });
    deactivatedCenterId = deactCenter.id;

    await prisma.user.upsert({
      where: { username: 'user.inactive.center' },
      update: { passwordHash, centerId: deactCenter.id, isActive: true },
      create: { username: 'user.inactive.center', fullName: 'Opérateur Centre Inactif', passwordHash, role: Role.CENTER_LICENCE, centerId: deactCenter.id, isActive: true },
    });

    // 5. Ensure Students for both Centers
    // Alger L3 Student
    const algerL3 = await prisma.student.upsert({
      where: {
        matricule_academicYearId_level: {
          matricule: 'ALG-L3-1001',
          academicYearId: currentYear.id,
          level: DegreeLevel.L3,
        },
      },
      update: { centerId: centerAlgerId },
      create: {
        matricule: 'ALG-L3-1001',
        nin: '1001001001',
        matBac: 'BAC-ALG-01',
        bacYear: 2020,
        lastNameFr: 'Bensalem',
        firstNameFr: 'Nabil',
        lastNameAr: 'بنسالم',
        firstNameAr: 'نبيل',
        level: DegreeLevel.L3,
        specialty: 'Droit public',
        academicYearId: currentYear.id,
        centerId: centerAlgerId,
        bacMethod: BacMethod.PROGRES,
        completenessStatus: CompletenessStatus.GREEN,
        validationStatus: ValidationStatus.PENDING_AUDIT,
      },
    });
    algerL3StudentId = algerL3.id;

    // Alger M2 Student
    const algerM2 = await prisma.student.upsert({
      where: {
        matricule_academicYearId_level: {
          matricule: 'ALG-M2-2001',
          academicYearId: currentYear.id,
          level: DegreeLevel.M2,
        },
      },
      update: { centerId: centerAlgerId },
      create: {
        matricule: 'ALG-M2-2001',
        nin: '2001001002',
        matBac: 'BAC-ALG-02',
        bacYear: 2018,
        lastNameFr: 'Khelifi',
        firstNameFr: 'Amina',
        lastNameAr: 'خليفي',
        firstNameAr: 'أمينة',
        level: DegreeLevel.M2,
        specialty: 'Droit des affaires',
        academicYearId: currentYear.id,
        centerId: centerAlgerId,
        bacMethod: BacMethod.PROGRES,
        completenessStatus: CompletenessStatus.GREEN,
        validationStatus: ValidationStatus.PENDING_AUDIT,
      },
    });
    algerM2StudentId = algerM2.id;

    // Blida L3 Student
    const blidaL3 = await prisma.student.upsert({
      where: {
        matricule_academicYearId_level: {
          matricule: 'BLI-L3-3001',
          academicYearId: currentYear.id,
          level: DegreeLevel.L3,
        },
      },
      update: { centerId: centerBlidaId },
      create: {
        matricule: 'BLI-L3-3001',
        nin: '3001001003',
        matBac: 'BAC-BLI-01',
        bacYear: 2021,
        lastNameFr: 'Meziane',
        firstNameFr: 'Karim',
        lastNameAr: 'مزيان',
        firstNameAr: 'كريم',
        level: DegreeLevel.L3,
        specialty: 'Anglais technique',
        academicYearId: currentYear.id,
        centerId: centerBlidaId,
        bacMethod: BacMethod.PROGRES,
        completenessStatus: CompletenessStatus.GREEN,
        validationStatus: ValidationStatus.PENDING_AUDIT,
      },
    });
    blidaL3StudentId = blidaL3.id;

    // 6. Ensure Document on Blida Student
    const dummyUploadPath = path.join(process.cwd(), 'uploads', 'test_doc_blida.pdf');
    fs.mkdirSync(path.dirname(dummyUploadPath), { recursive: true });
    fs.writeFileSync(dummyUploadPath, Buffer.from('%PDF-1.4\n%test\n%%EOF'));

    const blidaDoc = await prisma.studentDocument.upsert({
      where: { storagePath: 'test/blida/BAC_DIPLOMA_test.pdf' },
      update: { studentId: blidaL3StudentId },
      create: {
        student: { connect: { id: blidaL3StudentId } },
        documentType: { connect: { id: bacDocType.id } },
        uploadedBy: { connect: { id: blidaOperatorUserId } },
        storagePath: 'test/blida/BAC_DIPLOMA_test.pdf',
        originalFilename: 'bac_karim.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      },
    });
    blidaDocumentId = blidaDoc.id;

    // 7. Obtain tokens for all participants directly via cryptographic signing
    const adminUser = await prisma.user.findUniqueOrThrow({ where: { username: 'admin.sded' } });
    const centralAuditorUser = await prisma.user.findUniqueOrThrow({ where: { username: 'auditeur.sded' } });
    const subAuditorUser = await prisma.user.findUniqueOrThrow({ where: { username: 'sub.blida.l3' } });
    const algerL3User = await prisma.user.findUniqueOrThrow({ where: { username: 'l3.alger_est' } });
    const algerM2User = await prisma.user.findUniqueOrThrow({ where: { username: 'm2.alger_est' } });
    const algerSupervisorUser = await prisma.user.findUniqueOrThrow({ where: { username: 'superviseur.alger_est' } });
    const blidaL3User = await prisma.user.findUniqueOrThrow({ where: { username: 'l3.blida' } });
    const blidaSupervisorUser = await prisma.user.findUniqueOrThrow({ where: { username: 'superviseur.blida' } });
    const deactivatedUser = await prisma.user.findUniqueOrThrow({ where: { username: 'deactivated.op' } });
    const deactivatedCenterUser = await prisma.user.findUniqueOrThrow({ where: { username: 'user.inactive.center' } });

    adminToken = createToken(adminUser);
    centralAuditorToken = createToken(centralAuditorUser);
    subAuditorToken = createToken(subAuditorUser);
    algerL3Token = createToken(algerL3User);
    algerM2Token = createToken(algerM2User);
    algerSupervisorToken = createToken(algerSupervisorUser);
    blidaL3Token = createToken(blidaL3User);
    blidaSupervisorToken = createToken(blidaSupervisorUser);
    deactivatedUserToken = createToken(deactivatedUser);
    deactivatedCenterUserToken = createToken(deactivatedCenterUser);

    // Deactivate the target account and center now that tokens were issued
    await prisma.user.update({
      where: { id: deactivatedUserId },
      data: { isActive: false },
    });

    await prisma.center.update({
      where: { id: deactivatedCenterId },
      data: { isActive: false },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  // =========================================================================
  // 1. Cross-Center Data Isolation Tests (Center A accessing Center B)
  // =========================================================================
  describe('1. Cross-Center Data Isolation (Center A attempting to access Center B)', () => {
    it('Scenario 1: Center A operator attempting to list Center B students via query tampering receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/students?centerId=${centerBlidaId}`, {
        headers: { Authorization: `Bearer ${algerL3Token}` },
      });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.message).toMatch(/Accès refusé/i);
    });

    it('Scenario 2: Center A operator attempting to view student dossier of Center B receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/students/${blidaL3StudentId}`, {
        headers: { Authorization: `Bearer ${algerL3Token}` },
      });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.message).toMatch(/Accès refusé/i);
    });

    it('Scenario 3: Center A operator attempting to view documents list of Center B student receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/students/${blidaL3StudentId}/documents`, {
        headers: { Authorization: `Bearer ${algerL3Token}` },
      });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.message).toMatch(/Accès refusé/i);
    });

    it('Scenario 4: Center A operator attempting to download/stream document of Center B student receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/students/${blidaL3StudentId}/documents/${blidaDocumentId}/file`, {
        headers: { Authorization: `Bearer ${algerL3Token}` },
      });
      expect(res.status).toBe(403);
    });

    it('Scenario 5: Center A operator attempting to upload document for Center B student receives HTTP 403 Forbidden', async () => {
      const boundary = '----WebKitFormBoundaryXCenterTest';
      const body =
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="documentTypeId"\r\n\r\n1\r\n` +
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="file"; filename="unauthorized.pdf"\r\n` +
        `Content-Type: application/pdf\r\n\r\n` +
        `%PDF-1.4\n%valid\n%%EOF\r\n` +
        `--${boundary}--\r\n`;

      const res = await fetch(`${BASE_URL}/students/${blidaL3StudentId}/documents`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${algerL3Token}`,
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
        },
        body,
      });
      expect(res.status).toBe(403);
    });

    it('Scenario 6: Center A operator attempting to modify Center B student information receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/students/${blidaL3StudentId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${algerL3Token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ lastNameFr: 'HACKED' }),
      });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.message).toMatch(/Accès refusé/i);
    });

    it('Scenario 7: Center A operator attempting to add a contextual comment on Center B student receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/students/${blidaL3StudentId}/comment`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${algerL3Token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content: 'Cross-center unauthorized note' }),
      });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.message).toMatch(/Accès refusé/i);
    });

    it('Scenario 8: Center A operator attempting to delete comment on Center B student receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/students/${blidaL3StudentId}/comment`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${algerL3Token}` },
      });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.message).toMatch(/Accès refusé/i);
    });

    it('Scenario 9: Center A operator attempting to initiate a direct transfer for Center B student receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/transfers`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${algerL3Token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          studentId: blidaL3StudentId,
          toCenterId: centerAlgerId,
          reason: 'Unauthorized cross-center transfer hijack',
        }),
      });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.message).toMatch(/Vous ne pouvez effectuer un transfert/i);
    });

    it('Scenario 10: Center operator attempting to view transfers registry receives HTTP 403 Forbidden (restricted to Supervisor)', async () => {
      const res = await fetch(`${BASE_URL}/transfers`, {
        headers: { Authorization: `Bearer ${algerL3Token}` },
      });
      expect(res.status).toBe(403);
    });

    it('Scenario 11: Center operator attempting to access national cohort import receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/students/import`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${algerL3Token}` },
      });
      expect(res.status).toBe(403);
    });

    it('Scenario 12: Center operator attempting to trigger academic campaign rollover receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/centers/academic-years/rollover`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${algerL3Token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ newYearLabel: '2027-2028-HACK' }),
      });
      expect(res.status).toBe(403);
    });

    it('Scenario 13: Center operator attempting Danger Zone reset on another center receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/centers/${centerBlidaId}/documents`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${algerL3Token}` },
      });
      expect(res.status).toBe(403);
    });
  });

  // =========================================================================
  // 2. Degree Level Isolation Tests (Cycle Licence L3 vs Master M2)
  // =========================================================================
  describe('2. Degree Level Isolation within the Same Center', () => {
    it('Scenario 14: CENTER_LICENCE (L3) operator attempting to view M2 student of their OWN center receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/students/${algerM2StudentId}`, {
        headers: { Authorization: `Bearer ${algerL3Token}` },
      });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.message).toMatch(/Licence \(L3\)/i);
    });

    it('Scenario 15: CENTER_LICENCE (L3) operator attempting to modify M2 student of their OWN center receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/students/${algerM2StudentId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${algerL3Token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ lastNameFr: 'ATTEMPT' }),
      });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.message).toMatch(/Licence \(L3\)/i);
    });

    it('Scenario 16: CENTER_MASTER (M2) operator attempting to view L3 student of their OWN center receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/students/${algerL3StudentId}`, {
        headers: { Authorization: `Bearer ${algerM2Token}` },
      });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.message).toMatch(/Master \(M2\)/i);
    });

    it('Scenario 17: Super Operator of the center has authorized visibility across both L3 and M2 within their center', async () => {
      const resL3 = await fetch(`${BASE_URL}/students/${algerL3StudentId}`, {
        headers: { Authorization: `Bearer ${algerSupervisorToken}` },
      });
      expect(resL3.status).toBe(200);

      const resM2 = await fetch(`${BASE_URL}/students/${algerM2StudentId}`, {
        headers: { Authorization: `Bearer ${algerSupervisorToken}` },
      });
      expect(resM2.status).toBe(200);
    });
  });

  // =========================================================================
  // 3. Privilege Escalation & Administrative Boundaries
  // =========================================================================
  describe('3. Privilege Escalation Prevention', () => {
    it('Scenario 18: Center operator attempting to update user accounts via administrative API receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/users/${blidaOperatorUserId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${algerL3Token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ role: Role.CENTRAL_ADMIN }),
      });
      expect(res.status).toBe(403);
    });

    it('Scenario 19: Super Operator attempting to assign an unauthorized role (CENTRAL_ADMIN) via createOperator receives HTTP 400 Bad Request', async () => {
      const res = await fetch(`${BASE_URL}/center/operators`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${algerSupervisorToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: 'escalated.admin',
          fullName: 'Escalated Admin',
          password: 'Password@2026',
          role: 'CENTRAL_ADMIN', // Rejected by class-validator @IsEnum([Role.CENTER_LICENCE, Role.CENTER_MASTER])
        }),
      });
      expect(res.status).toBe(400);
    });

    it('Scenario 20: Super Operator of Center A attempting to modify an operator of Center B receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/center/operators/${blidaOperatorUserId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${algerSupervisorToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ fullName: 'Tampered Blida Operator' }),
      });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.message).toMatch(/Accès refusé/i);
    });

    it('Scenario 21: Super Operator of Center A attempting to delete an operator of Center B receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/center/operators/${blidaOperatorUserId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${algerSupervisorToken}` },
      });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.message).toMatch(/Accès refusé/i);
    });

    it('Scenario 22: Center operator attempting to access central user audit logs receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/users/1/audit-logs`, {
        headers: { Authorization: `Bearer ${algerL3Token}` },
      });
      expect(res.status).toBe(403);
    });
  });

  // =========================================================================
  // 4. Sub-Auditor Scoping & Hierarchical State Locking
  // =========================================================================
  describe('4. Sub-Auditor Perimeter Enforcement', () => {
    it('Scenario 23: Sub-Auditor accessing assigned center student (Blida L3) succeeds with HTTP 200 OK', async () => {
      const res = await fetch(`${BASE_URL}/students/${blidaL3StudentId}`, {
        headers: { Authorization: `Bearer ${subAuditorToken}` },
      });
      expect(res.status).toBe(200);
    });

    it('Scenario 24: Sub-Auditor attempting to access out-of-scope student (Alger L3) receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/students/${algerL3StudentId}`, {
        headers: { Authorization: `Bearer ${subAuditorToken}` },
      });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.message).toMatch(/périmètre.*assigné/i);
    });

    it('Scenario 25: Sub-Auditor attempting to submit review decision on out-of-scope student receives HTTP 403 Forbidden', async () => {
      const res = await fetch(`${BASE_URL}/audit/students/${algerL3StudentId}/review`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${subAuditorToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          decision: 'REJECT',
          rejectionReasonCodes: ['DOCUMENT_ILLEGIBLE'],
          notes: 'Unauthorized audit review attempt',
        }),
      });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.message).toMatch(/périmètre.*assigné/i);
    });
  });

  // =========================================================================
  // 5. Legitimate Central Administrative & Audit Jurisdiction
  // =========================================================================
  describe('5. Central Administration and Audit Oversight (National Jurisdiction)', () => {
    it('Scenario 26: Central Admin legitimately accesses dossiers across both Center A and Center B', async () => {
      const resAlger = await fetch(`${BASE_URL}/students/${algerL3StudentId}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(resAlger.status).toBe(200);

      const resBlida = await fetch(`${BASE_URL}/students/${blidaL3StudentId}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(resBlida.status).toBe(200);
    });

    it('Scenario 27: Central Auditor legitimately accesses dossiers and audit queue across all centers', async () => {
      const resAlger = await fetch(`${BASE_URL}/students/${algerL3StudentId}`, {
        headers: { Authorization: `Bearer ${centralAuditorToken}` },
      });
      expect(resAlger.status).toBe(200);

      const resBlida = await fetch(`${BASE_URL}/students/${blidaL3StudentId}`, {
        headers: { Authorization: `Bearer ${centralAuditorToken}` },
      });
      expect(resBlida.status).toBe(200);

      const resQueue = await fetch(`${BASE_URL}/audit/queue`, {
        headers: { Authorization: `Bearer ${centralAuditorToken}` },
      });
      expect(resQueue.status).toBe(200);
    });

    it('Scenario 28: Super Operator transfer ledger only exposes transfers of their assigned center', async () => {
      const res = await fetch(`${BASE_URL}/transfers`, {
        headers: { Authorization: `Bearer ${algerSupervisorToken}` },
      });
      expect(res.status).toBe(200);
      const transfers = await res.json();
      // Every returned transfer must have fromCenterId === centerAlgerId or toCenterId === centerAlgerId
      for (const t of transfers) {
        expect([t.fromCenterId, t.toCenterId]).toContain(centerAlgerId);
      }
    });
  });

  // =========================================================================
  // 6. Real-Time Account and Regional Center Revocation
  // =========================================================================
  describe('6. Real-Time Revocation for Deactivated Accounts & Centers', () => {
    it('Scenario 29: User account deactivated in database is rejected on subsequent request with HTTP 401 Unauthorized', async () => {
      const res = await fetch(`${BASE_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${deactivatedUserToken}` },
      });
      expect(res.status).toBe(401);
      const data = await res.json();
      expect(data.message).toMatch(/compte inactif/i);
    });

    it('Scenario 30: Regional center deactivated in database immediately revokes all assigned operators with HTTP 401 Unauthorized', async () => {
      const res = await fetch(`${BASE_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${deactivatedCenterUserToken}` },
      });
      expect(res.status).toBe(401);
      const data = await res.json();
      expect(data.message).toMatch(/centre rattaché à ce compte est inactif/i);
    });
  });
});
