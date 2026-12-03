import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuditService } from './audit.service.js';
import { ReviewDossierDto } from './dto/review-dossier.dto.js';
import { AuditQueueQueryDto } from './dto/audit-queue-query.dto.js';
import { CreateSubAuditorDto } from './dto/create-sub-auditor.dto.js';
import { UpdateSubAuditorScopesDto } from './dto/update-sub-auditor-scopes.dto.js';
import { UpdateSubAuditorPasswordDto } from './dto/update-sub-auditor-password.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';

@ApiTags('audit')
@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  /**
   * GET /audit/queue (accessible as GET /api/audit/queue)
   * Protected queue of dossiers pending verification.
   * Accessible to CENTRAL_AUDITOR, SUB_AUDITOR, and CENTRAL_ADMIN.
   * SUB_AUDITOR results are automatically restricted strictly to their assigned AuditorScope records.
   */
  @Get('queue')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_AUDITOR, Role.SUB_AUDITOR, Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'File d’attente des dossiers étudiants pour l’audit central (SDED)',
    description:
      'Renvoie la liste paginée des dossiers verts complets en attente d’audit. Filtrée automatiquement selon le périmètre assigné pour les sous-auditeurs.',
  })
  @ApiResponse({
    status: 200,
    description: 'File d’attente d’audit récupérée avec succès.',
  })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé : réservé aux auditeurs et administrateurs.',
  })
  async getAuditQueue(
    @Query() query: AuditQueueQueryDto,
    @CurrentUser() user: any,
  ) {
    return this.auditService.getAuditQueue({
      academicYearId: query.academicYearId ? Number(query.academicYearId) : undefined,
      centerId: query.centerId ? Number(query.centerId) : undefined,
      level: query.level,
      status: query.status,
      specialty: query.specialty,
      search: query.search,
      skip: query.skip ? Number(query.skip) : 0,
      take: query.take ? Number(query.take) : 50,
      user,
      auditedById: query.auditedById ? Number(query.auditedById) : undefined,
      subAuditorId: query.subAuditorId ? Number(query.subAuditorId) : undefined,
    });
  }

  /**
   * GET /audit/sub-auditors
   * Lists all created sub-auditor accounts and their assigned scoping rules.
   * Restricted strictly to CENTRAL_AUDITOR and CENTRAL_ADMIN.
   */
  @Get('sub-auditors')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_AUDITOR, Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lister les comptes sous-auditeurs et leurs périmètres d’audit assignés',
    description:
      'Renvoie la liste des sous-auditeurs avec les centres et cycles autorisés, le volume traité et la file résiduelle.',
  })
  async getSubAuditors() {
    return this.auditService.getSubAuditors();
  }

  /**
   * POST /audit/sub-auditors
   * Creates a new sub-auditor account (role: SUB_AUDITOR) with assigned scoping rules.
   * Restricted strictly to CENTRAL_AUDITOR and CENTRAL_ADMIN.
   */
  @Post('sub-auditors')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_AUDITOR, Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Créer un nouveau compte sous-auditeur avec règles de périmètre',
    description:
      'Crée un compte SUB_AUDITOR et configure ses restrictions d’accès par centre régional et cycle d’études (L3/M2).',
  })
  async createSubAuditor(
    @Body() dto: CreateSubAuditorDto,
    @CurrentUser() user: any,
  ) {
    return this.auditService.createSubAuditor(dto, user?.id);
  }

  /**
   * PATCH /audit/sub-auditors/:id/scopes
   * Updates the permitted center/level scopes for a sub-auditor.
   * Restricted strictly to CENTRAL_AUDITOR and CENTRAL_ADMIN.
   */
  @Patch('sub-auditors/:id/scopes')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_AUDITOR, Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mettre à jour le périmètre d’audit d’un sous-auditeur' })
  @ApiParam({ name: 'id', type: Number, description: 'ID de l’utilisateur sous-auditeur' })
  async updateSubAuditorScopes(
    @Param('id') id: string,
    @Body() dto: UpdateSubAuditorScopesDto,
    @CurrentUser() user: any,
  ) {
    const userId = parseInt(id, 10);
    if (isNaN(userId)) {
      throw new BadRequestException("L'identifiant du sous-auditeur doit être un nombre valide.");
    }
    return this.auditService.updateSubAuditorScopes(userId, dto, user?.id);
  }

  /**
   * PATCH /audit/sub-auditors/:id/toggle-status
   * Activates or deactivates a sub-auditor account.
   * Restricted strictly to CENTRAL_AUDITOR and CENTRAL_ADMIN.
   */
  @Patch('sub-auditors/:id/toggle-status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_AUDITOR, Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Activer ou suspendre le compte d’un sous-auditeur' })
  @ApiParam({ name: 'id', type: Number, description: 'ID de l’utilisateur sous-auditeur' })
  async toggleSubAuditorStatus(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    const userId = parseInt(id, 10);
    if (isNaN(userId)) {
      throw new BadRequestException("L'identifiant du sous-auditeur doit être un nombre valide.");
    }
    return this.auditService.toggleSubAuditorStatus(userId, user?.id);
  }

  /**
   * DELETE /audit/sub-auditors/:id
   * Deletes a sub-auditor account or soft-deactivates if historical records exist.
   * Restricted strictly to CENTRAL_AUDITOR and CENTRAL_ADMIN.
   */
  @Delete('sub-auditors/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_AUDITOR, Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Supprimer un compte sous-auditeur' })
  @ApiParam({ name: 'id', type: Number, description: 'ID de l’utilisateur sous-auditeur' })
  async deleteSubAuditor(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    const userId = parseInt(id, 10);
    if (isNaN(userId)) {
      throw new BadRequestException("L'identifiant du sous-auditeur doit être un nombre valide.");
    }
    return this.auditService.deleteSubAuditor(userId, user?.id);
  }

  /**
   * PATCH /audit/sub-auditors/:id/password
   * Modifies the password of a sub-auditor account.
   * Restricted strictly to CENTRAL_AUDITOR and CENTRAL_ADMIN.
   */
  @Patch('sub-auditors/:id/password')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_AUDITOR, Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Modifier le mot de passe d’un sous-auditeur' })
  @ApiParam({ name: 'id', type: Number, description: 'ID de l’utilisateur sous-auditeur' })
  async updateSubAuditorPassword(
    @Param('id') id: string,
    @Body() dto: UpdateSubAuditorPasswordDto,
    @CurrentUser() user: any,
  ) {
    const userId = parseInt(id, 10);
    if (isNaN(userId)) {
      throw new BadRequestException("L'identifiant du sous-auditeur doit être un nombre valide.");
    }
    return this.auditService.updateSubAuditorPassword(userId, dto, user?.id);
  }

  /**
   * GET /audit/supervisor-stats
   * Retrieves supervisor oversight metrics (sub-auditors count, files audited today, pending volume).
   * Restricted strictly to CENTRAL_AUDITOR and CENTRAL_ADMIN.
   */
  @Get('supervisor-stats')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_AUDITOR, Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Indicateurs de supervision et délégation d’audit' })
  async getSupervisorStats() {
    return this.auditService.getSupervisorStats();
  }

  /**
   * GET /audit/rejection-reasons (accessible as GET /api/audit/rejection-reasons)
   * Returns list of rejection reasons to populate UI checkboxes and dropdowns.
   */
  @Get('rejection-reasons')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_AUDITOR, Role.SUB_AUDITOR, Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Référentiel des motifs de rejet d’audit',
    description: 'Renvoie tous les motifs de rejet officiels (scan illisible, diplôme manquant, cachet absent, etc.).',
  })
  async getRejectionReasons(@Query('all') all?: string) {
    const includeAll = all === 'true' || all === '1';
    return this.auditService.getRejectionReasons(includeAll);
  }

  /**
   * POST /audit/rejection-reasons
   * Creates a new rejection reason in the catalog.
   * Restricted strictly to CENTRAL_ADMIN.
   */
  @Post('rejection-reasons')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Ajouter un nouveau motif de rejet officiel' })
  async createRejectionReason(
    @Body()
    dto: {
      code: string;
      labelFr: string;
      labelAr: string;
      displayOrder?: number;
    },
  ) {
    return this.auditService.createRejectionReason(dto);
  }

  /**
   * PATCH /audit/rejection-reasons/:id/toggle-status
   * Activates or deactivates a rejection reason.
   * Restricted strictly to CENTRAL_ADMIN.
   */
  @Patch('rejection-reasons/:id/toggle-status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Activer ou désactiver un motif de rejet' })
  async toggleRejectionReasonStatus(@Param('id') id: string) {
    return this.auditService.toggleRejectionReasonStatus(parseInt(id, 10));
  }

  /**
   * DELETE /audit/rejection-reasons/:id
   * Deletes an official rejection reason.
   * Restricted strictly to CENTRAL_ADMIN.
   */
  @Delete('rejection-reasons/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Supprimer un motif de rejet officiel' })
  async deleteRejectionReason(@Param('id') id: string) {
    return this.auditService.deleteRejectionReason(parseInt(id, 10));
  }

  /**
   * POST /audit/students/:studentId/review (accessible as POST /api/audit/students/:studentId/review)
   * Submits an audit decision (APPROVE or REJECT) on a student file.
   * Restricted to CENTRAL_AUDITOR, SUB_AUDITOR, and CENTRAL_ADMIN.
   */
  @Post('students/:studentId/review')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_AUDITOR, Role.SUB_AUDITOR, Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Valider ou Rejeter le dossier d’un étudiant',
    description:
      'Enregistre la décision officielle d’audit central (VALIDATED ou REJECTED avec motifs et commentaires). Attribue avec précision l’auditeur.',
  })
  @ApiParam({
    name: 'studentId',
    type: Number,
    description: 'Identifiant unique de l’étudiant examiné',
  })
  async reviewStudentDossier(
    @Param('studentId') studentId: string,
    @Body() dto: ReviewDossierDto,
    @CurrentUser() user: any,
  ) {
    const parsedStudentId = parseInt(studentId, 10);
    if (isNaN(parsedStudentId)) {
      throw new BadRequestException("L'identifiant de l'étudiant doit être un nombre.");
    }

    if (dto.decision === 'REJECT') {
      const hasCodes = dto.rejectionReasonCodes && dto.rejectionReasonCodes.length > 0;
      const hasNotes = Boolean(dto.notes && dto.notes.trim().length > 0);
      if (!hasCodes && !hasNotes) {
        throw new BadRequestException(
          'Veuillez spécifier au moins un motif de rejet ou un commentaire explicatif lors du refus d’un dossier.',
        );
      }
      if (!hasCodes && hasNotes) {
        dto.rejectionReasonCodes = ['CUSTOM_REASON'];
      }
    }

    return this.auditService.auditStudentDossier(
      parsedStudentId,
      dto.decision,
      dto.rejectionReasonCodes,
      dto.notes,
      user?.id,
    );
  }
}
