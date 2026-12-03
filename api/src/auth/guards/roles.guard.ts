import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(
    private readonly reflector: Reflector,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const { user } = request;

    if (!user || !user.role) {
      throw new ForbiddenException('Utilisateur non authentifié ou rôle indéfini');
    }

    const hasRole = requiredRoles.includes(user.role);
    if (!hasRole) {
      this.logger.warn(
        `SECURITY VIOLATION: User ${user.username} (ID: ${user.id}, Role: ${user.role}) denied access to ${request.method} ${request.url}. Required roles: [${requiredRoles.join(', ')}]`,
      );

      // Persist access denial in security audit log
      this.prisma?.auditLog
        .create({
          data: {
            userId: user.id,
            centerId: user.centerId || null,
            action: 'SECURITY_ACCESS_DENIED',
            entityType: 'Endpoint',
            entityId: `${request.method} ${request.url}`,
            metadata: {
              url: request.url,
              method: request.method,
              userRole: user.role,
              requiredRoles,
            } as any,
          },
        })
        .catch(() => {});

      throw new ForbiddenException(
        `Accès refusé : ressource réservée aux rôles [${requiredRoles.join(', ')}]`,
      );
    }

    return true;
  }
}
