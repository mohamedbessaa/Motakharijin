import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Role } from '@prisma/client';

@Injectable()
export class CenterOwnershipGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new UnauthorizedException('Utilisateur non authentifié');
    }

    // CENTRAL_ADMIN and CENTRAL_AUDITOR have platform-wide access and bypass center restrictions
    if (
      user.role === Role.CENTRAL_ADMIN ||
      user.role === Role.CENTRAL_AUDITOR
    ) {
      return true;
    }

    // Regional center operators (CENTER_LICENCE, CENTER_MASTER, SUPER_OPERATOR)
    if (
      user.role === Role.CENTER_LICENCE ||
      user.role === Role.CENTER_MASTER ||
      user.role === Role.SUPER_OPERATOR
    ) {
      if (user.centerId === null || user.centerId === undefined) {
        throw new ForbiddenException(
          "Accès refusé : cet utilisateur n'est associé à aucun centre régional",
        );
      }

      // Check all possible request locations for an explicit target centerId
      const rawTargetCenterId =
        request.params?.centerId ??
        request.params?.center_id ??
        request.query?.centerId ??
        request.query?.center_id ??
        request.body?.centerId ??
        request.body?.center_id;

      if (rawTargetCenterId !== undefined && rawTargetCenterId !== null && rawTargetCenterId !== '') {
        const targetCenterId = Number(rawTargetCenterId);
        if (isNaN(targetCenterId) || targetCenterId !== user.centerId) {
          throw new ForbiddenException(
            "Accès refusé : vous n'êtes pas autorisé à accéder aux données d'un autre centre",
          );
        }
      }

      // Bind the authorized centerId to the request context for downstream handlers/services
      request.centerId = user.centerId;
      return true;
    }

    // SUB_AUDITOR is checked against their assigned perimeters in auditorScopes
    if (user.role === Role.SUB_AUDITOR) {
      const rawTargetCenterId =
        request.params?.centerId ??
        request.params?.center_id ??
        request.query?.centerId ??
        request.query?.center_id ??
        request.body?.centerId ??
        request.body?.center_id;

      if (rawTargetCenterId !== undefined && rawTargetCenterId !== null && rawTargetCenterId !== '') {
        const targetCenterId = Number(rawTargetCenterId);
        const scopes = user.auditorScopes || [];
        const allowed = scopes.some((s: any) => s.centerId === targetCenterId);
        if (!allowed) {
          throw new ForbiddenException(
            "Accès refusé : ce centre n'est pas dans votre périmètre d'audit assigné",
          );
        }
      }
      return true;
    }

    throw new ForbiddenException("Rôle non autorisé à accéder à cette ressource");
  }
}
