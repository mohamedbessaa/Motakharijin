import { Injectable, NotFoundException } from '@nestjs/common';
import { ActivityAction, Role, ValidationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';

const REVIEW_ACTIONS = ['DOSSIER_VALIDATED', 'DOSSIER_REJECTED'];
const CENTRAL_ROLES: string[] = [Role.CENTRAL_AUDITOR, Role.CENTRAL_ADMIN];
const ONLINE_WINDOW_MS = 2 * 60 * 1000; // heartbeat every 30 s → "online" if seen in the last 2 min

/** Local (server time zone) calendar day key: YYYY-MM-DD */
function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function periodStart(days: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - (days - 1));
  return d;
}

/**
 * Ordered list of day keys for the daily chart, ending today. Long periods ("Tout") start at the
 * first real activity and never span more than the last 366 days.
 */
function dayKeys(from: Date, earliestActivity?: Date | null): string[] {
  const keys: string[] = [];
  const floor = new Date();
  floor.setHours(0, 0, 0, 0);
  floor.setDate(floor.getDate() - 365);
  let start = from;
  if (earliestActivity && earliestActivity > start) {
    start = new Date(earliestActivity);
    start.setHours(0, 0, 0, 0);
  }
  if (start < floor) start = floor;
  const d = new Date(start);
  const today = dayKey(new Date());
  while (keys.length < 366) {
    const k = dayKey(d);
    keys.push(k);
    if (k === today) break;
    d.setDate(d.getDate() + 1);
  }
  return keys;
}

export function normalizeDays(raw?: string | number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 30;
  return Math.min(Math.round(n), 3650);
}

@Injectable()
export class TrackingService {
  constructor(private readonly prisma: PrismaService) {}

  // ======================================================================
  // SUB-AUDITOR TRACKING (for the central auditor / admin)
  // ======================================================================
  async getSubAuditorTracking(subAuditorId: number, days: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: subAuditorId },
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        lastActiveAt: true,
        createdAt: true,
        auditorScopes: {
          select: { centerId: true, level: true, center: { select: { id: true, code: true, nameFr: true, nameAr: true } } },
        },
      },
    });
    if (!user || user.role !== Role.SUB_AUDITOR) {
      throw new NotFoundException(`Sous-auditeur introuvable (ID: ${subAuditorId}).`);
    }

    const from = periodStart(days);
    const todayKey = dayKey(new Date());

    // Decisions taken by this sub-auditor in the period (audit log = full history of every decision)
    const logs: {
      id: string;
      action: string;
      entityId: string;
      centerId: number | null;
      metadata: any;
      createdAt: Date;
    }[] = await this.prisma.auditLog.findMany({
      where: { userId: subAuditorId, action: { in: REVIEW_ACTIONS }, createdAt: { gte: from } },
      select: { id: true, action: true, entityId: true, centerId: true, metadata: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });

    // Complete with the dossiers whose last decision belongs to this sub-auditor but has no audit-log
    // entry (imported / legacy data): same student + same time (±60 s) is not counted twice.
    const legacy = await this.prisma.student.findMany({
      where: {
        auditedById: subAuditorId,
        auditedAt: { gte: from },
        validationStatus: { in: [ValidationStatus.VALIDATED, ValidationStatus.REJECTED] },
      },
      select: { id: true, centerId: true, auditedAt: true, validationStatus: true, rejectionReason: true, rejectionComment: true, matricule: true },
    });
    for (const st of legacy) {
      if (!st.auditedAt) continue;
      const covered = logs.some(
        (l) => l.entityId === String(st.id) && Math.abs(l.createdAt.getTime() - st.auditedAt!.getTime()) < 60_000,
      );
      if (covered) continue;
      logs.push({
        id: `student-${st.id}`,
        action: st.validationStatus === ValidationStatus.VALIDATED ? 'DOSSIER_VALIDATED' : 'DOSSIER_REJECTED',
        entityId: String(st.id),
        centerId: st.centerId,
        metadata: {
          matricule: st.matricule,
          rejectionReasons: st.rejectionReason
            ? st.rejectionReason.split(',').map((x) => x.trim()).filter(Boolean)
            : undefined,
          rejectionComment: st.rejectionComment,
        },
        createdAt: st.auditedAt,
      });
    }
    logs.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const [allTimeLogged, allTimeOnDossiers] = await Promise.all([
      this.prisma.auditLog.count({ where: { userId: subAuditorId, action: { in: REVIEW_ACTIONS } } }),
      this.prisma.student.count({ where: { auditedById: subAuditorId } }),
    ]);
    const allTimeValidated = Math.max(allTimeLogged, allTimeOnDossiers);
    const allTimeRejected = 0;

    const studentIds = Array.from(new Set(logs.map((l) => Number(l.entityId)).filter((n) => Number.isInteger(n))));

    // Students concerned (current state)
    const students = studentIds.length
      ? await this.prisma.student.findMany({
          where: { id: { in: studentIds } },
          select: {
            id: true,
            matricule: true,
            lastNameFr: true,
            firstNameFr: true,
            lastNameAr: true,
            firstNameAr: true,
            level: true,
            validationStatus: true,
            centerId: true,
            center: { select: { nameFr: true, nameAr: true } },
          },
        })
      : [];
    const studentById = new Map(students.map((s) => [s.id, s]));

    // Later decisions by central auditors on the same dossiers → "overturned" (quality indicator)
    const laterCentral = studentIds.length
      ? await this.prisma.auditLog.findMany({
          where: {
            entityType: 'Student',
            entityId: { in: studentIds.map(String) },
            action: { in: REVIEW_ACTIONS },
            userId: { not: subAuditorId },
            createdAt: { gte: from },
            user: { role: { in: [Role.CENTRAL_AUDITOR, Role.CENTRAL_ADMIN] } },
          },
          select: { entityId: true, action: true, createdAt: true, user: { select: { fullName: true, username: true } } },
        })
      : [];

    const overturnOf = (l: (typeof logs)[number]) =>
      laterCentral.find((c) => c.entityId === l.entityId && c.createdAt > l.createdAt && c.action !== l.action) || null;

    // Rejection reason labels
    const reasonCatalog = await this.prisma.rejectionReason.findMany({ select: { code: true, labelFr: true, labelAr: true } });
    const reasonLabel = new Map(reasonCatalog.map((r) => [r.code, r]));

    // Aggregations
    const keys = dayKeys(from, days > 90 ? logs[logs.length - 1]?.createdAt : null);
    const daily = new Map(keys.map((k) => [k, { date: k, validated: 0, rejected: 0 }]));
    const hourly = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0 }));
    const reasonCounts = new Map<string, number>();
    const activeDays = new Set<string>();
    let validated = 0;
    let rejected = 0;
    let overturned = 0;
    let decisionsToday = 0;
    const perScope = new Map<string, { validated: number; rejected: number }>();

    for (const l of logs) {
      const k = dayKey(l.createdAt);
      activeDays.add(k);
      if (k === todayKey) decisionsToday++;
      const bucket = daily.get(k);
      const isValidation = l.action === 'DOSSIER_VALIDATED';
      if (isValidation) validated++;
      else rejected++;
      if (bucket) {
        if (isValidation) bucket.validated++;
        else bucket.rejected++;
      }
      hourly[l.createdAt.getHours()].count++;
      if (!isValidation) {
        const codes = ((l.metadata as any)?.rejectionReasons as string[] | undefined) || [];
        for (const c of codes.length ? codes : ['CUSTOM_REASON']) reasonCounts.set(c, (reasonCounts.get(c) || 0) + 1);
      }
      if (overturnOf(l)) overturned++;
      const st = studentById.get(Number(l.entityId));
      if (st) {
        const sk = `${st.centerId}_${st.level}`;
        const ps = perScope.get(sk) || { validated: 0, rejected: 0 };
        if (isValidation) ps.validated++;
        else ps.rejected++;
        perScope.set(sk, ps);
      }
    }

    // Scope progress in the current campaign (whole scope, all auditors)
    const currentYear = await this.prisma.academicYear.findFirst({ where: { isCurrent: true }, select: { id: true, label: true } });
    const scopes = [];
    for (const sc of user.auditorScopes) {
      const grouped = currentYear
        ? await this.prisma.student.groupBy({
            by: ['validationStatus'],
            where: { academicYearId: currentYear.id, centerId: sc.centerId, level: sc.level },
            _count: { _all: true },
          })
        : [];
      const count = (s: ValidationStatus) => grouped.find((g) => g.validationStatus === s)?._count._all || 0;
      const total = grouped.reduce((a, g) => a + g._count._all, 0);
      const mine = perScope.get(`${sc.centerId}_${sc.level}`) || { validated: 0, rejected: 0 };
      scopes.push({
        centerId: sc.centerId,
        centerCode: sc.center.code,
        centerNameFr: sc.center.nameFr,
        centerNameAr: sc.center.nameAr,
        level: sc.level,
        total,
        notReady: count(ValidationStatus.NOT_READY),
        pending: count(ValidationStatus.PENDING_AUDIT) + count(ValidationStatus.REVISION_REQUIRED),
        validated: count(ValidationStatus.VALIDATED),
        rejected: count(ValidationStatus.REJECTED),
        decidedByThisAuditorInPeriod: mine.validated + mine.rejected,
        validatedByThisAuditorInPeriod: mine.validated,
        rejectedByThisAuditorInPeriod: mine.rejected,
      });
    }

    const decisions = validated + rejected;
    const lastDecisionAt = logs[0]?.createdAt || null;

    return {
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        isActive: user.isActive,
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt,
        lastActiveAt: user.lastActiveAt,
        online: Boolean(user.lastActiveAt && Date.now() - user.lastActiveAt.getTime() < ONLINE_WINDOW_MS),
      },
      period: { days, from, to: new Date(), academicYear: currentYear?.label || null },
      kpis: {
        decisions,
        validated,
        rejected,
        approvalRate: decisions ? Math.round((validated / decisions) * 1000) / 10 : 0,
        decisionsToday,
        activeDays: activeDays.size,
        avgPerActiveDay: activeDays.size ? Math.round((decisions / activeDays.size) * 10) / 10 : 0,
        overturnedByCentral: overturned,
        overturnRate: decisions ? Math.round((overturned / decisions) * 1000) / 10 : 0,
        lastDecisionAt,
        allTimeDecisions: allTimeValidated + allTimeRejected,
        pendingInScope: scopes.reduce((a, s) => a + s.pending, 0),
      },
      daily: Array.from(daily.values()),
      hourly,
      scopes,
      topRejectionReasons: Array.from(reasonCounts.entries())
        .map(([code, count]) => ({
          code,
          labelFr: reasonLabel.get(code)?.labelFr || (code === 'CUSTOM_REASON' ? 'Motif personnalisé' : code),
          labelAr: reasonLabel.get(code)?.labelAr || (code === 'CUSTOM_REASON' ? 'سبب مخصص' : code),
          count,
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
      recentDecisions: logs.slice(0, 100).map((l) => {
        const st = studentById.get(Number(l.entityId));
        const ov = overturnOf(l);
        const meta = (l.metadata as any) || {};
        return {
          at: l.createdAt,
          decision: l.action === 'DOSSIER_VALIDATED' ? 'VALIDATED' : 'REJECTED',
          studentId: Number(l.entityId),
          matricule: st?.matricule || meta.matricule || '—',
          lastNameFr: st?.lastNameFr || '',
          firstNameFr: st?.firstNameFr || '',
          lastNameAr: st?.lastNameAr || '',
          firstNameAr: st?.firstNameAr || '',
          level: st?.level || null,
          centerFr: st?.center?.nameFr || '',
          centerAr: st?.center?.nameAr || '',
          currentStatus: st?.validationStatus || null,
          reasons: (meta.rejectionReasons as string[] | undefined)?.map((c) => reasonLabel.get(c)?.labelFr || c) || [],
          comment: meta.rejectionComment || meta.notes || null,
          overturnedBy: ov ? ov.user?.fullName || ov.user?.username || 'Auditeur central' : null,
          overturnedAt: ov?.createdAt || null,
        };
      }),
    };
  }

  // ======================================================================
  // CENTER OPERATOR TRACKING (for the center director / admin)
  // ======================================================================
  async getOperatorTracking(centerId: number, operatorId: number, days: number) {
    const user = await this.prisma.user.findFirst({
      where: { id: operatorId, centerId, role: { in: [Role.CENTER_LICENCE, Role.CENTER_MASTER] } },
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        lastActiveAt: true,
        createdAt: true,
      },
    });
    if (!user) throw new NotFoundException(`Opérateur introuvable dans ce centre (ID: ${operatorId}).`);

    const from = periodStart(days);
    const todayKey = dayKey(new Date());

    const [docs, sessions, allTimeUploads] = await Promise.all([
      this.prisma.studentDocument.findMany({
        where: { uploadedById: operatorId, uploadedAt: { gte: from } },
        select: {
          id: true,
          uploadedAt: true,
          version: true,
          sizeBytes: true,
          isCurrent: true,
          documentType: { select: { code: true, nameFr: true, nameAr: true } },
          student: {
            select: {
              id: true,
              matricule: true,
              lastNameFr: true,
              firstNameFr: true,
              lastNameAr: true,
              firstNameAr: true,
              level: true,
              completenessStatus: true,
              validationStatus: true,
              rejectionReason: true,
            },
          },
        },
        orderBy: { uploadedAt: 'desc' },
      }),
      this.prisma.activityLog.findMany({
        where: {
          userId: operatorId,
          createdAt: { gte: from },
          action: { in: [ActivityAction.LOGIN, ActivityAction.LOGOUT] },
        },
        select: { action: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.studentDocument.count({ where: { uploadedById: operatorId } }),
    ]);

    const earliest = [docs[docs.length - 1]?.uploadedAt, sessions[sessions.length - 1]?.createdAt]
      .filter((x): x is Date => Boolean(x))
      .sort((a, b) => a.getTime() - b.getTime())[0];
    const keys = dayKeys(from, days > 90 ? earliest : null);
    const daily = new Map(
      keys.map((k) => [k, { date: k, uploads: 0, logins: 0, firstAt: null as Date | null, lastAt: null as Date | null }]),
    );
    const touch = (b: { firstAt: Date | null; lastAt: Date | null }, at: Date) => {
      if (!b.firstAt || at < b.firstAt) b.firstAt = at;
      if (!b.lastAt || at > b.lastAt) b.lastAt = at;
    };
    const hourly = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0 }));
    const byType = new Map<string, { code: string; nameFr: string; nameAr: string; count: number }>();
    const studentsMap = new Map<
      number,
      {
        id: number;
        matricule: string;
        lastNameFr: string;
        firstNameFr: string;
        lastNameAr: string;
        firstNameAr: string;
        level: string;
        completenessStatus: string;
        validationStatus: string;
        uploads: number;
        lastUploadAt: Date;
      }
    >();
    let replacements = 0;
    let uploadsToday = 0;
    let bytes = 0;

    for (const d of docs) {
      const k = dayKey(d.uploadedAt);
      const b = daily.get(k);
      if (b) {
        b.uploads++;
        touch(b, d.uploadedAt);
      }
      if (k === todayKey) uploadsToday++;
      hourly[d.uploadedAt.getHours()].count++;
      if (d.version > 1) replacements++;
      bytes += d.sizeBytes;
      const t = byType.get(d.documentType.code) || { code: d.documentType.code, nameFr: d.documentType.nameFr, nameAr: d.documentType.nameAr, count: 0 };
      t.count++;
      byType.set(d.documentType.code, t);
      const s = studentsMap.get(d.student.id);
      if (s) {
        s.uploads++;
        if (d.uploadedAt > s.lastUploadAt) s.lastUploadAt = d.uploadedAt;
      } else {
        studentsMap.set(d.student.id, {
          id: d.student.id,
          matricule: d.student.matricule,
          lastNameFr: d.student.lastNameFr,
          firstNameFr: d.student.firstNameFr,
          lastNameAr: d.student.lastNameAr,
          firstNameAr: d.student.firstNameAr,
          level: d.student.level,
          completenessStatus: d.student.completenessStatus,
          validationStatus: d.student.validationStatus,
          uploads: 1,
          lastUploadAt: d.uploadedAt,
        });
      }
    }

    let logins = 0;
    for (const s of sessions) {
      const b = daily.get(dayKey(s.createdAt));
      if (b) {
        if (s.action === ActivityAction.LOGIN) b.logins++;
        touch(b, s.createdAt);
      }
      if (s.action === ActivityAction.LOGIN) logins++;
    }

    const dailyArr = Array.from(daily.values());
    const activeDays = dailyArr.filter((d) => d.uploads > 0 || d.logins > 0).length;
    const studentsArr = Array.from(studentsMap.values()).sort((a, b) => b.lastUploadAt.getTime() - a.lastUploadAt.getTime());

    // Unified timeline (uploads + logins/logouts)
    const timeline = [
      ...docs.slice(0, 120).map((d) => ({
        at: d.uploadedAt,
        type: d.version > 1 ? 'REPLACE' : 'UPLOAD',
        documentFr: d.documentType.nameFr,
        documentAr: d.documentType.nameAr,
        version: d.version,
        studentId: d.student.id,
        matricule: d.student.matricule,
        studentNameFr: `${d.student.lastNameFr} ${d.student.firstNameFr}`.trim(),
        studentNameAr: `${d.student.lastNameAr} ${d.student.firstNameAr}`.trim(),
      })),
      ...sessions.slice(0, 60).map((s) => ({ at: s.createdAt, type: s.action === ActivityAction.LOGIN ? 'LOGIN' : 'LOGOUT' })),
    ]
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, 120);

    return {
      user: {
        ...user,
        online: Boolean(user.lastActiveAt && Date.now() - user.lastActiveAt.getTime() < ONLINE_WINDOW_MS),
      },
      period: { days, from, to: new Date() },
      kpis: {
        uploads: docs.length,
        uploadsToday,
        replacements,
        distinctStudents: studentsMap.size,
        studentsComplete: studentsArr.filter((s) => s.completenessStatus === 'GREEN').length,
        studentsValidated: studentsArr.filter((s) => s.validationStatus === 'VALIDATED').length,
        studentsRejected: studentsArr.filter((s) => s.validationStatus === 'REJECTED').length,
        logins,
        activeDays,
        avgUploadsPerActiveDay: activeDays ? Math.round((docs.length / activeDays) * 10) / 10 : 0,
        totalBytes: bytes,
        lastUploadAt: docs[0]?.uploadedAt || null,
        allTimeUploads,
      },
      daily: dailyArr,
      hourly,
      byDocumentType: Array.from(byType.values()).sort((a, b) => b.count - a.count),
      students: studentsArr.slice(0, 150),
      timeline,
    };
  }
}
