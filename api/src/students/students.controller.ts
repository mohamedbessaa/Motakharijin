import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CompletenessStatus, DegreeLevel, Role, ValidationStatus } from '@prisma/client';
import { StudentsService } from './students.service.js';
import { ImportCohortDto, SupplementaryImportDto } from './dto/import-cohort.dto.js';
import { UpsertCommentDto } from './dto/upsert-comment.dto.js';
import { UpdateStudentDto } from './dto/update-student.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ExcelService } from '../import/excel.service.js';

/** Validates an uploaded national Excel file (presence, size, real .xlsx/.xls signature). */
function assertExcelUpload(file: any): void {
  if (!file || !file.buffer || !Buffer.isBuffer(file.buffer)) {
    throw new BadRequestException('Veuillez fournir un fichier Excel (.xlsx ou .xls).');
  }
  if (file.buffer.length > 25 * 1024 * 1024) {
    throw new BadRequestException('La taille du fichier Excel ne peut excéder 25 Mo.');
  }
  // ZIP header PK\x03\x04 for .xlsx or OLE header \xD0\xCF\x11\xE0 for .xls
  const b = file.buffer;
  const isZip = b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
  const isOle = b.length >= 4 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
  if (!isZip && !isOle) {
    throw new BadRequestException(
      'Format de fichier non valide : le document ne correspond pas à un fichier Excel (.xlsx / .xls) authentique.',
    );
  }
}

@ApiTags('students')
@Controller('students')
export class StudentsController {
  constructor(
    private readonly studentsService: StudentsService,
    private readonly prisma: PrismaService,
    private readonly excelService: ExcelService,
  ) {}

  /**
   * POST /students/import/supplementary — "Ajout complémentaire"
   * Adds only the students missing from the first national upload. Existing students are never
   * modified. dryRun='true' (default) returns the analysis without writing anything.
   */
  @Post('import/supplementary')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_AUDITOR, Role.CENTRAL_ADMIN)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 25 * 1024 * 1024,
        files: 1,
      },
    }),
  )
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Ajout complémentaire : ajouter uniquement les étudiants manquants (sans doublons)',
  })
  async importSupplementary(
    @UploadedFile() file: any,
    @Body() dto: SupplementaryImportDto,
    @CurrentUser() user: any,
  ) {
    assertExcelUpload(file);
    const commit = dto.dryRun === 'false';
    const result = await this.excelService.importSupplementaryCohort(
      file.buffer,
      user.id,
      commit,
      dto.academicYearId ? Number(dto.academicYearId) : undefined,
      dto.level,
      dto.centerId ? Number(dto.centerId) : undefined,
    );
    return {
      success: true,
      message: commit
        ? `${result.insertedCount} nouvel(s) étudiant(s) ajouté(s). ${result.alreadyExistingCount} déjà inscrit(s) ignoré(s).`
        : `Analyse terminée : ${result.newCount} nouvel(s) étudiant(s) à ajouter.`,
      data: result,
    };
  }

  /**
   * POST /students/import
   * Protected endpoint accepting multipart/form-data Excel file to import national master student lists.
   * Exclusively restricted to Central SDED Auditors (CENTRAL_AUDITOR, CENTRAL_ADMIN).
   * Regional centers no longer upload files and will only consume pre-populated data.
   * Performs dynamic center routing, baccalaureate matricule upsert, and chunked batch processing.
   */
  @Post('import')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_AUDITOR, Role.CENTRAL_ADMIN)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 25 * 1024 * 1024, // 25MB limit
        files: 1,
      },
    }),
  )
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Importer la liste nationale des diplômés (SDED Central Audit)',
    description:
      'Téléverse la liste maîtresse nationale Excel des diplômés. Les étudiants sont automatiquement routés vers leur centre régional respectif via identification dynamique et enregistrés par upsert matricule par lots de 500.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'Fichier Excel national (.xlsx, .xls)',
        },
        centerId: {
          type: 'number',
          description: 'Centre de repli optionnel si non détecté sur certaines lignes',
        },
        academicYearId: {
          type: 'number',
          description: 'Identifiant de l’année universitaire (par défaut : campagne active)',
        },
        level: {
          type: 'string',
          enum: ['L3', 'M2'],
          description: 'Filtre de cycle d’études cible optionnel (L3 pour Licence, M2 pour Master)',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Liste nationale traitée avec succès avec résumé des centres et erreurs éventuelles.',
  })
  @ApiResponse({
    status: 400,
    description: 'Fichier manquant, format invalide ou colonnes obligatoires manquantes.',
  })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé : seuls les auditeurs centraux SDED sont habilités à téléverser.',
  })
  async importCohort(
    @UploadedFile() file: any,
    @Body() dto: ImportCohortDto,
    @CurrentUser() user: any,
  ) {
    assertExcelUpload(file);

    // 1. Resolve Academic Year (defaults to isCurrent: true if omitted)
    const academicYearId = dto.academicYearId ? Number(dto.academicYearId) : undefined;
    const fallbackCenterId = dto.centerId ? Number(dto.centerId) : undefined;

    // 2. Delegate to ExcelService for dynamic routing, upsert, and 500-row batching
    const result = await this.excelService.importNationalCohort(
      file.buffer,
      user.id,
      academicYearId,
      dto.level,
      fallbackCenterId,
    );

    return {
      success: true,
      message: `Importation nationale terminée : ${result.importedCount} importés, ${result.updatedCount} mis à jour, ${result.skippedCount} ignorés / erreurs.`,
      data: result,
    };
  }

  /**
   * GET /students/center-list
   * Retrieves the student records strictly bound to the operator's Center Vault.
   * Demonstrates the Data Inheritance / Vault Decoupling architecture:
   * Queries strictly by `centerId = currentUser.centerId` regardless of which operator uploaded them.
   */
  @Get('center-list')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTER_LICENCE, Role.CENTER_MASTER, Role.SUPER_OPERATOR, Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Consulter la cohorte du coffre-fort de centre (Héritage des données)',
    description:
      'Renvoie tous les étudiants rattachés au centre régional de l’opérateur connecté (filtrage par centerId), garantissant la continuité des données après remplacement d’opérateur.',
  })
  @ApiQuery({ name: 'academicYearId', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'centerId', required: false, type: Number, description: 'Réservé au Central Admin' })
  @ApiQuery({ name: 'level', required: false, enum: DegreeLevel })
  async getCenterStudentList(
    @CurrentUser() user: any,
    @Query('academicYearId') academicYearId?: string,
    @Query('search') search?: string,
    @Query('centerId') centerIdParam?: string,
    @Query('level') levelParam?: DegreeLevel,
    @Query('limit') limitParam?: string,
  ) {
    let targetCenterId: number | undefined;
    let targetLevel: DegreeLevel | undefined = levelParam;

    if (user.role === Role.CENTER_LICENCE) {
      if (!user.centerId) {
        throw new ForbiddenException("Accès refusé : votre compte n'est assigné à aucun centre régional.");
      }
      targetCenterId = user.centerId;
      targetLevel = DegreeLevel.L3;
    } else if (user.role === Role.CENTER_MASTER) {
      if (!user.centerId) {
        throw new ForbiddenException("Accès refusé : votre compte n'est assigné à aucun centre régional.");
      }
      targetCenterId = user.centerId;
      targetLevel = DegreeLevel.M2;
    } else if (user.role === Role.SUPER_OPERATOR) {
      if (!user.centerId) {
        throw new ForbiddenException("Accès refusé : votre compte n'est assigné à aucun centre régional.");
      }
      targetCenterId = user.centerId;
      targetLevel = levelParam;
    } else {
      // CENTRAL_ADMIN can inspect any center's vault or all centers nationally
      targetCenterId = centerIdParam ? Number(centerIdParam) : undefined;
    }

    return this.studentsService.getCenterStudentList({
      centerId: targetCenterId,
      level: targetLevel,
      academicYearId: academicYearId ? Number(academicYearId) : undefined,
      search,
      limit: limitParam ? Number(limitParam) : undefined,
    });
  }

  /**
   * GET /students/stats
   * Retrieves summary statistics for students with strict regional and degree level isolation.
   */
  @Get('stats')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTER_LICENCE, Role.CENTER_MASTER, Role.SUPER_OPERATOR, Role.CENTRAL_ADMIN, Role.CENTRAL_AUDITOR, Role.SUB_AUDITOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtenir les statistiques d’étudiants selon le cycle et le centre' })
  @ApiQuery({ name: 'centerId', required: false, type: Number })
  @ApiQuery({ name: 'academicYearId', required: false, type: Number })
  @ApiQuery({ name: 'level', required: false, enum: DegreeLevel })
  async getStudentStats(
    @CurrentUser() user: any,
    @Query('centerId') centerId?: string,
    @Query('academicYearId') academicYearId?: string,
    @Query('level') level?: DegreeLevel,
  ) {
    let resolvedCenterId: number | undefined = centerId ? Number(centerId) : undefined;
    let resolvedLevel: DegreeLevel | undefined = level;

    if (user.role === Role.CENTER_LICENCE) {
      if (centerId && Number(centerId) !== user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez consulter que les statistiques de votre propre centre régional.',
        );
      }
      if (level && level !== DegreeLevel.L3) {
        throw new ForbiddenException(
          'Accès refusé : votre profil est strictement restreint aux statistiques du cycle Licence (L3).',
        );
      }
      resolvedCenterId = user.centerId;
      resolvedLevel = DegreeLevel.L3;
    } else if (user.role === Role.CENTER_MASTER) {
      if (centerId && Number(centerId) !== user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez consulter que les statistiques de votre propre centre régional.',
        );
      }
      if (level && level !== DegreeLevel.M2) {
        throw new ForbiddenException(
          'Accès refusé : votre profil est strictement restreint aux statistiques du cycle Master (M2).',
        );
      }
      resolvedCenterId = user.centerId;
      resolvedLevel = DegreeLevel.M2;
    } else if (user.role === Role.SUPER_OPERATOR) {
      if (centerId && Number(centerId) !== user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez consulter que les statistiques de votre propre centre régional.',
        );
      }
      resolvedCenterId = user.centerId;
      resolvedLevel = level;
    }

    return this.studentsService.getStudentStats({
      centerId: resolvedCenterId,
      academicYearId: academicYearId ? Number(academicYearId) : undefined,
      level: resolvedLevel,
      userRole: user.role,
      userCenterId: user.centerId,
      userId: user.id,
    });
  }

  /**
   * GET /students/comments
   * Returns all saved comments created by the currently authenticated user.
   */
  @Get('comments')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    Role.CENTER_LICENCE,
    Role.CENTER_MASTER,
    Role.SUPER_OPERATOR,
    Role.CENTRAL_ADMIN,
    Role.CENTRAL_AUDITOR,
    Role.SUB_AUDITOR,
  )
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Récupérer tous les rappels et commentaires de l’utilisateur connecté',
    description: 'Renvoie la liste des commentaires contextuels enregistrés par cet utilisateur.',
  })
  async getUserComments(@CurrentUser() user: any) {
    return this.studentsService.getUserComments(user.id);
  }

  /**
   * POST /students/:studentId/comment
   * Upserts a contextual reminder comment for the logged-in user on that student.
   */
  @Post(':studentId/comment')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    Role.CENTER_LICENCE,
    Role.CENTER_MASTER,
    Role.SUPER_OPERATOR,
    Role.CENTRAL_ADMIN,
    Role.CENTRAL_AUDITOR,
    Role.SUB_AUDITOR,
  )
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Enregistrer ou mettre à jour un commentaire contextuel sur un étudiant',
    description: 'Crée ou met à jour la note personnelle de l’utilisateur pour cet étudiant.',
  })
  @ApiParam({ name: 'studentId', type: Number, description: 'Identifiant unique de l’étudiant' })
  async upsertStudentComment(
    @Param('studentId') studentIdParam: string,
    @Body() dto: UpsertCommentDto,
    @CurrentUser() user: any,
  ) {
    const studentId = parseInt(studentIdParam, 10);
    if (isNaN(studentId)) {
      throw new BadRequestException("L'identifiant de l'étudiant doit être un nombre valide.");
    }
    return this.studentsService.upsertStudentComment(studentId, user, dto.content);
  }

  /**
   * DELETE /students/:studentId/comment
   * Removes the comment on that student for the logged-in user.
   */
  @Delete(':studentId/comment')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    Role.CENTER_LICENCE,
    Role.CENTER_MASTER,
    Role.SUPER_OPERATOR,
    Role.CENTRAL_ADMIN,
    Role.CENTRAL_AUDITOR,
    Role.SUB_AUDITOR,
  )
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Supprimer le commentaire contextuel sur un étudiant',
    description: 'Supprime la note personnelle de l’utilisateur pour cet étudiant.',
  })
  @ApiParam({ name: 'studentId', type: Number, description: 'Identifiant unique de l’étudiant' })
  async deleteStudentComment(
    @Param('studentId') studentIdParam: string,
    @CurrentUser() user: any,
  ) {
    const studentId = parseInt(studentIdParam, 10);
    if (isNaN(studentId)) {
      throw new BadRequestException("L'identifiant de l'étudiant doit être un nombre valide.");
    }
    return this.studentsService.deleteStudentComment(studentId, user);
  }

  /**
   * GET /students/:id
   * Retrieves single student record by ID with strict regional center and degree level isolation.
   */
  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTER_LICENCE, Role.CENTER_MASTER, Role.SUPER_OPERATOR, Role.CENTRAL_ADMIN, Role.CENTRAL_AUDITOR, Role.SUB_AUDITOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Consulter le dossier détaillé d’un étudiant' })
  @ApiParam({ name: 'id', type: Number, description: 'Identifiant unique de l’étudiant' })
  async findStudentById(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    const studentId = parseInt(id, 10);
    if (isNaN(studentId)) {
      throw new BadRequestException("L'identifiant de l'étudiant doit être un nombre valide.");
    }
    return this.studentsService.findStudentById(studentId, user);
  }

  /**
   * PATCH /students/:id
   * Updates student information with strict regional and degree level isolation.
   */
  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTER_LICENCE, Role.CENTER_MASTER, Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mettre à jour les informations d’un étudiant' })
  @ApiParam({ name: 'id', type: Number, description: 'Identifiant de l’étudiant' })
  async updateStudent(
    @Param('id') id: string,
    @Body() body: UpdateStudentDto,
    @CurrentUser() user: any,
  ) {
    const studentId = parseInt(id, 10);
    if (isNaN(studentId)) {
      throw new BadRequestException("L'identifiant de l'étudiant doit être un nombre valide.");
    }
    const updatePayload = {
      ...body,
      dob: body.dob ? new Date(body.dob) : undefined,
    };
    return this.studentsService.updateStudent(studentId, updatePayload, user);
  }

  /**
   * POST /students/:id/resubmit
   * Explicitly resubmits a rejected or revision-required student dossier back to PENDING_AUDIT.
   * Restricted to regional operators (CENTER_LICENCE, CENTER_MASTER) and central admin.
   */
  @Post(':id/resubmit')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTER_LICENCE, Role.CENTER_MASTER, Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Renvoyer un dossier rejeté pour ré-audit SDED',
    description:
      'Permet à l’opérateur de centre de renvoyer un dossier dont le statut est REJECTED ou REVISION_REQUIRED vers PENDING_AUDIT pour ré-examen par l’auditeur central.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'Identifiant unique de l’étudiant' })
  @ApiResponse({
    status: 200,
    description: 'Dossier ré-enclenché avec succès dans la file d’audit.',
  })
  @ApiResponse({
    status: 400,
    description: 'Le dossier n’est pas complet ou est déjà validé.',
  })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé : l’étudiant n’appartient pas à votre centre ou cycle.',
  })
  async resubmitStudentDossier(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    const studentId = parseInt(id, 10);
    if (isNaN(studentId)) {
      throw new BadRequestException("L'identifiant de l'étudiant doit être un nombre valide.");
    }
    return this.studentsService.resubmitStudentDossier(studentId, user);
  }

  /**
   * GET /students
   * Lists students filtered by center and degree level with strict data isolation.
   * Regional roles (CENTER_LICENCE, CENTER_MASTER) are strictly bound to their center and degree level.
   * Central roles (CENTRAL_ADMIN, CENTRAL_AUDITOR) retain full national access across both L3 and M2.
   */
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTER_LICENCE, Role.CENTER_MASTER, Role.SUPER_OPERATOR, Role.CENTRAL_ADMIN, Role.CENTRAL_AUDITOR, Role.SUB_AUDITOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lister les étudiants avec filtres et pagination' })
  @ApiQuery({ name: 'centerId', required: false, type: Number })
  @ApiQuery({ name: 'academicYearId', required: false, type: Number })
  @ApiQuery({ name: 'level', required: false, enum: DegreeLevel })
  @ApiQuery({ name: 'completenessStatus', required: false, enum: CompletenessStatus })
  @ApiQuery({ name: 'specialty', required: false, type: String, description: 'Filtrer par intitulé ou code de la spécialité' })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'skip', required: false, type: Number })
  @ApiQuery({ name: 'take', required: false, type: Number })
  @ApiQuery({ name: 'auditedById', required: false, type: Number })
  @ApiQuery({ name: 'subAuditorId', required: false, type: Number })
  @ApiQuery({ name: 'nationality', required: false, enum: ['FOREIGN', 'ALGERIAN'] })
  async findStudents(
    @CurrentUser() user: any,
    @Query('centerId') centerId?: string,
    @Query('academicYearId') academicYearId?: string,
    @Query('level') level?: DegreeLevel,
    @Query('completenessStatus') completenessStatus?: CompletenessStatus,
    @Query('validationStatus') validationStatus?: string,
    @Query('specialty') specialty?: string,
    @Query('search') search?: string,
    @Query('skip') skip?: string,
    @Query('take') take?: string,
    @Query('auditedById') auditedById?: string,
    @Query('subAuditorId') subAuditorId?: string,
    @Query('nationality') nationality?: string,
  ) {
    let resolvedCenterId: number | undefined = centerId ? Number(centerId) : undefined;
    let resolvedLevel: DegreeLevel | undefined = level;

    // Enforce strict data isolation for regional accounts
    if (user.role === Role.CENTER_LICENCE) {
      if (centerId && Number(centerId) !== user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez consulter que les étudiants de votre propre centre régional.',
        );
      }
      if (level && level !== DegreeLevel.L3) {
        throw new ForbiddenException(
          'Accès refusé : votre compte est strictement restreint au cycle Licence (L3). Vous ne pouvez pas accéder aux étudiants du cycle Master (M2).',
        );
      }
      resolvedCenterId = user.centerId;
      resolvedLevel = DegreeLevel.L3;
    } else if (user.role === Role.CENTER_MASTER) {
      if (centerId && Number(centerId) !== user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez consulter que les étudiants de votre propre centre régional.',
        );
      }
      if (level && level !== DegreeLevel.M2) {
        throw new ForbiddenException(
          'Accès refusé : votre compte est strictement restreint au cycle Master (M2). Vous ne pouvez pas accéder aux étudiants du cycle Licence (L3).',
        );
      }
      resolvedCenterId = user.centerId;
      resolvedLevel = DegreeLevel.M2;
    } else if (user.role === Role.SUPER_OPERATOR) {
      if (centerId && Number(centerId) !== user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : vous ne pouvez consulter que les étudiants de votre propre centre régional.',
        );
      }
      resolvedCenterId = user.centerId;
      resolvedLevel = level;
    }

    return this.studentsService.findStudents({
      centerId: resolvedCenterId,
      academicYearId: academicYearId ? Number(academicYearId) : undefined,
      level: resolvedLevel,
      completenessStatus,
      validationStatus,
      specialty,
      search,
      skip: skip ? Number(skip) : 0,
      take: take ? Number(take) : 50,
      userRole: user.role,
      userCenterId: user.centerId,
      userId: user.id,
      auditedById: auditedById ? Number(auditedById) : undefined,
      subAuditorId: subAuditorId ? Number(subAuditorId) : undefined,
      nationality,
    });
  }
}

