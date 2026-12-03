import {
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
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { DegreeLevel, Role } from '@prisma/client';
import { CentersService } from './centers.service.js';
import { CreateSpecialtyDto } from './dto/create-specialty.dto.js';
import { CreateCenterDto } from './dto/create-center.dto.js';
import { UpdateCenterDto } from './dto/update-center.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';

@ApiTags('centers')
@Controller('centers')
export class CentersController {
  constructor(private readonly centersService: CentersService) {}

  /**
   * GET /centers
   * Returns list of regional centers with aggregated metrics.
   * By default includes all centers; pass ?includeInactive=false to filter only active.
   */
  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lister les centres régionaux',
    description: 'Renvoie tous les centres régionaux avec agrégations d’effectifs étudiants et d’opérateurs.',
  })
  @ApiQuery({
    name: 'includeInactive',
    required: false,
    type: Boolean,
    description: 'Filtrer par centres actifs uniquement en passant false (par défaut: true)',
  })
  @ApiResponse({
    status: 200,
    description: 'Liste des centres régionaux récupérée avec succès.',
  })
  async findAllCenters(@Query('includeInactive') includeInactive?: string) {
    const shouldInclude = includeInactive === 'false' ? false : true;
    return this.centersService.findAllCenters(shouldInclude);
  }

  /**
   * POST /centers
   * Creates a new official regional center in the database.
   * Strictly restricted to CENTRAL_ADMIN.
   */
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Ajouter un nouveau centre régional (Admin Central uniquement)',
    description: 'Crée un nouveau centre régional officiel de l’UFC.',
  })
  @ApiResponse({
    status: 201,
    description: 'Centre régional créé avec succès.',
  })
  @ApiResponse({
    status: 409,
    description: 'Un centre avec ce code ou ce nom arabe existe déjà.',
  })
  async createCenter(
    @Body() dto: CreateCenterDto,
    @CurrentUser() user: any,
  ) {
    return this.centersService.createCenter(dto, user?.id);
  }

  /**
   * PATCH /centers/:id
   * Updates regional center details.
   * Strictly restricted to CENTRAL_ADMIN.
   */
  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Modifier un centre régional (Admin Central uniquement)',
    description: 'Met à jour les informations ou le statut actif d’un centre régional existant.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du centre régional' })
  @ApiResponse({
    status: 200,
    description: 'Centre régional mis à jour avec succès.',
  })
  @ApiResponse({
    status: 404,
    description: 'Centre régional introuvable.',
  })
  async updateCenter(
    @Param('id') id: string,
    @Body() dto: UpdateCenterDto,
    @CurrentUser() user: any,
  ) {
    return this.centersService.updateCenter(parseInt(id, 10), dto, user?.id);
  }

  /**
   * PATCH /centers/:id/toggle-status
   * Instantly flips the center's isActive boolean flag.
   * Strictly restricted to CENTRAL_ADMIN.
   */
  @Patch(':id/toggle-status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Basculer le statut d’un centre régional (Admin Central uniquement)',
    description: 'Active ou désactive instantanément le centre régional.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du centre régional' })
  @ApiResponse({
    status: 200,
    description: 'Statut du centre régional basculé avec succès.',
  })
  @ApiResponse({
    status: 404,
    description: 'Centre régional introuvable.',
  })
  async toggleCenterStatus(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.centersService.toggleCenterStatus(parseInt(id, 10), user?.id);
  }

  /**
   * GET /centers/specialties
   * Returns active specialty catalog, optionally filtered by ?level=L3 or ?level=M2.
   */
  @Get('specialties')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Catalogue des spécialités',
    description: 'Renvoie les spécialités actives avec filtre optionnel par niveau (L3 ou M2).',
  })
  @ApiQuery({
    name: 'level',
    required: false,
    enum: DegreeLevel,
    description: 'Filtrer par niveau académique (L3 ou M2)',
  })
  @ApiResponse({
    status: 200,
    description: 'Catalogue des spécialités récupéré avec succès.',
  })
  async findSpecialties(@Query('level') level?: DegreeLevel) {
    return this.centersService.findSpecialties(level);
  }

  /**
   * POST /centers/specialties
   * Protected endpoint guarded by JWT and restricted strictly to CENTRAL_ADMIN role.
   */
  @Post('specialties')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Ajouter une nouvelle spécialité (Admin Central uniquement)',
    description: 'Crée une nouvelle spécialité académique. Nécessite le rôle CENTRAL_ADMIN.',
  })
  @ApiResponse({
    status: 201,
    description: 'Spécialité créée avec succès.',
  })
  @ApiResponse({
    status: 400,
    description: 'Données de formulaire invalides.',
  })
  @ApiResponse({
    status: 401,
    description: 'Non authentifié (token manquant ou invalide).',
  })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé : réservé exclusivement au rôle CENTRAL_ADMIN.',
  })
  @ApiResponse({
    status: 409,
    description: 'Une spécialité avec ce code existe déjà.',
  })
  async createSpecialty(@Body() dto: CreateSpecialtyDto) {
    return this.centersService.createSpecialty(dto);
  }

  /**
   * GET /centers/academic-years
   * Returns all academic years with live aggregated statistics.
   */
  @Get('academic-years')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lister les années académiques et leurs statistiques',
    description: 'Renvoie toutes les années avec leurs indicateurs de complétude et d’audit.',
  })
  @ApiResponse({
    status: 200,
    description: 'Liste des années académiques récupérée avec succès.',
  })
  async findAcademicYears() {
    return this.centersService.findAcademicYears();
  }

  /**
   * POST /centers/academic-years/rollover
   * Archives current campaign, creates/activates new campaign.
   * Strictly restricted to CENTRAL_ADMIN.
   */
  @Post('academic-years/rollover')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Clôturer la campagne universitaire et initialiser une nouvelle année',
    description: 'Archive la campagne active actuelle et active une nouvelle année universitaire.',
  })
  @ApiResponse({
    status: 200,
    description: 'Campagne clôturée et nouvelle année activée.',
  })
  async rolloverAcademicYear(
    @Body() dto: { newYearLabel: string },
    @CurrentUser() user: any,
  ) {
    return this.centersService.rolloverAcademicYear(dto, user?.id);
  }

  /**
   * PATCH /centers/academic-years/:id/activate
   * Activates a specific academic year.
   * Strictly restricted to CENTRAL_ADMIN.
   */
  @Patch('academic-years/:id/activate')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Définir une année académique comme active',
    description: 'Bascule l’année universitaire active vers l’identifiant spécifié.',
  })
  @ApiParam({ name: 'id', type: Number })
  async activateAcademicYear(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.centersService.activateAcademicYear(Number(id), user?.id);
  }

  /**
   * DELETE /centers/specialties/:id
   * Deletes a specialty from the catalog.
   * Strictly restricted to CENTRAL_ADMIN.
   */
  @Delete('specialties/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Supprimer une spécialité académique' })
  async deleteSpecialty(@Param('id') id: string) {
    return this.centersService.deleteSpecialty(parseInt(id, 10));
  }

  /**
   * DELETE /centers/academic-years/:id
   * Deletes an empty, non-current academic year.
   * Strictly restricted to CENTRAL_ADMIN.
   */
  @Delete('academic-years/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Supprimer une année universitaire' })
  async deleteAcademicYear(@Param('id') id: string) {
    return this.centersService.deleteAcademicYear(parseInt(id, 10));
  }

  /**
   * GET /centers/:id
   * Returns individual regional center details with aggregated statistics.
   */
  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Consulter un centre régional par son identifiant',
    description: 'Renvoie les informations détaillées d’un centre avec compteurs d’étudiants, documents et opérateurs.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du centre régional' })
  async findCenterById(@Param('id') id: string) {
    return this.centersService.findCenterById(parseInt(id, 10));
  }

  /**
   * DELETE /centers/danger/all-documents
   * Global Action 1: Vider les coffres-forts documentaires de TOUS les centres
   */
  @Delete('danger/all-documents')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Vider le coffre-fort documentaire de TOUS les centres régionaux',
    description: 'Supprime tous les documents/fichiers numérisés pour tous les centres, en conservant les fiches étudiants.',
  })
  async clearAllCentersDocuments(@CurrentUser() user: any) {
    return this.centersService.clearAllCentersDocuments(user?.id);
  }

  /**
   * DELETE /centers/danger/all-cohorts
   * Global Action 2: Supprimer les cohortes (Excel) de TOUS les centres
   */
  @Delete('danger/all-cohorts')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Supprimer les cohortes étudiantes de TOUS les centres régionaux',
    description: 'Supprime tous les étudiants et documents associés de tous les centres.',
  })
  async deleteAllCentersCohorts(@CurrentUser() user: any) {
    return this.centersService.deleteAllCentersCohorts(user?.id);
  }

  /**
   * DELETE /centers/danger/all-vaults
   * Global Action 3: Réinitialisation totale de TOUS les centres
   */
  @Delete('danger/all-vaults')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Réinitialisation totale de tous les centres régionaux',
    description: 'Supprime tous les documents, étudiants et lots d’importation de tous les centres.',
  })
  async resetAllCentersVaults(@CurrentUser() user: any) {
    return this.centersService.resetAllCentersVaults(user?.id);
  }

  /**
   * DELETE /centers/:id/documents
   * Action 1 Danger Zone: Vider le Coffre-Fort Documentaire
   * Strictly restricted to CENTRAL_ADMIN.
   */
  @Delete(':id/documents')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Vider le coffre-fort documentaire d’un centre régional',
    description: 'Supprime tous les documents/fichiers numérisés pour ce centre, en conservant les fiches étudiants.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du centre régional' })
  async clearCenterDocuments(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.centersService.clearCenterDocuments(parseInt(id, 10), user?.id);
  }

  /**
   * DELETE /centers/:id/cohort
   * Action 2 Danger Zone: Supprimer la Cohorte (Excel)
   * Strictly restricted to CENTRAL_ADMIN.
   */
  @Delete(':id/cohort')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Supprimer la cohorte étudiante d’un centre régional',
    description: 'Supprime les étudiants et documents associés d’un centre régional.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du centre régional' })
  async deleteCenterCohort(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.centersService.deleteCenterCohort(parseInt(id, 10), user?.id);
  }

  /**
   * DELETE /centers/:id/vault
   * Action 3 Danger Zone: Réinitialisation Totale (Les deux)
   * Strictly restricted to CENTRAL_ADMIN.
   */
  @Delete(':id/vault')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Réinitialisation totale de la boîte de dépôt d’un centre régional',
    description: 'Supprime tout le contenu de la boîte de dépôt : documents, étudiants et historique des lots d’importation.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du centre régional' })
  async resetCenterVault(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.centersService.resetCenterVault(parseInt(id, 10), user?.id);
  }
}
