import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { DegreeLevel, Role, ValidationStatus } from '@prisma/client';
import { AnalyticsService } from './analytics.service.js';
import { StatsQueryDto, StatsScope } from './dto/stats-query.dto.js';
import { PvReportQueryDto } from './dto/pv-report-query.dto.js';
import { AuditorPerformanceQueryDto } from './dto/auditor-performance-query.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';

@ApiTags('analytics')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  /**
   * GET /analytics/stats (accessible as GET /api/analytics/stats)
   * Dashboard summary metrics: counts by completeness & validation statuses, completion rate.
   * Regional center users are automatically scoped to their assigned center.
   */
  @Get('stats')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    Role.CENTRAL_ADMIN,
    Role.CENTRAL_AUDITOR,
    Role.SUB_AUDITOR,
    Role.CENTER_LICENCE,
    Role.CENTER_MASTER,
    Role.SUPER_OPERATOR,
  )
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Statistiques globales et indicateurs de complétude',
    description:
      'Renvoie les effectifs étudiants par statut de complétude (ROUGE, GRIS, VERT) et de validation (NON_PRET, EN_ATTENTE, VALIDE, REJETE).',
  })
  @ApiResponse({
    status: 200,
    description: 'Statistiques analytiques calculées avec succès.',
  })
  async getStats(
    @Query() query: StatsQueryDto,
    @CurrentUser() user: any,
  ) {
    let targetCenterId: number | undefined = query.centerId
      ? Number(query.centerId)
      : undefined;

    // Data isolation: Regional staff can only see their own center metrics
    if (
      user.role === Role.CENTER_LICENCE ||
      user.role === Role.CENTER_MASTER ||
      user.role === Role.SUPER_OPERATOR
    ) {
      targetCenterId = user.centerId;
    }

    return this.analyticsService.getGlobalStats(
      targetCenterId,
      query.academicYearId ? Number(query.academicYearId) : undefined,
      user.role === Role.SUB_AUDITOR ? StatsScope.PERSONAL : query.scope,
      user,
    );
  }

  /**
   * GET /analytics/student-demographics (accessible as GET /api/analytics/student-demographics)
   * Detailed student demographics: age distribution, 60-center ranking,
   * Baccalaureate 3-tier triage breakdown, and completeness funnels.
   */
  @Get('student-demographics')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    Role.CENTRAL_ADMIN,
    Role.CENTRAL_AUDITOR,
    Role.SUB_AUDITOR,
    Role.CENTER_LICENCE,
    Role.CENTER_MASTER,
    Role.SUPER_OPERATOR,
  )
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Statistiques démographiques et académiques détaillées des étudiants',
    description:
      'Renvoie la pyramide des âges (calculée depuis la date de naissance), la répartition par centre régional, le triage Bac et les taux de complétude.',
  })
  @ApiResponse({
    status: 200,
    description: 'Données démographiques agrégées avec succès.',
  })
  async getStudentDemographics(
    @Query() query: StatsQueryDto,
    @CurrentUser() user: any,
  ) {
    let targetCenterId: number | undefined = query.centerId
      ? Number(query.centerId)
      : undefined;

    if (
      user.role === Role.CENTER_LICENCE ||
      user.role === Role.CENTER_MASTER ||
      user.role === Role.SUPER_OPERATOR
    ) {
      targetCenterId = user.centerId;
    }

    return this.analyticsService.getStudentDemographics(
      targetCenterId,
      query.academicYearId ? Number(query.academicYearId) : undefined,
    );
  }

  /**
   * GET /analytics/auditor-performance (accessible as GET /api/analytics/auditor-performance)
   * Auditor productivity metrics: total dossiers reviewed, velocity trends (30 days),
   * approval vs. rejection ratios, processing turnaround time, leaderboard, and frequent rejection reasons.
   */
  @Get('auditor-performance')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN, Role.CENTRAL_AUDITOR, Role.SUB_AUDITOR)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Indicateurs de productivité et de charge de travail des auditeurs SDED',
    description:
      'Fournit la cadence quotidienne de traitement des dossiers, les ratios de validation/rejet, les motifs de refus les plus fréquents et le classement des auditeurs.',
  })
  @ApiResponse({
    status: 200,
    description: 'Statistiques de performance des auditeurs calculées avec succès.',
  })
  async getAuditorPerformance(
    @Query() query: AuditorPerformanceQueryDto,
    @CurrentUser() user: any,
  ) {
    const scope =
      user?.role === Role.SUB_AUDITOR
        ? StatsScope.PERSONAL // team statistics are not available to sub-auditors
        : query.scope ||
          (user?.role === Role.CENTRAL_ADMIN ? StatsScope.TEAM : StatsScope.PERSONAL);
    return this.analyticsService.getAuditorPerformance(
      query.centerId ? Number(query.centerId) : undefined,
      query.academicYearId ? Number(query.academicYearId) : undefined,
      query.timeframeDays ? Number(query.timeframeDays) : 30,
      scope,
      user,
    );
  }

  /**
   * GET /analytics/pv-report (accessible as GET /api/analytics/pv-report)
   * Official Procès-Verbal certified graduation list.
   * Returns all officially validated students (VALIDATED) for a center, year, and degree level.
   */
  @Get('pv-report')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    Role.CENTRAL_ADMIN,
    Role.CENTRAL_AUDITOR,
    Role.SUB_AUDITOR,
    Role.SUPER_OPERATOR,
  )
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Générer le Procès-Verbal officiel des diplômés validés',
    description:
      'Génère le bordereau certifié des étudiants validés (VALIDATED) pour signature officielle par la Direction SDED.',
  })
  @ApiResponse({
    status: 200,
    description: 'Procès-verbal officiel généré avec succès.',
  })
  @ApiResponse({
    status: 400,
    description: 'Paramètres manquants ou invalides (niveau requis).',
  })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé pour ce centre ou ce niveau.',
  })
  async getPvReport(
    @Query() query: PvReportQueryDto,
    @CurrentUser() user: any,
  ) {
    let targetCenterId: number | undefined;
    let scopeCenterIds: number[] | undefined;

    // Sub-auditors: only the centers assigned to them for the requested level
    if (user.role === Role.SUB_AUDITOR) {
      const allowed = await this.analyticsService.getAuditorScopeCenterIds(user.id, query.level);
      if (allowed.length === 0) {
        throw new ForbiddenException(
          `Accès refusé : aucun centre ne vous est assigné pour le cycle ${query.level}.`,
        );
      }
      if (query.centerId) {
        if (!allowed.includes(Number(query.centerId))) {
          throw new ForbiddenException(
            "Accès refusé : ce centre n'est pas dans votre périmètre d'audit assigné.",
          );
        }
        targetCenterId = Number(query.centerId);
      } else {
        scopeCenterIds = allowed;
      }
      return this.analyticsService.getOfficialPvReport(
        targetCenterId,
        query.academicYearId ? Number(query.academicYearId) : undefined,
        query.level,
        query.statuses ? (query.statuses.split(',') as ValidationStatus[]) : undefined,
        scopeCenterIds,
      );
    }

    // Enforce center ownership for regional center supervisor
    if (user.role === Role.SUPER_OPERATOR) {
      if (!user.centerId) {
        throw new ForbiddenException(
          "Accès refusé : votre compte n'est rattaché à aucun centre régional.",
        );
      }
      targetCenterId = user.centerId;
    } else {
      // CENTRAL_ADMIN & CENTRAL_AUDITOR: if centerId provided, scope to that center;
      // if omitted or undefined, generate national report (all centers).
      targetCenterId = query.centerId ? Number(query.centerId) : undefined;
    }

    return this.analyticsService.getOfficialPvReport(
      targetCenterId,
      query.academicYearId ? Number(query.academicYearId) : undefined,
      query.level,
      query.statuses ? (query.statuses.split(',') as ValidationStatus[]) : undefined,
    );
  }

  /**
   * GET /analytics/center/progress (accessible as GET /api/analytics/center/progress)
   * Digitization progress broken down by academic specialty and time-based activity tracker.
   */
  @Get('center/progress')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    Role.CENTRAL_ADMIN,
    Role.CENTRAL_AUDITOR,
    Role.SUB_AUDITOR,
    Role.CENTER_LICENCE,
    Role.CENTER_MASTER,
    Role.SUPER_OPERATOR,
  )
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Progression de numérisation par spécialité et activité temporelle',
    description:
      'Renvoie la progression de numérisation par spécialité académique pour le centre régional et l’activité (aujourd’hui, cette semaine, ce mois).',
  })
  @ApiResponse({
    status: 200,
    description: 'Progression du centre et activité calculées avec succès.',
  })
  async getCenterProgress(
    @CurrentUser() user: any,
    @Query('centerId') centerIdQuery?: string,
  ) {
    let targetCenterId = user.centerId;

    if (!targetCenterId && centerIdQuery) {
      targetCenterId = Number(centerIdQuery);
    }

    return this.analyticsService.getCenterProgress(targetCenterId);
  }
}
