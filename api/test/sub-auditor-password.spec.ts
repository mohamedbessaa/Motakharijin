import { describe, it, expect, beforeAll } from 'vitest';
import { PrismaClient, Role } from '@prisma/client';
import jwt from 'jsonwebtoken';
import * as argon2 from 'argon2';

const BASE_URL = 'http://localhost:4000/api';
const JWT_SECRET = process.env.JWT_SECRET || 'dev-super-secure-jwt-secret-min-32-chars-ok';
const prisma = new PrismaClient();

describe('Sub-Auditor Password Modification by Auditors', () => {
  let auditorToken: string;
  let subAuditorToken: string;
  let subAuditorId: number;
  let adminId: number;

  beforeAll(async () => {
    const auditor = await prisma.user.findFirst({
      where: { role: Role.CENTRAL_AUDITOR, isActive: true },
    });
    expect(auditor).toBeDefined();

    const subAuditor = await prisma.user.findFirst({
      where: { role: Role.SUB_AUDITOR, isActive: true },
    });
    expect(subAuditor).toBeDefined();
    subAuditorId = subAuditor!.id;

    const admin = await prisma.user.findFirst({
      where: { role: Role.CENTRAL_ADMIN, isActive: true },
    });
    expect(admin).toBeDefined();
    adminId = admin!.id;

    auditorToken = jwt.sign(
      {
        sub: auditor!.id,
        username: auditor!.username,
        role: auditor!.role,
        centerId: auditor!.centerId,
      },
      JWT_SECRET,
      {
        algorithm: 'HS256',
        issuer: 'motakharijin-api',
        audience: 'motakharijin-client',
        expiresIn: '1h',
      },
    );

    subAuditorToken = jwt.sign(
      {
        sub: subAuditor!.id,
        username: subAuditor!.username,
        role: subAuditor!.role,
        centerId: subAuditor!.centerId,
      },
      JWT_SECRET,
      {
        algorithm: 'HS256',
        issuer: 'motakharijin-api',
        audience: 'motakharijin-client',
        expiresIn: '1h',
      },
    );
  });

  it('Scenario 1: Auditor successfully modifies password of a sub-auditor', async () => {
    const newPassword = 'NewSecretPassword#2026';
    const res = await fetch(`${BASE_URL}/audit/sub-auditors/${subAuditorId}/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auditorToken}`,
      },
      body: JSON.stringify({
        password: newPassword,
        mustChangePassword: true,
      }),
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.userId).toBe(subAuditorId);

    // Verify User record in DB
    const updatedUser = await prisma.user.findUnique({
      where: { id: subAuditorId },
    });
    expect(updatedUser?.mustChangePassword).toBe(true);
    const isPasswordValid = await argon2.verify(updatedUser!.passwordHash, newPassword);
    expect(isPasswordValid).toBe(true);

    // Verify dual-storage in ItCredentialStore
    const itCred = await prisma.itCredentialStore.findUnique({
      where: { userId: subAuditorId },
    });
    expect(itCred?.clearPassword).toBe(newPassword);

    // Verify AuditLog was recorded
    const log = await prisma.auditLog.findFirst({
      where: {
        action: 'SUB_AUDITOR_PASSWORD_UPDATED',
        entityId: String(subAuditorId),
      },
      orderBy: { createdAt: 'desc' },
    });
    expect(log).toBeDefined();
  });

  it('Scenario 2: Validation fails if password is too short', async () => {
    const res = await fetch(`${BASE_URL}/audit/sub-auditors/${subAuditorId}/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auditorToken}`,
      },
      body: JSON.stringify({
        password: '123',
      }),
    });

    expect(res.status).toBe(400);
  });

  it('Scenario 3: Auditor cannot modify password of a non-subauditor (e.g. Admin)', async () => {
    const res = await fetch(`${BASE_URL}/audit/sub-auditors/${adminId}/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auditorToken}`,
      },
      body: JSON.stringify({
        password: 'AttemptedAdminHijack#2026',
      }),
    });

    expect(res.status).toBe(403);
  });

  it('Scenario 4: Sub-auditor cannot modify another sub-auditors password (unauthorized role)', async () => {
    const res = await fetch(`${BASE_URL}/audit/sub-auditors/${subAuditorId}/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${subAuditorToken}`,
      },
      body: JSON.stringify({
        password: 'UnauthorizedChange#2026',
      }),
    });

    expect(res.status).toBe(403);
  });
});
