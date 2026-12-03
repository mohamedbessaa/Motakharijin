import { BadRequestException, Controller, ForbiddenException, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { TrackingService, normalizeDays } from './tracking.service.js';

function parseId(id: string): number {
  const n = parseInt(id, 10);
  if (isNaN(n)) throw new BadRequestException("L'identifiant doit être un nombre.");
  return n;
}

/**
 * Detailed activity tracking (read-only):
 *  - sub-auditors, for the central auditor / admin
 *  - center operators, for the center director (own center only) / admin
 */
@ApiTags('tracking')
@ApiBearerAuth()
@Controller('tracking')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TrackingController {
  constructor(private readonly tracking: TrackingService) {}

  @Get('sub-auditors/:id')
  @Roles(Role.CENTRAL_AUDITOR, Role.CENTRAL_ADMIN)
  @ApiOperation({ summary: 'Suivi détaillé d’un sous-auditeur' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  getSubAuditor(@Param('id') id: string, @Query('days') days?: string) {
    return this.tracking.getSubAuditorTracking(parseId(id), normalizeDays(days));
  }

  @Get('operators/:id')
  @Roles(Role.SUPER_OPERATOR, Role.CENTRAL_ADMIN)
  @ApiOperation({ summary: 'Suivi détaillé d’un opérateur de centre' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  @ApiQuery({ name: 'centerId', required: false, type: Number })
  getOperator(
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Query('days') days?: string,
    @Query('centerId') centerIdParam?: string,
  ) {
    let centerId: number;
    if (user.role === Role.SUPER_OPERATOR) {
      if (!user.centerId) {
        throw new ForbiddenException('Accès refusé : votre compte n’est rattaché à aucun centre régional.');
      }
      centerId = user.centerId; // a director only ever sees the operators of his own center
    } else {
      if (!centerIdParam) throw new BadRequestException('centerId est requis pour l’administrateur.');
      centerId = parseId(centerIdParam);
    }
    return this.tracking.getOperatorTracking(centerId, parseId(id), normalizeDays(days));
  }
}
