import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Res,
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
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { DegreeLevel, Role } from '@prisma/client';
import { DocumentsService } from './documents.service.js';
import { UploadDocumentDto } from './dto/upload-document.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { assertCampaignMutable } from '../common/campaign-rules.js';
import { sanitizePdfFilename } from './pdf-validator.js';
import { sanitizeFilename, STREAMABLE_MIME_TYPES, validateImageUpload } from './image-validator.js';
import { assertCenterCanEditDocuments } from './validated-lock.js';

@ApiTags('documents')
@Controller('students/:studentId/documents')
export class DocumentsController {
  constructor(
    private readonly documentsService: DocumentsService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * POST /students/:studentId/documents
   * Protected endpoint accepting multipart/form-data with a PDF file and documentTypeId.
   * Enforces regional center ownership and level isolation.
   */
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTER_LICENCE, Role.CENTER_MASTER, Role.CENTRAL_ADMIN)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 15 * 1024 * 1024, // 15MB limit
        files: 1,
      },
    }),
  )
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Téléverser un document PDF pour un étudiant',
    description:
      'Téléverse un document PDF (ex. Diplôme BAC, relevé), valide son éligibilité, le stocke dans MinIO et met à jour le statut de complétude.',
  })
  @ApiParam({
    name: 'studentId',
    type: Number,
    description: 'Identifiant unique de l’étudiant',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'documentTypeId'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'Document PDF (application/pdf)',
        },
        documentTypeId: {
          type: 'number',
          description: 'Identifiant du type de document (ex. 1 pour Diplôme du Baccalauréat)',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Document téléversé et enregistré avec succès.',
  })
  @ApiResponse({
    status: 400,
    description: 'Fichier PDF manquant, format non PDF ou document non applicable.',
  })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé : l’étudiant appartient à un autre centre.',
  })
  @ApiResponse({
    status: 404,
    description: 'Étudiant ou type de document introuvable.',
  })
  async uploadDocument(
    @Param('studentId') studentId: string,
    @UploadedFile() file: any,
    @Body() dto: UploadDocumentDto,
    @CurrentUser() user: any,
  ) {
    const parsedStudentId = parseInt(studentId, 10);
    if (isNaN(parsedStudentId)) {
      throw new BadRequestException("L'identifiant de l'étudiant doit être un nombre.");
    }

    // 1. Enforce Center Ownership & Degree Level Restriction & Digital Safe (Fail-fast authorization)
    const student = await this.prisma.student.findUnique({
      where: { id: parsedStudentId },
      select: {
        id: true,
        centerId: true,
        level: true,
        validationStatus: true,
        academicYear: true,
      },
    });

    if (!student) {
      throw new NotFoundException(`Étudiant introuvable (ID: ${parsedStudentId}).`);
    }

    // Validated dossiers are sealed for every center-side role (no upload / replacement)
    assertCenterCanEditDocuments(user.role, student.validationStatus);

    // Digital Safe Enforce: Sealed / Archived campaigns are strictly immutable
    assertCampaignMutable(student.academicYear, `l'étudiant #${student.id}`);

    if (user.role === Role.CENTER_LICENCE || user.role === Role.CENTER_MASTER) {
      if (!user.centerId || user.centerId !== student.centerId) {
        throw new ForbiddenException(
          "Accès refusé : vous ne pouvez déposer des documents que pour les étudiants de votre centre régional.",
        );
      }
      if (user.role === Role.CENTER_LICENCE && student.level !== DegreeLevel.L3) {
        throw new ForbiddenException(
          "Accès refusé : votre profil est réservé aux étudiants de niveau L3.",
        );
      }
      if (user.role === Role.CENTER_MASTER && student.level !== DegreeLevel.M2) {
        throw new ForbiddenException(
          "Accès refusé : votre profil est réservé aux étudiants de niveau M2.",
        );
      }
    } else if (user.role === Role.SUPER_OPERATOR) {
      if (!user.centerId || user.centerId !== student.centerId) {
        throw new ForbiddenException(
          "Accès refusé : vous ne pouvez déposer des documents que pour les étudiants de votre centre régional.",
        );
      }
    }

    const parsedDocTypeId = Number(dto.documentTypeId);
    if (isNaN(parsedDocTypeId)) {
      throw new BadRequestException("Le paramètre 'documentTypeId' doit être un nombre valide.");
    }

    // 2. Image validation (JPG / JPEG / PNG / WEBP): extension, declared MIME and real magic bytes must agree
    const { mimeType: imageMime, ext: imageExt } = validateImageUpload(file);

    // Sanitize original filename to prevent path traversal and extension spoofing
    const safeOriginalFilename = sanitizeFilename(
      file.originalname,
      imageExt,
      `document_${parsedDocTypeId}`,
    );

    // 2. Delegate upload to DocumentsService with canonical application/pdf MIME type
    const result = await this.documentsService.uploadStudentDocument(
      parsedStudentId,
      parsedDocTypeId,
      file.buffer,
      safeOriginalFilename,
      imageMime,
      user.id,
      user.role,
    );

    return {
      success: true,
      message: 'Document téléversé et archivé avec succès.',
      data: result,
    };
  }

  /**
   * GET /students/:studentId/documents
   * Lists all uploaded documents (current and previous versions) for a student.
   */
  @Get()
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
    summary: 'Consulter l’historique des documents d’un étudiant',
    description: 'Renvoie toutes les pièces téléversées avec indicateur de version courante.',
  })
  @ApiParam({
    name: 'studentId',
    type: Number,
    description: 'Identifiant de l’étudiant',
  })
  async getStudentDocuments(
    @Param('studentId') studentId: string,
    @CurrentUser() user: any,
  ) {
    const parsedStudentId = parseInt(studentId, 10);
    if (isNaN(parsedStudentId)) {
      throw new BadRequestException("L'identifiant de l'étudiant doit être un nombre.");
    }

    // Enforce center ownership and degree level check
    const student = await this.prisma.student.findUnique({
      where: { id: parsedStudentId },
      select: { id: true, centerId: true, level: true },
    });

    if (!student) {
      throw new NotFoundException(`Étudiant introuvable (ID: ${parsedStudentId}).`);
    }

    if (user.role === Role.CENTER_LICENCE || user.role === Role.CENTER_MASTER) {
      if (user.centerId !== student.centerId) {
        throw new ForbiddenException(
          "Accès refusé : vous ne pouvez consulter que les documents des étudiants de votre centre.",
        );
      }
      if (user.role === Role.CENTER_LICENCE && student.level !== DegreeLevel.L3) {
        throw new ForbiddenException(
          "Accès refusé : votre profil est réservé aux étudiants de niveau Licence (L3).",
        );
      }
      if (user.role === Role.CENTER_MASTER && student.level !== DegreeLevel.M2) {
        throw new ForbiddenException(
          "Accès refusé : votre profil est réservé aux étudiants de niveau Master (M2).",
        );
      }
    } else if (user.role === Role.SUPER_OPERATOR) {
      if (user.centerId !== student.centerId) {
        throw new ForbiddenException(
          "Accès refusé : vous ne pouvez consulter que les documents des étudiants de votre centre.",
        );
      }
    } else if (user.role === Role.SUB_AUDITOR) {
      const scopes = await this.prisma.auditorScope.findMany({
        where: { userId: user.id },
      });
      const allowed = scopes.some(
        (s) => s.centerId === student.centerId && s.level === student.level,
      );
      if (!allowed) {
        throw new ForbiddenException(
          "Accès refusé : ce dossier étudiant n'est pas dans votre périmètre d'audit assigné.",
        );
      }
    }

    return this.documentsService.findStudentDocuments(parsedStudentId);
  }

  /**
   * GET /students/:studentId/documents/:documentId/file
   * Streams the PDF document for inline QuickLook / browser viewing.
   * Strictly secured: verifies user authentication, student ownership, and center isolation.
   */
  @Get(':documentId/file')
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
    summary: 'Visualiser le document en streaming (PDF inline)',
    description: 'Renvoie le flux binaire du document pour affichage direct dans le visualiseur QuickLook.',
  })
  async streamDocument(
    @Param('studentId') studentId: string,
    @Param('documentId') documentId: string,
    @CurrentUser() user: any,
    @Res() res: any,
  ) {
    const parsedStudentId = parseInt(studentId, 10);
    if (isNaN(parsedStudentId)) {
      throw new BadRequestException("L'identifiant de l'étudiant doit être un nombre.");
    }

    const { document, fileBuffer } = await this.documentsService.getDocumentFile(documentId);

    // Verify document belongs to the requested student
    if (document.student.id !== parsedStudentId) {
      throw new NotFoundException('Ce document n’appartient pas à l’étudiant spécifié.');
    }

    // Role-based authorization & data isolation
    if (user.role === Role.CENTER_LICENCE || user.role === Role.CENTER_MASTER) {
      if (user.centerId !== document.student.centerId) {
        throw new ForbiddenException(
          "Accès refusé : vous ne pouvez consulter que les documents des étudiants de votre centre.",
        );
      }
      if (user.role === Role.CENTER_LICENCE && document.student.level !== DegreeLevel.L3) {
        throw new ForbiddenException(
          "Accès refusé : votre compte est restreint aux étudiants de niveau Licence (L3).",
        );
      }
      if (user.role === Role.CENTER_MASTER && document.student.level !== DegreeLevel.M2) {
        throw new ForbiddenException(
          "Accès refusé : votre compte est restreint aux étudiants de niveau Master (M2).",
        );
      }
    } else if (user.role === Role.SUPER_OPERATOR) {
      if (user.centerId !== document.student.centerId) {
        throw new ForbiddenException(
          "Accès refusé : vous ne pouvez consulter que les documents des étudiants de votre centre.",
        );
      }
    } else if (user.role === Role.SUB_AUDITOR) {
      const scopes = await this.prisma.auditorScope.findMany({
        where: { userId: user.id },
      });
      const allowed = scopes.some(
        (s) => s.centerId === document.student.centerId && s.level === document.student.level,
      );
      if (!allowed) {
        throw new ForbiddenException(
          "Accès refusé : ce dossier étudiant n'est pas dans votre périmètre d'audit assigné.",
        );
      }
    }

    // Only whitelisted types are ever served (images, or legacy PDFs uploaded before the switch)
    const contentType = STREAMABLE_MIME_TYPES.has(document.mimeType) ? document.mimeType : 'application/pdf';
    const safeFilename =
      contentType === 'application/pdf'
        ? sanitizePdfFilename(document.originalFilename, 'document.pdf')
        : sanitizeFilename(document.originalFilename, contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg');

    // Documents are immutable: a replacement creates a NEW document id. The browser may therefore
    // keep them in its private cache (8 h) and revalidate for free with the stored SHA-256 as ETag
    // (304 Not Modified, no body). "Vary: Cookie" prevents reuse under another user's session.
    const etag = document.sha256 ? `"${document.sha256}"` : null;
    res.setHeader('Cache-Control', 'private, max-age=28800, immutable');
    res.setHeader('Vary', 'Cookie');
    if (etag) {
      res.setHeader('ETag', etag);
      const ifNoneMatch = res.req?.headers?.['if-none-match'];
      if (
        ifNoneMatch &&
        String(ifNoneMatch)
          .split(',')
          .map((s: string) => s.trim().replace(/^W\//, ''))
          .includes(etag)
      ) {
        res.statusCode = 304;
        return res.end();
      }
    }

    res.removeHeader('X-Frame-Options');
    res.setHeader('Content-Type', contentType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(safeFilename)}"`,
    );
    res.setHeader('Content-Length', fileBuffer.length);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Enforce restrictive Content Security Policy appropriate for document streaming
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
    );
    return res.end(fileBuffer);
  }
}
