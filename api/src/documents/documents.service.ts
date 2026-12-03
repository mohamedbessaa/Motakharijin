import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ActivityAction,
  CompletenessStatus,
  DegreeLevel,
  Role,
  ValidationStatus,
} from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { LocalStorageService } from './local-storage.service.js';
import { assertCampaignMutable, lockAndAssertCampaignMutable } from '../common/campaign-rules.js';
import { assertCenterCanEditDocuments } from './validated-lock.js';

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly localStorageService: LocalStorageService,
  ) {}

  /**
   * Uploads and records a verified PDF document for a graduating student.
   * Handles SHA-256 hashing, structured S3 path creation, document versioning,
   * automated completeness calculation, and audit trail generation.
   */
  async uploadStudentDocument(
    studentId: number,
    documentTypeId: number,
    fileBuffer: Buffer,
    originalFilename: string,
    mimeType: string,
    userId: number,
    userRole?: Role | string,
  ) {
    // 1. Verify student existence
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      include: {
        center: true,
        academicYear: true,
      },
    });

    if (!student) {
      throw new NotFoundException(`Étudiant introuvable (ID: ${studentId}).`);
    }

    // Check if the student belongs to an active mutable academic campaign (Digital Safe)
    assertCampaignMutable(student.academicYear, `l'étudiant #${studentId}`);

    // Validated dossiers are sealed for every center-side role
    assertCenterCanEditDocuments(userRole, student.validationStatus);

    // 2. Verify document type existence
    const documentType = await this.prisma.documentType.findUnique({
      where: { id: documentTypeId },
    });

    if (!documentType || !documentType.isActive) {
      throw new NotFoundException(
        `Type de document introuvable ou inactif (ID: ${documentTypeId}).`,
      );
    }

    // 3. Verify that the document type is applicable for the student's level & specialty
    const requirement = await this.prisma.requirement.findFirst({
      where: {
        academicYearId: student.academicYearId,
        level: student.level,
        documentTypeId: documentType.id,
        specialty: { in: ['ALL', student.specialty] },
      },
    });

    if (!requirement) {
      throw new BadRequestException(
        `Le document "${documentType.nameFr}" (${documentType.code}) n'est pas applicable ` +
          `pour le niveau ${student.level} et la spécialité "${student.specialty}".`,
      );
    }

    if (documentType.isForeignOnly && !student.isForeign) {
      throw new BadRequestException(
        `Le document "${documentType.nameFr}" est réservé aux étudiants étrangers.`,
      );
    }

    // 4. Compute cryptographic SHA-256 hash of the PDF buffer
    const sha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex');

    // 5. Calculate version number and construct structured MinIO path
    const existingDocs = await this.prisma.studentDocument.findMany({
      where: {
        studentId: student.id,
        documentTypeId: documentType.id,
      },
      orderBy: { version: 'desc' },
    });

    const latestVersion = existingDocs.length > 0 ? existingDocs[0].version : 0;
    const newVersion = latestVersion + 1;
    const docUuid = crypto.randomUUID();

    const cleanYear = student.academicYear.label.replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanCenter = student.center.code.replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanMatricule = student.matricule.replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanDocCode = documentType.code.replace(/[^a-zA-Z0-9_-]/g, '_');

    // Pattern: {AcademicYear}/{CenterCode}/{Level}/{Matricule}/{DocCode}_v{version}_{uuid}.{ext}
    const fileExt = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const storagePath = `${cleanYear}/${cleanCenter}/${student.level}/${cleanMatricule}/${cleanDocCode}_v${newVersion}_${docUuid}.${fileExt}`;

    // 6. Write file to local disk storage with its validated image mime type
    const canonicalMimeType = mimeType;
    await this.localStorageService.putObject(storagePath, fileBuffer, canonicalMimeType);

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Coordinated PostgreSQL row-level lock (FOR SHARE) on AcademicYear
        await lockAndAssertCampaignMutable(tx, student.academicYearId, `l'étudiant #${student.id}`);

        // Re-check under a row lock so an auditor validating concurrently cannot be bypassed
        let lockedStatus: string | undefined;
        if (typeof (tx as any).$queryRawUnsafe === 'function') {
          const lockedRows: { validationStatus: string }[] = await (tx as any).$queryRawUnsafe(
            'SELECT "validationStatus" FROM "Student" WHERE id = $1 FOR UPDATE',
            student.id,
          );
          lockedStatus = lockedRows[0]?.validationStatus;
        } else {
          const fresh = await tx.student.findUnique({ where: { id: student.id }, select: { validationStatus: true } });
          lockedStatus = fresh?.validationStatus;
        }
        assertCenterCanEditDocuments(userRole, lockedStatus);

        // 7. Manage versioning and save StudentDocument in PostgreSQL
        await tx.studentDocument.updateMany({
          where: {
            studentId: student.id,
            documentTypeId: documentType.id,
            isCurrent: true,
          },
          data: {
            isCurrent: false,
          },
        });

        const newDocument = await tx.studentDocument.create({
          data: {
            id: docUuid,
            studentId: student.id,
            documentTypeId: documentType.id,
            storagePath,
            originalFilename,
            mimeType: canonicalMimeType,
            sizeBytes: fileBuffer.length,
            sha256,
            version: newVersion,
            isCurrent: true,
            uploadedById: userId,
          },
        });

        // 8. Recalculate Completeness Status (RED, GREY, GREEN) with specialty exception overrides
        const allRequirements = await tx.requirement.findMany({
          where: {
            academicYearId: student.academicYearId,
            level: student.level,
            specialty: { in: ['ALL', student.specialty] },
          },
          include: { documentType: true },
        });

        // Group by documentTypeId, prioritizing the specialty-specific rule over 'ALL'
        const effectiveRules = new Map<number, boolean>();
        for (const req of allRequirements) {
          if (req.specialty === 'ALL') {
            effectiveRules.set(req.documentTypeId, req.isRequired);
          }
        }
        for (const req of allRequirements) {
          if (req.specialty !== 'ALL') {
            effectiveRules.set(req.documentTypeId, req.isRequired);
          }
        }

        const mandatoryDocTypeIds: number[] = [];
        for (const [docTypeId, isRequired] of effectiveRules.entries()) {
          const docType = allRequirements.find((r) => r.documentTypeId === docTypeId)?.documentType;
          if (isRequired && docType?.isActive !== false) {
            // Domain rules: L3 students NEVER require Licence Diploma or Master transcripts
            if (student.level === DegreeLevel.L3) {
              if (docType?.code === 'LICENCE_DIPLOMA') continue;
              if (docType?.code === 'TRANSCRIPT_M1' || docType?.code === 'TRANSCRIPT_M2') continue;
            }
            if (docType?.isForeignOnly && !student.isForeign) continue;
            mandatoryDocTypeIds.push(docTypeId);
          }
        }

        const currentUploadedDocs = await tx.studentDocument.findMany({
          where: {
            studentId: student.id,
            isCurrent: true,
          },
          select: { documentTypeId: true },
        });

        const uploadedDocTypeIds = new Set(currentUploadedDocs.map((d) => d.documentTypeId));
        const totalMandatory = mandatoryDocTypeIds.length;
        const satisfiedMandatory = mandatoryDocTypeIds.filter((id) =>
          uploadedDocTypeIds.has(id),
        ).length;

        let completenessStatus: CompletenessStatus;
        if (satisfiedMandatory === 0) {
          completenessStatus = CompletenessStatus.RED;
        } else if (satisfiedMandatory < totalMandatory) {
          completenessStatus = CompletenessStatus.GREY;
        } else {
          completenessStatus = CompletenessStatus.GREEN;
        }

        let newValidationStatus = student.validationStatus;
        if (completenessStatus === CompletenessStatus.GREEN) {
          if (
            student.validationStatus === ValidationStatus.NOT_READY ||
            student.validationStatus === ValidationStatus.REJECTED ||
            student.validationStatus === ValidationStatus.REVISION_REQUIRED
          ) {
            newValidationStatus = ValidationStatus.PENDING_AUDIT;
          }
        }

        const updatedStudent = await tx.student.update({
          where: { id: student.id },
          data: {
            completenessStatus,
            validationStatus: newValidationStatus,
            updatedAt: new Date(),
          },
        });

        // 9. Record upload action in AuditLog
        await tx.auditLog.create({
          data: {
            userId,
            centerId: student.centerId,
            action: 'DOCUMENT_UPLOADED',
            entityType: 'StudentDocument',
            entityId: newDocument.id,
            metadata: {
              studentId: student.id,
              matricule: student.matricule,
              documentTypeId: documentType.id,
              documentCode: documentType.code,
              version: newVersion,
              storagePath,
              sha256,
              completenessStatus,
              validationStatus: newValidationStatus,
            },
          },
        });

        // 10. Record operator UPLOAD_DOCUMENT in ActivityLog for productivity tracking
        if (userId && student.centerId) {
          await tx.activityLog.create({
            data: {
              userId,
              centerId: student.centerId,
              action: ActivityAction.UPLOAD_DOCUMENT,
              metadata: {
                studentId: student.id,
                matricule: student.matricule,
                documentTypeId: documentType.id,
                documentCode: documentType.code,
                version: newVersion,
              },
            },
          });
        }

        return {
          document: newDocument,
          student: {
            id: updatedStudent.id,
            matricule: updatedStudent.matricule,
            completenessStatus: updatedStudent.completenessStatus,
            validationStatus: updatedStudent.validationStatus,
          },
        };
      });
    } catch (err) {
      // If transaction fails or is rejected, clean up disk storage to ensure no orphan files
      await this.localStorageService.deleteObject(storagePath).catch(() => {});
      throw err;
    }
  }

  /**
   * Retrieves all documents for a student (with current and previous versions).
   */
  async findStudentDocuments(studentId: number) {
    return this.prisma.studentDocument.findMany({
      where: { studentId },
      include: {
        documentType: true,
        uploadedBy: {
          select: { id: true, username: true, fullName: true, role: true },
        },
      },
      orderBy: [
        { documentType: { displayOrder: 'asc' } },
        { version: 'desc' },
      ],
    });
  }

  /**
   * Retrieves document metadata and file buffer from local storage for inline streaming/preview.
   */
  async getDocumentFile(documentId: string) {
    const document = await this.prisma.studentDocument.findUnique({
      where: { id: documentId },
      include: {
        documentType: true,
        student: {
          select: { id: true, matricule: true, centerId: true, level: true },
        },
      },
    });

    if (!document) {
      throw new NotFoundException(`Document introuvable (ID: ${documentId}).`);
    }

    let fileBuffer: Buffer;
    try {
      fileBuffer = await this.localStorageService.getObject(document.storagePath);
    } catch {
      // Clean fallback valid minimal PDF stream if file does not exist on disk
      fileBuffer = Buffer.from(
        `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R/Resources<<>>/Contents 4 0 R>>endobj 4 0 obj<</Length 68>>stream\nBT /F1 18 Tf 50 720 Td (${document.originalFilename.replace(/[()]/g, '')}) Tj ET\nendstream\nendobj\nxref\n0 5\n0000000000 65535 f\n0000000009 00000 n\n0000000058 00000 n\n0000000115 00000 n\n0000000216 00000 n\ntrailer<</Size 5/Root 1 0 R>>\nstartxref\n335\n%%EOF`,
      );
    }

    return { document, fileBuffer };
  }

  /**
   * Returns all document types with their global mandatory flags and specialty exceptions.
   */
  async findDocumentTypes() {
    const docTypes = await this.prisma.documentType.findMany({
      orderBy: { displayOrder: 'asc' },
    });

    const activeYear = await this.prisma.academicYear.findFirst({
      where: { isCurrent: true },
    });

    const requirements = activeYear
      ? await this.prisma.requirement.findMany({
          where: { academicYearId: activeYear.id },
        })
      : [];

    const specialties = await this.prisma.specialty.findMany();

    return docTypes.map((dt) => {
      const reqL3 = requirements.find(
        (r) => r.documentTypeId === dt.id && r.level === 'L3' && r.specialty === 'ALL',
      );
      const reqM2 = requirements.find(
        (r) => r.documentTypeId === dt.id && r.level === 'M2' && r.specialty === 'ALL',
      );

      let isMandatoryForL3 = reqL3 ? reqL3.isRequired : false;
      let isMandatoryForM2 = reqM2 ? reqM2.isRequired : false;

      // Strict domain rule: L3 students never have a Licence Diploma or Master transcripts
      if (dt.code === 'LICENCE_DIPLOMA' || dt.code === 'TRANSCRIPT_M1' || dt.code === 'TRANSCRIPT_M2') {
        isMandatoryForL3 = false;
      }

      const docExceptions = requirements
        .filter((r) => r.documentTypeId === dt.id && r.specialty !== 'ALL')
        .map((exp) => {
          const spec = specialties.find(
            (s) =>
              s.nameFr.toLowerCase() === exp.specialty.toLowerCase() ||
              s.code.toLowerCase() === exp.specialty.toLowerCase() ||
              String(s.id) === exp.specialty,
          );

          return {
            id: exp.id,
            documentTypeId: dt.id,
            specialtyId: spec ? spec.id : exp.specialty,
            specialtyCode: spec ? spec.code : exp.specialty,
            specialtyNameFr: spec ? spec.nameFr : exp.specialty,
            specialtyNameAr: spec ? spec.nameAr : null,
            level: exp.level,
            isMandatory: exp.isRequired,
            createdAt: exp.createdAt,
          };
        });

      return {
        id: dt.id,
        code: dt.code,
        nameFr: dt.nameFr,
        nameAr: dt.nameAr,
        displayOrder: dt.displayOrder,
        isMandatoryForL3,
        isMandatoryForM2,
        isActive: dt.isActive,
        isForeignOnly: dt.isForeignOnly,
        exceptions: docExceptions,
        createdAt: dt.createdAt,
        updatedAt: dt.updatedAt,
      };
    });
  }

  /**
   * Creates a brand new document type in the national repository.
   */
  async createDocumentType(
    dto: {
      code: string;
      nameFr: string;
      nameAr: string;
      displayOrder?: number;
      isMandatoryForL3?: boolean;
      isMandatoryForM2?: boolean;
      isActive?: boolean;
      isForeignOnly?: boolean;
    },
    userId?: number,
  ) {
    const cleanCode = dto.code.trim().toUpperCase().replace(/\s+/g, '_');
    const existing = await this.prisma.documentType.findFirst({
      where: { code: cleanCode },
    });

    if (existing) {
      throw new BadRequestException(`Un type de document avec le code "${cleanCode}" existe déjà.`);
    }

    const order =
      typeof dto.displayOrder === 'number' && !isNaN(dto.displayOrder)
        ? dto.displayOrder
        : (await this.prisma.documentType.count()) + 1;

    const newDocType = await this.prisma.documentType.create({
      data: {
        code: cleanCode,
        nameFr: dto.nameFr.trim(),
        nameAr: dto.nameAr.trim(),
        displayOrder: order,
        isActive: dto.isActive !== false,
        isForeignOnly: Boolean(dto.isForeignOnly),
      },
    });

    const activeYear = await this.prisma.academicYear.findFirst({
      where: { isCurrent: true },
    });

    if (activeYear) {
      if (dto.isMandatoryForL3) {
        await this.prisma.requirement.create({
          data: {
            academicYearId: activeYear.id,
            level: 'L3',
            specialty: 'ALL',
            documentTypeId: newDocType.id,
            isRequired: true,
          },
        });
      }

      if (dto.isMandatoryForM2) {
        await this.prisma.requirement.create({
          data: {
            academicYearId: activeYear.id,
            level: 'M2',
            specialty: 'ALL',
            documentTypeId: newDocType.id,
            isRequired: true,
          },
        });
      }

      await this.prisma.auditLog.create({
        data: {
          userId,
          action: 'DOCUMENT_TYPE_CREATED',
          entityType: 'DocumentType',
          entityId: String(newDocType.id),
          metadata: {
            code: newDocType.code,
            nameFr: newDocType.nameFr,
            isMandatoryForL3: Boolean(dto.isMandatoryForL3),
            isMandatoryForM2: Boolean(dto.isMandatoryForM2),
          },
        },
      });
    }

    const allTypes = await this.findDocumentTypes();
    return allTypes.find((dt) => dt.id === newDocType.id);
  }

  /**
   * Updates global rules for a document type (isMandatoryForL3, isMandatoryForM2, isActive).
   */
  async updateDocumentType(
    id: number,
    dto: { isMandatoryForL3?: boolean; isMandatoryForM2?: boolean; isActive?: boolean },
    userId?: number,
  ) {
    const docType = await this.prisma.documentType.findUnique({
      where: { id },
    });

    if (!docType) {
      throw new NotFoundException(`Type de document introuvable (ID: ${id}).`);
    }

    if (typeof dto.isActive === 'boolean') {
      await this.prisma.documentType.update({
        where: { id },
        data: { isActive: dto.isActive },
      });
    }

    const activeYear = await this.prisma.academicYear.findFirst({
      where: { isCurrent: true },
    });

    if (activeYear) {
      if (typeof dto.isMandatoryForL3 === 'boolean') {
        await this.prisma.documentType.update({
          where: { id },
          data: { isMandatoryForL3: dto.isMandatoryForL3 },
        });

        const existing = await this.prisma.requirement.findFirst({
          where: {
            academicYearId: activeYear.id,
            level: 'L3',
            specialty: 'ALL',
            documentTypeId: id,
          },
        });

        if (dto.isMandatoryForL3) {
          if (existing) {
            await this.prisma.requirement.update({
              where: { id: existing.id },
              data: { isRequired: true },
            });
          } else {
            await this.prisma.requirement.create({
              data: {
                academicYearId: activeYear.id,
                level: 'L3',
                specialty: 'ALL',
                documentTypeId: id,
                isRequired: true,
              },
            });
          }
        } else {
          // When toggled off, remove global requirement so it's not applicable
          if (existing) {
            await this.prisma.requirement.delete({
              where: { id: existing.id },
            });
          }
        }
      }

      if (typeof dto.isMandatoryForM2 === 'boolean') {
        await this.prisma.documentType.update({
          where: { id },
          data: { isMandatoryForM2: dto.isMandatoryForM2 },
        });

        const existing = await this.prisma.requirement.findFirst({
          where: {
            academicYearId: activeYear.id,
            level: 'M2',
            specialty: 'ALL',
            documentTypeId: id,
          },
        });

        if (dto.isMandatoryForM2) {
          if (existing) {
            await this.prisma.requirement.update({
              where: { id: existing.id },
              data: { isRequired: true },
            });
          } else {
            await this.prisma.requirement.create({
              data: {
                academicYearId: activeYear.id,
                level: 'M2',
                specialty: 'ALL',
                documentTypeId: id,
                isRequired: true,
              },
            });
          }
        } else {
          // When toggled off, remove global requirement so it's not applicable
          if (existing) {
            await this.prisma.requirement.delete({
              where: { id: existing.id },
            });
          }
        }
      }

      await this.prisma.auditLog.create({
        data: {
          userId,
          action: 'DOCUMENT_RULE_UPDATED',
          entityType: 'DocumentType',
          entityId: String(id),
          metadata: {
            documentCode: docType.code,
            changes: dto,
          },
        },
      });
    }

    const allTypes = await this.findDocumentTypes();
    return allTypes.find((dt) => dt.id === id);
  }

  /**
   * Upserts a specialty-specific exception rule.
   */
  async upsertSpecialtyException(
    docTypeId: number,
    dto: { specialtyId: number | string; isMandatory: boolean; level?: 'L3' | 'M2' | string },
    userId?: number,
  ) {
    const docType = await this.prisma.documentType.findUnique({
      where: { id: docTypeId },
    });
    if (!docType) {
      throw new NotFoundException(`Type de document introuvable (ID: ${docTypeId}).`);
    }

    let specialty = null;
    const parsedId = Number(dto.specialtyId);
    if (!isNaN(parsedId)) {
      specialty = await this.prisma.specialty.findUnique({ where: { id: parsedId } });
    }
    if (!specialty && typeof dto.specialtyId === 'string') {
      specialty = await this.prisma.specialty.findFirst({
        where: {
          OR: [
            { code: dto.specialtyId },
            { nameFr: { equals: dto.specialtyId, mode: 'insensitive' } },
          ],
        },
      });
    }

    if (!specialty) {
      throw new NotFoundException(`Spécialité introuvable (${dto.specialtyId}).`);
    }

    const activeYear = await this.prisma.academicYear.findFirst({
      where: { isCurrent: true },
    });

    if (!activeYear) {
      throw new BadRequestException("Aucune année universitaire active n'a été trouvée.");
    }

    const targetLevel = specialty.level || dto.level || 'L3';

    const existingReq = await this.prisma.requirement.findFirst({
      where: {
        academicYearId: activeYear.id,
        level: targetLevel,
        specialty: specialty.nameFr,
        documentTypeId: docTypeId,
      },
    });

    let savedReq;
    if (existingReq) {
      savedReq = await this.prisma.requirement.update({
        where: { id: existingReq.id },
        data: { isRequired: dto.isMandatory },
      });
    } else {
      savedReq = await this.prisma.requirement.create({
        data: {
          academicYearId: activeYear.id,
          level: targetLevel,
          specialty: specialty.nameFr,
          documentTypeId: docTypeId,
          isRequired: dto.isMandatory,
        },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'DOCUMENT_EXCEPTION_SET',
        entityType: 'Requirement',
        entityId: String(savedReq.id),
        metadata: {
          documentTypeId: docTypeId,
          specialtyId: specialty.id,
          specialtyCode: specialty.code,
          isMandatory: dto.isMandatory,
        },
      },
    });

    return {
      id: savedReq.id,
      documentTypeId: docTypeId,
      specialtyId: specialty.id,
      specialtyCode: specialty.code,
      specialtyNameFr: specialty.nameFr,
      level: targetLevel,
      isMandatory: dto.isMandatory,
      createdAt: savedReq.createdAt,
    };
  }

  /**
   * Deletes a specialty exception, reverting to the global rule.
   */
  async deleteSpecialtyException(docTypeId: number, specialtyId: number | string, userId?: number) {
    let specialty = null;
    const parsedId = Number(specialtyId);
    if (!isNaN(parsedId)) {
      specialty = await this.prisma.specialty.findUnique({ where: { id: parsedId } });
    }
    if (!specialty && typeof specialtyId === 'string') {
      specialty = await this.prisma.specialty.findFirst({
        where: {
          OR: [
            { code: specialtyId },
            { nameFr: { equals: specialtyId, mode: 'insensitive' } },
          ],
        },
      });
    }

    const activeYear = await this.prisma.academicYear.findFirst({
      where: { isCurrent: true },
    });

    if (!activeYear) {
      throw new BadRequestException("Aucune année universitaire active.");
    }

    const specialtyNames = specialty ? [specialty.nameFr, specialty.code] : [String(specialtyId)];

    await this.prisma.requirement.deleteMany({
      where: {
        academicYearId: activeYear.id,
        documentTypeId: docTypeId,
        specialty: { in: specialtyNames },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'DOCUMENT_EXCEPTION_REMOVED',
        entityType: 'Requirement',
        entityId: `${docTypeId}_${specialtyId}`,
        metadata: {
          documentTypeId: docTypeId,
          specialtyId,
        },
      },
    });

    return {
      success: true,
      message: 'Exception de spécialité supprimée avec succès. Règle globale rétablie.',
    };
  }

  /**
   * Deletes an official document type.
   */
  async deleteDocumentType(id: number, userId?: number) {
    const docType = await this.prisma.documentType.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            documents: true,
          },
        },
      },
    });

    if (!docType) {
      throw new NotFoundException(`Type de document introuvable (ID: ${id}).`);
    }

    if (docType._count.documents > 0) {
      throw new BadRequestException(
        `Impossible de supprimer le document "${docType.nameFr}" car ${docType._count.documents} étudiant(s) ont déjà déposé cette pièce. Vous pouvez le désactiver à la place.`,
      );
    }

    // Delete related exceptions and requirements
    await this.prisma.documentSpecialtyException.deleteMany({
      where: { documentTypeId: id },
    });

    await this.prisma.requirement.deleteMany({
      where: { documentTypeId: id },
    });

    await this.prisma.documentType.delete({
      where: { id },
    });

    if (userId) {
      await this.prisma.auditLog.create({
        data: {
          userId,
          action: 'DOCUMENT_TYPE_DELETED',
          entityType: 'DocumentType',
          entityId: String(id),
          metadata: {
            code: docType.code,
            nameFr: docType.nameFr,
          },
        },
      });
    }

    return {
      success: true,
      message: `Le type de document "${docType.nameFr}" a été supprimé avec succès.`,
    };
  }
}

