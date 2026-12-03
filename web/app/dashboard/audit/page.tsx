'use client';

import React, { useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import {
  fetchWithAuth,
  getStoredUser,
  clearStoredAuth,
  formatBytes,
  getDocumentStreamUrl,
  fetchStudentDemographics,
  fetchAuditorPerformance,
  fetchSubAuditors,
  createSubAuditor,
  updateSubAuditorScopes,
  toggleSubAuditorStatus,
  deleteSubAuditor,
  updateSubAuditorPassword,
  fetchSupervisorStats,
  fetchCenters,
  fetchAcademicYears,
  fetchRejectionReasons,
  fetchStudentComments,
  upsertStudentComment,
  deleteStudentComment,
} from '@/lib/api';
import { useAuth } from '@/providers/auth-provider';
import { SubAuditorTrackingSheet } from '@/components/tracking/SubAuditorTrackingSheet';
import { prefetchDocuments } from '@/lib/doc-cache';
import {
  Student,
  StudentDocument,
  Center,
  RejectionReason,
  GlobalStats,
  PvReport,
  CompletenessStatus,
  ValidationStatus,
  DegreeLevel,
  User,
  AcademicYearSummary,
  StudentDemographics,
  AuditorPerformance,
  SubAuditorUser,
  SupervisorStats,
  AuditorScope,
  Role,
  StudentCommentSummary,
  Specialty,
} from '@/lib/types';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useLanguage, localizeDocumentTypeName, localizeRejectionReason, isCustomRejectionReason, formatPrimaryRejectionReason, formatDate, formatBirthDate } from '@/lib/i18n';
import { IOSSegmentedControl } from '@/components/IOSSegmentedControl';
import { CompletenessBadge, ValidationBadge, BacMethodBadge, LevelBadge } from '@/components/IOSBadge';
import { IOSSheet } from '@/components/IOSSheet';
import { QuickLookModal } from '@/components/QuickLookModal';
import { StatsScopeToggle, StatsScopeType } from '@/components/stats/StatsScopeToggle';
import { DynamicIslandToast, ToastMessage } from '@/components/DynamicIslandToast';
import { StudentCommentIndicator } from '@/components/StudentCommentIndicator';
import { StudentContextMenu } from '@/components/StudentContextMenu';
import { StudentCommentModal } from '@/components/StudentCommentModal';
import { ProfileModal } from '@/components/ProfileModal';
import { Sidebar, getAuditorNavItems } from '@/components/layout/sidebar';
import { UserNavDropdown } from '@/components/layout/UserNavDropdown';
import { TransferModal } from '@/components/students/TransferModal';
import { DocumentTabs } from '@/components/audit/DocumentTabs';
import { ActionButtons } from '@/components/audit/ActionButtons';
import { DocumentViewer } from '@/components/audit/DocumentViewer';
import { FocusToolbar } from '@/components/audit/FocusToolbar';
import { PrintablePV } from '@/components/shared/printable-pv';
import { useSidebar } from '@/hooks/use-sidebar';
import { useFocusHotkeys } from '@/hooks/use-focus-hotkeys';
import {
  ArrowLeftRight,
  LayoutList,
  Sparkles,
  FileCheck,
  Building2,
  UserCircle,
  Search,
  CheckCircle2,
  XCircle,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  FileText,
  ZoomIn,
  ZoomOut,
  RotateCw,
  LogOut,
  SlidersHorizontal,
  FileSpreadsheet,
  Download,
  AlertTriangle,
  Info,
  ExternalLink,
  Check,
  Printer,
  Loader2,
  X,
  Maximize2,
  Minimize2,
  Calendar,
  Lock,
  BarChart3,
  TrendingUp,
  Clock,
  UserCheck,
  Users,
  Award,
  Activity,
  Flame,
  Filter,
  ArrowUpRight,
  PieChart,
  RefreshCw,
  UserPlus,
  Shield,
  Plus,
  Trash2,
  Edit3,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
  Briefcase,
  ChevronDown,
  ShieldAlert,
  KeyRound,
  Eye,
  EyeOff,
} from 'lucide-react';

type AuditMode = 'focus' | 'list' | 'pv' | 'stats' | 'subauditors';

/**
 * iPadOS Cupertino Attribution Badge indicating who reviewed the dossier
 */
function AuditorAttributionBadge({
  student,
  currentUser,
  isSidebarExpanded = false,
}: {
  student: Student;
  currentUser: User | null;
  isSidebarExpanded?: boolean;
}) {
  const { lang } = useLanguage();
  if (!student.auditedById && !student.auditedBy) {
    if (
      student.validationStatus === 'PENDING_AUDIT' ||
      student.validationStatus === 'REVISION_REQUIRED'
    ) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#FF9500]/10 text-[#FF9500] dark:bg-[#FF9F0A]/20 dark:text-[#FF9F0A] border border-[#FF9500]/25">
          <Clock className="w-2.5 h-2.5" />
          <span>En attente</span>
        </span>
      );
    }
    return null;
  }

  const isCurrentUser = Boolean(currentUser && student.auditedById === currentUser.id);
  const auditorName =
    student.auditedBy?.fullName ||
    student.auditedBy?.username ||
    `Auditeur #${student.auditedById}`;
  const lastAuditorRole =
    student.lastAuditedByRole ||
    (student as any).lastAuditedByRoleId ||
    student.auditedBy?.role;
  const isSuper =
    lastAuditorRole === 'CENTRAL_AUDITOR' ||
    lastAuditorRole === 'CENTRAL_ADMIN';

  const formattedDate = student.auditedAt
    ? new Date(student.auditedAt).toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const colorClasses = isCurrentUser
    ? 'bg-[#34C759]/15 text-[#248A3D] dark:text-[#30D158] border-[#34C759]/30'
    : isSuper
    ? 'bg-[#007AFF]/12 text-[#007AFF] dark:text-[#0A84FF] border-[#007AFF]/25'
    : 'bg-[#5856D6]/15 text-[#5856D6] dark:text-[#5E5CE6] border-[#5856D6]/30';

  const tooltip = student.auditedAt
    ? `Audité le ${new Date(student.auditedAt).toLocaleString('fr-FR')}`
    : undefined;

  if (isSidebarExpanded) {
    return (
      <div
        className={`inline-flex items-start gap-1.5 px-2.5 py-1 rounded-xl text-[10.5px] font-medium backdrop-blur-md border shadow-xs transition-all ${colorClasses}`}
        title={tooltip}
      >
        <UserCheck className="w-3.5 h-3.5 mt-0.5 shrink-0 opacity-80" />
        <div className="flex flex-col leading-tight min-w-0">
          <span className="text-[10px] opacity-75 whitespace-nowrap">
            {lang === 'ar' ? 'تم التدقيق بواسطة :' : 'Audité par :'}
          </span>
          <span className="font-semibold text-[10.5px] truncate max-w-[130px]">
            {isCurrentUser ? (
              lang === 'ar' ? 'أنت (مشرف)' : 'Vous (Superuser)'
            ) : (
              `@${student.auditedBy?.username || auditorName}`
            )}
          </span>
          {formattedDate && (
            <span className="text-[9px] opacity-70 mt-0.5 font-normal whitespace-nowrap">
              {formattedDate}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-medium backdrop-blur-md border shadow-xs transition-all ${colorClasses}`}
      title={tooltip}
    >
      <UserCheck className="w-3 h-3 shrink-0 opacity-80" />
      <span>
        {isCurrentUser ? (
          <>
            {lang === 'ar' ? 'تم التدقيق بواسطة :' : 'Audité par :'}{' '}
            <strong className="font-semibold">
              {lang === 'ar' ? 'أنت (مشرف)' : 'Vous (Superuser)'}
            </strong>
          </>
        ) : (
          <>
            {lang === 'ar' ? 'تم التدقيق بواسطة :' : 'Audité par :'}{' '}
            <strong className="font-semibold">
              @{student.auditedBy?.username || auditorName}
            </strong>
          </>
        )}
      </span>
      {formattedDate && (
        <span className="text-[9.5px] opacity-75 border-l rtl:border-l-0 rtl:border-r border-current/25 pl-1.5 rtl:pl-0 rtl:pr-1.5 ml-0.5 rtl:ml-0 rtl:mr-0.5">
          {formattedDate}
        </span>
      )}
    </div>
  );
}

function AuditWorkstationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { lang, dir, isRtl, t, localizeField } = useLanguage();
  const { isCollapsed, toggleSidebar } = useSidebar();

  // 1. Current Auditor User State
  const { user, setUser, logout } = useAuth();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [transferStudent, setTransferStudent] = useState<Student | null>(null);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);

  // 2. Active Mode State (URL-synced)
  const activeMode = (searchParams.get('mode') as AuditMode) || 'list';
  const urlStudentId = searchParams.get('studentId')
    ? parseInt(searchParams.get('studentId')!, 10)
    : null;

  // 3. Shared Reference Catalogs
  const [centers, setCenters] = useState<Center[]>([]);
  const [rejectionReasons, setRejectionReasons] = useState<RejectionReason[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const getSlotName = (slot?: { nameFr?: string | null; nameAr?: string | null; code?: string | null } | null) => {
    if (!slot) return '';
    if (lang === 'ar') {
      if (slot.nameAr && slot.nameAr.trim()) return slot.nameAr;
      return localizeDocumentTypeName(slot.code, slot.nameFr);
    }
    return slot.nameFr || slot.nameAr || '';
  };

  // Contextual Student Comments & Reminders
  const [commentsMap, setCommentsMap] = useState<Record<number, { content: string; updatedAt: string }>>({});
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    student: Student;
  } | null>(null);
  const [commentModalStudent, setCommentModalStudent] = useState<Student | null>(null);
  const [isCommentModalOpen, setIsCommentModalOpen] = useState(false);

  const loadUserComments = useCallback(async () => {
    try {
      const list = await fetchStudentComments();
      const map: Record<number, { content: string; updatedAt: string }> = {};
      if (Array.isArray(list)) {
        list.forEach((c) => {
          map[c.studentId] = { content: c.content, updatedAt: c.updatedAt };
        });
      }
      setCommentsMap(map);
    } catch (err) {
      console.warn('Could not load student comments:', err);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadUserComments();
    }
  }, [user, loadUserComments]);

  const handleSaveComment = async (studentId: number, content: string) => {
    try {
      const saved = await upsertStudentComment(studentId, content);
      setCommentsMap((prev) => ({
        ...prev,
        [studentId]: { content: saved.content, updatedAt: saved.updatedAt },
      }));
      setToast({
        id: String(Date.now()),
        title: 'Note enregistrée',
        message: 'Votre rappel contextuel a été sauvegardé avec succès.',
        type: 'success',
      });
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message || 'Impossible d’enregistrer le commentaire.',
        type: 'error',
      });
    }
  };

  const handleDeleteComment = async (studentId: number) => {
    try {
      await deleteStudentComment(studentId);
      setCommentsMap((prev) => {
        const copy = { ...prev };
        delete copy[studentId];
        return copy;
      });
      setToast({
        id: String(Date.now()),
        title: 'Note supprimée',
        message: 'Le rappel a été retiré.',
        type: 'info',
      });
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message || 'Impossible de supprimer le commentaire.',
        type: 'error',
      });
    }
  };

  // Academic Years & Archive Scoping State
  const [academicYears, setAcademicYears] = useState<AcademicYearSummary[]>([]);
  const initialYearParam = searchParams.get('academicYearId')
    ? parseInt(searchParams.get('academicYearId')!, 10)
    : '';
  const [selectedYearId, setSelectedYearId] = useState<number | ''>(initialYearParam);

  const selectedAcademicYear = useMemo(() => {
    if (selectedYearId) {
      return academicYears.find((y) => y.id === selectedYearId) || null;
    }
    return academicYears.find((y) => y.isCurrent) || null;
  }, [academicYears, selectedYearId]);

  const isArchivedMode = useMemo(() => {
    return Boolean(selectedAcademicYear && !selectedAcademicYear.isCurrent);
  }, [selectedAcademicYear]);

  const handleSelectYear = (yearId: number | '') => {
    setSelectedYearId(yearId);
    const p = new URLSearchParams(searchParams.toString());
    if (yearId) {
      p.set('academicYearId', String(yearId));
    } else {
      p.delete('academicYearId');
    }
    router.push(`?${p.toString()}`);
  };

  // Synchronize selectedYearId with URL search parameters
  useEffect(() => {
    const param = searchParams.get('academicYearId');
    if (param) {
      setSelectedYearId(parseInt(param, 10));
    } else {
      setSelectedYearId('');
    }
  }, [searchParams]);

  // ==========================================
  // MODE 1: LIST / MANUAL DIRECTORY STATE
  // ==========================================
  const [listStudents, setListStudents] = useState<Student[]>([]);
  const [listTotal, setListTotal] = useState(0);
  const [listLoading, setListLoading] = useState(false);
  const [listCenterFilter, setListCenterFilter] = useState<string>('ALL');
  const [listLevelFilter, setListLevelFilter] = useState<'ALL' | 'L3' | 'M2'>('ALL');
  const [listCompletenessFilter, setListCompletenessFilter] = useState<'ALL' | CompletenessStatus>('ALL');
  const [listValidationFilter, setListValidationFilter] = useState<'ALL' | ValidationStatus>('ALL');
  const [listSpecialtyFilter, setListSpecialtyFilter] = useState<string>('ALL');
  const [listSearch, setListSearch] = useState<string>('');
  const [listPage, setListPage] = useState(1);

  // Split view: selected student in the directory (right-hand dossier panel)
  const [listSelectedId, setListSelectedId] = useState<number | null>(null);
  const [listSelectedStudent, setListSelectedStudent] = useState<Student | null>(null);
  const [listSelectedLoading, setListSelectedLoading] = useState(false);
  // Student targeted by a rejection started from the directory list (null = focus-mode student)
  const [listRejectTarget, setListRejectTarget] = useState<Student | null>(null);
  const [listDecisionPendingId, setListDecisionPendingId] = useState<number | null>(null);
  // "Détails de validation" popup (opened from the right-click menu)
  const [detailsStudent, setDetailsStudent] = useState<Student | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  // Auto-select the first student of the page when the current selection is no longer visible
  useEffect(() => {
    if (listLoading) return;
    if (listStudents.length === 0) {
      setListSelectedId(null);
      return;
    }
    setListSelectedId((prev) =>
      prev && listStudents.some((s) => s.id === prev) ? prev : listStudents[0].id,
    );
  }, [listStudents, listLoading]);

  // Prefetched dossiers (id → detail) so moving to the next student is instant
  const prefetchedDossiersRef = React.useRef<Map<number, Student>>(new Map());

  // Load the full dossier (with documents) of the selected student
  useEffect(() => {
    if (!listSelectedId) {
      setListSelectedStudent(null);
      return;
    }
    let cancelled = false;
    // Show the prefetched version immediately, then refresh it from the server
    const prefetched = prefetchedDossiersRef.current.get(listSelectedId);
    if (prefetched) setListSelectedStudent(prefetched);
    setListSelectedLoading(true);
    fetchWithAuth(`/students/${listSelectedId}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Dossier introuvable');
        const data: Student = await res.json();
        if (!cancelled) setListSelectedStudent(data);
      })
      .catch(() => {
        if (!cancelled && !prefetched) setListSelectedStudent(null);
      })
      .finally(() => {
        if (!cancelled) setListSelectedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [listSelectedId]);

  // Background prefetch of the NEXT students (dossier + document images) while the auditor reviews
  // the current one: the next click displays everything instantly.
  useEffect(() => {
    if (!listSelectedId || listStudents.length === 0) return;
    const idx = listStudents.findIndex((s) => s.id === listSelectedId);
    if (idx === -1) return;
    const nextIds = listStudents.slice(idx + 1, idx + 3).map((s) => s.id);
    const timer = setTimeout(() => {
      for (const id of nextIds) {
        if (prefetchedDossiersRef.current.has(id)) continue;
        fetchWithAuth(`/students/${id}`)
          .then(async (res) => {
            if (!res.ok) return;
            const data: Student = await res.json();
            const cache = prefetchedDossiersRef.current;
            cache.set(id, data);
            if (cache.size > 40) cache.delete(cache.keys().next().value as number);
            prefetchDocuments(
              (data.documents || [])
                .filter((d) => d.isCurrent !== false)
                .map((d) => getDocumentStreamUrl(data.id, d.id)),
            );
          })
          .catch(() => {});
      }
    }, 400); // let the current dossier's own images start first
    return () => clearTimeout(timer);
  }, [listSelectedId, listStudents]);

  // Helper to determine if a student is a corrected dossier awaiting re-audit
  const isCorrectedDossier = useCallback((st: Student | null): boolean => {
    if (!st) return false;
    const isPending =
      st.validationStatus === 'PENDING_AUDIT' || st.validationStatus === 'REVISION_REQUIRED';
    if (!isPending) return false;
    const hasRejection = Boolean(st.rejectionReason && st.rejectionReason.trim().length > 0);
    const hasNewVersion = Boolean(st.documents && st.documents.some((d) => d.version > 1));
    return hasRejection || hasNewVersion;
  }, []);

  // ==========================================
  // MODE 2: AUDIT EXPRESS (FOCUS DECK) STATE
  // ==========================================
  const [queue, setQueue] = useState<Student[]>([]);
  const [queueTotal, setQueueTotal] = useState(0);
  const [queueIndex, setQueueIndex] = useState(0);
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueCenterFilter, setQueueCenterFilter] = useState<string>('ALL');
  const [queueLevelFilter, setQueueLevelFilter] = useState<'ALL' | 'L3' | 'M2'>('ALL');
  const [queueFilterCorrectedOnly, setQueueFilterCorrectedOnly] = useState(false);
  const [queueSpecialtyFilter, setQueueSpecialtyFilter] = useState<string>('ALL');
  const [specialtiesList, setSpecialtiesList] = useState<Specialty[]>([]);
  const [listOnlyCorrected, setListOnlyCorrected] = useState(false);

  useEffect(() => {
    async function loadSpecialties() {
      try {
        const res = await fetchWithAuth('/centers/specialties');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            setSpecialtiesList(data);
          }
        }
      } catch (err) {
        console.warn('Failed to load specialties', err);
      }
    }
    loadSpecialties();
  }, []);

  const availableSpecialties = useMemo(() => {
    const map = new Map<string, { code?: string; nameFr: string; nameAr?: string | null }>();
    for (const spec of specialtiesList) {
      if (queueLevelFilter === 'ALL' || spec.level === queueLevelFilter) {
        map.set(spec.nameFr.toLowerCase(), {
          code: spec.code,
          nameFr: spec.nameFr,
          nameAr: spec.nameAr,
        });
      }
    }
    for (const st of queue) {
      if (st.specialty && !map.has(st.specialty.toLowerCase())) {
        map.set(st.specialty.toLowerCase(), {
          nameFr: st.specialty,
          nameAr: st.specialtyAr || st.specialty,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.nameFr.localeCompare(b.nameFr));
  }, [specialtiesList, queueLevelFilter, queue]);

  // Derived filtered Focus Queue based on corrected and specialty filter
  const displayQueue = useMemo(() => {
    let res = queue;
    if (queueFilterCorrectedOnly) {
      res = res.filter(isCorrectedDossier);
    }
    if (queueSpecialtyFilter !== 'ALL') {
      const target = queueSpecialtyFilter.toLowerCase();
      res = res.filter(
        (s) =>
          s.specialty?.toLowerCase() === target ||
          s.specialtyAr?.toLowerCase() === target,
      );
    }
    return res;
  }, [queue, queueFilterCorrectedOnly, queueSpecialtyFilter, isCorrectedDossier]);

  const correctedInQueueCount = useMemo(() => {
    return queue.filter(isCorrectedDossier).length;
  }, [queue, isCorrectedDossier]);

  // Currently inspected student in Focus or Modal view
  const [inspectedStudent, setInspectedStudent] = useState<Student | null>(null);
  const [inspectedLoading, setInspectedLoading] = useState(false);
  const [cardSlideDirection, setCardSlideDirection] = useState<'next' | 'prev'>('next');
  const [activeDocIndex, setActiveDocIndex] = useState(0);
  const [canvasZoom, setCanvasZoom] = useState(100);
  const [canvasRotation, setCanvasRotation] = useState(0);

  // Decision Modal State
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const isRejectSheetOpen = isRejectModalOpen;
  const setIsRejectSheetOpen = setIsRejectModalOpen;
  const [selectedReasons, setSelectedReasons] = useState<string[]>([]);
  const [customRejectNote, setCustomRejectNote] = useState('');
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);

  // QuickLook Modal state
  const [previewDoc, setPreviewDoc] = useState<StudentDocument | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // ==========================================
  // MODE 3: PV & ANALYTICS STATE
  // ==========================================
  const [stats, setStats] = useState<GlobalStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [pvReport, setPvReport] = useState<PvReport | null>(null);
  const [pvCenterId, setPvCenterId] = useState<number | 'ALL' | ''>('');
  const [pvLevel, setPvLevel] = useState<DegreeLevel>('L3');
  // Which dossiers the printed document includes (any combination, at least one)
  useEffect(() => {
    if (user?.role === 'SUB_AUDITOR') {
      const lv = Array.from(new Set((user.auditorScopes || []).map((s) => s.level)));
      if (lv.length > 0 && !lv.includes(pvLevel)) setPvLevel(lv[0] as DegreeLevel);
    }
  }, [user, pvLevel]);
  const pvAllowedCenters = useMemo(() => {
    if (user?.role !== 'SUB_AUDITOR') return centers;
    const ids = new Set((user?.auditorScopes || []).filter((s) => s.level === pvLevel).map((s) => s.centerId));
    return centers.filter((c) => ids.has(c.id));
  }, [user, centers, pvLevel]);
  const [pvSections, setPvSections] = useState<Record<'VALIDATED' | 'REJECTED' | 'PENDING' | 'NOT_READY', boolean>>({
    VALIDATED: true,
    REJECTED: false,
    PENDING: false,
    NOT_READY: false,
  });
  const [pvLoading, setPvLoading] = useState(false);

  // ==========================================
  // MODE 4: STATISTIQUES & PERFORMANCES STATE
  // ==========================================
  const [analyticsSubTab, setAnalyticsSubTab] = useState<'academic' | 'auditor'>('academic');
  const [analyticsScope, setAnalyticsScope] = useState<StatsScopeType>('personal');
  const [demographicsData, setDemographicsData] = useState<StudentDemographics | null>(null);
  const [auditorPerformanceData, setAuditorPerformanceData] = useState<AuditorPerformance | null>(null);
  const [isAnalyticsLoading, setIsAnalyticsLoading] = useState(false);
  const [analyticsCenterFilter, setAnalyticsCenterFilter] = useState<number | ''>('');
  const [analyticsTimeframe, setAnalyticsTimeframe] = useState<number>(30);
  const [analyticsCenterSearch, setAnalyticsCenterSearch] = useState('');

  useEffect(() => {
    if (user?.role === 'CENTRAL_ADMIN' && analyticsScope === 'personal') {
      setAnalyticsScope('team');
    }
  }, [user?.role]);

  const loadAnalyticsSuite = useCallback(async (scopeOverride?: StatsScopeType) => {
    setIsAnalyticsLoading(true);
    try {
      const yearParam = selectedYearId ? Number(selectedYearId) : undefined;
      const centerParam = analyticsCenterFilter ? Number(analyticsCenterFilter) : undefined;
      const targetScope = scopeOverride || analyticsScope;

      const [demo, perf] = await Promise.all([
        fetchStudentDemographics({
          academicYearId: yearParam,
          centerId: centerParam,
        }),
        fetchAuditorPerformance({
          academicYearId: yearParam,
          centerId: centerParam,
          timeframeDays: analyticsTimeframe,
          scope: targetScope,
        }),
      ]);

      setDemographicsData(demo);
      setAuditorPerformanceData(perf);
    } catch (err: any) {
      console.warn('Impossible de charger les données analytiques:', err?.message || err);
      setToast({
        id: String(Date.now()),
        title: 'Erreur Suite Analytique',
        message: err.message || 'Impossible de charger les statistiques nationales.',
        type: 'error',
      });
    } finally {
      setIsAnalyticsLoading(false);
    }
  }, [selectedYearId, analyticsCenterFilter, analyticsTimeframe, analyticsScope]);

  const handleScopeChange = useCallback(async (newScope: StatsScopeType) => {
    setAnalyticsScope(newScope);
    setIsAnalyticsLoading(true);
    try {
      const yearParam = selectedYearId ? Number(selectedYearId) : undefined;
      const centerParam = analyticsCenterFilter ? Number(analyticsCenterFilter) : undefined;

      const perf = await fetchAuditorPerformance({
        academicYearId: yearParam,
        centerId: centerParam,
        timeframeDays: analyticsTimeframe,
        scope: newScope,
      });

      setAuditorPerformanceData(perf);
    } catch (err: any) {
      console.warn('Erreur lors du basculement de vue statistique:', err?.message || err);
      setToast({
        id: String(Date.now()),
        title: 'Erreur Statistiques',
        message: err.message || 'Impossible de basculer la vue statistique.',
        type: 'error',
      });
    } finally {
      setIsAnalyticsLoading(false);
    }
  }, [selectedYearId, analyticsCenterFilter, analyticsTimeframe]);

  useEffect(() => {
    if (activeMode === 'stats' && user) {
      loadAnalyticsSuite();
    }
  }, [activeMode, user, loadAnalyticsSuite]);

  // Helper to sync mode and params to URL
  const setMode = useCallback(
    (mode: AuditMode) => {
      const p = new URLSearchParams(searchParams.toString());
      p.set('mode', mode);
      router.push(`?${p.toString()}`);
    },
    [router, searchParams],
  );

  // ==========================================
  // SUPERVISOR & SUB-AUDITORS STATE
  // ==========================================
  const isSuperAuditor = useMemo(() => {
    return (
      user?.role === 'CENTRAL_AUDITOR' ||
      user?.role === 'CENTRAL_ADMIN'
    );
  }, [user]);

  const canManageSubAuditors = useMemo(() => {
    return (
      user?.role === 'CENTRAL_AUDITOR' ||
      user?.role === 'CENTRAL_ADMIN'
    );
  }, [user]);

  const isSubAuditor = useMemo(() => {
    return user?.role === 'SUB_AUDITOR';
  }, [user]);

  // Sub-auditors: levels and centers available in their assigned scope (PV generator)
  const subAuditorLevels = useMemo<DegreeLevel[]>(
    () => Array.from(new Set((user?.auditorScopes || []).map((s) => s.level))) as DegreeLevel[],
    [user],
  );

  // Sub-Auditor Deletion State
  const [deletingSubAuditor, setDeletingSubAuditor] = useState<SubAuditorUser | null>(null);
  const [isDeletingSubAuditor, setIsDeletingSubAuditor] = useState(false);

  // Sub-Auditor Password Modification State
  const [passwordModalSubAuditor, setPasswordModalSubAuditor] = useState<SubAuditorUser | null>(null);
  // Detailed tracking panel of a sub-auditor
  const [trackingSubAuditorId, setTrackingSubAuditorId] = useState<number | null>(null);
  const [newSubAuditorPassword, setNewSubAuditorPassword] = useState('');
  const [showNewSubAuditorPassword, setShowNewSubAuditorPassword] = useState(false);
  const [mustChangePasswordOnLogin, setMustChangePasswordOnLogin] = useState(true);
  const [isUpdatingSubAuditorPassword, setIsUpdatingSubAuditorPassword] = useState(false);

  // Sub-Auditors Catalog & Performance
  const [subAuditors, setSubAuditors] = useState<SubAuditorUser[]>([]);

  // Supervisory filter: 'ALL' (Vue Nationale) | 'MINE' (Mes audits) | subAuditorId (number as string)
  const initialSubAuditorParam = searchParams.get('subAuditorId') || 'ALL';
  const [supervisorFilter, setSupervisorFilter] = useState<'ALL' | 'MINE' | string>(initialSubAuditorParam);

  const activeSubAuditor = useMemo(() => {
    if (supervisorFilter === 'ALL' || supervisorFilter === 'MINE') return null;
    return subAuditors.find((s) => String(s.id) === supervisorFilter) || null;
  }, [supervisorFilter, subAuditors]);

  const handleSelectSupervisorFilter = useCallback(
    (val: 'ALL' | 'MINE' | string) => {
      setSupervisorFilter(val);
      setListPage(1);
      setQueueIndex(0);
      const p = new URLSearchParams(searchParams.toString());
      if (val === 'ALL') {
        p.delete('subAuditorId');
      } else {
        p.set('subAuditorId', val);
      }
      router.push(`?${p.toString()}`);
    },
    [router, searchParams],
  );

  const handleClearSupervisorFilter = useCallback(() => {
    setSupervisorFilter('ALL');
    setListCenterFilter('ALL');
    setQueueCenterFilter('ALL');
    setListPage(1);
    setQueueIndex(0);
    const p = new URLSearchParams(searchParams.toString());
    p.delete('subAuditorId');
    router.push(`?${p.toString()}`);
    setToast({
      id: String(Date.now()),
      title: lang === 'ar' ? 'العرض الوطني الشامل' : 'Vue Nationale Rétablie',
      message:
        lang === 'ar'
          ? 'تم إلغاء التصفية وعرض كافة ملفات الجمهورية ومراكزها.'
          : 'Le filtre de supervision a été réinitialisé. Affichage de tous les centres.',
      type: 'info',
    });
  }, [router, searchParams, lang]);

  const inspectSubAuditor = useCallback(
    (subAuditorId: number | string) => {
      setSupervisorFilter(String(subAuditorId));
      setListCenterFilter('ALL');
      setListPage(1);
      const p = new URLSearchParams(searchParams.toString());
      p.set('mode', 'list');
      p.set('subAuditorId', String(subAuditorId));
      router.push(`?${p.toString()}`);
    },
    [router, searchParams],
  );

  useEffect(() => {
    const subParam = searchParams.get('subAuditorId');
    if (subParam && subParam !== supervisorFilter) {
      setSupervisorFilter(subParam);
    } else if (!subParam && supervisorFilter !== 'ALL' && supervisorFilter !== 'MINE') {
      setSupervisorFilter('ALL');
    }
  }, [searchParams]);

  const renderSupervisionBanner = () => {
    if (!canManageSubAuditors || supervisorFilter === 'ALL') return null;

    return (
      <div className="shrink-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-[#5856D6]/15 via-[#007AFF]/15 to-[#5856D6]/15 border border-[#5856D6]/30 text-xs shadow-sm backdrop-blur-md animate-fadeIn">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#5856D6]/20 text-[#5856D6] dark:text-[#5E5CE6] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-sm text-slate-900 dark:text-white">
                {supervisorFilter === 'MINE'
                  ? (lang === 'ar' ? 'تصفية نشطة : تدقيقاتي المباشرة فقط' : 'Filtre actif : Mes audits directs uniquement')
                  : (lang === 'ar'
                      ? `وضع التفتيش والتوجيه : نطاق المدقق الفرعي ${activeSubAuditor?.fullName || ''} (@${activeSubAuditor?.username || ''})`
                      : `Supervision : Périmètre du sous-auditeur ${activeSubAuditor?.fullName || ''} (@${activeSubAuditor?.username || ''})`)}
              </span>
              {activeSubAuditor && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {activeSubAuditor.auditorScopes.map((scope) => (
                    <span
                      key={scope.id}
                      className="px-2 py-0.5 rounded-lg text-[10.5px] font-semibold bg-white/70 dark:bg-black/40 border border-[#5856D6]/30 text-[#5856D6] dark:text-[#5E5CE6]"
                    >
                      {scope.center ? localizeField(scope.center) : `Centre #${scope.centerId}`} [{scope.level}]
                    </span>
                  ))}
                </div>
              )}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
              {supervisorFilter === 'MINE'
                ? (lang === 'ar'
                    ? 'يتم عرض الملفات التي تم البت فيها وتدقيقها بحسابك الشخصي.'
                    : 'Affichage exclusif des dossiers audités directement avec votre compte.')
                : (lang === 'ar'
                    ? 'قائمة الطلبة وقائمة الانتظار محصورة بالمراكز والأطوار المسندة لهذا المدقق الفرعي فقط.'
                    : 'La liste et la file d’attente sont restreintes aux centres et cycles assignés à ce sous-auditeur.')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClearSupervisorFilter}
          className="shrink-0 px-3.5 py-1.5 rounded-xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 text-xs font-bold text-[#FF3B30] dark:text-[#FF453A] hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all active:scale-95 flex items-center gap-1.5"
        >
          <X className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? 'إلغاء التصفية (عرض وطني كامل)' : 'Réinitialiser (Vue Nationale)'}</span>
        </button>
      </div>
    );
  };

  const [supervisorStats, setSupervisorStats] = useState<SupervisorStats | null>(null);
  const [subAuditorsLoading, setSubAuditorsLoading] = useState(false);

  // Sub-Auditor Create Modal State
  const [isCreateSubAuditorModalOpen, setIsCreateSubAuditorModalOpen] = useState(false);
  const [newSubUsername, setNewSubUsername] = useState('');
  const [newSubFullName, setNewSubFullName] = useState('');
  const [newSubPassword, setNewSubPassword] = useState('Ufc@2026');
  const [newSubEmail, setNewSubEmail] = useState('');
  const [newSubScopes, setNewSubScopes] = useState<{ centerId: number; level: DegreeLevel }[]>([]);
  const [scopeSelectedCenterId, setScopeSelectedCenterId] = useState<number | ''>('');
  const [scopeSelectedLevel, setScopeSelectedLevel] = useState<DegreeLevel | 'BOTH'>('L3');
  const [isSubmittingSubAuditor, setIsSubmittingSubAuditor] = useState(false);

  // Sub-Auditor Edit Scope Modal State
  const [isEditScopeModalOpen, setIsEditScopeModalOpen] = useState(false);
  const [editingSubAuditor, setEditingSubAuditor] = useState<SubAuditorUser | null>(null);
  const [editScopes, setEditScopes] = useState<{ centerId: number; level: DegreeLevel }[]>([]);
  const [editSelectedCenterId, setEditSelectedCenterId] = useState<number | ''>('');
  const [editSelectedLevel, setEditSelectedLevel] = useState<DegreeLevel | 'BOTH'>('L3');
  const [isUpdatingScopes, setIsUpdatingScopes] = useState(false);

  // Initial Auth Check
  useEffect(() => {
    if (!user) return;
    const allowedRoles: Role[] = [
      'CENTRAL_AUDITOR',
      'SUB_AUDITOR',
      'CENTRAL_ADMIN',
    ];
    if (!allowedRoles.includes(user.role)) {
      router.push('/');
      return;
    }
  }, [user, router]);

  // Strict Route Guard: Intercept SUB_AUDITOR attempting to access ?mode=pv
  useEffect(() => {
    if (user?.role === 'SUB_AUDITOR' && activeMode === 'pv') {
      const p = new URLSearchParams(searchParams.toString());
      p.set('mode', 'list');
      router.replace(`?${p.toString()}`);
    }
  }, [user?.role, activeMode, router, searchParams]);

  // Load Shared Catalogs: Regional Centers, Academic Years, and Rejection Reasons
  useEffect(() => {
    const loadCatalogs = async () => {
      try {
        const [cData, yData, rData] = await Promise.all([
          fetchCenters().catch(() => []),
          fetchAcademicYears().catch(() => []),
          fetchRejectionReasons().catch(() => []),
        ]);
        if (cData && cData.length > 0) setCenters(cData);
        if (yData && yData.length > 0) setAcademicYears(yData);
        if (rData && rData.length > 0) setRejectionReasons(rData);
      } catch (err: any) {
        console.warn('Erreur chargement des référentiels:', err?.message || err);
      }
    };
    loadCatalogs();
  }, []);

  // Load Sub-Auditors and Supervisor Metrics
  const loadSubAuditorsData = useCallback(async () => {
    if (!canManageSubAuditors) return;
    setSubAuditorsLoading(true);
    try {
      const [saData, statsData] = await Promise.all([
        fetchSubAuditors(),
        fetchSupervisorStats(),
      ]);
      setSubAuditors(saData || []);
      setSupervisorStats(statsData || null);
    } catch (err: any) {
      console.warn('Backend en attente ou non accessible:', err?.message || err);
    } finally {
      setSubAuditorsLoading(false);
    }
  }, [canManageSubAuditors]);

  useEffect(() => {
    if (user && canManageSubAuditors) {
      loadSubAuditorsData();
    }
  }, [user, canManageSubAuditors, loadSubAuditorsData]);

  // Sub-Auditor Management Actions
  const handleAddScopeToNew = () => {
    if (!scopeSelectedCenterId) return;
    const centerIdNum = Number(scopeSelectedCenterId);
    const toAdd: { centerId: number; level: DegreeLevel }[] = [];
    if (scopeSelectedLevel === 'BOTH') {
      toAdd.push({ centerId: centerIdNum, level: 'L3' });
      toAdd.push({ centerId: centerIdNum, level: 'M2' });
    } else {
      toAdd.push({ centerId: centerIdNum, level: scopeSelectedLevel });
    }

    setNewSubScopes((prev) => {
      const copy = [...prev];
      for (const item of toAdd) {
        if (!copy.some((s) => s.centerId === item.centerId && s.level === item.level)) {
          copy.push(item);
        }
      }
      return copy;
    });
    setScopeSelectedCenterId('');
  };

  const handleRemoveScopeFromNew = (index: number) => {
    setNewSubScopes((prev) => prev.filter((_, i) => i !== index));
  };

  const handleQuickAddAllCentersToNew = async (level: DegreeLevel) => {
    let currentCenters = centers;
    if (currentCenters.length === 0) {
      try {
        currentCenters = await fetchCenters();
        if (currentCenters && currentCenters.length > 0) setCenters(currentCenters);
      } catch {}
    }
    setNewSubScopes((prev) => {
      const copy = [...prev];
      for (const c of currentCenters) {
        if (!copy.some((s) => s.centerId === c.id && s.level === level)) {
          copy.push({ centerId: c.id, level });
        }
      }
      return copy;
    });
  };

  const handleQuickAddAllCentersToEdit = async (level: DegreeLevel) => {
    let currentCenters = centers;
    if (currentCenters.length === 0) {
      try {
        currentCenters = await fetchCenters();
        if (currentCenters && currentCenters.length > 0) setCenters(currentCenters);
      } catch {}
    }
    setEditScopes((prev) => {
      const copy = [...prev];
      for (const c of currentCenters) {
        if (!copy.some((s) => s.centerId === c.id && s.level === level)) {
          copy.push({ centerId: c.id, level });
        }
      }
      return copy;
    });
  };

  const handleCreateSubAuditorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubUsername.trim() || !newSubFullName.trim()) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'حقول مطلوبة' : 'Champs requis',
        message: lang === 'ar' ? "يرجى إدخال اسم المستخدم والاسم الكامل." : "Veuillez renseigner le nom d'utilisateur et le nom complet.",
        type: 'warning',
      });
      return;
    }
    if (newSubScopes.length === 0) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'النطاق مطلوب' : 'Périmètre requis',
        message: lang === 'ar' ? "يرجى تعيين مركز واحد وطور دراسي على الأقل لهذا المدقق الفرعي." : "Veuillez assigner au moins un centre et cycle d'études pour ce sous-auditeur.",
        type: 'warning',
      });
      return;
    }

    setIsSubmittingSubAuditor(true);
    try {
      await createSubAuditor({
        username: newSubUsername.trim().toLowerCase().replace(/^@+/, ''),
        fullName: newSubFullName.trim(),
        password: newSubPassword.trim() || 'Ufc@2026',
        email: newSubEmail.trim() || undefined,
        scopes: newSubScopes,
      });

      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تم إنشاء حساب المدقق الفرعي' : 'Sous-Auditeur créé',
        message: lang === 'ar'
          ? `تم إنشاء الحساب @${newSubUsername.trim()} بنجاح مع ${newSubScopes.length} نطاق(ات).`
          : `Le compte @${newSubUsername.trim()} a été créé avec ${newSubScopes.length} règle(s) de périmètre.`,
        type: 'success',
      });

      setIsCreateSubAuditorModalOpen(false);
      setNewSubUsername('');
      setNewSubFullName('');
      setNewSubPassword('Ufc@2026');
      setNewSubEmail('');
      setNewSubScopes([]);
      loadSubAuditorsData();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ' : 'Erreur',
        message: err.message || (lang === 'ar' ? 'فشل إنشاء حساب المدقق الفرعي.' : 'Échec de création du compte sous-auditeur.'),
        type: 'error',
      });
    } finally {
      setIsSubmittingSubAuditor(false);
    }
  };

  const handleOpenEditScopes = (sa: SubAuditorUser) => {
    setEditingSubAuditor(sa);
    setEditScopes(sa.auditorScopes.map((s) => ({ centerId: s.centerId, level: s.level })));
    setEditSelectedCenterId('');
    setEditSelectedLevel('L3');
    setIsEditScopeModalOpen(true);
  };

  const handleAddScopeToEdit = () => {
    if (!editSelectedCenterId) return;
    const centerIdNum = Number(editSelectedCenterId);
    const toAdd: { centerId: number; level: DegreeLevel }[] = [];
    if (editSelectedLevel === 'BOTH') {
      toAdd.push({ centerId: centerIdNum, level: 'L3' });
      toAdd.push({ centerId: centerIdNum, level: 'M2' });
    } else {
      toAdd.push({ centerId: centerIdNum, level: editSelectedLevel });
    }

    setEditScopes((prev) => {
      const copy = [...prev];
      for (const item of toAdd) {
        if (!copy.some((s) => s.centerId === item.centerId && s.level === item.level)) {
          copy.push(item);
        }
      }
      return copy;
    });
    setEditSelectedCenterId('');
  };

  const handleRemoveScopeFromEdit = (index: number) => {
    setEditScopes((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveUpdatedScopes = async () => {
    if (!editingSubAuditor) return;
    if (editScopes.length === 0) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'النطاق مطلوب' : 'Périmètre requis',
        message: lang === 'ar' ? 'يجب تعيين نطاق واحد على الأقل لهذا المدقق الفرعي.' : 'Le sous-auditeur doit avoir au moins un périmètre assigné.',
        type: 'warning',
      });
      return;
    }

    setIsUpdatingScopes(true);
    try {
      await updateSubAuditorScopes(editingSubAuditor.id, editScopes);
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تم تحديث النطاقات' : 'Périmètre mis à jour',
        message: lang === 'ar'
          ? `تم تحديث صلاحيات @${editingSubAuditor.username} (${editScopes.length} نطاق(ات)).`
          : `Le périmètre de @${editingSubAuditor.username} a été actualisé (${editScopes.length} règles).`,
        type: 'success',
      });
      setIsEditScopeModalOpen(false);
      setEditingSubAuditor(null);
      loadSubAuditorsData();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ' : 'Erreur',
        message: err.message || (lang === 'ar' ? 'فشل تحديث نطاقات التدقيق.' : 'Échec de la mise à jour des périmètres.'),
        type: 'error',
      });
    } finally {
      setIsUpdatingScopes(false);
    }
  };

  const handleToggleSubAuditorStatus = async (sa: SubAuditorUser) => {
    try {
      const res = await toggleSubAuditorStatus(sa.id);
      setToast({
        id: String(Date.now()),
        title: res.user.isActive ? 'Compte activé' : 'Compte suspendu',
        message: `Le compte @${sa.username} est maintenant ${res.user.isActive ? 'actif' : 'inactif'}.`,
        type: res.user.isActive ? 'success' : 'warning',
      });
      loadSubAuditorsData();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message || 'Impossible de changer le statut.',
        type: 'error',
      });
    }
  };

  const handleOpenDeleteSubAuditor = (sa: SubAuditorUser) => {
    setDeletingSubAuditor(sa);
  };

  const handleConfirmDeleteSubAuditor = async () => {
    if (!deletingSubAuditor) return;
    setIsDeletingSubAuditor(true);
    try {
      const res = await deleteSubAuditor(deletingSubAuditor.id);
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تم حذف الحساب' : 'Compte supprimé',
        message: res.message || t('subAuditorDeletedSuccess'),
        type: 'success',
      });
      setDeletingSubAuditor(null);
      await loadSubAuditorsData();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تعذر حذف الحساب' : 'Erreur de suppression',
        message: err.message || (lang === 'ar' ? 'فشلت عملية الحذف' : 'Échec de la suppression'),
        type: 'error',
      });
    } finally {
      setIsDeletingSubAuditor(false);
    }
  };

  const handleOpenChangePassword = (sa: SubAuditorUser) => {
    setPasswordModalSubAuditor(sa);
    setNewSubAuditorPassword('');
    setShowNewSubAuditorPassword(false);
    setMustChangePasswordOnLogin(true);
  };

  const handleGenerateRandomPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*';
    let generated = 'Ufc#';
    for (let i = 0; i < 6; i++) {
      generated += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    generated += '@2026';
    setNewSubAuditorPassword(generated);
    setShowNewSubAuditorPassword(true);
  };

  const handleConfirmUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordModalSubAuditor) return;
    if (newSubAuditorPassword.length < 6) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'كلمة المرور غير صالحة' : 'Mot de passe trop court',
        message: lang === 'ar' ? 'يجب أن تحتوي كلمة المرور على 6 أحرف على الأقل.' : 'Le mot de passe doit contenir au moins 6 caractères.',
        type: 'error',
      });
      return;
    }

    setIsUpdatingSubAuditorPassword(true);
    try {
      await updateSubAuditorPassword(passwordModalSubAuditor.id, {
        password: newSubAuditorPassword,
        mustChangePassword: mustChangePasswordOnLogin,
      });

      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تم تحديث كلمة المرور' : 'Mot de passe mis à jour',
        message: t('passwordUpdatedSuccessToast', { username: passwordModalSubAuditor.username }),
        type: 'success',
      });

      setPasswordModalSubAuditor(null);
      setNewSubAuditorPassword('');
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ في التحديث' : 'Erreur',
        message: err.message || (lang === 'ar' ? 'فشل تحديث كلمة المرور.' : 'Impossible de mettre à jour le mot de passe.'),
        type: 'error',
      });
    } finally {
      setIsUpdatingSubAuditorPassword(false);
    }
  };

  // ==========================================
  // FETCHERS FOR MODE 1: LIST DIRECTORY
  // ==========================================
  const fetchListStudents = useCallback(async () => {
    setListLoading(true);
    try {
      const p = new URLSearchParams();
      p.set('skip', String((listPage - 1) * 30));
      p.set('take', '30');
      if (listCenterFilter !== 'ALL') p.set('centerId', listCenterFilter);
      if (listLevelFilter !== 'ALL') p.set('level', listLevelFilter);
      if (listCompletenessFilter !== 'ALL') p.set('completenessStatus', listCompletenessFilter);
      if (listValidationFilter !== 'ALL') p.set('validationStatus', listValidationFilter);
      if (listSpecialtyFilter !== 'ALL') p.set('specialty', listSpecialtyFilter);
      if (listSearch) p.set('search', listSearch);
      if (selectedYearId) p.set('academicYearId', String(selectedYearId));

      if (supervisorFilter === 'MINE' && user?.id) {
        p.set('auditedById', String(user.id));
      } else if (supervisorFilter !== 'ALL' && supervisorFilter !== 'MINE') {
        p.set('subAuditorId', supervisorFilter);
      }

      const res = await fetchWithAuth(`/students?${p.toString()}`);
      if (!res.ok) throw new Error('Erreur de chargement');
      const data = await res.json();
      setListStudents(data.students || []);
      setListTotal(data.total || 0);
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message,
        type: 'error',
      });
    } finally {
      setListLoading(false);
    }
  }, [listPage, listCenterFilter, listLevelFilter, listCompletenessFilter, listValidationFilter, listSpecialtyFilter, listSearch, selectedYearId, supervisorFilter, user]);

  useEffect(() => {
    if (activeMode === 'list') {
      fetchListStudents();
    }
  }, [activeMode, fetchListStudents]);

  // ==========================================
  // FETCHERS FOR MODE 2: AUDIT EXPRESS QUEUE
  // ==========================================
  const fetchAuditQueue = useCallback(async () => {
    setQueueLoading(true);
    try {
      const p = new URLSearchParams();
      p.set('take', '50');
      p.set('skip', '0');
      if (queueCenterFilter !== 'ALL') p.set('centerId', queueCenterFilter);
      if (queueLevelFilter !== 'ALL') p.set('level', queueLevelFilter);
      if (queueSpecialtyFilter !== 'ALL') p.set('specialty', queueSpecialtyFilter);
      if (selectedYearId) p.set('academicYearId', String(selectedYearId));

      if (supervisorFilter === 'MINE' && user?.id) {
        p.set('auditedById', String(user.id));
      } else if (supervisorFilter !== 'ALL' && supervisorFilter !== 'MINE') {
        p.set('subAuditorId', supervisorFilter);
      }

      const res = await fetchWithAuth(`/audit/queue?${p.toString()}`);
      if (!res.ok) throw new Error('Erreur de chargement de la file d’attente');
      const data = await res.json();
      const rawQueue: Student[] = data.queue || [];
      const pendingQueue = rawQueue.filter(
        (s) => s.validationStatus === 'PENDING_AUDIT' || s.validationStatus === 'REVISION_REQUIRED',
      );
      setQueue(pendingQueue);
      setQueueTotal(data.total ?? pendingQueue.length);
      setQueueIndex(0);
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur de file',
        message: err.message,
        type: 'error',
      });
    } finally {
      setQueueLoading(false);
    }
  }, [queueCenterFilter, queueLevelFilter, queueSpecialtyFilter, selectedYearId, supervisorFilter, user]);

  useEffect(() => {
    if ((activeMode === 'focus' || queueTotal === 0) && !urlStudentId && user) {
      fetchAuditQueue();
    }
  }, [activeMode, urlStudentId, fetchAuditQueue, queueTotal, user]);

  // Load detailed student whenever queueIndex changes OR urlStudentId is present
  useEffect(() => {
    if (activeMode !== 'focus' && !urlStudentId) return;
    const targetStudentId =
      urlStudentId || (displayQueue.length > 0 ? displayQueue[queueIndex]?.id : null);
    if (!targetStudentId) {
      setInspectedStudent(null);
      return;
    }

    const loadStudentDetails = async () => {
      setInspectedLoading(true);
      setActiveDocIndex(0);
      setCanvasZoom(100);
      setCanvasRotation(0);
      try {
        const res = await fetchWithAuth(`/students/${targetStudentId}`);
        if (!res.ok) throw new Error('Dossier introuvable');
        const data = await res.json();
        setInspectedStudent(data);
      } catch (err: any) {
        setToast({
          id: String(Date.now()),
          title: 'Erreur',
          message: err.message,
          type: 'error',
        });
      } finally {
        setInspectedLoading(false);
      }
    };
    loadStudentDetails();
  }, [urlStudentId, displayQueue, queueIndex]);

  // ==========================================
  // FETCHERS FOR MODE 3: PV & STATS
  // ==========================================
  useEffect(() => {
    if (activeMode === 'pv') {
      const loadStats = async () => {
        setStatsLoading(true);
        try {
          const url = selectedYearId ? `/analytics/stats?academicYearId=${selectedYearId}` : '/analytics/stats';
          const res = await fetchWithAuth(url);
          if (res.ok) setStats(await res.json());
        } catch {
          // Quiet fail
        } finally {
          setStatsLoading(false);
        }
      };
      loadStats();
    }
  }, [activeMode, selectedYearId, isSubAuditor]);

  const handleGeneratePv = async () => {
    if (!pvCenterId) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'المركز مطلوب' : 'Centre requis',
        message:
          lang === 'ar'
            ? 'يرجى تحديد المركز أو اختيار جميع المراكز لإعداد محضر المداولات.'
            : 'Veuillez sélectionner un centre ou tous les centres pour générer le PV officiel.',
        type: 'warning',
      });
      return;
    }
    setPvLoading(true);
    try {
      const centerParam = pvCenterId !== 'ALL' ? `centerId=${pvCenterId}&` : '';
      const yearParam = selectedYearId ? `&academicYearId=${selectedYearId}` : '';
      const statusList = [
        ...(pvSections.VALIDATED ? ['VALIDATED'] : []),
        ...(pvSections.REJECTED ? ['REJECTED'] : []),
        ...(pvSections.PENDING ? ['PENDING_AUDIT', 'REVISION_REQUIRED'] : []),
        ...(pvSections.NOT_READY ? ['NOT_READY'] : []),
      ];
      const res = await fetchWithAuth(
        `/analytics/pv-report?${centerParam}level=${pvLevel}${yearParam}&statuses=${statusList.join(',')}`,
      );
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Erreur lors de la génération du PV');
      }
      setPvReport(await res.json());
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur PV',
        message: err.message,
        type: 'error',
      });
    } finally {
      setPvLoading(false);
    }
  };

  // ==========================================
  // HIERARCHICAL STATE LOCKING & DECISION HANDLERS
  // ==========================================
  // A SUB_AUDITOR must NEVER be able to modify an audit decision (Validate/Reject)
  // that was previously made by a CENTRAL_AUDITOR or CENTRAL_ADMIN.
  const isLockedByCentral = useMemo(() => {
    if (!inspectedStudent || user?.role !== Role.SUB_AUDITOR) {
      return false;
    }
    const lastAuditorRole =
      inspectedStudent.lastAuditedByRole ||
      inspectedStudent.lastAuditedByRoleId ||
      inspectedStudent.auditedBy?.role;

    const isCentralDecision =
      lastAuditorRole === Role.CENTRAL_AUDITOR ||
      lastAuditorRole === Role.CENTRAL_ADMIN;

    const hasDecision =
      inspectedStudent.validationStatus === 'VALIDATED' ||
      inspectedStudent.validationStatus === 'REJECTED';

    return Boolean(isCentralDecision && hasDecision);
  }, [inspectedStudent, user?.role]);

  // Same hierarchical lock rule as isLockedByCentral, usable for any student
  const isStudentLockedByCentral = (st: Student | null): boolean => {
    if (!st || user?.role !== Role.SUB_AUDITOR) return false;
    const lastAuditorRole = st.lastAuditedByRole || st.lastAuditedByRoleId || st.auditedBy?.role;
    const isCentralDecision =
      lastAuditorRole === Role.CENTRAL_AUDITOR || lastAuditorRole === Role.CENTRAL_ADMIN;
    const hasDecision = st.validationStatus === 'VALIDATED' || st.validationStatus === 'REJECTED';
    return Boolean(isCentralDecision && hasDecision);
  };

  // Reload one student after a decision taken from the directory list
  const refreshListStudent = async (studentId: number) => {
    try {
      const res = await fetchWithAuth(`/students/${studentId}`);
      if (!res.ok) return;
      const fresh: Student = await res.json();
      setListStudents((prev) => prev.map((s) => (s.id === studentId ? { ...s, ...fresh } : s)));
      setListSelectedStudent((prev) => (prev && prev.id === studentId ? fresh : prev));
    } catch {
      /* list will refresh on next load */
    }
  };

  // Why a quick decision box is unavailable for this student (null = available)
  const listDecisionBlockReason = (st: Student, decision: 'APPROVE' | 'REJECT'): string | null => {
    if (isArchivedMode) return lang === 'ar' ? 'الموسم مؤرشف' : 'Campagne archivée (lecture seule)';
    if (isStudentLockedByCentral(st)) return lang === 'ar' ? 'قرار مقفل من المدقق المركزي' : 'Décision verrouillée par un Auditeur Central';
    if (st.validationStatus === 'NOT_READY') return lang === 'ar' ? 'الملف غير جاهز للتدقيق' : 'Dossier pas encore prêt pour l’audit';
    if (decision === 'APPROVE' && st.completenessStatus !== 'GREEN') return lang === 'ar' ? 'الملف غير مكتمل' : 'Dossier incomplet';
    return null;
  };

  const handleListApprove = async (st: Student) => {
    if (st.validationStatus === 'VALIDATED') return;
    const blocked = listDecisionBlockReason(st, 'APPROVE');
    if (blocked) {
      setToast({ id: String(Date.now()), title: lang === 'ar' ? 'غير متاح' : 'Action indisponible', message: blocked, type: 'warning' });
      return;
    }
    setListDecisionPendingId(st.id);
    try {
      const res = await fetchWithAuth(`/audit/students/${st.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision: 'APPROVE' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Erreur de validation');
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تمت المصادقة على الملف' : 'Dossier validé',
        message: `${st.lastNameFr} ${st.firstNameFr}`,
        type: 'success',
      });
      await refreshListStudent(st.id);
    } catch (err: any) {
      setToast({ id: String(Date.now()), title: 'Erreur', message: err.message, type: 'error' });
    } finally {
      setListDecisionPendingId(null);
    }
  };

  const openValidationDetails = async (st: Student) => {
    setDetailsStudent(st);
    setDetailsLoading(true);
    try {
      const res = await fetchWithAuth(`/students/${st.id}`);
      if (res.ok) setDetailsStudent(await res.json());
    } catch {
      /* keep the list data already shown */
    } finally {
      setDetailsLoading(false);
    }
  };

  const openListReject = (st: Student) => {
    const blocked = listDecisionBlockReason(st, 'REJECT');
    if (blocked) {
      setToast({ id: String(Date.now()), title: lang === 'ar' ? 'غير متاح' : 'Action indisponible', message: blocked, type: 'warning' });
      return;
    }
    setListRejectTarget(st);
    setSelectedReasons([]);
    setCustomRejectNote('');
    setIsRejectModalOpen(true);
  };

  const handleApprove = async () => {
    if (!inspectedStudent) return;
    if (isArchivedMode) {
      setToast({
        id: String(Date.now()),
        title: 'Campagne Clôturée',
        message: 'Cette année universitaire est archivée en lecture seule. Les validations sont verrouillées.',
        type: 'warning',
      });
      return;
    }
    if (isLockedByCentral) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'القرار مقفل' : 'Décision Verrouillée',
        message: 'Action non autorisée : Cette décision a été verrouillée par un Auditeur Central.',
        type: 'warning',
      });
      return;
    }
    setIsSubmittingDecision(true);
    try {
      const res = await fetchWithAuth(`/audit/students/${inspectedStudent.id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision: 'APPROVE',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Erreur de validation');

      setToast({
        id: String(Date.now()),
        title:
          inspectedStudent.validationStatus === 'VALIDATED'
            ? 'Dossier certifié conforme'
            : 'Dossier Validé avec succès',
        message: `${inspectedStudent.lastNameFr} ${inspectedStudent.firstNameFr} a été officiellement certifié.`,
        type: 'success',
      });

      advanceToNextCard();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message,
        type: 'error',
      });
    } finally {
      setIsSubmittingDecision(false);
    }
  };

  const handleRejectSubmit = async () => {
    const rejectTarget = listRejectTarget || inspectedStudent;
    const fromList = Boolean(listRejectTarget);
    if (!rejectTarget) return;
    if (isArchivedMode) {
      setToast({
        id: String(Date.now()),
        title: 'Campagne Clôturée',
        message: 'Cette année universitaire est archivée en lecture seule. Les rejets sont verrouillés.',
        type: 'warning',
      });
      return;
    }
    if (isStudentLockedByCentral(rejectTarget)) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'القرار مقفل' : 'Décision Verrouillée',
        message: 'Action non autorisée : Cette décision a été verrouillée par un Auditeur Central.',
        type: 'warning',
      });
      return;
    }
    const hasSelectedReasons = selectedReasons.length > 0;
    const trimmedNotes = customRejectNote.trim();
    const hasCustomDetails = trimmedNotes.length > 0;

    if (!hasSelectedReasons && !hasCustomDetails) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'سبب الرفض إجباري' : 'Motif obligatoire',
        message:
          lang === 'ar'
            ? 'يرجى اختيار سبب رسمي أو كتابة ملاحظات مفصلة.'
            : 'Veuillez cocher au moins un motif officiel ou saisir une explication.',
        type: 'warning',
      });
      return;
    }

    const effectiveReasons = hasSelectedReasons ? selectedReasons : ['CUSTOM_REASON'];

    setIsSubmittingDecision(true);
    try {
      const res = await fetchWithAuth(`/audit/students/${rejectTarget.id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision: 'REJECT',
          rejectionReasonCodes: effectiveReasons,
          notes: hasCustomDetails ? trimmedNotes : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Erreur de rejet');

      setIsRejectModalOpen(false);
      setSelectedReasons([]);
      setCustomRejectNote('');

      setToast({
        id: String(Date.now()),
        title:
          rejectTarget.validationStatus === 'VALIDATED'
            ? 'Validation révoquée — Dossier Rejeté'
            : 'Dossier Rejeté pour Correction',
        message: `Notification envoyée au centre ${rejectTarget.center?.nameFr}.`,
        type: 'warning',
      });

      if (fromList) {
        setListRejectTarget(null);
        await refreshListStudent(rejectTarget.id);
      } else {
        advanceToNextCard();
      }
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: 'Erreur',
        message: err.message,
        type: 'error',
      });
    } finally {
      setIsSubmittingDecision(false);
    }
  };

  const advanceToNextCard = () => {
    setCardSlideDirection('next');
    if (urlStudentId) {
      // Return back to directory or queue
      const p = new URLSearchParams(searchParams.toString());
      p.delete('studentId');
      p.set('mode', 'list');
      router.push(`?${p.toString()}`);
    } else {
      if (queueIndex < displayQueue.length - 1) {
        setQueueIndex((idx) => idx + 1);
      } else {
        // Refresh queue
        fetchAuditQueue();
      }
    }
  };

  const handlePrevCard = () => {
    setCardSlideDirection('prev');
    if (queueIndex > 0) {
      setQueueIndex((idx) => idx - 1);
    }
  };

  const handleSkipCard = () => {
    advanceToNextCard();
  };

  // Dynamic Keyboard Shortcuts for Focus Mode (custom preferences from user profile / session)
  const { validateKeyDisplay, rejectKeyDisplay, skipKeyDisplay } = useFocusHotkeys({
    enabled: activeMode === 'focus' && !isPreviewOpen,
    user,
    onValidate: () => {
      if (isLockedByCentral) return;
      setIsRejectModalOpen(false);
      handleApprove();
    },
    onReject: () => {
      if (isLockedByCentral) return;
      setIsRejectModalOpen((prev) => !prev);
    },
    onSkip: () => {
      setIsRejectModalOpen(false);
      handleSkipCard();
    },
    onEscape: () => setIsRejectModalOpen(false),
    onNavigateNextDoc: () => {
      const docsCount = inspectedStudent?.documents?.length || 0;
      if (docsCount > 0) {
        setActiveDocIndex((prev) => {
          if (isRtl) {
            return prev > 0 ? prev - 1 : prev;
          } else {
            return prev < docsCount - 1 ? prev + 1 : prev;
          }
        });
      }
    },
    onNavigatePrevDoc: () => {
      const docsCount = inspectedStudent?.documents?.length || 0;
      if (docsCount > 0) {
        setActiveDocIndex((prev) => {
          if (isRtl) {
            return prev < docsCount - 1 ? prev + 1 : prev;
          } else {
            return prev > 0 ? prev - 1 : prev;
          }
        });
      }
    },
  });

  // Current active inspected document
  const currentDoc = useMemo(() => {
    if (!inspectedStudent?.documents || inspectedStudent.documents.length === 0) return null;
    return inspectedStudent.documents[activeDocIndex] || inspectedStudent.documents[0];
  }, [inspectedStudent, activeDocIndex]);

  const handleLogout = () => {
    void logout();
  };

  return (
    <div
      className="min-h-screen bg-slate-50 dark:bg-[#000000] text-slate-900 dark:text-white flex flex-col md:flex-row selection:bg-[#007AFF]/20 transition-all duration-300"
      dir={dir}
    >
      {/* Dynamic Island Toast */}
      <div className="print:hidden">
        <DynamicIslandToast toast={toast} onDismiss={() => setToast(null)} />
      </div>

      {/* Unified Auditor Sidebar */}
      <Sidebar
        title={
          user?.role === Role.CENTRAL_ADMIN
            ? lang === 'ar'
              ? 'الإدارة المركزية SDED'
              : 'Administration Centrale SDED'
            : lang === 'ar'
            ? 'التدقيق المركزي SDED'
            : 'Audit Central SDED'
        }
        subtitle={t('institutionName')}
        user={user}
        userRoleLabel={
          user?.role === 'SUB_AUDITOR'
            ? lang === 'ar'
              ? `مدقق منتدب (${user?.auditorScopes?.length || 0} مراكز)`
              : `Sous-Auditeur (${user?.auditorScopes?.length || 0} périmètres)`
            : user?.role === 'CENTRAL_ADMIN'
            ? lang === 'ar'
              ? 'المسؤول المركزي SDED'
              : 'Administrateur Central SDED'
            : user?.role === 'CENTRAL_AUDITOR'
            ? lang === 'ar'
              ? 'مدقق مركزي SDED'
              : 'Auditeur Central SDED'
            : undefined
        }
        activeYearLabel={selectedAcademicYear?.label || '2026-2027'}
        academicYears={academicYears}
        selectedAcademicYearId={selectedYearId ? Number(selectedYearId) : null}
        onSelectAcademicYear={(year) => handleSelectYear(year.isCurrent ? '' : year.id)}
        navItems={getAuditorNavItems(activeMode, t, lang, {
          canManageSubAuditors,
          subAuditorsCount: subAuditors.length,
          queueTotal,
          isSubAuditor,
          isAdmin: user?.role === Role.CENTRAL_ADMIN,
          academicYearId: selectedYearId,
          onSelectMode: (mode) => setMode(mode as AuditMode),
        })}
        onLogout={handleLogout}
        onOpenProfile={() => setIsProfileOpen(true)}
      />

      {/* Main Workspace Workstation */}
      <main className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden print:h-auto print:overflow-visible">
        <div className={`flex-1 min-w-0 flex flex-col ${activeMode === 'focus' ? 'h-full overflow-hidden' : activeMode === 'list' ? 'h-full overflow-y-auto lg:overflow-hidden' : 'overflow-y-auto'} print:h-auto print:overflow-visible`}>
        {/* ========================================================================= */}
        {/* MODE 1: AUDIT EXPRESS (MODE FOCUS) */}
        {/* ========================================================================= */}
        {activeMode === 'focus' && (
          <div className="h-full flex-1 min-h-0 flex flex-col overflow-hidden p-3 sm:p-4 gap-3">
            {/* Archive Banner in Focus Mode */}
            {isArchivedMode && (
              <div className="shrink-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-indigo-500/15 to-amber-500/15 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs shadow-sm backdrop-blur-md">
                <div className="flex items-center gap-3">
                  <span className="p-2 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0">
                    <Lock className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="font-bold text-sm">
                      Mode Archive (Lecture seule) — Consultation de la campagne clôturée {selectedAcademicYear?.label}
                    </p>
                    <p className="text-[11px] opacity-80 mt-0.5">
                      Les dossiers et pièces sont scellés. Les actions de validation et de rejet sont verrouillées.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {user?.role === Role.CENTRAL_ADMIN && (
                    <button
                      type="button"
                      onClick={() => router.push('/dashboard/admin?tab=years')}
                      className="shrink-0 px-3.5 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold shadow-xs hover:opacity-90 transition-opacity"
                    >
                      {lang === 'ar' ? 'الرجوع إلى لوحة الإدارة' : "Retour à l'Administration"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const active = academicYears.find((y) => y.isCurrent);
                      if (active) handleSelectYear(active.id);
                    }}
                    className="shrink-0 px-3.5 py-1.5 rounded-xl bg-white dark:bg-transparent text-xs font-bold text-[#007AFF] shadow-xs hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                  >
                    Revenir à l’année en cours
                  </button>
                </div>
              </div>
            )}

            {/* Sub-Auditor Restricted Scope Indicator */}
            {isSubAuditor && (
              <div className="shrink-0 flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#5856D6]/10 border border-[#5856D6]/20 text-xs text-[#5856D6] dark:text-[#5E5CE6] w-fit">
                <Shield className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {lang === 'ar' ? (
                    <>
                      قائمة الانتظار مقتصرة بدقة على نطاقاتك المعينة{' '}
                      <button
                        type="button"
                        onClick={() => setIsProfileOpen(true)}
                        className="font-semibold underline underline-offset-2 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                      >
                        (عرض الملف الشخصي)
                      </button>
                    </>
                  ) : (
                    <>
                      Votre file d’attente est strictement filtrée selon vos périmètres assignés{' '}
                      <button
                        type="button"
                        onClick={() => setIsProfileOpen(true)}
                        className="font-semibold underline underline-offset-2 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                      >
                        (voir le profil)
                      </button>
                    </>
                  )}
                </span>
              </div>
            )}


            {/* Active Supervision Banner in Focus Mode */}
            {renderSupervisionBanner()}

            {/* Workstation Top Bar */}
            <FocusToolbar
              centers={centers}
              selectedCenterId={queueCenterFilter}
              onSelectCenter={(centerId) => {
                setQueueCenterFilter(centerId);
                setQueueIndex(0);
              }}
              queueLevelFilter={queueLevelFilter}
              onSelectQueueLevel={(level) => {
                setQueueLevelFilter(level);
                setQueueIndex(0);
              }}
              queueFilterCorrectedOnly={queueFilterCorrectedOnly}
              onToggleCorrectedOnly={
                !urlStudentId
                  ? () => {
                      setQueueFilterCorrectedOnly((prev) => !prev);
                      setQueueIndex(0);
                    }
                  : undefined
              }
              correctedInQueueCount={correctedInQueueCount}
              specialties={availableSpecialties}
              selectedSpecialty={queueSpecialtyFilter}
              onSelectSpecialty={(spec) => {
                setQueueSpecialtyFilter(spec);
                setQueueIndex(0);
              }}
              urlStudentId={urlStudentId}
              inspectedStudent={inspectedStudent}
              onClearTargetedStudent={() => {
                const p = new URLSearchParams(searchParams.toString());
                p.delete('studentId');
                router.push(`?${p.toString()}`);
              }}
              queueIndex={queueIndex}
              queueTotal={displayQueue.length}
              lang={lang}
              isRtl={isRtl}
            />

            {/* Split Screen Focus Workspace: Left Identity Card + Right Inspection Canvas */}
            {inspectedLoading && !inspectedStudent ? (
              <div className="flex-1 min-h-0 flex gap-4 overflow-hidden animate-pulse">
                <div className="w-80 lg:w-96 xl:w-[420px] shrink-0 h-full rounded-3xl bg-white dark:bg-zinc-900/60 backdrop-blur-md border border-slate-200 dark:border-zinc-800/60 shadow-none p-4 sm:p-5 space-y-4">
                  <div className="h-12 rounded-2xl bg-slate-100 dark:bg-zinc-950" />
                  <div className="space-y-3 pt-2">
                    <div className="h-6 w-3/4 bg-slate-200 dark:bg-zinc-950 rounded-lg" />
                    <div className="h-4 w-1/2 bg-slate-200/60 dark:bg-zinc-950 rounded" />
                  </div>
                  <div className="space-y-2 pt-4">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="h-9 rounded-xl bg-slate-100 dark:bg-zinc-800/40" />
                    ))}
                  </div>
                </div>
                <div className="flex-1 min-w-0 h-full rounded-3xl bg-white dark:bg-zinc-900/60 backdrop-blur-md border border-slate-200 dark:border-zinc-800/60 shadow-none flex flex-col items-center justify-center p-8">
                  <div className="w-14 h-14 rounded-2xl bg-[#007AFF]/10 dark:bg-[#0A84FF]/20 flex items-center justify-center mb-4">
                    <Loader2 className="w-7 h-7 animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
                  </div>
                  <div className="h-4 w-48 bg-slate-200 dark:bg-zinc-950 rounded" />
                </div>
              </div>
            ) : !inspectedStudent ? (
              <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-8 text-center rounded-3xl bg-white dark:bg-zinc-900/60 backdrop-blur-md border border-slate-200 dark:border-zinc-800/60 shadow-none">
                <div className="w-16 h-16 rounded-3xl bg-[#34C759]/10 text-[#34C759] flex items-center justify-center mb-4">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold text-[#1C1C1E] dark:text-white">
                  File d’attente d’audit vide
                </h3>
                <p className="text-xs text-[#8E8E93] dark:text-[#98989D] max-w-sm mt-1">
                  Tous les dossiers complets de ce filtre ont été vérifiés. Sélectionnez un autre
                  centre ou consultez la liste globale.
                </p>
                <button
                  type="button"
                  onClick={() => setMode('list')}
                  className="mt-4 px-4 py-2 rounded-2xl bg-[#007AFF] text-white text-xs font-semibold active:scale-95 transition-all"
                >
                  Consulter la liste générale
                </button>
              </div>
            ) : (
              <div
                key={`${inspectedStudent.id}-${cardSlideDirection}`}
                className={`relative flex-1 min-h-0 flex gap-4 overflow-hidden ${
                  cardSlideDirection === 'prev' ? 'animate-cardSlidePrev' : 'animate-cardSlideNext'
                }`}
              >
                {/* Subtle Translucent Blur Overlay during student transition */}
                {inspectedLoading && (
                  <div className="absolute inset-0 z-30 rounded-3xl bg-white/60 dark:bg-black/60 backdrop-blur-xs flex items-center justify-center animate-fadeIn">
                    <div className="p-4 rounded-2xl bg-white/95 dark:bg-black/95 shadow-xl border border-slate-200 dark:border-zinc-800/60 flex items-center gap-3 text-xs font-semibold text-slate-800 dark:text-slate-100">
                      <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />
                      <span>Chargement du dossier candidat...</span>
                    </div>
                  </div>
                )}
                {/* Candidate Identity & Bac Triage Protocol */}
                <div className="w-80 lg:w-96 xl:w-[420px] shrink-0 flex flex-col h-full rounded-3xl bg-white dark:bg-zinc-900/60 backdrop-blur-md border border-slate-200 dark:border-zinc-800/60 shadow-md p-4 sm:p-5 space-y-3.5 overflow-y-auto min-h-0">
                  {/* Dynamic Baccalaureate Triage Protocol Banner */}
                  <div
                    className={`p-3.5 rounded-2xl border flex items-start gap-2.5 text-xs ${
                      inspectedStudent.bacMethod === 'PROGRES'
                        ? 'bg-[#007AFF]/10 border-[#007AFF]/25 text-[#0066CC] dark:text-[#0A84FF]'
                        : inspectedStudent.bacMethod === 'ONEC'
                        ? 'bg-[#FF9500]/10 border-[#FF9500]/25 text-[#B26A00] dark:text-[#FF9F0A]'
                        : 'bg-[#AF52DE]/10 border-[#AF52DE]/25 text-[#7D22B0] dark:text-[#BF5AF2]'
                    }`}
                  >
                    <Info className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">
                        Protocole Bac {inspectedStudent.bacMethod} ({inspectedStudent.bacYear})
                      </span>
                      <p className="text-[11px] mt-0.5 leading-snug opacity-90">
                        {inspectedStudent.bacMethod === 'PROGRES'
                          ? 'Vérification numérique automatisée : données synchronisées avec la plateforme PROGRES (MESRS).'
                          : inspectedStudent.bacMethod === 'ONEC'
                          ? 'Confrontation requise : rapprocher le relevé avec les archives ONEC du Baccalauréat.'
                          : 'Inspection visuelle impérative : vérifier la signature officielle, le timbre sec et le filigrane du recteur.'}
                      </p>
                    </div>
                  </div>

                  {/* Candidate Identity */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#98989D]">
                        Candidat au Diplôme
                      </span>
                      <div className="flex items-center gap-1.5">
                        {isCorrectedDossier(inspectedStudent) && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#5856D6]/15 text-[#5856D6] dark:bg-[#5E5CE6]/25 dark:text-[#5E5CE6] border border-[#5856D6]/30 shadow-xs animate-fadeIn">
                            <RefreshCw className="w-3 h-3 text-[#5856D6] dark:text-[#5E5CE6]" />
                            <span>Corrigé (Ré-audit)</span>
                          </span>
                        )}
                        <LevelBadge level={inspectedStudent.level} size="sm" />
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                        {inspectedStudent.lastNameFr} {inspectedStudent.firstNameFr}
                      </h2>
                      {commentsMap[inspectedStudent.id] && (
                        <StudentCommentIndicator
                          content={commentsMap[inspectedStudent.id].content}
                          updatedAt={commentsMap[inspectedStudent.id].updatedAt}
                          onClick={() => {
                            setCommentModalStudent(inspectedStudent);
                            setIsCommentModalOpen(true);
                          }}
                        />
                      )}
                    </div>
                    <p className="text-base text-slate-500 dark:text-[#98989D] font-arabic">
                      {inspectedStudent.lastNameAr} {inspectedStudent.firstNameAr}
                    </p>
                  </div>

                  {/* Grouped Inset Data Details */}
                  <div className="rounded-2xl bg-slate-50 dark:bg-zinc-950/70 border border-slate-200/80 dark:border-zinc-800/60 p-3.5 space-y-2.5 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400">
                        {lang === 'ar' ? 'رقم التسجيل (البكالوريا)' : 'Matricule (Bac)'}
                      </span>
                      <div className="flex items-center gap-2">
                        <span dir="ltr" className="font-semibold font-mono text-slate-900 dark:text-white tabular-nums">
                          {inspectedStudent.matricule}
                        </span>
                        {inspectedStudent.bacYear && (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF] font-sans font-medium">
                            {inspectedStudent.bacYear}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400">
                        {lang === 'ar' ? 'الرقم التعريفي الوطني NIN' : 'NIN National'}
                      </span>
                      <span dir="ltr" className="font-mono text-slate-900 dark:text-white tabular-nums">
                        {inspectedStudent.nin || (lang === 'ar' ? 'غير مسجل' : 'Non renseigné')}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400">{t('colBirthDate')}</span>
                      <span dir="ltr" className="text-slate-900 dark:text-white font-mono tabular-nums">
                        {formatBirthDate(inspectedStudent.dob)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">{t('colCenterRegional')}</span>
                      <span className="font-medium text-slate-900 dark:text-white">
                        {inspectedStudent.center
                          ? (lang === 'ar' ? (inspectedStudent.center.nameAr || inspectedStudent.center.nameFr) : inspectedStudent.center.nameFr)
                          : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between items-start">
                      <span className="text-slate-500 dark:text-slate-400">{t('colSpecialite')}</span>
                      <span className="font-semibold text-end max-w-[180px] text-slate-900 dark:text-white">
                        {inspectedStudent.specialty}
                      </span>
                    </div>
                  </div>

                  {/* Completeness & Validation Status */}
                  <div className="flex items-center justify-between">
                    <CompletenessBadge status={inspectedStudent.completenessStatus} />
                    <ValidationBadge status={inspectedStudent.validationStatus} />
                  </div>

                  {/* Auditor Attribution Tag */}
                  <div className="pt-0.5">
                    <AuditorAttributionBadge student={inspectedStudent} currentUser={user} />
                  </div>

                  {/* Amber/Indigo Previous Rejection History Card */}
                  {(inspectedStudent.rejectionReason || inspectedStudent.rejectionComment) && (() => {
                    const isCustom = isCustomRejectionReason(inspectedStudent.rejectionReason);
                    const primaryText = formatPrimaryRejectionReason(
                      inspectedStudent.rejectionReason,
                      inspectedStudent.rejectionComment,
                      lang
                    );

                    return (
                      <div className="p-3.5 rounded-2xl bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/30 text-xs space-y-2 animate-fadeIn shadow-xs text-start">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>{lang === 'ar' ? 'سجل الرفض السابق' : 'Historique du précédent rejet'}</span>
                          </div>
                          {inspectedStudent.auditedAt && (
                            <span dir="ltr" className="text-[10px] text-slate-500 dark:text-[#98989D] font-medium font-mono tabular-nums">
                              {formatDate(inspectedStudent.auditedAt)}
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-white text-[11px] uppercase tracking-wider">
                            {lang === 'ar' ? 'الأسباب الموجهة للمركز :' : 'Motifs signalés au centre :'}
                          </span>
                          <p className="text-slate-900 dark:text-white mt-0.5 leading-relaxed font-medium">
                            {primaryText}
                          </p>
                        </div>

                        {!isCustom && inspectedStudent.rejectionComment && (
                          <div className="pt-1.5 border-t border-amber-500/25">
                            <span className="text-[11px] text-slate-500 dark:text-[#98989D] font-medium">
                              {lang === 'ar' ? 'تعليمات المدقق :' : 'Instructions de l’auditeur :'}
                            </span>
                            <p className="text-xs italic text-slate-800 dark:text-slate-200 mt-0.5 leading-relaxed">
                              « {inspectedStudent.rejectionComment} »
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Navigation Buttons (Précédent / Passer) */}
                  <div className="mt-auto pt-3 flex items-center justify-between gap-2 border-t border-slate-200 dark:border-zinc-800/40 shrink-0">
                    <button
                      type="button"
                      disabled={queueIndex === 0}
                      onClick={handlePrevCard}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-xs text-slate-700 dark:text-slate-300 disabled:opacity-30 active:scale-95"
                    >
                      <ChevronLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                      <span>{lang === 'ar' ? 'السابق' : 'Précédent'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSkipCard}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-xs text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white active:scale-95 transition-all cursor-pointer"
                    >
                      <span>{lang === 'ar' ? 'تخطي' : 'Passer'}</span>
                      <kbd className="px-1.5 py-0.5 rounded-md text-[10px] font-mono bg-black/10 dark:bg-white/10 text-slate-700 dark:text-slate-300 font-bold border border-slate-200 dark:border-white/10 ms-1 inline-flex items-center">
                        ({skipKeyDisplay(lang)})
                      </kbd>
                      <SkipForward className="w-3.5 h-3.5 rtl:rotate-180" />
                    </button>
                  </div>
                </div>

                {/* Left/Inspection Panel: QuickLook Document Carousel, Inspection Canvas & Action Buttons */}
                <div className="flex-1 min-w-0 flex flex-col h-full rounded-3xl bg-white dark:bg-zinc-900/60 backdrop-blur-md border border-slate-200 dark:border-zinc-800/60 shadow-md overflow-hidden min-h-0">
                  {/* Top: Horizontal Carousel of Uploaded Documents with Scroll Arrows & Keyboard Shortcuts */}
                  <DocumentTabs
                    documents={inspectedStudent.documents || []}
                    activeDocIndex={activeDocIndex}
                    onSelectDoc={(idx) => setActiveDocIndex(idx)}
                    getSlotName={getSlotName}
                    isRtl={isRtl}
                    lang={lang}
                  />

                  {/* Document Canvas & Controls */}
                  {currentDoc ? (
                    <div className="flex-1 flex flex-col min-h-0 bg-slate-100 dark:bg-zinc-950/40 overflow-hidden">
                      {/* Embedded Inspection Canvas */}
                      <div className="flex-1 min-h-0 overflow-hidden flex items-center justify-center bg-black">
                        <DocumentViewer
                          documentUrl={getDocumentStreamUrl(
                            inspectedStudent.id,
                            currentDoc.id,
                          )}
                          title={currentDoc.originalFilename}
                          mimeType={currentDoc.mimeType}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 flex items-center justify-center p-8 text-center text-slate-400">
                      {lang === 'ar' ? 'لا يوجد مسح ضوئي PDF متاح لمعاينته لهذا المترشح.' : 'Aucun scan PDF disponible à examiner pour ce candidat.'}
                    </div>
                  )}

                  {/* Floating iOS Decision Dock */}
                  <ActionButtons
                    onValidate={handleApprove}
                    onReject={() => setIsRejectModalOpen((prev) => !prev)}
                    onSkip={handleSkipCard}
                    isSubmitting={isSubmittingDecision}
                    isValidated={inspectedStudent.validationStatus === 'VALIDATED'}
                    isArchived={isArchivedMode}
                    isLockedByCentral={isLockedByCentral}
                    academicYearLabel={selectedAcademicYear?.label}
                    candidateName={
                      isRtl
                        ? inspectedStudent.lastNameAr || inspectedStudent.lastNameFr
                        : inspectedStudent.lastNameFr
                    }
                    user={user}
                    lang={lang}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODE 2: STUDENT DIRECTORY (MANUAL SEARCH & AUDIT PICKING) */}
        {/* ========================================================================= */}
        {activeMode === 'list' && (
          <div className="flex-1 min-h-0 flex flex-col p-3 sm:p-4 space-y-3 lg:overflow-hidden">
            {/* Archive Banner in List Mode */}
            {isArchivedMode && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-5 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-indigo-500/15 to-amber-500/15 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs shadow-sm backdrop-blur-md">
                <div className="flex items-center gap-3">
                  <span className="p-2 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0">
                    <Lock className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="font-bold text-sm">
                      {lang === 'ar'
                        ? `وضع الأرشيف (للقراءة فقط) — معاينة الموسم الجامعي المختتم ${selectedAcademicYear?.label}`
                        : `Mode Archive (Lecture seule) — Consultation de la campagne clôturée ${selectedAcademicYear?.label}`}
                    </p>
                    <p className="text-[11px] opacity-80 mt-0.5">
                      {lang === 'ar'
                        ? 'الملفات والوثائق مختومة رقمياً. تم قفل إجراءات المصادقة والرفض.'
                        : 'Les dossiers et pièces sont scellés. Les actions de validation et de rejet sont verrouillées.'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {user?.role === Role.CENTRAL_ADMIN && (
                    <button
                      type="button"
                      onClick={() => router.push('/dashboard/admin?tab=years')}
                      className="shrink-0 px-3.5 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold shadow-xs hover:opacity-90 transition-opacity"
                    >
                      {lang === 'ar' ? 'الرجوع إلى لوحة الإدارة' : "Retour à l'Administration"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const active = academicYears.find((y) => y.isCurrent);
                      if (active) handleSelectYear(active.id);
                    }}
                    className="shrink-0 px-3.5 py-1.5 rounded-xl bg-white dark:bg-transparent text-xs font-bold text-[#007AFF] shadow-xs hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                  >
                    Revenir à l’année en cours
                  </button>
                </div>
              </div>
            )}

            {/* Superuser Audit Delegation Metrics Widget */}
            {isSuperAuditor && supervisorStats && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-[#98989D] uppercase tracking-wider">
                      {lang === 'ar' ? 'المدققون الفرعيون النشطون' : 'Sous-Auditeurs Actifs'}
                    </span>
                    <div className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                      {supervisorStats.activeSubAuditors}{' '}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        / {supervisorStats.totalSubAuditors}
                      </span>
                    </div>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-[#5856D6]/15 text-[#5856D6] flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-[#98989D] uppercase tracking-wider">
                      {lang === 'ar' ? 'تم تدقيقها من المدققين الفرعيين' : 'Audités par Sous-Auditeurs'}
                    </span>
                    <div className="text-2xl font-bold text-[#34C759] dark:text-[#30D158] mt-0.5">
                      {supervisorStats.subAuditorsAuditedToday}{' '}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        {lang === 'ar' ? 'اليوم' : "aujourd'hui"}
                      </span>
                    </div>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-[#34C759]/15 text-[#34C759] flex items-center justify-center">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-[#98989D] uppercase tracking-wider">
                      {lang === 'ar' ? 'تدقيقاتي المباشرة' : 'Mes Audits Directs'}
                    </span>
                    <div className="text-2xl font-bold text-[#007AFF] mt-0.5">
                      {supervisorStats.superAuditorAuditedToday}{' '}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        {lang === 'ar' ? 'اليوم' : "aujourd'hui"}
                      </span>
                    </div>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-[#007AFF]/15 text-[#007AFF] flex items-center justify-center">
                    <UserCheck className="w-5 h-5" />
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-[#98989D] uppercase tracking-wider">
                      {lang === 'ar' ? 'الملفات المتبقية في التفويض' : 'File Restante Délégation'}
                    </span>
                    <div className="text-2xl font-bold text-[#FF9500] dark:text-[#FF9F0A] mt-0.5">
                      {supervisorStats.pendingQueueVolume}{' '}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        {lang === 'ar' ? 'قيد الانتظار' : 'en attente'}
                      </span>
                    </div>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-[#FF9500]/15 text-[#FF9500] flex items-center justify-center">
                    <Clock className="w-5 h-5" />
                  </div>
                </div>
              </div>
            )}

            {/* Active Supervision Banner in List Mode */}
            {renderSupervisionBanner()}

            {/* Sub-Auditor Restricted Scope Minimalist Notice right above search bar */}
            {isSubAuditor && (
              <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#5856D6]/10 border border-[#5856D6]/20 text-xs text-[#5856D6] dark:text-[#5E5CE6] w-fit shadow-xs">
                <Shield className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {lang === 'ar' ? (
                    <>
                      سجلك الوطني مقتصر بدقة على نطاقاتك المعينة{' '}
                      <button
                        type="button"
                        onClick={() => setIsProfileOpen(true)}
                        className="font-semibold underline underline-offset-2 hover:text-[#5856D6] dark:hover:text-white transition-colors cursor-pointer"
                      >
                        (عرض الملف الشخصي)
                      </button>
                    </>
                  ) : (
                    <>
                      Votre répertoire national est strictement filtré selon vos périmètres assignés{' '}
                      <button
                        type="button"
                        onClick={() => setIsProfileOpen(true)}
                        className="font-semibold underline underline-offset-2 hover:text-[#5856D6] dark:hover:text-white transition-colors cursor-pointer"
                      >
                        (voir le profil)
                      </button>
                    </>
                  )}
                </span>
              </div>
            )}

            {/* National Directory Filter Header */}
            <div className="shrink-0 flex flex-row items-center gap-3 overflow-x-auto scrollbar-hide w-full p-2.5 sm:px-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
              {/* 1. Search Bar */}
              <div className="relative w-56 sm:w-64 lg:w-72 shrink-0">
                <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500" />
                <input
                  type="text"
                  placeholder={t('searchPlaceholderNational')}
                  value={listSearch}
                  onChange={(e) => {
                    setListSearch(e.target.value);
                    setListPage(1);
                  }}
                  className="w-full h-8 ps-9 pe-3 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-[#007AFF]"
                />
              </div>

              {/* 2. Center Dropdown */}
              <select
                value={listCenterFilter}
                onChange={(e) => {
                  const newCenter = e.target.value;
                  setListCenterFilter(newCenter);
                  setListPage(1);
                  if (supervisorFilter !== 'ALL' && supervisorFilter !== 'MINE' && newCenter !== 'ALL') {
                    const sub = subAuditors.find((s) => String(s.id) === supervisorFilter);
                    const inScope = sub?.auditorScopes?.some((sc) => String(sc.centerId) === newCenter);
                    if (!inScope) {
                      setSupervisorFilter('ALL');
                      const p = new URLSearchParams(searchParams.toString());
                      p.delete('subAuditorId');
                      router.push(`?${p.toString()}`);
                      setToast({
                        id: String(Date.now()),
                        title: lang === 'ar' ? 'استعادة العرض الوطني' : 'Vue Nationale Rétablie',
                        message: lang === 'ar'
                          ? 'تم إلغاء حصر المدقق الفرعي تلقائياً لعرض كافة ملفات المركز المختار.'
                          : 'Filtre sous-auditeur réinitialisé pour afficher les dossiers du centre sélectionné.',
                        type: 'info',
                      });
                    }
                  }
                }}
                className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-[#007AFF] font-medium shrink-0"
              >
                <option value="ALL">{t('allCenters')}</option>
                {centers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {localizeField(c)}
                  </option>
                ))}
              </select>

              {/* 3. Degree Cycle Toggle Group */}
              <div className="shrink-0">
                <IOSSegmentedControl
                  size="sm"
                  options={[
                    { value: 'ALL', label: t('allLevels') },
                    { value: 'L3', label: 'L3' },
                    { value: 'M2', label: 'M2' },
                  ]}
                  value={listLevelFilter}
                  onChange={(val) => {
                    setListLevelFilter(val);
                    setListPage(1);
                  }}
                />
              </div>

              {/* 4. File Status (Completeness) Filter */}
              <div className="shrink-0">
                <IOSSegmentedControl
                  size="sm"
                  options={[
                    { value: 'ALL', label: t('allStatuses') },
                    { value: 'GREEN', label: t('statusComplete') },
                    { value: 'GREY', label: t('statusPartial') },
                    { value: 'RED', label: t('statusIncomplete') },
                  ]}
                  value={listCompletenessFilter}
                  onChange={(val) => {
                    setListCompletenessFilter(val);
                    setListPage(1);
                  }}
                />
              </div>

              {/* 5. Specialty Filter */}
              <select
                value={listSpecialtyFilter}
                onChange={(e) => {
                  setListSpecialtyFilter(e.target.value);
                  setListPage(1);
                }}
                className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-[#007AFF] font-medium shrink-0 max-w-[200px] truncate"
                title={lang === 'ar' ? 'تصفية حسب التخصص' : 'Filtrer par spécialité'}
              >
                <option value="ALL">
                  {lang === 'ar' ? 'جميع التخصصات' : 'Toutes les spécialités'}
                </option>
                {availableSpecialties.map((s) => {
                  const val = s.nameFr || s.code || '';
                  const label = lang === 'ar' ? s.nameAr || s.nameFr || s.code || '' : s.nameFr || s.code || '';
                  return (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  );
                })}
              </select>

              {/* 6. Total Results Counter Badge (Edge aligned) */}
              <div className="ms-auto ml-auto rtl:mr-auto rtl:ml-0 shrink-0 flex items-center gap-2 text-xs text-slate-500 dark:text-[#98989D]">
                <span className="px-3 py-1 rounded-full font-semibold bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF] border border-[#007AFF]/20 whitespace-nowrap">
                  {lang === 'ar'
                    ? `${listTotal} ملف مسجل`
                    : `${listTotal} dossier(s)`}
                </span>
              </div>
            </div>

            {/* Split Workspace: compact student list (left) + selected dossier with all documents (right) */}
            {(() => {
              const visibleStudents = listOnlyCorrected ? listStudents.filter(isCorrectedDossier) : listStudents;
              const sel = listSelectedStudent;
              const selDocs = (sel?.documents || [])
                .filter((d) => d.isCurrent !== false)
                .sort(
                  (a, b) =>
                    (a.documentType?.displayOrder ?? 0) - (b.documentType?.displayOrder ?? 0) ||
                    a.documentTypeId - b.documentTypeId,
                );
              return (
                <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3">
                  {/* LEFT: Compact Student List */}
                  <div className="lg:w-[430px] xl:w-[470px] shrink-0 min-h-[320px] lg:min-h-0 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 overflow-hidden flex flex-col">
                    <div className="flex-1 min-h-0 overflow-y-auto">
                      <table className="w-full text-start text-[11px] border-collapse">
                        <thead className="sticky top-0 z-10">
                          <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-slate-400 uppercase text-[9px] tracking-wider font-semibold">
                            <th className="px-1.5 py-2 text-center whitespace-nowrap">{lang === 'ar' ? 'قرار' : 'Décision'}</th>
                            <th className="px-1.5 py-2 text-center whitespace-nowrap" title={t('colCompleteness')}>{lang === 'ar' ? 'اكتمال' : 'Compl.'}</th>
                            <th className="px-2.5 py-2 text-start whitespace-nowrap">{lang === 'ar' ? 'رقم التسجيل' : 'Matricule'}</th>
                            <th className="px-2.5 py-2 text-start">{t('colStudentName')}</th>
                            <th className="px-2.5 py-2 text-start whitespace-nowrap">{t('colValidation')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/40">
                          {listLoading ? (
                            Array.from({ length: 10 }).map((_, idx) => (
                              <tr key={idx} className="animate-pulse">
                                <td className="px-1.5 py-2.5"><div className="h-4 w-10 mx-auto bg-slate-200 dark:bg-zinc-900 rounded" /></td>
                                <td className="px-1.5 py-2.5"><div className="h-2.5 w-2.5 mx-auto bg-slate-200 dark:bg-zinc-900 rounded-full" /></td>
                                <td className="px-2.5 py-2.5"><div className="h-3 w-20 bg-slate-200 dark:bg-zinc-900 rounded" /></td>
                                <td className="px-2.5 py-2.5"><div className="h-3 w-28 bg-slate-200 dark:bg-zinc-900 rounded" /></td>
                                <td className="px-2.5 py-2.5"><div className="h-3 w-16 bg-slate-200 dark:bg-zinc-900 rounded" /></td>
                              </tr>
                            ))
                          ) : visibleStudents.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-16 text-center text-slate-400">
                                {t('noDossierMatching')}
                              </td>
                            </tr>
                          ) : (
                            visibleStudents.map((st) => {
                              const isSelected = listSelectedId === st.id;
                              return (
                                <tr
                                  key={st.id}
                                  onClick={() => setListSelectedId(st.id)}
                                  onContextMenu={(e) => {
                                    e.preventDefault();
                                    setContextMenu({ x: e.clientX, y: e.clientY, student: st });
                                  }}
                                  className={`cursor-pointer transition-colors ${
                                    isSelected
                                      ? 'bg-[#007AFF]/10 dark:bg-[#0A84FF]/20 shadow-[inset_3px_0_0_#007AFF] rtl:shadow-[inset_-3px_0_0_#007AFF]'
                                      : 'hover:bg-slate-50 dark:hover:bg-zinc-900/40'
                                  }`}
                                >
                                  <td className="px-1.5 py-2 align-middle" onClick={(e) => e.stopPropagation()}>
                                    {(() => {
                                      const isPending = listDecisionPendingId === st.id;
                                      const approveBlocked = listDecisionBlockReason(st, 'APPROVE');
                                      const rejectBlocked = listDecisionBlockReason(st, 'REJECT');
                                      const isValidated = st.validationStatus === 'VALIDATED';
                                      const isRejected = st.validationStatus === 'REJECTED';
                                      return (
                                        <div className="flex items-center justify-center gap-1">
                                          <button
                                            type="button"
                                            disabled={isPending || (Boolean(approveBlocked) && !isValidated)}
                                            onClick={() => handleListApprove(st)}
                                            title={isValidated ? (lang === 'ar' ? 'مصادق عليه' : 'Validé') : approveBlocked || (lang === 'ar' ? 'مصادقة' : 'Valider')}
                                            className={`w-5 h-5 rounded-[4px] border flex items-center justify-center transition-colors ${
                                              isValidated
                                                ? 'bg-[#34C759] border-[#34C759] text-white'
                                                : approveBlocked
                                                ? 'border-slate-300 dark:border-zinc-600 bg-slate-100 dark:bg-zinc-800 cursor-not-allowed'
                                                : 'border-slate-300 dark:border-zinc-600 hover:border-[#34C759] hover:bg-[#34C759]/10 cursor-pointer'
                                            }`}
                                          >
                                            {isPending ? (
                                              <Loader2 className="w-3 h-3 animate-spin text-[#34C759]" />
                                            ) : isValidated ? (
                                              <Check className="w-3.5 h-3.5" strokeWidth={3} />
                                            ) : null}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={isPending || (Boolean(rejectBlocked) && !isRejected)}
                                            onClick={() => openListReject(st)}
                                            title={isRejected ? (lang === 'ar' ? 'مرفوض' : 'Rejeté') : rejectBlocked || (lang === 'ar' ? 'رفض' : 'Rejeter')}
                                            className={`w-5 h-5 rounded-[4px] border flex items-center justify-center transition-colors ${
                                              isRejected
                                                ? 'bg-[#FF3B30] border-[#FF3B30] text-white'
                                                : rejectBlocked
                                                ? 'border-slate-300 dark:border-zinc-600 bg-slate-100 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500 cursor-not-allowed'
                                                : 'border-slate-300 dark:border-zinc-600 text-[#FF3B30] hover:border-[#FF3B30] hover:bg-[#FF3B30]/10 cursor-pointer'
                                            }`}
                                          >
                                            <X className="w-3.5 h-3.5" strokeWidth={3} />
                                          </button>
                                        </div>
                                      );
                                    })()}
                                  </td>
                                  <td className="px-1.5 py-2 text-center align-middle">
                                    <span
                                      title={
                                        st.completenessStatus === 'GREEN'
                                          ? (lang === 'ar' ? 'مكتمل' : 'Complet')
                                          : st.completenessStatus === 'GREY'
                                          ? (lang === 'ar' ? 'جزئي' : 'Partiel')
                                          : (lang === 'ar' ? 'غير مكتمل' : 'Incomplet')
                                      }
                                      className={`inline-block w-2.5 h-2.5 rounded-full ${
                                        st.completenessStatus === 'GREEN'
                                          ? 'bg-[#34C759]'
                                          : st.completenessStatus === 'GREY'
                                          ? 'bg-slate-400 dark:bg-zinc-500'
                                          : 'bg-[#FF3B30]'
                                      }`}
                                    />
                                  </td>
                                  <td className="px-2.5 py-2 font-mono font-medium text-slate-900 dark:text-white whitespace-nowrap align-middle">
                                    <div>{st.matricule}</div>
                                    <div className="mt-0.5"><LevelBadge level={st.level} size="sm" /></div>
                                  </td>
                                  <td className="px-2.5 py-2 align-middle">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-slate-900 dark:text-white leading-tight">
                                        {isRtl ? `${st.lastNameAr || st.lastNameFr} ${st.firstNameAr || st.firstNameFr}` : `${st.lastNameFr} ${st.firstNameFr}`}
                                      </span>
                                      {commentsMap[st.id] && (
                                        <StudentCommentIndicator
                                          content={commentsMap[st.id].content}
                                          updatedAt={commentsMap[st.id].updatedAt}
                                          onClick={() => {
                                            setCommentModalStudent(st);
                                            setIsCommentModalOpen(true);
                                          }}
                                        />
                                      )}
                                    </div>
                                    <div className={`text-[10px] text-slate-500 dark:text-slate-400 leading-tight ${isRtl ? '' : 'font-arabic'}`}>
                                      {isRtl ? `${st.lastNameFr} ${st.firstNameFr}` : `${st.lastNameAr} ${st.firstNameAr}`}
                                    </div>
                                  </td>
                                  <td className="px-2.5 py-2 align-middle">
                                    <ValidationBadge status={st.validationStatus} size="sm" short />
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination Bar */}
                    <div className="shrink-0 flex items-center justify-between px-3 py-2 border-t border-slate-200 dark:border-zinc-800/40 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        {t('recordsTotal', {
                          total: listTotal,
                          page: listPage,
                          totalPages: Math.ceil(listTotal / 30) || 1,
                        })}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={listPage <= 1}
                          onClick={() => setListPage((p) => p - 1)}
                          title={t('previous')}
                          className="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 disabled:opacity-30"
                        >
                          <ChevronLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                        </button>
                        <button
                          type="button"
                          disabled={listPage >= Math.ceil(listTotal / 30)}
                          onClick={() => setListPage((p) => p + 1)}
                          title={t('next')}
                          className="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 disabled:opacity-30"
                        >
                          <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT: Selected Dossier — details + all documents at once */}
                  <div className="flex-1 min-w-0 min-h-[480px] lg:min-h-0 rounded-2xl bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800/40 overflow-hidden flex flex-col">
                    {!listSelectedId ? (
                      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 text-xs gap-2">
                        <FileText className="w-8 h-8 opacity-50" />
                        {lang === 'ar' ? 'اختر طالباً من القائمة لعرض ملفه ووثائقه.' : 'Sélectionnez un étudiant dans la liste pour afficher son dossier et ses documents.'}
                      </div>
                    ) : listSelectedLoading && !sel ? (
                      <div className="flex-1 flex items-center justify-center">
                        <Loader2 className="w-6 h-6 animate-spin text-[#007AFF]" />
                      </div>
                    ) : sel ? (
                      <>
                        {/* Dossier header: info removed from the list */}
                        <div className="shrink-0 p-3 sm:p-4 border-b border-slate-200 dark:border-zinc-800/40 space-y-2.5">
                          <div className="flex items-start justify-between gap-3 flex-wrap">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                                  {sel.lastNameFr} {sel.firstNameFr}
                                </h2>
                                <span className="text-sm text-slate-500 dark:text-[#98989D] font-arabic">
                                  {sel.lastNameAr} {sel.firstNameAr}
                                </span>
                                {listSelectedLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#007AFF]" />}
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap mt-1">
                                <LevelBadge level={sel.level} size="sm" />
                                {sel.isForeign && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                                    {lang === 'ar' ? 'طالب أجنبي' : 'Étranger'}
                                  </span>
                                )}
                                <BacMethodBadge method={sel.bacMethod} size="sm" />
                                <CompletenessBadge status={sel.completenessStatus} size="sm" />
                                <ValidationBadge status={sel.validationStatus} size="sm" />
                                {isCorrectedDossier(sel) && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#5856D6]/15 text-[#5856D6] dark:bg-[#5E5CE6]/25 dark:text-[#5E5CE6] border border-[#5856D6]/30">
                                    <RefreshCw className="w-3 h-3" />
                                    Corrigé (Ré-audit)
                                  </span>
                                )}
                                <AuditorAttributionBadge student={sel} currentUser={user} isSidebarExpanded={!isCollapsed} />
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const p = new URLSearchParams(searchParams.toString());
                                p.set('mode', 'focus');
                                p.set('studentId', String(sel.id));
                                if (selectedYearId) p.set('academicYearId', String(selectedYearId));
                                router.push(`?${p.toString()}`);
                              }}
                              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#007AFF] text-white hover:bg-[#0066CC] text-xs font-semibold transition-all active:scale-95"
                            >
                              <span>{isArchivedMode ? t('consultDossier') : t('auditDossier')}</span>
                              <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-x-4 gap-y-1.5 text-[11px]">
                            <div className="min-w-0">
                              <div className="text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'رقم التسجيل' : 'Matricule'}</div>
                              <div dir="ltr" className="font-mono font-semibold text-slate-900 dark:text-white truncate">{sel.matricule}</div>
                            </div>
                            <div className="min-w-0">
                              <div className="text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'البكالوريا' : 'Bac'}</div>
                              <div dir="ltr" className="font-mono text-slate-900 dark:text-white truncate">{sel.matBac || '—'} · {sel.bacYear || '—'}</div>
                            </div>
                            <div className="min-w-0">
                              <div className="text-slate-500 dark:text-slate-400">NIN</div>
                              <div dir="ltr" className="font-mono text-slate-900 dark:text-white truncate">{sel.nin || '—'}</div>
                            </div>
                            <div className="min-w-0">
                              <div className="text-slate-500 dark:text-slate-400">{t('colBirthDate')}</div>
                              <div dir="ltr" className="font-mono text-slate-900 dark:text-white truncate">{formatBirthDate(sel.dob)}</div>
                            </div>
                            <div className="min-w-0">
                              <div className="text-slate-500 dark:text-slate-400">{t('colCenter')}</div>
                              <div className="font-medium text-slate-900 dark:text-white truncate" title={sel.center?.nameFr}>
                                {sel.center ? (isRtl ? (sel.center.nameAr || sel.center.nameFr) : (sel.center.nameFr || sel.center.nameAr)) : '—'}
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className="text-slate-500 dark:text-slate-400">{t('colSpecialty')}</div>
                              <div className="font-medium text-slate-900 dark:text-white truncate" title={isRtl ? (sel.specialtyAr || sel.specialty) : sel.specialty}>
                                {isRtl ? (sel.specialtyAr || sel.specialty) : sel.specialty}
                              </div>
                            </div>
                          </div>

                          {(sel.rejectionReason || sel.rejectionComment) && (
                            <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-slate-900 dark:text-white flex items-start gap-2">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-300" />
                              <div>
                                <span className="font-bold text-amber-800 dark:text-amber-300">
                                  {lang === 'ar' ? 'الرفض السابق : ' : 'Précédent rejet : '}
                                </span>
                                {formatPrimaryRejectionReason(sel.rejectionReason, sel.rejectionComment, lang)}
                                {!isCustomRejectionReason(sel.rejectionReason) && sel.rejectionComment && (
                                  <span className="italic opacity-80"> — « {sel.rejectionComment} »</span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* All documents displayed at once */}
                        <div className="flex-1 min-h-0 overflow-y-auto p-1.5 bg-slate-50 dark:bg-zinc-950/40">
                          {selDocs.length === 0 ? (
                            <div className="h-full flex items-center justify-center text-center text-xs text-slate-400 p-8">
                              {lang === 'ar' ? 'لا توجد وثائق مرفوعة لهذا الطالب.' : 'Aucun document déposé pour cet étudiant.'}
                            </div>
                          ) : (
                            <div
                              className="grid gap-1.5 h-full"
                              style={{
                                gridTemplateColumns: `repeat(${
                                  selDocs.length <= 1 ? 1 : selDocs.length <= 4 ? 2 : selDocs.length <= 9 ? 3 : 4
                                }, minmax(0, 1fr))`,
                                gridAutoRows: 'minmax(220px, 1fr)',
                              }}
                            >
                              {selDocs.map((doc) => (
                                <button
                                  type="button"
                                  key={doc.id}
                                  onClick={() => {
                                    setPreviewDoc(doc);
                                    setIsPreviewOpen(true);
                                  }}
                                  title={lang === 'ar' ? 'انقر للتكبير' : 'Cliquer pour agrandir'}
                                  className="relative min-h-0 border border-slate-300 dark:border-zinc-700 rounded-[3px] overflow-hidden flex flex-col text-start hover:border-[#007AFF] transition-colors"
                                >
                                  <div className="shrink-0 px-1.5 py-[3px] text-[10px] leading-tight font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-zinc-900 border-b border-slate-200 dark:border-zinc-800 truncate">
                                    {getSlotName(doc.documentType)}
                                    {doc.version > 1 && (
                                      <span className="ms-1 font-mono font-normal text-slate-400">v{doc.version}</span>
                                    )}
                                  </div>
                                  <div className="flex-1 min-h-0 pointer-events-none">
                                    <DocumentViewer
                                      bare
                                      documentUrl={getDocumentStreamUrl(sel.id, doc.id)}
                                      title={doc.originalFilename}
                                      mimeType={doc.mimeType}
                                    />
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </>
                    ) : null}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODE 3: PROCÈS-VERBAUX (PV) & ANALYTICS WIDGETS */}
        {/* ========================================================================= */}
        {activeMode === 'pv' && (
          <div className="flex-1 flex flex-col p-4 sm:p-6 space-y-6 print:p-0 print:space-y-0">
            {/* Archive Banner in PV Mode */}
            {isArchivedMode && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-5 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-indigo-500/15 to-amber-500/15 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs shadow-sm backdrop-blur-md print:hidden">
                <div className="flex items-center gap-3">
                  <span className="p-2 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0">
                    <Lock className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="font-bold text-sm">
                      Mode Archive (Lecture seule) — Consultation des PVs de la campagne {selectedAcademicYear?.label}
                    </p>
                    <p className="text-[11px] opacity-80 mt-0.5">
                      Les procès-verbaux historiques restent imprimables et exportables avec les signatures et mentions d’archives.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {user?.role === Role.CENTRAL_ADMIN && (
                    <button
                      type="button"
                      onClick={() => router.push('/dashboard/admin?tab=years')}
                      className="shrink-0 px-3.5 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold shadow-xs hover:opacity-90 transition-opacity"
                    >
                      {lang === 'ar' ? 'الرجوع إلى لوحة الإدارة' : "Retour à l'Administration"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const active = academicYears.find((y) => y.isCurrent);
                      if (active) handleSelectYear(active.id);
                    }}
                    className="shrink-0 px-3.5 py-1.5 rounded-xl bg-white dark:bg-transparent text-xs font-bold text-[#007AFF] shadow-xs hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                  >
                    Revenir à l’année en cours
                  </button>
                </div>
              </div>
            )}

            {/* Apple Analytics KPI Grid */}
            {statsLoading || !stats ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col justify-between h-[116px] animate-pulse"
                  >
                    <div className="h-3.5 w-24 bg-slate-200 dark:bg-zinc-950 rounded" />
                    <div className="h-8 w-20 bg-slate-200 dark:bg-zinc-950 rounded-lg my-1" />
                    <div className="h-2.5 w-32 bg-slate-200/60 dark:bg-zinc-950 rounded" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
                <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
                  <span className="text-xs text-slate-500 dark:text-[#98989D]">Effectif National</span>
                  <div className="text-3xl font-bold text-slate-900 dark:text-white my-1">
                    {stats?.totalStudents ?? '—'}
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Diplômés enregistrés</span>
                </div>
                <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
                  <span className="text-xs text-[#248A3D] dark:text-[#30D158]">Taux de Complétude</span>
                  <div className="text-3xl font-bold text-[#34C759] dark:text-[#30D158] my-1">
                    {stats?.completionRate ?? 0}%
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {stats?.completeness?.green ?? 0} dossiers complets
                  </span>
                </div>
                <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
                  <span className="text-xs text-[#007AFF] dark:text-[#0A84FF]">Taux de Validation</span>
                  <div className="text-3xl font-bold text-[#007AFF] dark:text-[#0A84FF] my-1">
                    {stats?.validationRate ?? 0}%
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {stats?.validation?.validated ?? 0} diplômes certifiés
                  </span>
                </div>
                <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
                  <span className="text-xs text-[#FF3B30] dark:text-[#FF453A]">En Attente d’Audit</span>
                  <div className="text-3xl font-bold text-[#FF9500] dark:text-[#FF9F0A] my-1">
                    {stats?.validation?.pendingAudit ?? 0}
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Prêts pour vérification</span>
                </div>
              </div>
            )}

            {/* Official Certified PV Generator Card */}
            <div className="p-6 rounded-[28px] bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none space-y-4 print:p-0 print:border-none print:shadow-none print:bg-transparent print:space-y-0">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 print:hidden">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Générateur de Procès-Verbal Officiel des Diplômés (PV Certifié SDED)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#98989D] mt-0.5">
                    Édition du bordereau certifié des étudiants validés pour signature et archivage légal.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                  {user?.role === Role.CENTRAL_ADMIN && (
                    <button
                      type="button"
                      onClick={() => router.push('/dashboard/admin?tab=years')}
                      className="h-10 px-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'لوحة الإدارة' : "Administration"}</span>
                    </button>
                  )}
                  {/* Academic Year Selector for PV */}
                  <select
                    value={selectedYearId || ''}
                    onChange={(e) => handleSelectYear(e.target.value ? Number(e.target.value) : '')}
                    className={`h-10 px-3 rounded-2xl text-xs font-semibold border transition-all ${
                      isArchivedMode
                        ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30 font-bold'
                        : 'bg-slate-100 dark:bg-zinc-950 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700 focus:ring-1 focus:ring-[#007AFF]'
                    }`}
                  >
                    {academicYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        Année : {y.label} {y.isCurrent ? '(En cours)' : '(Archivée)'}
                      </option>
                    ))}
                  </select>

                  <select
                    value={pvCenterId}
                    onChange={(e) => setPvCenterId(e.target.value === 'ALL' ? 'ALL' : e.target.value ? Number(e.target.value) : '')}
                    className="h-10 px-3 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs font-semibold text-slate-900 dark:text-white focus:ring-1 focus:ring-[#007AFF]"
                  >
                    <option value="">{lang === 'ar' ? 'اختيار المركز الجامعي' : 'Sélectionner un Centre Régional'}</option>
                    <option value="ALL" className="font-bold text-[#007AFF]">
                      {isSubAuditor
                        ? lang === 'ar' ? 'جميع مراكز نطاقي' : 'Tous les centres de mon périmètre'
                        : lang === 'ar' ? 'جميع المراكز الجهوية (محضر وطني)' : 'Tous les Centres Régionaux (PV National)'}
                    </option>
                    {pvAllowedCenters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {lang === 'ar' ? (c.nameAr || c.nameFr) : (c.nameFr || c.nameAr)}
                      </option>
                    ))}
                  </select>

                  <IOSSegmentedControl
                    size="sm"
                    options={[
                      { value: 'L3', label: t('levelL3') },
                      { value: 'M2', label: t('levelM2') },
                    ].filter((o) => !isSubAuditor || subAuditorLevels.includes(o.value as DegreeLevel))}
                    value={pvLevel}
                    onChange={(val) => {
                      setPvLevel(val as DegreeLevel);
                      setPvReport(null);
                      // A sub-auditor's center must also be in scope for the new level
                      if (
                        isSubAuditor &&
                        typeof pvCenterId === 'number' &&
                        !(user?.auditorScopes || []).some((s) => s.centerId === pvCenterId && s.level === val)
                      ) {
                        setPvCenterId('');
                      }
                    }}
                  />

                  {/* Dossiers to include in the printed document */}
                  <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60">
                    {([
                      { key: 'VALIDATED', fr: 'Validés', ar: 'المصادق عليها', on: 'bg-[#34C759] text-white border-[#34C759]' },
                      { key: 'REJECTED', fr: 'Rejetés', ar: 'المرفوضة', on: 'bg-[#FF3B30] text-white border-[#FF3B30]' },
                      { key: 'PENDING', fr: 'En attente', ar: 'قيد الانتظار', on: 'bg-[#007AFF] text-white border-[#007AFF]' },
                      { key: 'NOT_READY', fr: 'Non prêts', ar: 'غير جاهزة', on: 'bg-slate-600 text-white border-slate-600' },
                    ] as const).map((opt) => {
                      const checked = pvSections[opt.key];
                      const isLastChecked = checked && Object.values(pvSections).filter(Boolean).length === 1;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          disabled={isLastChecked}
                          title={isLastChecked ? (lang === 'ar' ? 'يجب اختيار فئة واحدة على الأقل' : 'Au moins une catégorie est requise') : undefined}
                          onClick={() => {
                            setPvSections((prev) => ({ ...prev, [opt.key]: !prev[opt.key] }));
                            setPvReport(null);
                          }}
                          className={`h-8 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                            checked
                              ? opt.on
                              : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-zinc-800'
                          } ${isLastChecked ? 'cursor-not-allowed' : ''}`}
                        >
                          {checked ? <Check className="w-3 h-3" strokeWidth={3} /> : <span className="w-3 h-3 rounded-[3px] border border-current opacity-60" />}
                          {lang === 'ar' ? opt.ar : opt.fr}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={pvLoading || !pvCenterId}
                    onClick={handleGeneratePv}
                    className="h-10 px-5 rounded-2xl bg-[#007AFF] text-white text-xs font-semibold shadow-md active:scale-95 transition-all disabled:opacity-40 flex items-center gap-2"
                  >
                    {pvLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="w-4 h-4" />
                    )}
                    <span>{lang === 'ar' ? 'توليد محضر المداولات' : 'Générer le PV'}</span>
                  </button>
                </div>
              </div>

              {/* Rendered Official PV Document */}
              {pvReport && (
                <PrintablePV report={pvReport} role={user?.role} printedBy={user} />
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODE 4: STATISTIQUES DÉMOGRAPHIQUES & PERFORMANCES DES AUDITEURS */}
        {/* ========================================================================= */}
        {activeMode === 'stats' && (
          <div className="flex-1 flex flex-col p-4 sm:p-6 space-y-6">
            {/* Archive Banner in Stats Mode */}
            {isArchivedMode && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-5 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-indigo-500/15 to-amber-500/15 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs shadow-sm backdrop-blur-md">
                <div className="flex items-center gap-3">
                  <span className="p-2 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0">
                    <Lock className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="font-bold text-sm">
                      Mode Archive (Lecture seule) — Consultation des statistiques de la promotion {selectedAcademicYear?.label}
                    </p>
                    <p className="text-[11px] opacity-80 mt-0.5">
                      Indicateurs consolidés pour la session archivée. Les métriques historiques restent figées.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {user?.role === Role.CENTRAL_ADMIN && (
                    <button
                      type="button"
                      onClick={() => router.push('/dashboard/admin?tab=years')}
                      className="shrink-0 px-3.5 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold shadow-xs hover:opacity-90 transition-opacity"
                    >
                      {lang === 'ar' ? 'الرجوع إلى لوحة الإدارة' : "Retour à l'Administration"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const active = academicYears.find((y) => y.isCurrent);
                      if (active) handleSelectYear(active.id);
                    }}
                    className="shrink-0 px-3.5 py-1.5 rounded-xl bg-white dark:bg-transparent text-xs font-bold text-[#007AFF] shadow-xs hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                  >
                    Revenir à l’année en cours
                  </button>
                </div>
              </div>
            )}

            {/* Apple Top Control Panel */}
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase bg-[#007AFF]/15 text-[#007AFF] dark:bg-[#0A84FF]/25 dark:text-[#0A84FF]">
                    Intelligence Décisionnelle SDED
                  </span>
                  <span className="text-xs text-slate-400 dark:text-[#98989D]">•</span>
                  <span className="text-xs text-slate-500 dark:text-[#98989D] font-medium">
                    Promotion {selectedAcademicYear?.label || '2026-2027'}
                  </span>
                </div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Suite Analytique Nationale & Performances
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#98989D]">
                  Données démographiques issues des cohortes importées et suivi en temps réel de la cadence d’audit.
                </p>
              </div>

              {/* Filters & Actions Toolbar */}
              <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
                {/* Regional Center Filter */}
                <div className="flex items-center gap-2 bg-slate-50 dark:bg-black/60 px-3 py-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs">
                  <Building2 className="w-3.5 h-3.5 text-[#007AFF]" />
                  <select
                    value={analyticsCenterFilter}
                    onChange={(e) =>
                      setAnalyticsCenterFilter(e.target.value ? Number(e.target.value) : '')
                    }
                    className="bg-transparent font-medium text-slate-800 dark:text-slate-100 outline-none cursor-pointer text-xs"
                  >
                    <option value="" className="bg-white dark:bg-black">
                      {lang === 'ar' ? 'المستوى الوطني (جميع المراكز الـ 60)' : 'National (Tous les 60 centres)'}
                    </option>
                    {centers.map((c) => (
                      <option key={c.id} value={c.id} className="bg-white dark:bg-black">
                        {c.code} — {lang === 'ar' ? (c.nameAr || c.nameFr) : (c.nameFr || c.nameAr)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Refresh Data Button */}
                <button
                  type="button"
                  onClick={() => loadAnalyticsSuite()}
                  disabled={isAnalyticsLoading}
                  className="px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-all active:scale-95 flex items-center gap-2"
                  title="Actualiser les statistiques"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-[#007AFF] ${isAnalyticsLoading ? 'animate-spin' : ''}`}
                  />
                  <span className="hidden sm:inline">Actualiser</span>
                </button>
              </div>
            </div>

            {/* iOS Cupertino Segmented Sub-Navbar */}
            <div className="flex justify-center sm:justify-start">
              <div className="inline-flex p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 backdrop-blur-xl">
                <button
                  type="button"
                  onClick={() => setAnalyticsSubTab('academic')}
                  className={`flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold transition-all duration-200 select-none ${
                    analyticsSubTab === 'academic'
                      ? 'bg-white dark:bg-transparent text-[#007AFF] shadow-xs border border-slate-200 dark:border-slate-700/60'
                      : 'text-slate-600 dark:text-[#98989D] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Données Académiques & Étudiants</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAnalyticsSubTab('auditor')}
                  className={`flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold transition-all duration-200 select-none ${
                    analyticsSubTab === 'auditor'
                      ? 'bg-white dark:bg-transparent text-[#007AFF] shadow-xs border border-slate-200 dark:border-slate-700/60'
                      : 'text-slate-600 dark:text-[#98989D] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5 text-[#FF9500]" />
                  <span>Productivité & Activité des Auditeurs</span>
                </button>
              </div>
            </div>

            {/* Loader Spinner when fetching */}
            {isAnalyticsLoading && !demographicsData && !auditorPerformanceData && (
              <div className="py-24 text-center">
                <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#007AFF] mb-3" />
                <p className="text-xs font-medium text-slate-500 dark:text-[#98989D]">
                  Calcul des agrégations statistiques nationales…
                </p>
              </div>
            )}

            {/* ========================================================================= */}
            {/* SUB-VIEW 1: DONNÉES ACADÉMIQUES & ÉTUDIANTS */}
            {/* ========================================================================= */}
            {analyticsSubTab === 'academic' && demographicsData && (
              <div className="space-y-6 animate-fadeIn">
                {/* Hero Metric Cards (4 Cards Grid) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Total Students */}
                  <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">Effectif Étudiant</span>
                      <div className="w-8 h-8 rounded-full bg-[#007AFF]/15 text-[#007AFF] flex items-center justify-center">
                        <Users className="w-4 h-4" />
                      </div>
                    </div>
                    <div>
                      <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                        {demographicsData.totalStudents.toLocaleString()}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-0.5">
                        Inscrits dans la promotion
                      </p>
                    </div>
                  </div>

                  {/* Completeness Rate */}
                  <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">Complétude Numérique</span>
                      <div className="w-8 h-8 rounded-full bg-[#34C759]/15 text-[#34C759] flex items-center justify-center">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                    </div>
                    <div>
                      <div className="flex items-baseline gap-2">
                        <p className="text-2xl sm:text-3xl font-extrabold text-[#34C759] dark:text-[#30D158] tracking-tight">
                          {demographicsData.completeness.green.percentage}%
                        </p>
                        <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">Vert</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-0.5">
                        {demographicsData.completeness.green.count.toLocaleString()} dossiers complets
                      </p>
                    </div>
                  </div>

                  {/* Validation Rate */}
                  <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">Validation SDED</span>
                      <div className="w-8 h-8 rounded-full bg-[#AF52DE]/15 text-[#AF52DE] flex items-center justify-center">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                    </div>
                    <div>
                      <div className="flex items-baseline gap-2">
                        <p className="text-2xl sm:text-3xl font-extrabold text-[#AF52DE] dark:text-[#BF5AF2] tracking-tight">
                          {demographicsData.validation.validated.percentage}%
                        </p>
                        <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">Certifiés</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-0.5">
                        {demographicsData.validation.validated.count.toLocaleString()} diplômes approuvés
                      </p>
                    </div>
                  </div>

                  {/* Average Age */}
                  <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">Âge Moyen Promotion</span>
                      <div className="w-8 h-8 rounded-full bg-[#FF9500]/15 text-[#FF9500] flex items-center justify-center">
                        <Clock className="w-4 h-4" />
                      </div>
                    </div>
                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <p className="text-2xl sm:text-3xl font-extrabold text-[#FF9500] tracking-tight">
                          {demographicsData.averageAge}
                        </p>
                        <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">ans</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-0.5">
                        Calculé depuis les dates de naissance
                      </p>
                    </div>
                  </div>
                </div>

                {/* Dossier Workflow Funnel Card */}
                <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                        Entonnoir Global de Traitement des Dossiers
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#98989D]">
                        Progression de la numérisation en centre régional jusqu’à la certification SDED
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#007AFF]">
                      {demographicsData.totalStudents.toLocaleString()} dossiers
                    </span>
                  </div>

                  {/* Funnel Visual Stacked Bar */}
                  <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/70 overflow-hidden flex shadow-inner">
                    <div
                      style={{ width: `${demographicsData.completeness.red.percentage}%` }}
                      className="bg-[#FF3B30] h-full transition-all duration-500"
                      title={`Incomplet (Rouge): ${demographicsData.completeness.red.percentage}%`}
                    />
                    <div
                      style={{ width: `${demographicsData.completeness.grey.percentage}%` }}
                      className="bg-slate-400 dark:bg-slate-500 h-full transition-all duration-500"
                      title={`Partiel (Gris): ${demographicsData.completeness.grey.percentage}%`}
                    />
                    <div
                      style={{ width: `${demographicsData.validation.pendingAudit.percentage}%` }}
                      className="bg-[#007AFF] h-full transition-all duration-500"
                      title={`En attente audit: ${demographicsData.validation.pendingAudit.percentage}%`}
                    />
                    <div
                      style={{ width: `${demographicsData.validation.validated.percentage}%` }}
                      className="bg-[#34C759] h-full transition-all duration-500"
                      title={`Validé SDED: ${demographicsData.validation.validated.percentage}%`}
                    />
                    <div
                      style={{ width: `${demographicsData.validation.rejected.percentage}%` }}
                      className="bg-[#FF9500] h-full transition-all duration-500"
                      title={`Rejeté: ${demographicsData.validation.rejected.percentage}%`}
                    />
                  </div>

                  {/* Funnel Detailed Stat Steps */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2">
                    <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 space-y-1">
                      <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 uppercase">1. Incomplet</span>
                      <p className="text-lg font-bold text-rose-600 dark:text-rose-400">
                        {demographicsData.completeness.red.count.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-[#98989D]">
                        {demographicsData.completeness.red.percentage}% • 0 pièces
                      </p>
                    </div>

                    <div className="p-3 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">2. Partiel</span>
                      <p className="text-lg font-bold text-slate-900 dark:text-white">
                        {demographicsData.completeness.grey.count.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-[#98989D]">
                        {demographicsData.completeness.grey.percentage}% • 1..N pièces
                      </p>
                    </div>

                    <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-1">
                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase">3. Complet (Vert)</span>
                      <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                        {demographicsData.completeness.green.count.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-[#98989D]">
                        {demographicsData.completeness.green.percentage}% • 100% pièces
                      </p>
                    </div>

                    <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/30 space-y-1">
                      <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase">4. File Focus</span>
                      <p className="text-lg font-bold text-blue-600 dark:text-blue-400">
                        {demographicsData.validation.pendingAudit.count.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-[#98989D]">
                        {demographicsData.validation.pendingAudit.percentage}% • Prêt audit
                      </p>
                    </div>

                    <div className="p-3 rounded-2xl bg-purple-500/10 border border-purple-500/30 space-y-1">
                      <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400 uppercase">5. Validé SDED</span>
                      <p className="text-lg font-bold text-purple-600 dark:text-purple-400">
                        {demographicsData.validation.validated.count.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-[#98989D]">
                        {demographicsData.validation.validated.percentage}% • Certifié
                      </p>
                    </div>

                    <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-1">
                      <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase">6. À Corriger</span>
                      <p className="text-lg font-bold text-amber-600 dark:text-amber-400">
                        {demographicsData.validation.rejected.count.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-[#98989D]">
                        {demographicsData.validation.rejected.percentage}% • Non-conforme
                      </p>
                    </div>
                  </div>
                </div>

                {/* 2-Column Grid: Age Pyramid & Bac Triage */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Card A: Age Distribution */}
                  <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                          Distribution par Tranche d’Âge
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-[#98989D]">
                          Pyramide des âges calculée à partir des dates de naissance (DOB)
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#FF9500]/15 text-[#FF9500]">
                        Moy. {demographicsData.averageAge} ans
                      </span>
                    </div>

                    <div className="space-y-3 pt-2">
                      {[
                        { label: 'Moins de 20 ans', data: demographicsData.ageDistribution.under20, color: 'bg-[#007AFF]' },
                        { label: '20 — 25 ans', data: demographicsData.ageDistribution.age20to25, color: 'bg-[#5856D6]' },
                        { label: '26 — 30 ans', data: demographicsData.ageDistribution.age26to30, color: 'bg-[#AF52DE]' },
                        { label: '31 — 40 ans', data: demographicsData.ageDistribution.age31to40, color: 'bg-[#FF9500]' },
                        { label: 'Plus de 40 ans', data: demographicsData.ageDistribution.over40, color: 'bg-[#FF2D55]' },
                        { label: 'Date non renseignée', data: demographicsData.ageDistribution.unknown, color: 'bg-slate-400' },
                      ].map((tier, idx) => (
                        <div key={idx} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-900 dark:text-white">
                              {tier.label}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {tier.data.count.toLocaleString()}
                              </span>
                              <span className="text-slate-500 dark:text-[#98989D] text-[11px]">
                                ({tier.data.percentage}%)
                              </span>
                            </div>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-700/50 overflow-hidden">
                            <div
                              style={{ width: `${Math.max(2, tier.data.percentage)}%` }}
                              className={`h-full rounded-full transition-all duration-500 ${tier.color}`}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Card B: Bac Triage Breakdown */}
                  <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                          Protocoles de Triage du Baccalauréat
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-[#98989D]">
                          Architecture à 3 niveaux (Automatique PROGRES / ONEC / Contrôle Visuel)
                        </p>
                      </div>
                      <ShieldCheck className="w-5 h-5 text-[#007AFF]" />
                    </div>

                    {/* Stacked Triage Proportion Bar */}
                    <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/70 overflow-hidden flex shadow-inner">
                      <div
                        style={{ width: `${demographicsData.bacTriage.progres.percentage}%` }}
                        className="bg-[#34C759] h-full transition-all duration-500"
                        title="PROGRES"
                      />
                      <div
                        style={{ width: `${demographicsData.bacTriage.onec.percentage}%` }}
                        className="bg-[#007AFF] h-full transition-all duration-500"
                        title="ONEC"
                      />
                      <div
                        style={{ width: `${demographicsData.bacTriage.visual.percentage}%` }}
                        className="bg-[#FF9500] h-full transition-all duration-500"
                        title="VISUAL"
                      />
                    </div>

                    {/* Triage Detail Cards */}
                    <div className="space-y-3 pt-1">
                      {/* PROGRES */}
                      <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-start justify-between gap-3">
                        <div className="space-y-0.5 text-start">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#34C759]" />
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {lang === 'ar' ? 'الوضعية 1 • أرضية بروغرس (بكالوريا ≥ 2008)' : 'Situation 1 • PROGRES (Bac ≥ 2008)'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-[#98989D]">
                            {lang === 'ar' ? 'تحقق رقمي آلي عبر القاعدة المركزية لوزارة التعليم العالي' : 'Vérification cryptographique automatique via base centrale MESRS'}
                          </p>
                        </div>
                        <div className="text-end shrink-0">
                          <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                            {demographicsData.bacTriage.progres.count.toLocaleString()}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-[#98989D] font-mono">
                            {demographicsData.bacTriage.progres.percentage}%
                          </p>
                        </div>
                      </div>

                      {/* ONEC */}
                      <div className="p-3.5 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-start justify-between gap-3">
                        <div className="space-y-0.5 text-start">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#007AFF]" />
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {lang === 'ar' ? 'الوضعية 2 • الديوان الوطني ONEC (1992 ≤ بكالوريا ≤ 2007)' : 'Situation 2 • ONEC (1992 ≤ Bac ≤ 2007)'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-[#98989D]">
                            {lang === 'ar' ? 'مطابقة آلية على أرشيفات الديوان الوطني للامتحانات والمسابقات' : 'Rapprochement automatique sur archives Excel certifiées de l’ONEC'}
                          </p>
                        </div>
                        <div className="text-end shrink-0">
                          <p className="text-sm font-bold text-blue-600 dark:text-blue-400 font-mono">
                            {demographicsData.bacTriage.onec.count.toLocaleString()}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-[#98989D] font-mono">
                            {demographicsData.bacTriage.onec.percentage}%
                          </p>
                        </div>
                      </div>

                      {/* VISUAL */}
                      <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start justify-between gap-3">
                        <div className="space-y-0.5 text-start">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#FF9500]" />
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {lang === 'ar' ? 'الوضعية 3 • مراقبة بصرية (بكالوريا < 1992 أو استثنائي)' : 'Situation 3 • CONTRÔLE VISUEL (Bac < 1992 ou Hors-liste)'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-[#98989D]">
                            {lang === 'ar' ? 'فحص بصري إلزامي للختم البارز وتوقيع مدير ديوان البكالوريا' : 'Examen visuel obligatoire du timbre sec et cachet de l’Office du Bac'}
                          </p>
                        </div>
                        <div className="text-end shrink-0">
                          <p className="text-sm font-bold text-amber-600 dark:text-amber-400 font-mono">
                            {demographicsData.bacTriage.visual.count.toLocaleString()}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-[#98989D] font-mono">
                            {demographicsData.bacTriage.visual.percentage}%
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card C: Regional Centers Leaderboard (60 Centers) */}
                <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none space-y-4">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                        Classement & Performance des Centres Régionaux ({demographicsData.regionalCenters.length})
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#98989D]">
                        Taux de numérisation complète et avancement des audits par centre
                      </p>
                    </div>

                    {/* Search in Centers */}
                    <div className="relative w-full sm:w-64">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Rechercher un centre…"
                        value={analyticsCenterSearch}
                        onChange={(e) => setAnalyticsCenterSearch(e.target.value)}
                        className="w-full h-8 pl-8 pr-3 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white outline-none focus:ring-1 focus:ring-[#007AFF]"
                      />
                    </div>
                  </div>

                  {/* Centers Table */}
                  <div className="w-full overflow-x-auto max-h-96 overflow-y-auto rounded-2xl border border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                    <table className="w-full text-start text-xs border-collapse">
                      <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-black/60 text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider border-b border-slate-200 dark:border-zinc-800/40">
                        <tr>
                          <th className="px-4 py-3 text-center">{t('rankCol')}</th>
                          <th className="px-4 py-3">{t('colCenterRegional')}</th>
                          <th className="px-4 py-3 text-end">{t('studentHeadcount')}</th>
                          <th className="px-4 py-3 text-end">{t('kpiCompleteDossiers')}</th>
                          <th className="px-4 py-3 text-end">{t('sdedValidation')}</th>
                          <th className="px-4 py-3 text-end">{t('statusRed')}</th>
                          <th className="px-4 py-3 text-end">{t('kpiPendingAudit')}</th>
                          <th className="px-5 py-3 text-end">{t('advancementCol')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/40 dark:divide-zinc-800/40 bg-transparent dark:bg-transparent">
                        {demographicsData.regionalCenters
                          .filter((c) => {
                            if (!analyticsCenterSearch) return true;
                            const query = analyticsCenterSearch.toLowerCase();
                            return (
                              c.nameFr.toLowerCase().includes(query) ||
                              c.code.toLowerCase().includes(query) ||
                              (c.nameAr && c.nameAr.includes(query))
                            );
                          })
                          .map((c, idx) => (
                            <tr
                              key={c.centerId}
                              className="hover:bg-slate-50 dark:hover:bg-zinc-900/40 transition-colors"
                            >
                              <td className="px-4 py-2.5 text-center font-bold text-slate-400 dark:text-slate-500">
                                #{idx + 1}
                              </td>
                              <td className="px-4 py-2.5">
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {isRtl ? (c.nameAr || c.nameFr) : (c.nameFr || c.nameAr)}
                                </div>
                                <div className={`text-[10px] text-slate-500 dark:text-[#98989D] ${isRtl ? '' : 'font-arabic'}`}>
                                  {isRtl ? c.nameFr : c.nameAr} • <span className="font-mono">{c.code}</span>
                                </div>
                              </td>
                              <td className="px-4 py-2.5 text-end font-bold text-slate-900 dark:text-white">
                                {c.totalStudents.toLocaleString()}
                              </td>
                              <td className="px-4 py-2.5 text-end font-semibold text-emerald-600 dark:text-emerald-400">
                                {c.greenCount}
                              </td>
                              <td className="px-4 py-2.5 text-end font-semibold text-[#AF52DE] dark:text-[#BF5AF2]">
                                {c.validatedCount}
                              </td>
                              <td className="px-4 py-2.5 text-end font-semibold text-amber-600 dark:text-amber-400">
                                {c.rejectedCount}
                              </td>
                              <td className="px-4 py-2.5 text-end font-semibold text-[#007AFF]">
                                {c.pendingCount}
                              </td>
                              <td className="px-5 py-2.5 text-end">
                                <div className="flex items-center justify-end gap-2">
                                  <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                    <div
                                      style={{ width: `${c.completionRate}%` }}
                                      className={`h-full rounded-full ${
                                        c.completionRate === 100
                                          ? 'bg-[#34C759]'
                                          : c.completionRate > 50
                                          ? 'bg-[#007AFF]'
                                          : 'bg-[#FF9500]'
                                      }`}
                                    />
                                  </div>
                                  <span className="font-mono font-bold text-[11px] text-slate-900 dark:text-white w-10 text-end">
                                    {c.completionRate}%
                                  </span>
                                </div>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ========================================================================= */}
            {/* SUB-VIEW 2: PRODUCTIVITÉ & ACTIVITÉ DES AUDITEURS */}
            {/* ========================================================================= */}
            {analyticsSubTab === 'auditor' && auditorPerformanceData && (
              <div className="space-y-6 animate-fadeIn">
                {/* Dual-View Scope & Timeframe Toolbar */}
                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-4 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40">
                  <div className="flex flex-wrap items-center gap-3">
                    {!isSubAuditor && (
                      <>
                        <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">Vue d’analyse :</span>
                        <StatsScopeToggle
                          scope={analyticsScope}
                          onChange={handleScopeChange}
                          disabled={isAnalyticsLoading}
                        />
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">Période :</span>
                      <div className="inline-flex p-0.5 rounded-xl bg-slate-200/80 dark:bg-zinc-950 border border-slate-200 dark:border-slate-700/80 text-xs">
                        {[
                          { label: '7 jours', val: 7 },
                          { label: '30 jours', val: 30 },
                          { label: '90 jours', val: 90 },
                        ].map((tf) => (
                          <button
                            key={tf.val}
                            type="button"
                            onClick={() => setAnalyticsTimeframe(tf.val)}
                            className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                              analyticsTimeframe === tf.val
                                ? 'bg-white dark:bg-transparent text-[#007AFF] shadow-xs'
                                : 'text-slate-600 dark:text-[#98989D] hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {tf.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-900/80 border border-slate-200/60 dark:border-zinc-800 text-xs font-medium text-slate-600 dark:text-[#98989D]">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {auditorPerformanceData.totalAudited.toLocaleString()}
                      </span>{' '}
                      décisions {analyticsScope === 'personal' ? 'personnelles' : "d’équipe"}
                    </div>
                  </div>
                </div>

                {/* Hero Auditor KPI Cards (4 Cards Grid) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Total Audits */}
                  <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">
                        {analyticsScope === 'personal' ? 'Mes Dossiers Évalués' : 'Dossiers Évalués (Équipe)'}
                      </span>
                      <div className="w-8 h-8 rounded-full bg-[#5856D6]/15 text-[#5856D6] flex items-center justify-center">
                        <Award className="w-4 h-4" />
                      </div>
                    </div>
                    <div>
                      <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                        {auditorPerformanceData.totalAudited.toLocaleString()}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-0.5">
                        {analyticsScope === 'personal' ? 'Vos décisions prises sur la période' : "Décisions de l’équipe sur la période"}
                      </p>
                    </div>
                  </div>

                  {/* Approval Rate */}
                  <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">
                        {analyticsScope === 'personal' ? "Mon Taux d’Approbation" : "Taux d’Approbation Équipe"}
                      </span>
                      <div className="w-8 h-8 rounded-full bg-[#34C759]/15 text-[#34C759] flex items-center justify-center">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                    </div>
                    <div>
                      <div className="flex items-baseline gap-2">
                        <p className="text-2xl sm:text-3xl font-extrabold text-[#34C759] dark:text-[#30D158] tracking-tight">
                          {auditorPerformanceData.approvalRate}%
                        </p>
                        <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">Validés</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-0.5">
                        {auditorPerformanceData.totalApproved.toLocaleString()} dossiers certifiés {analyticsScope === 'personal' ? 'par vous' : 'au total'}
                      </p>
                    </div>
                  </div>

                  {/* Rejection Rate */}
                  <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">
                        {analyticsScope === 'personal' ? 'Mon Taux de Rejet' : 'Taux de Rejet Équipe'}
                      </span>
                      <div className="w-8 h-8 rounded-full bg-[#FF3B30]/15 text-[#FF3B30] flex items-center justify-center">
                        <AlertTriangle className="w-4 h-4" />
                      </div>
                    </div>
                    <div>
                      <div className="flex items-baseline gap-2">
                        <p className="text-2xl sm:text-3xl font-extrabold text-[#FF3B30] tracking-tight">
                          {auditorPerformanceData.rejectionRate}%
                        </p>
                        <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">Rejetés</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-0.5">
                        {auditorPerformanceData.totalRejected.toLocaleString()} dossiers en révision {analyticsScope === 'personal' ? 'par vous' : 'au total'}
                      </p>
                    </div>
                  </div>

                  {/* Turnaround Time */}
                  <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">
                        {analyticsScope === 'personal' ? "Mon Délai Moyen d’Audit" : "Délai Moyen d’Audit Équipe"}
                      </span>
                      <div className="w-8 h-8 rounded-full bg-[#007AFF]/15 text-[#007AFF] flex items-center justify-center">
                        <Activity className="w-4 h-4" />
                      </div>
                    </div>
                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <p className="text-2xl sm:text-3xl font-extrabold text-[#007AFF] tracking-tight">
                          ~{auditorPerformanceData.averageTurnaroundMinutes}
                        </p>
                        <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">min</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-0.5">
                        {analyticsScope === 'personal' ? 'Votre temps moyen de traitement par dossier' : 'Temps moyen de traitement par dossier (équipe)'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Daily Audit Velocity Chart */}
                <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                        {analyticsScope === 'personal'
                          ? 'Cadence Quotidienne & Vélocité Personnelle'
                          : 'Cadence Quotidienne & Vélocité d’Équipe'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#98989D]">
                        {analyticsScope === 'personal'
                          ? `Nombre de dossiers que vous avez validés (vert) et rejetés (rouge) par jour sur les ${auditorPerformanceData.timeframeDays} derniers jours`
                          : `Nombre de dossiers validés (vert) et rejetés (rouge) par l'équipe par jour sur les ${auditorPerformanceData.timeframeDays} derniers jours`}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-semibold flex-wrap">
                      {(() => {
                        const maxVal = Math.max(1, ...auditorPerformanceData.dailyVelocity.map((d) => d.total));
                        return (
                          <div className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800/60 text-slate-600 dark:text-zinc-300 font-mono text-[11px]">
                            Pic : <span className="font-bold text-slate-900 dark:text-white">{maxVal}</span> dossiers/j
                          </div>
                        );
                      })()}
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#34C759]" />
                        <span className="text-slate-900 dark:text-white">Validations SDED</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#FF3B30]" />
                        <span className="text-slate-900 dark:text-white">Rejets pour non-conformité</span>
                      </div>
                    </div>
                  </div>

                  {/* Visual CSS Bar Chart */}
                  {(() => {
                    const maxVal = Math.max(
                      1,
                      ...auditorPerformanceData.dailyVelocity.map((d) => d.total),
                    );

                    return (
                      <div className="pt-4">
                        <div className="h-44 flex items-end gap-1.5 border-b border-slate-200 dark:border-zinc-800/40 pb-2">
                          {auditorPerformanceData.dailyVelocity.map((day, idx) => {
                            const valHeight = (day.validated / maxVal) * 100;
                            const rejHeight = (day.rejected / maxVal) * 100;

                            return (
                              <div
                                key={day.date}
                                className="flex-1 flex flex-col justify-end items-center h-full group relative cursor-pointer"
                              >
                                {/* Tooltip */}
                                <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:flex flex-col items-center z-20 pointer-events-none">
                                  <div className="p-2 rounded-xl bg-slate-900/95 dark:bg-white/95 text-white dark:text-slate-900 text-[10px] font-semibold whitespace-nowrap shadow-lg border border-slate-700/80 dark:border-slate-300/80">
                                    <p className="font-bold">{day.dayLabel}</p>
                                    <p className="text-[#30D158] dark:text-[#248A3D]">Validés : {day.validated}</p>
                                    <p className="text-[#FF453A] dark:text-[#D70015]">Rejetés : {day.rejected}</p>
                                    <p className="text-slate-300 dark:text-slate-600">Total : {day.total}</p>
                                  </div>
                                </div>

                                {/* Stacked Bar */}
                                <div className="w-full max-w-[14px] h-full flex flex-col justify-end rounded-t overflow-hidden">
                                  {day.rejected > 0 && (
                                    <div
                                      style={{ height: `${rejHeight}%` }}
                                      className="w-full bg-[#FF3B30] min-h-[3px] transition-all group-hover:brightness-110"
                                    />
                                  )}
                                  {day.validated > 0 && (
                                    <div
                                      style={{ height: `${valHeight}%` }}
                                      className="w-full bg-[#34C759] min-h-[3px] transition-all group-hover:brightness-110"
                                    />
                                  )}
                                  {day.total === 0 && (
                                    <div className="w-full h-1 bg-slate-200 dark:bg-zinc-800 rounded-t" />
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* X-Axis Sampling Labels */}
                        <div className="flex justify-between items-center text-[10px] text-slate-500 dark:text-[#98989D] pt-2">
                          <span>
                            {auditorPerformanceData.dailyVelocity[0]?.dayLabel || 'Début'}
                          </span>
                          <span>
                            {auditorPerformanceData.dailyVelocity[
                              Math.floor(auditorPerformanceData.dailyVelocity.length / 2)
                            ]?.dayLabel || 'Milieu'}
                          </span>
                          <span>
                            Aujourd’hui (
                            {auditorPerformanceData.dailyVelocity[
                              auditorPerformanceData.dailyVelocity.length - 1
                            ]?.dayLabel || ''}
                            )
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* 2-Column Grid: Rejection Motifs & Auditor Leaderboard */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Card A: Frequent Rejection Motifs */}
                  <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                          {analyticsScope === 'personal'
                            ? 'Vos Motifs de Rejet les Plus Fréquents'
                            : 'Motifs de Rejet les Plus Fréquents (Équipe)'}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-[#98989D]">
                          {analyticsScope === 'personal'
                            ? 'Analyse des non-conformités que vous avez relevées'
                            : 'Analyse des non-conformités relevées lors des audits express par l’équipe'}
                        </p>
                      </div>
                      <AlertTriangle className="w-5 h-5 text-[#FF9500]" />
                    </div>

                    <div className="space-y-3 pt-1">
                      {auditorPerformanceData.rejectionReasonsBreakdown.map((r) => (
                        <div key={r.code} className="space-y-1">
                          <div className="flex items-start justify-between text-xs gap-2">
                            <div>
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {r.labelFr}
                              </span>
                              <p className="text-[10px] text-slate-500 dark:text-[#98989D] font-arabic" dir="rtl">
                                {r.labelAr}
                              </p>
                            </div>
                            <div className="text-end shrink-0">
                              <span className="font-bold text-[#FF3B30] font-mono">{r.count}</span>
                              <span className="text-[11px] text-slate-500 dark:text-[#98989D] ms-1 font-mono">
                                ({r.percentage}%)
                              </span>
                            </div>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-700/50 overflow-hidden">
                            <div
                              style={{ width: `${Math.max(2, r.percentage)}%` }}
                              className="h-full rounded-full bg-[#FF9500]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Card B: Auditors Leaderboard */}
                  <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                          {t('auditorProductivity')}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-[#98989D]">
                          {t('auditorProductivityDesc')}
                        </p>
                      </div>
                      <Award className="w-5 h-5 text-[#007AFF]" />
                    </div>

                    <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                      <table className="w-full text-start text-xs border-collapse">
                        <thead className="bg-slate-50 dark:bg-black/60 text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider border-b border-slate-200 dark:border-zinc-800/40">
                          <tr>
                            <th className="px-4 py-2.5 text-start">{t('auditorCol')}</th>
                            <th className="px-3 py-2.5 text-end">{t('evaluatedCol')}</th>
                            <th className="px-3 py-2.5 text-end">{t('validatedCol')}</th>
                            <th className="px-3 py-2.5 text-end">{t('rejectedCol')}</th>
                            <th className="px-4 py-2.5 text-end">{t('approvalRateCol')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/40 dark:divide-zinc-800/40 bg-transparent dark:bg-transparent">
                          {auditorPerformanceData.auditorsLeaderboard.map((aud) => {
                            const isCurrentAuditor = aud.isCurrentUser || aud.auditorId === user?.id;
                            return (
                              <tr
                                key={aud.auditorId}
                                className={`transition-colors ${
                                  isCurrentAuditor
                                    ? 'bg-[#007AFF]/10 dark:bg-[#007AFF]/15 font-semibold'
                                    : 'hover:bg-slate-50 dark:hover:bg-zinc-900/40'
                                }`}
                              >
                                <td className="px-4 py-2.5 text-start">
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-7 h-7 rounded-full bg-[#007AFF] text-white flex items-center justify-center font-bold text-[11px] shrink-0">
                                      {aud.fullName.charAt(0)}
                                    </div>
                                    <div>
                                      <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                                        <span>{aud.fullName}</span>
                                        {isCurrentAuditor && (
                                          <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-[#007AFF]/20 text-[#007AFF] dark:text-[#0A84FF]">
                                            Vous
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[10px] text-slate-500 dark:text-[#98989D] font-mono">
                                        @{aud.username}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 text-end font-bold text-slate-900 dark:text-white">
                                  {aud.totalAudits}
                                </td>
                                <td className="px-3 py-2.5 text-end font-semibold text-emerald-600 dark:text-emerald-400">
                                  {aud.approvedCount}
                                </td>
                                <td className="px-3 py-2.5 text-end font-semibold text-rose-600 dark:text-rose-400">
                                  {aud.rejectedCount}
                                </td>
                                <td className="px-4 py-2.5 text-end">
                                  <span className="font-mono font-bold text-[#007AFF]">
                                    {aud.approvalRate}%
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Card C: Recent Audit Logs Timeline */}
                <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                        {analyticsScope === 'personal'
                          ? 'Votre Journal d’Activité Récent'
                          : 'Journal d’Activité Récent de l’Équipe'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#98989D]">
                        {analyticsScope === 'personal'
                          ? 'Historique horodaté de vos dernières décisions d’audit'
                          : 'Historique horodaté des 20 dernières décisions prises par les auditeurs'}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-slate-500 dark:text-[#98989D]">{t('realTimeBadge')}</span>
                  </div>

                  <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                    <table className="w-full text-start text-xs border-collapse">
                      <thead className="bg-slate-50 dark:bg-black/60 text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider border-b border-slate-200 dark:border-zinc-800/40">
                        <tr>
                          <th className="px-4 py-2.5 text-start">{t('dateTimeCol')}</th>
                          <th className="px-4 py-2.5 text-start">{t('colMatriculeShort')}</th>
                          <th className="px-4 py-2.5 text-start">{t('studentCol')}</th>
                          <th className="px-4 py-2.5 text-start">{t('colCenterRegional')}</th>
                          <th className="px-3 py-2.5 text-center">{t('colNiveau')}</th>
                          <th className="px-3 py-2.5 text-center">{t('decisionCol')}</th>
                          <th className="px-4 py-2.5 text-start">{t('auditorCol')}</th>
                          <th className="px-4 py-2.5 text-start">{t('reasonCommentCol')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/40 dark:divide-zinc-800/40 bg-transparent dark:bg-transparent font-mono text-[11px]">
                        {auditorPerformanceData.recentAuditHistory.map((item) => (
                          <tr
                            key={item.id}
                            className="hover:bg-slate-50 dark:hover:bg-zinc-900/40 transition-colors"
                          >
                            <td className="px-4 py-2.5 text-slate-500 dark:text-[#98989D] whitespace-nowrap text-start">
                              {item.auditedAt
                                ? new Date(item.auditedAt).toLocaleString('fr-FR', {
                                    day: '2-digit',
                                    month: '2-digit',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : '—'}
                            </td>
                            <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white text-start">
                              {item.matricule}
                            </td>
                            <td className="px-4 py-2.5 font-sans font-medium text-slate-900 dark:text-white whitespace-nowrap text-start">
                              {item.studentName}
                            </td>
                            <td className="px-4 py-2.5 font-sans text-slate-500 dark:text-[#98989D] whitespace-nowrap text-start">
                              {item.centerName}
                            </td>
                            <td className="px-3 py-2.5 text-center font-sans">
                              <LevelBadge level={item.level} size="sm" />
                            </td>
                            <td className="px-3 py-2.5 text-center font-sans">
                              {item.decision === 'APPROVE' ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                                  <Check className="w-3 h-3" />
                                  <span>{t('statusValidated')}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25">
                                  <X className="w-3 h-3" />
                                  <span>{t('statusRejected')}</span>
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 font-sans font-medium text-slate-900 dark:text-white whitespace-nowrap text-start">
                              {item.auditorName}
                            </td>
                            <td className="px-4 py-2.5 font-sans text-[11px] text-slate-500 dark:text-[#98989D] max-w-md truncate text-start" title={item.rejectionComment || item.rejectionReason || ''}>
                              {formatPrimaryRejectionReason(item.rejectionReason, item.rejectionComment, lang) || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODE 5: GESTION DES SOUS-AUDITEURS */}
        {/* ========================================================================= */}
        {activeMode === 'subauditors' && canManageSubAuditors && (
          <div className="flex-1 flex flex-col p-4 sm:p-6 space-y-6">
            {/* Header with Title and Create Action */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[#5856D6]/15 text-[#5856D6] dark:bg-[#5E5CE6]/25 dark:text-[#5E5CE6] flex items-center justify-center shrink-0">
                  <Users className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                    {lang === 'ar' ? 'لوحة إدارة وتوجيه المدققين الفرعيين' : 'Console de Gestion des Sous-Auditeurs'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-[#98989D]">
                    {lang === 'ar'
                      ? 'الإشراف التسلسلي، تفويض النطاقات الإقليمية ومراقبة صلاحيات الوصول'
                      : "Supervision hiérarchique, délégation de périmètres régionaux et contrôle d'accès"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={loadSubAuditorsData}
                  disabled={subAuditorsLoading}
                  className="px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-all active:scale-95 flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${subAuditorsLoading ? 'animate-spin' : ''}`} />
                  <span>{lang === 'ar' ? 'تحديث' : 'Actualiser'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreateSubAuditorModalOpen(true)}
                  className="flex-1 sm:flex-initial px-4 py-2 rounded-2xl bg-[#5856D6] hover:bg-[#4B48C5] text-white text-xs font-semibold shadow-sm transition-all active:scale-95 flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'مدقق فرعي جديد' : 'Nouveau Sous-Auditeur'}</span>
                </button>
              </div>
            </div>

            {/* Supervisor Metric Widgets */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col justify-between space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">
                    {lang === 'ar' ? 'حسابات المدققين الفرعيين' : 'Comptes Sous-Auditeurs'}
                  </span>
                  <div className="w-8 h-8 rounded-full bg-[#5856D6]/15 text-[#5856D6] flex items-center justify-center">
                    <Users className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="flex items-baseline gap-2">
                    <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                      {supervisorStats?.totalSubAuditors ?? subAuditors.length}
                    </p>
                    <span className="text-xs font-semibold text-[#34C759]">
                      ({supervisorStats?.activeSubAuditors ?? subAuditors.filter((s) => s.isActive).length} {lang === 'ar' ? 'نشط' : 'actifs'})
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-0.5">
                    {lang === 'ar' ? 'مشغلون مفوضون معينون' : 'Opérateurs délégués assignés'}
                  </p>
                </div>
              </div>

              <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col justify-between space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">
                    {lang === 'ar' ? 'تم تدقيقها من المدققين الفرعيين' : 'Audités par Sous-Auditeurs'}
                  </span>
                  <div className="w-8 h-8 rounded-full bg-[#34C759]/15 text-[#34C759] flex items-center justify-center">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <p className="text-2xl sm:text-3xl font-extrabold text-[#34C759] dark:text-[#30D158] tracking-tight">
                    {supervisorStats?.subAuditorsAuditedToday ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-0.5">
                    {lang === 'ar' ? 'الملفات المعالجة اليوم عبر التفويض' : "Dossiers traités aujourd'hui en délégation"}
                  </p>
                </div>
              </div>

              <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col justify-between space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">
                    {lang === 'ar' ? 'تدقيقاتي الشخصية' : 'Mes Audits Personnels'}
                  </span>
                  <div className="w-8 h-8 rounded-full bg-[#007AFF]/15 text-[#007AFF] flex items-center justify-center">
                    <UserCheck className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <p className="text-2xl sm:text-3xl font-extrabold text-[#007AFF] tracking-tight">
                    {supervisorStats?.superAuditorAuditedToday ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-0.5">
                    {lang === 'ar' ? 'الملفات المصادق عليها اليوم مباشرة' : "Dossiers certifiés directement aujourd'hui"}
                  </p>
                </div>
              </div>

              <div className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col justify-between space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">
                    {lang === 'ar' ? 'الملفات المتبقية في التفويض' : 'File Restante Délégation'}
                  </span>
                  <div className="w-8 h-8 rounded-full bg-[#FF9500]/15 text-[#FF9500] flex items-center justify-center">
                    <Clock className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <p className="text-2xl sm:text-3xl font-extrabold text-[#FF9500] dark:text-[#FF9F0A] tracking-tight">
                    {supervisorStats?.pendingQueueVolume ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-[#98989D] mt-0.5">
                    {lang === 'ar' ? 'ملفات في قائمة الانتظار ضمن النطاقات' : 'Dossiers en attente dans les périmètres'}
                  </p>
                </div>
              </div>
            </div>

            {/* Sub-Auditors Interactive Directory Table */}
            <div className="rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none overflow-hidden flex flex-col">
              <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-zinc-800/40 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    {t('subAuditorsDirectory')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#98989D]">
                    {t('subAuditorsConfigured', { count: subAuditors.length })}
                  </p>
                </div>
              </div>

              <div className="w-full overflow-x-auto">
                <table className="w-full text-start text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50 dark:bg-black/60 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-semibold">
                      <th className="px-5 py-3.5 text-start">{t('subAuditorCol')}</th>
                      <th className="px-5 py-3.5 text-start">{t('assignedRegionalScopes')}</th>
                      <th className="px-4 py-3.5 text-center">{t('evaluateTotal')}</th>
                      <th className="px-4 py-3.5 text-center">{t('today')}</th>
                      <th className="px-4 py-3.5 text-center">{t('pendingQueue')}</th>
                      <th className="px-4 py-3.5 text-center">{t('colStatus')}</th>
                      <th className="px-5 py-3.5 text-end">{t('colActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/40 dark:divide-zinc-800/40 bg-transparent dark:bg-transparent">
                    {subAuditorsLoading ? (
                      <tr>
                        <td colSpan={7} className="py-16 text-center text-slate-500 dark:text-[#98989D]">
                          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#5856D6]" />
                          {t('loadingSubAuditors')}
                        </td>
                      </tr>
                    ) : subAuditors.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-16 text-center text-slate-500 dark:text-[#98989D]">
                          <Users className="w-8 h-8 mx-auto mb-2 opacity-40 text-[#5856D6]" />
                          <p className="font-semibold text-sm text-slate-900 dark:text-white">
                            {t('noSubAuditorFound')}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-[#98989D] mt-1">
                            {t('createSubAuditorPrompt')}
                          </p>
                          <button
                            type="button"
                            onClick={() => setIsCreateSubAuditorModalOpen(true)}
                            className="mt-3 px-4 py-1.5 rounded-xl bg-[#5856D6] text-white font-semibold text-xs active:scale-95"
                          >
                            {t('createAccountBtn')}
                          </button>
                        </td>
                      </tr>
                    ) : (
                      subAuditors.map((sa) => (
                        <tr key={sa.id} className="hover:bg-slate-50 dark:hover:bg-zinc-900/40 transition-colors">
                          <td className="px-5 py-3.5 text-start">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-2xl bg-[#5856D6]/15 text-[#5856D6] dark:bg-[#5E5CE6]/25 dark:text-[#5E5CE6] flex items-center justify-center font-bold text-xs shrink-0">
                                {sa.fullName.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 dark:text-white truncate">
                                  {sa.fullName}
                                </div>
                                <div className="text-[11px] font-mono text-[#5856D6] dark:text-[#5E5CE6]">
                                  @{sa.username}
                                </div>
                                {sa.email && (
                                  <div className="text-[10px] text-slate-500 dark:text-[#98989D] truncate">
                                    {sa.email}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="px-5 py-3.5 text-start">
                            <div className="flex flex-wrap gap-1.5 max-w-md">
                              {sa.auditorScopes.length === 0 ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/25">
                                  <AlertCircle className="w-3 h-3" />
                                  <span>{t('noScopeIsolated')}</span>
                                </span>
                              ) : (
                                sa.auditorScopes.map((scope) => (
                                  <span
                                    key={scope.id}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-xl text-[10.5px] font-medium border shadow-2xs ${
                                      scope.level === 'L3'
                                        ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30'
                                        : 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/30'
                                    }`}
                                  >
                                    <Building2 className="w-3 h-3 opacity-70" />
                                    <span className="font-semibold">{scope.center ? localizeField(scope.center) : (lang === 'ar' ? `مركز #${scope.centerId}` : `Centre #${scope.centerId}`)}</span>
                                    <span className="text-[9.5px] font-bold uppercase opacity-85 px-1 py-0.2 rounded bg-black/5 dark:bg-white/10">
                                      {scope.level}
                                    </span>
                                  </span>
                                ))
                              )}
                            </div>
                          </td>

                          <td className="px-4 py-3.5 text-center font-bold text-sm text-slate-900 dark:text-white">
                            {sa.totalAudited}
                          </td>

                          <td className="px-4 py-3.5 text-center font-semibold text-xs text-emerald-600 dark:text-emerald-400">
                            +{sa.auditedToday ?? 0}
                          </td>

                          <td className="px-4 py-3.5 text-center">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                                (sa.pendingInScope ?? 0) > 0
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
                                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                              }`}
                            >
                              {sa.pendingInScope ?? 0}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleSubAuditorStatus(sa)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all active:scale-95 ${
                                sa.isActive
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-[#98989D] border border-slate-200 dark:border-slate-700 hover:bg-slate-200'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  sa.isActive ? 'bg-[#34C759] animate-pulse' : 'bg-slate-400'
                                }`}
                              />
                              <span>{sa.isActive ? t('active') : t('suspended')}</span>
                            </button>
                          </td>

                          <td className="px-5 py-3.5 text-end">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setTrackingSubAuditorId(sa.id)}
                                title={lang === 'ar' ? 'المتابعة المفصلة' : 'Suivi détaillé'}
                                className="px-2.5 py-1.5 rounded-xl bg-[#007AFF] hover:bg-[#0066CC] text-white text-xs font-semibold transition-all active:scale-95 flex items-center gap-1 shadow-sm"
                              >
                                <Activity className="w-3.5 h-3.5" />
                                <span>{lang === 'ar' ? 'المتابعة' : 'Suivi'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenEditScopes(sa)}
                                title={t('modifyScope')}
                                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-all active:scale-95 flex items-center gap-1"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-[#5856D6]" />
                                <span>{t('scopes')}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenChangePassword(sa)}
                                title={t('modifySubAuditorPassword')}
                                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-all active:scale-95 flex items-center gap-1"
                              >
                                <KeyRound className="w-3.5 h-3.5 text-amber-500" />
                                <span>{t('modifySubAuditorPassword')}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenDeleteSubAuditor(sa)}
                                title={lang === 'ar' ? 'حذف حساب المدقق الفرعي' : 'Supprimer le compte'}
                                className="px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-semibold transition-all active:scale-95 flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{lang === 'ar' ? 'حذف' : 'Supprimer'}</span>
                              </button>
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
        )}
        </div>
      </main>

      {/* Validation / Rejection Details Popup (right-click > Détails de validation) */}
      {detailsStudent && (() => {
        const ds = detailsStudent;
        const roleLabel = (role?: string | null) =>
          role === 'CENTRAL_AUDITOR'
            ? (lang === 'ar' ? 'مدقق مركزي' : 'Auditeur Central')
            : role === 'SUB_AUDITOR'
            ? (lang === 'ar' ? 'مدقق فرعي' : 'Sous-Auditeur')
            : role === 'CENTRAL_ADMIN'
            ? (lang === 'ar' ? 'مسؤول مركزي' : 'Administrateur Central')
            : role || '—';
        const lastRole = ds.lastAuditedByRole || ds.lastAuditedByRoleId || ds.auditedBy?.role;
        const hasDecision = Boolean(ds.auditedById || ds.auditedBy || ds.auditedAt);
        const replacedDocs = (ds.documents || []).filter((d) => d.isCurrent !== false && d.version > 1);
        const row = (label: string, value: React.ReactNode) => (
          <div className="flex items-start justify-between gap-4 py-1.5">
            <span className="text-slate-500 dark:text-slate-400 shrink-0">{label}</span>
            <span className="text-end font-medium text-slate-900 dark:text-white min-w-0">{value}</span>
          </div>
        );
        return (
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-fadeIn"
            onClick={() => setDetailsStudent(null)}
            dir={dir}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl text-xs overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-zinc-800">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {lang === 'ar' ? 'تفاصيل التدقيق' : 'Détails de validation'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {isRtl
                      ? `${ds.lastNameAr || ds.lastNameFr} ${ds.firstNameAr || ds.firstNameFr}`
                      : `${ds.lastNameFr} ${ds.firstNameFr}`}{' '}
                    · <span dir="ltr" className="font-mono">{ds.matricule}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {detailsLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#007AFF]" />}
                  <button
                    type="button"
                    onClick={() => setDetailsStudent(null)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
                    aria-label={t('cancel')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="px-4 py-2 divide-y divide-slate-100 dark:divide-zinc-800">
                {row(lang === 'ar' ? 'حالة التدقيق' : 'Statut', <ValidationBadge status={ds.validationStatus} size="sm" />)}
                {row(lang === 'ar' ? 'اكتمال الملف' : 'Complétude', <CompletenessBadge status={ds.completenessStatus} size="sm" />)}
                {isCorrectedDossier(ds) &&
                  row(
                    lang === 'ar' ? 'ملاحظة' : 'Remarque',
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#5856D6]/15 text-[#5856D6] dark:bg-[#5E5CE6]/25 dark:text-[#5E5CE6] border border-[#5856D6]/30">
                      <RefreshCw className="w-3 h-3" />
                      {lang === 'ar' ? 'ملف مصحح بعد الرفض (إعادة تدقيق)' : 'Dossier corrigé après rejet (ré-audit)'}
                    </span>,
                  )}
                {hasDecision ? (
                  <>
                    {row(
                      lang === 'ar' ? 'آخر قرار بواسطة' : 'Dernière décision par',
                      <span>
                        {ds.auditedBy?.fullName || ds.auditedBy?.username || `#${ds.auditedById}`}
                        {ds.auditedBy?.username && (
                          <span className="block text-[10px] font-normal text-slate-500 dark:text-slate-400">@{ds.auditedBy.username}</span>
                        )}
                        {user && ds.auditedById === user.id && (
                          <span className="block text-[10px] font-normal text-[#34C759]">{lang === 'ar' ? '(أنت)' : '(vous)'}</span>
                        )}
                      </span>,
                    )}
                    {row(lang === 'ar' ? 'الصفة' : 'Rôle', roleLabel(lastRole))}
                    {row(
                      lang === 'ar' ? 'التاريخ' : 'Date',
                      <span dir="ltr" className="font-mono">
                        {ds.auditedAt ? new Date(ds.auditedAt).toLocaleString(lang === 'ar' ? 'ar-DZ' : 'fr-FR') : '—'}
                      </span>,
                    )}
                  </>
                ) : (
                  row(lang === 'ar' ? 'القرار' : 'Décision', lang === 'ar' ? 'لم يتم التدقيق بعد' : 'Pas encore audité')
                )}
                {replacedDocs.length > 0 &&
                  row(
                    lang === 'ar' ? 'وثائق مستبدلة' : 'Pièces remplacées',
                    <span>
                      {replacedDocs.map((d) => `${getSlotName(d.documentType)} (v${d.version})`).join(', ')}
                    </span>,
                  )}
              </div>

              {(ds.rejectionReason || ds.rejectionComment) && (
                <div className="mx-4 mb-4 mt-1 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {ds.validationStatus === 'REJECTED'
                      ? (lang === 'ar' ? 'أسباب الرفض' : 'Motifs du rejet')
                      : (lang === 'ar' ? 'أسباب الرفض السابق' : 'Motifs du précédent rejet')}
                  </div>
                  <p className="text-slate-900 dark:text-white leading-relaxed">
                    {formatPrimaryRejectionReason(ds.rejectionReason, ds.rejectionComment, lang)}
                  </p>
                  {!isCustomRejectionReason(ds.rejectionReason) && ds.rejectionComment && (
                    <p className="italic text-slate-700 dark:text-slate-300">« {ds.rejectionComment} »</p>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Sub-auditor detailed tracking */}
      <SubAuditorTrackingSheet subAuditorId={trackingSubAuditorId} onClose={() => setTrackingSubAuditorId(null)} />

      {/* Reject Sheet Modal with Official Motifs Checklist */}
      <IOSSheet
        isOpen={isRejectModalOpen}
        onClose={() => {
          setIsRejectModalOpen(false);
          setListRejectTarget(null);
        }}
        title={lang === 'ar' ? 'رفض الملف مع تحديد الأسباب الرسمية' : 'Rejeter le dossier avec motifs officiels'}
        subtitle={(() => {
          const rt = listRejectTarget || inspectedStudent;
          if (!rt) return undefined;
          return isRtl
            ? `${rt.lastNameAr || rt.lastNameFr} ${rt.firstNameAr || rt.firstNameFr} • ${rt.center?.nameAr || rt.center?.nameFr}`
            : `${rt.lastNameFr} ${rt.firstNameFr} • Centre ${rt.center?.nameFr}`;
        })()}
      >
        <div className="space-y-5">
          <p className="text-xs text-slate-500 dark:text-[#98989D]">
            {lang === 'ar'
              ? 'حدد أوجه عدم المطابقة التي تم رصدها أثناء فحص الوثائق المرقمنة. سيتم إخطار المركز الجامعي فوراً لرفع مسح ضوئي جديد.'
              : 'Cochez les non-conformités constatées lors de l’examen des pièces numérisées. Le centre régional sera notifié immédiatement pour téléverser un nouveau scan.'}
          </p>

          {/* Official Motifs Checklist */}
          <div className="space-y-2.5">
            {rejectionReasons.map((reason) => {
              const isChecked = selectedReasons.includes(reason.code);
              return (
                <label
                  key={reason.code}
                  className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${
                    isChecked
                      ? 'bg-rose-500/10 border-rose-500/30 text-slate-900 dark:text-white'
                      : 'bg-slate-50 dark:bg-black/60 border-slate-200 dark:border-zinc-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedReasons([...selectedReasons, reason.code]);
                      } else {
                        setSelectedReasons(selectedReasons.filter((c) => c !== reason.code));
                      }
                    }}
                    className="mt-0.5 rounded text-[#FF3B30] focus:ring-[#FF3B30]"
                  />
                  <div className="text-xs min-w-0">
                    <p className="font-semibold">{isRtl ? reason.labelAr : reason.labelFr}</p>
                    <p className={`text-[11px] text-slate-500 dark:text-[#98989D] mt-0.5 ${isRtl ? '' : 'font-arabic'}`}>
                      {isRtl ? reason.labelFr : reason.labelAr}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>

          {/* Custom Auditor Notes / Instructions */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'تعليمات وملاحظات موجهة لمشغل المركز الجامعي :' : 'Instructions et remarques spécifiques pour l’opérateur régional :'}
            </label>
            <textarea
              rows={4}
              maxLength={300}
              placeholder={lang === 'ar' ? 'مثال: ختم مدير المركز على كشف L2 غير واضح. يرجى مسح الوثيقة كاملة بدقة عالية…' : 'Ex : Le cachet du recteur sur le relevé L2 est coupé. Merci de scanner la page complète…'}
              value={customRejectNote}
              onChange={(e) => setCustomRejectNote(e.target.value)}
              className="w-full p-3 rounded-2xl bg-white dark:bg-black/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-[#FF3B30] focus:outline-none"
            />
            <div className="text-end text-xs text-slate-400 mt-1">
              {customRejectNote.length} / 300
            </div>
          </div>

          {/* Submit Decision */}
          <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-200 dark:border-zinc-800/40">
            <button
              type="button"
              onClick={() => {
                setIsRejectModalOpen(false);
                setListRejectTarget(null);
              }}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-500 dark:text-[#98989D] hover:text-slate-900 dark:hover:text-white"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={isSubmittingDecision || (selectedReasons.length === 0 && customRejectNote.trim().length === 0)}
              onClick={handleRejectSubmit}
              className="px-6 py-2.5 rounded-2xl bg-[#FF3B30] hover:bg-[#E03126] text-white text-xs font-semibold shadow-md active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {isSubmittingDecision && <Loader2 className="w-4 h-4 animate-spin text-white" />}
              <span>{isSubmittingDecision ? t('rejectionInProgress') : t('confirmRejectSded')}</span>
            </button>
          </div>
        </div>
      </IOSSheet>

      {/* QuickLook Full View Modal (Mounted via Portal with z-[100]) */}
      <QuickLookModal
        document={previewDoc}
        studentId={previewDoc?.studentId || inspectedStudent?.id || 0}
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
      />

      {/* Create Sub-Auditor Sheet Modal */}
      <IOSSheet
        isOpen={isCreateSubAuditorModalOpen}
        onClose={() => setIsCreateSubAuditorModalOpen(false)}
        title={lang === 'ar' ? 'إنشاء حساب مدقق فرعي' : 'Créer un compte Sous-Auditeur'}
        subtitle={
          lang === 'ar'
            ? 'تفويض صلاحية وصول مقيدة حسب المركز الجامعي وطور الدراسة'
            : "Délégation d'accès restreinte par centre régional et cycle d'études"
        }
        width="max-w-2xl"
      >
        <form onSubmit={handleCreateSubAuditorSubmit} className="space-y-5">
          {/* Section: Identifiants */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#98989D]">
              {lang === 'ar' ? '1. بيانات تسجيل الدخول' : '1. Identifiants de connexion'}
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-900 dark:text-white mb-1">
                  {lang === 'ar' ? 'اسم المستخدم' : "Nom d'utilisateur"} <span className="text-[#FF3B30]">*</span>
                </label>
                <div className="relative">
                  <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                    @
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="sub.blida.l3"
                    value={newSubUsername}
                    onChange={(e) => setNewSubUsername(e.target.value.toLowerCase().trim())}
                    className="w-full h-10 ps-8 pe-3.5 rounded-xl bg-white dark:bg-black/60 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-[#5856D6] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-900 dark:text-white mb-1">
                  {lang === 'ar' ? 'الاسم واللقب بالكامل' : 'Nom complet'} <span className="text-[#FF3B30]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder={lang === 'ar' ? 'أمين بن علي' : 'Amine Benali'}
                  value={newSubFullName}
                  onChange={(e) => setNewSubFullName(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-xl bg-white dark:bg-black/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-[#5856D6] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-900 dark:text-white mb-1">
                  {lang === 'ar' ? 'كلمة المرور المؤقتة' : 'Mot de passe temporaire'} <span className="text-[#FF3B30]">*</span>
                </label>
                <input
                  type="password"
                  required
                  value={newSubPassword}
                  onChange={(e) => setNewSubPassword(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-xl bg-white dark:bg-black/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-[#5856D6] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-900 dark:text-white mb-1">
                  {lang === 'ar' ? 'البريد الإلكتروني الجامعي (اختياري)' : 'Email académique (optionnel)'}
                </label>
                <input
                  type="email"
                  placeholder="a.benali@ufc.dz"
                  value={newSubEmail}
                  onChange={(e) => setNewSubEmail(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-xl bg-white dark:bg-black/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-[#5856D6] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section: Scope Builder */}
          <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-zinc-800/40">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#98989D]">
                {lang === 'ar' ? '2. تحديد نطاق الصلاحيات المعتمدة' : '2. Définition des Périmètres Autorisés'} <span className="text-[#FF3B30]">*</span>
              </h4>
              <span className="text-xs font-bold text-[#5856D6] dark:text-[#5E5CE6]">
                {newSubScopes.length} {lang === 'ar' ? 'نطاق / قاعدة' : 'règle(s)'}
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-[#98989D]">
              {lang === 'ar'
                ? 'أضف المراكز والأطوار الدراسية التي سيكون لهذا الحساب صلاحية فحصها وتدقيقها.'
                : 'Ajoutez les centres et cycles d’études que ce compte pourra inspecter et auditer.'}
            </p>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-6">
                  <select
                    value={scopeSelectedCenterId}
                    onChange={(e) => setScopeSelectedCenterId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full h-9 px-3 rounded-xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-[#5856D6]"
                  >
                    <option value="">
                      {centers.length === 0
                        ? (lang === 'ar' ? 'جاري تحميل المراكز الجامعية…' : 'Chargement des centres régionaux…')
                        : (lang === 'ar' ? 'اختيار المركز الجامعي…' : 'Sélectionner un Centre Régional…')}
                    </option>
                    {centers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {lang === 'ar' ? (c.nameAr || c.nameFr) : (c.nameFr || c.nameAr)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <select
                    value={scopeSelectedLevel}
                    onChange={(e) => setScopeSelectedLevel(e.target.value as any)}
                    className="w-full h-9 px-2.5 rounded-xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-[#5856D6]"
                  >
                    <option value="L3">{t('levelL3')}</option>
                    <option value="M2">{t('levelM2')}</option>
                    <option value="BOTH">{lang === 'ar' ? 'ليسانس + ماستر (جميع الأطوار)' : 'L3 + M2 (Tous cycles)'}</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <button
                    type="button"
                    onClick={handleAddScopeToNew}
                    disabled={!scopeSelectedCenterId}
                    className="w-full h-9 px-3 rounded-xl bg-[#5856D6] hover:bg-[#4B48C5] disabled:opacity-40 text-white text-xs font-semibold transition-all active:scale-95 flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'إضافة' : 'Ajouter'}</span>
                  </button>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                <span className="text-slate-500 dark:text-[#98989D]">{lang === 'ar' ? 'إجراءات سريعة :' : 'Actions rapides :'}</span>
                <button
                  type="button"
                  onClick={() => handleQuickAddAllCentersToNew('L3')}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#FF9500] font-semibold active:scale-95 transition-all"
                >
                  {lang === 'ar' ? '+ جميع المراكز الـ 60 (L3)' : '+ Tous les 60 centres en L3'}
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickAddAllCentersToNew('M2')}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#AF52DE] font-semibold active:scale-95 transition-all"
                >
                  {lang === 'ar' ? '+ جميع المراكز الـ 60 (M2)' : '+ Tous les 60 centres en M2'}
                </button>
                {newSubScopes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setNewSubScopes([])}
                    className="px-2.5 py-1 rounded-lg text-[#FF3B30] hover:bg-rose-500/10 font-medium active:scale-95 transition-all"
                  >
                    {lang === 'ar' ? 'مسح الكل' : 'Tout effacer'}
                  </button>
                )}
              </div>
            </div>

            {/* Configured Scopes Pill Box */}
            <div className="min-h-[100px] max-h-48 overflow-y-auto p-3 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 space-y-2">
              {newSubScopes.length === 0 ? (
                <div className="h-20 flex items-center justify-center text-xs text-slate-400 italic">
                  {lang === 'ar' ? 'لم تتم إضافة أي نطاق حتى الآن. استخدم النموذج أعلاه.' : 'Aucun périmètre ajouté pour l’instant. Utilisez le formulaire ci-dessus.'}
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {newSubScopes.map((scope, index) => {
                    const c = centers.find((ctr) => ctr.id === scope.centerId);
                    return (
                      <span
                        key={`${scope.centerId}-${scope.level}`}
                        className={`inline-flex items-center gap-1.5 ps-3 pe-2 py-1 rounded-xl text-xs font-medium border shadow-2xs ${
                          scope.level === 'L3'
                            ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30'
                            : 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/30'
                        }`}
                      >
                        <Building2 className="w-3.5 h-3.5 opacity-70" />
                        <span>{c ? (lang === 'ar' ? (c.nameAr || c.nameFr) : (c.nameFr || c.nameAr)) : (lang === 'ar' ? `مركز #${scope.centerId}` : `Centre #${scope.centerId}`)}</span>
                        <span className="font-bold uppercase text-[10px] px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono">
                          {scope.level}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveScopeFromNew(index)}
                          className="ms-1 p-0.5 rounded-md hover:bg-black/10 dark:hover:bg-white/10 text-current opacity-70 hover:opacity-100"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Modal Actions */}
          <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-200 dark:border-zinc-800/40">
            <button
              type="button"
              onClick={() => setIsCreateSubAuditorModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-500 dark:text-[#98989D] hover:text-slate-900 dark:hover:text-white"
            >
              {lang === 'ar' ? 'إلغاء' : 'Annuler'}
            </button>
            <button
              type="submit"
              disabled={isSubmittingSubAuditor || newSubScopes.length === 0}
              className="px-6 py-2.5 rounded-2xl bg-[#5856D6] hover:bg-[#4B48C5] text-white text-xs font-semibold shadow-md active:scale-95 transition-all disabled:opacity-50 flex items-center gap-2"
            >
              {isSubmittingSubAuditor && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{lang === 'ar' ? 'إنشاء حساب المدقق الفرعي' : 'Créer le Sous-Auditeur'}</span>
            </button>
          </div>
        </form>
      </IOSSheet>

      {/* Edit Sub-Auditor Scopes Sheet Modal */}
      <IOSSheet
        isOpen={isEditScopeModalOpen}
        onClose={() => {
          setIsEditScopeModalOpen(false);
          setEditingSubAuditor(null);
        }}
        title={lang === 'ar' ? 'تعديل نطاقات التدقيق' : "Modifier les Périmètres d'Audit"}
        subtitle={
          editingSubAuditor
            ? `@${editingSubAuditor.username} • ${editingSubAuditor.fullName}`
            : undefined
        }
        width="max-w-2xl"
      >
        <div className="space-y-5">
          <p className="text-xs text-slate-500 dark:text-[#98989D]">
            {lang === 'ar'
              ? 'تعديل المراكز الجامعية الجهوية وأطوار الدراسة المتاحة لهذا المدقق في الوقت الفعلي.'
              : "Ajustez en temps réel les centres régionaux et cycles d'études accessibles pour cet opérateur."}
          </p>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-6">
                <select
                  value={editSelectedCenterId}
                  onChange={(e) => setEditSelectedCenterId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full h-9 px-3 rounded-xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-[#5856D6]"
                >
                  <option value="">
                    {centers.length === 0
                      ? (lang === 'ar' ? 'جاري تحميل المراكز الجامعية…' : 'Chargement des centres régionaux…')
                      : (lang === 'ar' ? 'اختيار المركز الجامعي…' : 'Sélectionner un Centre Régional…')}
                  </option>
                  {centers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {lang === 'ar' ? (c.nameAr || c.nameFr) : (c.nameFr || c.nameAr)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <select
                  value={editSelectedLevel}
                  onChange={(e) => setEditSelectedLevel(e.target.value as any)}
                  className="w-full h-9 px-2.5 rounded-xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-[#5856D6]"
                >
                  <option value="L3">{t('levelL3')}</option>
                  <option value="M2">{t('levelM2')}</option>
                  <option value="BOTH">{lang === 'ar' ? 'ليسانس + ماستر (جميع الأطوار)' : 'L3 + M2 (Tous cycles)'}</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <button
                  type="button"
                  onClick={handleAddScopeToEdit}
                  disabled={!editSelectedCenterId}
                  className="w-full h-9 px-3 rounded-xl bg-[#5856D6] hover:bg-[#4B48C5] disabled:opacity-40 text-white text-xs font-semibold transition-all active:scale-95 flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'إضافة' : 'Ajouter'}</span>
                </button>
              </div>
            </div>

            {/* Quick Actions for Edit */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
              <span className="text-slate-500 dark:text-[#98989D]">{lang === 'ar' ? 'إجراءات سريعة :' : 'Actions rapides :'}</span>
              <button
                type="button"
                onClick={() => handleQuickAddAllCentersToEdit('L3')}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#FF9500] font-semibold active:scale-95 transition-all"
              >
                {lang === 'ar' ? '+ جميع المراكز الـ 60 (L3)' : '+ Tous les 60 centres en L3'}
              </button>
              <button
                type="button"
                onClick={() => handleQuickAddAllCentersToEdit('M2')}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#AF52DE] font-semibold active:scale-95 transition-all"
              >
                {lang === 'ar' ? '+ جميع المراكز الـ 60 (M2)' : '+ Tous les 60 centres en M2'}
              </button>
              {editScopes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setEditScopes([])}
                  className="px-2.5 py-1 rounded-lg text-[#FF3B30] hover:bg-rose-500/10 font-medium active:scale-95 transition-all"
                >
                  {lang === 'ar' ? 'مسح الكل' : 'Tout effacer'}
                </button>
              )}
            </div>
          </div>

          {/* Configured Scopes Pill Box */}
          <div className="min-h-[120px] max-h-60 overflow-y-auto p-3 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 space-y-2">
            {editScopes.length === 0 ? (
              <div className="h-20 flex items-center justify-center text-xs text-[#FF3B30] font-medium">
                {lang === 'ar' ? 'تنبيه : لا يوجد نطاق تدقيق نشط. لن يتمكن المدقق من رؤية أي ملف.' : 'Attention : aucun périmètre actif. L’auditeur ne verra aucun dossier.'}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {editScopes.map((scope, index) => {
                  const c = centers.find((ctr) => ctr.id === scope.centerId);
                  return (
                    <span
                      key={`${scope.centerId}-${scope.level}`}
                      className={`inline-flex items-center gap-1.5 ps-3 pe-2 py-1 rounded-xl text-xs font-medium border shadow-2xs ${
                        scope.level === 'L3'
                          ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30'
                          : 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/30'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5 opacity-70" />
                      <span>{c ? (lang === 'ar' ? (c.nameAr || c.nameFr) : (c.nameFr || c.nameAr)) : (lang === 'ar' ? `مركز #${scope.centerId}` : `Centre #${scope.centerId}`)}</span>
                      <span className="font-bold uppercase text-[10px] px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono">
                        {scope.level}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveScopeFromEdit(index)}
                        className="ms-1 p-0.5 rounded-md hover:bg-black/10 dark:hover:bg-white/10 text-current opacity-70 hover:opacity-100"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* Modal Actions */}
          <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-200 dark:border-zinc-800/40">
            <button
              type="button"
              onClick={() => {
                setIsEditScopeModalOpen(false);
                setEditingSubAuditor(null);
              }}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-500 dark:text-[#98989D] hover:text-slate-900 dark:hover:text-white"
            >
              {lang === 'ar' ? 'إلغاء' : 'Annuler'}
            </button>
            <button
              type="submit"
              disabled={isUpdatingScopes || editScopes.length === 0}
              onClick={handleSaveUpdatedScopes}
              className="px-6 py-2.5 rounded-2xl bg-[#5856D6] hover:bg-[#4B48C5] text-white text-xs font-semibold shadow-md active:scale-95 transition-all disabled:opacity-50 flex items-center gap-2"
            >
              {isUpdatingScopes && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{lang === 'ar' ? 'حفظ التعديلات' : 'Enregistrer les Modifications'}</span>
            </button>
          </div>
        </div>
      </IOSSheet>

      {/* Delete Sub-Auditor Confirmation Sheet */}
      <IOSSheet
        isOpen={Boolean(deletingSubAuditor)}
        onClose={() => {
          if (!isDeletingSubAuditor) setDeletingSubAuditor(null);
        }}
        title={t('deleteSubAuditorModalTitle')}
        subtitle={t('deleteSubAuditorModalSubtitle')}
        width="max-w-lg"
      >
        {deletingSubAuditor && (
          <div className="space-y-4">
            {/* Target Sub-Auditor Card */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900 dark:text-white">
                  {deletingSubAuditor.fullName}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-teal-500/10 text-teal-700 border-teal-500/25 dark:text-teal-400">
                  {lang === 'ar' ? 'مدقق فرعي' : 'Sous-Auditeur'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-[#98989D] flex items-center gap-2">
                <span className="font-mono">@{deletingSubAuditor.username}</span>
                {deletingSubAuditor.email && <span>• {deletingSubAuditor.email}</span>}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300 pt-1">
                <span className="font-semibold">{deletingSubAuditor.auditorScopes?.length || 0}</span>{' '}
                {lang === 'ar' ? 'نطاق إقليمي معين' : 'périmètre(s) d’audit assigné(s)'}
              </div>
            </div>

            {/* Confirmation Question */}
            <div className="p-4 rounded-2xl bg-rose-50/80 dark:bg-rose-950/20 border border-slate-200 dark:border-zinc-800/40 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-900 dark:text-rose-200 leading-relaxed">
                {t('deleteSubAuditorConfirmText', {
                  username: deletingSubAuditor.username,
                  name: deletingSubAuditor.fullName,
                })}
              </div>
            </div>

            {/* Audit Trail Guarantee Notice */}
            <div className="p-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/20 border border-slate-200 dark:border-zinc-800/40 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs text-emerald-950 dark:text-emerald-200 leading-relaxed font-medium">
                {t('deleteSubAuditorAuditPreservedNote')}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-zinc-800/40">
              <button
                type="button"
                disabled={isDeletingSubAuditor}
                onClick={() => setDeletingSubAuditor(null)}
                className="px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-all disabled:opacity-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={isDeletingSubAuditor}
                onClick={handleConfirmDeleteSubAuditor}
                className="px-5 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold border border-rose-300 dark:border-rose-900 shadow-sm transition-all flex items-center gap-2 disabled:opacity-50 active:scale-95"
              >
                {isDeletingSubAuditor ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t('deletingSubAuditorProgress')}</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>{t('deleteSubAuditorActionBtn')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </IOSSheet>

      {/* Modify Sub-Auditor Password Modal */}
      <IOSSheet
        isOpen={Boolean(passwordModalSubAuditor)}
        onClose={() => {
          if (!isUpdatingSubAuditorPassword) {
            setPasswordModalSubAuditor(null);
            setNewSubAuditorPassword('');
          }
        }}
        title={t('modifySubAuditorPasswordTitle')}
        subtitle={t('modifySubAuditorPasswordSubtitle')}
        width="max-w-md"
      >
        {passwordModalSubAuditor && (
          <form onSubmit={handleConfirmUpdatePassword} className="space-y-4">
            {/* Sub-auditor banner */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-black/60 border border-slate-200 dark:border-zinc-800/40 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-xs text-slate-900 dark:text-white">
                    {passwordModalSubAuditor.fullName}
                  </div>
                  <div className="text-[11px] font-mono text-[#5856D6] dark:text-[#5E5CE6]">
                    @{passwordModalSubAuditor.username}
                  </div>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-slate-200/80 dark:bg-zinc-800 text-slate-600 dark:text-slate-300">
                {lang === 'ar' ? 'مدقق فرعي' : 'Sous-Auditeur'}
              </span>
            </div>

            {/* Password input field */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t('newPasswordInputLabel')}
                </label>
                <button
                  type="button"
                  onClick={handleGenerateRandomPassword}
                  className="text-[11px] font-semibold text-[#007AFF] hover:underline flex items-center gap-1 active:scale-95"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{t('generatePasswordQuickBtn')}</span>
                </button>
              </div>
              <div className="relative">
                <input
                  type={showNewSubAuditorPassword ? 'text' : 'password'}
                  value={newSubAuditorPassword}
                  onChange={(e) => setNewSubAuditorPassword(e.target.value)}
                  placeholder={t('newPasswordInputPlaceholder')}
                  required
                  minLength={6}
                  className="w-full h-10 px-3.5 pe-10 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40 focus:border-[#007AFF] font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowNewSubAuditorPassword(!showNewSubAuditorPassword)}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  tabIndex={-1}
                >
                  {showNewSubAuditorPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-[#98989D]">
                {lang === 'ar'
                  ? 'كلمة المرور يجب أن لا تقل عن 6 أحرف. يمكنك كتابة كلمة مرور جديدة أو توليد واحدة جاهزة.'
                  : 'Le mot de passe doit comporter au moins 6 caractères. Vous pouvez saisir un mot de passe ou en générer un sécurisé.'}
              </p>
            </div>

            {/* Force password change checkbox */}
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-zinc-800/40 cursor-pointer">
              <input
                type="checkbox"
                checked={mustChangePasswordOnLogin}
                onChange={(e) => setMustChangePasswordOnLogin(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 dark:border-zinc-700 text-[#007AFF] focus:ring-[#007AFF]"
              />
              <span className="text-xs text-slate-700 dark:text-slate-300 select-none leading-relaxed">
                {t('forcePasswordChangeOnLoginLabel')}
              </span>
            </label>

            {/* Action buttons */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-zinc-800/40">
              <button
                type="button"
                disabled={isUpdatingSubAuditorPassword}
                onClick={() => {
                  setPasswordModalSubAuditor(null);
                  setNewSubAuditorPassword('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-all disabled:opacity-50"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={isUpdatingSubAuditorPassword || newSubAuditorPassword.length < 6}
                className="px-4 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0066CC] text-white text-xs font-semibold shadow-sm transition-all flex items-center gap-2 disabled:opacity-50 active:scale-95"
              >
                {isUpdatingSubAuditorPassword ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{t('updatingPasswordProgress')}</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>{t('updatePasswordSubmitBtn')}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </IOSSheet>

      {/* Custom Cupertino Right-Click Context Menu */}
      {contextMenu && (
        <StudentContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          student={contextMenu.student}
          hasComment={Boolean(commentsMap[contextMenu.student.id])}
          onAddOrEdit={(st) => {
            setCommentModalStudent(st);
            setIsCommentModalOpen(true);
          }}
          onDelete={(st) => handleDeleteComment(st.id)}
          onShowValidationDetails={(st) => openValidationDetails(st)}
          onTransfer={
            user?.role !== Role.CENTRAL_ADMIN
              ? (st) => {
                  setTransferStudent(st);
                  setIsTransferModalOpen(true);
                }
              : undefined
          }
          onClose={() => setContextMenu(null)}
        />
      )}

      {/* Cupertino Comment Creation & Editing Modal */}
      <StudentCommentModal
        isOpen={isCommentModalOpen}
        student={commentModalStudent}
        initialContent={commentModalStudent ? commentsMap[commentModalStudent.id]?.content : ''}
        onClose={() => {
          setIsCommentModalOpen(false);
          setCommentModalStudent(null);
        }}
        onSave={handleSaveComment}
        onDelete={handleDeleteComment}
      />

      {/* Profile & Security Slide-over Modal */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        currentUser={user}
        onHotkeysUpdated={(newHotkeys) => {
          setUser((prev) => (prev ? { ...prev, ...newHotkeys } : prev));
        }}
      />

      {/* Student Transfer Modal */}
      <TransferModal
        isOpen={isTransferModalOpen}
        student={transferStudent}
        currentUser={user}
        onClose={() => {
          setIsTransferModalOpen(false);
          setTransferStudent(null);
        }}
        onSuccess={() => {
          setToast({
            id: String(Date.now()),
            title: lang === 'ar' ? 'تم تحويل الطالب' : 'Transfert Exécuté',
            message:
              lang === 'ar'
                ? 'تمت إعادة توجيه الطالب رسمياً إلى المركز الجامعي المختار.'
                : "L'étudiant a été transféré et réaffecté au centre sélectionné avec succès.",
            type: 'success',
          });
          if (activeMode === 'list') {
            fetchListStudents();
          } else {
            fetchAuditQueue();
          }
        }}
      />
    </div>
  );
}

export default function AuditWorkstationPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F2F2F7] dark:bg-[#000000]">
          <Loader2 className="w-8 h-8 animate-spin text-[#007AFF]" />
        </div>
      }
    >
      <AuditWorkstationContent />
    </Suspense>
  );
}
