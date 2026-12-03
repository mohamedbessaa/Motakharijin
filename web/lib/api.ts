/**
 * Motakharijin Platform — Authenticated API Client & Semantic Utilities
 * Unified HTTP wrapper connecting the Cupertino Frontend to the NestJS Backend.
 */

import {
  CompletenessStatus,
  ValidationStatus,
  BacMethod,
  DegreeLevel,
  Role,
  User,
  Center,
  RejectionReason,
  AcademicYearSummary,
  DocumentType,
  DocumentSpecialtyException,
  DynamicRequirementSlot,
  Student,
  StudentDemographics,
  AuditorPerformance,
  SubAuditorUser,
  SupervisorStats,
  StudentCommentSummary,
  ExcelColumnMapping,
  CenterProgressResponse,
  Transfer,
  TransferStatus,
  OperatorWithCounts,
  OperatorAnalyticsResponse,
  CreateCenterOperatorDto,
  UserAuditLogsResponse,
  UpdateCenterOperatorDto,
  ActivityLog,
  SdedCredentialItem,
} from './types';

/**
 * Resolves the backend API root dynamically based on the current execution environment.
 * If running in a browser, matches the host origin (e.g., LAN IP 192.168.1.43 or localhost)
 * so that access from local network devices seamlessly routes to the backend on port 4000.
 */
export function getApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (typeof window !== 'undefined') {
    // When accessed over HTTPS (e.g. VS Code Port Forwarding, Dev Tunnels, ngrok, Cloudflare)
    // or via an external domain, use relative '/api' so Next.js rewrites traffic directly to port 4000.
    // This prevents Mixed Content errors and allows forwarding only port 3000 over the internet.
    if (
      window.location.protocol === 'https:' ||
      !window.location.hostname.match(/^(localhost|127\.0\.0\.1|\d+\.\d+\.\d+\.\d+)$/)
    ) {
      return '/api';
    }
    if (window.location.hostname) {
      return `http://${window.location.hostname}:4000/api`;
    }
  }
  return 'http://localhost:4000/api';
}

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  (typeof window !== 'undefined'
    ? window.location.protocol === 'https:' || !window.location.hostname.match(/^(localhost|127\.0\.0\.1|\d+\.\d+\.\d+\.\d+)$/)
      ? '/api'
      : `http://${window.location.hostname}:4000/api`
    : 'http://localhost:4000/api');

/**
 * The session token is NEVER stored or readable by JavaScript: authentication relies only on
 * the HttpOnly `access_token` cookie set by the API at login (sent automatically with
 * `credentials: 'include'`). Removes tokens left in localStorage by older versions.
 */
export function purgeLegacyStoredToken(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('token');
  } catch {
    /* storage unavailable */
  }
}

/**
 * Retrieves stored user profile details.
 */
export function getStoredUser(): User | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('user');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Persists the (non-secret) user profile used for display and routing.
 * The token argument is ignored on purpose: the session lives in the HttpOnly cookie.
 */
export function setStoredAuth(_token: string | null | undefined, user: User): void {
  if (typeof window === 'undefined') return;
  purgeLegacyStoredToken();
  localStorage.setItem('user', JSON.stringify(user));
}

/**
 * Clears stored auth session (profile + any legacy token).
 */
export function clearStoredAuth(): void {
  if (typeof window === 'undefined') return;
  purgeLegacyStoredToken();
  localStorage.removeItem('user');
}

/**
 * Logs the user out.
 * The local session is cleared SYNCHRONOUSLY first, so a page navigation started right
 * after this call can never land on the login page with a stale session (which used to
 * bounce the user back to the dashboard). The backend LOGOUT activity log is then sent
 * with `keepalive`, so the browser still delivers it even if the page is unloading.
 */
export async function logoutUser(): Promise<void> {
  clearStoredAuth();
  if (typeof window === 'undefined') return;
  try {
    // The server logs the LOGOUT and clears the HttpOnly session cookie
    await fetch(`${getApiBaseUrl()}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
    });
  } catch {
    // Ignore network or token expiration errors on logout
  }
}

/**
 * Sends a presence heartbeat ping to update the user's lastActiveAt timestamp.
 * Silently catches errors without disturbing user experience.
 */
export async function sendHeartbeat(): Promise<{ success: boolean; lastActiveAt: string } | null> {
  if (!getStoredUser()) return null;
  try {
    const res = await fetchWithAuth('/auth/heartbeat', { method: 'POST' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Authenticated fetch wrapper.
 * - Automatically prepends API_BASE_URL (http://localhost:4000/api)
 * - Sends the HttpOnly session cookie (credentials: 'include')
 * - Redirects to / on 401 Unauthorized
 */
export async function fetchWithAuth(
  endpoint: string,
  options: RequestInit = {},
): Promise<Response> {
  const baseUrl = getApiBaseUrl();

  const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = endpoint.startsWith('http') ? endpoint : `${baseUrl}${path}`;

  // No Authorization header: the HttpOnly session cookie is sent with credentials: 'include'
  const headers = new Headers(options.headers || {});

  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    credentials: options.credentials || 'include',
    ...options,
    headers,
  });

  if (response.status === 401) {
    clearStoredAuth();
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.location.href = '/';
    }
  }

  return response;
}

/**
 * Type-safe JSON API caller with automated error handling.
 */
export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetchWithAuth(endpoint, options);
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const rawMsg = data?.message || data?.error;
    const errorMsg = Array.isArray(rawMsg)
      ? rawMsg.join(', ')
      : rawMsg || `Erreur serveur (${response.status}: ${response.statusText})`;
    const err = new Error(errorMsg);
    (err as any).status = response.status;
    throw err;
  }

  return data as T;
}

/**
 * Generates the live document stream URL for browser previews (PDF / QuickLook).
 * Secure: Does not embed authentication tokens into the query string to prevent token leakage in access logs.
 */
export function getDocumentStreamUrl(studentId: number, documentId: string): string {
  return `${getApiBaseUrl()}/students/${studentId}/documents/${documentId}/file`;
}

/**
 * Resubmits a rejected student dossier back to PENDING_AUDIT for central re-audit.
 */
export async function resubmitStudent(studentId: number): Promise<{ message: string; student: Student }> {
  return apiClient<{ message: string; student: Student }>(`/students/${studentId}/resubmit`, {
    method: 'POST',
  });
}

// ==========================================
// FOREIGN STUDENTS
// ==========================================

export interface ForeignStatusResult {
  updatedCount: number;
  failedCount: number;
  statusChangedCount: number;
  results: {
    id: number;
    matricule: string;
    updated: boolean;
    error?: string;
    before?: { completenessStatus: string; validationStatus: string };
    after?: { completenessStatus: string; validationStatus: string };
  }[];
}

export interface ForeignRecomputeSummary {
  recomputedStudents?: number;
  statusChangedCount?: number;
}

/** Marks / un-marks students as foreign; their dossiers are recomputed server-side. */
export async function setStudentsForeignStatus(studentIds: number[], isForeign: boolean): Promise<ForeignStatusResult> {
  return apiClient<ForeignStatusResult>('/foreign-students/status', {
    method: 'PATCH',
    body: JSON.stringify({ studentIds, isForeign }),
  });
}

export async function fetchForeignDocumentTypes(): Promise<DocumentType[]> {
  return apiClient<DocumentType[]>('/foreign-students/document-types');
}

export async function createForeignDocumentType(data: {
  nameFr: string;
  nameAr: string;
  code?: string;
  isMandatoryForL3?: boolean;
  isMandatoryForM2?: boolean;
}): Promise<{ documentType: DocumentType } & ForeignRecomputeSummary> {
  return apiClient('/foreign-students/document-types', { method: 'POST', body: JSON.stringify(data) });
}

export async function updateForeignDocumentType(
  id: number,
  data: { isMandatoryForL3?: boolean; isMandatoryForM2?: boolean; isActive?: boolean },
): Promise<ForeignRecomputeSummary> {
  return apiClient(`/foreign-students/document-types/${id}`, { method: 'PATCH', body: JSON.stringify(data) });
}

export async function deleteForeignDocumentType(id: number): Promise<{ message?: string } & ForeignRecomputeSummary> {
  return apiClient(`/foreign-students/document-types/${id}`, { method: 'DELETE' });
}

/**
 * Retrieves all academic years with live aggregated statistics.
 */
export async function fetchAcademicYears(): Promise<AcademicYearSummary[]> {
  return apiClient<AcademicYearSummary[]>('/centers/academic-years');
}

/**
 * Retrieves all regional centers with aggregated student and operator counts.
 */
export async function fetchCenters(includeInactive = true): Promise<Center[]> {
  const query = includeInactive ? '' : '?includeInactive=false';
  return apiClient<Center[]>(`/centers${query}`);
}

/**
 * Registers a new regional center (CENTRAL_ADMIN only).
 */
export async function createCenter(payload: {
  code: string;
  nameFr: string;
  nameAr: string;
  level?: DegreeLevel;
  isActive?: boolean;
}): Promise<Center> {
  return apiClient<Center>('/centers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Updates an existing regional center details or active state (CENTRAL_ADMIN only).
 */
export async function updateCenter(
  id: number,
  payload: {
    nameFr?: string;
    nameAr?: string;
    level?: DegreeLevel;
    isActive?: boolean;
  },
): Promise<Center> {
  return apiClient<Center>(`/centers/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/**
 * Instantly toggles the active/inactive status of a regional center (CENTRAL_ADMIN only).
 */
export async function toggleCenterStatus(id: number): Promise<Center> {
  return apiClient<Center>(`/centers/${id}/toggle-status`, {
    method: 'PATCH',
  });
}

/**
 * Retrieves details and aggregated metrics for a specific regional center.
 */
export async function fetchCenterById(id: number): Promise<Center> {
  return apiClient<Center>(`/centers/${id}`);
}

/**
 * Danger Zone Action 1: Deletes all digitized documents/PDFs for a regional center.
 */
export async function clearCenterDocuments(
  id: number,
): Promise<{ success: boolean; deletedCount: number; message: string }> {
  return apiClient<{ success: boolean; deletedCount: number; message: string }>(
    `/centers/${id}/documents`,
    {
      method: 'DELETE',
    },
  );
}

/**
 * Danger Zone Action 2: Deletes the student cohort and documents for a regional center.
 */
export async function deleteCenterCohort(
  id: number,
): Promise<{
  success: boolean;
  deletedStudentsCount: number;
  deletedDocumentsCount: number;
  message: string;
}> {
  return apiClient<{
    success: boolean;
    deletedStudentsCount: number;
    deletedDocumentsCount: number;
    message: string;
  }>(`/centers/${id}/cohort`, {
    method: 'DELETE',
  });
}

/**
 * Danger Zone Action 3: Total vault reset (documents, students, import batches).
 */
export async function resetCenterVault(
  id: number,
): Promise<{
  success: boolean;
  deletedStudentsCount: number;
  deletedDocumentsCount: number;
  deletedBatchesCount: number;
  message: string;
}> {
  return apiClient<{
    success: boolean;
    deletedStudentsCount: number;
    deletedDocumentsCount: number;
    deletedBatchesCount: number;
    message: string;
  }>(`/centers/${id}/vault`, {
    method: 'DELETE',
  });
}

/**
 * Global Danger Zone Action 1: Deletes all digitized documents across ALL regional centers.
 */
export async function clearAllCentersDocuments(): Promise<{
  success: boolean;
  deletedCount: number;
  message: string;
}> {
  return apiClient<{ success: boolean; deletedCount: number; message: string }>(
    `/centers/danger/all-documents`,
    {
      method: 'DELETE',
    },
  );
}

/**
 * Global Danger Zone Action 2: Deletes student cohorts and documents across ALL regional centers.
 */
export async function deleteAllCentersCohorts(): Promise<{
  success: boolean;
  deletedStudentsCount: number;
  deletedDocumentsCount: number;
  message: string;
}> {
  return apiClient<{
    success: boolean;
    deletedStudentsCount: number;
    deletedDocumentsCount: number;
    message: string;
  }>(`/centers/danger/all-cohorts`, {
    method: 'DELETE',
  });
}

/**
 * Global Danger Zone Action 3: Total national vault reset across ALL regional centers.
 */
export async function resetAllCentersVaults(): Promise<{
  success: boolean;
  deletedStudentsCount: number;
  deletedDocumentsCount: number;
  deletedBatchesCount: number;
  message: string;
}> {
  return apiClient<{
    success: boolean;
    deletedStudentsCount: number;
    deletedDocumentsCount: number;
    deletedBatchesCount: number;
    message: string;
  }>(`/centers/danger/all-vaults`, {
    method: 'DELETE',
  });
}

/**
 * Retrieves students from the Center Vault (Data Inheritance architecture).
 * Queries /students/center-list bound to centerId regardless of past/present operator.
 */
export async function fetchCenterStudentList(params?: {
  centerId?: number;
  level?: DegreeLevel;
  academicYearId?: number;
  search?: string;
  limit?: number;
}): Promise<{ centerId: number; total: number; students: Student[] }> {
  const query = new URLSearchParams();
  if (params?.centerId) query.set('centerId', String(params.centerId));
  if (params?.level) query.set('level', params.level);
  if (params?.academicYearId) query.set('academicYearId', String(params.academicYearId));
  if (params?.search) query.set('search', params.search);
  if (params?.limit) query.set('limit', String(params.limit));
  const qStr = query.toString();
  return apiClient<{ centerId: number; total: number; students: Student[] }>(
    `/students/center-list${qStr ? `?${qStr}` : ''}`,
  );
}

/**
 * Retrieves official rejection reasons catalog.
 */
export async function fetchRejectionReasons(includeAll = false): Promise<RejectionReason[]> {
  return apiClient<RejectionReason[]>(`/audit/rejection-reasons${includeAll ? '?all=true' : ''}`);
}

/**
 * Performs academic year rollover & archiving (CENTRAL_ADMIN only).
 */
export async function rolloverAcademicYear(newYearLabel: string): Promise<{
  success: boolean;
  message: string;
  newYear: AcademicYearSummary;
  archivedSummary: Record<string, unknown>;
}> {
  return apiClient('/centers/academic-years/rollover', {
    method: 'POST',
    body: JSON.stringify({ newYearLabel }),
  });
}

/**
 * Activates a specific academic year (CENTRAL_ADMIN only).
 */
export async function activateAcademicYear(id: number): Promise<{
  success: boolean;
  message: string;
  year: AcademicYearSummary;
}> {
  return apiClient(`/centers/academic-years/${id}/activate`, {
    method: 'PATCH',
  });
}

/**
 * Retrieves all official document types and rules with active specialty exceptions.
 */
export async function fetchDocumentTypes(): Promise<DocumentType[]> {
  return apiClient<DocumentType[]>('/document-types');
}

/**
 * Creates a new official document type in the national repository (CENTRAL_ADMIN only).
 */
export async function createDocumentType(data: {
  code: string;
  nameFr: string;
  nameAr: string;
  displayOrder?: number;
  isMandatoryForL3?: boolean;
  isMandatoryForM2?: boolean;
  isActive?: boolean;
}): Promise<DocumentType> {
  return apiClient<DocumentType>('/document-types', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/**
 * Updates global rules or status for a document type (CENTRAL_ADMIN only).
 */
export async function updateDocumentType(
  id: number,
  data: { isMandatoryForL3?: boolean; isMandatoryForM2?: boolean; isActive?: boolean },
): Promise<DocumentType> {
  return apiClient<DocumentType>(`/document-types/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

/**
 * Upserts a specialty-specific exception override for a document type (CENTRAL_ADMIN only).
 */
export async function createSpecialtyException(
  docTypeId: number,
  data: { specialtyId: number | string; isMandatory: boolean; level?: DegreeLevel },
): Promise<DocumentSpecialtyException> {
  return apiClient<DocumentSpecialtyException>(`/document-types/${docTypeId}/exceptions`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/**
 * Deletes a specialty-specific exception rule (CENTRAL_ADMIN only).
 */
export async function deleteSpecialtyException(
  docTypeId: number,
  specialtyId: number | string,
): Promise<{ success: boolean; message: string }> {
  return apiClient<{ success: boolean; message: string }>(
    `/document-types/${docTypeId}/exceptions/${specialtyId}`,
    {
      method: 'DELETE',
    },
  );
}

/**
 * Toggles a user's active/inactive status (CENTRAL_ADMIN only).
 */
export async function toggleUserStatus(id: number): Promise<User> {
  return apiClient<User>(`/auth/users/${id}/toggle-status`, {
    method: 'PATCH',
  });
}

/**
 * Updates an existing user account (CENTRAL_ADMIN only).
 */
export async function updateUser(
  id: number,
  payload: {
    username?: string;
    fullName?: string;
    email?: string;
    role?: Role;
    centerId?: number | null;
    password?: string;
    isActive?: boolean;
  },
): Promise<User> {
  return apiClient<User>(`/auth/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/**
 * Deletes a user account (CENTRAL_ADMIN only).
 */
export async function deleteUser(id: number): Promise<{ success: boolean; message: string }> {
  return apiClient<{ success: boolean; message: string }>(`/users/${id}`, {
    method: 'DELETE',
  });
}

/**
 * Retrieves the cryptographic audit trail and activity log for a specific user (CENTRAL_ADMIN only).
 * Paginated at 50 records per page with optional date filtering.
 */
export async function fetchUserAuditLogs(
  id: number,
  page = 1,
  limit = 50,
  startDate?: string,
  endDate?: string,
): Promise<UserAuditLogsResponse> {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(limit));
  if (startDate) params.set('startDate', startDate);
  if (endDate) params.set('endDate', endDate);

  return apiClient<UserAuditLogsResponse>(
    `/auth/users/${id}/audit-logs?${params.toString()}`,
  );
}

/**
 * Deletes a specialty from the national catalog (CENTRAL_ADMIN only).
 */
export async function deleteSpecialty(id: number): Promise<{ success: boolean; message: string }> {
  return apiClient<{ success: boolean; message: string }>(`/centers/specialties/${id}`, {
    method: 'DELETE',
  });
}

/**
 * Deletes a rejection reason from the audit catalog (CENTRAL_ADMIN only).
 */
export async function deleteRejectionReason(id: number): Promise<{ success: boolean; message: string }> {
  return apiClient<{ success: boolean; message: string }>(`/audit/rejection-reasons/${id}`, {
    method: 'DELETE',
  });
}

/**
 * Deletes an empty academic year (CENTRAL_ADMIN only).
 */
export async function deleteAcademicYear(id: number): Promise<{ success: boolean; message: string }> {
  return apiClient<{ success: boolean; message: string }>(`/centers/academic-years/${id}`, {
    method: 'DELETE',
  });
}

/**
 * Deletes an official document type from the national catalog (CENTRAL_ADMIN only).
 */
export async function deleteDocumentType(id: number): Promise<{ success: boolean; message: string }> {
  return apiClient<{ success: boolean; message: string }>(`/document-types/${id}`, {
    method: 'DELETE',
  });
}

/**
 * Fetches comprehensive student demographics, age distribution, and regional center analytics.
 */
export async function fetchStudentDemographics(params?: {
  centerId?: number;
  academicYearId?: number;
}): Promise<StudentDemographics> {
  const query = new URLSearchParams();
  if (params?.centerId) query.set('centerId', String(params.centerId));
  if (params?.academicYearId) query.set('academicYearId', String(params.academicYearId));
  const queryString = query.toString() ? `?${query.toString()}` : '';
  return apiClient<StudentDemographics>(`/analytics/student-demographics${queryString}`);
}

/**
 * Fetches auditor workload intelligence, daily velocity, and leaderboard metrics.
 */
export async function fetchAuditorPerformance(params?: {
  centerId?: number;
  academicYearId?: number;
  timeframeDays?: number;
  scope?: 'personal' | 'team';
}): Promise<AuditorPerformance> {
  const query = new URLSearchParams();
  if (params?.centerId) query.set('centerId', String(params.centerId));
  if (params?.academicYearId) query.set('academicYearId', String(params.academicYearId));
  if (params?.timeframeDays) query.set('timeframeDays', String(params.timeframeDays));
  if (params?.scope) query.set('scope', params.scope);
  const queryString = query.toString() ? `?${query.toString()}` : '';
  return apiClient<AuditorPerformance>(`/analytics/auditor-performance${queryString}`);
}



/**
 * Computes dynamic required document slots for a student, respecting specialty exceptions.
 */
export function computeStudentDocumentSlots(
  student: Student | null,
  documentTypes: DocumentType[] = [],
): DynamicRequirementSlot[] {
  if (!student) return [];

  const isL3 = student.level === 'L3';

  if (student.dynamicRequirements && student.dynamicRequirements.length > 0) {
    // Strictly filter out any non-applicable pieces that may leak
    return student.dynamicRequirements.filter((slot) => {
      if (isL3) {
        if (slot.code === 'LICENCE_DIPLOMA') return false;
        if (slot.code === 'TRANSCRIPT_M1' || slot.code === 'TRANSCRIPT_M2') return false;
      }
      return true;
    });
  }

  if (!documentTypes || documentTypes.length === 0) {
    // Fallback if catalog not loaded yet
    const fallbackL3 = [
      { id: 1, code: 'BAC_DIPLOMA', nameFr: 'Diplôme du Baccalauréat', nameAr: 'شهادة البكالوريا', displayOrder: 1, isRequired: true },
      { id: 3, code: 'TRANSCRIPT_L1', nameFr: 'Relevé de notes L1', nameAr: 'كشف نقاط السنة الأولى', displayOrder: 2, isRequired: true },
      { id: 4, code: 'TRANSCRIPT_L2', nameFr: 'Relevé de notes L2', nameAr: 'كشف نقاط السنة الثانية', displayOrder: 3, isRequired: true },
      { id: 5, code: 'TRANSCRIPT_L3', nameFr: 'Relevé de notes L3', nameAr: 'كشف نقاط السنة الثالثة', displayOrder: 4, isRequired: true },
    ];
    if (student.specialty && student.specialty.toLowerCase().includes('management')) {
      fallbackL3.push({ id: 8, code: 'WORK_ATTESTATION', nameFr: 'Attestation de travail', nameAr: 'شهادة عمل', displayOrder: 5, isRequired: true });
    }
    const fallbackM2 = [
      { id: 1, code: 'BAC_DIPLOMA', nameFr: 'Diplôme du Baccalauréat', nameAr: 'شهادة البكالوريا', displayOrder: 1, isRequired: true },
      { id: 2, code: 'LICENCE_DIPLOMA', nameFr: 'Diplôme de Licence', nameAr: 'شهادة الليسانس', displayOrder: 2, isRequired: true },
      { id: 3, code: 'TRANSCRIPT_L1', nameFr: 'Relevé de notes L1', nameAr: 'كشف نقاط السنة الأولى', displayOrder: 3, isRequired: true },
      { id: 4, code: 'TRANSCRIPT_L2', nameFr: 'Relevé de notes L2', nameAr: 'كشف نقاط السنة الثانية', displayOrder: 4, isRequired: true },
      { id: 5, code: 'TRANSCRIPT_L3', nameFr: 'Relevé de notes L3', nameAr: 'كشف نقاط السنة الثالثة', displayOrder: 5, isRequired: true },
      { id: 6, code: 'TRANSCRIPT_M1', nameFr: 'Relevé de notes M1', nameAr: 'كشف نقاط ماستر 1', displayOrder: 6, isRequired: true },
      { id: 7, code: 'TRANSCRIPT_M2', nameFr: 'Relevé de notes M2', nameAr: 'كشف نقاط ماستر 2', displayOrder: 7, isRequired: true },
    ];
    const base = isL3 ? fallbackL3 : fallbackM2;
    return base.map((s) => ({
      ...s,
      hasUploaded: Boolean(
        student.documents?.some(
          (d) =>
            (d.documentTypeId === s.id || (d.documentType && d.documentType.code === s.code)) &&
            d.isCurrent,
        ),
      ),
    }));
  }

  return documentTypes
    .filter((dt) => {
      if (dt.isActive === false) return false;
      if (dt.isForeignOnly && !student.isForeign) return false;

      // Absolute domain rule: L3 students NEVER have Licence Diploma or Master transcripts
      if (isL3) {
        if (dt.code === 'LICENCE_DIPLOMA') return false;
        if (dt.code === 'TRANSCRIPT_M1' || dt.code === 'TRANSCRIPT_M2') return false;
      }

      // Check base level applicability
      let isApplicable = isL3 ? Boolean(dt.isMandatoryForL3) : Boolean(dt.isMandatoryForM2);

      // Check specialty exceptions
      if (dt.exceptions && dt.exceptions.length > 0 && student.specialty) {
        const studentSpec = student.specialty.toLowerCase().trim();
        const exception = dt.exceptions.find((exp) => {
          const matchCode = exp.specialtyCode && exp.specialtyCode.toLowerCase().trim() === studentSpec;
          const matchName = exp.specialtyNameFr && exp.specialtyNameFr.toLowerCase().trim() === studentSpec;
          const matchId = String(exp.specialtyId) === studentSpec;
          return matchCode || matchName || matchId;
        });

        if (exception) {
          isApplicable = exception.isMandatory;
        }
      }

      return isApplicable;
    })
    .map((dt) => {
      let isRequired = isL3 ? dt.isMandatoryForL3 : dt.isMandatoryForM2;

      if (dt.exceptions && dt.exceptions.length > 0 && student.specialty) {
        const studentSpec = student.specialty.toLowerCase().trim();
        const exception = dt.exceptions.find((exp) => {
          const matchCode = exp.specialtyCode && exp.specialtyCode.toLowerCase().trim() === studentSpec;
          const matchName = exp.specialtyNameFr && exp.specialtyNameFr.toLowerCase().trim() === studentSpec;
          const matchId = String(exp.specialtyId) === studentSpec;
          return matchCode || matchName || matchId;
        });

        if (exception) {
          isRequired = exception.isMandatory;
        }
      }

      const hasUploaded = Boolean(
        student.documents?.some(
          (d) =>
            (d.documentTypeId === dt.id || (d.documentType && d.documentType.code === dt.code)) &&
            d.isCurrent,
        ),
      );

      return {
        id: dt.id,
        code: dt.code,
        nameFr: dt.nameFr,
        nameAr: dt.nameAr,
        displayOrder: dt.displayOrder,
        isRequired,
        hasUploaded,
      };
    })
    .sort((a, b) => a.displayOrder - b.displayOrder);
}


// ==========================================
// SEMANTIC TERMINOLOGY & BADGE MAPPERS
// (CRITICAL: NEVER DISPLAY RAW VERT/GRIS/ROUGE)
// ==========================================

export interface StatusBadgeConfig {
  label: string;
  labelAr: string;
  bgLight: string;
  textLight: string;
  borderLight: string;
  bgDark: string;
  textDark: string;
  borderDark: string;
  dotColor: string;
}

/**
 * Maps completeness status strictly to French administrative terminology.
 * GREEN -> "Complet" (100% mandatory uploaded)
 * GREY  -> "Partiel" (Deposit in progress)
 * RED   -> "Incomplet" (0 pieces deposited)
 */
export function mapCompletenessStatus(status: CompletenessStatus): StatusBadgeConfig {
  switch (status) {
    case 'GREEN':
      return {
        label: 'Complet',
        labelAr: 'مكتمل',
        bgLight: 'bg-emerald-500/15',
        textLight: 'text-emerald-800',
        borderLight: 'border-emerald-600/30',
        bgDark: 'dark:bg-emerald-500/20',
        textDark: 'dark:text-emerald-300',
        borderDark: 'dark:border-emerald-400/40',
        dotColor: 'bg-emerald-600 dark:bg-emerald-400',
      };
    case 'GREY':
      return {
        label: 'Partiel',
        labelAr: 'جزئي',
        bgLight: 'bg-amber-500/15',
        textLight: 'text-amber-900',
        borderLight: 'border-amber-600/35',
        bgDark: 'dark:bg-amber-500/20',
        textDark: 'dark:text-amber-300',
        borderDark: 'dark:border-amber-400/40',
        dotColor: 'bg-amber-600 dark:bg-amber-400',
      };
    case 'RED':
    default:
      return {
        label: 'Incomplet',
        labelAr: 'غير مكتمل',
        bgLight: 'bg-rose-500/15',
        textLight: 'text-rose-800',
        borderLight: 'border-rose-600/35',
        bgDark: 'dark:bg-rose-500/20',
        textDark: 'dark:text-rose-300',
        borderDark: 'dark:border-rose-400/40',
        dotColor: 'bg-rose-600 dark:bg-rose-400',
      };
  }
}

/**
 * Maps validation status to official SDED audit states.
 */
export function mapValidationStatus(status: ValidationStatus): StatusBadgeConfig {
  switch (status) {
    case 'VALIDATED':
      return {
        label: 'Validé SDED',
        labelAr: 'مصادق عليه',
        bgLight: 'bg-emerald-500/15',
        textLight: 'text-emerald-800',
        borderLight: 'border-emerald-600/30',
        bgDark: 'dark:bg-emerald-500/20',
        textDark: 'dark:text-emerald-300',
        borderDark: 'dark:border-emerald-400/40',
        dotColor: 'bg-emerald-600 dark:bg-emerald-400',
      };
    case 'PENDING_AUDIT':
      return {
        label: "En attente d'audit",
        labelAr: 'قيد التدقيق',
        bgLight: 'bg-blue-500/15',
        textLight: 'text-blue-800',
        borderLight: 'border-blue-600/30',
        bgDark: 'dark:bg-blue-500/25',
        textDark: 'dark:text-blue-300',
        borderDark: 'dark:border-blue-400/40',
        dotColor: 'bg-blue-600 dark:bg-blue-400',
      };
    case 'REJECTED':
      return {
        label: 'Rejeté / À corriger',
        labelAr: 'مرفوض للتصحيح',
        bgLight: 'bg-rose-500/15',
        textLight: 'text-rose-800',
        borderLight: 'border-rose-600/35',
        bgDark: 'dark:bg-rose-500/25',
        textDark: 'dark:text-rose-300',
        borderDark: 'dark:border-rose-400/40',
        dotColor: 'bg-rose-600 dark:bg-rose-400',
      };
    case 'REVISION_REQUIRED':
      return {
        label: 'Révision déposée',
        labelAr: 'تم إيداع التصحيح',
        bgLight: 'bg-purple-500/15',
        textLight: 'text-purple-900',
        borderLight: 'border-purple-600/35',
        bgDark: 'dark:bg-purple-500/25',
        textDark: 'dark:text-purple-300',
        borderDark: 'dark:border-purple-400/40',
        dotColor: 'bg-purple-600 dark:bg-purple-400',
      };
    case 'NOT_READY':
    default:
      return {
        label: 'Non prêt',
        labelAr: 'غير جاهز',
        bgLight: 'bg-slate-200/80',
        textLight: 'text-slate-700',
        borderLight: 'border-slate-300',
        bgDark: 'dark:bg-slate-800/80',
        textDark: 'dark:text-slate-300',
        borderDark: 'dark:border-slate-700',
        dotColor: 'bg-slate-500 dark:bg-slate-400',
      };
  }
}

/**
 * Maps transfer status to localized labels and Cupertino styling configs.
 */
export function mapTransferStatus(status: TransferStatus): StatusBadgeConfig {
  switch (status) {
    case 'PENDING':
      return {
        label: 'En attente',
        labelAr: 'في الانتظار',
        bgLight: 'bg-amber-500/15',
        textLight: 'text-amber-800',
        borderLight: 'border-amber-600/30',
        bgDark: 'dark:bg-amber-500/20',
        textDark: 'dark:text-amber-300',
        borderDark: 'dark:border-amber-400/40',
        dotColor: 'bg-amber-500',
      };
    case 'APPROVED':
      return {
        label: 'Approuvé',
        labelAr: 'مقبول',
        bgLight: 'bg-emerald-500/15',
        textLight: 'text-emerald-800',
        borderLight: 'border-emerald-600/30',
        bgDark: 'dark:bg-emerald-500/20',
        textDark: 'dark:text-emerald-300',
        borderDark: 'dark:border-emerald-400/40',
        dotColor: 'bg-emerald-500',
      };
    case 'REJECTED':
    default:
      return {
        label: 'Rejeté',
        labelAr: 'مرفوض',
        bgLight: 'bg-rose-500/15',
        textLight: 'text-rose-800',
        borderLight: 'border-rose-600/35',
        bgDark: 'dark:bg-rose-500/20',
        textDark: 'dark:text-rose-300',
        borderDark: 'dark:border-rose-400/40',
        dotColor: 'bg-rose-500',
      };
  }
}

/**
 * Maps 3-tier Baccalaureate Triage method with protocol guidance.
 */
export function mapBacMethod(method: BacMethod): {
  code: BacMethod;
  label: string;
  tag: string;
  description: string;
  badgeClass: string;
  dotColor: string;
} {
  switch (method) {
    case 'PROGRES':
      return {
        code: 'PROGRES',
        label: 'PROGRES (≥ 2008)',
        tag: 'Auto-vérifié',
        description: 'Vérification numérique automatisée sur la base PROGRES (MESRS).',
        badgeClass: 'bg-blue-500/15 text-blue-800 border-blue-600/30 dark:bg-blue-500/25 dark:text-blue-300 dark:border-blue-400/40',
        dotColor: 'bg-blue-600 dark:bg-blue-400',
      };
    case 'ONEC':
      return {
        code: 'ONEC',
        label: 'ONEC (1992–2007)',
        tag: 'Archive ONEC',
        description: 'Confrontation avec le registre national des archives du Bac (ONEC).',
        badgeClass: 'bg-amber-500/15 text-amber-900 border-amber-600/35 dark:bg-amber-500/25 dark:text-amber-300 dark:border-amber-400/40',
        dotColor: 'bg-amber-600 dark:bg-amber-400',
      };
    case 'VISUAL':
    default:
      return {
        code: 'VISUAL',
        label: 'Visuel (< 1992)',
        tag: 'Inspection Visuelle',
        description: 'Examen physique requis : signature du recteur, timbre sec et filigrane officiel.',
        badgeClass: 'bg-purple-500/15 text-purple-900 border-purple-600/35 dark:bg-purple-500/25 dark:text-purple-300 dark:border-purple-400/40',
        dotColor: 'bg-purple-600 dark:bg-purple-400',
      };
  }
}

/**
 * Formats bytes into a human readable file size using French standard abbreviations.
 * Hardcoded to ['Octets', 'Ko', 'Mo', 'Go', 'To'] universally regardless of locale.
 */
export function formatBytes(bytes: number, decimals = 1, _lang?: string): string {
  if (bytes === 0) return '0 Octets';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Octets', 'Ko', 'Mo', 'Go', 'To'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const safeIndex = Math.min(i, sizes.length - 1);
  return `${parseFloat((bytes / Math.pow(k, safeIndex)).toFixed(dm))} ${sizes[safeIndex]}`;
}

/**
 * Fetches all created sub-auditor accounts and their assigned scoping rules (Superuser only).
 */
export async function fetchSubAuditors(): Promise<SubAuditorUser[]> {
  return apiClient<SubAuditorUser[]>('/audit/sub-auditors');
}

/**
 * Creates a new restricted sub-auditor account with scoping rules (Superuser only).
 */
export async function createSubAuditor(data: {
  username: string;
  fullName: string;
  password?: string;
  email?: string;
  scopes: { centerId: number; level: DegreeLevel }[];
}): Promise<SubAuditorUser> {
  return apiClient<SubAuditorUser>('/audit/sub-auditors', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/**
 * Updates assigned scoping rules for a sub-auditor (Superuser only).
 */
export async function updateSubAuditorScopes(
  id: number,
  scopes: { centerId: number; level: DegreeLevel }[],
): Promise<SubAuditorUser> {
  return apiClient<SubAuditorUser>(`/audit/sub-auditors/${id}/scopes`, {
    method: 'PATCH',
    body: JSON.stringify({ scopes }),
  });
}

/**
 * Toggles the active/suspended status of a sub-auditor account (Superuser only).
 */
export async function toggleSubAuditorStatus(
  id: number,
): Promise<{ success: boolean; user: SubAuditorUser }> {
  return apiClient<{ success: boolean; user: SubAuditorUser }>(
    `/audit/sub-auditors/${id}/toggle-status`,
    {
      method: 'PATCH',
    },
  );
}

/**
 * Deletes or safely soft-deactivates a sub-auditor account (Auditor and Admin).
 */
export async function deleteSubAuditor(
  id: number,
): Promise<{ success: boolean; softDeleted?: boolean; message?: string }> {
  return apiClient<{ success: boolean; softDeleted?: boolean; message?: string }>(
    `/audit/sub-auditors/${id}`,
    {
      method: 'DELETE',
    },
  );
}

/**
 * Modifies the password of a sub-auditor account (Auditor and Admin).
 */
export async function updateSubAuditorPassword(
  id: number,
  data: { password: string; mustChangePassword?: boolean },
): Promise<{ success: boolean; message: string; userId: number; username: string }> {
  return apiClient<{ success: boolean; message: string; userId: number; username: string }>(
    `/audit/sub-auditors/${id}/password`,
    {
      method: 'PATCH',
      body: JSON.stringify(data),
    },
  );
}

/**
 * Fetches supervisor oversight and delegation metrics (Superuser only).
 */
export async function fetchSupervisorStats(): Promise<SupervisorStats> {
  return apiClient<SupervisorStats>('/audit/supervisor-stats');
}

/**
 * Fetches all contextual reminder comments created by the authenticated user.
 */
export async function fetchStudentComments(): Promise<StudentCommentSummary[]> {
  return apiClient<StudentCommentSummary[]>('/students/comments');
}

/**
 * Upserts a contextual reminder comment for a specific student.
 */
export async function upsertStudentComment(
  studentId: number,
  content: string,
): Promise<StudentCommentSummary> {
  return apiClient<StudentCommentSummary>(`/students/${studentId}/comment`, {
    method: 'POST',
    body: JSON.stringify({ content }),
  });
}

/**
 * Deletes a contextual reminder comment for a specific student.
 */
export async function deleteStudentComment(
  studentId: number,
): Promise<{ success: boolean; deletedCount?: number }> {
  return apiClient<{ success: boolean; deletedCount?: number }>(
    `/students/${studentId}/comment`,
    {
      method: 'DELETE',
    },
  );
}

/**
 * Fetches the currently authenticated user's complete profile,
 * including regional center details and auditor scopes.
 */
export async function fetchUserProfile(): Promise<User> {
  return apiClient<User>('/auth/profile');
}

/**
 * Updates the user's password after validating the current password.
 */
export async function updatePassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ success: boolean; message: string }> {
  return apiClient<{ success: boolean; message: string }>('/auth/password', {
    method: 'PATCH',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

/**
 * Completes the forced initial password change on first login.
 */
export async function updateInitialPassword(
  currentPassword: string,
  newPassword: string,
): Promise<{
  success: boolean;
  message: string;
  accessToken?: string;
  access_token?: string;
  user?: User;
}> {
  return apiClient<{
    success: boolean;
    message: string;
    accessToken?: string;
    access_token?: string;
    user?: User;
  }>('/auth/update-initial-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

/**
 * Updates Focus Mode keyboard shortcuts for the authenticated auditor/user.
 */
export async function updateUserHotkeys(hotkeys: {
  hotkeyValidate: string;
  hotkeyReject: string;
  hotkeySkip: string;
}): Promise<{
  success: boolean;
  message: string;
  hotkeys: {
    hotkeyValidate: string;
    hotkeyReject: string;
    hotkeySkip: string;
  };
  user: User;
}> {
  const result = await apiClient<{
    success: boolean;
    message: string;
    hotkeys: {
      hotkeyValidate: string;
      hotkeyReject: string;
      hotkeySkip: string;
    };
    user: User;
  }>('/users/profile/hotkeys', {
    method: 'PATCH',
    body: JSON.stringify(hotkeys),
  });

  // Update locally stored user if present
  const storedUser = getStoredUser();
  if (storedUser) {
    storedUser.hotkeyValidate = result.hotkeys.hotkeyValidate;
    storedUser.hotkeyReject = result.hotkeys.hotkeyReject;
    storedUser.hotkeySkip = result.hotkeys.hotkeySkip;
    if (typeof window !== 'undefined') {
      localStorage.setItem('user', JSON.stringify(storedUser));
    }
  }

  return result;
}

/**
 * Fetches all dynamic Excel column mappings from the database.
 */
export async function fetchExcelMappings(): Promise<ExcelColumnMapping[]> {
  return apiClient<ExcelColumnMapping[]>('/settings/excel-mapping');
}

/**
 * Updates an Excel column mapping (expected header string, mandatory flag, labels).
 */
export async function updateExcelMapping(
  id: number,
  payload: Partial<Pick<ExcelColumnMapping, 'excelHeader' | 'isRequired' | 'labelFr' | 'labelAr'>>,
): Promise<ExcelColumnMapping> {
  return apiClient<ExcelColumnMapping>(`/settings/excel-mapping/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/**
 * Fetches center digitization progress broken down by specialty and time-based metrics.
 */
export async function fetchCenterProgress(centerId?: number, academicYearId?: number): Promise<CenterProgressResponse> {
  const p = new URLSearchParams();
  if (centerId) p.set('centerId', String(centerId));
  if (academicYearId) p.set('academicYearId', String(academicYearId));
  const query = p.toString() ? `?${p.toString()}` : '';
  const res = await fetchWithAuth(`/analytics/center/progress${query}`);
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || 'Erreur lors de la récupération des analytiques du centre');
  }
  return res.json();
}

/**
 * Initiates a student transfer to another regional center.
 * Transfers are executed directly for authorized roles.
 */
export async function initiateTransfer(payload: {
  studentId: number;
  toCenterId: number;
  reason?: string;
}): Promise<Transfer> {
  return apiClient<Transfer>('/transfers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Retrieves the transfer ledger records.
 */
export async function fetchTransfers(params?: {
  status?: string;
  search?: string;
  academicYearId?: number;
}): Promise<Transfer[]> {
  const query = new URLSearchParams();
  if (params?.status) query.set('status', params.status);
  if (params?.search) query.set('search', params.search);
  if (params?.academicYearId) query.set('academicYearId', params.academicYearId.toString());
  const qStr = query.toString();
  return apiClient<Transfer[]>(`/transfers${qStr ? `?${qStr}` : ''}`);
}

/**
 * Fetches operators belonging to the regional center.
 */
export async function fetchCenterOperators(centerId?: number): Promise<OperatorWithCounts[]> {
  const query = centerId ? `?centerId=${centerId}` : '';
  return apiClient<OperatorWithCounts[]>(`/center/operators${query}`);
}

/**
 * Creates a new operator account for the regional center.
 */
export async function createCenterOperator(
  dto: CreateCenterOperatorDto,
  centerId?: number,
): Promise<User> {
  const query = centerId ? `?centerId=${centerId}` : '';
  return apiClient<User>(`/center/operators${query}`, {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

/**
 * Updates an existing operator account.
 */
export async function updateCenterOperator(
  operatorId: number,
  dto: UpdateCenterOperatorDto,
  centerId?: number,
): Promise<User> {
  const query = centerId ? `?centerId=${centerId}` : '';
  return apiClient<User>(`/center/operators/${operatorId}${query}`, {
    method: 'PATCH',
    body: JSON.stringify(dto),
  });
}

/**
 * Deactivates or removes an operator account from the regional center.
 */
export async function deleteCenterOperator(
  operatorId: number,
  centerId?: number,
): Promise<{ message: string; deactivated?: boolean }> {
  const query = centerId ? `?centerId=${centerId}` : '';
  return apiClient<{ message: string; deactivated?: boolean }>(`/center/operators/${operatorId}${query}`, {
    method: 'DELETE',
  });
}

/**
 * Fetches operator daily productivity analytics and real-time activity tracking.
 */
export async function fetchOperatorAnalytics(
  centerId?: number,
): Promise<OperatorAnalyticsResponse> {
  const query = centerId ? `?centerId=${centerId}` : '';
  return apiClient<OperatorAnalyticsResponse>(`/center/analytics/operators${query}`);
}

/**
 * Retrieves clear-text credentials for all SDED accounts (Auditors and Sub-Auditors)
 * strictly for CENTRAL_ADMIN IT support lookup.
 */
export async function fetchClearPasswords(): Promise<SdedCredentialItem[]> {
  return apiClient<SdedCredentialItem[]>('/admin/clear-passwords');
}

/**
 * Triggers an IT password reset for an SDED user and synchronizes the ItCredentialStore.
 */
export async function resetSdedPassword(
  userId: number,
  customPassword?: string,
): Promise<{
  success: boolean;
  userId: number;
  username: string;
  clearPassword: string;
  updatedAt: string;
}> {
  return apiClient<{
    success: boolean;
    userId: number;
    username: string;
    clearPassword: string;
    updatedAt: string;
  }>(`/admin/clear-passwords/reset/${userId}`, {
    method: 'POST',
    body: JSON.stringify({ customPassword }),
  });
}



