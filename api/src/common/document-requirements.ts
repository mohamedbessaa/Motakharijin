import { CompletenessStatus, DegreeLevel, Prisma, ValidationStatus } from '@prisma/client';

type Db = Prisma.TransactionClient;

export interface RequirementStudentLike {
  academicYearId: number;
  level: DegreeLevel;
  specialty: string;
  isForeign?: boolean | null;
}

/**
 * Returns the IDs of the document types that are MANDATORY for a given student.
 *
 * Rules (single source of truth):
 *  - Requirement rows for the student's year + level, specialty-specific rule overriding 'ALL'.
 *  - Inactive document types are ignored.
 *  - L3 students never need the Licence diploma nor Master transcripts.
 *  - Foreign-only document types apply to foreign students only.
 */
export async function getMandatoryDocTypeIds(db: Db, student: RequirementStudentLike): Promise<number[]> {
  const allRequirements = await db.requirement.findMany({
    where: {
      academicYearId: student.academicYearId,
      level: student.level,
      specialty: { in: ['ALL', student.specialty] },
    },
    include: { documentType: true },
  });

  const effectiveRules = new Map<number, boolean>();
  for (const req of allRequirements) {
    if (req.specialty === 'ALL') effectiveRules.set(req.documentTypeId, req.isRequired);
  }
  for (const req of allRequirements) {
    if (req.specialty !== 'ALL') effectiveRules.set(req.documentTypeId, req.isRequired);
  }

  const mandatory: number[] = [];
  for (const [docTypeId, isRequired] of effectiveRules.entries()) {
    const docType = allRequirements.find((r) => r.documentTypeId === docTypeId)?.documentType;
    if (!isRequired || docType?.isActive === false) continue;
    if (student.level === DegreeLevel.L3) {
      if (docType?.code === 'LICENCE_DIPLOMA') continue;
      if (docType?.code === 'TRANSCRIPT_M1' || docType?.code === 'TRANSCRIPT_M2') continue;
    }
    if (docType?.isForeignOnly && !student.isForeign) continue;
    mandatory.push(docTypeId);
  }
  return mandatory;
}

export function completenessFrom(mandatoryIds: number[], uploadedIds: Set<number>): CompletenessStatus {
  const satisfied = mandatoryIds.filter((id) => uploadedIds.has(id)).length;
  if (satisfied === 0) return CompletenessStatus.RED;
  if (satisfied < mandatoryIds.length) return CompletenessStatus.GREY;
  return CompletenessStatus.GREEN;
}

/**
 * Validation status after the set of mandatory documents changed (e.g. a student was marked
 * foreign, or a foreign-only document type was added/removed):
 *  - becomes complete  -> a NOT_READY dossier enters the audit queue (PENDING_AUDIT);
 *                         VALIDATED / REJECTED / pending dossiers keep their status.
 *  - becomes incomplete -> VALIDATED / PENDING_AUDIT / REVISION_REQUIRED fall back to NOT_READY
 *                         (new mandatory pieces are missing); REJECTED stays REJECTED.
 */
export function validationAfterRequirementChange(
  current: ValidationStatus,
  completeness: CompletenessStatus,
): ValidationStatus {
  if (completeness === CompletenessStatus.GREEN) {
    return current === ValidationStatus.NOT_READY ? ValidationStatus.PENDING_AUDIT : current;
  }
  if (
    current === ValidationStatus.VALIDATED ||
    current === ValidationStatus.PENDING_AUDIT ||
    current === ValidationStatus.REVISION_REQUIRED
  ) {
    return ValidationStatus.NOT_READY;
  }
  return current;
}

/**
 * Recomputes and persists completeness + validation status of one student after its
 * requirements changed. Returns the before/after state (null if the student is missing).
 */
export async function recomputeStudentStatus(db: Db, studentId: number) {
  const student = await db.student.findUnique({
    where: { id: studentId },
    select: {
      id: true,
      academicYearId: true,
      level: true,
      specialty: true,
      isForeign: true,
      completenessStatus: true,
      validationStatus: true,
      documents: { where: { isCurrent: true }, select: { documentTypeId: true } },
    },
  });
  if (!student) return null;

  const mandatory = await getMandatoryDocTypeIds(db, student);
  const uploaded = new Set(student.documents.map((d) => d.documentTypeId));
  // No mandatory piece configured at all: keep the stored completeness untouched
  const completeness = mandatory.length === 0 ? student.completenessStatus : completenessFrom(mandatory, uploaded);
  const validation = validationAfterRequirementChange(student.validationStatus, completeness);

  const changed =
    completeness !== student.completenessStatus || validation !== student.validationStatus;
  if (changed) {
    await db.student.update({
      where: { id: student.id },
      data: {
        completenessStatus: completeness,
        validationStatus: validation,
        version: { increment: 1 },
      },
    });
  }

  return {
    id: student.id,
    changed,
    before: { completenessStatus: student.completenessStatus, validationStatus: student.validationStatus },
    after: { completenessStatus: completeness, validationStatus: validation },
  };
}
