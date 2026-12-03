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
import { DocumentsService } from './documents.service.js';
import { UpdateDocumentTypeDto } from './dto/update-document-type.dto.js';
import { CreateDocumentTypeDto } from './dto/create-document-type.dto.js';
import { UpsertSpecialtyExceptionDto } from './dto/specialty-exception.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';

@ApiTags('document-types')
@Controller('document-types')
export class DocumentTypesController {
  constructor(private readonly documentsService: DocumentsService) {}

  /**
   * GET /document-types
   * Returns all document types along with their global mandatory flags and specialty exceptions.
   */
  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lister les types de documents et leurs règles / exceptions',
    description: 'Renvoie tous les types de documents avec leurs règles globales L3/M2 et exceptions par spécialité.',
  })
  @ApiResponse({
    status: 200,
    description: 'Liste des types de documents récupérée avec succès.',
  })
  async findDocumentTypes() {
    return this.documentsService.findDocumentTypes();
  }

  /**
   * POST /document-types
   * Allows Central Admin to create a brand new official document type.
   */
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Créer un nouveau type de document officiel',
    description: 'Permet à l’admin central d’ajouter un nouveau type de document au référentiel national.',
  })
  @ApiResponse({
    status: 201,
    description: 'Type de document créé avec succès.',
  })
  async createDocumentType(
    @Body() dto: CreateDocumentTypeDto,
    @CurrentUser() user: any,
  ) {
    return this.documentsService.createDocumentType(dto, user?.id);
  }

  /**
   * PATCH /document-types/:id
   * Allows Central Admin to update global flags (isMandatoryForL3, isMandatoryForM2, isActive).
   */
  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Mettre à jour les règles globales d’un type de document',
    description: 'Permet à l’admin central de modifier l’obligation globale L3/M2 et le statut actif.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du type de document' })
  async updateDocumentType(
    @Param('id') id: string,
    @Body() dto: UpdateDocumentTypeDto,
    @CurrentUser() user: any,
  ) {
    return this.documentsService.updateDocumentType(Number(id), dto, user?.id);
  }

  /**
   * POST /document-types/:id/exceptions
   * Upserts a specialty-specific exception rule for that document type.
   */
  @Post(':id/exceptions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Ajouter ou modifier une exception de spécialité',
    description: 'Crée une règle spécifique forçant ou exemptant le document pour une spécialité donnée.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du type de document' })
  async upsertSpecialtyException(
    @Param('id') id: string,
    @Body() dto: UpsertSpecialtyExceptionDto,
    @CurrentUser() user: any,
  ) {
    return this.documentsService.upsertSpecialtyException(Number(id), dto, user?.id);
  }

  /**
   * DELETE /document-types/:id/exceptions/:specialtyId
   * Removes a specialty exception, reverting the document back to its global rule.
   */
  @Delete(':id/exceptions/:specialtyId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Supprimer une exception de spécialité',
    description: 'Rétablit la règle globale pour cette spécialité.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du type de document' })
  @ApiParam({ name: 'specialtyId', description: 'ID ou code de la spécialité' })
  async deleteSpecialtyException(
    @Param('id') id: string,
    @Param('specialtyId') specialtyId: string,
    @CurrentUser() user: any,
  ) {
    return this.documentsService.deleteSpecialtyException(Number(id), specialtyId, user?.id);
  }

  /**
   * DELETE /document-types/:id
   * Deletes an official document type.
   * Restricted strictly to CENTRAL_ADMIN.
   */
  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Supprimer un type de document officiel',
    description: 'Supprime un type de document du référentiel national s’il n’est pas utilisé.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du type de document' })
  async deleteDocumentType(@Param('id') id: string, @CurrentUser() user: any) {
    return this.documentsService.deleteDocumentType(Number(id), user?.id);
  }
}
