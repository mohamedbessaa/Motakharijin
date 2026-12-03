import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  BacMethod,
  BacStatus,
  CompletenessStatus,
  DegreeLevel,
  ValidationStatus,
  Center,
  YearStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import * as xlsx from 'xlsx';

export interface ImportErrorDetail {
  row: number;
  matricule?: string;
  center?: string;
  reason: string;
}

export interface NationalCohortImportResult {
  totalRows: number;
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  batchId?: string;
  errors: ImportErrorDetail[];
}

export type SupplementaryRowStatus = 'NEW' | 'ALREADY_EXISTS' | 'PROBABLE_DUPLICATE' | 'DUPLICATE_IN_FILE';

export interface SupplementaryRow {
  row: number;
  matricule: string;
  nin: string | null;
  lastNameFr: string;
  firstNameFr: string;
  lastNameAr: string;
  firstNameAr: string;
  level: DegreeLevel;
  specialty: string;
  center: string;
  status: SupplementaryRowStatus;
  reason?: string;
  existing?: {
    id: number;
    matricule: string;
    level: DegreeLevel;
    lastNameFr: string;
    firstNameFr: string;
    center: string;
    validationStatus: string;
  };
}

export interface SupplementaryImportResult {
  mode: 'PREVIEW' | 'COMMITTED';
  totalRows: number;
  newCount: number;
  insertedCount: number;
  alreadyExistingCount: number;
  probableDuplicateCount: number;
  duplicateInFileCount: number;
  errorCount: number;
  batchId?: string;
  newStudents: SupplementaryRow[];
  alreadyExisting: SupplementaryRow[];
  probableDuplicates: SupplementaryRow[];
  duplicatesInFile: SupplementaryRow[];
  errors: ImportErrorDetail[];
}

interface ParsedStudentRow {
  rowNum: number;
  matricule: string;
  nin: string | null;
  matBac: string;
  bacYear: number;
  lastNameFr: string;
  firstNameFr: string;
  lastNameAr: string;
  firstNameAr: string;
  dob: Date | null;
  level: DegreeLevel;
  specialty: string;
  domainAr: string | null;
  centerId: number;
  centerLabel: string;
  bacMethod: BacMethod;
  bacStatus: BacStatus;
}

@Injectable()
export class ExcelService {
  private readonly logger = new Logger(ExcelService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Normalizes a text string by lowercasing, removing diacritics / accents,
   * trimming, and consolidating multiple whitespace characters.
   */
  private normalizeString(str: string): string {
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[-_]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Strips administrative institutional prefixes in French and Arabic.
   */
  private stripCenterPrefixes(str: string): string {
    let s = str.toLowerCase();
    // French prefixes
    s = s.replace(
      /^(centre\s+regional\s+de\s+|centre\s+universitaire\s+de\s+|centre\s+de\s+|centre\s+|cufc\s+de\s+|cufc\s+|ufc\s+de\s+|ufc\s+)/i,
      '',
    );
    // Arabic prefixes
    s = s.replace(
      /^(مركز\s+جامعي\s+|مركز\s+|جامعة\s+التكوين\s+المتواصل\s+مركز\s+|جامعة\s+التكوين\s+المتواصل\s+|فرع\s+)/,
      '',
    );
    return this.normalizeString(s);
  }

  /**
   * Resolves an Excel row's raw centre cell value against the active Center records in the database.
   * Matches by ID, code, nameFr, nameAr, prefix-stripped names, or fuzzy inclusion.
   */
  resolveCenter(rawCentre: any, centers: Center[]): Center | null {
    if (rawCentre === null || rawCentre === undefined) return null;
    const rawStr = String(rawCentre).trim();
    if (!rawStr) return null;

    // 1. Direct ID match if numeric
    const numericId = Number(rawStr);
    if (!isNaN(numericId) && numericId > 0) {
      const match = centers.find((c) => c.id === numericId);
      if (match) return match;
    }

    const normRaw = this.normalizeString(rawStr);
    const coreRaw = this.stripCenterPrefixes(rawStr);

    for (const center of centers) {
      const normCode = this.normalizeString(center.code);
      const normNameFr = this.normalizeString(center.nameFr);
      const normNameAr = this.normalizeString(center.nameAr);
      const coreFr = this.stripCenterPrefixes(center.nameFr);
      const coreAr = this.stripCenterPrefixes(center.nameAr);

      // Exact normalized code match (e.g., "BEJAIA", "ALGER_EST", "06", etc.)
      if (normRaw === normCode) return center;

      // Exact name matches
      if (normRaw === normNameFr || normRaw === normNameAr) return center;

      // Core stripped matches
      if (coreRaw && (coreRaw === coreFr || coreRaw === coreAr)) return center;

      // Inclusion checks (e.g. "Béjaïa Centre" contains "bejaia" or raw "centre bejaia" contains "bejaia")
      if (coreRaw && coreFr && (coreFr.includes(coreRaw) || coreRaw.includes(coreFr))) {
        return center;
      }
      if (coreRaw && coreAr && (coreAr.includes(coreRaw) || coreRaw.includes(coreAr))) {
        return center;
      }
      if (coreRaw && normCode && (normCode.includes(coreRaw) || coreRaw.includes(normCode))) {
        return center;
      }
    }

    return null;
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
   * National Master Import with Dynamic Center Routing, Baccalaureate Matricule Upsert,
   * and 500-row batching for memory and database optimization.
   */
  /**
   * Reads and validates a national Excel file (shared by the national import and the
   * supplementary import): resolves the active campaign, routes rows to centers,
   * parses identities / bac triage. Writes nothing to the database.
   */
  private async parseNationalWorkbook(
    fileBuffer: Buffer,
    academicYearId?: number,
    targetLevel?: DegreeLevel,
    fallbackCenterId?: number,
  ): Promise<{
    targetYearId: number;
    totalRows: number;
    validStudents: ParsedStudentRow[];
    errors: ImportErrorDetail[];
    skippedCount: number;
  }> {
    // 1. Fetch active Academic Year
    let targetYearId = academicYearId;
    if (!targetYearId) {
      const activeYear = await this.prisma.academicYear.findFirst({
        where: { isCurrent: true, status: YearStatus.ACTIVE },
      });
      if (!activeYear) {
        throw new BadRequestException(
          'Aucune année universitaire active configurée dans le système.',
        );
      }
      targetYearId = activeYear.id;
    }

    const academicYear = await this.prisma.academicYear.findUnique({
      where: { id: targetYearId },
    });
    if (!academicYear) {
      throw new BadRequestException(
        `Année universitaire introuvable (ID: ${targetYearId}).`,
      );
    }
    if (!academicYear.isCurrent || academicYear.status !== YearStatus.ACTIVE) {
      throw new BadRequestException(
        `Impossible d'importer une cohorte dans une campagne inactive ou archivée (${academicYear.label}, statut: ${academicYear.status}).`,
      );
    }

    // 2. Pre-cache all active centers for high-speed dynamic routing
    const allCenters = await this.prisma.center.findMany({
      where: { isActive: true },
    });
    if (allCenters.length === 0) {
      throw new BadRequestException(
        'Aucun centre régional actif trouvé dans la base de données.',
      );
    }

    // 3. Read Excel workbook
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

    // 4. Fetch dynamic Excel column mappings from database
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
        : ['matricul', 'matricule', 'nin', 'mat. bac', 'nom', 'اللقب', 'الاسم', 'centre', 'specialité'];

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
      throw new BadRequestException('La feuille Excel est vide ou ne contient aucune ligne de données.');
    }

    // Extract detected column headers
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

    // Validate required headers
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
        `Le fichier Excel national ne contient pas les colonnes obligatoires suivantes : ${missingRequiredHeaders
          .map((h) => `"${h}"`)
          .join(', ')}. Veuillez vérifier le format du fichier ou ajuster la configuration des colonnes.`,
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

    const errors: ImportErrorDetail[] = [];
    const validStudents: ParsedStudentRow[] = [];
    let skippedCount = 0;

    // 6. Iterate through Excel rows & parse data
    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i];
      const rowNum = headerRowIndex + i + 2;

      // Extract official student matricule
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
          reason: "Matricule étudiant manquant ou vide sur cette ligne.",
        });
        continue;
      }

      // -------------------------------------------------------------
      // DYNAMIC CENTER ROUTING: Extract identifier & resolve Center
      // -------------------------------------------------------------
      const rawCentre = getFieldValue(
        row,
        'center',
        'centre',
        'Centre',
        'Structure',
        'code centre',
        'Code Centre',
        'nom centre',
        'Nom du Centre',
        'المركز',
        'مركز',
        'المركز الجامعي',
        'رمز المركز',
      );

      let resolvedCenter = this.resolveCenter(rawCentre, allCenters);

      // If no center found on row, check fallbackCenterId
      if (!resolvedCenter && fallbackCenterId) {
        resolvedCenter = allCenters.find((c) => c.id === fallbackCenterId) || null;
      }

      if (!resolvedCenter) {
        skippedCount++;
        errors.push({
          row: rowNum,
          matricule,
          center: rawCentre ? String(rawCentre) : 'Non renseigné',
          reason: `Centre régional introuvable ou non reconnu : "${rawCentre || 'Vide'}". Aucun centre actif correspondant dans la base de données.`,
        });
        continue;
      }

      // -------------------------------------------------------------
      // DEGREE LEVEL: Resolve L3 vs M2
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
      const level = this.parseDegreeLevel(rawLevel, targetLevel || DegreeLevel.L3);

      if (targetLevel && level !== targetLevel) {
        skippedCount++;
        errors.push({
          row: rowNum,
          matricule,
          center: resolvedCenter.nameFr,
          reason: `Cycle d'études non conforme au filtre sélectionné (${level} au lieu de ${targetLevel}).`,
        });
        continue;
      }

      // -------------------------------------------------------------
      // Extract Student Demographic Fields
      // -------------------------------------------------------------
      const nin =
        this.cleanId(
          getFieldValue(row, 'nin', ' NIN', 'NIN', 'nin', 'الرقم التعريفي الوطني'),
        ) || null;

      const matBac = this.cleanId(
        getFieldValue(
          row,
          'matBac',
          'Mat. BAC',
          'matBac',
          'Mat BAC',
          'Mat.BAC',
          'رقم البكالوريا',
        ),
      ) || matricule;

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

      const lastNameFr = String(
        getFieldValue(row, 'lastNameFr', 'Nom', 'lastNameFr') || '',
      ).trim();
      const firstNameFr = String(
        getFieldValue(row, 'firstNameFr', 'Prénom', 'firstNameFr', 'Prenom') || '',
      ).trim();
      const lastNameAr = String(
        getFieldValue(row, 'lastNameAr', 'اللقب', 'lastNameAr') || '',
      ).trim();
      const firstNameAr = String(
        getFieldValue(row, 'firstNameAr', 'الإسم', 'firstNameAr', 'الاسم') || '',
      ).trim();

      const dob = this.parseBirthDate(
        getFieldValue(
          row,
          'dob',
          'Date de naiss.',
          'dob',
          'Date de naissance',
          'تاريخ الميلاد',
        ),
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

      const rawDomainAr = getFieldValue(
        row,
        'domainAr',
        'الفرع',
        'domainAr',
        'الفرع الأكاديمي',
      );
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

      validStudents.push({
        rowNum,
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
        centerId: resolvedCenter.id,
        centerLabel: resolvedCenter.nameFr,
        bacMethod,
        bacStatus,
      });
    }

    return {
      targetYearId: targetYearId as number,
      totalRows: rawRows.length,
      validStudents,
      errors,
      skippedCount,
    };
  }

  async importNationalCohort(
    fileBuffer: Buffer,
    userId: number,
    academicYearId?: number,
    targetLevel?: DegreeLevel,
    fallbackCenterId?: number,
  ): Promise<NationalCohortImportResult> {
    const parsed = await this.parseNationalWorkbook(fileBuffer, academicYearId, targetLevel, fallbackCenterId);
    const targetYearId = parsed.targetYearId;
    const validStudents = parsed.validStudents;
    const errors = parsed.errors;
    let skippedCount = parsed.skippedCount;
    const rawRows = { length: parsed.totalRows };

    // 5. Create an ImportBatch audit record
    const importBatch = await (this.prisma as any).importBatch?.create({
      data: {
        centerId: fallbackCenterId || null,
        academicYearId: targetYearId,
        level: targetLevel || null,
        filename: 'national_cohort_import.xlsx',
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

    // -------------------------------------------------------------
    // PERFORMANCE BATCHING & UPSERT INGESTION (Batches of 500 rows)
    // -------------------------------------------------------------
    const BATCH_SIZE = 500;
    let importedCount = 0;
    let updatedCount = 0;

    for (let b = 0; b < validStudents.length; b += BATCH_SIZE) {
      const batch = validStudents.slice(b, b + BATCH_SIZE);
      const batchMatricules = batch.map((s) => s.matricule);

      // Check existing students in this batch for accurate count statistics
      const existingInBatch = await this.prisma.student.findMany({
        where: {
          matricule: { in: batchMatricules },
          academicYearId: targetYearId,
        },
        select: { matricule: true, level: true },
      });
      const existingKeySet = new Set(
        existingInBatch.map((e) => `${e.matricule}_${e.level}`),
      );

      // Attempt high-speed transactional batch execution
      try {
        await this.prisma.$transaction(
          batch.map((item) =>
            this.prisma.student.upsert({
              where: {
                matricule_academicYearId_level: {
                  matricule: item.matricule,
                  academicYearId: targetYearId,
                  level: item.level,
                },
              },
              update: {
                nin: item.nin,
                matBac: item.matBac,
                bacYear: item.bacYear,
                lastNameFr: item.lastNameFr,
                firstNameFr: item.firstNameFr,
                lastNameAr: item.lastNameAr,
                firstNameAr: item.firstNameAr,
                dob: item.dob,
                specialty: item.specialty,
                domainAr: item.domainAr,
                centerId: item.centerId,
                uploadedById: userId,
                importBatchId: importBatch?.id || undefined,
                bacMethod: item.bacMethod,
                bacStatus: item.bacStatus,
              },
              create: {
                matricule: item.matricule,
                nin: item.nin,
                matBac: item.matBac,
                bacYear: item.bacYear,
                lastNameFr: item.lastNameFr,
                firstNameFr: item.firstNameFr,
                lastNameAr: item.lastNameAr,
                firstNameAr: item.firstNameAr,
                dob: item.dob,
                level: item.level,
                specialty: item.specialty,
                domainAr: item.domainAr,
                academicYearId: targetYearId,
                centerId: item.centerId,
                uploadedById: userId,
                importBatchId: importBatch?.id || null,
                bacMethod: item.bacMethod,
                bacStatus: item.bacStatus,
                completenessStatus: CompletenessStatus.RED,
                validationStatus: ValidationStatus.NOT_READY,
              },
            }),
          ),
        );

        // Update counts
        for (const item of batch) {
          if (existingKeySet.has(`${item.matricule}_${item.level}`)) {
            updatedCount++;
          } else {
            importedCount++;
          }
        }
      } catch (batchErr: any) {
        this.logger.warn(
          `Batch transaction failed, falling back to sequential execution for batch rows: ${batchErr?.message}`,
        );

        // Fallback: Individual upserts so a single error does not reject the entire 500-row batch
        for (const item of batch) {
          try {
            const isExisting = existingKeySet.has(`${item.matricule}_${item.level}`);
            await this.prisma.student.upsert({
              where: {
                matricule_academicYearId_level: {
                  matricule: item.matricule,
                  academicYearId: targetYearId,
                  level: item.level,
                },
              },
              update: {
                nin: item.nin,
                matBac: item.matBac,
                bacYear: item.bacYear,
                lastNameFr: item.lastNameFr,
                firstNameFr: item.firstNameFr,
                lastNameAr: item.lastNameAr,
                firstNameAr: item.firstNameAr,
                dob: item.dob,
                specialty: item.specialty,
                domainAr: item.domainAr,
                centerId: item.centerId,
                uploadedById: userId,
                importBatchId: importBatch?.id || undefined,
                bacMethod: item.bacMethod,
                bacStatus: item.bacStatus,
              },
              create: {
                matricule: item.matricule,
                nin: item.nin,
                matBac: item.matBac,
                bacYear: item.bacYear,
                lastNameFr: item.lastNameFr,
                firstNameFr: item.firstNameFr,
                lastNameAr: item.lastNameAr,
                firstNameAr: item.firstNameAr,
                dob: item.dob,
                level: item.level,
                specialty: item.specialty,
                domainAr: item.domainAr,
                academicYearId: targetYearId,
                centerId: item.centerId,
                uploadedById: userId,
                importBatchId: importBatch?.id || null,
                bacMethod: item.bacMethod,
                bacStatus: item.bacStatus,
                completenessStatus: CompletenessStatus.RED,
                validationStatus: ValidationStatus.NOT_READY,
              },
            });

            if (isExisting) {
              updatedCount++;
            } else {
              importedCount++;
            }
          } catch (rowErr: any) {
            skippedCount++;
            errors.push({
              row: item.rowNum,
              matricule: item.matricule,
              center: item.centerLabel,
              reason: `Erreur d'enregistrement : ${rowErr.message || 'Contrainte non respectée.'}`,
            });
          }
        }
      }
    }

    // 7. Update ImportBatch statistics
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

    // 8. Audit Logging
    await this.prisma.auditLog.create({
      data: {
        userId,
        centerId: fallbackCenterId || null,
        action: 'NATIONAL_COHORT_IMPORTED',
        entityType: 'Student',
        entityId: `academic_year_${targetYearId}`,
        metadata: {
          batchId: importBatch?.id || null,
          totalRows: rawRows.length,
          importedCount,
          updatedCount,
          skippedCount,
          errorCount: errors.length,
          errorSummary: errors.slice(0, 20),
        } as any,
      },
    });

    return {
      totalRows: rawRows.length,
      importedCount,
      updatedCount,
      skippedCount,
      batchId: importBatch?.id,
      errors,
    };
  }

  /**
   * SUPPLEMENTARY IMPORT ("Ajout complémentaire"): adds students that were missing from the
   * first national upload, WITHOUT ever modifying students that already exist.
   *
   * Each valid row of the file is classified:
   *  - DUPLICATE_IN_FILE   : same matricule+cycle (or same NIN) already seen earlier in this file
   *  - ALREADY_EXISTS      : same matricule + cycle already registered in this campaign (left untouched)
   *  - PROBABLE_DUPLICATE  : different matricule/cycle but SAME NIN as a student of this campaign
   *  - NEW                 : will be inserted
   * With commit=false nothing is written (preview). With commit=true only NEW rows are inserted
   * (createMany + skipDuplicates as a last safety net against concurrent inserts).
   */
  async importSupplementaryCohort(
    fileBuffer: Buffer,
    userId: number,
    commit: boolean,
    academicYearId?: number,
    targetLevel?: DegreeLevel,
    fallbackCenterId?: number,
  ): Promise<SupplementaryImportResult> {
    const parsed = await this.parseNationalWorkbook(fileBuffer, academicYearId, targetLevel, fallbackCenterId);
    const yearId = parsed.targetYearId;

    const toRow = (st: ParsedStudentRow, status: SupplementaryRowStatus, reason?: string): SupplementaryRow => ({
      row: st.rowNum,
      matricule: st.matricule,
      nin: st.nin,
      lastNameFr: st.lastNameFr,
      firstNameFr: st.firstNameFr,
      lastNameAr: st.lastNameAr,
      firstNameAr: st.firstNameAr,
      level: st.level,
      specialty: st.specialty,
      center: st.centerLabel,
      status,
      reason,
    });
    // Only real national IDs are compared (ignore empty / placeholder values)
    const usableNin = (nin: string | null) => (nin && nin.replace(/\D/g, '').length >= 8 ? nin.trim() : null);

    // 1. Duplicates inside the file itself (first occurrence wins)
    const seenKeys = new Map<string, number>();
    const seenNins = new Map<string, number>();
    const candidates: ParsedStudentRow[] = [];
    const duplicatesInFile: SupplementaryRow[] = [];
    for (const st of parsed.validStudents) {
      const key = `${st.matricule}_${st.level}`;
      const nin = usableNin(st.nin);
      if (seenKeys.has(key)) {
        duplicatesInFile.push(toRow(st, 'DUPLICATE_IN_FILE', `Matricule déjà présent à la ligne ${seenKeys.get(key)} du fichier.`));
        continue;
      }
      if (nin && seenNins.has(nin)) {
        duplicatesInFile.push(toRow(st, 'DUPLICATE_IN_FILE', `NIN déjà présent à la ligne ${seenNins.get(nin)} du fichier.`));
        continue;
      }
      seenKeys.set(key, st.rowNum);
      if (nin) seenNins.set(nin, st.rowNum);
      candidates.push(st);
    }

    // 2. Compare with the students already registered in this campaign
    const CHUNK = 1000;
    type ExistingStudent = {
      id: number;
      matricule: string;
      level: DegreeLevel;
      nin: string | null;
      lastNameFr: string;
      firstNameFr: string;
      validationStatus: ValidationStatus;
      center: { nameFr: string } | null;
    };
    const existingSelect = {
      id: true,
      matricule: true,
      level: true,
      nin: true,
      lastNameFr: true,
      firstNameFr: true,
      validationStatus: true,
      center: { select: { nameFr: true } },
    };

    const byKey = new Map<string, ExistingStudent>();
    const matricules = Array.from(new Set(candidates.map((c) => c.matricule)));
    for (let i = 0; i < matricules.length; i += CHUNK) {
      const found = (await this.prisma.student.findMany({
        where: { academicYearId: yearId, matricule: { in: matricules.slice(i, i + CHUNK) } },
        select: existingSelect,
      })) as ExistingStudent[];
      for (const e of found) byKey.set(`${e.matricule}_${e.level}`, e);
    }

    const byNin = new Map<string, ExistingStudent>();
    const nins = Array.from(
      new Set(candidates.map((c) => usableNin(c.nin)).filter((n): n is string => Boolean(n))),
    );
    for (let i = 0; i < nins.length; i += CHUNK) {
      const found = (await this.prisma.student.findMany({
        where: { academicYearId: yearId, nin: { in: nins.slice(i, i + CHUNK) } },
        select: existingSelect,
      })) as ExistingStudent[];
      for (const e of found) if (e.nin) byNin.set(e.nin.trim(), e);
    }

    const describe = (e: ExistingStudent) => ({
      id: e.id,
      matricule: e.matricule,
      level: e.level,
      lastNameFr: e.lastNameFr,
      firstNameFr: e.firstNameFr,
      center: e.center?.nameFr || '—',
      validationStatus: e.validationStatus,
    });

    const newOnes: ParsedStudentRow[] = [];
    const alreadyExisting: SupplementaryRow[] = [];
    const probableDuplicates: SupplementaryRow[] = [];
    for (const st of candidates) {
      const exact = byKey.get(`${st.matricule}_${st.level}`);
      if (exact) {
        alreadyExisting.push({
          ...toRow(st, 'ALREADY_EXISTS', 'Déjà inscrit dans cette campagne (non modifié).'),
          existing: describe(exact),
        });
        continue;
      }
      const nin = usableNin(st.nin);
      const sameNin = nin ? byNin.get(nin) : undefined;
      if (sameNin) {
        probableDuplicates.push({
          ...toRow(
            st,
            'PROBABLE_DUPLICATE',
            `Même NIN qu'un étudiant déjà inscrit (matricule ${sameNin.matricule}, ${sameNin.level}). Ligne ignorée.`,
          ),
          existing: describe(sameNin),
        });
        continue;
      }
      newOnes.push(st);
    }

    // 3. Commit: insert ONLY the new students
    let insertedCount = 0;
    let batchId: string | undefined;
    if (commit && newOnes.length > 0) {
      const importBatch = await (this.prisma as any).importBatch
        ?.create({
          data: {
            centerId: fallbackCenterId || null,
            academicYearId: yearId,
            level: targetLevel || null,
            filename: 'supplementary_cohort_import.xlsx',
            totalRows: parsed.totalRows,
            importedCount: 0,
            updatedCount: 0,
            skippedCount: 0,
            uploadedById: userId,
          },
        })
        .catch((err: any) => {
          this.logger.warn(`Could not create ImportBatch record: ${err?.message}`);
          return null;
        });
      batchId = importBatch?.id;

      for (let i = 0; i < newOnes.length; i += 500) {
        const chunk = newOnes.slice(i, i + 500);
        const res = await this.prisma.student.createMany({
          data: chunk.map((item) => ({
            matricule: item.matricule,
            nin: item.nin,
            matBac: item.matBac,
            bacYear: item.bacYear,
            lastNameFr: item.lastNameFr,
            firstNameFr: item.firstNameFr,
            lastNameAr: item.lastNameAr,
            firstNameAr: item.firstNameAr,
            dob: item.dob,
            level: item.level,
            specialty: item.specialty,
            domainAr: item.domainAr,
            academicYearId: yearId,
            centerId: item.centerId,
            uploadedById: userId,
            importBatchId: batchId || null,
            bacMethod: item.bacMethod,
            bacStatus: item.bacStatus,
            completenessStatus: CompletenessStatus.RED,
            validationStatus: ValidationStatus.NOT_READY,
          })),
          skipDuplicates: true,
        });
        insertedCount += res.count;
      }

      const skipped =
        parsed.skippedCount +
        duplicatesInFile.length +
        alreadyExisting.length +
        probableDuplicates.length +
        (newOnes.length - insertedCount);
      if (importBatch) {
        await (this.prisma as any).importBatch
          ?.update({
            where: { id: importBatch.id },
            data: { importedCount: insertedCount, updatedCount: 0, skippedCount: skipped },
          })
          .catch(() => {});
      }

      await this.prisma.auditLog.create({
        data: {
          userId,
          centerId: fallbackCenterId || null,
          action: 'SUPPLEMENTARY_COHORT_IMPORTED',
          entityType: 'Student',
          entityId: `academic_year_${yearId}`,
          metadata: {
            batchId: batchId || null,
            totalRows: parsed.totalRows,
            insertedCount,
            alreadyExistingCount: alreadyExisting.length,
            probableDuplicateCount: probableDuplicates.length,
            duplicateInFileCount: duplicatesInFile.length,
            errorCount: parsed.errors.length,
          } as any,
        },
      });
    }

    const LIST_CAP = 3000;
    return {
      mode: commit ? 'COMMITTED' : 'PREVIEW',
      totalRows: parsed.totalRows,
      newCount: newOnes.length,
      insertedCount,
      alreadyExistingCount: alreadyExisting.length,
      probableDuplicateCount: probableDuplicates.length,
      duplicateInFileCount: duplicatesInFile.length,
      errorCount: parsed.errors.length,
      batchId,
      newStudents: newOnes.slice(0, LIST_CAP).map((st) => toRow(st, 'NEW')),
      alreadyExisting: alreadyExisting.slice(0, LIST_CAP),
      probableDuplicates: probableDuplicates.slice(0, LIST_CAP),
      duplicatesInFile: duplicatesInFile.slice(0, LIST_CAP),
      errors: parsed.errors.slice(0, LIST_CAP),
    };
  }
}
