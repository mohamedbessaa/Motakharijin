'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  fetchWithAuth,
  getStoredUser,
  clearStoredAuth,
  fetchAcademicYears,
  rolloverAcademicYear,
  activateAcademicYear,
  deleteAcademicYear,
  fetchDocumentTypes,
  createDocumentType,
  updateDocumentType,
  deleteDocumentType,
  createSpecialtyException,
  deleteSpecialtyException,
  updateUser,
  deleteUser,
  deleteSpecialty,
  deleteRejectionReason,
  fetchCenters,
  createCenter,
  updateCenter,
  toggleCenterStatus,
  fetchCenterStudentList,
  fetchExcelMappings,
  updateExcelMapping,
  clearAllCentersDocuments,
  deleteAllCentersCohorts,
  resetAllCentersVaults,
  fetchUserAuditLogs,
  fetchTransfers,
} from '@/lib/api';
import { useAuth } from '@/providers/auth-provider';
import {
  User,
  Center,
  Student,
  Specialty,
  RejectionReason,
  Role,
  DegreeLevel,
  AcademicYearSummary,
  DocumentType,
  DocumentSpecialtyException,
  ExcelColumnMapping,
  UserAuditLogsResponse,
  UserAuditLogEntry,
  PvReport,
  StudentDocument,
  Transfer,
} from '@/lib/types';
import { TransferStatusBadge } from '@/components/transfers/TransferStatusBadge';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useLanguage } from '@/lib/i18n';
import { IOSToggleSwitch } from '@/components/IOSToggleSwitch';
import { IOSSegmentedControl } from '@/components/IOSSegmentedControl';
import { IOSSheet } from '@/components/IOSSheet';
import { ProfileModal } from '@/components/ProfileModal';
import { UserNavDropdown } from '@/components/layout/UserNavDropdown';
import { RoleBadge } from '@/components/ui/role-badge';
import { AcademicYearPill } from '@/components/layout/academic-year-pill';
import { DynamicIslandToast, ToastMessage } from '@/components/DynamicIslandToast';
import { useSidebar } from '@/hooks/use-sidebar';
import { isUserOnline, formatLastActive } from '@/lib/presence';
import { PrintablePV } from '@/components/shared/printable-pv';
import { QuickLookModal } from '@/components/QuickLookModal';
import {
  Sliders,
  Users,
  UserCircle,
  GraduationCap,
  AlertTriangle,
  Building2,
  MapPin,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  LogOut,
  X,
  Loader2,
  Lock,
  Mail,
  User as UserIcon,
  Tag,
  ChevronRight,
  ChevronLeft,
  Calendar,
  Archive,
  RefreshCw,
  ArrowRight,
  ArrowLeft,
  ArrowLeftRight,
  Clock,
  Sparkles,
  Layers,
  History,
  FileText,
  ExternalLink,
  Trash2,
  Minus,
  ChevronDown,
  Info,
  FolderArchive,
  FileSpreadsheet,
  FileCheck,
  Eye,
  Printer,
  UserX,
  ShieldAlert,
  FileX,
  ArchiveX,
  Globe2,
} from 'lucide-react';

type AdminTab = 'users' | 'specialties' | 'reasons' | 'years' | 'documents' | 'centers' | 'excel-mapping';

function AdminConsoleContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { lang, dir, isRtl, t, localizeField } = useLanguage();
  const { isCollapsed, toggleSidebar } = useSidebar();

  // 1. Current Authenticated Admin
  const { user: currentUser, logout } = useAuth();
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // 2. Tab Navigation (URL-synced with instant client-state switching)
  const [activeTab, setActiveTab] = useState<AdminTab>(
    (searchParams.get('tab') as AdminTab) || 'users'
  );

  useEffect(() => {
    const urlTab = (searchParams.get('tab') as AdminTab) || 'users';
    setActiveTab((prev) => (prev !== urlTab ? urlTab : prev));
  }, [searchParams]);

  // 3. Shared Catalogs & Toast State
  const [centers, setCenters] = useState<Center[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // ==========================================
  // TAB 1: USERS & ACCESS MANAGEMENT
  // ==========================================
  const [usersList, setUsersList] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<string>('ALL');
  const [isNewUserSheetOpen, setIsNewUserSheetOpen] = useState(false);

  // New User Form State
  const [newUsername, setNewUsername] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('Ufc@2026');
  const [newRole, setNewRole] = useState<Role>('CENTER_LICENCE');
  const [newCenterId, setNewCenterId] = useState<number | ''>('');
  const [isSubmittingUser, setIsSubmittingUser] = useState(false);
  const [togglingUserId, setTogglingUserId] = useState<number | null>(null);

  // Edit User Form State
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [isEditUserSheetOpen, setIsEditUserSheetOpen] = useState(false);
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<Role>('CENTER_LICENCE');
  const [editCenterId, setEditCenterId] = useState<number | ''>('');
  const [editPassword, setEditPassword] = useState('');
  const [editIsActive, setEditIsActive] = useState(true);
  const [isSubmittingEditUser, setIsSubmittingEditUser] = useState(false);

  // Deactivation / Soft-Delete Modal State & Auditor Constraint Helpers
  const [deactivationTargetUser, setDeactivationTargetUser] = useState<User | null>(null);
  const [isDeactivationModalOpen, setIsDeactivationModalOpen] = useState(false);
  const [isDeactivatingUser, setIsDeactivatingUser] = useState(false);

  // User Audit Logs Sheet State (50 items per page with date search)
  const [auditTargetUser, setAuditTargetUser] = useState<User | null>(null);
  const [isAuditLogsSheetOpen, setIsAuditLogsSheetOpen] = useState(false);
  const [isLoadingAuditLogs, setIsLoadingAuditLogs] = useState(false);
  const [userAuditData, setUserAuditData] = useState<UserAuditLogsResponse | null>(null);
  const [auditSearchQuery, setAuditSearchQuery] = useState('');
  const [auditDateFilter, setAuditDateFilter] = useState('');
  const [auditPage, setAuditPage] = useState(1);

  const loadUserAuditLogs = useCallback(
    async (userId: number, page = 1, dateOverride?: string) => {
      setIsLoadingAuditLogs(true);
      const targetDate = dateOverride !== undefined ? dateOverride : auditDateFilter;
      try {
        const data = await fetchUserAuditLogs(
          userId,
          page,
          50,
          targetDate ? targetDate : undefined,
        );
        setUserAuditData(data);
        setAuditPage(page);
      } catch (err: any) {
        setToast({
          id: String(Date.now()),
          title: lang === 'ar' ? 'خطأ' : 'Erreur',
          message:
            err.message ||
            (lang === 'ar'
              ? 'تعذر تحميل سجل تدقيق المستخدم'
              : "Impossible de charger l'historique d'audit"),
          type: 'error',
        });
      } finally {
        setIsLoadingAuditLogs(false);
      }
    },
    [auditDateFilter, lang],
  );

  const openUserAuditLogs = useCallback(
    (u: User) => {
      setAuditTargetUser(u);
      setIsAuditLogsSheetOpen(true);
      setUserAuditData(null);
      setAuditSearchQuery('');
      setAuditDateFilter('');
      setAuditPage(1);
      loadUserAuditLogs(u.id, 1, '');
    },
    [loadUserAuditLogs],
  );

  const activeAuditorsCount = useMemo(() => {
    return usersList.filter(
      (u) => u.role === 'CENTRAL_AUDITOR' && u.isActive,
    ).length;
  }, [usersList]);

  const isLastActiveAuditor = useCallback(
    (u: User) => {
      return (
        u.role === 'CENTRAL_AUDITOR' &&
        u.isActive &&
        activeAuditorsCount <= 1
      );
    },
    [activeAuditorsCount],
  );

  const openDeactivationModal = useCallback(
    (u: User) => {
      if (u.role === 'CENTRAL_ADMIN') {
        setToast({
          id: String(Date.now()),
          title: lang === 'ar' ? 'إجراء غير مسموح' : 'Action bloquée',
          message: t('cannotDeactivateAdmin'),
          type: 'error',
        });
        return;
      }
      if (isLastActiveAuditor(u)) {
        setToast({
          id: String(Date.now()),
          title: lang === 'ar' ? 'إجراء غير مسموح' : 'Action bloquée',
          message: t('cannotDeactivateLastAuditor'),
          type: 'error',
        });
        return;
      }
      setDeactivationTargetUser(u);
      setIsDeactivationModalOpen(true);
    },
    [isLastActiveAuditor, lang, t],
  );

  // ==========================================
  // TAB 2: SPECIALTY CATALOG
  // ==========================================
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [specialtiesLoading, setSpecialtiesLoading] = useState(false);
  const [specialtyLevelFilter, setSpecialtyLevelFilter] = useState<'ALL' | DegreeLevel>('ALL');
  const [specialtySearch, setSpecialtySearch] = useState('');
  const [isNewSpecialtySheetOpen, setIsNewSpecialtySheetOpen] = useState(false);

  // New Specialty Form State
  const [newSpecCode, setNewSpecCode] = useState('');
  const [newSpecNameFr, setNewSpecNameFr] = useState('');
  const [newSpecNameAr, setNewSpecNameAr] = useState('');
  const [newSpecLevel, setNewSpecLevel] = useState<DegreeLevel>('L3');
  const [newSpecDomainAr, setNewSpecDomainAr] = useState('');
  const [isSubmittingSpec, setIsSubmittingSpec] = useState(false);

  // ==========================================
  // TAB 3: REJECTION REASONS CATALOG
  // ==========================================
  const [reasons, setReasons] = useState<RejectionReason[]>([]);
  const [reasonsLoading, setReasonsLoading] = useState(false);
  const [isNewReasonSheetOpen, setIsNewReasonSheetOpen] = useState(false);

  // New Rejection Reason Form State
  const [newReasonCode, setNewReasonCode] = useState('');
  const [newReasonLabelFr, setNewReasonLabelFr] = useState('');
  const [newReasonLabelAr, setNewReasonLabelAr] = useState('');
  const [newReasonOrder, setNewReasonOrder] = useState<number>(1);
  const [isSubmittingReason, setIsSubmittingReason] = useState(false);
  const [togglingReasonId, setTogglingReasonId] = useState<number | null>(null);

  // ==========================================
  // TAB 4: ACADEMIC YEARS & ARCHIVES LIFECYCLE
  // ==========================================
  const [academicYears, setAcademicYears] = useState<AcademicYearSummary[]>([]);
  const [yearsLoading, setYearsLoading] = useState(false);
  const [isRolloverSheetOpen, setIsRolloverSheetOpen] = useState(false);
  const [newYearLabel, setNewYearLabel] = useState('');
  const [archiveConfirmText, setArchiveConfirmText] = useState('');
  const [isSubmittingRollover, setIsSubmittingRollover] = useState(false);
  const [rolloverStep, setRolloverStep] = useState(1);
  const [activatingYearId, setActivatingYearId] = useState<number | null>(null);

  const activeAcademicYear = useMemo(() => {
    return academicYears.find((y) => y.isCurrent) || null;
  }, [academicYears]);

  const suggestNextYearLabel = (currentLabel?: string) => {
    if (currentLabel) {
      const parts = currentLabel.split('-');
      if (parts.length === 2 && !isNaN(Number(parts[1]))) {
        const nextStart = Number(parts[1]);
        return `${nextStart}-${nextStart + 1}`;
      }
    }
    const currentCalendarYear = new Date().getFullYear();
    return `${currentCalendarYear}-${currentCalendarYear + 1}`;
  };

  const parseStartYear = (label: string): number => {
    const parts = label.split('-');
    const parsed = parseInt(parts[0], 10);
    return !isNaN(parsed) && parsed >= 2000 ? parsed : new Date().getFullYear();
  };

  const handleStepYear = (delta: number) => {
    const currentStart = parseStartYear(newYearLabel || suggestNextYearLabel(activeAcademicYear?.label));
    const nextStart = Math.max(2020, Math.min(2050, currentStart + delta));
    setNewYearLabel(`${nextStart}-${nextStart + 1}`);
  };

  const twinYearsOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const startRange = Math.min(2023, currentYear - 3);
    const endRange = currentYear + 15;
    const recLabel = suggestNextYearLabel(activeAcademicYear?.label);

    const list: { value: string; label: string; isRecommended?: boolean }[] = [];
    for (let y = startRange; y <= endRange; y++) {
      const val = `${y}-${y + 1}`;
      const isRec = val === recLabel;
      list.push({
        value: val,
        label: isRec ? `${val} • Promotion suivante recommandée` : val,
        isRecommended: isRec,
      });
    }
    return list;
  }, [activeAcademicYear]);

  // Option 1: Selected Academic Year for In-Console PV, Dossiers & Transfers Consultation
  const [selectedArchiveYear, setSelectedArchiveYear] = useState<AcademicYearSummary | null>(null);
  const [archiveSubTab, setArchiveSubTab] = useState<'pv' | 'dossiers' | 'transfers'>('pv');

  // Archive Transfers state
  const [archiveTransfers, setArchiveTransfers] = useState<Transfer[]>([]);
  const [archiveTransfersLoading, setArchiveTransfersLoading] = useState(false);
  const [archiveTransfersSearch, setArchiveTransfersSearch] = useState('');
  const [archiveTransfersCenterId, setArchiveTransfersCenterId] = useState<number | ''>('');
  const [archiveTransfersStatus, setArchiveTransfersStatus] = useState<string>('ALL');

  // Archive PV generation state
  const [archivePvCenterId, setArchivePvCenterId] = useState<number | 'ALL' | ''>('');
  const [archivePvLevel, setArchivePvLevel] = useState<DegreeLevel>('L3');
  const [archivePvReport, setArchivePvReport] = useState<PvReport | null>(null);
  const [archivePvLoading, setArchivePvLoading] = useState(false);

  // Archive Dossiers state
  const [archiveDossierCenterId, setArchiveDossierCenterId] = useState<number | ''>('');
  const [archiveDossierLevel, setArchiveDossierLevel] = useState<DegreeLevel | ''>('');
  const [archiveDossierSearch, setArchiveDossierSearch] = useState('');
  const [archiveDossierStudents, setArchiveDossierStudents] = useState<Student[]>([]);
  const [archiveDossierLoading, setArchiveDossierLoading] = useState(false);
  const [inspectingDossierStudent, setInspectingDossierStudent] = useState<Student | null>(null);
  const [isDossierSheetOpen, setIsDossierSheetOpen] = useState(false);
  const [quickLookDoc, setQuickLookDoc] = useState<StudentDocument | null>(null);
  const [isQuickLookOpen, setIsQuickLookOpen] = useState(false);

  const handleOpenRolloverSheet = () => {
    setNewYearLabel(suggestNextYearLabel(activeAcademicYear?.label));
    setArchiveConfirmText('');
    setIsRolloverSheetOpen(true);
  };

  // ==========================================
  // TAB 5: DOCUMENT RULES & SPECIALTY EXCEPTIONS
  // ==========================================
  const [documentTypes, setDocumentTypes] = useState<DocumentType[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docSearch, setDocSearch] = useState('');
  const [selectedDocTypeForExceptions, setSelectedDocTypeForExceptions] = useState<DocumentType | null>(null);
  const [isExceptionsSheetOpen, setIsExceptionsSheetOpen] = useState(false);
  const [isAddingException, setIsAddingException] = useState(false);
  const [newExceptionSpecialtyId, setNewExceptionSpecialtyId] = useState<string>('');
  const [newExceptionIsMandatory, setNewExceptionIsMandatory] = useState<boolean>(true);
  const [isSubmittingException, setIsSubmittingException] = useState(false);

  // Create New Document Type Sheet State
  const [isNewDocSheetOpen, setIsNewDocSheetOpen] = useState(false);
  const [newDocCode, setNewDocCode] = useState('');
  const [newDocNameFr, setNewDocNameFr] = useState('');
  const [newDocNameAr, setNewDocNameAr] = useState('');
  const [newDocOrder, setNewDocOrder] = useState<number>(1);
  const [newDocL3, setNewDocL3] = useState(true);
  const [newDocM2, setNewDocM2] = useState(true);
  const [newDocActive, setNewDocActive] = useState(true);
  const [isSubmittingDoc, setIsSubmittingDoc] = useState(false);
  const [togglingDocId, setTogglingDocId] = useState<number | null>(null);

  // ==========================================
  // TAB 6: REGIONAL CENTERS MANAGEMENT
  // ==========================================
  const [centersLoading, setCentersLoading] = useState(false);
  const [centerSearch, setCenterSearch] = useState('');
  const [isCenterSheetOpen, setIsCenterSheetOpen] = useState(false);
  const [editingCenter, setEditingCenter] = useState<Center | null>(null);
  const [centerCode, setCenterCode] = useState('');
  const [centerNameFr, setCenterNameFr] = useState('');
  const [centerNameAr, setCenterNameAr] = useState('');
  const [centerLevel, setCenterLevel] = useState<DegreeLevel | ''>('');
  const [centerIsActive, setCenterIsActive] = useState(true);
  const [isSubmittingCenter, setIsSubmittingCenter] = useState(false);
  const [togglingCenterId, setTogglingCenterId] = useState<number | null>(null);

  // Center Vault Inspector State (Decoupled Vaults)
  const [selectedVaultCenter, setSelectedVaultCenter] = useState<Center | null>(null);
  const [vaultStudents, setVaultStudents] = useState<Student[]>([]);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [isVaultSheetOpen, setIsVaultSheetOpen] = useState(false);
  const [vaultSearch, setVaultSearch] = useState('');

  // Global Danger Zone State (Impacts all centers simultaneously)
  const [isGlobalDangerModalOpen, setIsGlobalDangerModalOpen] = useState(false);
  const [activeGlobalDangerAction, setActiveGlobalDangerAction] = useState<'DOCUMENTS' | 'COHORT' | 'VAULT' | null>(null);
  const [globalDangerConfirmation, setGlobalDangerConfirmation] = useState('');
  const [isExecutingGlobalDanger, setIsExecutingGlobalDanger] = useState(false);

  const totalNationalStudents = useMemo(() => {
    return centers.reduce((acc, c) => acc + (c.studentCount ?? 0), 0);
  }, [centers]);

  const totalNationalDocuments = useMemo(() => {
    return centers.reduce((acc, c) => acc + (c.documentsCount ?? 0), 0);
  }, [centers]);

  const handleOpenCenterVault = async (center: Center) => {
    setSelectedVaultCenter(center);
    setVaultSearch('');
    setIsVaultSheetOpen(true);
    setVaultLoading(true);
    try {
      const res = await fetchCenterStudentList({ centerId: center.id });
      setVaultStudents(res.students || []);
    } catch (err: any) {
      console.error('Failed to load center vault students:', err);
      setVaultStudents([]);
    } finally {
      setVaultLoading(false);
    }
  };

  // ==========================================
  // TAB 7: EXCEL COLUMN MAPPINGS CONFIGURATION
  // ==========================================
  const [excelMappings, setExcelMappings] = useState<ExcelColumnMapping[]>([]);
  const [excelMappingsLoading, setExcelMappingsLoading] = useState(false);
  const [excelMappingSearch, setExcelMappingSearch] = useState('');
  const [editingMapping, setEditingMapping] = useState<ExcelColumnMapping | null>(null);
  const [isEditMappingSheetOpen, setIsEditMappingSheetOpen] = useState(false);
  const [editHeaderInput, setEditHeaderInput] = useState('');
  const [editIsRequired, setEditIsRequired] = useState(true);
  const [editLabelFr, setEditLabelFr] = useState('');
  const [editLabelAr, setEditLabelAr] = useState('');
  const [isSavingMapping, setIsSavingMapping] = useState(false);
  const [togglingMappingId, setTogglingMappingId] = useState<number | null>(null);

  const fetchExcelMappingsList = useCallback(async (showLoading = false) => {
    if (showLoading) setExcelMappingsLoading(true);
    try {
      const data = await fetchExcelMappings();
      setExcelMappings(data);
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ' : 'Erreur',
        message: err.message || (lang === 'ar' ? 'فشل تحميل إعدادات أعمدة Excel' : 'Impossible de charger les mappages Excel'),
        type: 'error',
      });
    } finally {
      if (showLoading) setExcelMappingsLoading(false);
    }
  }, [lang]);

  const handleToggleMappingRequired = async (mapping: ExcelColumnMapping) => {
    setTogglingMappingId(mapping.id);
    const newStatus = !mapping.isRequired;
    try {
      const updated = await updateExcelMapping(mapping.id, { isRequired: newStatus });
      setExcelMappings((prev) =>
        prev.map((m) => (m.id === mapping.id ? updated : m)),
      );
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تم التحديث' : 'Mis à jour',
        message: `${mapping.dbField} : ${newStatus ? (lang === 'ar' ? 'إلزامي' : 'Obligatoire') : (lang === 'ar' ? 'اختياري' : 'Optionnel')}`,
        type: 'success',
      });
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ' : 'Erreur',
        message: err.message || (lang === 'ar' ? 'فشل تعديل الحالة' : 'Impossible de mettre à jour le statut'),
        type: 'error',
      });
    } finally {
      setTogglingMappingId(null);
    }
  };

  const handleOpenEditMapping = (mapping: ExcelColumnMapping) => {
    setEditingMapping(mapping);
    setEditHeaderInput(mapping.excelHeader);
    setEditIsRequired(mapping.isRequired);
    setEditLabelFr(mapping.labelFr);
    setEditLabelAr(mapping.labelAr);
    setIsEditMappingSheetOpen(true);
  };

  const handleSaveMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMapping) return;
    if (!editHeaderInput.trim()) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تنبيه' : 'Attention',
        message: lang === 'ar' ? 'عنوان العمود لا يمكن أن يكون فارغاً' : "L'en-tête Excel ne peut pas être vide",
        type: 'error',
      });
      return;
    }
    setIsSavingMapping(true);
    try {
      const updated = await updateExcelMapping(editingMapping.id, {
        excelHeader: editHeaderInput.trim(),
        isRequired: editIsRequired,
        labelFr: editLabelFr.trim() || editingMapping.labelFr,
        labelAr: editLabelAr.trim() || editingMapping.labelAr,
      });
      setExcelMappings((prev) =>
        prev.map((m) => (m.id === editingMapping.id ? updated : m)),
      );
      setIsEditMappingSheetOpen(false);
      setEditingMapping(null);
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تم الحفظ' : 'Succès',
        message: t('excelMappingSavedSuccess'),
        type: 'success',
      });
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ' : 'Erreur',
        message: err.message || t('excelMappingSaveError'),
        type: 'error',
      });
    } finally {
      setIsSavingMapping(false);
    }
  };

  // Helper to switch active settings tab instantly without RSC server roundtrip
  const setTab = (tab: AdminTab) => {
    setActiveTab(tab);
    if (tab !== 'years') {
      setSelectedArchiveYear(null);
    }
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      p.set('tab', tab);
      if (tab !== 'years') {
        p.delete('academicYearId');
      }
      window.history.pushState(null, '', `?${p.toString()}`);
    }
  };

  // Auth Guard
  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role !== 'CENTRAL_ADMIN') {
      router.push('/');
    }
  }, [currentUser, router]);

  // Load Centers Catalog
  const fetchCentersCatalog = useCallback(async (showLoading = false) => {
    if (showLoading) setCentersLoading(true);
    try {
      const data = await fetchCenters();
      setCenters(data);
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message || 'Impossible de charger les centres régionaux',
        type: 'error',
      });
    } finally {
      if (showLoading) setCentersLoading(false);
    }
  }, []);

  // ==========================================
  // FETCHERS
  // ==========================================
  const fetchUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const res = await fetchWithAuth('/auth/users');
      if (!res.ok) throw new Error('Impossible de charger les utilisateurs');
      setUsersList(await res.json());
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message,
        type: 'error',
      });
    } finally {
      setUsersLoading(false);
    }
  }, []);

  const fetchSpecialties = useCallback(async () => {
    setSpecialtiesLoading(true);
    try {
      const p = specialtyLevelFilter !== 'ALL' ? `?level=${specialtyLevelFilter}` : '';
      const res = await fetchWithAuth(`/centers/specialties${p}`);
      if (!res.ok) throw new Error('Impossible de charger les spécialités');
      setSpecialties(await res.json());
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message,
        type: 'error',
      });
    } finally {
      setSpecialtiesLoading(false);
    }
  }, [specialtyLevelFilter]);

  const fetchReasons = useCallback(async () => {
    setReasonsLoading(true);
    try {
      const res = await fetchWithAuth('/audit/rejection-reasons?all=true');
      if (!res.ok) throw new Error('Impossible de charger les motifs de rejet');
      setReasons(await res.json());
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message,
        type: 'error',
      });
    } finally {
      setReasonsLoading(false);
    }
  }, []);

  const fetchYears = useCallback(async () => {
    setYearsLoading(true);
    try {
      const data = await fetchAcademicYears();
      setAcademicYears(data);
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message || 'Impossible de charger les années académiques.',
        type: 'error',
      });
    } finally {
      setYearsLoading(false);
    }
  }, []);

  const fetchDocs = useCallback(async () => {
    setDocsLoading(true);
    try {
      const data = await fetchDocumentTypes();
      setDocumentTypes(data);
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message || 'Impossible de charger les règles documentaires.',
        type: 'error',
      });
    } finally {
      setDocsLoading(false);
    }
  }, []);

  const handleRollover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (archiveConfirmText.trim().toUpperCase() !== 'ARCHIVER') return;
    if (!newYearLabel.trim()) return;

    setIsSubmittingRollover(true);
    setRolloverStep(1);
    const timer1 = setTimeout(() => setRolloverStep(2), 1100);
    const timer2 = setTimeout(() => setRolloverStep(3), 2400);

    try {
      const res = await rolloverAcademicYear(newYearLabel.trim());
      setToast({
        id: String(Date.now()),
        title: 'Campagne Clôturée avec Succès',
        message: res.message || `L'année ${res.newYear.label} est désormais active.`,
        type: 'success',
      });
      setIsRolloverSheetOpen(false);
      setArchiveConfirmText('');
      await fetchYears();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Échec de la clôture',
        message: err.message,
        type: 'error',
      });
    } finally {
      clearTimeout(timer1);
      clearTimeout(timer2);
      setIsSubmittingRollover(false);
    }
  };

  const handleActivateYear = async (year: AcademicYearSummary) => {
    if (year.isCurrent) return;
    if (year.status === 'ARCHIVED' || year.status === 'CLOSED' || year.archivedAt) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'إجراء غير مسموح' : 'Action non autorisée',
        message: lang === 'ar'
          ? 'لا يمكن إعادة تنشيط سنة جامعية مؤرشفة ومختومة.'
          : 'Impossible de réactiver une année universitaire clôturée et archivée.',
        type: 'error',
      });
      return;
    }
    const ok = window.confirm(
      `Confirmez-vous la réactivation de l'année universitaire ${year.label} comme campagne active ?\n\nToutes les autres années seront basculées en archives lecture seule.`
    );
    if (!ok) return;

    setActivatingYearId(year.id);
    try {
      const res = await activateAcademicYear(year.id);
      setToast({
        id: String(Date.now()),
        title: 'Année Réactivée',
        message: res.message,
        type: 'success',
      });
      await fetchYears();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message,
        type: 'error',
      });
    } finally {
      setActivatingYearId(null);
    }
  };

  // ==========================================
  // IN-CONSOLE ARCHIVE & PV CONSULTATION (OPTION 1)
  // ==========================================
  const handleOpenArchiveView = (year: AcademicYearSummary) => {
    setSelectedArchiveYear(year);
    setArchiveSubTab('pv');
    setArchivePvReport(null);
    setArchiveDossierStudents([]);
    setArchiveTransfers([]);
    setInspectingDossierStudent(null);
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      p.set('tab', 'years');
      p.set('academicYearId', String(year.id));
      window.history.pushState({ academicYearId: year.id }, '', `?${p.toString()}`);
    }
  };

  const handleCloseArchiveView = () => {
    setSelectedArchiveYear(null);
    setArchivePvReport(null);
    setArchiveDossierStudents([]);
    setArchiveTransfers([]);
    setInspectingDossierStudent(null);
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      p.delete('academicYearId');
      window.history.pushState({}, '', `?${p.toString()}`);
    }
  };

  const loadArchiveDossierStudents = useCallback(async () => {
    if (!selectedArchiveYear) return;
    setArchiveDossierLoading(true);
    try {
      const res = await fetchCenterStudentList({
        academicYearId: selectedArchiveYear.id,
        centerId: archiveDossierCenterId ? Number(archiveDossierCenterId) : undefined,
        level: archiveDossierLevel || undefined,
        search: archiveDossierSearch || undefined,
        limit: 50,
      });
      setArchiveDossierStudents(res.students || []);
    } catch (err: any) {
      console.error('Failed to load archive dossier students:', err);
      setArchiveDossierStudents([]);
    } finally {
      setArchiveDossierLoading(false);
    }
  }, [selectedArchiveYear, archiveDossierCenterId, archiveDossierLevel, archiveDossierSearch]);

  useEffect(() => {
    if (selectedArchiveYear && archiveSubTab === 'dossiers') {
      loadArchiveDossierStudents();
    }
  }, [selectedArchiveYear, archiveSubTab, loadArchiveDossierStudents]);

  const loadArchiveTransfers = useCallback(async () => {
    if (!selectedArchiveYear) return;
    setArchiveTransfersLoading(true);
    try {
      const data = await fetchTransfers({
        academicYearId: selectedArchiveYear.id,
        search: archiveTransfersSearch || undefined,
        status: archiveTransfersStatus !== 'ALL' ? archiveTransfersStatus : undefined,
      });
      if (archiveTransfersCenterId) {
        const cId = Number(archiveTransfersCenterId);
        setArchiveTransfers(data.filter((t) => t.fromCenterId === cId || t.toCenterId === cId));
      } else {
        setArchiveTransfers(data);
      }
    } catch (err: any) {
      console.error('Failed to load archive transfers:', err);
      setArchiveTransfers([]);
    } finally {
      setArchiveTransfersLoading(false);
    }
  }, [selectedArchiveYear, archiveTransfersSearch, archiveTransfersStatus, archiveTransfersCenterId]);

  useEffect(() => {
    if (selectedArchiveYear && archiveSubTab === 'transfers') {
      loadArchiveTransfers();
    }
  }, [selectedArchiveYear, archiveSubTab, loadArchiveTransfers]);

  const handleInspectArchiveTransferStudent = async (studentId: number) => {
    try {
      const res = await fetchWithAuth(`/students/${studentId}`);
      if (res.ok) {
        const fullStudent = await res.json();
        setInspectingDossierStudent(fullStudent);
        setIsDossierSheetOpen(true);
      }
    } catch (err) {
      console.error('Failed to load student details for archive inspection:', err);
    }
  };

  const handleGenerateArchivePv = async () => {
    if (!selectedArchiveYear) return;
    if (!archivePvCenterId) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'المركز مطلوب' : 'Centre requis',
        message:
          lang === 'ar'
            ? 'يرجى اختيار مركز جهوي أو تحديد جميع المراكز لإعداد محضر المداولات.'
            : 'Veuillez sélectionner un centre régional ou tous les centres pour générer le PV officiel.',
        type: 'warning',
      });
      return;
    }
    setArchivePvLoading(true);
    try {
      const centerParam = archivePvCenterId !== 'ALL' ? `centerId=${archivePvCenterId}&` : '';
      const res = await fetchWithAuth(
        `/analytics/pv-report?${centerParam}level=${archivePvLevel}&academicYearId=${selectedArchiveYear.id}`,
      );
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Erreur lors de la génération du PV');
      }
      const data: PvReport = await res.json();
      setArchivePvReport(data);
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur PV',
        message: err.message || 'Erreur inattendue',
        type: 'error',
      });
    } finally {
      setArchivePvLoading(false);
    }
  };

  // Sync selectedArchiveYear from URL parameter on initial load
  useEffect(() => {
    if (activeTab === 'years' && academicYears.length > 0) {
      const yearIdParam = searchParams.get('academicYearId');
      if (yearIdParam) {
        const target = academicYears.find((y) => y.id === Number(yearIdParam));
        if (target) {
          setSelectedArchiveYear(target);
        }
      }
    }
  }, [searchParams, activeTab, academicYears]);

  // Synchronize with browser Back and Forward history navigation
  useEffect(() => {
    const handlePopState = () => {
      if (typeof window === 'undefined') return;
      const p = new URLSearchParams(window.location.search);
      const tabParam = (p.get('tab') as AdminTab) || 'users';
      setActiveTab(tabParam);
      const yearId = p.get('academicYearId');
      if (yearId && academicYears.length > 0) {
        const target = academicYears.find((y) => y.id === Number(yearId));
        setSelectedArchiveYear(target || null);
      } else {
        setSelectedArchiveYear(null);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [academicYears]);

  // One-time catalog loader on initial mount (prevents redundant fetch storm on every tab switch)
  const hasLoadedInitialCatalogs = useRef(false);
  useEffect(() => {
    if (!currentUser || hasLoadedInitialCatalogs.current) return;
    hasLoadedInitialCatalogs.current = true;
    fetchCentersCatalog();
    fetchYears();
    fetchDocs();
    fetchExcelMappingsList();
  }, [currentUser, fetchCentersCatalog, fetchYears, fetchDocs, fetchExcelMappingsList]);

  // Tab-specific data fetching on tab activation (only queries if data has not yet loaded)
  useEffect(() => {
    if (!currentUser) return;
    if (activeTab === 'users') {
      if (usersList.length === 0) fetchUsers();
    } else if (activeTab === 'specialties') {
      if (specialties.length === 0) fetchSpecialties();
    } else if (activeTab === 'reasons') {
      if (reasons.length === 0) fetchReasons();
    } else if (activeTab === 'years') {
      if (academicYears.length === 0) fetchYears();
    } else if (activeTab === 'documents') {
      if (documentTypes.length === 0) fetchDocs();
      if (specialties.length === 0) fetchSpecialties();
    } else if (activeTab === 'centers') {
      if (centers.length === 0) fetchCentersCatalog(true);
    } else if (activeTab === 'excel-mapping') {
      if (excelMappings.length === 0) fetchExcelMappingsList(true);
    }
  }, [
    activeTab,
    currentUser,
    usersList.length,
    specialties.length,
    reasons.length,
    academicYears.length,
    documentTypes.length,
    centers.length,
    excelMappings.length,
    fetchUsers,
    fetchSpecialties,
    fetchReasons,
    fetchYears,
    fetchDocs,
    fetchCentersCatalog,
    fetchExcelMappingsList,
  ]);

  // ==========================================
  // TOGGLE & DEACTIVATION HANDLERS
  // ==========================================
  const handleToggleUserStatus = async (userId: number, currentStatus: boolean) => {
    const targetUser = usersList.find((u) => u.id === userId);
    // If currently active, deactivation requires governance safeguard check
    if (currentStatus && targetUser) {
      if (targetUser.role === 'CENTRAL_ADMIN') {
        setToast({
          id: String(Date.now()),
          title: lang === 'ar' ? 'إجراء غير مسموح' : 'Action bloquée',
          message: t('cannotDeactivateAdmin'),
          type: 'error',
        });
        return;
      }
      if (isLastActiveAuditor(targetUser)) {
        setToast({
          id: String(Date.now()),
          title: lang === 'ar' ? 'إجراء غير مسموح' : 'Action bloquée',
          message: t('cannotDeactivateLastAuditor'),
          type: 'error',
        });
        return;
      }
      openDeactivationModal(targetUser);
      return;
    }

    // Reactivation can happen directly
    setTogglingUserId(userId);
    try {
      const res = await fetchWithAuth(`/auth/users/${userId}/toggle-status`, {
        method: 'PATCH',
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Erreur lors du changement de statut');
      }
      const updated = await res.json();

      setUsersList((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, isActive: updated.isActive } : u)),
      );

      setToast({
        id: String(Date.now()),
        title: updated.isActive
          ? (lang === 'ar' ? 'تم تفعيل الحساب' : 'Compte Activé')
          : (lang === 'ar' ? 'تم تعطيل الحساب' : 'Compte Désactivé'),
        message: updated.isActive
          ? `${lang === 'ar' ? 'تم تفعيل الوصول لـ' : 'Accès rétabli pour'} ${updated.username}.`
          : `${lang === 'ar' ? 'تم تعطيل حساب' : 'Accès suspendu pour'} ${updated.username}.`,
        type: updated.isActive ? 'success' : 'warning',
      });
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ' : 'Erreur',
        message: err.message,
        type: 'error',
      });
    } finally {
      setTogglingUserId(null);
    }
  };

  const handleConfirmDeactivation = async () => {
    if (!deactivationTargetUser) return;
    if (deactivationTargetUser.role === 'CENTRAL_ADMIN') {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'إجراء غير مسموح' : 'Action bloquée',
        message: t('cannotDeactivateAdmin'),
        type: 'error',
      });
      setIsDeactivationModalOpen(false);
      return;
    }
    if (isLastActiveAuditor(deactivationTargetUser)) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'إجراء غير مسموح' : 'Action bloquée',
        message: t('cannotDeactivateLastAuditor'),
        type: 'error',
      });
      setIsDeactivationModalOpen(false);
      return;
    }

    setIsDeactivatingUser(true);
    try {
      const res = await fetchWithAuth(`/auth/users/${deactivationTargetUser.id}/toggle-status`, {
        method: 'PATCH',
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Erreur lors de la désactivation');
      }
      const updated = await res.json();

      setUsersList((prev) =>
        prev.map((u) =>
          u.id === deactivationTargetUser.id ? { ...u, isActive: updated.isActive } : u,
        ),
      );

      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تم تعطيل الحساب' : 'Compte Désactivé',
        message: `${lang === 'ar' ? 'تم تعطيل حساب' : 'Accès suspendu pour'} ${
          updated.fullName || updated.username
        }. ${t('softDeletePreservedNote')}`,
        type: 'warning',
      });

      setIsDeactivationModalOpen(false);
      setDeactivationTargetUser(null);
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ' : 'Erreur',
        message: err.message,
        type: 'error',
      });
    } finally {
      setIsDeactivatingUser(false);
    }
  };

  const handleToggleReasonStatus = async (reasonId: number, currentStatus: boolean) => {
    setTogglingReasonId(reasonId);
    try {
      const res = await fetchWithAuth(`/audit/rejection-reasons/${reasonId}/toggle-status`, {
        method: 'PATCH',
      });
      if (!res.ok) throw new Error('Erreur lors du changement de statut');
      const updated = await res.json();

      setReasons((prev) =>
        prev.map((r) => (r.id === reasonId ? { ...r, isActive: updated.isActive } : r)),
      );

      setToast({
        id: String(Date.now()),
        title: updated.isActive ? 'Motif Activé' : 'Motif Désactivé',
        message: `Le motif officiel "${updated.labelFr}" a été mis à jour.`,
        type: updated.isActive ? 'success' : 'info',
      });
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message,
        type: 'error',
      });
    } finally {
      setTogglingReasonId(null);
    }
  };

  const handleToggleCenterStatus = async (centerId: number) => {
    setTogglingCenterId(centerId);
    try {
      const updated = await toggleCenterStatus(centerId);
      setCenters((prev) =>
        prev.map((c) =>
          c.id === centerId
            ? {
                ...c,
                isActive: updated.isActive,
                studentCount: updated.studentCount,
                operatorCount: updated.operatorCount,
              }
            : c,
        ),
      );
      setToast({
        id: String(Date.now()),
        title: updated.isActive ? 'Centre Activé' : 'Centre Désactivé',
        message: `Le centre "${updated.nameFr}" est désormais ${updated.isActive ? 'actif' : 'inactif'}.`,
        type: updated.isActive ? 'success' : 'warning',
      });
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message || 'Impossible de modifier le statut du centre',
        type: 'error',
      });
    } finally {
      setTogglingCenterId(null);
    }
  };

  // ==========================================
  // REGIONAL CENTERS MODAL & CRUD HANDLERS
  // ==========================================
  const handleOpenCreateCenter = () => {
    setEditingCenter(null);
    setCenterCode('');
    setCenterNameFr('');
    setCenterNameAr('');
    setCenterLevel('');
    setCenterIsActive(true);
    setIsCenterSheetOpen(true);
  };

  const handleOpenEditCenter = (center: Center) => {
    setEditingCenter(center);
    setCenterCode(center.code);
    setCenterNameFr(center.nameFr);
    setCenterNameAr(center.nameAr);
    setCenterLevel((center.level as any) || '');
    setCenterIsActive(center.isActive);
    setIsCenterSheetOpen(true);
  };

  const handleSaveCenter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!centerCode.trim() || !centerNameFr.trim() || !centerNameAr.trim()) {
      setToast({
        id: String(Date.now()),
        title: 'Champs requis',
        message: 'Veuillez renseigner le code technique, le nom en français et le nom en arabe.',
        type: 'warning',
      });
      return;
    }

    setIsSubmittingCenter(true);
    try {
      if (editingCenter) {
        const updated = await updateCenter(editingCenter.id, {
          nameFr: centerNameFr.trim(),
          nameAr: centerNameAr.trim(),
          level: (centerLevel as DegreeLevel) || undefined,
          isActive: centerIsActive,
        });
        setToast({
          id: String(Date.now()),
          title: 'Centre mis à jour',
          message: `Le centre "${updated.nameFr}" a été modifié avec succès.`,
          type: 'success',
        });
      } else {
        const created = await createCenter({
          code: centerCode.trim().toUpperCase().replace(/\s+/g, '_'),
          nameFr: centerNameFr.trim(),
          nameAr: centerNameAr.trim(),
          level: (centerLevel as DegreeLevel) || undefined,
          isActive: centerIsActive,
        });
        setToast({
          id: String(Date.now()),
          title: 'Centre régional créé',
          message: `Le centre "${created.nameFr}" (${created.code}) a été ajouté aux centres officiels de l'UFC.`,
          type: 'success',
        });
      }
      setIsCenterSheetOpen(false);
      await fetchCentersCatalog();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message || 'Échec de l’opération sur le centre régional',
        type: 'error',
      });
    } finally {
      setIsSubmittingCenter(false);
    }
  };

  // ==========================================
  // GLOBAL DANGER ZONE HANDLERS (ALL CENTERS)
  // ==========================================
  const EXPECTED_GLOBAL_DANGER_CODE = 'SUPPRIMER-TOUS-LES-CENTRES';
  const isGlobalDangerCodeMatch = globalDangerConfirmation.trim() === EXPECTED_GLOBAL_DANGER_CODE;

  const handleOpenGlobalDangerModal = (action?: 'DOCUMENTS' | 'COHORT' | 'VAULT') => {
    setActiveGlobalDangerAction(action || null);
    setGlobalDangerConfirmation('');
    setIsGlobalDangerModalOpen(true);
  };

  const handleCloseGlobalDangerModal = () => {
    if (isExecutingGlobalDanger) return;
    setIsGlobalDangerModalOpen(false);
    setActiveGlobalDangerAction(null);
    setGlobalDangerConfirmation('');
  };

  const handleExecuteGlobalDanger = async () => {
    if (!activeGlobalDangerAction || !isGlobalDangerCodeMatch || isExecutingGlobalDanger) return;

    setIsExecutingGlobalDanger(true);
    try {
      if (activeGlobalDangerAction === 'DOCUMENTS') {
        const res = await clearAllCentersDocuments();
        setToast({
          id: String(Date.now()),
          title: lang === 'ar' ? 'تفريغ كافة الخزائن' : 'Coffres-forts vidés',
          message: res.message,
          type: 'success',
        });
      } else if (activeGlobalDangerAction === 'COHORT') {
        const res = await deleteAllCentersCohorts();
        setToast({
          id: String(Date.now()),
          title: lang === 'ar' ? 'حذف كافة الدفعات' : 'Toutes les cohortes supprimées',
          message: res.message,
          type: 'success',
        });
      } else if (activeGlobalDangerAction === 'VAULT') {
        const res = await resetAllCentersVaults();
        setToast({
          id: String(Date.now()),
          title: lang === 'ar' ? 'إعادة ضبط وطنية شاملة' : 'Réinitialisation nationale totale',
          message: res.message,
          type: 'success',
        });
      }

      handleCloseGlobalDangerModal();
      await fetchCentersCatalog();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'فشل الإجراء الشامل' : 'Échec de l’opération globale',
        message: err.message || (lang === 'ar' ? 'حدث خطأ أثناء تنفيذ الحذف.' : 'Erreur lors de la suppression.'),
        type: 'error',
      });
    } finally {
      setIsExecutingGlobalDanger(false);
    }
  };

  // ==========================================
  // CREATION HANDLERS
  // ==========================================
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername || !newFullName) {
      setToast({
        id: String(Date.now()),
        title: 'Champs requis',
        message: 'Le nom d’utilisateur et le nom complet sont obligatoires.',
        type: 'warning',
      });
      return;
    }

    if ((newRole === 'CENTER_LICENCE' || newRole === 'CENTER_MASTER' || newRole === 'SUPER_OPERATOR') && !newCenterId) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'المركز مطلوب' : 'Centre requis',
        message: lang === 'ar' ? 'يجب اختيار مركز جهوي لهذا الحساب.' : 'Un centre régional doit obligatoirement être sélectionné pour un compte de centre.',
        type: 'warning',
      });
      return;
    }

    setIsSubmittingUser(true);
    try {
      const res = await fetchWithAuth('/auth/users', {
        method: 'POST',
        body: JSON.stringify({
          username: newUsername.trim(),
          fullName: newFullName.trim(),
          email: newEmail.trim() || undefined,
          password: newPassword.trim() || undefined,
          role: newRole,
          centerId: newCenterId ? Number(newCenterId) : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Erreur lors de la création');

      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تم إنشاء المستخدم بنجاح' : 'Utilisateur créé avec succès',
        message: lang === 'ar' ? `الحساب ${data.username} جاهز للاستخدام.` : `Le compte ${data.username} est prêt à être utilisé.`,
        type: 'success',
      });

      setIsNewUserSheetOpen(false);
      setNewUsername('');
      setNewFullName('');
      setNewEmail('');
      setNewPassword('Ufc@2026');
      setNewCenterId('');
      fetchUsers();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ' : 'Erreur',
        message: err.message,
        type: 'error',
      });
    } finally {
      setIsSubmittingUser(false);
    }
  };

  const openEditUserModal = (u: User) => {
    setEditingUser(u);
    setEditFullName(u.fullName || '');
    setEditEmail(u.email || '');
    setEditRole(u.role);
    setEditCenterId(u.centerId || '');
    setEditPassword('');
    setEditIsActive(u.isActive);
    setIsEditUserSheetOpen(true);
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!editFullName.trim()) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'حقل إجباري' : 'Champ requis',
        message: lang === 'ar' ? 'الاسم الكامل مطلوب.' : 'Le nom complet est obligatoire.',
        type: 'warning',
      });
      return;
    }

    const isCenterRole =
      editRole === 'CENTER_LICENCE' ||
      editRole === 'CENTER_MASTER' ||
      editRole === 'SUPER_OPERATOR';

    if (isCenterRole && !editCenterId) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'المركز مطلوب' : 'Centre requis',
        message: lang === 'ar' ? 'يجب اختيار مركز جهوي لهذا الحساب.' : 'Un centre régional doit obligatoirement être sélectionné pour un compte de centre.',
        type: 'warning',
      });
      return;
    }

    setIsSubmittingEditUser(true);
    try {
      await updateUser(editingUser.id, {
        fullName: editFullName.trim(),
        email: editEmail.trim() || undefined,
        role: editRole,
        centerId: isCenterRole ? Number(editCenterId) || null : null,
        password: editPassword.trim() || undefined,
        isActive: editingUser.role === 'CENTRAL_ADMIN' ? true : editIsActive,
      });

      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تم التعديل بنجاح' : 'Utilisateur modifié avec succès',
        message: lang === 'ar' ? `تم تحديث بيانات الحساب @${editingUser.username}.` : `Les informations du compte @${editingUser.username} ont été mises à jour.`,
        type: 'success',
      });

      setIsEditUserSheetOpen(false);
      setEditingUser(null);
      fetchUsers();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ' : 'Erreur',
        message: err.message,
        type: 'error',
      });
    } finally {
      setIsSubmittingEditUser(false);
    }
  };

  const handleCreateSpecialty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSpecCode || !newSpecNameFr || !newSpecNameAr || !newSpecDomainAr) {
      setToast({
        id: String(Date.now()),
        title: 'Champs requis',
        message: 'Veuillez remplir tous les champs du formulaire de spécialité.',
        type: 'warning',
      });
      return;
    }

    setIsSubmittingSpec(true);
    try {
      const res = await fetchWithAuth('/centers/specialties', {
        method: 'POST',
        body: JSON.stringify({
          code: newSpecCode.trim().toUpperCase(),
          nameFr: newSpecNameFr.trim(),
          nameAr: newSpecNameAr.trim(),
          level: newSpecLevel,
          domainAr: newSpecDomainAr.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Erreur lors de la création');

      setToast({
        id: String(Date.now()),
        title: 'Spécialité ajoutée',
        message: `La spécialité ${data.nameFr} a été inscrite au catalogue national.`,
        type: 'success',
      });

      setIsNewSpecialtySheetOpen(false);
      setNewSpecCode('');
      setNewSpecNameFr('');
      setNewSpecNameAr('');
      setNewSpecDomainAr('');
      fetchSpecialties();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message,
        type: 'error',
      });
    } finally {
      setIsSubmittingSpec(false);
    }
  };

  const handleCreateReason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReasonCode || !newReasonLabelFr || !newReasonLabelAr) {
      setToast({
        id: String(Date.now()),
        title: 'Champs requis',
        message: 'Le code et les libellés bilingues sont obligatoires.',
        type: 'warning',
      });
      return;
    }

    setIsSubmittingReason(true);
    try {
      const res = await fetchWithAuth('/audit/rejection-reasons', {
        method: 'POST',
        body: JSON.stringify({
          code: newReasonCode.trim().toUpperCase(),
          labelFr: newReasonLabelFr.trim(),
          labelAr: newReasonLabelAr.trim(),
          displayOrder: Number(newReasonOrder) || 1,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Erreur lors de la création');

      setToast({
        id: String(Date.now()),
        title: 'Motif de rejet créé',
        message: `Le critère "${data.labelFr}" a été ajouté au référentiel d’audit.`,
        type: 'success',
      });

      setIsNewReasonSheetOpen(false);
      setNewReasonCode('');
      setNewReasonLabelFr('');
      setNewReasonLabelAr('');
      fetchReasons();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message,
        type: 'error',
      });
    } finally {
      setIsSubmittingReason(false);
    }
  };

  const handleOpenNewDocSheet = () => {
    setNewDocCode('');
    setNewDocNameFr('');
    setNewDocNameAr('');
    setNewDocOrder(documentTypes.length + 1);
    setNewDocL3(true);
    setNewDocM2(true);
    setNewDocActive(true);
    setIsNewDocSheetOpen(true);
  };

  const handleCreateDocumentType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocCode.trim() || !newDocNameFr.trim() || !newDocNameAr.trim()) {
      setToast({
        id: String(Date.now()),
        title: 'Champs requis',
        message: 'Le code et les libellés officiel en français et arabe sont obligatoires.',
        type: 'warning',
      });
      return;
    }

    setIsSubmittingDoc(true);
    try {
      const created = await createDocumentType({
        code: newDocCode.trim().toUpperCase().replace(/\s+/g, '_'),
        nameFr: newDocNameFr.trim(),
        nameAr: newDocNameAr.trim(),
        displayOrder: Number(newDocOrder) || documentTypes.length + 1,
        isMandatoryForL3: newDocL3,
        isMandatoryForM2: newDocM2,
        isActive: newDocActive,
      });

      setToast({
        id: String(Date.now()),
        title: 'Document Officiel Créé',
        message: `Le type de document "${created.nameFr}" (${created.code}) a été ajouté au référentiel.`,
        type: 'success',
      });

      setIsNewDocSheetOpen(false);
      setNewDocCode('');
      setNewDocNameFr('');
      setNewDocNameAr('');
      await fetchDocs();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message || 'Impossible de créer le type de document.',
        type: 'error',
      });
    } finally {
      setIsSubmittingDoc(false);
    }
  };

  const handleToggleDocFlag = async (
    docId: number,
    flag: 'isMandatoryForL3' | 'isMandatoryForM2' | 'isActive',
    currentValue: boolean,
  ) => {
    setTogglingDocId(docId);
    const newValue = !currentValue;
    setDocumentTypes((prev) =>
      prev.map((d) => (d.id === docId ? { ...d, [flag]: newValue } : d)),
    );
    try {
      await updateDocumentType(docId, { [flag]: newValue });
      setToast({
        id: String(Date.now()),
        title: 'Règle mise à jour',
        message: 'Règle documentaire mise à jour avec succès.',
        type: 'success',
      });
    } catch (err: any) {
      setDocumentTypes((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, [flag]: currentValue } : d)),
      );
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message || 'Échec de la mise à jour de la règle.',
        type: 'error',
      });
    } finally {
      setTogglingDocId(null);
    }
  };

  const handleAddException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDocTypeForExceptions || !newExceptionSpecialtyId) return;

    setIsSubmittingException(true);
    try {
      await createSpecialtyException(selectedDocTypeForExceptions.id, {
        specialtyId: newExceptionSpecialtyId,
        isMandatory: newExceptionIsMandatory,
      });
      setToast({
        id: String(Date.now()),
        title: 'Exception Enregistrée',
        message: 'La dérogation de spécialité a été enregistrée avec succès.',
        type: 'success',
      });
      setNewExceptionSpecialtyId('');
      setIsAddingException(false);
      const updated = await fetchDocumentTypes();
      setDocumentTypes(updated);
      const refreshed = updated.find((d) => d.id === selectedDocTypeForExceptions.id);
      if (refreshed) setSelectedDocTypeForExceptions(refreshed);
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message || "Impossible d'ajouter l'exception.",
        type: 'error',
      });
    } finally {
      setIsSubmittingException(false);
    }
  };

  const handleDeleteException = async (specialtyId: string | number) => {
    if (!selectedDocTypeForExceptions) return;
    try {
      await deleteSpecialtyException(selectedDocTypeForExceptions.id, specialtyId);
      setToast({
        id: String(Date.now()),
        title: 'Exception Supprimée',
        message: 'La spécialité suit à nouveau la règle globale.',
        type: 'success',
      });
      const updated = await fetchDocumentTypes();
      setDocumentTypes(updated);
      const refreshed = updated.find((d) => d.id === selectedDocTypeForExceptions.id);
      if (refreshed) setSelectedDocTypeForExceptions(refreshed);
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message || "Impossible de supprimer l'exception.",
        type: 'error',
      });
    }
  };

  // ==========================================
  // DELETE HANDLERS (ALL CONFIGURABLE OPTIONS)
  // ==========================================
  const [deletingUserId, setDeletingUserId] = useState<number | null>(null);
  const handleDeleteUser = async (u: User) => {
    if (currentUser?.id === u.id) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'إجراء غير متاح' : 'Action impossible',
        message:
          lang === 'ar'
            ? 'لا يمكنك حذف حسابك الإداري المتصل حالياً.'
            : 'Vous ne pouvez pas supprimer votre propre compte administrateur connecté.',
        type: 'warning',
      });
      return;
    }

    if (u.role === 'CENTRAL_ADMIN') {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'إجراء غير مسموح' : 'Action bloquée',
        message: t('cannotDeleteAdmin'),
        type: 'error',
      });
      return;
    }

    if (isLastActiveAuditor(u)) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'إجراء غير مسموح' : 'Action bloquée',
        message: t('cannotDeactivateLastAuditor'),
        type: 'error',
      });
      return;
    }

    const confirmed = window.confirm(
      lang === 'ar'
        ? `هل تؤكد حذف حساب المستخدم "${u.fullName}" (@${u.username}) نهائياً؟\n\nتنبيه أمني : إذا كان الحساب مرتبطاً بوثائق، تدقيقات أو تحويلات، فسيتم حظر الحذف لحماية الأرشيف وسيتوجب تعطيله عبر المفتاح.`
        : `Confirmez-vous la suppression définitive du compte utilisateur "${u.fullName}" (@${u.username}) ?\n\nSécurité : Si ce compte est lié à des documents, audits ou transferts existants, la suppression sera strictement bloquée pour protéger les archives et vous devrez le désactiver à la place via l'interrupteur.`,
    );
    if (!confirmed) return;

    setDeletingUserId(u.id);
    try {
      const res = await deleteUser(u.id);
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تم حذف الحساب' : 'Compte supprimé',
        message:
          res.message ||
          `${lang === 'ar' ? 'تم حذف الحساب' : 'Le compte'} @${u.username} ${
            lang === 'ar' ? 'نهائياً.' : 'a été définitivement supprimé.'
          }`,
        type: 'success',
      });
      await fetchUsers();
    } catch (err: any) {
      const isConflict = err.status === 409 || err.message?.includes('lié à des documents');
      setToast({
        id: String(Date.now()),
        title: isConflict
          ? (lang === 'ar' ? 'حذف محظور (سجلات مرتبطة)' : 'Suppression bloquée (Conflit)')
          : (lang === 'ar' ? 'تعذر الحذف' : 'Suppression impossible'),
        message:
          err.message ||
          (lang === 'ar'
            ? 'لا يمكن حذف هذا الحساب لأنه مرتبط بوثائق أو تدقيقات موجودة. يرجى تعطيله عبر المفتاح بدلاً من ذلك.'
            : 'Impossible de supprimer ce compte car il est lié à des documents ou des audits existants. Veuillez le désactiver à la place via le bouton switch.'),
        type: 'error',
      });
    } finally {
      setDeletingUserId(null);
    }
  };

  const [deletingSpecialtyId, setDeletingSpecialtyId] = useState<number | null>(null);
  const handleDeleteSpecialty = async (s: Specialty) => {
    const confirmed = window.confirm(
      `Confirmez-vous la suppression définitive de la spécialité "${s.nameFr}" (${s.code}) ?\n\nToutes ses dérogations associées seront également purgées.`
    );
    if (!confirmed) return;

    setDeletingSpecialtyId(s.id);
    try {
      const res = await deleteSpecialty(s.id);
      setToast({
        id: String(Date.now()),
        title: 'Spécialité supprimée',
        message: res.message || `La spécialité ${s.nameFr} a été retirée du catalogue.`,
        type: 'success',
      });
      await fetchSpecialties();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Suppression impossible',
        message: err.message || "Impossible de supprimer cette spécialité.",
        type: 'error',
      });
    } finally {
      setDeletingSpecialtyId(null);
    }
  };

  const [deletingReasonId, setDeletingReasonId] = useState<number | null>(null);
  const handleDeleteReason = async (r: RejectionReason) => {
    const confirmed = window.confirm(
      `Confirmez-vous la suppression définitive du motif de rejet "${r.labelFr}" (${r.code}) ?`
    );
    if (!confirmed) return;

    setDeletingReasonId(r.id);
    try {
      const res = await deleteRejectionReason(r.id);
      setToast({
        id: String(Date.now()),
        title: 'Motif supprimé',
        message: res.message || `Le motif de rejet ${r.code} a été supprimé.`,
        type: 'success',
      });
      await fetchReasons();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Suppression impossible',
        message: err.message || "Impossible de supprimer ce motif de rejet.",
        type: 'error',
      });
    } finally {
      setDeletingReasonId(null);
    }
  };

  const [deletingYearId, setDeletingYearId] = useState<number | null>(null);
  const handleDeleteAcademicYear = async (yr: AcademicYearSummary) => {
    if (yr.isCurrent) {
      setToast({
        id: String(Date.now()),
        title: 'Action impossible',
        message: "L'année universitaire active en cours ne peut pas être supprimée.",
        type: 'warning',
      });
      return;
    }
    const confirmed = window.confirm(
      `Confirmez-vous la suppression définitive de l'année universitaire ${yr.label} ?\n\nAttention : Seules les promotions vierges sans étudiants enregistrés peuvent être purgées.`
    );
    if (!confirmed) return;

    setDeletingYearId(yr.id);
    try {
      const res = await deleteAcademicYear(yr.id);
      setToast({
        id: String(Date.now()),
        title: 'Année supprimée',
        message: res.message || `L'année ${yr.label} a été supprimée.`,
        type: 'success',
      });
      await fetchYears();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Suppression impossible',
        message: err.message || "Impossible de supprimer cette année académique.",
        type: 'error',
      });
    } finally {
      setDeletingYearId(null);
    }
  };

  const [deletingDocId, setDeletingDocId] = useState<number | null>(null);
  const handleDeleteDocumentType = async (doc: DocumentType) => {
    const confirmed = window.confirm(
      `Confirmez-vous la suppression définitive du type de document "${doc.nameFr}" (${doc.code}) ?\n\nCette action supprimera également ses règles et exceptions associées.`
    );
    if (!confirmed) return;

    setDeletingDocId(doc.id);
    try {
      const res = await deleteDocumentType(doc.id);
      setToast({
        id: String(Date.now()),
        title: 'Document supprimé',
        message: res.message || `Le document ${doc.nameFr} a été supprimé du référentiel.`,
        type: 'success',
      });
      await fetchDocs();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Suppression impossible',
        message: err.message || "Impossible de supprimer ce type de document.",
        type: 'error',
      });
    } finally {
      setDeletingDocId(null);
    }
  };

  const handleLogout = () => {
    void logout();
  };

  // Filtered lists
  const filteredUsers = useMemo(() => {
    return usersList.filter((u) => {
      const matchesSearch =
        u.username.toLowerCase().includes(userSearch.toLowerCase()) ||
        u.fullName.toLowerCase().includes(userSearch.toLowerCase()) ||
        (u.center?.nameFr || '').toLowerCase().includes(userSearch.toLowerCase());
      const matchesRole =
        userRoleFilter === 'ALL'
          ? true
          : userRoleFilter === 'SDED'
          ? u.role === 'CENTRAL_ADMIN' || u.role === 'CENTRAL_AUDITOR'
          : u.role === userRoleFilter;
      return matchesSearch && matchesRole;
    });
  }, [usersList, userSearch, userRoleFilter]);

  const filteredSpecialties = useMemo(() => {
    return specialties.filter((s) => {
      const q = specialtySearch.toLowerCase();
      return (
        s.code.toLowerCase().includes(q) ||
        s.nameFr.toLowerCase().includes(q) ||
        s.nameAr.includes(q) ||
        s.domainAr.includes(q)
      );
    });
  }, [specialties, specialtySearch]);

  const filteredDocTypes = useMemo(() => {
    return documentTypes.filter((d) => {
      const q = docSearch.toLowerCase();
      return (
        d.code.toLowerCase().includes(q) ||
        d.nameFr.toLowerCase().includes(q) ||
        (d.nameAr && d.nameAr.includes(q))
      );
    });
  }, [documentTypes, docSearch]);

  const filteredCenters = useMemo(() => {
    const q = centerSearch.trim().toLowerCase();
    if (!q) return centers;
    return centers.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.nameFr.toLowerCase().includes(q) ||
        (c.nameAr && c.nameAr.includes(q)),
    );
  }, [centers, centerSearch]);

  const activeCentersCount = useMemo(() => {
    return centers.filter((c) => c.isActive).length;
  }, [centers]);

  return (
    <div
      className="min-h-screen bg-slate-50 dark:bg-[#000000] text-[#1C1C1E] dark:text-white flex flex-col md:flex-row selection:bg-[#007AFF]/20 transition-all duration-300"
      dir={dir}
    >
      {/* Dynamic Island Toast */}
      <div className="print:hidden">
        <DynamicIslandToast toast={toast} onDismiss={() => setToast(null)} />
      </div>

      {/* macOS / iPadOS System Settings Sidebar */}
      <aside
        className={`relative flex flex-col h-screen shrink-0 transition-all duration-300 ease-in-out bg-white dark:bg-[#000000] border-r rtl:border-l rtl:border-r-0 border-slate-200 dark:border-zinc-800/40 p-3.5 z-20 justify-between print:hidden ${
          isCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        {/* Floating Minimize / Expand Toggle Button */}
        <button
          type="button"
          onClick={toggleSidebar}
          title={isCollapsed ? t('expandSidebar') : t('collapseSidebar')}
          aria-label={isCollapsed ? t('expandSidebar') : t('collapseSidebar')}
          className="absolute -end-3 top-7 w-6 h-6 rounded-full bg-white dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 shadow-md flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:scale-110 active:scale-95 transition-all z-30 cursor-pointer"
        >
          <ChevronLeft
            className={`w-3.5 h-3.5 transition-transform duration-300 ${
              isCollapsed ? 'rotate-180 rtl:rotate-0' : 'rtl:rotate-180'
            }`}
          />
        </button>

        <div className="space-y-5 overflow-y-auto overflow-x-hidden no-scrollbar">
          {/* Header */}
          <div
            className={`flex items-center gap-3 px-1 transition-all duration-300 ${
              isCollapsed ? 'justify-center' : 'justify-start'
            }`}
          >
            <div className="w-10 h-10 rounded-full bg-white shadow-sm border border-slate-200 dark:border-slate-700 p-0.5 flex items-center justify-center shrink-0 overflow-hidden ring-2 ring-black/5 dark:ring-white/10">
              <Image
                src="/images/ufc-logo.png"
                alt="UFC"
                width={80}
                height={80}
                unoptimized
                className="w-full h-full object-contain scale-[1.12]"
              />
            </div>
            <div
              className={`min-w-0 flex-1 transition-all duration-200 ${
                isCollapsed ? 'hidden opacity-0 w-0' : 'block opacity-100'
              }`}
            >
              <h1 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                {lang === 'ar' ? 'الإدارة المركزية SDED' : 'Administration Centrale SDED'}
              </h1>
              <p
                className={`text-[11px] text-slate-500 dark:text-[#98989D] leading-tight ${
                  lang === 'ar' ? 'font-arabic truncate' : 'break-words'
                }`}
                title={t('institutionName')}
              >
                {t('institutionName')}
              </p>
            </div>
          </div>

          {/* Dynamic Role Badge and Academic Year Header */}
          <div className={`px-1 space-y-1.5 transition-all duration-200 ${isCollapsed ? 'flex flex-col items-center' : ''}`}>
            {!isCollapsed && (
              <RoleBadge role={currentUser?.role || Role.CENTRAL_ADMIN} className="w-full" />
            )}

            <AcademicYearPill
              academicYears={academicYears}
              selectedYearId={selectedArchiveYear?.id || null}
              activeYearLabel={activeAcademicYear?.label || '2028-2029'}
              onSelectYear={(year) => {
                if (year.isCurrent) {
                  setSelectedArchiveYear(null);
                  if (typeof window !== 'undefined') {
                    const p = new URLSearchParams(window.location.search);
                    p.delete('academicYearId');
                    window.history.pushState({}, '', `?${p.toString()}`);
                  }
                } else {
                  handleOpenArchiveView(year);
                }
              }}
              isCollapsed={isCollapsed}
              className="w-full"
            />
          </div>

          {/* iPadOS Settings Menu */}
          <nav
            className={`flex flex-col space-y-1 w-full ${
              isCollapsed ? 'items-center' : 'items-stretch'
            }`}
          >
            <button
              type="button"
              onClick={() => setTab('users')}
              title={isCollapsed ? t('tabUsers') : undefined}
              className={`flex items-center rounded-2xl text-xs font-medium transition-all active:scale-[0.98] ${
                isCollapsed ? 'w-10 h-10 p-0 justify-center relative' : 'w-full px-3.5 py-2.5 justify-start gap-3'
              } ${
                activeTab === 'users'
                  ? 'bg-[#007AFF] text-white shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-[#98989D] hover:bg-slate-100 dark:hover:bg-zinc-900/40 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              {isCollapsed && usersList.length > 0 && (
                <span className="absolute top-1 end-1 w-2 h-2 rounded-full bg-[#007AFF] ring-2 ring-white dark:ring-slate-950" />
              )}
              <div
                className={`flex-1 flex items-center justify-between min-w-0 transition-opacity duration-200 ${
                  isCollapsed ? 'hidden opacity-0 w-0' : 'flex opacity-100'
                }`}
              >
                <span className="text-start truncate">{t('tabUsers')}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold shrink-0 ${
                    activeTab === 'users' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {usersList.length}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab('specialties')}
              title={isCollapsed ? t('tabSpecialties') : undefined}
              className={`flex items-center rounded-2xl text-xs font-medium transition-all active:scale-[0.98] ${
                isCollapsed ? 'w-10 h-10 p-0 justify-center' : 'w-full px-3.5 py-2.5 justify-start gap-3'
              } ${
                activeTab === 'specialties'
                  ? 'bg-[#007AFF] text-white shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-[#98989D] hover:bg-slate-100 dark:hover:bg-zinc-900/40 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <div
                className={`flex-1 flex items-center justify-between min-w-0 transition-opacity duration-200 ${
                  isCollapsed ? 'hidden opacity-0 w-0' : 'flex opacity-100'
                }`}
              >
                <span className="text-start truncate">{t('tabSpecialties')}</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab('reasons')}
              title={isCollapsed ? t('tabReasons') : undefined}
              className={`flex items-center rounded-2xl text-xs font-medium transition-all active:scale-[0.98] ${
                isCollapsed ? 'w-10 h-10 p-0 justify-center' : 'w-full px-3.5 py-2.5 justify-start gap-3'
              } ${
                activeTab === 'reasons'
                  ? 'bg-[#007AFF] text-white shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-[#98989D] hover:bg-slate-100 dark:hover:bg-zinc-900/40 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <div
                className={`flex-1 flex items-center justify-between min-w-0 transition-opacity duration-200 ${
                  isCollapsed ? 'hidden opacity-0 w-0' : 'flex opacity-100'
                }`}
              >
                <span className="text-start truncate">{t('tabReasons')}</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab('years')}
              title={isCollapsed ? t('tabYears') : undefined}
              className={`flex items-center rounded-2xl text-xs font-medium transition-all active:scale-[0.98] ${
                isCollapsed ? 'w-10 h-10 p-0 justify-center relative' : 'w-full px-3.5 py-2.5 justify-start gap-3'
              } ${
                activeTab === 'years'
                  ? 'bg-[#007AFF] text-white shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-[#98989D] hover:bg-slate-100 dark:hover:bg-zinc-900/40 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Calendar className="w-4 h-4 shrink-0" />
              {isCollapsed && activeAcademicYear && (
                <span className="absolute top-1 end-1 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-950" />
              )}
              <div
                className={`flex-1 flex items-center justify-between min-w-0 transition-opacity duration-200 ${
                  isCollapsed ? 'hidden opacity-0 w-0' : 'flex opacity-100'
                }`}
              >
                <span className="text-start truncate">{t('tabYears')}</span>
                {activeAcademicYear ? (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                      activeTab === 'years'
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25'
                    }`}
                  >
                    {activeAcademicYear.label}
                  </span>
                ) : (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold shrink-0 ${
                      activeTab === 'years' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {academicYears.length}
                  </span>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab('documents')}
              title={isCollapsed ? t('tabDocuments') : undefined}
              className={`flex items-center rounded-2xl text-xs font-medium transition-all active:scale-[0.98] ${
                isCollapsed ? 'w-10 h-10 p-0 justify-center relative' : 'w-full px-3.5 py-2.5 justify-start gap-3'
              } ${
                activeTab === 'documents'
                  ? 'bg-[#007AFF] text-white shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-[#98989D] hover:bg-slate-100 dark:hover:bg-zinc-900/40 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileText className="w-4 h-4 shrink-0" />
              {isCollapsed && documentTypes.length > 0 && (
                <span className="absolute top-1 end-1 w-2 h-2 rounded-full bg-[#007AFF] ring-2 ring-white dark:ring-slate-950" />
              )}
              <div
                className={`flex-1 flex items-center justify-between min-w-0 transition-opacity duration-200 ${
                  isCollapsed ? 'hidden opacity-0 w-0' : 'flex opacity-100'
                }`}
              >
                <span className="text-start truncate">{t('tabDocuments')}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold shrink-0 ${
                    activeTab === 'documents' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {documentTypes.length}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab('centers')}
              title={isCollapsed ? t('tabCenters') : undefined}
              className={`flex items-center rounded-2xl text-xs font-medium transition-all active:scale-[0.98] ${
                isCollapsed ? 'w-10 h-10 p-0 justify-center relative' : 'w-full px-3.5 py-2.5 justify-start gap-3'
              } ${
                activeTab === 'centers'
                  ? 'bg-[#007AFF] text-white shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-[#98989D] hover:bg-slate-100 dark:hover:bg-zinc-900/40 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Building2 className="w-4 h-4 shrink-0" />
              {isCollapsed && centers.length > 0 && (
                <span className="absolute top-1 end-1 w-2 h-2 rounded-full bg-[#007AFF] ring-2 ring-white dark:ring-slate-950" />
              )}
              <div
                className={`flex-1 flex items-center justify-between min-w-0 transition-opacity duration-200 ${
                  isCollapsed ? 'hidden opacity-0 w-0' : 'flex opacity-100'
                }`}
              >
                <span className="text-start truncate">{t('tabCenters')}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold shrink-0 ${
                    activeTab === 'centers' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {centers.length}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab('excel-mapping')}
              title={isCollapsed ? t('tabExcelMapping') : undefined}
              className={`flex items-center rounded-2xl text-xs font-medium transition-all active:scale-[0.98] ${
                isCollapsed ? 'w-10 h-10 p-0 justify-center relative' : 'w-full px-3.5 py-2.5 justify-start gap-3'
              } ${
                activeTab === 'excel-mapping'
                  ? 'bg-[#007AFF] text-white shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-[#98989D] hover:bg-slate-100 dark:hover:bg-zinc-900/40 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              {isCollapsed && excelMappings.length > 0 && (
                <span className="absolute top-1 end-1 w-2 h-2 rounded-full bg-[#007AFF] ring-2 ring-white dark:ring-slate-950" />
              )}
              <div
                className={`flex-1 flex items-center justify-between min-w-0 transition-opacity duration-200 ${
                  isCollapsed ? 'hidden opacity-0 w-0' : 'flex opacity-100'
                }`}
              >
                <span className="text-start truncate">{t('tabExcelMapping')}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold shrink-0 ${
                    activeTab === 'excel-mapping' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {excelMappings.length}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => router.push('/dashboard/foreign-students')}
              title={isCollapsed ? (lang === 'ar' ? 'الطلبة الأجانب' : 'Étudiants étrangers') : undefined}
              className={`flex items-center rounded-2xl text-xs font-medium transition-all active:scale-[0.98] ${
                isCollapsed ? 'w-10 h-10 p-0 justify-center relative' : 'w-full px-3.5 py-2.5 justify-start gap-3'
              } text-slate-600 dark:text-[#98989D] hover:bg-slate-100 dark:hover:bg-zinc-900/40 hover:text-slate-900 dark:hover:text-white`}
            >
              <Globe2 className="w-4 h-4 shrink-0 text-sky-600 dark:text-sky-400" />
              <span className={`text-start truncate ${isCollapsed ? 'hidden' : ''}`}>
                {lang === 'ar' ? 'الطلبة الأجانب' : 'Étudiants étrangers'}
              </span>
            </button>
          </nav>
        </div>

        {/* Admin Appearance & Consolidated Account Controls */}
        <div className="pt-3 border-t border-slate-200 dark:border-zinc-800/40 space-y-2.5 mt-auto">
          {/* Theme Switcher */}
          <div
            className={`flex items-center transition-all duration-200 ${
              isCollapsed ? 'justify-center py-1' : 'justify-between px-1'
            }`}
          >
            {!isCollapsed && (
              <span className="text-xs text-slate-500 dark:text-[#98989D]">{t('navAppearance')}</span>
            )}
            <ThemeToggle />
          </div>

          {/* Flattened User Profile & Permanent Logout Footer */}
          <UserNavDropdown
            user={currentUser}
            userRoleLabel={lang === 'ar' ? 'المسؤول المركزي SDED' : 'Administrateur Central SDED'}
            isCollapsed={isCollapsed}
            avatarBgColor="bg-purple-600"
            onOpenProfile={() => setIsProfileOpen(true)}
            onLogout={handleLogout}
          />
        </div>
      </aside>

      {/* Main Settings Panel */}
      <main className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden print:h-auto print:overflow-visible">
        <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 space-y-4 print:overflow-visible print:p-0">
        {/* ========================================================================= */}
        {/* TAB 1: USERS & ACCESS */}
        {/* ========================================================================= */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            {/* Top Toolbar */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white dark:bg-transparent p-4 rounded-3xl border border-slate-200 dark:border-zinc-800/40 shadow-none">
              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder={lang === 'ar' ? 'الاسم، المعرف أو المركز…' : 'Nom, identifiant ou centre…'}
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className="w-full h-9 ps-9 pe-4 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
                  />
                </div>

                <IOSSegmentedControl
                  size="sm"
                  options={[
                    { value: 'ALL', label: t('allStatuses') },
                    { value: 'SUPER_OPERATOR', label: lang === 'ar' ? 'مدراء المراكز' : 'Directeurs de centre' },
                    { value: 'CENTER_LICENCE', label: 'L3' },
                    { value: 'CENTER_MASTER', label: 'M2' },
                    { value: 'SDED', label: 'SDED' },
                    { value: 'SUB_AUDITOR', label: lang === 'ar' ? 'فرعي' : 'Sous-Audit' },
                  ]}
                  value={userRoleFilter}
                  onChange={(val) => setUserRoleFilter(val)}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={() => setIsNewUserSheetOpen(true)}
                  className="h-9 px-4 rounded-2xl bg-[#007AFF] hover:bg-[#0066CC] text-white text-xs font-semibold shadow-sm flex items-center gap-1.5 active:scale-95 transition-all w-full sm:w-auto justify-center"
                >
                  <Plus className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'إنشاء مستخدم جديد' : 'Créer un Utilisateur'}</span>
                </button>
              </div>
            </div>

            {/* iOS Grouped Settings Table */}
            <div className="rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none overflow-hidden">
              <div className="w-full overflow-x-auto">
                <table className="w-full text-start text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50 dark:bg-black/60 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-semibold">
                      <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'المستخدم والمعرف' : 'Utilisateur & Identifiant'}</th>
                      <th className="px-5 py-3.5 text-start whitespace-nowrap min-w-[180px]">{t('systemRole')}</th>
                      <th className="px-5 py-3.5 text-start">{t('assignedCenter')}</th>
                      <th className="px-5 py-3.5 text-start">{t('lastLogin')}</th>
                      <th className="px-5 py-3.5 text-center">{lang === 'ar' ? 'الوصول والحالة' : 'Accès Actif (Switch)'}</th>
                      <th className="px-5 py-3.5 text-end">{t('colActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/40 dark:divide-zinc-800/40 bg-transparent dark:bg-transparent">
                    {usersLoading ? (
                      Array.from({ length: 6 }).map((_, idx) => (
                        <tr key={idx} className="animate-pulse">
                          {/* Utilisateur & Identifiant */}
                          <td className="px-5 py-4">
                            <div className="h-4 w-32 bg-slate-200 dark:bg-zinc-950 rounded mb-1.5" />
                            <div className="h-3 w-24 bg-slate-200/60 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Rôle */}
                          <td className="px-5 py-4">
                            <div className="h-5 w-24 bg-slate-200 dark:bg-zinc-950 rounded-full" />
                          </td>
                          {/* Centre */}
                          <td className="px-5 py-4">
                            <div className="h-4 w-28 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Dernière connexion */}
                          <td className="px-5 py-4">
                            <div className="h-3.5 w-24 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Switch */}
                          <td className="px-5 py-4 text-center">
                            <div className="h-6 w-11 bg-slate-200 dark:bg-zinc-950 rounded-full mx-auto" />
                          </td>
                          {/* Actions */}
                          <td className="px-5 py-4 text-end">
                            <div className="h-8 w-8 bg-slate-200 dark:bg-zinc-950 rounded-xl ms-auto" />
                          </td>
                        </tr>
                      ))
                    ) : filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-20 text-center text-slate-500 dark:text-[#98989D]">
                          {lang === 'ar' ? 'لم يتم العثور على أي مستخدم.' : 'Aucun utilisateur trouvé.'}
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u: User) => {
                        const isLastAuditor = isLastActiveAuditor(u);
                        const isCentralAdmin = u.role === 'CENTRAL_ADMIN';

                        return (
                          <tr
                            key={u.id}
                            className="hover:bg-slate-50 dark:hover:bg-zinc-900/40 transition-colors"
                          >
                            <td className="px-5 py-3.5 text-start">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {u.fullName}
                                </span>
                                {isUserOnline(u.lastActiveAt) && (
                                  <span
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                    title={lang === 'ar' ? 'متصل الآن' : 'En ligne'}
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    <span>{lang === 'ar' ? 'متصل' : 'En ligne'}</span>
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-[11px] text-slate-500 dark:text-[#98989D] font-mono">
                                  @{u.username} {u.email ? `• ${u.email}` : ''}
                                </span>
                                {u._count && u._count.auditLogs !== undefined && u._count.auditLogs > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => openUserAuditLogs(u)}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md text-[10px] font-mono font-medium bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 hover:bg-blue-500/20 transition-all cursor-pointer"
                                    title={lang === 'ar' ? `${u._count.auditLogs} عملية تدقيق مسجلة — انقر للتفاصيل` : `${u._count.auditLogs} opérations d'audit — Cliquer pour inspecter`}
                                  >
                                    <History className="w-2.5 h-2.5" />
                                    <span>{u._count.auditLogs} logs</span>
                                  </button>
                                )}
                              </div>
                            </td>

                            <td className="px-5 py-3.5 text-start whitespace-nowrap">
                              <RoleBadge role={u.role} className="whitespace-nowrap inline-flex w-auto" />
                            </td>

                            <td className="px-5 py-3.5 text-slate-900 dark:text-white text-start">
                              {u.center ? (
                                <div className="flex items-center gap-1.5">
                                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                                  <span className="font-medium">{localizeField(u.center)}</span>
                                </div>
                              ) : (
                                <span className="text-slate-400 italic">
                                  {lang === 'ar' ? 'المقر المركزي لجامعة التكوين المتواصل' : 'Siège Central UFC'}
                                </span>
                              )}
                            </td>

                            <td className="px-5 py-3.5 text-slate-500 dark:text-[#98989D] text-start">
                              {isUserOnline(u.lastActiveAt) ? (
                                <span className="text-emerald-600 dark:text-emerald-400 font-medium text-xs">
                                  {lang === 'ar' ? 'متصل الآن' : 'Actif en ce moment'}
                                </span>
                              ) : u.lastActiveAt || u.lastLoginAt ? (
                                <div className="flex flex-col gap-0.5">
                                  <span className="font-medium text-slate-700 dark:text-slate-300 text-xs">
                                    {formatLastActive(u.lastActiveAt || u.lastLoginAt)}
                                  </span>
                                  <span className="text-[10px] text-slate-400">
                                    {new Date(u.lastActiveAt || u.lastLoginAt!).toLocaleDateString(lang === 'ar' ? 'ar-DZ' : 'fr-DZ', {
                                      day: '2-digit',
                                      month: 'short',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                </div>
                              ) : (
                                <span className="italic text-slate-400">
                                  {lang === 'ar' ? 'لم يسجل الدخول بعد' : 'Jamais connecté'}
                                </span>
                              )}
                            </td>

                            {/* Native iOS Green Toggle Switch for instant activation/suspension */}
                            <td className="px-5 py-3.5 text-center">
                              {togglingUserId === u.id ? (
                                <div className="flex items-center justify-center">
                                  <Loader2 className="w-5 h-5 animate-spin text-[#007AFF]" />
                                </div>
                              ) : (
                                <div
                                  title={
                                    isCentralAdmin
                                      ? t('adminAccountProtectedTooltip')
                                      : isLastAuditor
                                      ? t('lastAuditorRequiredTooltip')
                                      : undefined
                                  }
                                  className={
                                    isCentralAdmin || isLastAuditor
                                      ? 'inline-block opacity-50 cursor-not-allowed'
                                      : 'inline-block'
                                  }
                                >
                                  <IOSToggleSwitch
                                    checked={u.isActive}
                                    disabled={isCentralAdmin || isLastAuditor}
                                    onChange={() => {
                                      if (isCentralAdmin) {
                                        setToast({
                                          id: String(Date.now()),
                                          title: lang === 'ar' ? 'إجراء غير مسموح' : 'Action bloquée',
                                          message: t('cannotDeactivateAdmin'),
                                          type: 'error',
                                        });
                                        return;
                                      }
                                      if (isLastAuditor) {
                                        setToast({
                                          id: String(Date.now()),
                                          title: lang === 'ar' ? 'إجراء غير مسموح' : 'Action bloquée',
                                          message: t('cannotDeactivateLastAuditor'),
                                          type: 'error',
                                        });
                                        return;
                                      }
                                      if (u.isActive) {
                                        openDeactivationModal(u);
                                      } else {
                                        handleToggleUserStatus(u.id, false);
                                      }
                                    }}
                                    ariaLabel={`Activer ou désactiver l'accès pour ${u.username}`}
                                  />
                                </div>
                              )}
                            </td>

                            {/* Actions: Audit Trail, Edit, Ban/Deactivation or Deletion */}
                            <td className="px-5 py-3.5 text-end">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openUserAuditLogs(u)}
                                  className="p-2 rounded-xl text-slate-400 hover:text-indigo-500 hover:bg-indigo-500/10 border border-transparent hover:border-indigo-300 dark:hover:border-slate-800 transition-all cursor-pointer"
                                  title={lang === 'ar' ? 'عرض سجل التدقيق والأنشطة' : "Consulter le journal d'audit"}
                                  aria-label={lang === 'ar' ? 'سجل التدقيق' : "Historique d'audit"}
                                >
                                  <History className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditUserModal(u)}
                                  className="p-2 rounded-xl text-slate-400 hover:text-[#007AFF] hover:bg-blue-500/10 border border-transparent hover:border-blue-300 dark:hover:border-slate-800 transition-all"
                                  title={lang === 'ar' ? 'تعديل بيانات المستخدم' : "Modifier l'utilisateur"}
                                  aria-label={lang === 'ar' ? 'تعديل بيانات المستخدم' : "Modifier l'utilisateur"}
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                {isCentralAdmin ? (
                                  <button
                                    type="button"
                                    disabled={true}
                                    className="p-2 rounded-xl text-slate-400 opacity-40 cursor-not-allowed bg-slate-100/50 dark:bg-slate-800/50 border border-slate-200 dark:border-zinc-800/40"
                                    title={t('adminAccountProtectedTooltip')}
                                    aria-label={t('adminAccountProtectedTooltip')}
                                  >
                                    <UserX className="w-4 h-4" />
                                  </button>
                                ) : isLastAuditor ? (
                                  <button
                                    type="button"
                                    disabled={true}
                                    className="p-2 rounded-xl text-slate-400 opacity-50 cursor-not-allowed bg-slate-100/50 dark:bg-slate-800/50 border border-slate-200 dark:border-zinc-800/40"
                                    title={t('lastAuditorRequiredTooltip')}
                                    aria-label={t('lastAuditorRequiredTooltip')}
                                  >
                                    <UserX className="w-4 h-4" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUser(u)}
                                    disabled={deletingUserId === u.id || currentUser?.id === u.id}
                                    className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 border border-transparent hover:border-rose-300 dark:hover:border-slate-800 transition-all disabled:opacity-40 disabled:pointer-events-none"
                                    title={
                                      currentUser?.id === u.id
                                        ? (lang === 'ar' ? 'لا يمكنك حذف حسابك الحالي' : 'Vous ne pouvez pas supprimer votre propre compte')
                                        : (lang === 'ar' ? 'حذف الحساب نهائياً' : 'Supprimer le compte (Safe Delete)')
                                    }
                                    aria-label={lang === 'ar' ? 'حذف الحساب' : 'Supprimer le compte'}
                                  >
                                    {deletingUserId === u.id ? (
                                      <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
                                    ) : (
                                      <Trash2 className="w-4 h-4" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: SPECIALTY CATALOG */}
        {/* ========================================================================= */}
        {activeTab === 'specialties' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white dark:bg-transparent p-4 rounded-3xl border border-slate-200 dark:border-zinc-800/40 shadow-none">
              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder={lang === 'ar' ? 'البحث عن التخصص، الرمز…' : 'Filtrer spécialité, code…'}
                    value={specialtySearch}
                    onChange={(e) => setSpecialtySearch(e.target.value)}
                    className="w-full h-9 ps-9 pe-4 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
                  />
                </div>

                <IOSSegmentedControl
                  size="sm"
                  options={[
                    { value: 'ALL', label: lang === 'ar' ? 'الكل' : 'Toutes' },
                    { value: 'L3', label: t('levelL3') },
                    { value: 'M2', label: t('levelM2') },
                  ]}
                  value={specialtyLevelFilter}
                  onChange={(val) => setSpecialtyLevelFilter(val)}
                />
              </div>

              <button
                type="button"
                onClick={() => setIsNewSpecialtySheetOpen(true)}
                className="h-9 px-4 rounded-2xl bg-[#007AFF] hover:bg-[#0066CC] text-white text-xs font-semibold shadow-sm flex items-center gap-1.5 active:scale-95 transition-all w-full sm:w-auto justify-center"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'ar' ? 'إضافة تخصص جديد' : 'Ajouter une Spécialité'}</span>
              </button>
            </div>

            {/* Specialties Table */}
            <div className="rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none overflow-hidden">
              <div className="w-full overflow-x-auto">
                <table className="w-full text-start text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50 dark:bg-black/60 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-semibold">
                      <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'رمز التخصص' : 'Code Spécialité'}</th>
                      <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'التسمية الرسمية (بالفرنسية)' : 'Intitulé Officiel (Français)'}</th>
                      <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'التسمية الرسمية (بالعربية)' : 'التسمية الرسمية (العربية)'}</th>
                      <th className="px-5 py-3.5 text-start">{t('colNiveau')}</th>
                      <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'الميدان الأكاديمي' : 'الفرع الأكاديمي'}</th>
                      <th className="px-5 py-3.5 text-end">{t('colActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/40 dark:divide-zinc-800/40 bg-transparent dark:bg-transparent">
                    {specialtiesLoading ? (
                      Array.from({ length: 6 }).map((_, idx) => (
                        <tr key={idx} className="animate-pulse">
                          {/* Code */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-4 w-16 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Nom FR */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-4 w-40 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Nom AR */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-4 w-32 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Cycle */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-5 w-12 bg-slate-200 dark:bg-zinc-950 rounded-full" />
                          </td>
                          {/* Domaine */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-4 w-28 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Actions */}
                          <td className="px-5 py-4 text-end">
                            <div className="h-8 w-8 bg-slate-200 dark:bg-zinc-950 rounded-xl ms-auto" />
                          </td>
                        </tr>
                      ))
                    ) : filteredSpecialties.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-20 text-center text-slate-500 dark:text-[#98989D]">
                          {lang === 'ar' ? 'لم يتم العثور على أي تخصص.' : 'Aucune spécialité trouvée.'}
                        </td>
                      </tr>
                    ) : (
                      filteredSpecialties.map((s: Specialty) => (
                        <tr
                          key={s.id}
                          className="hover:bg-slate-50 dark:hover:bg-zinc-900/40 transition-colors"
                        >
                          <td className="px-5 py-3.5 font-mono font-bold text-[#007AFF] dark:text-[#0A84FF] text-start">
                            {s.code}
                          </td>
                          <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-white text-start">
                            {s.nameFr}
                          </td>
                          <td className="px-5 py-3.5 font-arabic font-medium text-base text-slate-900 dark:text-white text-start">
                            {s.nameAr}
                          </td>
                          <td className="px-5 py-3.5 text-start">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                s.level === 'L3'
                                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25'
                                  : 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/25'
                              }`}
                            >
                              {s.level === 'L3' ? t('levelL3') : t('levelM2')}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 font-arabic text-xs text-slate-500 dark:text-[#98989D] text-start">
                            {s.domainAr}
                          </td>

                          {/* Actions: Delete button */}
                          <td className="px-5 py-3.5 text-end">
                            <button
                              type="button"
                              onClick={() => handleDeleteSpecialty(s)}
                              disabled={deletingSpecialtyId === s.id}
                              className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-all disabled:opacity-40"
                              title={lang === 'ar' ? `حذف التخصص ${s.nameAr || s.nameFr}` : `Supprimer la spécialité ${s.nameFr}`}
                            >
                              {deletingSpecialtyId === s.id ? (
                                <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: REJECTION REASONS CATALOG */}
        {/* ========================================================================= */}
        {activeTab === 'reasons' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between bg-white dark:bg-transparent p-4 rounded-3xl border border-slate-200 dark:border-zinc-800/40 shadow-none">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {lang === 'ar' ? 'الدليل المرجعي لأسباب الرفض الرسمية (SDED)' : 'Référentiel des Motifs de Rejet Officiels (SDED)'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#98989D]">
                  {lang === 'ar' ? 'تظهر هذه المعايير مباشرة على لوحة تدقيق المدققين المركزيين.' : 'Ces critères s’affichent directement sur le panneau d’audit des auditeurs centraux.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsNewReasonSheetOpen(true)}
                className="h-9 px-4 rounded-2xl bg-[#007AFF] hover:bg-[#0066CC] text-white text-xs font-semibold shadow-sm flex items-center gap-1.5 active:scale-95 transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'ar' ? 'سبب رفض جديد' : 'Nouveau Motif de Rejet'}</span>
              </button>
            </div>

            {/* Reasons Table */}
            <div className="rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none overflow-hidden">
              <div className="w-full overflow-x-auto">
                <table className="w-full text-start text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50 dark:bg-black/60 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-semibold">
                      <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'الترتيب' : 'Ordre'}</th>
                      <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'الرمز التقني' : 'Code Technique'}</th>
                      <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'السبب (بالفرنسية)' : 'Motif en Français'}</th>
                      <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'السبب (بالعربية)' : 'السبب بالعربية'}</th>
                      <th className="px-5 py-3.5 text-center">{lang === 'ar' ? 'مفعّل' : 'Actif (Switch)'}</th>
                      <th className="px-5 py-3.5 text-end">{t('colActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/40 dark:divide-zinc-800/40 bg-transparent dark:bg-transparent">
                    {reasonsLoading ? (
                      Array.from({ length: 6 }).map((_, idx) => (
                        <tr key={idx} className="animate-pulse">
                          {/* Ordre */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-4 w-8 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Code */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-4 w-20 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Label FR */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-4 w-44 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Label AR */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-4 w-36 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Switch */}
                          <td className="px-5 py-4 text-center">
                            <div className="h-6 w-11 bg-slate-200 dark:bg-zinc-950 rounded-full mx-auto" />
                          </td>
                          {/* Actions */}
                          <td className="px-5 py-4 text-end">
                            <div className="h-8 w-8 bg-slate-200 dark:bg-zinc-950 rounded-xl ms-auto" />
                          </td>
                        </tr>
                      ))
                    ) : reasons.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-20 text-center text-slate-500 dark:text-[#98989D]">
                          {lang === 'ar' ? 'لا يوجد أي سبب رفض مسجل.' : 'Aucun motif de rejet configuré.'}
                        </td>
                      </tr>
                    ) : (
                      reasons.map((r: RejectionReason) => (
                        <tr
                          key={r.id}
                          className="hover:bg-slate-50 dark:hover:bg-zinc-900/40 transition-colors"
                        >
                          <td className="px-5 py-3.5 font-mono text-slate-400 text-start">#{r.displayOrder}</td>
                          <td className="px-5 py-3.5 font-mono font-bold text-rose-600 dark:text-rose-400 text-start">
                            {r.code}
                          </td>
                          <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-white text-start">
                            {r.labelFr}
                          </td>
                          <td className="px-5 py-3.5 font-arabic font-medium text-base text-slate-900 dark:text-white text-start">
                            {r.labelAr}
                          </td>
                          <td className="px-5 py-3.5 text-center">
                            {togglingReasonId === r.id ? (
                              <div className="flex items-center justify-center">
                                <Loader2 className="w-5 h-5 animate-spin text-[#007AFF]" />
                              </div>
                            ) : (
                              <IOSToggleSwitch
                                checked={r.isActive}
                                onChange={() => handleToggleReasonStatus(r.id, r.isActive)}
                                ariaLabel={`Activer ou désactiver le motif ${r.labelFr}`}
                              />
                            )}
                          </td>

                          {/* Actions: Delete button */}
                          <td className="px-5 py-3.5 text-end">
                            <button
                              type="button"
                              onClick={() => handleDeleteReason(r)}
                              disabled={deletingReasonId === r.id}
                              className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-all disabled:opacity-40"
                              title={lang === 'ar' ? `حذف السبب ${r.labelAr || r.code}` : `Supprimer le motif ${r.code}`}
                            >
                              {deletingReasonId === r.id ? (
                                <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 4: ACADEMIC YEARS & ARCHIVES LIFECYCLE */}
        {/* ========================================================================= */}
        {activeTab === 'years' && (
          selectedArchiveYear ? (
            <div className="space-y-6 print:space-y-0 print:m-0 print:p-0">
              {/* Top Navigation & Context Bar */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 sm:p-6 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none print:hidden">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <button
                    type="button"
                    onClick={handleCloseArchiveView}
                    className="h-10 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-2 transition-colors self-start shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
                    <span>{lang === 'ar' ? 'العودة إلى سجل السنوات' : 'Retour aux Années & Archives'}</span>
                  </button>

                  <div className="hidden sm:block h-8 w-px bg-slate-200 dark:bg-slate-800" />

                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                        {lang === 'ar' ? `أرشيف السنة الجامعية: ${selectedArchiveYear.label}` : `Archives Promotion : ${selectedArchiveYear.label}`}
                      </h2>
                      {selectedArchiveYear.isCurrent ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          {lang === 'ar' ? 'حملة نشطة' : 'Campagne Active'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                          <Lock className="w-3 h-3" />
                          {lang === 'ar' ? 'مؤرشفة (للقراءة فقط)' : 'Archivée (Lecture seule)'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-[#98989D] mt-1">
                      {lang === 'ar'
                        ? 'استشارة المحاضر الرسمية وفحص ملفات الطلبة في هذا الأرشيف دون مغادرة لوحة التحكم المركزية.'
                        : 'Consultation directe des PVs certifiés et inspection des dossiers étudiants sans quitter la console d’administration.'}
                    </p>
                  </div>
                </div>

                {/* Sub-tab Pill Switcher */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-zinc-950 rounded-2xl border border-slate-200 dark:border-slate-700 self-start lg:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => setArchiveSubTab('pv')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
                      archiveSubTab === 'pv'
                        ? 'bg-white dark:bg-transparent text-[#007AFF] shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'المحاضر الرسمية (PV)' : 'Procès-Verbaux (PV)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setArchiveSubTab('dossiers')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
                      archiveSubTab === 'dossiers'
                        ? 'bg-white dark:bg-transparent text-[#007AFF] shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <FileCheck className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'ملفات الطلبة والوثائق' : 'Dossiers Étudiants & Pièces'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setArchiveSubTab('transfers')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
                      archiveSubTab === 'transfers'
                        ? 'bg-white dark:bg-transparent text-[#007AFF] shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'سجل التحويلات' : 'Transferts'}</span>
                  </button>
                </div>
              </div>

              {/* KPI Snapshot Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 print:hidden">
                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total Inscrits</p>
                  <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                    {selectedArchiveYear.totalStudents.toLocaleString()}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Dossiers Complets</p>
                  <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                    {selectedArchiveYear.completCount.toLocaleString()}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
                  <p className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">Validés SDED</p>
                  <p className="text-xl font-bold text-blue-700 dark:text-blue-400 mt-1">
                    {selectedArchiveYear.validatedCount.toLocaleString()}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Fichiers PDF</p>
                  <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                    {selectedArchiveYear.documentsCount.toLocaleString()}
                  </p>
                </div>
              </div>

              {/* Sub-tab 1: Procès-Verbaux (PV) */}
              {archiveSubTab === 'pv' && (
                <div className="space-y-6 print:space-y-0 print:m-0 print:p-0">
                  {/* Filter & Generation Controls */}
                  <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none print:hidden">
                    <div className="flex flex-col md:flex-row items-stretch md:items-end gap-3">
                      <div className="flex-1">
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                          {lang === 'ar' ? 'المركز الجهوي' : 'Centre Régional'}
                        </label>
                        <select
                          value={archivePvCenterId}
                          onChange={(e) => setArchivePvCenterId(e.target.value === 'ALL' ? 'ALL' : e.target.value ? Number(e.target.value) : '')}
                          className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                        >
                          <option value="">{lang === 'ar' ? '-- اختر المركز الجهوي --' : '-- Sélectionner un centre régional --'}</option>
                          <option value="ALL" className="font-bold text-[#007AFF]">
                            {lang === 'ar' ? 'جميع المراكز الجهوية (محضر وطني شامل)' : 'Tous les Centres Régionaux (PV National)'}
                          </option>
                          {centers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.code} - {lang === 'ar' ? c.nameAr : c.nameFr}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="w-full md:w-52">
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                          {lang === 'ar' ? 'الطور' : 'Cycle'}
                        </label>
                        <select
                          value={archivePvLevel}
                          onChange={(e) => setArchivePvLevel(e.target.value as DegreeLevel)}
                          className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                        >
                          <option value="L3">Licence (L3)</option>
                          <option value="M2">Master (M2)</option>
                        </select>
                      </div>

                      <div className="shrink-0">
                        <button
                          type="button"
                          onClick={handleGenerateArchivePv}
                          disabled={archivePvLoading || !archivePvCenterId}
                          className="w-full md:w-auto h-11 px-5 rounded-xl bg-[#007AFF] hover:bg-[#0066CC] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-all"
                        >
                          {archivePvLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Printer className="w-4 h-4" />
                          )}
                          <span>{lang === 'ar' ? 'إعداد المحضر الرسمي' : 'Générer le Procès-Verbal'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Printable PV Report Display */}
                  {archivePvReport ? (
                    <div className="rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none p-4 sm:p-6 overflow-hidden print:p-0 print:border-none print:shadow-none print:rounded-none print:bg-white print:overflow-visible">
                      <PrintablePV
                        report={archivePvReport}
                        role={currentUser?.role || Role.CENTRAL_ADMIN}
                        printedBy={currentUser}
                      />
                    </div>
                  ) : (
                    <div className="rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 p-12 text-center space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center mx-auto">
                        <FileText className="w-6 h-6" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {lang === 'ar' ? 'جاهز لإعداد محضر المداولات' : 'Prêt pour l’édition du procès-verbal officiel'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#98989D] max-w-md mx-auto">
                        {lang === 'ar'
                          ? 'يرجى تحديد المركز والطور أعلاه والضغط على زر إعداد المحضر لاستخراج وثيقة المداولات الرسمية المعتمدة.'
                          : 'Sélectionnez un centre régional et un cycle puis cliquez sur "Générer le Procès-Verbal" pour visualiser et imprimer le document certifié.'}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Sub-tab 2: Dossiers Étudiants & Pièces */}
              {archiveSubTab === 'dossiers' && (
                <div className="space-y-4">
                  {/* Filters Bar */}
                  <div className="p-4 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col md:flex-row items-stretch md:items-center gap-3">
                    <div className="flex-1 relative">
                      <Search className="w-4 h-4 absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={archiveDossierSearch}
                        onChange={(e) => setArchiveDossierSearch(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && loadArchiveDossierStudents()}
                        placeholder={lang === 'ar' ? 'بحث بالاسم، اللقب أو رقم التسجيل...' : 'Rechercher par nom, prénom, matricule...'}
                        className="w-full h-10 ps-10 pe-3.5 rounded-xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                      />
                    </div>

                    <div className="w-full md:w-56">
                      <select
                        value={archiveDossierCenterId}
                        onChange={(e) => setArchiveDossierCenterId(e.target.value ? Number(e.target.value) : '')}
                        className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                      >
                        <option value="">{lang === 'ar' ? 'كافة المراكز الجهوية' : 'Tous les centres'}</option>
                        {centers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.code} - {lang === 'ar' ? c.nameAr : c.nameFr}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="w-full md:w-40">
                      <select
                        value={archiveDossierLevel}
                        onChange={(e) => setArchiveDossierLevel(e.target.value as DegreeLevel | '')}
                        className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                      >
                        <option value="">{lang === 'ar' ? 'كافة الأطوار' : 'Tous cycles'}</option>
                        <option value="L3">Licence (L3)</option>
                        <option value="M2">Master (M2)</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={loadArchiveDossierStudents}
                      className="h-10 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${archiveDossierLoading ? 'animate-spin' : ''}`} />
                      <span>{lang === 'ar' ? 'تحديث' : 'Actualiser'}</span>
                    </button>
                  </div>

                  {/* Students Table */}
                  <div className="rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none overflow-hidden">
                    <div className="px-5 py-3 border-b border-slate-200 dark:border-zinc-800/40 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        {lang === 'ar'
                          ? `عرض أول ${archiveDossierStudents.length} ملف طالب (من إجمالي ${selectedArchiveYear.totalStudents.toLocaleString()})`
                          : `Affichage des ${archiveDossierStudents.length} premiers dossiers (sur un total de ${selectedArchiveYear.totalStudents.toLocaleString()})`}
                      </span>
                    </div>
                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-start text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50 dark:bg-black/60 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-semibold">
                            <th className="px-5 py-3.5 text-start">{t('colMatricule')}</th>
                            <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'الطالب' : 'Étudiant'}</th>
                            <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'المركز والتخصص' : 'Centre & Spécialité'}</th>
                            <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'الطور' : 'Cycle'}</th>
                            <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'حالة التدقيق' : 'Statut Dossier'}</th>
                            <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'الوثائق' : 'Pièces'}</th>
                            <th className="px-5 py-3.5 text-end">{t('colActions')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/40 dark:divide-zinc-800/40 bg-transparent dark:bg-transparent">
                          {archiveDossierLoading ? (
                            Array.from({ length: 5 }).map((_, idx) => (
                              <tr key={idx} className="animate-pulse">
                                <td colSpan={7} className="px-5 py-4">
                                  <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
                                </td>
                              </tr>
                            ))
                          ) : archiveDossierStudents.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="py-16 text-center text-slate-400">
                                {lang === 'ar' ? 'لا توجد ملفات مطابقة لشروط البحث.' : 'Aucun dossier étudiant trouvé pour ces critères.'}
                              </td>
                            </tr>
                          ) : (
                            archiveDossierStudents.map((student) => (
                              <tr key={student.id} className="hover:bg-slate-50 dark:hover:bg-zinc-900/40 transition-colors">
                                <td className="px-5 py-4 font-mono font-semibold text-slate-900 dark:text-white">
                                  {student.matricule}
                                </td>
                                <td className="px-5 py-4 font-medium text-slate-900 dark:text-white">
                                  <div>
                                    {lang === 'ar'
                                      ? `${student.lastNameAr || ''} ${student.firstNameAr || ''}`
                                      : `${student.lastNameFr} ${student.firstNameFr}`}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    {lang === 'ar'
                                      ? `${student.lastNameFr} ${student.firstNameFr}`
                                      : `${student.lastNameAr || ''} ${student.firstNameAr || ''}`}
                                  </div>
                                </td>
                                <td className="px-5 py-4 text-slate-600 dark:text-slate-300">
                                  <div className="font-semibold">{student.center?.nameFr || `Centre #${student.centerId}`}</div>
                                  <div className="text-[11px] text-slate-400">{student.specialty}</div>
                                  {student.transfers && student.transfers.some((tr) => tr.status === 'APPROVED') && (
                                    <div className="mt-1">
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20">
                                        <ArrowLeftRight className="w-3 h-3" />
                                        {lang === 'ar' ? 'طالب محوّل' : 'Étudiant transféré'}
                                      </span>
                                    </div>
                                  )}
                                </td>
                                <td className="px-5 py-4">
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                    {student.level}
                                  </span>
                                </td>
                                <td className="px-5 py-4">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      student.completenessStatus === 'GREEN'
                                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                                        : student.completenessStatus === 'RED'
                                        ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                                    }`}
                                  >
                                    {student.completenessStatus === 'GREEN'
                                      ? (lang === 'ar' ? 'مكتمل' : 'Complet')
                                      : student.completenessStatus === 'RED'
                                      ? (lang === 'ar' ? 'ناقص' : 'Incomplet')
                                      : (lang === 'ar' ? 'غير جاهز' : 'Non prêt')}
                                  </span>
                                </td>
                                <td className="px-5 py-4 text-slate-500">
                                  {student.documents?.length ?? 0} {lang === 'ar' ? 'وثيقة' : 'fichiers'}
                                </td>
                                <td className="px-5 py-4 text-end">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInspectingDossierStudent(student);
                                      setIsDossierSheetOpen(true);
                                    }}
                                    className="h-8 px-3 rounded-xl bg-[#007AFF]/10 hover:bg-[#007AFF]/20 text-[#007AFF] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>{lang === 'ar' ? 'فحص الملف والوثائق' : 'Inspecter le dossier'}</span>
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-tab 3: Registre des Transferts Archivés */}
              {archiveSubTab === 'transfers' && (
                <div className="space-y-6">
                  {/* Filter & Search Bar */}
                  <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                          {lang === 'ar' ? 'البحث عن طالب' : 'Rechercher un étudiant'}
                        </label>
                        <div className="relative">
                          <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={archiveTransfersSearch}
                            onChange={(e) => setArchiveTransfersSearch(e.target.value)}
                            placeholder={
                              lang === 'ar'
                                ? 'رقم التسجيل، اللقب أو الاسم...'
                                : 'Matricule, nom ou prénom...'
                            }
                            className="w-full h-11 ps-10 pe-3.5 rounded-xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                          {lang === 'ar' ? 'المركز الجهوي' : 'Centre Régional'}
                        </label>
                        <select
                          value={archiveTransfersCenterId}
                          onChange={(e) => setArchiveTransfersCenterId(e.target.value ? Number(e.target.value) : '')}
                          className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                        >
                          <option value="">{lang === 'ar' ? 'كافة المراكز' : 'Tous les centres'}</option>
                          {centers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.code} - {lang === 'ar' ? c.nameAr : c.nameFr}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                          {lang === 'ar' ? 'حالة التحويل' : 'Statut'}
                        </label>
                        <select
                          value={archiveTransfersStatus}
                          onChange={(e) => setArchiveTransfersStatus(e.target.value)}
                          className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                        >
                          <option value="ALL">{lang === 'ar' ? 'كافة الحالات' : 'Tous les statuts'}</option>
                          <option value="APPROVED">{lang === 'ar' ? 'مقبول / محول' : 'Approuvé'}</option>
                          <option value="REJECTED">{lang === 'ar' ? 'مرفوض' : 'Rejeté'}</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{archiveTransfers.length}</span>
                        <span>{lang === 'ar' ? 'عمليات تحويل مسجلة في هذا الأرشيف' : 'transferts enregistrés dans cette promotion archivée'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={loadArchiveTransfers}
                        disabled={archiveTransfersLoading}
                        className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${archiveTransfersLoading ? 'animate-spin' : ''}`} />
                        <span>{lang === 'ar' ? 'تحديث' : 'Actualiser'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Archive Transfers Table */}
                  <div className="rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none overflow-hidden">
                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-start text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50 dark:bg-black/60 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-semibold">
                            <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'الطالب' : 'Étudiant'}</th>
                            <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'مركز الانطلاق' : "Centre d'Origine"}</th>
                            <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'مركز الوصول' : 'Centre de Destination'}</th>
                            <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
                            <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'المبرر' : 'Motif'}</th>
                            <th className="px-5 py-3.5 text-center">{lang === 'ar' ? 'الحالة' : 'Statut'}</th>
                            <th className="px-5 py-3.5 text-end">{lang === 'ar' ? 'الملف الأرشيفي' : 'Dossier'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/40 dark:divide-zinc-800/40 bg-transparent dark:bg-transparent">
                          {archiveTransfersLoading ? (
                            Array.from({ length: 4 }).map((_, idx) => (
                              <tr key={idx} className="animate-pulse">
                                <td colSpan={7} className="px-5 py-4">
                                  <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
                                </td>
                              </tr>
                            ))
                          ) : archiveTransfers.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="py-16 text-center text-slate-400">
                                <ArrowLeftRight className="w-8 h-8 mx-auto mb-2 opacity-30" />
                                <p className="font-medium">
                                  {lang === 'ar'
                                    ? 'لا توجد عمليات تحويل مسجلة لهذه الدفعة المؤرشفة.'
                                    : 'Aucun enregistrement de transfert archivé pour cette promotion.'}
                                </p>
                              </td>
                            </tr>
                          ) : (
                            archiveTransfers.map((item) => {
                              const st = item.student;
                              const originName = item.fromCenter
                                ? isRtl
                                  ? item.fromCenter.nameAr || item.fromCenter.nameFr
                                  : item.fromCenter.nameFr || item.fromCenter.nameAr
                                : '—';
                              const destName = item.toCenter
                                ? isRtl
                                  ? item.toCenter.nameAr || item.toCenter.nameFr
                                  : item.toCenter.nameFr || item.toCenter.nameAr
                                : '—';

                              return (
                                <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-zinc-900/40 transition-colors">
                                  <td className="px-5 py-4 align-middle">
                                    <div className="font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                      {st ? `${st.lastNameFr} ${st.firstNameFr}` : '—'}
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                      {st?.lastNameAr} {st?.firstNameAr}
                                    </div>
                                    <div className="flex items-center gap-1.5 mt-1">
                                      <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300">
                                        {st?.matricule}
                                      </span>
                                      {st?.level && (
                                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400">
                                          {st.level}
                                        </span>
                                      )}
                                    </div>
                                  </td>

                                  <td className="px-5 py-4 align-middle">
                                    <div className="font-semibold text-slate-800 dark:text-slate-200">{originName}</div>
                                    <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-white/10 text-slate-500">
                                      {item.fromCenter?.code}
                                    </span>
                                  </td>

                                  <td className="px-5 py-4 align-middle">
                                    <div className="flex items-center gap-1.5">
                                      <ArrowRight className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 rtl:rotate-180 shrink-0" />
                                      <div>
                                        <div className="font-semibold text-purple-900 dark:text-purple-300">{destName}</div>
                                        <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-purple-500/10 text-purple-700 dark:text-purple-400 font-medium">
                                          {item.toCenter?.code}
                                        </span>
                                      </div>
                                    </div>
                                  </td>

                                  <td className="px-5 py-4 align-middle whitespace-nowrap text-slate-600 dark:text-slate-400 text-xs font-mono">
                                    {new Date(item.createdAt).toLocaleDateString(lang === 'ar' ? 'ar-DZ' : 'fr-FR', {
                                      day: '2-digit',
                                      month: '2-digit',
                                      year: 'numeric',
                                    })}
                                  </td>

                                  <td className="px-5 py-4 align-middle max-w-[200px]">
                                    <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2 leading-tight" title={item.reason || ''}>
                                      {item.reason || '—'}
                                    </p>
                                  </td>

                                  <td className="px-5 py-4 align-middle text-center whitespace-nowrap">
                                    <TransferStatusBadge status={item.status} />
                                  </td>

                                  <td className="px-5 py-4 text-end align-middle whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() => handleInspectArchiveTransferStudent(item.studentId)}
                                      className="h-8 px-3 rounded-xl bg-[#007AFF]/10 hover:bg-[#007AFF]/20 text-[#007AFF] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>{lang === 'ar' ? 'فحص الملف' : 'Inspecter'}</span>
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
          <div className="space-y-6">
            {/* 1. Hero Card: Active Campaign & Quick Rollover Trigger */}
            <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
              <div className="absolute top-0 right-0 w-96 h-96 bg-[#007AFF]/10 dark:bg-[#0A84FF]/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

              <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-3 max-w-2xl">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold shadow-xs">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Campagne Active en Cours • {activeAcademicYear?.label || 'Aucune'}</span>
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                    Cycle Universitaire & Archives Nationales
                  </h2>

                  <p className="text-xs sm:text-sm text-slate-500 dark:text-[#98989D] leading-relaxed">
                    Gestion centralisée du cycle de vie des promotions. La clôture d’une année verrouille l’intégralité des dossiers, PVs et pièces en coffre-fort numérique non-modifiable, et initialise un environnement vierge pour les 60 centres régionaux.
                  </p>
                </div>

                <div className="shrink-0 flex flex-col sm:flex-row gap-3">
                  {activeAcademicYear && (
                    <button
                      type="button"
                      onClick={() => handleOpenArchiveView(activeAcademicYear)}
                      className="h-12 px-5 rounded-2xl bg-slate-100 dark:bg-zinc-950 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
                    >
                      <FileText className="w-4 h-4 text-[#007AFF]" />
                      <span>{lang === 'ar' ? 'معاينة المحاضر والملفات' : 'Consulter les PV & Dossiers'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleOpenRolloverSheet}
                    className="h-12 px-6 rounded-2xl bg-gradient-to-r from-[#007AFF] to-[#5856D6] hover:opacity-95 text-white text-xs sm:text-sm font-semibold shadow-md shadow-[#007AFF]/25 flex items-center justify-center gap-2.5 active:scale-[0.98] transition-all"
                  >
                    <Archive className="w-4 h-4" />
                    <span>Clôturer l’année & Ouvrir une nouvelle campagne</span>
                    <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                  </button>
                </div>
              </div>

              {/* Active Year KPI Snapshot Grid */}
              {activeAcademicYear && (
                <div className="mt-8 pt-6 border-t border-slate-200 dark:border-zinc-800/40 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Inscrits (Total)</p>
                    <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                      {activeAcademicYear.totalStudents.toLocaleString()}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50">
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Dossiers Complets</p>
                    <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                      {activeAcademicYear.completCount.toLocaleString()}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50">
                    <p className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">Validés SDED</p>
                    <p className="text-xl font-bold text-blue-700 dark:text-blue-400 mt-1">
                      {activeAcademicYear.validatedCount.toLocaleString()}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50">
                    <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">En attente audit</p>
                    <p className="text-xl font-bold text-amber-700 dark:text-amber-400 mt-1">
                      {activeAcademicYear.pendingAuditCount.toLocaleString()}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50">
                    <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">Rejetés / À corriger</p>
                    <p className="text-xl font-bold text-rose-700 dark:text-rose-400 mt-1">
                      {activeAcademicYear.rejectedCount.toLocaleString()}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">PDFs en Coffre</p>
                    <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                      {activeAcademicYear.documentsCount.toLocaleString()}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Coffre des Archives Nationales (Table of Past Campaigns) */}
            <div className="rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none overflow-hidden">
              <div className="p-5 border-b border-slate-200 dark:border-zinc-800/40 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#5856D6]/15 text-[#5856D6] flex items-center justify-center">
                    <History className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {lang === 'ar' ? 'خزينة الأرشيف الوطني وسجل الحملات' : 'Coffre des Archives Nationales & Historique des Campagnes'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-[#98989D]">
                      {lang === 'ar' ? 'سجلات مختومة للقراءة فقط ومعاينة المحاضر الرسمية والملفات.' : 'Registres scellés en lecture seule et consultation des PVs certifiés.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={fetchYears}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  title={t('refreshData')}
                >
                  <RefreshCw className={`w-4 h-4 ${yearsLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              <div className="w-full overflow-x-auto">
                <table className="w-full text-start text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50 dark:bg-black/60 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-semibold">
                      <th className="px-5 py-3.5 text-start">{t('academicYear')}</th>
                      <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'حالة الحملة الأكاديمية' : 'Statut de la Campagne'}</th>
                      <th className="px-5 py-3.5 text-start">{t('kpiTotalStudents')}</th>
                      <th className="px-5 py-3.5 text-start">{t('kpiCompleteDossiers')}</th>
                      <th className="px-5 py-3.5 text-start">{t('kpiValidatedSded')}</th>
                      <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'وثائق PDF' : 'Documents PDF'}</th>
                      <th className="px-5 py-3.5 text-end">{t('colActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/40 dark:divide-zinc-800/40 bg-transparent dark:bg-transparent">
                    {yearsLoading ? (
                      Array.from({ length: 6 }).map((_, idx) => (
                        <tr key={idx} className="animate-pulse">
                          {/* Année */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-4 w-24 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Statut */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-5 w-24 bg-slate-200 dark:bg-zinc-950 rounded-full" />
                          </td>
                          {/* Total */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-4 w-12 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Complets */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-4 w-12 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Validés */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-4 w-12 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Documents */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-4 w-12 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Actions */}
                          <td className="px-5 py-4 text-end">
                            <div className="h-8 w-20 bg-slate-200 dark:bg-zinc-950 rounded-xl ms-auto" />
                          </td>
                        </tr>
                      ))
                    ) : academicYears.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-20 text-center text-slate-400">
                          {lang === 'ar' ? 'لا توجد أي سنة جامعية مسجلة.' : 'Aucune année universitaire enregistrée.'}
                        </td>
                      </tr>
                    ) : (
                      academicYears.map((yr) => (
                        <tr
                          key={yr.id}
                          className="hover:bg-slate-50 dark:hover:bg-zinc-900/40 transition-colors"
                        >
                          <td className="px-5 py-4 text-start">
                            <div className="flex items-center gap-2.5">
                              <Calendar className="w-4 h-4 text-slate-400" />
                              <span className="font-bold text-sm text-slate-900 dark:text-white">
                                {yr.label}
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-4 text-start">
                            {yr.isCurrent ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                {lang === 'ar' ? 'حملة نشطة' : 'Campagne Active'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                <Lock className="w-3 h-3" />
                                {lang === 'ar' ? 'مؤرشفة (للقراءة فقط)' : 'Archivée (Lecture seule)'}
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-4 font-semibold text-slate-900 dark:text-white text-start">
                            {yr.totalStudents.toLocaleString()}
                          </td>
                          <td className="px-5 py-4 text-start">
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              {yr.completCount.toLocaleString()}
                            </span>
                            <span className="text-slate-400 text-[10px] ms-1">
                              ({yr.totalStudents > 0 ? Math.round((yr.completCount / yr.totalStudents) * 100) : 0}%)
                            </span>
                          </td>
                          <td className="px-5 py-4 text-start">
                            <span className="font-bold text-blue-700 dark:text-blue-400">
                              {yr.validatedCount.toLocaleString()}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-slate-500 dark:text-slate-400 text-start">
                            {yr.documentsCount.toLocaleString()} {lang === 'ar' ? 'ملف' : 'fichiers'}
                          </td>
                          <td className="px-5 py-4 text-end">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenArchiveView(yr)}
                                className="h-8 px-3 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>{lang === 'ar' ? 'معاينة المحاضر والملفات' : 'Consulter les PV & Dossiers'}</span>
                              </button>

                              {!yr.isCurrent && yr.status !== 'ARCHIVED' && yr.status !== 'CLOSED' && (
                                <button
                                  type="button"
                                  disabled={activatingYearId === yr.id}
                                  onClick={() => handleActivateYear(yr)}
                                  className="h-8 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 hover:bg-amber-100 text-amber-700 dark:text-amber-400 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                                >
                                  {activatingYearId === yr.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Sparkles className="w-3.5 h-3.5" />
                                  )}
                                  <span>{lang === 'ar' ? 'تعيين كحملة نشطة' : 'Définir comme active'}</span>
                                </button>
                              )}

                              {!yr.isCurrent && yr.totalStudents === 0 && yr.status !== 'ARCHIVED' && yr.status !== 'CLOSED' && (
                                <button
                                  type="button"
                                  disabled={deletingYearId === yr.id}
                                  onClick={() => handleDeleteAcademicYear(yr)}
                                  className="h-8 px-2.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/30 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                                  title="Supprimer l'année universitaire vierge"
                                >
                                  {deletingYearId === yr.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                  <span>{t('delete')}</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          )
        )}

        {/* ========================================================================= */}
        {/* TAB 5: RÈGLES DOCUMENTAIRES & EXCEPTIONS DE SPÉCIALITÉ */}
        {/* ========================================================================= */}
        {activeTab === 'documents' && (
          <div className="space-y-4">
            {/* Top Toolbar / Hero Banner */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white dark:bg-transparent p-4 sm:p-5 rounded-3xl border border-slate-200 dark:border-zinc-800/40 shadow-sm">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-xl bg-[#007AFF]/15 text-[#007AFF] flex items-center justify-center">
                    <FileText className="w-4 h-4" />
                  </div>
                  <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                    {lang === 'ar' ? 'محرك القواعد الوثائقية والاستثناءات' : 'Moteur de Règles Documentaires & Exceptions'}
                  </h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-[#98989D] max-w-2xl">
                  {lang === 'ar' ? 'حدد إلزامية الوثائق الثبوتية حسب الطور الأكاديمي (ليسانس أو ماستر) وقم بضبط الاستثناءات الخاصة بكل تخصص.' : 'Définissez l’exigibilité des pièces justificatives par palier académique (Licence L3 vs Master M2) et configurez les dérogations spécifiques par spécialité.'}
                </p>
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder={lang === 'ar' ? 'البحث بالرمز أو التسمية…' : 'Filtrer par code ou libellé…'}
                    value={docSearch}
                    onChange={(e) => setDocSearch(e.target.value)}
                    className="w-full h-9 ps-9 pe-4 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={fetchDocs}
                  disabled={docsLoading}
                  className="h-9 px-3 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
                  title={t('refreshData')}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${docsLoading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleOpenNewDocSheet}
                  className="h-9 px-3.5 rounded-2xl bg-[#007AFF] text-white text-xs font-semibold shadow-sm hover:bg-[#0066CC] active:scale-95 transition-all flex items-center gap-1.5 shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'وثيقة جديدة' : 'Nouveau Document'}</span>
                </button>
              </div>
            </div>

            {/* Global Document Types Table */}
            <div className="rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none overflow-hidden">
              <div className="w-full overflow-x-auto">
                <table className="w-full text-start text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50 dark:bg-black/60 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-semibold">
                      <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'رمز الوثيقة' : 'Code Document'}</th>
                      <th className="px-5 py-3.5 text-start">{lang === 'ar' ? 'التسمية الرسمية (فرنسية / عربية)' : 'Intitulé Officiel (FR / AR)'}</th>
                      <th className="px-5 py-3.5 text-center">{lang === 'ar' ? 'إلزامية L3' : 'Requis L3 (Switch)'}</th>
                      <th className="px-5 py-3.5 text-center">{lang === 'ar' ? 'إلزامية M2' : 'Requis M2 (Switch)'}</th>
                      <th className="px-5 py-3.5 text-center">{lang === 'ar' ? 'مفعّل' : 'Statut Actif (Switch)'}</th>
                      <th className="px-5 py-3.5 text-end">{lang === 'ar' ? 'الاستثناءات حسب التخصص' : 'Exceptions par Spécialité'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/40 dark:divide-zinc-800/40 bg-transparent dark:bg-transparent">
                    {docsLoading ? (
                      Array.from({ length: 6 }).map((_, idx) => (
                        <tr key={idx} className="animate-pulse">
                          {/* Code */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-4 w-20 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Nom FR / AR */}
                          <td className="px-5 py-4 text-start">
                            <div className="h-4 w-40 bg-slate-200 dark:bg-zinc-950 rounded mb-1.5" />
                            <div className="h-3 w-28 bg-slate-200/60 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* L3 Switch */}
                          <td className="px-5 py-4 text-center">
                            <div className="h-6 w-11 bg-slate-200 dark:bg-zinc-950 rounded-full mx-auto" />
                          </td>
                          {/* M2 Switch */}
                          <td className="px-5 py-4 text-center">
                            <div className="h-6 w-11 bg-slate-200 dark:bg-zinc-950 rounded-full mx-auto" />
                          </td>
                          {/* Actif Switch */}
                          <td className="px-5 py-4 text-center">
                            <div className="h-6 w-11 bg-slate-200 dark:bg-zinc-950 rounded-full mx-auto" />
                          </td>
                          {/* Exceptions / Actions */}
                          <td className="px-5 py-4 text-end">
                            <div className="h-8 w-24 bg-slate-200 dark:bg-zinc-950 rounded-xl ms-auto" />
                          </td>
                        </tr>
                      ))
                    ) : filteredDocTypes.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-16 text-center text-slate-400">
                          <FileText className="w-8 h-8 mx-auto text-slate-400 mb-2 stroke-[1.5]" />
                          <p className="font-semibold text-xs text-slate-900 dark:text-white">
                            {lang === 'ar' ? 'لم يتم العثور على أي نوع وثيقة' : 'Aucun type de document trouvé'}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-1 mb-3">
                            {lang === 'ar' ? 'أضف نوع وثيقة جديد أو عدل معيار البحث.' : 'Ajoutez un nouveau type de document ou modifiez votre filtre de recherche.'}
                          </p>
                          <button
                            type="button"
                            onClick={handleOpenNewDocSheet}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl bg-[#007AFF] text-white text-xs font-semibold shadow-xs hover:bg-[#0066CC] active:scale-95 transition-all"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{lang === 'ar' ? 'إضافة وثيقة' : 'Ajouter un Document'}</span>
                          </button>
                        </td>
                      </tr>
                    ) : (
                      filteredDocTypes.map((doc) => {
                        const exceptionsCount = doc.exceptions?.length || 0;
                        return (
                          <tr
                            key={doc.id}
                            className="hover:bg-slate-50 dark:hover:bg-zinc-900/40 transition-colors"
                          >
                            <td className="px-5 py-4 font-mono font-bold text-[#007AFF] text-xs text-start">
                              {doc.code}
                            </td>
                            <td className="px-5 py-4 text-start">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {doc.nameFr}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-[#98989D] font-arabic">
                                {doc.nameAr}
                              </div>
                            </td>

                            {/* L3 Toggle Switch */}
                            <td className="px-5 py-4 text-center">
                              <div className="inline-flex items-center justify-center">
                                <IOSToggleSwitch
                                  checked={Boolean(doc.isMandatoryForL3)}
                                  onChange={() =>
                                    handleToggleDocFlag(
                                      doc.id,
                                      'isMandatoryForL3',
                                      Boolean(doc.isMandatoryForL3),
                                    )
                                  }
                                />
                              </div>
                            </td>

                            {/* M2 Toggle Switch */}
                            <td className="px-5 py-4 text-center">
                              <div className="inline-flex items-center justify-center">
                                <IOSToggleSwitch
                                  checked={Boolean(doc.isMandatoryForM2)}
                                  onChange={() =>
                                    handleToggleDocFlag(
                                      doc.id,
                                      'isMandatoryForM2',
                                      Boolean(doc.isMandatoryForM2),
                                    )
                                  }
                                />
                              </div>
                            </td>

                            {/* IsActive Toggle Switch */}
                            <td className="px-5 py-4 text-center">
                              <div className="inline-flex items-center justify-center">
                                <IOSToggleSwitch
                                  checked={Boolean(doc.isActive)}
                                  onChange={() =>
                                    handleToggleDocFlag(doc.id, 'isActive', Boolean(doc.isActive))
                                  }
                                />
                              </div>
                            </td>

                            {/* Specialty Exceptions & Delete Actions */}
                            <td className="px-5 py-4 text-end">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedDocTypeForExceptions(doc);
                                    setIsAddingException(false);
                                    setIsExceptionsSheetOpen(true);
                                  }}
                                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all active:scale-95"
                                >
                                  {exceptionsCount > 0 ? (
                                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#007AFF] text-white">
                                      {exceptionsCount} {lang === 'ar' ? 'استثناء' : (exceptionsCount > 1 ? 'exceptions' : 'exception')}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-slate-500 dark:text-[#98989D]">
                                      {lang === 'ar' ? 'قاعدة عامة' : 'Règle globale'}
                                    </span>
                                  )}
                                  <span className="hidden sm:inline">{lang === 'ar' ? 'إدارة الاستثناءات' : 'Gérer les exceptions'}</span>
                                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 rtl:rotate-180" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDeleteDocumentType(doc)}
                                  disabled={deletingDocId === doc.id}
                                  className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/30 transition-all disabled:opacity-40"
                                  title={lang === 'ar' ? `حذف الوثيقة نهائياً ${doc.nameAr || doc.nameFr}` : `Supprimer définitivement le document ${doc.nameFr}`}
                                >
                                  {deletingDocId === doc.id ? (
                                    <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
                                  ) : (
                                    <Trash2 className="w-4 h-4" />
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 6: DYNAMIC REGIONAL CENTERS MANAGEMENT */}
        {/* ========================================================================= */}
        {activeTab === 'centers' && (
          <div className="space-y-5">
            {/* Center Vault Decoupling Architecture Banner */}
            <div className="p-5 rounded-3xl bg-gradient-to-r from-blue-50/80 via-indigo-50/40 to-white dark:from-blue-950/25 dark:via-indigo-950/15 dark:to-[#1C1C1E] border border-slate-200 dark:border-zinc-800/40 shadow-sm space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-2xl bg-[#007AFF] text-white flex items-center justify-center shadow-sm">
                    <Archive className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {t('centerVaultTitle')}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-[#98989D]">
                      {lang === 'ar' ? 'استقلالية البيانات عن الحسابات الفردية وتوريث أفواج المتخرجين' : 'Indépendance structurelle des données et transmission pérenne des cohortes'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-blue-100/80 dark:bg-blue-900/40 text-[#007AFF] dark:text-[#0A84FF] border border-slate-200 dark:border-zinc-800/40">
                    <Layers className="w-3.5 h-3.5" />
                    <span>{t('centerVaultBadge')}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-slate-200 dark:border-zinc-800/40">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{t('centerInheritanceActive')}</span>
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed border-t border-slate-200 dark:border-zinc-800/40/80 pt-2.5">
                {t('centerVaultDesc')}
              </p>
            </div>

            {/* Hero Header Card */}
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-white dark:bg-transparent p-5 rounded-3xl border border-slate-200 dark:border-zinc-800/40 shadow-none">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#007AFF]/10 dark:bg-[#007AFF]/20 text-[#007AFF] flex items-center justify-center">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                    {lang === 'ar' ? 'المراكز الجامعية الجهوية' : 'Centres Régionaux Universitaires'}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {activeCentersCount}/{centers.length} {lang === 'ar' ? 'مركز رسمي لجامعة التكوين المتواصل' : "Centres Officiels de l'UFC"}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-[#98989D]">
                  {lang === 'ar' ? 'الإشراف على الشبكة الوطنية اللامركزية وتدفق ملفات الخريجين.' : 'Supervision du réseau national déconcentré et gestion autonome des coffres de centres.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
                <div className="relative w-full sm:w-72">
                  <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder={lang === 'ar' ? 'البحث بالرمز أو الاسم بالعربية أو الفرنسية…' : 'Rechercher code, nom FR ou AR…'}
                    value={centerSearch}
                    onChange={(e) => setCenterSearch(e.target.value)}
                    className="w-full h-9 ps-9 pe-8 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
                  />
                  {centerSearch && (
                    <button
                      type="button"
                      onClick={() => setCenterSearch('')}
                      className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleOpenCreateCenter}
                  className="h-9 px-4 rounded-2xl bg-[#007AFF] hover:bg-[#0062cc] text-white text-xs font-semibold shadow-sm flex items-center gap-2 active:scale-95 transition-all w-full sm:w-auto justify-center cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{lang === 'ar' ? '+ إضافة مركز جهوي' : '+ Ajouter un Centre Régional'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenGlobalDangerModal()}
                  className="h-9 px-4 rounded-2xl bg-red-500/10 hover:bg-red-500/20 text-[#FF3B30] dark:text-[#FF453A] border border-red-500/30 text-xs font-bold shadow-xs flex items-center gap-2 active:scale-95 transition-all w-full sm:w-auto justify-center cursor-pointer"
                  title={t('globalDangerZoneTitle')}
                >
                  <ShieldAlert className="w-4 h-4" />
                  <span>{t('globalDangerZoneBtn')}</span>
                </button>
              </div>
            </div>

            {/* KPI Cards Ribbon */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? 'مجموع المراكز' : 'Total Centres'}
                  </span>
                  <Building2 className="w-4 h-4 text-[#007AFF]" />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                    {centers.length}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-[#98989D]">
                    {lang === 'ar' ? 'مسجل' : 'enregistrés'}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? 'المراكز النشطة' : 'Centres Actifs'}
                  </span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tracking-tight">
                    {activeCentersCount}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-[#98989D]">
                    {lang === 'ar' ? 'قيد العمل' : 'opérationnels'}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t('totalVaultStudents')}
                  </span>
                  <FolderArchive className="w-4 h-4 text-[#5856D6]" />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-[#5856D6] dark:text-[#5E5CE6] tracking-tight">
                    {centers.reduce((sum, c) => sum + (c.studentCount ?? c._count?.students ?? 0), 0).toLocaleString()}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-[#98989D]">
                    {lang === 'ar' ? 'ملف محفوظ' : 'dossiers au coffre'}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? 'المشغلون النشطون' : 'Opérateurs Actifs'}
                  </span>
                  <ShieldCheck className="w-4 h-4 text-amber-500" />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-amber-600 dark:text-amber-400 tracking-tight">
                    {centers.reduce((sum, c) => sum + (c.operatorCount ?? c._count?.users ?? 0), 0)}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-[#98989D]">
                    {lang === 'ar' ? 'مشغل' : 'opérateurs'}
                  </span>
                </div>
              </div>
            </div>

            {/* Dynamic Centers Table */}
            <div className="rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none overflow-hidden">
              <div className="w-full overflow-x-auto">
                <table className="w-full text-start text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50 dark:bg-black/60 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-semibold">
                      <th className="px-3 py-3 text-start whitespace-nowrap">{lang === 'ar' ? 'الرمز التقني' : 'Code Technique'}</th>
                      <th className="px-3 py-3 text-start whitespace-nowrap">{lang === 'ar' ? 'الاسم بالفرنسية' : 'Nom en Français'}</th>
                      <th className="px-3 py-3 text-start whitespace-nowrap">{lang === 'ar' ? 'الاسم بالعربية' : 'Nom en Arabe'}</th>
                      <th className="px-2.5 py-3 text-center whitespace-nowrap">{lang === 'ar' ? 'الطور' : 'Cycle'}</th>
                      <th className="px-2.5 py-3 text-center whitespace-nowrap">{lang === 'ar' ? 'خزينة الطلبة' : 'Coffre-fort'}</th>
                      <th className="px-2.5 py-3 text-center whitespace-nowrap">{lang === 'ar' ? 'المشغلون' : 'Opérateurs'}</th>
                      <th className="px-2.5 py-3 text-center whitespace-nowrap">{t('colStatus')}</th>
                      <th className="px-3 py-3 text-center whitespace-nowrap">{t('colActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/40 dark:divide-zinc-800/40 bg-transparent dark:bg-transparent">
                    {centersLoading ? (
                      Array.from({ length: 6 }).map((_, idx) => (
                        <tr key={idx} className="animate-pulse">
                          {/* Code */}
                          <td className="px-3 py-3 text-start">
                            <div className="h-4 w-16 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Nom FR */}
                          <td className="px-3 py-3 text-start">
                            <div className="h-4 w-28 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Nom AR */}
                          <td className="px-3 py-3 text-start">
                            <div className="h-4 w-24 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Cycle */}
                          <td className="px-2.5 py-3 text-center">
                            <div className="h-4 w-14 bg-slate-200 dark:bg-zinc-950 rounded mx-auto" />
                          </td>
                          {/* Effectif */}
                          <td className="px-2.5 py-3 text-center">
                            <div className="h-4 w-12 bg-slate-200 dark:bg-zinc-950 rounded mx-auto" />
                          </td>
                          {/* Opérateurs */}
                          <td className="px-2.5 py-3 text-center">
                            <div className="h-4 w-10 bg-slate-200 dark:bg-zinc-950 rounded mx-auto" />
                          </td>
                          {/* Statut */}
                          <td className="px-2.5 py-3 text-center">
                            <div className="h-6 w-11 bg-slate-200 dark:bg-zinc-950 rounded-full mx-auto" />
                          </td>
                          {/* Actions */}
                          <td className="px-3 py-3 text-center">
                            <div className="h-7 w-20 bg-slate-200 dark:bg-zinc-950 rounded-xl mx-auto" />
                          </td>
                        </tr>
                      ))
                    ) : filteredCenters.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-20 text-center text-slate-400">
                          {lang === 'ar' ? 'لم يتم العثور على أي مركز جهوي.' : 'Aucun centre régional trouvé.'}
                        </td>
                      </tr>
                    ) : (
                      filteredCenters.map((c: Center) => {
                        const studentCount = c.studentCount ?? c._count?.students ?? 0;
                        const operatorCount = c.operatorCount ?? c._count?.users ?? 0;
                        const isToggling = togglingCenterId === c.id;

                        return (
                          <tr
                            key={c.id}
                            className="hover:bg-slate-50 dark:hover:bg-zinc-900/40 transition-colors"
                          >
                            {/* Code technique */}
                            <td className="px-3 py-2.5 text-start whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => router.push(`/dashboard/admin/centers/${c.id}`)}
                                className="font-mono font-bold text-[#007AFF] bg-[#007AFF]/10 dark:bg-[#007AFF]/20 border border-blue-200 dark:border-blue-800/60 px-2 py-0.5 rounded-lg text-xs hover:bg-[#007AFF] hover:text-white transition-all cursor-pointer"
                                title={lang === 'ar' ? `فتح إدارة وتهيئة مركز ${c.nameAr}` : `Ouvrir la gestion et zone de danger de ${c.nameFr}`}
                              >
                                {c.code}
                              </button>
                            </td>

                            {/* Nom en Français */}
                            <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-white text-start">
                              <button
                                type="button"
                                onClick={() => router.push(`/dashboard/admin/centers/${c.id}`)}
                                className="hover:text-[#007AFF] text-start transition-colors cursor-pointer block max-w-[130px] sm:max-w-[155px] truncate"
                                title={c.nameFr}
                              >
                                {c.nameFr}
                              </button>
                            </td>

                            {/* Nom en Arabe */}
                            <td className="px-3 py-2.5 font-arabic font-medium text-xs text-slate-900 dark:text-white text-start">
                              <span className="block max-w-[120px] sm:max-w-[145px] truncate" title={c.nameAr}>
                                {c.nameAr}
                              </span>
                            </td>

                            {/* Cycle d'études */}
                            <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                              {c.level ? (
                                <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border border-slate-200 dark:border-zinc-800/40 ${
                                  c.level === 'L3'
                                    ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                                    : 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300'
                                }`}>
                                  {c.level === 'L3' ? 'Licence L3' : 'Master M2'}
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-400">
                                  {lang === 'ar' ? 'كافة الأطوار' : 'Tous cycles'}
                                </span>
                              )}
                            </td>

                            {/* Effectif Étudiants (Coffre-fort physique) */}
                            <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                              <div
                                className="inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs font-semibold"
                                title={`${studentCount.toLocaleString()} ${lang === 'ar' ? 'طالب' : 'étudiants'}`}
                              >
                                <GraduationCap className="w-3.5 h-3.5 text-[#5856D6]" />
                                <span className="text-slate-900 dark:text-white">
                                  {studentCount.toLocaleString()}
                                </span>
                              </div>
                            </td>

                            {/* Opérateurs Actifs */}
                            <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                              <div
                                className="inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs font-semibold"
                                title={operatorCount === 0 ? (lang === 'ar' ? '0 مشغل (محفوظ للربط لاحقاً)' : '0 opérateur (comptes préservés)') : `${operatorCount} ${lang === 'ar' ? 'مشغلين' : 'opérateur(s)'}`}
                              >
                                <Users className="w-3.5 h-3.5 text-[#007AFF]" />
                                <span className="text-slate-900 dark:text-white">
                                  {operatorCount}
                                </span>
                              </div>
                            </td>

                            {/* Statut Toggle Switch */}
                            <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                              <div className="inline-flex items-center justify-center gap-1.5">
                                {isToggling ? (
                                  <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />
                                ) : (
                                  <IOSToggleSwitch
                                    checked={c.isActive}
                                    onChange={() => handleToggleCenterStatus(c.id)}
                                  />
                                )}
                                <span
                                  className={`text-[10px] font-bold ${
                                    c.isActive
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  {c.isActive ? t('active') : t('inactive')}
                                </span>
                              </div>
                            </td>

                            {/* Actions: Danger Zone + Vault + Edit */}
                            <td className="px-3 py-2.5 text-center whitespace-nowrap">
                              <div className="inline-flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => router.push(`/dashboard/admin/centers/${c.id}`)}
                                  className="p-1.5 rounded-xl bg-red-500/10 hover:bg-red-500 text-red-600 dark:text-red-400 hover:text-white border border-red-200 dark:border-red-900/60 transition-all active:scale-95 shadow-sm cursor-pointer"
                                  title={lang === 'ar' ? `إدارة ومنطقة خطر مركز ${c.nameAr}` : `Zone de danger & Gestion du centre ${c.nameFr}`}
                                  aria-label={lang === 'ar' ? 'منطقة الخطر' : 'Zone de Danger'}
                                >
                                  <ShieldAlert className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenCenterVault(c)}
                                  className="p-1.5 rounded-xl bg-[#007AFF]/10 hover:bg-[#007AFF] text-[#007AFF] hover:text-white border border-blue-200 dark:border-blue-800/60 transition-all active:scale-95 shadow-sm cursor-pointer"
                                  title={lang === 'ar' ? `معاينة أرشيف خزينة ${c.nameAr}` : `Inspecter le coffre-fort de ${c.nameFr}`}
                                  aria-label={lang === 'ar' ? 'الخزينة' : 'Coffre-fort'}
                                >
                                  <FolderArchive className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditCenter(c)}
                                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-zinc-950 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-all active:scale-95 cursor-pointer"
                                  title={lang === 'ar' ? `تعديل المركز ${c.nameAr || c.nameFr}` : `Modifier le centre ${c.nameFr}`}
                                  aria-label={t('edit')}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 7: DYNAMIC EXCEL COLUMN MAPPINGS */}
        {/* ========================================================================= */}
        {activeTab === 'excel-mapping' && (
          <div className="space-y-5">
            {/* Architectural Banner */}
            <div className="p-5 rounded-3xl bg-gradient-to-r from-emerald-50/80 via-teal-50/40 to-white dark:from-emerald-950/25 dark:via-teal-950/15 dark:to-[#1C1C1E] border border-slate-200 dark:border-zinc-800/40 shadow-sm space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {t('excelMappingTitle')}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-[#98989D]">
                      {t('excelMappingSubtitle')}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-slate-200 dark:border-zinc-800/40">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      {excelMappings.filter((m) => m.isRequired).length} {t('excelMappingMandatoryBadge')}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-blue-100/80 dark:bg-blue-900/40 text-[#007AFF] dark:text-[#0A84FF] border border-slate-200 dark:border-zinc-800/40">
                    <Layers className="w-3.5 h-3.5" />
                    <span>
                      {excelMappings.length} {t('excelMappingTotalCols')}
                    </span>
                  </span>
                </div>
              </div>

              {/* Filter / Search Bar */}
              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute start-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder={t('excelMappingSearchPlaceholder')}
                    value={excelMappingSearch}
                    onChange={(e) => setExcelMappingSearch(e.target.value)}
                    className="w-full ps-10 pe-4 py-2 rounded-2xl bg-white dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#007AFF] shadow-2xs"
                  />
                  {excelMappingSearch && (
                    <button
                      type="button"
                      onClick={() => setExcelMappingSearch('')}
                      className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => fetchExcelMappingsList(true)}
                  disabled={excelMappingsLoading}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold shadow-2xs transition-all active:scale-95 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${excelMappingsLoading ? 'animate-spin text-[#007AFF]' : ''}`} />
                  <span>{lang === 'ar' ? 'تحديث' : 'Actualiser'}</span>
                </button>
              </div>
            </div>

            {/* Table Container */}
            <div className="bg-white dark:bg-transparent rounded-3xl border border-slate-200 dark:border-zinc-800/40 shadow-sm overflow-hidden">
              <div className="w-full overflow-x-auto">
                <table className="w-full text-xs text-start border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50/75 dark:bg-black/60 text-slate-500 dark:text-slate-400 font-semibold">
                      <th className="px-5 py-3.5 text-start">{t('excelMappingDbField')}</th>
                      <th className="px-5 py-3.5 text-start">{t('excelMappingExcelHeader')}</th>
                      <th className="px-5 py-3.5 text-start">{t('excelMappingLabelFr')}</th>
                      <th className="px-5 py-3.5 text-start">{t('excelMappingLabelAr')}</th>
                      <th className="px-5 py-3.5 text-center">{t('excelMappingIsRequired')}</th>
                      <th className="px-5 py-3.5 text-end">{t('excelMappingActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/20 dark:divide-zinc-800/40/60">
                    {excelMappingsLoading ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                          <div className="flex flex-col items-center justify-center gap-2">
                            <Loader2 className="w-6 h-6 animate-spin text-[#007AFF]" />
                            <span>{lang === 'ar' ? 'جاري تحميل الإعدادات...' : 'Chargement des mappages...'}</span>
                          </div>
                        </td>
                      </tr>
                    ) : excelMappings.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                          {lang === 'ar' ? 'لا توجد إعدادات متوفرة.' : 'Aucun mappage configuré.'}
                        </td>
                      </tr>
                    ) : (
                      excelMappings
                        .filter((m) => {
                          if (!excelMappingSearch.trim()) return true;
                          const q = excelMappingSearch.toLowerCase();
                          return (
                            m.dbField.toLowerCase().includes(q) ||
                            m.excelHeader.toLowerCase().includes(q) ||
                            m.labelFr.toLowerCase().includes(q) ||
                            m.labelAr.toLowerCase().includes(q)
                          );
                        })
                        .map((mapping) => {
                          const isToggling = togglingMappingId === mapping.id;
                          return (
                            <tr
                              key={mapping.id}
                              className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                            >
                              {/* dbField (Strictly Read-Only) */}
                              <td className="px-5 py-3.5 text-start">
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-mono text-xs font-semibold shadow-2xs">
                                  <Lock className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                                  <span>{mapping.dbField}</span>
                                </div>
                              </td>

                              {/* excelHeader */}
                              <td className="px-5 py-3.5 text-start">
                                <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 text-blue-900 dark:text-blue-300 border border-slate-200 dark:border-zinc-800/40 font-mono text-xs font-bold">
                                  {mapping.excelHeader}
                                </span>
                              </td>

                              {/* labelFr */}
                              <td className="px-5 py-3.5 text-start text-slate-700 dark:text-slate-300 font-medium">
                                {mapping.labelFr}
                              </td>

                              {/* labelAr */}
                              <td className="px-5 py-3.5 text-start text-slate-700 dark:text-slate-300 font-medium font-arabic">
                                {mapping.labelAr}
                              </td>

                              {/* isRequired (Cupertino Toggle Switch) */}
                              <td className="px-5 py-3.5 text-center">
                                <div className="inline-flex items-center justify-center gap-2">
                                  {isToggling ? (
                                    <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />
                                  ) : (
                                    <IOSToggleSwitch
                                      checked={mapping.isRequired}
                                      onChange={() => handleToggleMappingRequired(mapping)}
                                    />
                                  )}
                                  <span
                                    className={`text-[10px] font-bold ${
                                      mapping.isRequired
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-slate-500 dark:text-slate-400'
                                    }`}
                                  >
                                    {mapping.isRequired
                                      ? t('excelMappingMandatoryBadge')
                                      : t('excelMappingOptionalBadge')}
                                  </span>
                                </div>
                              </td>

                              {/* Actions */}
                              <td className="px-5 py-3.5 text-end">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditMapping(mapping)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-all active:scale-95 shadow-2xs"
                                  title={lang === 'ar' ? `تعديل عمود ${mapping.dbField}` : `Modifier le mappage ${mapping.dbField}`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>{t('edit')}</span>
                                </button>
                              </td>
                            </tr>
                          );
                        })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
        </div>
      </main>

      {/* Sheet: Create New User */}
      <IOSSheet
        isOpen={isNewUserSheetOpen}
        onClose={() => setIsNewUserSheetOpen(false)}
        title={lang === 'ar' ? 'إنشاء مستخدم جديد' : 'Créer un Utilisateur'}
        subtitle={lang === 'ar' ? 'مشغل مركز جهوي أو مدقق مركزي SDED' : 'Agent régional de centre ou auditeur central SDED'}
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'اسم المستخدم (معرف تسجيل الدخول) *' : 'Nom d’utilisateur (Identifiant de connexion) *'}
            </label>
            <input
              type="text"
              required
              placeholder={lang === 'ar' ? 'مثال : l3.bejaia' : 'ex : l3.bejaia'}
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'الاسم واللقب بالكامل *' : 'Nom et Prénom complets *'}
            </label>
            <input
              type="text"
              required
              placeholder={lang === 'ar' ? 'مثال : مسؤول طور الليسانس — مركز بجاية' : 'ex : Responsable Licence — Centre Béjaïa'}
              value={newFullName}
              onChange={(e) => setNewFullName(e.target.value)}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'البريد الإلكتروني المؤسساتي (اختياري)' : 'Adresse e-mail institutionnelle (optionnel)'}
            </label>
            <input
              type="email"
              placeholder="ex : agent.bejaia@ufc.dz"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'كلمة المرور الأولية' : 'Mot de passe initial'}
            </label>
            <input
              type="text"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
            <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-1">{lang === 'ar' ? 'الافتراضية : Ufc@2026' : 'Par défaut : Ufc@2026'}</p>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'الدور في النظام *' : 'Rôle Système *'}
            </label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as Role)}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-[#007AFF] outline-none"
            >
              <option value="CENTER_LICENCE">{lang === 'ar' ? 'مشغل مركز — طور الليسانس L3' : 'Opérateur de Centre — Licence L3'}</option>
              <option value="CENTER_MASTER">{lang === 'ar' ? 'مشغل مركز — طور الماستر M2' : 'Opérateur de Centre — Master M2'}</option>
              <option value="SUPER_OPERATOR">{lang === 'ar' ? 'مدير المركز' : 'Directeur de centre'}</option>
              <option value="SUB_AUDITOR">{lang === 'ar' ? 'مدقق فرعي SDED' : 'Sous-Auditeur SDED'}</option>
              <option value="CENTRAL_AUDITOR">{lang === 'ar' ? 'مدقق مركزي SDED' : 'Auditeur Central SDED'}</option>
              <option value="CENTRAL_ADMIN">{lang === 'ar' ? 'مسؤول مركزي SDED' : 'Administrateur Central'}</option>
            </select>
          </div>

          {(newRole === 'CENTER_LICENCE' || newRole === 'CENTER_MASTER' || newRole === 'SUPER_OPERATOR') && (
            <div>
              <label className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'المركز الجامعي التابع له *' : 'Centre Régional de rattachement *'}
              </label>
              <select
                required
                value={newCenterId}
                onChange={(e) => setNewCenterId(e.target.value ? Number(e.target.value) : '')}
                className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-[#007AFF] outline-none"
              >
                <option value="">
                  {lang === 'ar' ? `اختر مركزاً (${activeCentersCount} نشط من أصل ${centers.length})` : `Sélectionner un centre (${activeCentersCount} actifs sur ${centers.length})`}
                </option>
                {centers.map((c) => {
                  const levelLabel =
                    newRole === 'CENTER_LICENCE'
                      ? 'Licence L3'
                      : newRole === 'CENTER_MASTER'
                      ? 'Master M2'
                      : 'Supervision';
                  const levelLabelAr =
                    newRole === 'CENTER_LICENCE'
                      ? 'طور الليسانس L3'
                      : newRole === 'CENTER_MASTER'
                      ? 'طور الماستر M2'
                      : 'إشراف عام';
                  return (
                    <option key={c.id} value={c.id} disabled={!c.isActive}>
                      {isRtl
                        ? `${c.nameAr} — ${levelLabelAr} (${c.nameFr})`
                        : `${c.nameFr} — ${levelLabel} (${c.nameAr})`} {!c.isActive ? (lang === 'ar' ? '— [غير نشط]' : '— [Inactif]') : ''}
                    </option>
                  );
                })}
              </select>

              {/* Subtle Data Inheritance Helper Note */}
              <div className="mt-2.5 p-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/25 border border-slate-200 dark:border-zinc-800/40 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-[#007AFF] shrink-0 mt-0.5" />
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-normal">
                  {t('centerInheritanceNote')}
                </p>
              </div>
            </div>
          )}

          <div className="pt-4 flex justify-end gap-3 border-t border-slate-200 dark:border-zinc-800/40">
            <button
              type="button"
              onClick={() => setIsNewUserSheetOpen(false)}
              className="px-4 py-2 rounded-xl text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmittingUser}
              className="px-6 py-2 rounded-2xl bg-[#007AFF] text-white text-xs font-semibold shadow-md active:scale-95 transition-all flex items-center gap-2"
            >
              {isSubmittingUser && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{lang === 'ar' ? 'تسجيل الحساب' : 'Enregistrer le compte'}</span>
            </button>
          </div>
        </form>
      </IOSSheet>

      {/* Sheet: Edit User */}
      <IOSSheet
        isOpen={isEditUserSheetOpen}
        onClose={() => {
          if (!isSubmittingEditUser) {
            setIsEditUserSheetOpen(false);
            setEditingUser(null);
          }
        }}
        title={lang === 'ar' ? 'تعديل بيانات المستخدم' : "Modifier l'utilisateur"}
        subtitle={
          editingUser
            ? `@${editingUser.username} — ${editingUser.fullName}`
            : undefined
        }
      >
        {editingUser && (
          <form onSubmit={handleUpdateUser} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'اسم المستخدم (معرف الدخول)' : "Nom d'utilisateur (Identifiant)"}
              </label>
              <input
                type="text"
                disabled
                value={editingUser.username}
                className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100/50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 text-xs text-slate-500 dark:text-slate-400 cursor-not-allowed outline-none"
              />
              <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-1">
                {lang === 'ar' ? 'لا يمكن تغيير معرف تسجيل الدخول.' : "L'identifiant de connexion est immuable."}
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'الاسم الكامل *' : 'Nom complet *'}
              </label>
              <input
                type="text"
                required
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                placeholder="ex : Amine Benali"
                className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'البريد الإلكتروني المؤسساتي (اختياري)' : 'Adresse e-mail institutionnelle (optionnel)'}
              </label>
              <input
                type="email"
                placeholder="ex : agent.bejaia@ufc.dz"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'إعادة تعيين كلمة المرور (اختياري)' : 'Réinitialiser le mot de passe (optionnel)'}
              </label>
              <input
                type="text"
                placeholder={lang === 'ar' ? 'اتركه فارغاً للاحتفاظ بكلمة المرور الحالية' : 'Laisser vide pour conserver le mot de passe actuel'}
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
              />
              <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-1">
                {lang === 'ar' ? 'املأ هذا الحقل فقط إذا كنت ترغب في تغيير كلمة المرور.' : 'Renseigner uniquement si vous souhaitez forcer un nouveau mot de passe.'}
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'الدور في النظام *' : 'Rôle Système *'}
              </label>
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as Role)}
                className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-[#007AFF] outline-none"
              >
                <option value="CENTER_LICENCE">{lang === 'ar' ? 'مشغل مركز — طور الليسانس L3' : 'Opérateur de Centre — Licence L3'}</option>
                <option value="CENTER_MASTER">{lang === 'ar' ? 'مشغل مركز — طور الماستر M2' : 'Opérateur de Centre — Master M2'}</option>
                <option value="SUPER_OPERATOR">{lang === 'ar' ? 'مدير المركز' : 'Directeur de centre'}</option>
                <option value="SUB_AUDITOR">{lang === 'ar' ? 'مدقق فرعي SDED' : 'Sous-Auditeur SDED'}</option>
                <option value="CENTRAL_AUDITOR">{lang === 'ar' ? 'مدقق مركزي SDED' : 'Auditeur Central SDED'}</option>
                <option value="CENTRAL_ADMIN">{lang === 'ar' ? 'مسؤول مركزي SDED' : 'Administrateur Central'}</option>
              </select>
            </div>

            {(editRole === 'CENTER_LICENCE' || editRole === 'CENTER_MASTER' || editRole === 'SUPER_OPERATOR') && (
              <div>
                <label className="text-xs font-semibold text-slate-900 dark:text-white">
                  {lang === 'ar' ? 'المركز الجامعي التابع له *' : 'Centre Régional de rattachement *'}
                </label>
                <select
                  required
                  value={editCenterId}
                  onChange={(e) => setEditCenterId(e.target.value ? Number(e.target.value) : '')}
                  className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-[#007AFF] outline-none"
                >
                  <option value="">
                    {lang === 'ar' ? `اختر مركزاً (${activeCentersCount} نشط من أصل ${centers.length})` : `Sélectionner un centre (${activeCentersCount} actifs sur ${centers.length})`}
                  </option>
                  {centers.map((c) => {
                    const levelLabel =
                      editRole === 'CENTER_LICENCE'
                        ? 'Licence L3'
                        : editRole === 'CENTER_MASTER'
                        ? 'Master M2'
                        : 'Supervision';
                    const levelLabelAr =
                      editRole === 'CENTER_LICENCE'
                        ? 'طور الليسانس L3'
                        : editRole === 'CENTER_MASTER'
                        ? 'طور الماستر M2'
                        : 'إشراف عام';
                    return (
                      <option key={c.id} value={c.id} disabled={!c.isActive}>
                        {isRtl
                          ? `${c.nameAr} — ${levelLabelAr} (${c.nameFr})`
                          : `${c.nameFr} — ${levelLabel} (${c.nameAr})`} {!c.isActive ? (lang === 'ar' ? '— [غير نشط]' : '— [Inactif]') : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-100/70 dark:bg-zinc-950 border border-slate-200 dark:border-slate-700/60">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  {lang === 'ar' ? 'حالة الحساب (نشط / معطل)' : 'Statut du compte (Actif / Inactif)'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {editIsActive
                    ? (lang === 'ar' ? 'المستخدم يمكنه تسجيل الدخول واستخدام النظام' : "L'utilisateur peut se connecter au système")
                    : (lang === 'ar' ? 'الحساب معطل وممنوع من تسجيل الدخول' : "Le compte est suspendu et ne peut pas se connecter")}
                </p>
              </div>
              <div
                title={editingUser?.role === 'CENTRAL_ADMIN' ? t('adminAccountProtectedTooltip') : undefined}
                className={editingUser?.role === 'CENTRAL_ADMIN' ? 'opacity-50 cursor-not-allowed' : ''}
              >
                <IOSToggleSwitch
                  checked={editingUser?.role === 'CENTRAL_ADMIN' ? true : editIsActive}
                  disabled={editingUser?.role === 'CENTRAL_ADMIN'}
                  onChange={(val) => {
                    if (editingUser?.role === 'CENTRAL_ADMIN' && !val) {
                      setToast({
                        id: String(Date.now()),
                        title: lang === 'ar' ? 'إجراء غير مسموح' : 'Action bloquée',
                        message: t('cannotDeactivateAdmin'),
                        type: 'error',
                      });
                      return;
                    }
                    setEditIsActive(val);
                  }}
                  ariaLabel="Statut d'activation du compte"
                />
              </div>
            </div>

            <div className="pt-4 flex justify-end gap-3 border-t border-slate-200 dark:border-zinc-800/40">
              <button
                type="button"
                onClick={() => {
                  setIsEditUserSheetOpen(false);
                  setEditingUser(null);
                }}
                className="px-4 py-2 rounded-xl text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={isSubmittingEditUser}
                className="px-6 py-2 rounded-2xl bg-[#007AFF] text-white text-xs font-semibold shadow-md active:scale-95 transition-all flex items-center gap-2"
              >
                {isSubmittingEditUser && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{lang === 'ar' ? 'حفظ التعديلات' : 'Enregistrer les modifications'}</span>
              </button>
            </div>
          </form>
        )}
      </IOSSheet>

      {/* Sheet: Deactivation / Soft-Delete Confirmation */}
      <IOSSheet
        isOpen={isDeactivationModalOpen}
        onClose={() => {
          if (!isDeactivatingUser) {
            setIsDeactivationModalOpen(false);
            setDeactivationTargetUser(null);
          }
        }}
        title={t('confirmDeactivationTitle')}
        subtitle={
          deactivationTargetUser
            ? `${deactivationTargetUser.fullName} (@${deactivationTargetUser.username})`
            : undefined
        }
      >
        {deactivationTargetUser && (
          <div className="space-y-5">
            {/* User Identity Preview Card */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/40 space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {deactivationTargetUser.fullName}
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                    deactivationTargetUser.role === 'CENTRAL_AUDITOR'
                      ? 'bg-emerald-500/10 text-emerald-700 border-emerald-500/25 dark:text-emerald-400'
                      : deactivationTargetUser.role === 'SUB_AUDITOR'
                      ? 'bg-teal-500/10 text-teal-700 border-teal-500/25 dark:text-teal-400'
                      : deactivationTargetUser.role === 'CENTRAL_ADMIN'
                      ? 'bg-blue-500/10 text-blue-700 border-blue-500/25 dark:text-blue-400'
                      : 'bg-amber-500/10 text-amber-700 border-amber-500/25 dark:text-amber-400'
                  }`}
                >
                  {deactivationTargetUser.role === 'CENTRAL_AUDITOR'
                    ? (lang === 'ar' ? 'مدقق مركزي SDED' : 'Auditeur Central SDED')
                    : deactivationTargetUser.role === 'SUB_AUDITOR'
                    ? (lang === 'ar' ? 'مدقق فرعي' : 'Sous-Auditeur')
                    : deactivationTargetUser.role === 'CENTRAL_ADMIN'
                    ? (lang === 'ar' ? 'مسؤول مركزي SDED' : 'Admin SDED')
                    : deactivationTargetUser.role === 'CENTER_LICENCE'
                    ? (lang === 'ar' ? 'مشغل مركز (ليسانس)' : 'Opérateur Licence L3')
                    : (lang === 'ar' ? 'مشغل مركز (ماستر)' : 'Opérateur Master M2')}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-[#98989D] flex items-center gap-2">
                <span className="font-mono">@{deactivationTargetUser.username}</span>
                {deactivationTargetUser.email && <span>• {deactivationTargetUser.email}</span>}
              </div>
              {deactivationTargetUser.center && (
                <div className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1.5 pt-1">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  <span>{localizeField(deactivationTargetUser.center)}</span>
                </div>
              )}
            </div>

            {/* Role Contextualized Warning Box */}
            <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/20 border border-slate-200 dark:border-zinc-800/40 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                {deactivationTargetUser.role === 'CENTRAL_AUDITOR'
                  ? t('deactivateAuditorConfirm')
                  : deactivationTargetUser.role === 'SUB_AUDITOR'
                  ? t('deactivateSubAuditorConfirm')
                  : deactivationTargetUser.role === 'CENTER_LICENCE' || deactivationTargetUser.role === 'CENTER_MASTER'
                  ? t('deactivateOperatorConfirm')
                  : t('deactivateGenericConfirm')}
              </div>
            </div>

            {/* Soft-Delete Policy Guarantee Banner */}
            <div className="p-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/20 border border-slate-200 dark:border-zinc-800/40 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs text-emerald-950 dark:text-emerald-200 leading-relaxed font-medium">
                {t('softDeletePreservedNote')}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                type="button"
                disabled={isDeactivatingUser}
                onClick={() => {
                  setIsDeactivationModalOpen(false);
                  setDeactivationTargetUser(null);
                }}
                className="px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-all disabled:opacity-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={isDeactivatingUser}
                onClick={handleConfirmDeactivation}
                className="px-5 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold border border-rose-300 dark:border-rose-900 shadow-sm transition-all flex items-center gap-2 disabled:opacity-50"
              >
                {isDeactivatingUser ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{lang === 'ar' ? 'جاري التعطيل…' : 'Désactivation en cours…'}</span>
                  </>
                ) : (
                  <>
                    <UserX className="w-4 h-4" />
                    <span>{t('deactivateUserBtn')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </IOSSheet>

      {/* Sheet: User Audit Trail & Activity Inspection */}
      <IOSSheet
        isOpen={isAuditLogsSheetOpen}
        onClose={() => {
          setIsAuditLogsSheetOpen(false);
          setAuditTargetUser(null);
          setUserAuditData(null);
        }}
        title={lang === 'ar' ? 'سجل التدقيق والتتبع القانوني' : "Journal d'Audit & Traçabilité"}
        subtitle={
          auditTargetUser
            ? `@${auditTargetUser.username} — ${auditTargetUser.fullName}`
            : undefined
        }
        width="max-w-3xl"
      >
        {isLoadingAuditLogs ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-[#007AFF]" />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'جاري تحميل سجل التدقيق...' : "Chargement du journal d'audit..."}
            </p>
          </div>
        ) : !userAuditData ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            {lang === 'ar' ? 'لا توجد بيانات متاحة لهذا الحساب.' : 'Aucune donnée disponible.'}
          </div>
        ) : (
          <div className="space-y-5">
            {/* User Identity Header Card */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {userAuditData.user.fullName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    @{userAuditData.user.username} {userAuditData.user.email ? `• ${userAuditData.user.email}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                      userAuditData.user.isActive
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                        : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25'
                    }`}
                  >
                    {userAuditData.user.isActive
                      ? (lang === 'ar' ? 'حساب نشط' : 'Compte Actif')
                      : (lang === 'ar' ? 'حساب معطل' : 'Compte Suspendu')}
                  </span>
                  {userAuditData.user.center && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/25">
                      {localizeField(userAuditData.user.center)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Safe Delete Status Banner */}
            {userAuditData.totalLogs > 0 ||
            userAuditData.activityCounts.uploadedDocs > 0 ||
            userAuditData.activityCounts.auditedFiles > 0 ||
            userAuditData.activityCounts.uploadedStudents > 0 ||
            userAuditData.activityCounts.importBatches > 0 ? (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                  <div className="font-bold mb-0.5">
                    {lang === 'ar'
                      ? 'الحذف النهائي محظور أمنياً (Safe Delete Guard)'
                      : 'Suppression physique bloquée (Garde-fou Safe Delete)'}
                  </div>
                  <div>
                    {lang === 'ar'
                      ? `يمتلك هذا الحساب ${userAuditData.totalLogs} أثراً قانونياً مسجلاً في قاعدة البيانات. تم قفل زر الحذف نهائياً لمنع إتلاف سلسلة التدقيق أو تيتيم السجلات. إذا كنت ترغب في إيقاف نشاط المستخدم، استخدم مفتاح التعطيل.`
                      : `Ce compte possède ${userAuditData.totalLogs} traces d'audit légales enregistrées en base de données. La suppression définitive (icône corbeille) est verrouillée pour préserver l'intégrité probante du journal. Pour révoquer ses accès, utilisez l'interrupteur de désactivation.`}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-950 dark:text-emerald-200 leading-relaxed font-medium">
                  <div className="font-bold mb-0.5">
                    {lang === 'ar' ? '0 نشاط مسجل — حساب فارغ' : '0 activité enregistrée — Compte vierge'}
                  </div>
                  <div>
                    {lang === 'ar'
                      ? 'لم يقم هذا المستخدم بأي عملية رفع أو تدقيق أو استيراد. يمكن حذف هذا الحساب بأمان ودون أي تعارض.'
                      : "Cet utilisateur n'a réalisé aucun téléversement, audit ou import. Ce compte peut être supprimé définitivement en toute sécurité."}
                  </div>
                </div>
              </div>
            )}

            {/* Activity Counts KPI Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40 text-center">
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  {lang === 'ar' ? 'سجلات التدقيق' : "Traces d'Audit"}
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {userAuditData.activityCounts.auditLogs}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40 text-center">
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  {lang === 'ar' ? 'وثائق مرفوعة' : 'Docs Téléversés'}
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {userAuditData.activityCounts.uploadedDocs}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40 text-center">
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  {lang === 'ar' ? 'ملفات مدققة' : 'Dossiers Audités'}
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {userAuditData.activityCounts.auditedFiles}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40 text-center">
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  {lang === 'ar' ? 'دفعات مستوردة' : 'Lots Importés'}
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {userAuditData.activityCounts.importBatches}
                </div>
              </div>
            </div>

            {/* Filter Search, Date Search & 50-Item Pagination Metadata */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2">
                {/* Text Filter */}
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={auditSearchQuery}
                    onChange={(e) => setAuditSearchQuery(e.target.value)}
                    placeholder={
                      lang === 'ar'
                        ? 'بحث بالكلمات (إجراء، نوع الكيان، المعرف)...'
                        : "Rechercher par mot-clé (action, entité, ID)..."
                    }
                    className="w-full h-9 pl-9 pr-3 rtl:pl-3 rtl:pr-9 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:ring-1 focus:ring-[#007AFF]"
                  />
                </div>

                {/* Date Filter */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 rtl:left-auto rtl:right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={auditDateFilter}
                      onChange={(e) => {
                        const newDate = e.target.value;
                        setAuditDateFilter(newDate);
                        if (auditTargetUser) {
                          loadUserAuditLogs(auditTargetUser.id, 1, newDate);
                        }
                      }}
                      className="h-9 pl-8 pr-2 rtl:pl-2 rtl:pr-8 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white outline-none focus:ring-1 focus:ring-[#007AFF] cursor-pointer"
                      title={lang === 'ar' ? 'البحث والتصفية حسب التاريخ' : 'Rechercher par date'}
                    />
                  </div>

                  {auditDateFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuditDateFilter('');
                        if (auditTargetUser) {
                          loadUserAuditLogs(auditTargetUser.id, 1, '');
                        }
                      }}
                      className="h-9 px-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 transition-all cursor-pointer flex items-center justify-center"
                      title={lang === 'ar' ? 'إلغاء تصفية التاريخ' : 'Effacer le filtre par date'}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap bg-slate-100 dark:bg-zinc-950 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                  {auditDateFilter
                    ? (lang === 'ar'
                        ? `تاريخ : ${auditDateFilter} • ${userAuditData.totalLogs} سجل (${auditPage}/${userAuditData.totalPages || 1})`
                        : `Date : ${auditDateFilter} • ${userAuditData.totalLogs} logs (${auditPage}/${userAuditData.totalPages || 1})`)
                    : (lang === 'ar'
                        ? `50 سجل لكل صفحة • الصفحة ${auditPage} من ${userAuditData.totalPages || 1} (${userAuditData.totalLogs} إجمالي)`
                        : `50 par page • Page ${auditPage} sur ${userAuditData.totalPages || 1} (${userAuditData.totalLogs} au total)`)}
                </span>
              </div>
            </div>

            {/* Audit Logs Table / Feed */}
            <div className="space-y-2 max-h-96 overflow-y-auto no-scrollbar">
              {userAuditData.logs
                .filter((log) => {
                  if (!auditSearchQuery.trim()) return true;
                  const q = auditSearchQuery.toLowerCase();
                  return (
                    log.action.toLowerCase().includes(q) ||
                    log.entityType.toLowerCase().includes(q) ||
                    log.entityId.toLowerCase().includes(q) ||
                    JSON.stringify(log.metadata || {}).toLowerCase().includes(q)
                  );
                })
                .map((log) => {
                  const isImport = log.action === 'COHORT_IMPORTED';
                  const isUpload = log.action === 'DOCUMENT_UPLOADED';
                  const isValidated = log.action === 'DOSSIER_VALIDATED';
                  const isRejected = log.action === 'DOSSIER_REJECTED';

                  return (
                    <div
                      key={log.id}
                      className="p-3.5 rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md font-mono text-[10.5px] font-bold border ${
                              isImport
                                ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/25'
                                : isUpload
                                ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25'
                                : isValidated
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                : isRejected
                                ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25'
                                : 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/25'
                            }`}
                          >
                            {log.action}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {log.entityType} #{log.entityId}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {new Date(log.createdAt).toLocaleString(
                            lang === 'ar' ? 'ar-DZ' : 'fr-DZ',
                            {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            },
                          )}
                        </span>
                      </div>

                      {/* Metadata Details View */}
                      {log.metadata && Object.keys(log.metadata).length > 0 && (
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-100 dark:border-slate-800/80 font-mono text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                          {log.metadata.matricule && (
                            <div className="flex items-center gap-2">
                              <span className="text-slate-400 font-sans text-[10px]">
                                {lang === 'ar' ? 'رقم التسجيل :' : 'Matricule :'}
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {log.metadata.matricule}
                              </span>
                            </div>
                          )}
                          {log.metadata.documentCode && (
                            <div className="flex items-center gap-2">
                              <span className="text-slate-400 font-sans text-[10px]">
                                {lang === 'ar' ? 'رمز الوثيقة :' : 'Code Document :'}
                              </span>
                              <span className="text-blue-600 dark:text-blue-400 font-semibold">
                                {log.metadata.documentCode}
                              </span>
                            </div>
                          )}
                          {log.metadata.sha256 && (
                            <div className="flex items-center gap-2 truncate">
                              <span className="text-slate-400 font-sans text-[10px]">
                                SHA-256 :
                              </span>
                              <span className="text-slate-500 dark:text-slate-400 truncate">
                                {log.metadata.sha256}
                              </span>
                            </div>
                          )}
                          {log.metadata.importedCount !== undefined && (
                            <div className="flex items-center gap-2">
                              <span className="text-slate-400 font-sans text-[10px]">
                                {lang === 'ar' ? 'الطلاب المستوردون :' : 'Étudiants importés :'}
                              </span>
                              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                {log.metadata.importedCount} / {log.metadata.totalRows}
                              </span>
                            </div>
                          )}
                          {log.metadata.storagePath && (
                            <div className="flex items-center gap-2 truncate text-[10px] text-slate-400">
                              <span>Path :</span>
                              <span className="truncate">{log.metadata.storagePath}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              {userAuditData.logs.length === 0 && (
                <div className="py-12 text-center text-slate-400 text-xs">
                  {lang === 'ar'
                    ? 'لم يتم تسجيل أي حدث تدقيق لهذا المستخدم.'
                    : "Aucun événement d'audit enregistré pour cet utilisateur."}
                </div>
              )}
            </div>

            {/* Sheet Footer with 50-Item Pagination Controls */}
            <div className="pt-3 border-t border-slate-200 dark:border-zinc-800/40 flex flex-wrap items-center justify-between gap-3">
              {/* Pagination controls */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={auditPage <= 1 || isLoadingAuditLogs}
                  onClick={() => {
                    if (auditTargetUser && auditPage > 1) {
                      loadUserAuditLogs(auditTargetUser.id, auditPage - 1);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  title={lang === 'ar' ? 'الصفحة السابقة' : 'Page précédente'}
                >
                  {isRtl ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
                  <span>{lang === 'ar' ? 'السابق' : 'Précédent'}</span>
                </button>

                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 px-2 font-mono">
                  {auditPage} / {userAuditData.totalPages || 1}
                </span>

                <button
                  type="button"
                  disabled={auditPage >= (userAuditData.totalPages || 1) || isLoadingAuditLogs}
                  onClick={() => {
                    if (auditTargetUser && auditPage < (userAuditData.totalPages || 1)) {
                      loadUserAuditLogs(auditTargetUser.id, auditPage + 1);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  title={lang === 'ar' ? 'الصفحة التالية' : 'Page suivante'}
                >
                  <span>{lang === 'ar' ? 'التالي' : 'Suivant'}</span>
                  {isRtl ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>

                {isLoadingAuditLogs && (
                  <Loader2 className="w-4 h-4 animate-spin text-[#007AFF] ms-1" />
                )}
              </div>

              {/* Close Button */}
              <button
                type="button"
                onClick={() => setIsAuditLogsSheetOpen(false)}
                className="px-5 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer"
              >
                {t('close') || (lang === 'ar' ? 'إغلاق' : 'Fermer')}
              </button>
            </div>
          </div>
        )}
      </IOSSheet>

      {/* Sheet: Create New Specialty */}
      <IOSSheet
        isOpen={isNewSpecialtySheetOpen}
        onClose={() => setIsNewSpecialtySheetOpen(false)}
        title={lang === 'ar' ? 'إضافة تخصص جديد' : 'Ajouter une Spécialité'}
        subtitle={lang === 'ar' ? 'الدليل الأكاديمي الوطني لجامعة التكوين المتواصل' : 'Catalogue académique national UFC'}
      >
        <form onSubmit={handleCreateSpecialty} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'الرمز الفريد للتخصص (مثال : L3_FINANCE_BANQUE) *' : 'Code Unique (ex : L3_GESTION_ENTREPRISES) *'}
            </label>
            <input
              type="text"
              required
              placeholder="ex : L3_FINANCE_BANQUE"
              value={newSpecCode}
              onChange={(e) => setNewSpecCode(e.target.value.toUpperCase())}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs font-mono text-slate-900 dark:text-white focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'التسمية باللغة الفرنسية *' : 'Intitulé en Français *'}
            </label>
            <input
              type="text"
              required
              placeholder="ex : Finance et banque"
              value={newSpecNameFr}
              onChange={(e) => setNewSpecNameFr(e.target.value)}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'التسمية باللغة العربية *' : 'Intitulé en Arabe *'}
            </label>
            <input
              type="text"
              required
              placeholder={lang === 'ar' ? 'مثال : مالية وبنوك' : 'ex : مالية وبنوك'}
              value={newSpecNameAr}
              onChange={(e) => setNewSpecNameAr(e.target.value)}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs font-arabic text-base text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'الطور الأكاديمي *' : 'Cycle d’Études *'}
            </label>
            <IOSSegmentedControl
              options={[
                { value: 'L3', label: t('levelL3') },
                { value: 'M2', label: t('levelM2') },
              ]}
              value={newSpecLevel}
              onChange={(val) => setNewSpecLevel(val as DegreeLevel)}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'الميدان / الفرع الأكاديمي بالعربية *' : 'Domaine / Branche Académique (Arabe) *'}
            </label>
            <input
              type="text"
              required
              placeholder="ex : علوم إقتصادية، و التسيير و علوم تجارية"
              value={newSpecDomainAr}
              onChange={(e) => setNewSpecDomainAr(e.target.value)}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs font-arabic text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
          </div>

          <div className="pt-4 flex justify-end gap-3 border-t border-slate-200 dark:border-zinc-800/40">
            <button
              type="button"
              onClick={() => setIsNewSpecialtySheetOpen(false)}
              className="px-4 py-2 rounded-xl text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmittingSpec}
              className="px-6 py-2 rounded-2xl bg-[#007AFF] text-white text-xs font-semibold shadow-md active:scale-95 transition-all flex items-center gap-2"
            >
              {isSubmittingSpec && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{lang === 'ar' ? 'تسجيل التخصص' : 'Inscrire la Spécialité'}</span>
            </button>
          </div>
        </form>
      </IOSSheet>

      {/* Sheet: Create New Rejection Reason */}
      <IOSSheet
        isOpen={isNewReasonSheetOpen}
        onClose={() => setIsNewReasonSheetOpen(false)}
        title={lang === 'ar' ? 'إنشاء سبب رفض جديد' : 'Créer un Motif de Rejet'}
        subtitle={lang === 'ar' ? 'معيار عدم المطابقة لتدقيق SDED' : 'Critère de non-conformité pour l’audit SDED'}
      >
        <form onSubmit={handleCreateReason} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'الرمز التقني للسبب (مثال : UNREADABLE_SCAN) *' : 'Code Technique (ex : MISSING_RECTOR_SIGNATURE) *'}
            </label>
            <input
              type="text"
              required
              placeholder="ex : UNREADABLE_SCAN"
              value={newReasonCode}
              onChange={(e) => setNewReasonCode(e.target.value.toUpperCase())}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs font-mono text-slate-900 dark:text-white focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'البيان باللغة الفرنسية *' : 'Libellé en Français *'}
            </label>
            <input
              type="text"
              required
              placeholder="ex : Scan illisible (résolution insuffisante ou floue)"
              value={newReasonLabelFr}
              onChange={(e) => setNewReasonLabelFr(e.target.value)}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'البيان باللغة العربية *' : 'Libellé en Arabe *'}
            </label>
            <input
              type="text"
              required
              placeholder={lang === 'ar' ? 'مثال : المسح الضوئي غير مقروء (دقة غير كافية أو غير واضحة)' : 'ex : المسح الضوئي غير مقروء (دقة غير كافية أو غير واضحة)'}
              value={newReasonLabelAr}
              onChange={(e) => setNewReasonLabelAr(e.target.value)}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs font-arabic text-base text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'ترتيب الظهور في القائمة' : 'Ordre d’affichage dans la liste'}
            </label>
            <input
              type="number"
              min={1}
              value={newReasonOrder}
              onChange={(e) => setNewReasonOrder(Number(e.target.value))}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
          </div>

          <div className="pt-4 flex justify-end gap-3 border-t border-slate-200 dark:border-zinc-800/40">
            <button
              type="button"
              onClick={() => setIsNewReasonSheetOpen(false)}
              className="px-4 py-2 rounded-xl text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmittingReason}
              className="px-6 py-2 rounded-2xl bg-[#007AFF] text-white text-xs font-semibold shadow-md active:scale-95 transition-all flex items-center gap-2"
            >
              {isSubmittingReason && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{lang === 'ar' ? 'حفظ السبب' : 'Enregistrer le Motif'}</span>
            </button>
          </div>
        </form>
      </IOSSheet>

      {/* Sheet: Rollover & Academic Year Archiving Wizard */}
      <IOSSheet
        isOpen={isRolloverSheetOpen}
        onClose={() => setIsRolloverSheetOpen(false)}
        title={lang === 'ar' ? 'اختتام وأرشفة السنة الجامعية' : 'Clôture & Archivage de l’Année Universitaire'}
        subtitle={lang === 'ar' ? 'الانتقال نحو حملة جامعية جديدة' : 'Transition vers une nouvelle campagne universitaire'}
      >
        <form onSubmit={handleRollover} className="space-y-5">
          {/* Frozen Snapshot Card */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                {lang === 'ar' ? 'لقطة فورية للحملة المراد اختتامها' : 'Instantané de la campagne à clôturer'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60">
                {activeAcademicYear?.label || (lang === 'ar' ? 'الحملة الحالية' : 'Campagne en cours')}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-slate-700">
                <p className="text-[10px] text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'الطلبة المسجلون' : 'Étudiants Inscrits'}</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {activeAcademicYear?.totalStudents || 0}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-slate-700">
                <p className="text-[10px] text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'المتخرجون المصادق عليهم' : 'Diplômés Validés'}</p>
                <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {activeAcademicYear?.validatedCount || 0}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-slate-700">
                <p className="text-[10px] text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'ملفات PDF المؤرشفة' : 'PDFs Archivés'}</p>
                <p className="text-sm font-bold text-[#007AFF] mt-0.5">
                  {activeAcademicYear?.documentsCount || 0}
                </p>
              </div>
            </div>
          </div>

          {/* Procedure Warning Notice */}
          <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50 space-y-2">
            <div className="flex items-center gap-2 text-blue-700 dark:text-blue-300 font-semibold text-xs">
              <ShieldCheck className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />
              <span>{lang === 'ar' ? 'عواقب الاختتام والأرشفة' : 'Conséquences de la Clôture & Archivage'}</span>
            </div>
            <ul className="text-[11px] text-slate-700 dark:text-slate-300 space-y-1 list-disc ps-4 leading-relaxed">
              <li>
                <strong>{lang === 'ar' ? 'قفل للقراءة فقط :' : 'Verrouillage en lecture seule :'}</strong>{' '}
                {lang === 'ar'
                  ? `سيتم قفل الحملة ${activeAcademicYear?.label || ''} نهائياً. لن يكون بالإمكان تعديل أو إضافة طلبة أو وثائق أو محاضر مداولات.`
                  : `La campagne ${activeAcademicYear?.label} sera scellée. Les étudiants, documents et PVs ne pourront plus être modifiés ou ajoutés.`}
              </li>
              <li>
                <strong>{lang === 'ar' ? 'إعادة ضبط لوحات التحكم :' : 'Remise à zéro des tableaux de bord :'}</strong>{' '}
                {lang === 'ar'
                  ? 'ستظهر لوحات المراكز الـ 60 شاغرة (0 طالب) لتكون جاهزة لاستيراد الدفعة الجديدة عبر ملفات Excel.'
                  : 'Les 60 centres régionaux verront un tableau vide (0 étudiant) prêt pour l’importation de la nouvelle cohorte Excel.'}
              </li>
              <li>
                <strong>{lang === 'ar' ? 'الاطلاع على الأرشيف :' : 'Consultation historique :'}</strong>{' '}
                {lang === 'ar'
                  ? 'يمكن للمدققين والمسؤولين مراجعة الملفات المؤرشفة وإعادة طباعة المحاضر في أي وقت عبر محدد السنة الجامعية.'
                  : 'Les auditeurs et administrateurs pourront continuer à consulter les dossiers archivés et rééditer les PVs à tout moment via le sélecteur d’année.'}
              </li>
            </ul>
          </div>

          {/* Twin Academic Year Counter & Scrollable Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-[#007AFF]" />
                <span>{lang === 'ar' ? 'تسمية السنة الجامعية الجديدة *' : 'Libellé de la Nouvelle Année Universitaire *'}</span>
              </label>
              <span className="text-[10px] font-semibold text-[#007AFF] bg-[#007AFF]/10 border border-[#007AFF]/20 px-2.5 py-0.5 rounded-full">
                {lang === 'ar' ? 'دفعة مدمجة (YYYY-YYYY)' : 'Promotion Jumelée (AAAA-AAAA)'}
              </span>
            </div>

            {/* Stepper Counter + Scrollable Dropdown */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleStepYear(-1)}
                className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-zinc-950 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 flex items-center justify-center text-slate-800 dark:text-white shrink-0 border border-slate-200 dark:border-slate-700 transition-all shadow-xs"
                title={lang === 'ar' ? 'السنة السابقة' : 'Année précédente (décrémenter)'}
              >
                <Minus className="w-4 h-4" />
              </button>

              <div className="relative flex-1">
                <select
                  value={newYearLabel}
                  onChange={(e) => setNewYearLabel(e.target.value)}
                  className="w-full h-11 ps-4 pe-10 rounded-2xl bg-slate-100 dark:bg-zinc-950 text-xs sm:text-sm font-mono font-bold text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 focus:ring-1 focus:ring-[#007AFF] focus:bg-white dark:focus:bg-[#1C1C1E] appearance-none cursor-pointer transition-all outline-none"
                >
                  {twinYearsOptions.map((opt) => (
                    <option
                      key={opt.value}
                      value={opt.value}
                      className="bg-white dark:bg-transparent text-slate-900 dark:text-white font-mono font-semibold py-1.5"
                    >
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute end-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              </div>

              <button
                type="button"
                onClick={() => handleStepYear(1)}
                className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-zinc-950 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 flex items-center justify-center text-slate-800 dark:text-white shrink-0 border border-slate-200 dark:border-slate-700 transition-all shadow-xs"
                title={lang === 'ar' ? 'السنة التالية' : 'Année suivante (incrémenter)'}
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-[#98989D] px-1">
              <span>
                {lang === 'ar'
                  ? 'قم باختيار السنة من القائمة أو استخدام الزرين - / + لضبط السنة الجامعية.'
                  : 'Déroulez et faites défiler la liste, ou utilisez le compteur - / + pour ajuster l’année jumelée.'}
              </span>
              <span className="font-mono font-semibold text-[#007AFF]">{newYearLabel}</span>
            </div>
          </div>

          {/* Safety Confirmation Input */}
          <div className="space-y-2 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50">
            <label className="text-xs font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'تأكيد الأمان الإلزامي' : 'Confirmation de Sécurité Obligatoire'}</span>
            </label>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              {lang === 'ar' ? (
                <>
                  لتأكيد اختتام الحملة الحالية نهائياً، يرجى كتابة <span className="font-mono font-bold text-rose-600 dark:text-rose-400">ARCHIVER</span> أدناه :
                </>
              ) : (
                <>
                  Pour valider définitivement la clôture de la campagne en cours, veuillez taper <span className="font-mono font-bold text-rose-600 dark:text-rose-400">ARCHIVER</span> ci-dessous :
                </>
              )}
            </p>
            <input
              type="text"
              placeholder="ARCHIVER"
              value={archiveConfirmText}
              onChange={(e) => setArchiveConfirmText(e.target.value)}
              className="w-full h-10 px-3.5 rounded-xl bg-white dark:bg-black/60 text-xs font-mono font-bold text-slate-900 dark:text-white border border-rose-300 dark:border-rose-700 focus:ring-1 focus:ring-rose-500 outline-none"
            />
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200 dark:border-zinc-800/40">
            <button
              type="button"
              onClick={() => setIsRolloverSheetOpen(false)}
              className="px-4 py-2 rounded-xl text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={
                archiveConfirmText.trim().toUpperCase() !== 'ARCHIVER' ||
                !newYearLabel.trim() ||
                isSubmittingRollover
              }
              className="h-10 px-5 rounded-2xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-md active:scale-95 transition-all flex items-center gap-2"
            >
              {isSubmittingRollover && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {lang === 'ar'
                  ? `تأكيد الاختتام وتهيئة ${newYearLabel || '2027-2028'}`
                  : `Confirmer la clôture et initialiser ${newYearLabel || '2027-2028'}`}
              </span>
            </button>
          </div>
        </form>
      </IOSSheet>

      {/* Sheet: Specialty Exceptions Manager */}
      <IOSSheet
        isOpen={isExceptionsSheetOpen}
        onClose={() => {
          setIsExceptionsSheetOpen(false);
          setSelectedDocTypeForExceptions(null);
          setIsAddingException(false);
        }}
        title={
          lang === 'ar'
            ? `الاستثناءات : ${selectedDocTypeForExceptions?.nameAr || selectedDocTypeForExceptions?.nameFr || 'وثيقة'}`
            : `Exceptions : ${selectedDocTypeForExceptions?.nameFr || 'Document'}`
        }
        subtitle={lang === 'ar' ? 'استثناءات خاصة حسب التخصص الأكاديمي' : 'Dérogations spécifiques par spécialité académique'}
      >
        {selectedDocTypeForExceptions && (
          <div className="space-y-6">
            {/* Context Card: Global Rule Summary */}
            <div className="p-4 rounded-3xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#007AFF]">
                  {selectedDocTypeForExceptions.code}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    selectedDocTypeForExceptions.isActive
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60'
                      : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/50'
                  }`}
                >
                  {selectedDocTypeForExceptions.isActive ? (lang === 'ar' ? 'نشط' : 'Actif') : (lang === 'ar' ? 'غير نشط' : 'Inactif')}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#98989D] font-arabic" dir="rtl">
                {selectedDocTypeForExceptions.nameAr}
              </p>
              <div className="flex items-center gap-3 pt-2 border-t border-slate-200 dark:border-zinc-800/40 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'القاعدة العامة ليسانس L3 :' : 'Règle globale L3 :'}</span>
                  <span
                    className={`font-semibold ${
                      selectedDocTypeForExceptions.isMandatoryForL3
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {lang === 'ar'
                      ? (selectedDocTypeForExceptions.isMandatoryForL3 ? 'إلزامي' : 'اختياري')
                      : (selectedDocTypeForExceptions.isMandatoryForL3 ? 'Obligatoire' : 'Optionnel')}
                  </span>
                </div>
                <span>•</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'القاعدة العامة ماستر M2 :' : 'Règle globale M2 :'}</span>
                  <span
                    className={`font-semibold ${
                      selectedDocTypeForExceptions.isMandatoryForM2
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {lang === 'ar'
                      ? (selectedDocTypeForExceptions.isMandatoryForM2 ? 'إلزامي' : 'اختياري')
                      : (selectedDocTypeForExceptions.isMandatoryForM2 ? 'Obligatoire' : 'Optionnel')}
                  </span>
                </div>
              </div>
            </div>

            {/* Exceptions Section Header & Add Button */}
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  {lang === 'ar'
                    ? `الاستثناءات المفعلة (${selectedDocTypeForExceptions.exceptions?.length || 0})`
                    : `Dérogations Actives (${selectedDocTypeForExceptions.exceptions?.length || 0})`}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-[#98989D]">
                  {lang === 'ar'
                    ? 'أي تخصص غير مدرج هنا يخضع للقاعدة العامة ليسانس/ماستر.'
                    : 'Toute spécialité non listée ici suit la règle globale L3/M2.'}
                </p>
              </div>

              {!isAddingException && (
                <button
                  type="button"
                  onClick={() => setIsAddingException(true)}
                  className="px-3 py-1.5 rounded-2xl bg-[#007AFF] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'إضافة استثناء' : 'Ajouter une exception'}</span>
                </button>
              )}
            </div>

            {/* Add Exception Sub-Card */}
            {isAddingException && (
              <form
                onSubmit={handleAddException}
                className="p-4 rounded-3xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800/60 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#007AFF]">
                    {lang === 'ar' ? 'استثناء جديد للتخصص' : 'Nouvelle Dérogation de Spécialité'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsAddingException(false)}
                    className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-900 dark:text-white">
                    {lang === 'ar' ? 'اختر التخصص *' : 'Sélectionner la Spécialité *'}
                  </label>
                  <select
                    required
                    value={newExceptionSpecialtyId}
                    onChange={(e) => setNewExceptionSpecialtyId(e.target.value)}
                    className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-white dark:bg-black/60 text-xs text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 focus:ring-1 focus:ring-[#007AFF] outline-none"
                  >
                    <option value="">{lang === 'ar' ? 'اختر تخصصاً أكاديمياً…' : 'Choisir une spécialité académique…'}</option>
                    {specialties
                      .filter(
                        (s) =>
                          !selectedDocTypeForExceptions.exceptions?.some(
                            (ex) =>
                              String(ex.specialtyId) === String(s.id) ||
                              ex.specialtyCode === s.code,
                          ),
                      )
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          [{s.level}] {lang === 'ar' ? (s.nameAr || s.nameFr) : s.nameFr} ({s.code})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-900 dark:text-white">
                    {lang === 'ar' ? 'القاعدة المحددة لهذا التخصص *' : 'Règle Spécifique pour cette spécialité *'}
                  </label>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNewExceptionIsMandatory(true)}
                      className={`h-9 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-all ${
                        newExceptionIsMandatory
                          ? 'bg-emerald-600 text-white border-transparent shadow-sm'
                          : 'bg-white dark:bg-black/60 text-slate-500 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'إلزامي بالضرورة' : 'Forcé Requis (Obligatoire)'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewExceptionIsMandatory(false)}
                      className={`h-9 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-all ${
                        !newExceptionIsMandatory
                          ? 'bg-purple-600 text-white border-transparent shadow-sm'
                          : 'bg-white dark:bg-black/60 text-slate-500 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'معفى / غير إلزامي' : 'Exempté / Non requis'}</span>
                    </button>
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2 border-t border-slate-200 dark:border-zinc-800/40">
                  <button
                    type="button"
                    onClick={() => setIsAddingException(false)}
                    className="px-3 py-1.5 rounded-xl text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={!newExceptionSpecialtyId || isSubmittingException}
                    className="px-4 py-1.5 rounded-2xl bg-[#007AFF] text-white text-xs font-semibold shadow-sm flex items-center gap-1.5 disabled:opacity-40"
                  >
                    {isSubmittingException && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{lang === 'ar' ? 'حفظ الاستثناء' : 'Enregistrer la dérogation'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Exceptions List */}
            <div className="space-y-2">
              {!selectedDocTypeForExceptions.exceptions ||
              selectedDocTypeForExceptions.exceptions.length === 0 ? (
                <div className="p-8 text-center rounded-3xl bg-slate-50 dark:bg-black/60 border border-dashed border-slate-300 dark:border-slate-800">
                  <FileText className="w-8 h-8 mx-auto text-slate-400 mb-2 stroke-[1.5]" />
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {lang === 'ar' ? 'لا توجد استثناءات مفعلة' : 'Aucune dérogation active'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-1">
                    {lang === 'ar'
                      ? 'تطبق جميع التخصصات القاعدة العامة ليسانس / ماستر بدقة.'
                      : 'Toutes les spécialités appliquent strictement la règle globale L3 / M2.'}
                  </p>
                </div>
              ) : (
                selectedDocTypeForExceptions.exceptions.map((ex) => (
                  <div
                    key={ex.id}
                    className="p-3.5 rounded-2xl bg-white dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 shadow-xs flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                          {lang === 'ar' ? (ex.specialtyNameAr || ex.specialtyNameFr || ex.specialtyCode) : (ex.specialtyNameFr || ex.specialtyCode || `Spécialité #${ex.specialtyId}`)}
                        </span>
                        {ex.level && (
                          <span className="px-1.5 py-0.2 rounded-md text-[9px] font-bold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                            {ex.level}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                        Code: {ex.specialtyCode || ex.specialtyId}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                          ex.isMandatory
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700/60'
                            : 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-700/60'
                        }`}
                      >
                        {ex.isMandatory ? (lang === 'ar' ? 'إلزامي بالضرورة' : 'Forcé Requis') : (lang === 'ar' ? 'معفى / غير إلزامي' : 'Exempté / Non requis')}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleDeleteException(ex.specialtyId)}
                        title={lang === 'ar' ? 'حذف الاستثناء والعودة للقاعدة العامة' : 'Supprimer la dérogation et rétablir la règle globale'}
                        className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 dark:hover:text-rose-400 text-slate-400 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </IOSSheet>

      {/* Sheet: Create New Document Type */}
      <IOSSheet
        isOpen={isNewDocSheetOpen}
        onClose={() => setIsNewDocSheetOpen(false)}
        title={lang === 'ar' ? 'إضافة نوع وثيقة جديد' : 'Ajouter un Type de Document'}
        subtitle={lang === 'ar' ? 'تسجيل وثيقة رسمية جديدة في الدليل المرجعي الوطني' : 'Enregistrer une nouvelle pièce officielle dans le référentiel national'}
      >
        <form onSubmit={handleCreateDocumentType} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'الرمز التعريفي الفريد للنظام *' : 'Code Système Unique *'}
            </label>
            <input
              type="text"
              required
              placeholder="ex : ATTESTATION_STAGE ou DIPLOME_DEUST"
              value={newDocCode}
              onChange={(e) =>
                setNewDocCode(
                  e.target.value
                    .toUpperCase()
                    .replace(/\s+/g, '_')
                    .replace(/[^A-Z0-9_]/g, '')
                )
              }
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 font-mono text-xs font-bold text-[#007AFF] focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
            <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-1">
              {lang === 'ar'
                ? 'الرمز التقني للتعريف بالأحرف الكبيرة (مثال: BAC_DIPLOMA, RELEVE_NOTES_S1).'
                : <>Code technique d’identification en majuscules (ex : <code className="font-mono">BAC_DIPLOMA</code>, <code className="font-mono">RELEVE_NOTES_S1</code>).</>}
            </p>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'المسمى الرسمي بالفرنسية *' : 'Intitulé Officiel en Français *'}
            </label>
            <input
              type="text"
              required
              placeholder="ex : Attestation de stage pratique"
              value={newDocNameFr}
              onChange={(e) => setNewDocNameFr(e.target.value)}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'المسمى الرسمي بالعربية *' : 'Intitulé Officiel en Arabe *'}
            </label>
            <input
              type="text"
              required
              dir="rtl"
              placeholder="مثال : شهادة تربص تطبيقي"
              value={newDocNameAr}
              onChange={(e) => setNewDocNameAr(e.target.value)}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] font-arabic outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'ترتيب العرض في الملف' : 'Ordre d’affichage dans le dossier'}
            </label>
            <input
              type="number"
              min={1}
              value={newDocOrder}
              onChange={(e) => setNewDocOrder(Number(e.target.value))}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
            <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-1">
              {lang === 'ar' ? 'الموضع التسلسلي في قائمة الوثائق الثبوتية.' : 'Position séquentielle dans la liste des pièces justificatives.'}
            </p>
          </div>

          {/* Global Rule Defaults */}
          <div className="pt-2 border-t border-slate-200 dark:border-zinc-800/40 space-y-3">
            <span className="text-xs font-semibold text-slate-900 dark:text-white block">
              {lang === 'ar' ? 'قواعد الإلزامية الافتراضية' : 'Règles d’exigibilité par défaut'}
            </span>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {lang === 'ar' ? 'إلزامي لليسانس L3' : 'Obligatoire pour Licence L3'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-[#98989D]">
                    {lang === 'ar'
                      ? 'مطلوب لجميع خريجي الليسانس (باستثناء استثناءات التخصص).'
                      : 'Requis pour tous les diplômés de Licence (sauf dérogations de spécialité).'}
                  </p>
                </div>
                <IOSToggleSwitch checked={newDocL3} onChange={setNewDocL3} />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-zinc-800/40">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {lang === 'ar' ? 'إلزامي للماستر M2' : 'Obligatoire pour Master M2'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-[#98989D]">
                    {lang === 'ar'
                      ? 'مطلوب لجميع خريجي الماستر (باستثناء استثناءات التخصص).'
                      : 'Requis pour tous les diplômés de Master (sauf dérogations de spécialité).'}
                  </p>
                </div>
                <IOSToggleSwitch checked={newDocM2} onChange={setNewDocM2} />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-zinc-800/40">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {lang === 'ar' ? 'الحالة نشطة' : 'Statut Actif'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-[#98989D]">
                    {lang === 'ar'
                      ? 'تفعيل هذه الوثيقة فورياً في دورة التدقيق الحالية.'
                      : 'Activer immédiatement ce document dans le cycle d’audit courant.'}
                  </p>
                </div>
                <IOSToggleSwitch checked={newDocActive} onChange={setNewDocActive} />
              </div>
            </div>
          </div>

          <div className="pt-4 flex justify-end gap-3 border-t border-slate-200 dark:border-zinc-800/40">
            <button
              type="button"
              onClick={() => setIsNewDocSheetOpen(false)}
              className="px-4 py-2 rounded-xl text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmittingDoc || !newDocCode.trim() || !newDocNameFr.trim() || !newDocNameAr.trim()}
              className="px-6 py-2 rounded-2xl bg-[#007AFF] text-white text-xs font-semibold shadow-md active:scale-95 transition-all flex items-center gap-2 disabled:opacity-40"
            >
              {isSubmittingDoc && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{lang === 'ar' ? 'إنشاء نوع الوثيقة' : 'Créer le Type de Document'}</span>
            </button>
          </div>
        </form>
      </IOSSheet>

      {/* Sheet: Create or Edit Regional Center */}
      <IOSSheet
        isOpen={isCenterSheetOpen}
        onClose={() => setIsCenterSheetOpen(false)}
        title={
          editingCenter
            ? (lang === 'ar' ? 'تعديل المركز الجهوي' : 'Modifier le Centre Régional')
            : (lang === 'ar' ? 'إضافة مركز جهوي' : 'Ajouter un Centre Régional')
        }
        subtitle={
          editingCenter
            ? (lang === 'ar' ? `تعديل معلومات المركز ${editingCenter.code}` : `Modification des informations du centre ${editingCenter.code}`)
            : (lang === 'ar' ? 'تسجيل هيكل جامعي رسمي جديد لجامعة التكوين المتواصل' : 'Enregistrer une nouvelle structure universitaire officielle de l’UFC')
        }
      >
        <form onSubmit={handleSaveCenter} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'الرمز التقني الفريد *' : 'Code Technique Unique *'}
            </label>
            <input
              type="text"
              required
              disabled={Boolean(editingCenter)}
              placeholder="ex : ALGER_EST ou BEJAIA"
              value={centerCode}
              onChange={(e) =>
                setCenterCode(
                  e.target.value
                    .toUpperCase()
                    .replace(/\s+/g, '_')
                    .replace(/[^A-Z0-9_]/g, '')
                )
              }
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 font-mono text-xs font-bold text-[#007AFF] focus:ring-1 focus:ring-[#007AFF] disabled:opacity-50 outline-none"
            />
            <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-1">
              {lang === 'ar' ? (
                <>المعرف الرسمي بالأحرف الكبيرة (مثال: <code className="font-mono">ALGER_EST</code>, <code className="font-mono">ORAN</code>). {editingCenter && 'لا يمكن تعديل الرمز التقني بعد الإنشاء.'}</>
              ) : (
                <>Identifiant officiel en majuscules (ex : <code className="font-mono">ALGER_EST</code>, <code className="font-mono">ORAN</code>). {editingCenter && 'Le code technique ne peut pas être modifié après création.'}</>
              )}
            </p>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'الاسم الكامل بالفرنسية *' : 'Nom Complet en Français *'}
            </label>
            <input
              type="text"
              required
              placeholder="ex : Alger Est ou Béjaïa Centre"
              value={centerNameFr}
              onChange={(e) => setCenterNameFr(e.target.value)}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
            <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-1">
              {lang === 'ar' ? 'مسمى الهيكل المستخدم في القوائم ومحاضر المداولات.' : 'Libellé de la structure utilisé dans les listes et procès-verbaux de délibération.'}
            </p>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'الاسم المؤسساتي بالعربية *' : 'Nom Institutionnel en Arabe *'}
            </label>
            <input
              type="text"
              required
              dir="rtl"
              placeholder="مثال : مركز الجزائر شرق أو مركز بجاية"
              value={centerNameAr}
              onChange={(e) => setCenterNameAr(e.target.value)}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] font-arabic text-base outline-none"
            />
            <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-1">
              التسمية الرسمية للمركز الجامعي التابع لجامعة التكوين المتواصل.
            </p>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'الطور الأكاديمي المخصص (اختياري)' : 'Cycle Académique Spécifique (optionnel)'}
            </label>
            <select
              value={centerLevel}
              onChange={(e) => setCenterLevel(e.target.value as DegreeLevel | '')}
              className="mt-1 w-full h-10 px-3.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-[#007AFF] outline-none"
            >
              <option value="">{lang === 'ar' ? 'كافة الأطوار (ليسانس L3 وماستر M2)' : 'Tous cycles (Licence L3 & Master M2)'}</option>
              <option value="L3">{lang === 'ar' ? 'طور الليسانس (L3) فقط' : 'Cycle Licence (L3) uniquement'}</option>
              <option value="M2">{lang === 'ar' ? 'طور الماستر (M2) فقط' : 'Cycle Master (M2) uniquement'}</option>
            </select>
            <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-1">
              {lang === 'ar'
                ? 'تحديد الطور يسمح بربط المركز بالطور المعني مباشرة وتسهيل التوريث.'
                : 'Permet de spécialiser le coffre du centre sur un cycle précis ou de le laisser polyvalent.'}
            </p>
          </div>

          {/* Active Status Switch */}
          <div className="pt-2 border-t border-slate-200 dark:border-zinc-800/40">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  {lang === 'ar' ? 'الحالة التشغيلية للمركز' : 'Statut Opérationnel du Centre'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-[#98989D]">
                  {centerIsActive
                    ? (lang === 'ar' ? 'المركز نشط ومستخدموه يملكون حق الوصول لمعالجة الملفات.' : 'Le centre est actif et ses opérateurs ont accès au traitement des dossiers.')
                    : (lang === 'ar' ? 'المركز معطل. لن يتمكن المستخدمون التابعون له من تسجيل الدخول.' : 'Le centre est désactivé. Les opérateurs rattachés ne pourront pas se connecter.')}
                </p>
              </div>
              <IOSToggleSwitch checked={centerIsActive} onChange={setCenterIsActive} />
            </div>
          </div>

          {editingCenter && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsCenterSheetOpen(false);
                  router.push(`/dashboard/admin/centers/${editingCenter.id}`);
                }}
                className="w-full h-11 px-4 rounded-2xl bg-red-50 dark:bg-red-950/20 border border-red-300 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 text-xs font-semibold flex items-center justify-between transition-colors shadow-2xs"
              >
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
                  <span>{lang === 'ar' ? 'منطقة الخطر وإدارة الخزينة' : 'Zone de Danger & Administration Avancée'}</span>
                </div>
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
              </button>
            </div>
          )}

          <div className="pt-4 flex justify-end gap-3 border-t border-slate-200 dark:border-zinc-800/40">
            <button
              type="button"
              onClick={() => setIsCenterSheetOpen(false)}
              className="px-4 py-2 rounded-xl text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmittingCenter || !centerCode.trim() || !centerNameFr.trim() || !centerNameAr.trim()}
              className="px-6 py-2 rounded-2xl bg-[#007AFF] text-white text-xs font-semibold shadow-md active:scale-95 transition-all flex items-center gap-2 disabled:opacity-40"
            >
              {isSubmittingCenter && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editingCenter ? (lang === 'ar' ? 'حفظ التعديلات' : 'Enregistrer les Modifications') : (lang === 'ar' ? 'إنشاء المركز الجهوي' : 'Créer le Centre Régional')}</span>
            </button>
          </div>
        </form>
      </IOSSheet>

      {/* Full-screen Apple iOS frosted glass loading overlay for Rollover */}
      {isSubmittingRollover && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xl animate-fadeIn">
          <div className="relative w-full max-w-md bg-white/95 dark:bg-black/95 backdrop-blur-2xl rounded-3xl border border-slate-200 dark:border-zinc-800/40 shadow-2xl p-8 space-y-6 text-center animate-scaleUp">
            {/* Crisp SVG activity ring */}
            <div className="w-20 h-20 rounded-3xl bg-[#007AFF]/10 dark:bg-[#0A84FF]/20 text-[#007AFF] dark:text-[#0A84FF] flex items-center justify-center mx-auto shadow-inner">
              <Loader2 className="w-10 h-10 animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
            </div>

            <div className="space-y-2">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'اختتام الحملة والانتقال السنوي' : 'Clôture de Campagne & Bascule Annuelle'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'عملية أرشفة غير قابلة للإلغاء وختم السجل الوطني' : "Opération d'archivage irréversible et scellement du registre national"}
              </p>
            </div>

            {/* Detailed step log */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-start space-y-3">
              <div className="flex items-center gap-3 text-xs">
                {rolloverStep > 1 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                ) : (
                  <Loader2 className="w-4 h-4 animate-spin text-[#007AFF] shrink-0" />
                )}
                <span className={rolloverStep >= 1 ? 'font-medium text-slate-900 dark:text-white' : 'text-slate-400'}>
                  {lang === 'ar' ? `قفل أرشيف السنة ${activeAcademicYear?.label || 'الحالية'}...` : `Verrouillage des archives de l'année ${activeAcademicYear?.label || 'en cours'}...`}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs">
                {rolloverStep > 2 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                ) : rolloverStep === 2 ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#007AFF] shrink-0" />
                ) : (
                  <div className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />
                )}
                <span className={rolloverStep >= 2 ? 'font-medium text-slate-900 dark:text-white' : 'text-slate-400'}>
                  {lang === 'ar' ? `إنشاء الحملة الجديدة ${newYearLabel}...` : `Création de la nouvelle campagne ${newYearLabel}...`}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs">
                {rolloverStep >= 3 ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#007AFF] shrink-0" />
                ) : (
                  <div className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />
                )}
                <span className={rolloverStep >= 3 ? 'font-medium text-slate-900 dark:text-white' : 'text-slate-400'}>
                  {lang === 'ar' ? 'ختم السجلات وتحديث صلاحيات الوصول...' : 'Scellement des registres et mise à jour des accès...'}
                </span>
              </div>
            </div>

            {/* Apple Progress Bar */}
            <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden shadow-inner">
              <div
                className="h-full bg-gradient-to-r from-[#007AFF] to-[#5856D6] dark:from-[#0A84FF] dark:to-[#5E5CE6] transition-all duration-700 ease-out rounded-full"
                style={{
                  width: rolloverStep === 1 ? '33%' : rolloverStep === 2 ? '68%' : '94%',
                }}
              />
            </div>

            <p className="text-[11px] text-slate-400">
              {lang === 'ar' ? 'يرجى عدم مغادرة هذه الصفحة أو إعادة تحميلها أثناء المعالجة.' : 'Veuillez ne pas quitter ou recharger cette page pendant le traitement.'}
            </p>
          </div>
        </div>
      )}

      {/* Sheet: Regional Center Vault Inspector (Data Inheritance Architecture) */}
      <IOSSheet
        isOpen={isVaultSheetOpen}
        onClose={() => setIsVaultSheetOpen(false)}
        title={
          selectedVaultCenter
            ? (lang === 'ar' ? `خزينة مركز : ${selectedVaultCenter.nameAr}` : `Coffre-fort : ${selectedVaultCenter.nameFr}`)
            : (lang === 'ar' ? 'خزينة المركز الجهوي' : 'Coffre-fort du Centre')
        }
        subtitle={
          selectedVaultCenter
            ? (lang === 'ar'
                ? `البيانات الأكاديمية والأرشيف الرقمي لمركز ${selectedVaultCenter.code} — مستقلة ومورثة تلقائياً`
                : `Dossiers académiques et archives rattachés au centre ${selectedVaultCenter.code} — Données indépendantes et héritées`)
            : ''
        }
      >
        <div className="space-y-4">
          {/* Vault Architecture Banner */}
          <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/20 border border-slate-200 dark:border-zinc-800/40 space-y-2">
            <div className="flex items-center gap-2">
              <Archive className="w-4 h-4 text-[#007AFF] shrink-0" />
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'حالة التوريث الأوتوماتيكي للخزينة' : 'Statut du Coffre & Héritage des Données'}
              </h4>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-normal">
              {t('centerInheritanceNote')}
            </p>
          </div>

          {/* Quick Stats Ribbon */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-center">
              <p className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'إجمالي الطلبة' : 'Total Étudiants'}
              </p>
              <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                {vaultLoading ? '...' : vaultStudents.length}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-center">
              <p className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'الطور المخصص' : 'Cycle Attribué'}
              </p>
              <p className="text-xs font-bold text-[#007AFF] mt-1.5">
                {selectedVaultCenter?.level || (lang === 'ar' ? 'كافة الأطوار' : 'Tous cycles')}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-center">
              <p className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'المشغلون الحاليون' : 'Opérateurs'}
              </p>
              <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {selectedVaultCenter?.operatorCount ?? selectedVaultCenter?._count?.users ?? 0}
              </p>
            </div>
          </div>

          {/* Search in Vault */}
          <div className="relative">
            <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder={lang === 'ar' ? 'تصفية الطلبة داخل الخزينة (الرقم أو الاسم)…' : 'Filtrer les étudiants au coffre (matricule, nom)…'}
              value={vaultSearch}
              onChange={(e) => setVaultSearch(e.target.value)}
              className="w-full h-9 ps-9 pe-8 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
            {vaultSearch && (
              <button
                type="button"
                onClick={() => setVaultSearch('')}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Vault Students Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800/40 overflow-hidden">
            <div className="w-full max-h-80 overflow-y-auto overflow-x-auto">
              {vaultLoading ? (
                <div className="p-8 text-center space-y-2">
                  <Loader2 className="w-6 h-6 animate-spin text-[#007AFF] mx-auto" />
                  <p className="text-xs text-slate-500">
                    {lang === 'ar' ? 'جاري جرد محتويات الخزينة...' : 'Inventaire du coffre-fort en cours...'}
                  </p>
                </div>
              ) : vaultStudents.length === 0 ? (
                <div className="p-8 text-center space-y-2 text-slate-400">
                  <FolderArchive className="w-8 h-8 mx-auto opacity-40 text-slate-400" />
                  <p className="text-xs">
                    {lang === 'ar' ? 'الخزينة فارغة حالياً. عند قيام أي مشغل باستيراد ملف إكسل، ستُحفظ البيانات هنا بشكل دائم.' : 'Le coffre est vide. Dès qu’un opérateur importe un fichier Excel, les dossiers seront conservés ici de manière pérenne.'}
                  </p>
                </div>
              ) : (
                <table className="w-full text-start text-xs border-collapse">
                  <thead className="bg-slate-50 dark:bg-black/60 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-semibold sticky top-0 border-b border-slate-200 dark:border-zinc-800/40">
                    <tr>
                      <th className="px-3.5 py-2.5 text-start">{lang === 'ar' ? 'رقم التسجيل' : 'Matricule'}</th>
                      <th className="px-3.5 py-2.5 text-start">{lang === 'ar' ? 'الاسم واللقب' : 'Nom & Prénom'}</th>
                      <th className="px-3.5 py-2.5 text-start">{lang === 'ar' ? 'الطور' : 'Cycle'}</th>
                      <th className="px-3.5 py-2.5 text-start">{lang === 'ar' ? 'الملفات' : 'Dossier'}</th>
                      <th className="px-3.5 py-2.5 text-start">{lang === 'ar' ? 'المدقق / المستورد' : 'Traçabilité'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/30 dark:divide-zinc-800/40 bg-transparent dark:bg-transparent">
                    {vaultStudents
                      .filter((s) => {
                        if (!vaultSearch.trim()) return true;
                        const q = vaultSearch.toLowerCase();
                        return (
                          s.matricule?.toLowerCase().includes(q) ||
                          s.lastNameFr?.toLowerCase().includes(q) ||
                          s.firstNameFr?.toLowerCase().includes(q) ||
                          s.lastNameAr?.toLowerCase().includes(q) ||
                          s.firstNameAr?.toLowerCase().includes(q)
                        );
                      })
                      .map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-zinc-900/40 transition-colors">
                          <td className="px-3.5 py-2 font-mono text-xs font-bold text-[#007AFF]">
                            {s.matricule}
                          </td>
                          <td className="px-3.5 py-2 font-semibold text-slate-900 dark:text-white">
                            <div>{s.lastNameFr} {s.firstNameFr}</div>
                            <div className="font-arabic text-[11px] text-slate-500 dark:text-slate-400">{s.lastNameAr} {s.firstNameAr}</div>
                          </td>
                          <td className="px-3.5 py-2">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                              {s.level}
                            </span>
                          </td>
                          <td className="px-3.5 py-2">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border border-slate-200 dark:border-slate-700 ${
                              s.completenessStatus === 'GREEN'
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                : s.completenessStatus === 'GREY'
                                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                            }`}>
                              {s.completenessStatus || 'RED'}
                            </span>
                          </td>
                          <td className="px-3.5 py-2 text-[11px] text-slate-500 dark:text-slate-400">
                            {s.uploadedBy?.fullName || s.uploadedBy?.username || (lang === 'ar' ? 'مشغل سابق' : 'Opérateur initial')}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <div className="pt-3 flex items-center justify-between gap-3 border-t border-slate-200 dark:border-zinc-800/40">
            {selectedVaultCenter && (
              <button
                type="button"
                onClick={() => {
                  setIsVaultSheetOpen(false);
                  router.push(`/dashboard/admin/centers/${selectedVaultCenter.id}`);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 border border-red-300 dark:border-red-900/60 text-xs font-semibold flex items-center gap-1.5 hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'منطقة الخطر' : 'Zone de Danger'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsVaultSheetOpen(false)}
              className="px-5 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors ms-auto"
            >
              {t('close')}
            </button>
          </div>
        </div>
      </IOSSheet>

      {/* Sheet: Edit Excel Column Mapping */}
      <IOSSheet
        isOpen={isEditMappingSheetOpen}
        onClose={() => {
          if (!isSavingMapping) {
            setIsEditMappingSheetOpen(false);
            setEditingMapping(null);
          }
        }}
        title={t('excelMappingEditTitle')}
      >
        {editingMapping && (
          <form onSubmit={handleSaveMapping} className="p-6 space-y-5 text-start">
            <div className="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-slate-200 dark:border-zinc-800/40 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-[#007AFF] shrink-0 mt-0.5" />
              <p className="text-[11px] text-blue-900 dark:text-blue-200 leading-relaxed">
                {t('excelMappingEditSubtitle')}
              </p>
            </div>

            {/* Read-Only dbField */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('excelMappingDbField')}
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={editingMapping.dbField}
                  disabled
                  className="w-full ps-9 pe-3 py-2.5 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-slate-700 text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 cursor-not-allowed"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {/* Expected Excel Header */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('excelMappingExcelHeader')} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={editHeaderInput}
                onChange={(e) => setEditHeaderInput(e.target.value)}
                placeholder="ex. matricul, NIN, Mat. BAC..."
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-xs font-mono text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-[#007AFF]"
              />
            </div>

            {/* isRequired Cupertino Switch */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-zinc-800/40">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {t('excelMappingIsRequired')}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {editIsRequired
                    ? (lang === 'ar' ? 'سيرفض النظام استيراد الملف إذا كان هذا العمود مفقوداً' : "L'importation sera bloquée avec erreur 400 si cette colonne manque")
                    : (lang === 'ar' ? 'العمود اختياري ويمكن تخطيه' : 'Colonne facultative')}
                </p>
              </div>
              <IOSToggleSwitch
                checked={editIsRequired}
                onChange={() => setEditIsRequired(!editIsRequired)}
              />
            </div>

            {/* Label FR */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('excelMappingLabelFr')}
              </label>
              <input
                type="text"
                value={editLabelFr}
                onChange={(e) => setEditLabelFr(e.target.value)}
                placeholder="ex. Matricule UFC, Spécialité..."
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-[#007AFF]"
              />
            </div>

            {/* Label AR */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('excelMappingLabelAr')}
              </label>
              <input
                type="text"
                dir="rtl"
                value={editLabelAr}
                onChange={(e) => setEditLabelAr(e.target.value)}
                placeholder="مثال: رقم التسجيل، التخصص..."
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 text-xs font-arabic text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-[#007AFF]"
              />
            </div>

            {/* Submit & Cancel Buttons */}
            <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-200 dark:border-zinc-800/40">
              <button
                type="button"
                onClick={() => {
                  setIsEditMappingSheetOpen(false);
                  setEditingMapping(null);
                }}
                disabled={isSavingMapping}
                className="px-4 py-2 rounded-2xl border border-slate-200 dark:border-zinc-800/40 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-95"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={isSavingMapping || !editHeaderInput.trim()}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-2xl bg-[#007AFF] text-white text-xs font-bold hover:bg-[#0062cc] transition-all active:scale-95 shadow-sm disabled:opacity-50"
              >
                {isSavingMapping ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{lang === 'ar' ? 'جاري الحفظ...' : 'Enregistrement...'}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t('save')}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </IOSSheet>

      {/* ========================================================================= */}
      {/* GLOBAL DANGER ZONE MODAL (ALL CENTERS) */}
      {/* ========================================================================= */}
      {isGlobalDangerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Frosted Glass Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-md transition-opacity animate-fadeIn"
            onClick={handleCloseGlobalDangerModal}
            aria-hidden="true"
          />

          {/* Modal Container */}
          <div
            dir={dir}
            className="relative z-10 w-full max-w-2xl bg-white dark:bg-transparent border border-red-500/30 rounded-3xl shadow-2xl p-6 sm:p-7 space-y-6 focus:outline-none animate-scaleUp text-start max-h-[90vh] overflow-y-auto"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-zinc-800/40">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-red-500/15 text-[#FF3B30] dark:text-[#FF453A] flex items-center justify-center shrink-0 border border-red-500/30">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                      {t('globalDangerZoneTitle')}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-800">
                      {centers.length} {lang === 'ar' ? 'مركزاً' : 'Centres'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {t('globalDangerZoneSubtitle')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCloseGlobalDangerModal}
                disabled={isExecutingGlobalDanger}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Warning Alert Banner */}
            <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-800 dark:text-red-300 text-xs space-y-1">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                <span>{lang === 'ar' ? 'تنبيه أمني مشدد' : 'Avertissement de Sécurité Critique'}</span>
              </div>
              <p className="leading-relaxed text-[11px] text-red-700 dark:text-red-300/90 ps-6">
                {t('globalDangerZoneWarning')}
              </p>
            </div>

            {/* National Impact Metrics */}
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40">
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                  {lang === 'ar' ? 'المراكز المعنية' : 'Centres Impactés'}
                </span>
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1 block">
                  {centers.length}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40">
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                  {lang === 'ar' ? 'إجمالي الطلبة' : 'Total Étudiants'}
                </span>
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1 block">
                  {totalNationalStudents.toLocaleString()}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40">
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                  {lang === 'ar' ? 'إجمالي الوثائق' : 'Total Documents'}
                </span>
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1 block">
                  {totalNationalDocuments.toLocaleString()}
                </span>
              </div>
            </div>

            {/* ACTION SELECTOR VIEW */}
            {!activeGlobalDangerAction ? (
              <div className="space-y-3 pt-1">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {lang === 'ar' ? 'اختر الإجراء المطلوب تنفيذه على كافة المراكز :' : 'Sélectionnez l’action à appliquer sur l’ensemble des centres :'}
                </p>

                {/* Option 1: Vider tous les coffres */}
                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-amber-300/80 dark:border-amber-800/60 hover:border-amber-500 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5 border border-amber-300 dark:border-amber-800">
                      <FileX className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                        {t('globalClearDocumentsAction')}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {t('globalClearDocumentsDesc')}
                      </p>
                      <p className="text-[10px] font-mono text-amber-700 dark:text-amber-400 mt-1">
                        {lang === 'ar'
                          ? `التأثير: حذف ${totalNationalDocuments.toLocaleString()} وثيقة مع الحفاظ على ${totalNationalStudents.toLocaleString()} طالب.`
                          : `Impact : Suppression de ${totalNationalDocuments.toLocaleString()} documents, conservation des ${totalNationalStudents.toLocaleString()} étudiants.`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveGlobalDangerAction('DOCUMENTS')}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs active:scale-95 transition-all shrink-0 cursor-pointer"
                  >
                    {lang === 'ar' ? 'تحديد هذا الإجراء' : 'Sélectionner'}
                  </button>
                </div>

                {/* Option 2: Supprimer toutes les cohortes */}
                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-rose-300/80 dark:border-rose-800/60 hover:border-rose-500 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5 border border-rose-300 dark:border-rose-800">
                      <Trash2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                        {t('globalDeleteCohortsAction')}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {t('globalDeleteCohortsDesc')}
                      </p>
                      <p className="text-[10px] font-mono text-rose-700 dark:text-rose-400 mt-1">
                        {lang === 'ar'
                          ? `التأثير: حذف ${totalNationalStudents.toLocaleString()} طالب وكافة وثائقهم الرقمية.`
                          : `Impact : Suppression de ${totalNationalStudents.toLocaleString()} étudiants et de tous leurs documents.`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveGlobalDangerAction('COHORT')}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs active:scale-95 transition-all shrink-0 cursor-pointer"
                  >
                    {lang === 'ar' ? 'تحديد هذا الإجراء' : 'Sélectionner'}
                  </button>
                </div>

                {/* Option 3: Réinitialisation totale */}
                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-red-400 dark:border-red-800/80 hover:border-red-600 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0 mt-0.5 border border-red-300 dark:border-red-800">
                      <ArchiveX className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-red-600 dark:text-red-400">
                        {t('globalResetVaultsAction')}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {t('globalResetVaultsDesc')}
                      </p>
                      <p className="text-[10px] font-mono text-red-700 dark:text-red-400 mt-1">
                        {lang === 'ar'
                          ? `التأثير: مسح شامل للبيانات والوثائق والدفعات على مستوى ${centers.length} مركزاً.`
                          : `Impact : Purge intégrale des données, documents et lots sur l'ensemble des ${centers.length} centres.`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveGlobalDangerAction('VAULT')}
                    className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs active:scale-95 transition-all shrink-0 cursor-pointer"
                  >
                    {lang === 'ar' ? 'تحديد هذا الإجراء' : 'Sélectionner'}
                  </button>
                </div>
              </div>
            ) : (
              /* SECURITY LOCK CONFIRMATION VIEW */
              <div className="space-y-5 pt-1 animate-fadeIn">
                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-red-500/15 text-red-600 dark:text-red-400 flex items-center justify-center">
                      <Lock className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white block">
                        {activeGlobalDangerAction === 'DOCUMENTS'
                          ? t('globalClearDocumentsAction')
                          : activeGlobalDangerAction === 'COHORT'
                          ? t('globalDeleteCohortsAction')
                          : t('globalResetVaultsAction')}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {lang === 'ar' ? 'إجراء يشمل كامل الشبكة الوطنية' : 'Action nationale globale'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveGlobalDangerAction(null);
                      setGlobalDangerConfirmation('');
                    }}
                    disabled={isExecutingGlobalDanger}
                    className="text-xs text-[#007AFF] hover:underline font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {lang === 'ar' ? 'تغيير الإجراء' : 'Changer d’action'}
                  </button>
                </div>

                {/* Verrou de Sécurité SDED */}
                <div className="p-4 rounded-2xl bg-red-500/5 border border-red-500/20 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-red-600 dark:text-red-400">
                    <Lock className="w-4 h-4" />
                    <span>{t('securityLockTitle')}</span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {lang === 'ar'
                      ? `لتنفيذ هذا التدمير الشامل على مستوى كافة المراكز الـ ${centers.length}، يرجى كتابة العبارة التالية بدقة:`
                      : `Pour exécuter cette destruction irréversible sur l’ensemble des ${centers.length} centres régionaux, veuillez taper la commande exacte ci-dessous :`}
                  </p>

                  <div className="flex items-center gap-2">
                    <span className="select-all font-mono text-xs font-bold px-3 py-1.5 rounded-xl bg-red-100 dark:bg-red-950/80 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-800 tracking-wider">
                      {EXPECTED_GLOBAL_DANGER_CODE}
                    </span>
                  </div>

                  <input
                    type="text"
                    value={globalDangerConfirmation}
                    onChange={(e) => setGlobalDangerConfirmation(e.target.value)}
                    placeholder={EXPECTED_GLOBAL_DANGER_CODE}
                    disabled={isExecutingGlobalDanger}
                    className="w-full h-11 px-4 rounded-xl font-mono text-xs font-bold text-slate-900 dark:text-white bg-white dark:bg-black border border-red-300 dark:border-red-700 focus:ring-2 focus:ring-red-500 outline-none transition-all placeholder:text-slate-400 dark:placeholder:text-slate-600"
                    autoFocus
                  />
                </div>

                {/* Execution Buttons */}
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveGlobalDangerAction(null);
                      setGlobalDangerConfirmation('');
                    }}
                    disabled={isExecutingGlobalDanger}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    {t('cancelAction')}
                  </button>

                  <button
                    type="button"
                    onClick={handleExecuteGlobalDanger}
                    disabled={!isGlobalDangerCodeMatch || isExecutingGlobalDanger}
                    className="h-11 px-6 rounded-2xl bg-[#FF3B30] hover:bg-red-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold shadow-md active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {isExecutingGlobalDanger ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{lang === 'ar' ? 'جاري التنفيذ على كافة المراكز…' : 'Exécution nationale en cours…'}</span>
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-4 h-4" />
                        <span>{t('confirmDestructionBtn')}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Profile & Security Slide-over Modal */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        currentUser={currentUser}
      />

      {/* Student Dossier Inspection Slide-over Sheet (Archive View) */}
      <IOSSheet
        isOpen={isDossierSheetOpen}
        onClose={() => {
          setIsDossierSheetOpen(false);
          setInspectingDossierStudent(null);
        }}
        title={
          inspectingDossierStudent
            ? `${lang === 'ar' ? 'ملف الطالب' : 'Dossier Étudiant'} : ${inspectingDossierStudent.matricule}`
            : ''
        }
        subtitle={
          inspectingDossierStudent
            ? `${inspectingDossierStudent.lastNameFr} ${inspectingDossierStudent.firstNameFr} — ${inspectingDossierStudent.specialty} (${inspectingDossierStudent.level})`
            : ''
        }
      >
        {inspectingDossierStudent && (
          <div className="space-y-5">
            {/* Student Info Card */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {lang === 'ar'
                      ? `${inspectingDossierStudent.lastNameAr || ''} ${inspectingDossierStudent.firstNameAr || ''}`
                      : `${inspectingDossierStudent.lastNameFr} ${inspectingDossierStudent.firstNameFr}`}
                  </h4>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">
                    {inspectingDossierStudent.matricule} • {inspectingDossierStudent.center?.nameFr || `Centre #${inspectingDossierStudent.centerId}`}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                    inspectingDossierStudent.completenessStatus === 'GREEN'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60'
                      : inspectingDossierStudent.completenessStatus === 'RED'
                      ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700/60'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {inspectingDossierStudent.completenessStatus === 'GREEN'
                    ? (lang === 'ar' ? 'مكتمل' : 'Complet')
                    : inspectingDossierStudent.completenessStatus === 'RED'
                    ? (lang === 'ar' ? 'ناقص' : 'Incomplet')
                    : (lang === 'ar' ? 'غير جاهز' : 'Non prêt')}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-200 dark:border-zinc-800/40">
                <div>
                  <span className="text-slate-400">{lang === 'ar' ? 'الطور :' : 'Cycle :'} </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{inspectingDossierStudent.level}</span>
                </div>
                <div>
                  <span className="text-slate-400">{lang === 'ar' ? 'سنة البكالوريا :' : 'Année Bac :'} </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{inspectingDossierStudent.bacYear || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-400">{lang === 'ar' ? 'طريقة التسجيل :' : 'Méthode Bac :'} </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{inspectingDossierStudent.bacMethod}</span>
                </div>
                <div>
                  <span className="text-slate-400">{lang === 'ar' ? 'حالة التحقق :' : 'Validation :'} </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{inspectingDossierStudent.validationStatus}</span>
                </div>
              </div>

              {/* Transfer History if Applicable */}
              {inspectingDossierStudent.transfers && inspectingDossierStudent.transfers.length > 0 && (
                <div className="p-3.5 rounded-xl bg-purple-500/10 border border-purple-500/20 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-purple-700 dark:text-purple-300">
                    <ArrowLeftRight className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'سجل التحويل الداخلي' : 'Historique de Transfert Inter-Centre'}</span>
                  </div>
                  {inspectingDossierStudent.transfers.map((tr) => (
                    <div key={tr.id} className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
                      <div className="flex items-center gap-2 font-medium">
                        <span>{tr.fromCenter?.nameFr || `Centre #${tr.fromCenterId}`}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-purple-600 rtl:rotate-180" />
                        <span className="font-bold text-purple-900 dark:text-purple-200">{tr.toCenter?.nameFr || `Centre #${tr.toCenterId}`}</span>
                      </div>
                      {tr.reason && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {lang === 'ar' ? 'المبرر :' : 'Motif :'} {tr.reason}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Uploaded Documents List */}
            <div className="space-y-3">
              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'الوثائق المرفوعة في الخزينة' : 'Pièces Officielles Archivées'}
              </h5>

              {(!inspectingDossierStudent.documents || inspectingDossierStudent.documents.length === 0) ? (
                <div className="p-8 text-center text-xs text-slate-400 bg-slate-50 dark:bg-black/60 rounded-2xl border border-slate-200 dark:border-zinc-800/40">
                  {lang === 'ar' ? 'لا توجد وثائق مرفوعة لهذا الطالب.' : 'Aucun document téléversé pour cet étudiant.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {inspectingDossierStudent.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="p-3.5 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 flex items-center justify-between gap-3 shadow-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {lang === 'ar' ? doc.documentType?.nameAr || doc.documentType?.nameFr : doc.documentType?.nameFr || 'Document'}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {doc.originalFilename || 'document.pdf'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setQuickLookDoc(doc);
                            setIsQuickLookOpen(true);
                          }}
                          className="h-8 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'معاينة' : 'Aperçu'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </IOSSheet>

      {/* QuickLook Modal for Documents */}
      <QuickLookModal
        document={quickLookDoc}
        studentId={inspectingDossierStudent?.id || 0}
        isOpen={isQuickLookOpen}
        onClose={() => {
          setIsQuickLookOpen(false);
          setQuickLookDoc(null);
        }}
      />
    </div>
  );
}

export default function AdminConsolePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F2F2F7] dark:bg-[#000000]">
          <Loader2 className="w-8 h-8 animate-spin text-[#007AFF]" />
        </div>
      }
    >
      <AdminConsoleContent />
    </Suspense>
  );
}
