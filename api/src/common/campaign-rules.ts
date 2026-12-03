import { ForbiddenException } from '@nestjs/common';
import { Prisma, YearStatus } from '@prisma/client';

export interface AcademicYearLike {
  id?: number;
  label?: string;
  isCurrent?: boolean;
  status?: YearStatus | string;
  archivedAt?: Date | null;
}

/**
 * Prisma query condition ensuring operations target only active, mutable campaigns.
 */
export const MUTABLE_CAMPAIGN_CONDITION = {
  isCurrent: true,
  status: YearStatus.ACTIVE,
} as const;

/**
 * Enforces the digital safe immutability invariant:
 * An academic campaign and its student records, documents, comments, and statuses
 * can only be mutated if the campaign is both current (isCurrent === true)
 * and actively open (status === YearStatus.ACTIVE).
 *
 * If the campaign is DRAFT, CLOSED, ARCHIVED, non-current, or undefined/null,
 * the operation MUST be rejected immediately (fail-closed).
 */
export function assertCampaignMutable(
  academicYear: AcademicYearLike | null | undefined,
  entityDescription: string = 'cet étudiant',
): void {
  if (!academicYear) {
    throw new ForbiddenException(
      `Opération rejetée : la campagne académique associée à ${entityDescription} est introuvable ou indéfinie (Coffre-fort numérique scellé).`,
    );
  }

  if (academicYear.isCurrent !== true || academicYear.status !== YearStatus.ACTIVE) {
    const statusLabel = academicYear.status || 'NON_ACTIVE';
    throw new ForbiddenException(
      `Opération rejetée : la campagne académique (${academicYear.label || 'Inconnue'}, statut: ${statusLabel}) est scellée ou non active. Les dossiers historiques sont strictement immuables (Coffre-fort numérique).`,
    );
  }
}

/**
 * Locks the relevant AcademicYear row using a PostgreSQL row-level lock (FOR SHARE)
 * within an active transaction before checking its state and performing mutations.
 *
 * PostgreSQL Concurrency Guarantee:
 * - A FOR SHARE lock conflicts directly with FOR UPDATE / FOR NO KEY UPDATE acquired
 *   during campaign archival or rollover (CentersService.rolloverAcademicYear).
 * - Concurrent student mutations acquire compatible FOR SHARE locks without blocking each other.
 * - If an archival transaction is currently updating the AcademicYear row, the mutation
 *   will block until the archival commits, then immediately read the new ARCHIVED status
 *   and reject with ForbiddenException.
 * - If a mutation transaction holds FOR SHARE first, the archival transaction will block
 *   until the mutation commits, preserving atomic consistency.
 * - Both mutation and archival workflows lock the AcademicYear row first, eliminating deadlocks.
 */
export async function lockAndAssertCampaignMutable(
  tx: Prisma.TransactionClient | { $queryRawUnsafe?: any; $queryRaw?: any },
  academicYearId: number,
  entityDescription: string = 'cet étudiant',
): Promise<AcademicYearLike> {
  let rows: AcademicYearLike[] = [];
  if (typeof tx.$queryRawUnsafe === 'function') {
    rows = await tx.$queryRawUnsafe(
      'SELECT id, label, "isCurrent", status, "archivedAt" FROM "AcademicYear" WHERE id = $1 FOR SHARE',
      academicYearId,
    );
  } else if (typeof tx.$queryRaw === 'function') {
    rows = await tx.$queryRaw`
      SELECT id, label, "isCurrent", status, "archivedAt"
      FROM "AcademicYear"
      WHERE id = ${academicYearId}
      FOR SHARE
    `;
  }

  if (!rows || rows.length === 0) {
    throw new ForbiddenException(
      `Opération rejetée : la campagne académique #${academicYearId} associée à ${entityDescription} est introuvable (Coffre-fort numérique scellé).`,
    );
  }

  const campaign = rows[0];
  assertCampaignMutable(campaign, entityDescription);
  return campaign;
}
