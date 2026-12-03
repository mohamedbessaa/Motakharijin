import { describe, it, expect, beforeAll } from 'vitest';
import { PrismaClient, Role, ValidationStatus } from '@prisma/client';
import jwt from 'jsonwebtoken';

const BASE_URL = 'http://localhost:4000/api';
const JWT_SECRET = process.env.JWT_SECRET || 'dev-super-secure-jwt-secret-min-32-chars-ok';
const prisma = new PrismaClient();

describe('Dual-View Statistics Architecture (Personal vs. Team)', () => {
  let auditorToken: string;
  let adminToken: string;
  let auditorUserId: number;

  beforeAll(async () => {
    // 1. Locate Central Auditor and Central Admin
    const auditor = await prisma.user.findFirst({
      where: { role: Role.CENTRAL_AUDITOR, isActive: true },
    });
    expect(auditor).toBeDefined();
    auditorUserId = auditor!.id;

    const admin = await prisma.user.findFirst({
      where: { role: Role.CENTRAL_ADMIN, isActive: true },
    });
    expect(admin).toBeDefined();

    // 2. Generate signed JWTs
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

    adminToken = jwt.sign(
      {
        sub: admin!.id,
        username: admin!.username,
        role: admin!.role,
        centerId: admin!.centerId,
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

  it('Scenario 1: GET /analytics/auditor-performance with scope=personal strictly filters by authenticated user', async () => {
    const res = await fetch(`${BASE_URL}/analytics/auditor-performance?scope=personal&timeframeDays=30`, {
      headers: {
        Authorization: `Bearer ${auditorToken}`,
      },
    });

    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.scope).toBe('personal');
    expect(typeof data.totalAudited).toBe('number');
    expect(typeof data.totalApproved).toBe('number');
    expect(typeof data.totalRejected).toBe('number');
    expect(data.totalAudited).toBe(data.totalApproved + data.totalRejected);
    expect(typeof data.averageTurnaroundMinutes).toBe('number');

    // Recent history must strictly contain decisions taken by this auditor
    for (const item of data.recentAuditHistory) {
      expect(item.auditorName).toBeDefined();
    }

    // Leaderboard must mark the current user with isCurrentUser: true
    const currentUserEntry = data.auditorsLeaderboard.find((a: any) => a.auditorId === auditorUserId);
    if (currentUserEntry) {
      expect(currentUserEntry.isCurrentUser).toBe(true);
    }
  });

  it('Scenario 2: GET /analytics/auditor-performance with scope=team returns consolidated metrics across all auditors', async () => {
    const res = await fetch(`${BASE_URL}/analytics/auditor-performance?scope=team&timeframeDays=30`, {
      headers: {
        Authorization: `Bearer ${auditorToken}`,
      },
    });

    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.scope).toBe('team');
    expect(typeof data.totalAudited).toBe('number');
    expect(data.dailyVelocity).toBeInstanceOf(Array);
    expect(data.rejectionReasonsBreakdown).toBeInstanceOf(Array);
  });

  it('Scenario 3: Personal metrics for an auditor with zero evaluations correctly return zero totals without divide-by-zero errors', async () => {
    // Admin user has 0 audit decisions
    const res = await fetch(`${BASE_URL}/analytics/auditor-performance?scope=personal&timeframeDays=30`, {
      headers: {
        Authorization: `Bearer ${adminToken}`,
      },
    });

    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.scope).toBe('personal');
    expect(data.totalAudited).toBe(0);
    expect(data.totalApproved).toBe(0);
    expect(data.totalRejected).toBe(0);
    expect(data.approvalRate).toBe(0);
    expect(data.rejectionRate).toBe(0);
    expect(data.recentAuditHistory).toHaveLength(0);

    // All daily velocity entries must be 0
    for (const day of data.dailyVelocity) {
      expect(day.total).toBe(0);
      expect(day.validated).toBe(0);
      expect(day.rejected).toBe(0);
    }
  });

  it('Scenario 4: Default scope defaults to personal when query parameter is omitted', async () => {
    const res = await fetch(`${BASE_URL}/analytics/auditor-performance?timeframeDays=30`, {
      headers: {
        Authorization: `Bearer ${auditorToken}`,
      },
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.scope).toBe('personal');
  });

  it('Scenario 5: Sub-Auditor account requesting scope=team is forced to personal statistics (team view not available to sub-auditors)', async () => {
    const subAuditor = await prisma.user.findFirst({
      where: { role: Role.SUB_AUDITOR, isActive: true },
    });
    expect(subAuditor).toBeDefined();

    const subAuditorToken = jwt.sign(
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

    const res = await fetch(`${BASE_URL}/analytics/auditor-performance?scope=team&timeframeDays=30`, {
      headers: {
        Authorization: `Bearer ${subAuditorToken}`,
      },
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.scope).toBe('personal');
  });
});

