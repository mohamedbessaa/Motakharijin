import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  BacMethod,
  BacStatus,
  CompletenessStatus,
  DegreeLevel,
  Role,
  ValidationStatus,
  YearStatus,
  Center,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import * as xlsx from 'xlsx';
import { assertCampaignMutable } from '../common/campaign-rules.js';

export interface CohortImportResult {
  totalRows: number;
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  errors: { row: number; matricule?: string; reason: string }[];
}

@Injectable()
export class ImportService {
  private readonly logger = new Logger(ImportService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Validates whether a row's raw centre value strictly matches the operator's assigned center entity.
   * Handles regional names in French, Arabic, code identifiers, and common administrative prefixes.
   */
  matchesCenter(rawCentre: any, center: Center): boolean {
    if (!rawCentre) return false;
    const rawStr = String(rawCentre).trim().toLowerCase();
    if (!rawStr) return false;

    const centerCode = center.code.trim().toLowerCase();
    const centerNameFr = center.nameFr.trim().toLowerCase();
    const centerNameAr = center.nameAr.trim().toLowerCase();

    // Direct exact or substring matches
    if (
      rawStr === centerCode ||
      rawStr.includes(centerCode) ||
      centerCode.includes(rawStr) ||
      rawStr === centerNameFr ||
      rawStr.includes(centerNameFr) ||
      centerNameFr.includes(rawStr) ||
      rawStr === centerNameAr ||
      rawStr.includes(centerNameAr) ||
      centerNameAr.includes(rawStr)
    ) {
      return true;
    }

    // Strip administrative prefixes in French and Arabic to compare core location name
    const stripPrefixes = (s: string): string => {
      let cleaned = s
        .replace(/^(centre\s+régional\s+de\s+|centre\s+universitaire\s+de\s+|centre\s+de\s+|centre\s+|ufc\s+|cufc\s+)/i, '')
        .replace(/^(مركز\s+جامعي\s+|مركز\s+|جامعة\s+التكوين\s+المتواصل\s+مركز\s+|جامعة\s+التكوين\s+المتواصل\s+|فرع\s+)/, '')
        .trim();
      return cleaned;
    };

    const coreRaw = stripPrefixes(rawStr);
    const coreNameFr = stripPrefixes(centerNameFr);
    const coreNameAr = stripPrefixes(centerNameAr);

    if (
      coreRaw &&
      (coreRaw === coreNameFr ||
        coreRaw.includes(coreNameFr) ||
        coreNameFr.includes(coreRaw) ||
        coreRaw === coreNameAr ||
        coreRaw.includes(coreNameAr) ||
        coreNameAr.includes(coreRaw))
    ) {
      return true;
    }

    return false;
  }

  /**
   * Resolves DegreeLevel (L3 or M2) from varied Excel textual inputs.
   */
  parseDegreeLevel(val: any, defaultLevel: DegreeLevel = DegreeLevel.L3): DegreeLevel {
    if (!val) return defaultLevel;
    const str = String(val).toUpperCase().trim();
    if (
      str.includes('M2') ||
      str.includes('MASTER') ||
      str === 'M' ||
      str.includes('ماستر') ||
      str.includes('ماجستير')
    ) {
      return DegreeLevel.M2;
    }
    return DegreeLevel.L3;
  }

  /**
   * Cleans alphanumeric identifiers like matricules and NINs.
   */
  cleanId(val: any): string {
    if (val === null || val === undefined) return '';
    return String(val)
      .trim()
      .replace(/^[-_\s]+|[-_\s]+$/g, '');
  }

  /**
   * Parses varied Excel birth date representations (Date object, Excel serial number, strings).
   */
  parseBirthDate(val: any): Date | null {
    if (!val) return null;
    if (val instanceof Date && !isNaN(val.getTime())) {
      return val;
    }
    if (typeof val === 'number') {
      const excelEpoch = new Date(Date.UTC(1899, 11, 30));
      const jsDate = new Date(excelEpoch.getTime() + val * 86400000);
      return isNaN(jsDate.getTime()) ? null : jsDate;
    }
    if (typeof val === 'string') {
      const s = val.trim();
      if (!s) return null;
      const ddmmyyyy = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
      if (ddmmyyyy) {
        const d = parseInt(ddmmyyyy[1], 10);
        const m = parseInt(ddmmyyyy[2], 10) - 1;
        const y = parseInt(ddmmyyyy[3], 10);
        const date = new Date(Date.UTC(y, m, d, 12, 0, 0));
        return isNaN(date.getTime()) ? null : date;
      }
      const parsed = new Date(s);
      return isNaN(parsed.getTime()) ? null : parsed;
    }
    return null;
  }

  /**
   * Parses and imports student cohort rows from the Ministry's national Excel export.
   * Strictly filters rows so only those matching the operator's assigned center and level are imported.
   */
  async importCohortFromExcel(
    centerId: number,
    academicYearId: number,
    fileBuffer: Buffer,
    userId: number,
    userRole?: Role,
    targetLevel?: DegreeLevel,
  ): Promise<CohortImportResult> {
    // 1. Fetch operator's assigned Center entity
    const center = await this.prisma.center.findUnique({
      where: { id: centerId },
    });
    if (!center) {
      throw new BadRequestException(`Centre régional introuvable (ID: ${centerId}).`);
    }

    // 2. Verify Academic Year existence and active status
    const academicYear = await this.prisma.academicYear.findUnique({
      where: { id: academicYearId },
    });
    if (!academicYear) {
      throw new BadRequestException(
        `Année universitaire introuvable (ID: ${academicYearId}).`,
      );
    }
    assertCampaignMutable(academicYear, `l'import de cohorte (campagne ${academicYear.label})`);

    // 3. Strict degree level role authorization check
    if (userRole === Role.CENTER_LICENCE && targetLevel && targetLevel !== DegreeLevel.L3) {
      throw new ForbiddenException(
        "Accès refusé : votre profil est strictement limité aux cohortes du cycle Licence (L3). Vous ne pouvez pas importer une cohorte Master (M2).",
      );
    }
    if (userRole === Role.CENTER_MASTER && targetLevel && targetLevel !== DegreeLevel.M2) {
      throw new ForbiddenException(
        "Accès refusé : votre profil est strictement limité aux cohortes du cycle Master (M2). Vous ne pouvez pas importer une cohorte Licence (L3).",
      );
    }

    // 4. Resolve the mandatory expected degree level for this operator / center
    let expectedLevel: DegreeLevel | null = null;
    if (userRole === Role.CENTER_LICENCE) {
      expectedLevel = DegreeLevel.L3;
    } else if (userRole === Role.CENTER_MASTER) {
      expectedLevel = DegreeLevel.M2;
    } else if (targetLevel) {
      expectedLevel = targetLevel;
    } else if (center.level) {
      expectedLevel = center.level;
    }

    // 5. Parse Excel Workbook
    let workbook: xlsx.WorkBook;
    try {
      workbook = xlsx.read(fileBuffer, { type: 'buffer', cellDates: true });
    } catch (err: any) {
      throw new BadRequestException(
        `Impossible de lire le fichier Excel : ${err?.message || 'format invalide'}`,
      );
    }

    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new BadRequestException('Le classeur Excel ne contient aucune feuille.');
    }

    const worksheet = workbook.Sheets[firstSheetName];

    // 6. Fetch active dynamic Excel column mappings from the database
    const dynamicMappings = await this.prisma.excelColumnMapping.findMany({
      orderBy: { id: 'asc' },
    });

    const headerByField = new Map<string, string>();
    for (const m of dynamicMappings) {
      headerByField.set(m.dbField, m.excelHeader);
    }

    // Detect header row intelligently
    const matrix: any[][] = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: null });
    let headerRowIndex = 0;
    const keyIndicators =
      dynamicMappings.length > 0
        ? dynamicMappings.map((m) => m.excelHeader.trim().toLowerCase())
        : ['matricul', 'matricule', 'nin', 'mat. bac', 'nom', 'اللقب', 'الاسم', 'الإسم', 'specialité'];

    for (let r = 0; r < Math.min(15, matrix.length); r++) {
      const row = matrix[r];
      if (!Array.isArray(row)) continue;
      const rowStrings = row.map((cell) => String(cell || '').trim().toLowerCase());
      const matches = keyIndicators.filter((k) =>
        rowStrings.some((cell) => cell === k || cell.includes(k)),
      );
      if (matches.length >= 2) {
        headerRowIndex = r;
        break;
      }
    }

    const rawRows: any[] = xlsx.utils.sheet_to_json(worksheet, {
      range: headerRowIndex,
      defval: null,
    });

    if (!rawRows || rawRows.length === 0) {
      throw new BadRequestException('La feuille Excel est vide ou ne contient aucune donnée.');
    }

    // Extract detected column headers from worksheet
    const detectedHeaders = new Set<string>();
    if (Array.isArray(matrix[headerRowIndex])) {
      for (const cell of matrix[headerRowIndex]) {
        if (cell !== null && cell !== undefined) {
          const s = String(cell).trim().toLowerCase();
          if (s) detectedHeaders.add(s);
        }
      }
    }
    if (rawRows.length > 0) {
      for (const k of Object.keys(rawRows[0])) {
        const s = String(k).trim().toLowerCase();
        if (s && !s.startsWith('__empty')) {
          detectedHeaders.add(s);
        }
      }
    }

    // Validate uploaded file's headers against required dynamic mappings
    const requiredMappings = dynamicMappings.filter((m) => m.isRequired);
    const missingRequiredHeaders = requiredMappings
      .filter((m) => {
        const expected = m.excelHeader.trim().toLowerCase();
        return !Array.from(detectedHeaders).some((dh) => {
          return dh === expected || dh.replace(/\s+/g, ' ') === expected.replace(/\s+/g, ' ');
        });
      })
      .map((m) => m.excelHeader);

    if (missingRequiredHeaders.length > 0) {
      throw new BadRequestException(
        `Le fichier Excel importé ne contient pas les colonnes obligatoires suivantes : ${missingRequiredHeaders
          .map((h) => `"${h}"`)
          .join(', ')}. Veuillez vérifier le format de votre fichier ou ajuster la configuration d'importation dans la console centrale.`,
      );
    }

    // Helpers to extract field values
    const getField = (row: any, ...candidates: string[]): any => {
      for (const key of candidates) {
        if (row[key] !== undefined && row[key] !== null) {
          return row[key];
        }
      }
      for (const rowKey of Object.keys(row)) {
        const normKey = rowKey.trim().toLowerCase();
        for (const candidate of candidates) {
          if (normKey === candidate.trim().toLowerCase()) {
            return row[rowKey];
          }
        }
      }
      return null;
    };

    const getFieldValue = (row: any, dbField: string, ...fallbackCandidates: string[]): any => {
      const configuredHeader = headerByField.get(dbField);
      const candidates: string[] = [];
      if (configuredHeader) {
        candidates.push(configuredHeader);
      }
      for (const cand of fallbackCandidates) {
        if (!candidates.includes(cand)) {
          candidates.push(cand);
        }
      }
      return getField(row, ...candidates);
    };

    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const errors: { row: number; matricule?: string; reason: string }[] = [];

    // 7. Create an ImportBatch record anchoring this cohort import to the Center Vault
    const importBatch = await (this.prisma as any).importBatch?.create({
      data: {
        centerId,
        academicYearId,
        level: expectedLevel || DegreeLevel.L3,
        filename: 'cohort_import.xlsx',
        totalRows: rawRows.length,
        importedCount: 0,
        updatedCount: 0,
        skippedCount: 0,
        uploadedById: userId,
      },
    }).catch((err: any) => {
      this.logger.warn(`Could not create ImportBatch record: ${err?.message}`);
      return null;
    });

    // 8. Iterate through Excel rows with strict row filtering
    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i];
      const rowNum = headerRowIndex + i + 2;

      // Extract official student matricule
      const matriculeHeader = headerByField.get('matricule') || 'matricul';
      const matricule = this.cleanId(
        getFieldValue(
          row,
          'matricule',
          'matricul',
          'matricule',
          'Matricule',
          'MATRICULE',
          'رقم التسجيل',
          'رقم القيد',
          'الماتريكول',
          'registration_number',
        ),
      );

      if (!matricule) {
        skippedCount++;
        errors.push({
          row: rowNum,
          reason: `Colonne '${matriculeHeader}' manquante ou vide.`,
        });
        continue;
      }

      // -------------------------------------------------------------
      // STRICT FILTER 1: Center Validation (National Excel Filtering)
      // -------------------------------------------------------------
      const rawCentre = getFieldValue(
        row,
        'center',
        'centre',
        'Centre',
        'Structure',
        'center',
        'المركز',
        'مركز',
        'المركز الجامعي',
      );

      // If the row specifies a center column, strictly validate it against the operator's center
      if (rawCentre !== null && rawCentre !== undefined && String(rawCentre).trim() !== '') {
        const matchesCurrentCenter = this.matchesCenter(rawCentre, center);
        if (!matchesCurrentCenter) {
          // Row belongs to a different regional center; skip safely
          skippedCount++;
          continue;
        }
      } else if (userRole === Role.CENTER_LICENCE || userRole === Role.CENTER_MASTER) {
        // If center is absent on row but operator is a regional center operator,
        // we only skip if the file explicitly had a center header that this row left empty
        if (headerByField.has('center') && detectedHeaders.has(headerByField.get('center')!.toLowerCase())) {
          skippedCount++;
          continue;
        }
      }

      // -------------------------------------------------------------
      // STRICT FILTER 2: Degree Level Validation (L3 vs M2 Filtering)
      // -------------------------------------------------------------
      const rawLevel = getFieldValue(
        row,
        'level',
        'Code niveau',
        'level',
        'Code Niveau',
        'Cycle',
        'Libellé cycle',
        'Niveau',
        'الطور',
        'المستوى',
      );
      const level = this.parseDegreeLevel(rawLevel, expectedLevel || DegreeLevel.L3);

      // If operator has a strict expected level (e.g., L3 or M2), discard other levels
      if (expectedLevel && level !== expectedLevel) {
        skippedCount++;
        continue;
      }

      // -------------------------------------------------------------
      // Construct and Upsert Student Record (Matched Rows Only)
      // -------------------------------------------------------------
      const nin = this.cleanId(
        getFieldValue(row, 'nin', ' NIN', 'NIN', 'nin', 'الرقم التعريفي الوطني'),
      ) || null;
      const matBac = this.cleanId(
        getFieldValue(row, 'matBac', 'Mat. BAC', 'matBac', 'Mat BAC', 'Mat.BAC', 'رقم البكالوريا'),
      );
      const rawBacYear = getFieldValue(
        row,
        'bacYear',
        'Année du bac',
        'bacYear',
        'Annee du bac',
        'Année Bac',
        'سنة البكالوريا',
      );
      const bacYear = parseInt(String(rawBacYear || '0'), 10) || 2000;

      const lastNameFr = String(getFieldValue(row, 'lastNameFr', 'Nom', 'lastNameFr') || '').trim();
      const firstNameFr = String(getFieldValue(row, 'firstNameFr', 'Prénom', 'firstNameFr', 'Prenom') || '').trim();
      const lastNameAr = String(getFieldValue(row, 'lastNameAr', 'اللقب', 'lastNameAr') || '').trim();
      const firstNameAr = String(getFieldValue(row, 'firstNameAr', 'الإسم', 'firstNameAr', 'الاسم') || '').trim();

      const dob = this.parseBirthDate(
        getFieldValue(row, 'dob', 'Date de naiss.', 'dob', 'Date de naissance', 'تاريخ الميلاد'),
      );

      const rawSpecialty = getFieldValue(
        row,
        'specialty',
        'specialité',
        'specialite',
        'specialty',
        'التخصص',
      );
      const specialty = rawSpecialty ? String(rawSpecialty).trim() : 'Non spécifié';

      const rawDomainAr = getFieldValue(row, 'domainAr', 'الفرع', 'domainAr', 'الفرع الأكاديمي');
      const domainAr = rawDomainAr ? String(rawDomainAr).trim() : null;

      // 3-Tier Baccalaureate Triage
      let bacMethod: BacMethod;
      let bacStatus: BacStatus;

      if (bacYear >= 2008) {
        bacMethod = BacMethod.PROGRES;
        bacStatus = BacStatus.VERIFIED;
      } else if (bacYear >= 1992) {
        bacMethod = BacMethod.ONEC;
        bacStatus = BacStatus.PENDING;
      } else {
        bacMethod = BacMethod.VISUAL;
        bacStatus = BacStatus.MANUAL_REVIEW;
      }

      try {
        const existingStudent = await this.prisma.student.findUnique({
          where: {
            matricule_academicYearId_level: {
              matricule,
              academicYearId,
              level,
            },
          },
        });

        if (existingStudent) {
          // Strict center ownership check on existing record
          if (
            (userRole === Role.CENTER_LICENCE || userRole === Role.CENTER_MASTER) &&
            existingStudent.centerId !== centerId
          ) {
            throw new ForbiddenException(
              `Accès refusé : l'étudiant matricule ${matricule} est déjà enregistré sous un autre centre régional (ID: ${existingStudent.centerId}).`,
            );
          }

          // Strict degree isolation check on existing record
          if (userRole === Role.CENTER_LICENCE && existingStudent.level !== DegreeLevel.L3) {
            throw new ForbiddenException(
              `Accès refusé : l'étudiant matricule ${matricule} est un dossier Master (M2). Un opérateur Licence ne peut pas modifier ce dossier.`,
            );
          }
          if (userRole === Role.CENTER_MASTER && existingStudent.level !== DegreeLevel.M2) {
            throw new ForbiddenException(
              `Accès refusé : l'étudiant matricule ${matricule} est un dossier Licence (L3). Un opérateur Master ne peut pas modifier ce dossier.`,
            );
          }

          await this.prisma.student.update({
            where: { id: existingStudent.id },
            data: {
              nin,
              matBac,
              bacYear,
              lastNameFr,
              firstNameFr,
              lastNameAr,
              firstNameAr,
              dob,
              specialty,
              domainAr,
              centerId,
              uploadedById: userId,
              importBatchId: importBatch?.id || existingStudent.importBatchId,
              bacMethod,
              bacStatus,
            },
          });
          updatedCount++;
        } else {
          await this.prisma.student.create({
            data: {
              matricule,
              nin,
              matBac,
              bacYear,
              lastNameFr,
              firstNameFr,
              lastNameAr,
              firstNameAr,
              dob,
              level,
              specialty,
              domainAr,
              academicYearId,
              centerId,
              uploadedById: userId,
              importBatchId: importBatch?.id || null,
              bacMethod,
              bacStatus,
              completenessStatus: CompletenessStatus.RED,
              validationStatus: ValidationStatus.NOT_READY,
            },
          });
          importedCount++;
        }
      } catch (err: any) {
        if (err instanceof ForbiddenException) {
          throw err;
        }
        this.logger.error(`Error saving student ${matricule} at row ${rowNum}: ${err.message}`);
        skippedCount++;
        errors.push({
          row: rowNum,
          matricule,
          reason: err.message || 'Erreur lors de la sauvegarde.',
        });
      }
    }

    // 9. Update ImportBatch statistics
    if (importBatch) {
      await (this.prisma as any).importBatch?.update({
        where: { id: importBatch.id },
        data: {
          importedCount,
          updatedCount,
          skippedCount,
        },
      }).catch((err: any) => {
        this.logger.warn(`Could not update ImportBatch counts: ${err?.message}`);
      });
    }

    // 10. Audit Logging
    await this.prisma.auditLog.create({
      data: {
        userId,
        centerId,
        action: 'COHORT_IMPORTED',
        entityType: 'Student',
        entityId: `center_${centerId}_year_${academicYearId}`,
        metadata: {
          batchId: importBatch?.id || null,
          totalRows: rawRows.length,
          importedCount,
          updatedCount,
          skippedCount,
          role: userRole,
          targetLevel:
            expectedLevel ||
            (userRole === Role.CENTER_LICENCE
              ? 'L3'
              : userRole === Role.CENTER_MASTER
              ? 'M2'
              : 'ALL'),
          errorSummary: errors.slice(0, 10),
        },
      },
    });

    return {
      totalRows: rawRows.length,
      importedCount,
      updatedCount,
      skippedCount,
      errors,
    };
  }
}
