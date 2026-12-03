/**
 * MOTAKHARIJIN (المتخرجين) — FRONTEND DATA CONTRACTS
 * 100% synchronized with /api/prisma/schema.prisma and NestJS backend DTOs.
 */

export type Role =
  | 'CENTRAL_ADMIN'
  | 'CENTRAL_AUDITOR'
  | 'SUB_AUDITOR'
  | 'SUPER_OPERATOR'
  | 'CENTER_LICENCE'
  | 'CENTER_MASTER';

export const Role = {
  CENTRAL_ADMIN: 'CENTRAL_ADMIN',
  CENTRAL_AUDITOR: 'CENTRAL_AUDITOR',
  SUB_AUDITOR: 'SUB_AUDITOR',
  SUPER_OPERATOR: 'SUPER_OPERATOR',
  CENTER_LICENCE: 'CENTER_LICENCE',
  CENTER_MASTER: 'CENTER_MASTER',
} as const;

export type DegreeLevel = 'L3' | 'M2';

export type CompletenessStatus = 'GREEN' | 'GREY' | 'RED';

export type ValidationStatus =
  | 'NOT_READY'
  | 'PENDING_AUDIT'
  | 'VALIDATED'
  | 'REJECTED'
  | 'REVISION_REQUIRED';

export type BacMethod = 'PROGRES' | 'ONEC' | 'VISUAL';

export type BacStatus = 'PENDING' | 'VERIFIED' | 'MANUAL_REVIEW' | 'REJECTED';

export interface Center {
  id: number;
  code: string;
  nameFr: string;
  nameAr: string;
  level?: DegreeLevel | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  _count?: {
    students: number;
    imports?: number;
    users: number;
  };
  studentCount?: number;
  documentsCount?: number;
  importBatchCount?: number;
  operatorCount?: number;
  l3Count?: number;
  m2Count?: number;
}

export interface ImportBatch {
  id: string;
  centerId: number;
  academicYearId: number;
  level: DegreeLevel;
  filename: string;
  totalRows: number;
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  uploadedById?: number | null;
  createdAt: string;
  updatedAt: string;
  center?: Center;
}

export interface AuditorScope {
  id: number;
  userId: number;
  centerId: number;
  level: DegreeLevel;
  center?: Center;
  createdAt?: string;
  updatedAt?: string;
}

export interface User {
  id: number;
  username: string;
  email: string | null;
  fullName: string;
  role: Role;
  isActive: boolean;
  mustChangePassword?: boolean;
  centerId: number | null;
  lastLoginAt: string | null;
  lastActiveAt?: string | null;
  createdAt?: string;
  center?: Center | null;
  auditorScopes?: AuditorScope[];
  hotkeyValidate?: string;
  hotkeyReject?: string;
  hotkeySkip?: string;
  _count?: {
    auditLogs?: number;
    uploadedDocs?: number;
    auditedFiles?: number;
    uploadedStudents?: number;
    importBatches?: number;
    studentComments?: number;
    initiatedTransfers?: number;
    approvedTransfers?: number;
    activityLogs?: number;
  };
}

export interface UserAuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  ipAddress?: string | null;
  metadata?: any;
  createdAt: string;
}

export interface UserAuditLogsResponse {
  user: {
    id: number;
    username: string;
    fullName: string;
    email?: string | null;
    role: Role;
    isActive: boolean;
    createdAt?: string;
    lastLoginAt?: string | null;
    center?: Center | null;
  };
  activityCounts: {
    uploadedDocs: number;
    auditedFiles: number;
    uploadedStudents: number;
    importBatches: number;
    auditLogs: number;
    studentComments: number;
    initiatedTransfers: number;
    approvedTransfers: number;
    activityLogs: number;
  };
  totalLogs: number;
  page?: number;
  limit?: number;
  totalPages?: number;
  logs: UserAuditLogEntry[];
}

export interface UserHotkeys {
  hotkeyValidate: string;
  hotkeyReject: string;
  hotkeySkip: string;
}

export interface SubAuditorUser {
  id: number;
  username: string;
  email: string | null;
  fullName: string;
  role: Role;
  isActive: boolean;
  mustChangePassword?: boolean;
  centerId: number | null;
  lastLoginAt: string | null;
  createdAt: string;
  auditorScopes: AuditorScope[];
  totalAudited?: number;
  auditedToday?: number;
  pendingInScope?: number;
}

export interface SupervisorStats {
  totalSubAuditors: number;
  activeSubAuditors: number;
  auditedBySubAuditorsToday: number;
  auditedBySuperToday: number;
  pendingQueueTotal: number;
  subAuditorsAuditedToday?: number;
  superAuditorAuditedToday?: number;
  pendingQueueVolume?: number;
}

export interface DocumentSpecialtyException {
  id: number;
  documentTypeId: number;
  specialtyId: number | string;
  specialtyCode?: string;
  specialtyNameFr?: string;
  specialtyNameAr?: string | null;
  level: DegreeLevel;
  isMandatory: boolean;
  createdAt?: string;
}

export interface DocumentType {
  id: number;
  code: string;
  nameFr: string;
  nameAr: string;
  displayOrder: number;
  isMandatoryForL3: boolean;
  isMandatoryForM2: boolean;
  isActive: boolean;
  /** Mandatory only for foreign (non-Algerian) students */
  isForeignOnly?: boolean;
  exceptions?: DocumentSpecialtyException[];
  createdAt?: string;
  updatedAt?: string;
}


export interface StudentDocument {
  id: string;
  studentId: number;
  documentTypeId: number;
  storagePath: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  version: number;
  isCurrent: boolean;
  uploadedById: number;
  uploadedAt: string;
  documentType?: DocumentType;
  uploadedBy?: {
    id: number;
    username: string;
    fullName: string;
    role: Role;
  };
}

export interface Student {
  id: number;
  matricule: string;
  nin: string | null;
  matBac: string;
  bacYear: number;
  lastNameFr: string;
  firstNameFr: string;
  lastNameAr: string;
  firstNameAr: string;
  dob: string | null;
  level: DegreeLevel;
  specialty: string;
  specialtyAr?: string | null;
  domainAr: string | null;
  /** Foreign (non-Algerian) student: foreign-only documents are mandatory */
  isForeign?: boolean;
  academicYearId: number;
  centerId: number;
  uploadedById?: number | null;
  uploadedBy?: {
    id: number;
    username: string;
    fullName: string;
    role?: Role;
  } | null;
  bacMethod: BacMethod;
  bacStatus: BacStatus;
  completenessStatus: CompletenessStatus;
  validationStatus: ValidationStatus;
  rejectionReason: string | null;
  rejectionComment: string | null;
  auditedById: number | null;
  auditedAt: string | null;
  auditedBy?: {
    id: number;
    username: string;
    fullName: string;
    role: Role;
  } | null;
  lastAuditedByRole?: Role | null;
  lastAuditedByRoleId?: Role | string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  center?: Center;
  academicYear?: {
    id: number;
    label: string;
    isCurrent: boolean;
  };
  documents?: StudentDocument[];
  dynamicRequirements?: DynamicRequirementSlot[];
  transfers?: Transfer[];
}

export interface Specialty {
  id: number;
  code: string;
  nameFr: string;
  nameAr: string;
  level: DegreeLevel;
  domainAr: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface RejectionReason {
  id: number;
  code: string;
  labelFr: string;
  labelAr: string;
  displayOrder: number;
  isActive: boolean;
}

export interface StudentStats {
  total: number;
  level: string;
  centerId: string | number;
  byCompleteness: {
    RED: number;
    GREY: number;
    GREEN: number;
  };
  byValidation: {
    NOT_READY: number;
    PENDING_AUDIT: number;
    VALIDATED: number;
    REJECTED: number;
    REVISION_REQUIRED: number;
  };
}

export interface GlobalStats {
  academicYearId: number | null;
  centerId: number | null;
  totalStudents: number;
  completionRate: number;
  validationRate: number;
  completeness: {
    red: number;
    grey: number;
    green: number;
  };
  validation: {
    notReady: number;
    pendingAudit: number;
    validated: number;
    rejected: number;
    revisionRequired: number;
  };
  degrees: {
    l3: { total: number; green: number; validated: number; rate: number };
    m2: { total: number; green: number; validated: number; rate: number };
  };
  centersBreakdown?: {
    centerId: number;
    code: string;
    nameFr: string;
    nameAr: string;
    totalStudents: number;
    greenDossiers: number;
    validatedDossiers: number;
    completionRate: number;
  }[];
}

export interface StudentDemographics {
  academicYearId: number | null;
  centerId: number | null;
  totalStudents: number;
  averageAge: number;
  ageDistribution: {
    under20: { count: number; percentage: number };
    age20to25: { count: number; percentage: number };
    age26to30: { count: number; percentage: number };
    age31to40: { count: number; percentage: number };
    over40: { count: number; percentage: number };
    unknown: { count: number; percentage: number };
  };
  bacTriage: {
    progres: { count: number; percentage: number };
    onec: { count: number; percentage: number };
    visual: { count: number; percentage: number };
  };
  completeness: {
    green: { count: number; percentage: number };
    grey: { count: number; percentage: number };
    red: { count: number; percentage: number };
  };
  validation: {
    notReady: { count: number; percentage: number };
    pendingAudit: { count: number; percentage: number };
    validated: { count: number; percentage: number };
    rejected: { count: number; percentage: number };
    revisionRequired: { count: number; percentage: number };
  };
  levels: {
    l3: { total: number; green: number; validated: number; rate: number };
    m2: { total: number; green: number; validated: number; rate: number };
  };
  bacYearDistribution: { year: number; count: number }[];
  regionalCenters: {
    centerId: number;
    code: string;
    nameFr: string;
    nameAr: string;
    totalStudents: number;
    greenCount: number;
    validatedCount: number;
    rejectedCount: number;
    pendingCount: number;
    completionRate: number;
    validationRate: number;
  }[];
}

export interface AuditorPerformance {
  scope?: 'personal' | 'team';
  timeframeDays: number;
  totalAudited: number;
  totalApproved: number;
  totalRejected: number;
  approvalRate: number;
  rejectionRate: number;
  averageTurnaroundMinutes: number;
  dailyVelocity: {
    date: string;
    dayLabel: string;
    validated: number;
    rejected: number;
    total: number;
  }[];
  auditorsLeaderboard: {
    auditorId: number;
    username: string;
    fullName: string;
    role: string;
    totalAudits: number;
    approvedCount: number;
    rejectedCount: number;
    approvalRate: number;
    lastActive: string | null;
    isCurrentUser?: boolean;
  }[];
  rejectionReasonsBreakdown: {
    code: string;
    labelFr: string;
    labelAr: string;
    count: number;
    percentage: number;
  }[];
  recentAuditHistory: {
    id: string;
    studentId: number;
    matricule: string;
    studentName: string;
    centerName: string;
    level: DegreeLevel;
    decision: 'APPROVE' | 'REJECT';
    auditorName: string;
    rejectionReason: string | null;
    rejectionComment: string | null;
    auditedAt: string | null;
  }[];
}

export interface PvReport {
  generatedAt: string;
  center?: Center | null;
  isAllCenters?: boolean;
  academicYear: { id: number; label: string };
  level: DegreeLevel;
  totalValidated: number;
  totalGraduates?: number;
  /** Validation statuses included in this report (defaults to VALIDATED only) */
  statuses?: ValidationStatus[];
  isValidatedOnly?: boolean;
  countsByStatus?: Partial<Record<ValidationStatus, number>>;
  specialtiesBreakdown?: {
    specialty: string;
    domainAr: string | null;
    count: number;
  }[];
  graduates: {
    id: number;
    matricule: string;
    nin: string | null;
    matBac: string;
    bacYear: number;
    lastNameFr: string;
    firstNameFr: string;
    lastNameAr: string;
    firstNameAr: string;
    dob: string | null;
    specialty: string;
    domainAr: string | null;
    bacMethod: BacMethod;
    auditedAt: string | null;
    validationStatus?: ValidationStatus;
    completenessStatus?: CompletenessStatus;
    rejectionReason?: string | null;
    rejectionComment?: string | null;
    center?: {
      id?: number;
      code?: string;
      nameFr?: string;
      nameAr?: string;
    } | null;
  }[];
}

export interface CohortImportResult {
  totalRows: number;
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  batchId?: string;
  errors: { row: number; matricule?: string; center?: string; reason: string }[];
}

export interface AcademicYearSummary {
  id: number;
  label: string;
  isCurrent: boolean;
  status: 'ACTIVE' | 'ARCHIVED' | 'CLOSED' | 'DRAFT';
  archivedAt?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  totalStudents: number;
  completCount: number;
  validatedCount: number;
  rejectedCount: number;
  pendingAuditCount: number;
  documentsCount: number;
  createdAt: string;
  updatedAt: string;
}


export interface DynamicRequirementSlot {
  id: number;
  code: string;
  nameFr: string;
  nameAr: string;
  displayOrder: number;
  isRequired: boolean;
  isForeignOnly?: boolean;
  hasUploaded?: boolean;
}

export interface StudentCommentSummary {
  studentId: number;
  content: string;
  updatedAt: string;
}

export interface ExcelColumnMapping {
  id: number;
  dbField: string;
  excelHeader: string;
  isRequired: boolean;
  labelFr: string;
  labelAr: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SpecialtyProgress {
  specialty: string;
  totalStudents: number;
  completedStudents: number;
  percentage: number;
}

export interface CenterActivityTracker {
  uploadedToday: number;
  uploadedThisWeek: number;
  uploadedThisMonth: number;
}

export interface CenterProgressResponse {
  centerId: number;
  specialties: SpecialtyProgress[];
  activity: CenterActivityTracker;
}

export type TransferStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export const TRANSFER_STATUS_LABELS: Record<TransferStatus, { ar: string; fr: string }> = {
  PENDING: {
    ar: 'في الانتظار',
    fr: 'En attente',
  },
  APPROVED: {
    ar: 'مقبول',
    fr: 'Approuvé',
  },
  REJECTED: {
    ar: 'مرفوض',
    fr: 'Rejeté',
  },
};

export interface Transfer {
  id: number;
  studentId: number;
  fromCenterId: number;
  toCenterId: number;
  initiatedById: number;
  approvedById: number | null;
  status: TransferStatus;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
  student?: Student;
  fromCenter?: Center;
  toCenter?: Center;
  initiatedBy?: {
    id: number;
    fullName: string;
    username: string;
    role: Role;
  };
  approvedBy?: {
    id: number;
    fullName: string;
    username: string;
    role: Role;
  } | null;
}

export type ActivityAction = 'LOGIN' | 'LOGOUT' | 'UPLOAD_DOCUMENT';

export interface ActivityLog {
  id: number;
  userId: number;
  centerId: number;
  action: ActivityAction;
  metadata?: Record<string, any> | null;
  createdAt: string;
  user?: {
    id: number;
    username: string;
    fullName: string;
    role: Role;
  };
}

export interface OperatorWithCounts extends User {
  _count?: {
    uploadedDocuments: number;
    activityLogs: number;
  };
}

export interface OperatorStatsItem {
  id: number;
  username: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  lastLoginAt: string | null;
  lastActiveAt?: string | null;
  firstLoginToday: string | null;
  lastLoginToday: string | null;
  lastLogoutToday: string | null;
  loginsTodayCount: number;
  documentsUploadedToday: number;
  totalDocumentsUploaded: number;
  isActiveToday: boolean;
}

export interface OperatorAnalyticsResponse {
  centerId: number;
  date: string;
  summary: {
    totalOperators: number;
    activeTodayCount: number;
    totalUploadedToday: number;
  };
  operators: OperatorStatsItem[];
  recentActivity: ActivityLog[];
}

export interface CreateCenterOperatorDto {
  username: string;
  fullName: string;
  password: string;
  email?: string;
  role: 'CENTER_LICENCE' | 'CENTER_MASTER';
}

export interface UpdateCenterOperatorDto {
  fullName?: string;
  email?: string;
  password?: string;
  role?: 'CENTER_LICENCE' | 'CENTER_MASTER';
  isActive?: boolean;
}

export interface SdedCredentialItem {
  id: string | null;
  userId: number;
  username: string;
  fullName: string;
  email: string | null;
  role: Role;
  isActive: boolean;
  clearPassword: string;
  updatedAt: string;
  lastLoginAt: string | null;
  lastActiveAt: string | null;
}

// ==========================================
// SUPPLEMENTARY IMPORT ("Ajout complémentaire")
// ==========================================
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
  status: 'NEW' | 'ALREADY_EXISTS' | 'PROBABLE_DUPLICATE' | 'DUPLICATE_IN_FILE';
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
  errors: { row: number; matricule?: string; center?: string; reason: string }[];
}
