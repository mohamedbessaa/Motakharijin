import { ForbiddenException } from '@nestjs/common';
import { Role, ValidationStatus } from '@prisma/client';

/** All roles belonging to a regional center (operators and center manager). */
export const CENTER_ROLES: ReadonlySet<string> = new Set([
  Role.CENTER_LICENCE,
  Role.CENTER_MASTER,
  Role.SUPER_OPERATOR,
]);

/**
 * Once a dossier is VALIDATED by the central audit, no center-side role may
 * upload, change or replace any of its documents.
 */
export function assertCenterCanEditDocuments(
  role: Role | string | null | undefined,
  validationStatus: ValidationStatus | string | null | undefined,
): void {
  if (role && CENTER_ROLES.has(role) && validationStatus === ValidationStatus.VALIDATED) {
    throw new ForbiddenException(
      'Opération refusée : ce dossier a été validé par l’audit central. Ses documents ne peuvent plus être modifiés ni remplacés par le centre.',
    );
  }
}
