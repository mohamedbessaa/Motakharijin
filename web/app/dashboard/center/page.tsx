'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import {
  fetchWithAuth,
  getStoredUser,
  clearStoredAuth,
  formatBytes,
  getDocumentStreamUrl,
  resubmitStudent,
  fetchDocumentTypes,
  computeStudentDocumentSlots,
  fetchStudentComments,
  upsertStudentComment,
  deleteStudentComment,
} from '@/lib/api';
import { useAuth } from '@/providers/auth-provider';
import { compressImageForUpload } from '@/lib/image-compress';
import {
  Student,
  StudentDocument,
  DocumentType,
  DocumentSpecialtyException,
  DynamicRequirementSlot,
  StudentStats,
  CompletenessStatus,
  ValidationStatus,
  DegreeLevel,
  User,
  Role,
  StudentCommentSummary,
  AcademicYearSummary,
} from '@/lib/types';
import { AcademicYearPill } from '@/components/layout/academic-year-pill';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useLanguage, localizeDocumentTypeName, localizeRejectionReason, isCustomRejectionReason, formatPrimaryRejectionReason, formatDate, formatBirthDate } from '@/lib/i18n';
import { IOSSegmentedControl } from '@/components/IOSSegmentedControl';
import { CompletenessBadge, ValidationBadge, BacMethodBadge, LevelBadge, ForeignStudentBadge } from '@/components/IOSBadge';
import { IOSSheet } from '@/components/IOSSheet';
import { QuickLookModal } from '@/components/QuickLookModal';
import { DocumentViewer } from '@/components/audit/DocumentViewer';
import { DynamicIslandToast, ToastMessage } from '@/components/DynamicIslandToast';
import { StudentCommentIndicator } from '@/components/StudentCommentIndicator';
import { StudentContextMenu } from '@/components/StudentContextMenu';
import { StudentCommentModal } from '@/components/StudentCommentModal';
import { TransferModal } from '@/components/students/TransferModal';
import { ProfileModal } from '@/components/ProfileModal';
import { UserNavDropdown } from '@/components/layout/UserNavDropdown';
import { RoleBadge } from '@/components/ui/role-badge';
import { useSidebar } from '@/hooks/use-sidebar';
import {
  ArrowLeftRight,
  Building2,
  GraduationCap,
  BarChart3,
  LogOut,
  UserCircle,
  Search,
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Lock,
  FileText,
  Check,
  Eye,
  AlertCircle,
  HelpCircle,
  X,
  RefreshCw,
  Plus,
  ArrowUpRight,
  ChevronRight,
  ShieldAlert,
  ShieldCheck,
  Loader2,
  ChevronLeft,
  LayoutList,
  Layers,
  Sparkles,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  ArrowLeft,
  ArrowRight,
  SkipForward,
  Info,
} from 'lucide-react';

type CenterMode = 'list' | 'focus' | 'rejected';
type FocusDeckFilter = 'INCOMPLETE_OR_PARTIAL' | 'RED' | 'GREY' | 'REJECTED' | 'ALL';

function CenterDashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { lang, dir, isRtl, t, localizeField } = useLanguage();
  const { isCollapsed, toggleSidebar } = useSidebar();

  // 1. Current Operator Auth State
  const { user, logout } = useAuth();

  // 2. Active Mode & URL Synchronized Parameters (only list, focus, or rejected for center operators)
  const rawMode = searchParams.get('mode');
  const activeMode: CenterMode = rawMode === 'focus' || rawMode === 'rejected' ? rawMode : 'list';
  const searchQuery = searchParams.get('q') || '';
  const completenessFilter = (searchParams.get('status') as CompletenessStatus | 'ALL') || 'ALL';
  const validationFilter = (searchParams.get('validation') as string) || 'ALL';
  const page = parseInt(searchParams.get('page') || '1', 10);
  const pageSize = 25;
  const selectedStudentId = searchParams.get('studentId')
    ? parseInt(searchParams.get('studentId')!, 10)
    : null;
  const initialSpecialty = searchParams.get('specialty') || '';

  // Deck filter for Mode Focus (URL-synced or default based on mode)
  const initialDeckFilter = (searchParams.get('deckFilter') as FocusDeckFilter) ||
    (activeMode === 'rejected' ? 'REJECTED' : 'INCOMPLETE_OR_PARTIAL');
  const [deckFilter, setDeckFilter] = useState<FocusDeckFilter>(initialDeckFilter);

  // 3. Global Stats & Notifications
  const [stats, setStats] = useState<StudentStats | null>(null);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [activeYearLabel, setActiveYearLabel] = useState<string>('2026-2027');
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

  const handleSelectYear = (year: AcademicYearSummary) => {
    const newId = year.isCurrent ? '' : year.id;
    setSelectedYearId(newId);
    const p = new URLSearchParams(searchParams.toString());
    if (newId) {
      p.set('academicYearId', String(newId));
    } else {
      p.delete('academicYearId');
    }
    router.push(`?${p.toString()}`);
  };

  useEffect(() => {
    const p = searchParams.get('academicYearId');
    setSelectedYearId(p ? parseInt(p, 10) : '');
  }, [searchParams]);

  const [documentTypes, setDocumentTypes] = useState<DocumentType[]>([]);

  // 4. Mode 1 (List & Cohorte) States
  const [students, setStudents] = useState<Student[]>([]);
  const [totalStudents, setTotalStudents] = useState(0);
  const [isListLoading, setIsListLoading] = useState(true);
  const [searchInput, setSearchInput] = useState(searchQuery);

  // 5. Mode 2 (Dépôt Express — Mode Focus) States
  const [rawFocusQueue, setRawFocusQueue] = useState<Student[]>([]);
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>(initialSpecialty);
  const [focusIndex, setFocusIndex] = useState(0);

  // 1. DYNAMIC SPECIALTY EXTRACTION:
  // Extract unique academic specialties present in the current cohort
  const uniqueSpecialties = useMemo(() => {
    const pool = rawFocusQueue.length > 0 ? rawFocusQueue : students;
    return Array.from(new Set(pool.map((s) => s.specialty).filter(Boolean)));
  }, [rawFocusQueue, students]);

  // Filter Focus Queue by selected specialty
  const focusQueue = useMemo(() => {
    if (!selectedSpecialty) return rawFocusQueue;
    return rawFocusQueue.filter((s) => s.specialty === selectedSpecialty);
  }, [rawFocusQueue, selectedSpecialty]);
  const [isFocusLoading, setIsFocusLoading] = useState(false);
  const [inspectedStudent, setInspectedStudent] = useState<Student | null>(null);
  const [isInspectedLoading, setIsInspectedLoading] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [cardSlideDirection, setCardSlideDirection] = useState<'next' | 'prev'>('next');
  const [focusSearchInput, setFocusSearchInput] = useState('');
  const [isDraggingOverTarget, setIsDraggingOverTarget] = useState(false);

  // Focus Canvas Controls
  const [canvasZoom, setCanvasZoom] = useState(100);
  const [canvasRotation, setCanvasRotation] = useState(0);

  // 6. Selected Student Vault Sheet (available from list mode)
  const [vaultStudent, setVaultStudent] = useState<Student | null>(null);

  // A VALIDATED dossier is sealed for every center-side role (no upload / replacement)
  const isDossierLocked = (s?: Pick<Student, 'validationStatus'> | null) =>
    Boolean(s) && s!.validationStatus === 'VALIDATED' && user?.role !== 'CENTRAL_ADMIN';
  const lockedNotice = (
    <div className="px-4 py-2 bg-emerald-500/10 border-b border-emerald-500/20 flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
      <span>🔒</span>
      <span>
        {lang === 'ar'
          ? 'ملف مصادق عليه — لا يمكن تعديل أو استبدال الوثائق.'
          : 'Dossier validé — les documents ne peuvent plus être modifiés ni remplacés.'}
      </span>
    </div>
  );
  const [isVaultOpen, setIsVaultOpen] = useState(false);
  const [isVaultLoading, setIsVaultLoading] = useState(false);
  const [isResubmitting, setIsResubmitting] = useState(false);
  const [vaultDragSlotId, setVaultDragSlotId] = useState<number | null>(null);

  // 7. Seen Audits Tracking (localStorage)
  const [seenAudits, setSeenAudits] = useState<Record<string, string>>({});
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const getSlotName = (slot?: { nameFr?: string | null; nameAr?: string | null; code?: string | null } | null) => {
    if (!slot) return '';
    if (lang === 'ar') {
      if (slot.nameAr && slot.nameAr.trim()) return slot.nameAr;
      return localizeDocumentTypeName(slot.code, slot.nameFr);
    }
    return slot.nameFr || slot.nameAr || '';
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('motakharijin_seen_audits');
        if (raw) setSeenAudits(JSON.parse(raw));
      } catch {
        // Ignore JSON error
      }
    }
  }, []);

  const markAuditAsSeen = useCallback((studentId: number, auditedAt: string | null) => {
    if (typeof window === 'undefined' || !auditedAt) return;
    try {
      setSeenAudits((prev) => {
        const next = { ...prev, [String(studentId)]: auditedAt };
        localStorage.setItem('motakharijin_seen_audits', JSON.stringify(next));
        return next;
      });
    } catch {}
  }, []);

  const isUnreadAudit = useCallback(
    (student: Student) => {
      if (!student.auditedAt) return false;
      const seenTime = seenAudits[String(student.id)];
      if (!seenTime) return true;
      return new Date(student.auditedAt).getTime() > new Date(seenTime).getTime();
    },
    [seenAudits],
  );

  // 8. QuickLook Modal State
  const [previewDocument, setPreviewDocument] = useState<StudentDocument | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // 9. Document Slot Uploading State
  const [uploadingSlotId, setUploadingSlotId] = useState<number | null>(null);

  // 11. Contextual Student Comments & Reminders
  const [commentsMap, setCommentsMap] = useState<Record<number, { content: string; updatedAt: string }>>({});
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    student: Student;
  } | null>(null);
  const [commentModalStudent, setCommentModalStudent] = useState<Student | null>(null);
  const [isCommentModalOpen, setIsCommentModalOpen] = useState(false);
  const [transferStudent, setTransferStudent] = useState<Student | null>(null);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);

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
        title: lang === 'ar' ? 'تم حفظ الملاحظة' : 'Note enregistrée',
        message: lang === 'ar' ? 'تم حفظ التذكير الخاص بالطالب بنجاح.' : 'Votre rappel contextuel a été sauvegardé avec succès.',
        type: 'success',
      });
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ' : 'Erreur',
        message: err.message || (lang === 'ar' ? 'تعذر حفظ الملاحظة.' : 'Impossible d’enregistrer le commentaire.'),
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
        title: lang === 'ar' ? 'تم حذف الملاحظة' : 'Note supprimée',
        message: lang === 'ar' ? 'تمت إزالة التذكير بنجاح.' : 'Le rappel a été retiré.',
        type: 'info',
      });
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ' : 'Erreur',
        message: err.message || (lang === 'ar' ? 'تعذر حذف الملاحظة.' : 'Impossible de supprimer le commentaire.'),
        type: 'error',
      });
    }
  };

  // Helper to sync query parameters with Next.js router
  const updateUrlParams = useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(updates).forEach(([key, value]) => {
        if (value === null || value === '' || value === 'ALL') {
          params.delete(key);
        } else {
          params.set(key, value);
        }
      });
      router.push(`?${params.toString()}`);
    },
    [router, searchParams],
  );

  const setMode = useCallback(
    (mode: CenterMode) => {
      const p = new URLSearchParams(searchParams.toString());
      p.set('mode', mode);
      if (mode === 'rejected') {
        p.set('deckFilter', 'REJECTED');
        setDeckFilter('REJECTED');
      } else if (mode === 'focus' && deckFilter === 'REJECTED') {
        p.delete('deckFilter');
        setDeckFilter('INCOMPLETE_OR_PARTIAL');
      }
      router.push(`?${p.toString()}`);
    },
    [router, searchParams, deckFilter],
  );

  // Initial Auth Check
  useEffect(() => {
    if (!user) return;
    if (
      user.role !== 'CENTER_LICENCE' &&
      user.role !== 'CENTER_MASTER' &&
      user.role !== 'CENTRAL_ADMIN'
    ) {
      router.push('/');
    }
  }, [user, router]);

  // Load Active Academic Year
  useEffect(() => {
    const fetchCurrentYear = async () => {
      try {
        const res = await fetchWithAuth('/centers/academic-years');
        if (res.ok) {
          const years: AcademicYearSummary[] = await res.json();
          setAcademicYears(years);
          const current = years.find((y: any) => y.isCurrent);
          if (current) {
            setActiveYearLabel(current.label);
          }
        }
      } catch {
        // Fallback
      }
    };
    fetchCurrentYear();
  }, []);

  // Load Global Document Types & Specialty Rules
  useEffect(() => {
    const loadDocTypes = async () => {
      try {
        const types = await fetchDocumentTypes();
        setDocumentTypes(types);
      } catch {
        // Fallback handled seamlessly inside computeStudentDocumentSlots
      }
    };
    loadDocTypes();
  }, []);

  // Debounced Search for List Mode
  useEffect(() => {
    const handler = setTimeout(() => {
      if (searchInput !== searchQuery) {
        updateUrlParams({ q: searchInput, page: '1' });
      }
    }, 350);
    return () => clearTimeout(handler);
  }, [searchInput, searchQuery, updateUrlParams]);

  // Load KPI Stats
  const loadStats = useCallback(async () => {
    setIsStatsLoading(true);
    try {
      const yearQ = selectedYearId ? `?academicYearId=${selectedYearId}` : '';
      const res = await fetchWithAuth(`/students/stats${yearQ}`);
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch {
      // Quiet fail
    } finally {
      setIsStatsLoading(false);
    }
  }, [selectedYearId]);

  // Load Students for List Mode
  const loadListStudents = useCallback(async () => {
    setIsListLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('skip', String((page - 1) * pageSize));
      params.set('take', String(pageSize));
      if (completenessFilter !== 'ALL') {
        params.set('completenessStatus', completenessFilter);
      }
      if (validationFilter !== 'ALL') {
        params.set('validationStatus', validationFilter);
      }
      if (searchQuery) {
        params.set('search', searchQuery);
      }
      if (selectedYearId) {
        params.set('academicYearId', String(selectedYearId));
      }

      const res = await fetchWithAuth(`/students?${params.toString()}`);
      if (!res.ok) throw new Error('Erreur de chargement des étudiants');

      const data = await res.json();
      setStudents(data.students || []);
      setTotalStudents(data.total || 0);
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ في الاتصال بالشبكة' : 'Erreur réseau',
        message: err.message,
        type: 'error',
      });
    } finally {
      setIsListLoading(false);
    }
  }, [page, pageSize, completenessFilter, validationFilter, searchQuery, selectedYearId, lang]);

  // Load Focus Queue
  const loadFocusQueue = useCallback(async (filter: FocusDeckFilter, query = '') => {
    setIsFocusLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('take', '200');

      if (filter === 'RED') {
        params.set('completenessStatus', 'RED');
      } else if (filter === 'GREY') {
        params.set('completenessStatus', 'GREY');
      } else if (filter === 'REJECTED') {
        params.set('validationStatus', 'CORRECTION_REQUIRED');
      }

      if (query) {
        params.set('search', query);
      }
      if (selectedYearId) {
        params.set('academicYearId', String(selectedYearId));
      }

      const res = await fetchWithAuth(`/students?${params.toString()}`);
      if (!res.ok) throw new Error(lang === 'ar' ? 'حدث خطأ أثناء تحميل الحزمة' : 'Erreur de chargement de la file');

      const data = await res.json();
      let list: Student[] = data.students || [];

      if (filter === 'INCOMPLETE_OR_PARTIAL') {
        list = list.filter(
          (s) =>
            s.completenessStatus !== 'GREEN' ||
            s.validationStatus === 'REJECTED' ||
            s.validationStatus === 'REVISION_REQUIRED',
        );
      }

      setRawFocusQueue(list);

      // Select student by URL parameter if specified
      if (selectedStudentId) {
        const targetList = selectedSpecialty ? list.filter((s) => s.specialty === selectedSpecialty) : list;
        const idx = targetList.findIndex((s) => s.id === selectedStudentId);
        if (idx !== -1) {
          setFocusIndex(idx);
        } else {
          setFocusIndex(0);
        }
      } else {
        setFocusIndex(0);
      }
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ في حزمة الإيداع السريع' : 'Erreur file Dépôt Express',
        message: err.message,
        type: 'error',
      });
    } finally {
      setIsFocusLoading(false);
    }
  }, [selectedStudentId, selectedSpecialty, selectedYearId]);

  // Guard against out-of-bounds focusIndex if focusQueue length shrinks
  useEffect(() => {
    if (focusIndex >= focusQueue.length && focusQueue.length > 0) {
      setFocusIndex(0);
    }
  }, [focusQueue.length, focusIndex]);

  // Synchronize specialty state if URL parameter changes externally
  useEffect(() => {
    const urlSpecialty = searchParams.get('specialty') || '';
    if (urlSpecialty !== selectedSpecialty) {
      setSelectedSpecialty(urlSpecialty);
      setFocusIndex(0);
    }
  }, [searchParams]);

  // Initial & param-based data fetches
  useEffect(() => {
    if (user) {
      loadStats();
    }
  }, [user, loadStats]);

  useEffect(() => {
    if (user && activeMode === 'list') {
      loadListStudents();
    }
  }, [user, activeMode, loadListStudents]);

  useEffect(() => {
    if (user && (activeMode === 'focus' || activeMode === 'rejected')) {
      const targetFilter = activeMode === 'rejected' ? 'REJECTED' : deckFilter;
      loadFocusQueue(targetFilter);
    }
  }, [user, activeMode, deckFilter, loadFocusQueue]);

  // Load detailed student for Focus inspection
  const loadFocusStudentDetails = useCallback(
    async (studentId: number) => {
      setIsInspectedLoading(true);
      try {
        const res = await fetchWithAuth(`/students/${studentId}`);
        if (!res.ok) throw new Error('Étudiant introuvable');
        const data: Student = await res.json();
        setInspectedStudent(data);

        if (data.auditedAt) {
          markAuditAsSeen(data.id, data.auditedAt);
        }

        // Compute dynamic expected slots for this student respecting degree level and specialty exceptions
        const slots = computeStudentDocumentSlots(data, documentTypes);

        // Smart Selection: Select the first missing required slot
        const firstMissing = slots.find((s) => s.isRequired && !s.hasUploaded);
        setSelectedSlotId(firstMissing ? firstMissing.id : (slots[0]?.id ?? null));
      } catch (err: any) {
        setToast({
          id: String(Date.now()),
          title: 'Erreur',
          message: err.message,
          type: 'error',
        });
      } finally {
        setIsInspectedLoading(false);
      }
    },
    [markAuditAsSeen, documentTypes],
  );

  // Sync active Focus Student whenever focusQueue or focusIndex changes
  useEffect(() => {
    if (activeMode === 'focus' || activeMode === 'rejected') {
      const current = focusQueue[focusIndex];
      if (current) {
        loadFocusStudentDetails(current.id);
      } else {
        setInspectedStudent(null);
      }
    }
  }, [activeMode, focusQueue, focusIndex, loadFocusStudentDetails]);

  // Expected Document Slots for the currently inspected student
  const currentExpectedSlots = useMemo(() => {
    return computeStudentDocumentSlots(inspectedStudent, documentTypes);
  }, [inspectedStudent, documentTypes]);

  // Currently selected slot & document in Right Pane
  const activeSlot = useMemo(() => {
    if (!currentExpectedSlots.length) return null;
    return (
      currentExpectedSlots.find((s) => s.id === selectedSlotId) || currentExpectedSlots[0]
    );
  }, [currentExpectedSlots, selectedSlotId]);

  const activeDoc = useMemo(() => {
    if (!inspectedStudent || !activeSlot) return null;
    return inspectedStudent.documents?.find(
      (d) => d.documentTypeId === activeSlot.id && d.isCurrent,
    );
  }, [inspectedStudent, activeSlot]);

  // Stepping Navigation Controls for Focus
  const handlePrevStudent = useCallback(() => {
    if (focusIndex > 0) {
      setCardSlideDirection('prev');
      setFocusIndex((i) => i - 1);
      setCanvasZoom(100);
      setCanvasRotation(0);
    }
  }, [focusIndex]);

  const handleNextStudent = useCallback(() => {
    if (focusIndex < focusQueue.length - 1) {
      setCardSlideDirection('next');
      setFocusIndex((i) => i + 1);
      setCanvasZoom(100);
      setCanvasRotation(0);
    }
  }, [focusIndex, focusQueue.length]);

  // Keyboard Navigation: ArrowLeft -> Prev, ArrowRight / S -> Next (Inverted for RTL reading flow)
  useEffect(() => {
    if (activeMode !== 'focus' && activeMode !== 'rejected') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (isRtl) {
          handleNextStudent();
        } else {
          handlePrevStudent();
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (isRtl) {
          handlePrevStudent();
        } else {
          handleNextStudent();
        }
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleNextStudent();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeMode, handlePrevStudent, handleNextStudent, isRtl]);

  // Document Upload Handlers with Smart Auto-Stepping
  const handleUploadDocument = async (studentId: number, documentTypeId: number, file: File) => {
    const target =
      (inspectedStudent?.id === studentId && inspectedStudent) ||
      (vaultStudent?.id === studentId && vaultStudent) ||
      students.find((st) => st.id === studentId);
    if (isDossierLocked(target)) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'ملف مصادق عليه' : 'Dossier validé',
        message: lang === 'ar'
          ? 'تمت المصادقة على هذا الملف، لا يمكن تعديل أو استبدال وثائقه.'
          : 'Ce dossier est validé : ses documents ne peuvent plus être modifiés ni remplacés.',
        type: 'error',
      });
      return;
    }
    if (!/\.(jpe?g|png|webp)$/i.test(file.name)) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'صيغة غير مدعومة' : 'Format non supporté',
        message: lang === 'ar' ? 'يتم قبول الصور فقط (JPG، JPEG، PNG، WEBP).' : 'Seules les images (JPG, JPEG, PNG, WEBP) sont acceptées pour la numérisation.',
        type: 'error',
      });
      return;
    }

    setUploadingSlotId(documentTypeId);

    // Automatic, invisible compression (resize + JPEG) to save server disk space
    const uploadFile = await compressImageForUpload(file);

    const formData = new FormData();
    formData.append('file', uploadFile);
    formData.append('documentTypeId', String(documentTypeId));

    try {
      const res = await fetchWithAuth(`/students/${studentId}/documents`, {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || (lang === 'ar' ? 'حدث خطأ أثناء الرفع' : 'Erreur lors du téléversement'));
      }

      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تمت أرشفة الوثيقة بنجاح' : 'Document archivé avec succès',
        message: lang === 'ar'
          ? `تم حفظ النسخة v${data.data?.document?.version} وتأكيد صحتها بنجاح.`
          : `Version v${data.data?.document?.version} enregistrée et vérifiée avec succès.`,
        type: 'success',
      });

      // Refresh student details & global stats
      const studentRes = await fetchWithAuth(`/students/${studentId}`);
      if (studentRes.ok) {
        const updatedStudent: Student = await studentRes.json();
        setInspectedStudent(updatedStudent);

        // Update in vault sheet if open for this student
        setVaultStudent((prev) => (prev && prev.id === studentId ? updatedStudent : prev));

        // Update in list table so completeness & document status update immediately
        setStudents((prev) => prev.map((s) => (s.id === studentId ? updatedStudent : s)));

        // Update in focus queue
        setRawFocusQueue((prev) =>
          prev.map((s) => (s.id === studentId ? { ...s, completenessStatus: updatedStudent.completenessStatus, validationStatus: updatedStudent.validationStatus, documents: updatedStudent.documents } : s)),
        );

        // Update active preview document if currently viewing this slot
        setPreviewDocument((prev) => {
          if (!prev) return null;
          const matchingDoc = updatedStudent.documents?.find(
            (d) =>
              (d.documentTypeId === documentTypeId ||
                (d.documentType && d.documentType.id === documentTypeId)) &&
              d.isCurrent,
          );
          return matchingDoc || prev;
        });

        // SMART AUTO-STEPPING:
        // Find next missing required slot in this dossier (only in Focus mode)
        const slots = computeStudentDocumentSlots(updatedStudent, documentTypes);
        const nextMissing = slots.find((s) => s.isRequired && !s.hasUploaded);

        if (nextMissing) {
          setSelectedSlotId(nextMissing.id);
        } else {
          // Dossier is 100% complete! Only auto-advance in Focus or Rejected deck mode
          if (autoAdvance && (activeMode === 'focus' || activeMode === 'rejected')) {
            setToast({
              id: String(Date.now()),
              title: lang === 'ar' ? 'الملف مكتمل 100% !' : 'Dossier 100% Complet !',
              message: lang === 'ar'
                ? 'تمت رقمنة جميع الوثائق المطلوبة. الانتقال التلقائي إلى الطالب التالي…'
                : 'Toutes les pièces requises ont été numérisées. Passage automatique à l’étudiant suivant…',
              type: 'success',
            });
            setTimeout(() => {
              handleNextStudent();
            }, 850);
          }
        }
      }

      loadStats();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'فشل الرفع' : 'Échec du téléversement',
        message: err.message,
        type: 'error',
      });
    } finally {
      setUploadingSlotId(null);
    }
  };

  // Re-submit student back to PENDING_AUDIT for central auditor re-examination
  const handleResubmitStudent = async (studentId: number) => {
    setIsResubmitting(true);
    try {
      const res = await resubmitStudent(studentId);
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تمت إعادة إرسال الملف للتدقيق المركزي' : 'Dossier renvoyé pour ré-audit SDED',
        message: res.message || (lang === 'ar' ? 'الملف الآن في قائمة انتظار المدقق المركزي.' : 'Le dossier est de nouveau dans la file d’attente de l’auditeur central.'),
        type: 'success',
      });
      const studentRes = await fetchWithAuth(`/students/${studentId}`);
      if (studentRes.ok) {
        const updatedStudent: Student = await studentRes.json();
        setVaultStudent(updatedStudent);
        setStudents((prev) => prev.map((s) => (s.id === studentId ? updatedStudent : s)));
      }
      await loadFocusStudentDetails(studentId);
      loadStats();
      if (activeMode === 'list') {
        loadListStudents();
      }
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تعذر إعادة إرسال الملف' : 'Impossible de renvoyer le dossier',
        message: err.message,
        type: 'error',
      });
    } finally {
      setIsResubmitting(false);
    }
  };

  const handleLogout = () => {
    void logout();
  };

  // List Mode Slide-over Drawer openers
  const handleOpenVault = async (student: Student) => {
    setIsVaultLoading(true);
    try {
      const res = await fetchWithAuth(`/students/${student.id}`);
      if (!res.ok) throw new Error(lang === 'ar' ? 'تعذر العثور على الطالب' : 'Étudiant introuvable');
      const data = await res.json();
      setVaultStudent(data);
      if (data?.auditedAt) {
        markAuditAsSeen(data.id, data.auditedAt);
      }
      setIsVaultOpen(true);
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ' : 'Erreur',
        message: err.message,
        type: 'error',
      });
    } finally {
      setIsVaultLoading(false);
    }
  };

  const totalPages = Math.ceil(totalStudents / pageSize) || 1;
  const rejectedCount = (stats?.byValidation?.REJECTED || 0) + (stats?.byValidation?.REVISION_REQUIRED || 0);
  const incompleteCount = (stats?.byCompleteness?.RED || 0) + (stats?.byCompleteness?.GREY || 0);

  return (
    <div
      className="min-h-screen bg-slate-50 dark:bg-[#000000] text-slate-900 dark:text-white flex flex-col md:flex-row selection:bg-[#007AFF]/20 transition-all duration-300"
      dir={dir}
    >
      {/* Dynamic Island Notification Toast */}
      <div className="print:hidden">
        <DynamicIslandToast toast={toast} onDismiss={() => setToast(null)} />
      </div>

      {/* ========================================================================= */}
      {/* iPadOS TRANSLUCENT LEFT SIDEBAR */}
      {/* ========================================================================= */}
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

        {/* Brand Header */}
        <div className="space-y-5 overflow-y-auto overflow-x-hidden no-scrollbar">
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
                {user?.center ? localizeField(user.center) : (lang === 'ar' ? 'المركز الجامعي للتعليم المتواصل' : 'Centre Régional')}
              </h1>
              <p
                className={`text-[11px] text-slate-500 dark:text-slate-400 truncate leading-tight ${isRtl ? '' : 'font-arabic'}`}
                title={user?.center ? (isRtl ? (user.center.nameFr || '') : (user.center.nameAr || '')) : (isRtl ? 'جامعة التكوين المتواصل' : 'Université de la Formation Continue')}
              >
                {user?.center ? (isRtl ? (user.center.nameFr || '') : (user.center.nameAr || '')) : (isRtl ? 'جامعة التكوين المتواصل' : 'Université de la Formation Continue')}
              </p>
            </div>
          </div>

          {/* Center Degree Cycle Indicator Pill */}
          <div
            className={`px-1 space-y-1.5 transition-all duration-200 ${
              isCollapsed ? 'flex flex-col items-center' : 'block'
            }`}
          >
            {!isCollapsed && <RoleBadge role={user?.role} className="w-full" />}

            <AcademicYearPill
              academicYears={academicYears}
              selectedYearId={selectedYearId ? Number(selectedYearId) : null}
              activeYearLabel={activeYearLabel}
              onSelectYear={handleSelectYear}
              isCollapsed={isCollapsed}
              className="w-full"
            />
          </div>

          {/* iPadOS Nav Item List */}
          <nav
            className={`flex flex-col space-y-1 w-full ${
              isCollapsed ? 'items-center' : 'items-stretch'
            }`}
          >
            {/* Mode 1: Liste des Étudiants */}
            <button
              type="button"
              onClick={() => setMode('list')}
              title={isCollapsed ? t('navStudentsList') : undefined}
              className={`flex items-center rounded-2xl text-xs font-medium transition-all active:scale-[0.98] ${
                isCollapsed ? 'w-10 h-10 p-0 justify-center' : 'w-full px-3.5 py-2.5 justify-start gap-3'
              } ${
                activeMode === 'list'
                  ? 'bg-[#007AFF] text-white shadow-sm font-semibold'
                  : 'text-[#8E8E93] dark:text-[#98989D] hover:bg-black/5 dark:hover:bg-white/10 hover:text-[#1C1C1E] dark:hover:text-white'
              }`}
            >
              <LayoutList className="w-4 h-4 shrink-0" />
              <span
                className={`flex-1 text-start truncate transition-opacity duration-200 ${
                  isCollapsed ? 'hidden opacity-0 w-0' : 'inline opacity-100'
                }`}
              >
                {t('navStudentsList')}
              </span>
            </button>

            {/* Mode 2: Dépôt Express (Mode Focus) */}
            <button
              type="button"
              onClick={() => setMode('focus')}
              title={isCollapsed ? t('navFocusMode') : undefined}
              className={`flex items-center rounded-2xl text-xs font-medium transition-all active:scale-[0.98] ${
                isCollapsed ? 'w-10 h-10 p-0 justify-center relative' : 'w-full px-3.5 py-2.5 justify-start gap-3'
              } ${
                activeMode === 'focus'
                  ? 'bg-[#007AFF] text-white shadow-sm font-semibold'
                  : 'text-[#8E8E93] dark:text-[#98989D] hover:bg-black/5 dark:hover:bg-white/10 hover:text-[#1C1C1E] dark:hover:text-white'
              }`}
            >
              <Layers className="w-4 h-4 shrink-0" />
              {isCollapsed && incompleteCount > 0 && (
                <span className="absolute top-1 end-1 w-2 h-2 rounded-full bg-[#007AFF] ring-2 ring-white dark:ring-slate-950" />
              )}
              <div
                className={`flex-1 flex items-center justify-between min-w-0 transition-opacity duration-200 ${
                  isCollapsed ? 'hidden opacity-0 w-0' : 'flex opacity-100'
                }`}
              >
                <span className="text-start truncate">{t('navFocusMode')}</span>
                {incompleteCount > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold shrink-0 ${
                      activeMode === 'focus'
                        ? 'bg-white/20 text-white'
                        : 'bg-black/10 dark:bg-white/15 text-[#636366] dark:text-white'
                    }`}
                  >
                    {incompleteCount}
                  </span>
                )}
              </div>
            </button>

            {/* Mode 3: À Corriger SDED */}
            <button
              type="button"
              onClick={() => setMode('rejected')}
              title={isCollapsed ? t('navRejectedSded') : undefined}
              className={`flex items-center rounded-2xl text-xs font-medium transition-all active:scale-[0.98] ${
                isCollapsed ? 'w-10 h-10 p-0 justify-center relative' : 'w-full px-3.5 py-2.5 justify-start gap-3'
              } ${
                activeMode === 'rejected'
                  ? 'bg-[#FF3B30] text-white shadow-sm font-semibold'
                  : 'text-[#8E8E93] dark:text-[#98989D] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] dark:hover:text-[#FF453A]'
              }`}
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              {isCollapsed && rejectedCount > 0 && (
                <span className="absolute top-1 end-1 w-2 h-2 rounded-full bg-[#FF3B30] animate-pulse ring-2 ring-white dark:ring-slate-950" />
              )}
              <div
                className={`flex-1 flex items-center justify-between min-w-0 transition-opacity duration-200 ${
                  isCollapsed ? 'hidden opacity-0 w-0' : 'flex opacity-100'
                }`}
              >
                <span className="text-start truncate">{t('navRejectedSded')}</span>
                {rejectedCount > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold shrink-0 ${
                      activeMode === 'rejected'
                        ? 'bg-white/25 text-white'
                        : 'bg-[#FF3B30] text-white shadow-xs animate-pulse'
                    }`}
                  >
                    {rejectedCount}
                  </span>
                )}
              </div>
            </button>

          </nav>
        </div>

        {/* Operator Appearance & Consolidated Account Controls */}
        <div className="pt-3 border-t border-slate-200 dark:border-zinc-800/40 space-y-2.5 mt-auto">
          {/* Theme Switcher */}
          <div
            className={`flex items-center transition-all duration-200 ${
              isCollapsed ? 'justify-center py-1' : 'justify-between px-1'
            }`}
          >
            {!isCollapsed && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {t('navAppearance')}
              </span>
            )}
            <ThemeToggle />
          </div>

          {/* Flattened User Profile & Permanent Logout Footer */}
          <UserNavDropdown
            user={user}
            userRoleLabel={lang === 'ar' ? 'مشغل المركز الجامعي' : 'Opérateur Centre Régional'}
            isCollapsed={isCollapsed}
            avatarBgColor="bg-[#007AFF]"
            onOpenProfile={() => setIsProfileOpen(true)}
            onLogout={handleLogout}
          />
        </div>
      </aside>

      {/* ========================================================================= */}
      {/* MAIN WORKSPACE VIEWPORT */}
      {/* ========================================================================= */}
      <main className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden print:h-auto print:overflow-visible">
        <div className="flex-1 min-w-0 overflow-y-auto flex flex-col print:overflow-visible print:h-auto">
          {/* Archive Banner in Center Mode */}
          {isArchivedMode && (
            <div className="shrink-0 m-4 sm:m-6 mb-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-indigo-500/15 to-amber-500/15 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs shadow-sm backdrop-blur-md">
              <div className="flex items-center gap-3">
                <span className="p-2 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0">
                  <Lock className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="font-bold text-sm">
                    {lang === 'ar'
                      ? `وضع الأرشيف (للقراءة فقط) - معاينة بيانات وتفاصيل الطلبة للسنة الجامعية ${selectedAcademicYear?.label}`
                      : `Mode Archive (Lecture seule) - Consultation des étudiants de la promotion ${selectedAcademicYear?.label}`}
                  </h3>
                  <p className="text-[11px] opacity-80">
                    {lang === 'ar'
                      ? 'هذه السنة الجامعية مغلقة ومؤرشفة رقمياً بصفة نهائية. التعديل ورفع الوثائق معطل.'
                      : 'Cette campagne est clôturée et archivée. La modification et le téléversement de documents sont désactivés.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const active = academicYears.find((y) => y.isCurrent);
                  if (active) handleSelectYear(active);
                }}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-black/60 border border-amber-500/40 text-amber-900 dark:text-amber-200 font-semibold text-xs hover:bg-amber-500/10 transition-all cursor-pointer shrink-0"
              >
                {lang === 'ar' ? 'العودة إلى الحملة النشطة' : 'Revenir à la campagne active'}
              </button>
            </div>
          )}
        {/* ========================================================================= */}
        {/* MODE 1: LISTE & COHORTE EXCEL */}
        {/* ========================================================================= */}
        {activeMode === 'list' && (
          <div className="w-full p-4 sm:p-6 space-y-4 flex-1 flex flex-col">
            {/* Apple Health-style iOS Widget KPI Grid (6 Clickable Cards or 6 Shimmer Skeletons) */}
            {isStatsLoading || !stats ? (
              <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col justify-between h-[126px] animate-pulse"
                  >
                    <div className="flex items-center justify-between">
                      <div className="h-3.5 w-20 bg-slate-200 dark:bg-zinc-950 rounded-md" />
                      <div className="w-2 h-2 rounded-full bg-slate-200 dark:bg-zinc-950" />
                    </div>
                    <div className="my-2">
                      <div className="h-7 w-16 bg-slate-200 dark:bg-zinc-950 rounded-lg" />
                    </div>
                    <div className="h-2.5 w-24 bg-slate-200/70 dark:bg-zinc-950 rounded-md" />
                  </div>
                ))}
              </section>
            ) : (
              <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
              {/* 1. Total Effectif */}
              <button
                type="button"
                onClick={() => updateUrlParams({ status: 'ALL', validation: 'ALL', page: '1' })}
                className={`p-4 sm:p-5 rounded-3xl bg-white dark:bg-transparent border text-start shadow-sm flex flex-col justify-between transition-all active:scale-[0.98] ${
                  completenessFilter === 'ALL' && validationFilter === 'ALL'
                    ? 'ring-2 ring-[#007AFF] dark:ring-[#0A84FF] border-transparent shadow-md'
                    : 'border-slate-200 dark:border-zinc-800/60 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t('totalHeadcount')}
                </span>
                <div className="my-2">
                  <span className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {stats?.total ?? '—'}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('allEnrolled')}
                </span>
              </button>

              {/* 2. Dossiers Complets (GREEN) */}
              <button
                type="button"
                onClick={() => updateUrlParams({ status: 'GREEN', validation: 'ALL', page: '1' })}
                className={`p-4 sm:p-5 rounded-3xl bg-white dark:bg-transparent border text-start shadow-sm flex flex-col justify-between relative overflow-hidden transition-all active:scale-[0.98] ${
                  completenessFilter === 'GREEN' && validationFilter === 'ALL'
                    ? 'ring-2 ring-emerald-500 dark:ring-emerald-400 border-transparent shadow-md'
                    : 'border-slate-200 dark:border-zinc-800/60 hover:border-emerald-500/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t('kpiCompleteDossiers')}
                  </span>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
                </div>
                <div className="my-2 flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-bold tracking-tight text-emerald-800 dark:text-emerald-300">
                    {stats?.byCompleteness?.GREEN ?? 0}
                  </span>
                  {stats?.total && stats.total > 0 && (
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {Math.round(((stats.byCompleteness.GREEN || 0) / stats.total) * 100)}%
                    </span>
                  )}
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    style={{
                      width: `${
                        stats?.total && stats.total > 0
                          ? ((stats.byCompleteness.GREEN || 0) / stats.total) * 100
                          : 0
                      }%`,
                    }}
                    className="h-full bg-emerald-500 dark:bg-emerald-400 rounded-full transition-all duration-500"
                  />
                </div>
              </button>

              {/* 3. Dossiers Partiels (GREY) */}
              <button
                type="button"
                onClick={() => updateUrlParams({ status: 'GREY', validation: 'ALL', page: '1' })}
                className={`p-4 sm:p-5 rounded-3xl bg-white dark:bg-transparent border text-start shadow-sm flex flex-col justify-between transition-all active:scale-[0.98] ${
                  completenessFilter === 'GREY' && validationFilter === 'ALL'
                    ? 'ring-2 ring-amber-500 dark:ring-amber-400 border-transparent shadow-md'
                    : 'border-slate-200 dark:border-zinc-800/60 hover:border-amber-500/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t('statusPartial')}
                  </span>
                  <span className="w-2 h-2 rounded-full bg-amber-500 dark:bg-amber-400" />
                </div>
                <div className="my-2">
                  <span className="text-2xl sm:text-3xl font-bold tracking-tight text-amber-900 dark:text-amber-300">
                    {stats?.byCompleteness?.GREY ?? 0}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('depositInProgress')}
                </span>
              </button>

              {/* 4. Dossiers Incomplets (RED) */}
              <button
                type="button"
                onClick={() => updateUrlParams({ status: 'RED', validation: 'ALL', page: '1' })}
                className={`p-4 sm:p-5 rounded-3xl bg-white dark:bg-transparent border text-start shadow-sm flex flex-col justify-between transition-all active:scale-[0.98] ${
                  completenessFilter === 'RED' && validationFilter === 'ALL'
                    ? 'ring-2 ring-rose-500 dark:ring-rose-400 border-transparent shadow-md'
                    : 'border-slate-200 dark:border-zinc-800/60 hover:border-rose-500/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t('kpiIncompleteDossiers')}
                  </span>
                  <span className="w-2 h-2 rounded-full bg-rose-500 dark:bg-rose-400" />
                </div>
                <div className="my-2">
                  <span className="text-2xl sm:text-3xl font-bold tracking-tight text-rose-800 dark:text-rose-300">
                    {stats?.byCompleteness?.RED ?? 0}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('noScanDeposited')}
                </span>
              </button>

              {/* 5. Dossiers Rejetés (À corriger) in iOS System Red */}
              <button
                type="button"
                onClick={() => updateUrlParams({ status: 'ALL', validation: 'CORRECTION_REQUIRED', page: '1' })}
                className={`p-4 sm:p-5 rounded-3xl bg-rose-500/10 dark:bg-rose-500/15 border text-start shadow-sm flex flex-col justify-between transition-all active:scale-[0.98] ${
                  validationFilter === 'CORRECTION_REQUIRED'
                    ? 'ring-2 ring-rose-500 dark:ring-rose-400 border-transparent shadow-md'
                    : 'border-rose-200 dark:border-rose-500/40 hover:border-rose-300 dark:hover:border-rose-500/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-rose-800 dark:text-rose-300">
                    {t('navRejectedSded')}
                  </span>
                  <span className="w-2 h-2 rounded-full bg-rose-500 dark:bg-rose-400 animate-ping" />
                </div>
                <div className="my-2">
                  <span className="text-2xl sm:text-3xl font-bold tracking-tight text-rose-800 dark:text-rose-300">
                    {rejectedCount}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-rose-700/90 dark:text-rose-300/90">
                  {t('rejectedByAudit')}
                </span>
              </button>

              {/* 6. Validés SDED */}
              <button
                type="button"
                onClick={() => updateUrlParams({ status: 'ALL', validation: 'VALIDATED', page: '1' })}
                className={`p-4 sm:p-5 rounded-3xl bg-white dark:bg-transparent border text-start shadow-sm flex flex-col justify-between transition-all active:scale-[0.98] ${
                  validationFilter === 'VALIDATED'
                    ? 'ring-2 ring-blue-500 dark:ring-blue-400 border-transparent shadow-md'
                    : 'border-slate-200 dark:border-zinc-800/60 hover:border-blue-500/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t('kpiValidatedSded')}
                  </span>
                  <CheckCircle2 className="w-4 h-4 text-[#007AFF] dark:text-[#0A84FF]" />
                </div>
                <div className="my-2">
                  <span className="text-2xl sm:text-3xl font-bold tracking-tight text-blue-800 dark:text-blue-300">
                    {stats?.byValidation?.VALIDATED ?? 0}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('certifiedCompliant')}
                </span>
              </button>
            </section>
          )}

            {/* Filter Bar: Unified Toolbar matching Auditor View */}
            <div className="shrink-0 flex flex-row items-center gap-3 overflow-x-auto scrollbar-hide w-full p-2.5 sm:px-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none">
              {/* Spotlight Search Bar */}
              <div className="relative w-56 sm:w-64 lg:w-72 shrink-0">
                <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500" />
                <input
                  type="text"
                  placeholder={t('searchPlaceholderStudents')}
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="w-full h-8 ps-9 pe-7 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-[#007AFF]"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput('')}
                    className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-900 dark:hover:text-white p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Completeness Control */}
              <div className="shrink-0">
                <IOSSegmentedControl
                  size="sm"
                  options={[
                    { value: 'ALL', label: t('allStatuses'), count: stats?.total },
                    { value: 'GREEN', label: t('statusComplete'), count: stats?.byCompleteness?.GREEN },
                    { value: 'GREY', label: t('statusPartial'), count: stats?.byCompleteness?.GREY },
                    { value: 'RED', label: t('statusIncomplete'), count: stats?.byCompleteness?.RED },
                  ]}
                  value={completenessFilter}
                  onChange={(val) => updateUrlParams({ status: val, page: '1' })}
                />
              </div>

              {/* Validation SDED Filter Pill Bar */}
              <div className="shrink-0 flex items-center p-1 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs">
                {[
                  { value: 'ALL', label: t('allStatuses'), count: undefined, badgeColor: '' },
                  {
                    value: 'CORRECTION_REQUIRED',
                    label: t('statusRejected'),
                    count: rejectedCount,
                    badgeColor: 'bg-[#FF3B30] text-white',
                  },
                  {
                    value: 'PENDING_AUDIT',
                    label: t('statusPendingAudit'),
                    count: stats?.byValidation?.PENDING_AUDIT || 0,
                    badgeColor: 'bg-[#007AFF] text-white',
                  },
                  {
                    value: 'VALIDATED',
                    label: t('statusValidated'),
                    count: stats?.byValidation?.VALIDATED || 0,
                    badgeColor: 'bg-[#34C759] text-white',
                  },
                ].map((pill) => {
                  const isSelected = validationFilter === pill.value;
                  return (
                    <button
                      key={pill.value}
                      type="button"
                      onClick={() => updateUrlParams({ validation: pill.value, page: '1' })}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium text-xs transition-all active:scale-95 ${
                        isSelected
                          ? 'bg-white dark:bg-[#2C2C2E] text-slate-900 dark:text-white shadow-xs font-semibold'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span>{pill.label}</span>
                      {pill.count !== undefined && (
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                            pill.badgeColor || 'bg-black/10 dark:bg-white/15'
                          }`}
                        >
                          {pill.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Total Results Counter Badge (Edge aligned) */}
              <div className="ms-auto ml-auto rtl:mr-auto rtl:ml-0 shrink-0 flex items-center gap-2 text-xs text-slate-500 dark:text-[#98989D]">
                <span className="px-3 py-1 rounded-full font-semibold bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF] border border-[#007AFF]/20 whitespace-nowrap">
                  {lang === 'ar' ? `${totalStudents} طالب مسجل` : `${totalStudents} dossier(s)`}
                </span>
              </div>
            </div>

            {/* Interactive Student Cohort Table */}
            <section className="flex-1 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none overflow-hidden flex flex-col">
              <div className="w-full overflow-x-auto overflow-y-visible border-collapse relative flex-1">
                <table className="w-full text-start text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50 dark:bg-black/60 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-semibold whitespace-nowrap">
                      <th className="px-3.5 py-3.5 text-start whitespace-nowrap">{t('colMatricule')}</th>
                      <th className="px-3.5 py-3.5 text-start whitespace-nowrap">{t('colStudentName')}</th>
                      <th className="px-3.5 py-3.5 text-start max-w-[180px]">{t('colSpecialty')}</th>
                      <th className="px-2.5 py-3.5 text-center whitespace-nowrap">{t('colLevel')}</th>
                      <th className="px-2.5 py-3.5 text-center whitespace-nowrap">{t('colBacVerification')}</th>
                      <th className="px-2.5 py-3.5 text-center whitespace-nowrap">{t('colCompleteness')}</th>
                      <th className="px-3.5 py-3.5 text-start whitespace-nowrap min-w-[160px]">{t('colValidation')}</th>
                      <th className="px-3.5 py-3.5 text-end whitespace-nowrap sticky right-0 rtl:right-auto rtl:left-0 inset-inline-end-0 z-10 bg-slate-50 dark:bg-black/60 border-l rtl:border-l-0 rtl:border-r border-slate-200 dark:border-zinc-800/40">{t('colActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/40">
                    {isListLoading ? (
                      Array.from({ length: 6 }).map((_, idx) => (
                        <tr key={idx} className="animate-pulse">
                          {/* Matricule & Bac */}
                          <td className="px-3.5 py-4 align-middle">
                            <div className="h-4 w-24 bg-slate-200 dark:bg-zinc-950 rounded mb-1.5" />
                            <div className="h-3 w-14 bg-slate-200/60 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Identité Étudiant */}
                          <td className="px-3.5 py-4 align-middle">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-zinc-950 shrink-0" />
                              <div className="space-y-1.5">
                                <div className="h-3.5 w-28 bg-slate-200 dark:bg-zinc-950 rounded" />
                                <div className="h-3 w-16 bg-slate-200/60 dark:bg-zinc-950 rounded" />
                              </div>
                            </div>
                          </td>
                          {/* Spécialité */}
                          <td className="px-3.5 py-4 align-middle">
                            <div className="h-4 w-28 bg-slate-200 dark:bg-zinc-950 rounded" />
                          </td>
                          {/* Cycle */}
                          <td className="px-2.5 py-4 text-center align-middle">
                            <div className="h-5 w-16 bg-slate-200 dark:bg-zinc-950 rounded-full mx-auto" />
                          </td>
                          {/* Triage Bac */}
                          <td className="px-2.5 py-4 text-center align-middle">
                            <div className="h-5 w-16 bg-slate-200 dark:bg-zinc-950 rounded-full mx-auto" />
                          </td>
                          {/* Complétude */}
                          <td className="px-2.5 py-4 text-center align-middle">
                            <div className="h-5 w-16 bg-slate-200 dark:bg-zinc-950 rounded-full mx-auto" />
                          </td>
                          {/* Validation SDED */}
                          <td className="px-3.5 py-4 text-start align-middle min-w-[160px]">
                            <div className="h-5 w-20 bg-slate-200 dark:bg-zinc-950 rounded-full" />
                          </td>
                          {/* Actions */}
                          <td className="px-3.5 py-4 text-end sticky right-0 rtl:right-auto rtl:left-0 inset-inline-end-0 z-10 bg-white dark:bg-black border-l rtl:border-l-0 rtl:border-r border-slate-200 dark:border-zinc-800/40 align-middle">
                            <div className="h-8 w-24 bg-slate-200 dark:bg-zinc-950 rounded-xl ms-auto" />
                          </td>
                        </tr>
                      ))
                    ) : students.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-16 text-center text-slate-400">
                          {t('noStudentsMatchingFilters')}
                        </td>
                      </tr>
                    ) : (
                      students.map((student) => {
                        const isRejectedOrRevision =
                          student.validationStatus === 'REJECTED' ||
                          student.validationStatus === 'REVISION_REQUIRED';
                        const isUnread = isUnreadAudit(student);

                        return (
                          <tr
                            key={student.id}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setContextMenu({
                                x: e.clientX,
                                y: e.clientY,
                                student,
                              });
                            }}
                            className={`group transition-colors ${
                              isRejectedOrRevision
                                ? 'bg-rose-500/[0.04] dark:bg-rose-500/[0.08] hover:bg-rose-500/[0.08] dark:hover:bg-rose-500/[0.12]'
                                : 'hover:bg-slate-50/80 dark:hover:bg-zinc-900/40'
                            }`}
                          >
                            {/* Matricule & Bac */}
                            <td className="px-3.5 py-3 font-mono font-medium text-slate-900 dark:text-white whitespace-nowrap align-middle">
                              <div className="whitespace-nowrap">{student.matricule}</div>
                              {student.bacYear && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                  {lang === 'ar' ? `بكالوريا ${student.bacYear}` : `Bac ${student.bacYear}`}
                                </div>
                              )}
                            </td>

                            {/* Bilingual Identity */}
                            <td className="px-3.5 py-3 whitespace-nowrap align-middle">
                              <div className="flex items-center gap-2 whitespace-nowrap">
                                <div className="font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                  {isRtl
                                    ? `${student.lastNameAr || student.lastNameFr} ${student.firstNameAr || student.firstNameFr}`
                                    : `${student.lastNameFr} ${student.firstNameFr}`}
                                </div>
                                {student.isForeign && <ForeignStudentBadge />}
                                {commentsMap[student.id] && (
                                  <StudentCommentIndicator
                                    content={commentsMap[student.id].content}
                                    updatedAt={commentsMap[student.id].updatedAt}
                                    onClick={() => {
                                      setCommentModalStudent(student);
                                      setIsCommentModalOpen(true);
                                    }}
                                  />
                                )}
                                {isUnread && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FF3B30]/15 text-[#FF3B30] dark:bg-[#FF453A]/20 dark:text-[#FF453A] animate-pulse whitespace-nowrap shrink-0">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#FF3B30] dark:bg-[#FF453A]" />
                                    {t('statusNew')}
                                  </span>
                                )}
                              </div>
                              <div className={`text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap ${isRtl ? '' : 'font-arabic'}`}>
                                {isRtl
                                  ? `${student.lastNameFr} ${student.firstNameFr}`
                                  : `${student.lastNameAr} ${student.firstNameAr}`}
                              </div>
                            </td>

                            {/* Specialty & Domain */}
                            <td className="px-3.5 py-3 max-w-[180px] align-middle">
                              <div
                                className="font-medium text-slate-900 dark:text-white line-clamp-2 leading-snug break-words"
                                title={isRtl ? (student.specialtyAr || student.specialty) : student.specialty}
                              >
                                {isRtl ? (student.specialtyAr || student.specialty) : student.specialty}
                              </div>
                              {student.domainAr && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-arabic truncate max-w-[180px] mt-0.5">
                                  {student.domainAr}
                                </div>
                              )}
                            </td>

                            {/* Cycle */}
                            <td className="px-2.5 py-3 text-center whitespace-nowrap align-middle">
                              <LevelBadge level={student.level} size="sm" />
                            </td>

                            {/* 3-Tier Bac Triage Badge */}
                            <td className="px-2.5 py-3 text-center whitespace-nowrap align-middle">
                              <BacMethodBadge method={student.bacMethod} size="sm" />
                            </td>

                            {/* Completeness Pill */}
                            <td className="px-2.5 py-3 text-center whitespace-nowrap align-middle">
                              <CompletenessBadge status={student.completenessStatus} size="sm" />
                            </td>

                            {/* Validation Status */}
                            <td className="px-3.5 py-3 text-start align-middle min-w-[160px]">
                              <div className="flex flex-col gap-1 items-start whitespace-nowrap">
                                <div className="flex items-center gap-1.5 whitespace-nowrap">
                                  <ValidationBadge status={student.validationStatus} size="sm" />
                                  {isUnread && (
                                    <span
                                      className="w-2 h-2 rounded-full bg-[#FF3B30] dark:bg-[#FF453A] animate-ping shrink-0"
                                      title={lang === 'ar' ? 'قرار تدقيق غير مقروء' : "Décision d'audit non consultée"}
                                    />
                                  )}
                                </div>
                                {isRejectedOrRevision && (student.rejectionReason || student.rejectionComment) && (() => {
                                  const primaryText = formatPrimaryRejectionReason(
                                    student.rejectionReason,
                                    student.rejectionComment,
                                    lang
                                  );
                                  const tooltipText = student.rejectionComment || student.rejectionReason || '';

                                  return (
                                    <span
                                      title={tooltipText}
                                      className="text-[10px] text-[#FF3B30] dark:text-[#FF453A] truncate max-w-[220px] font-medium whitespace-nowrap inline-block"
                                    >
                                      {lang === 'ar' ? 'سبب الرفض :' : 'Motif :'} {primaryText}
                                    </span>
                                  );
                                })()}
                              </div>
                            </td>

                            {/* Sticky Action Column */}
                            <td className={`px-3.5 py-3 text-end whitespace-nowrap sticky right-0 rtl:right-auto rtl:left-0 inset-inline-end-0 z-10 border-l rtl:border-l-0 rtl:border-r border-slate-200 dark:border-zinc-800/40 transition-colors align-middle ${
                              isRejectedOrRevision
                                ? 'bg-[#FFF8F8] dark:bg-[#201414] group-hover:bg-[#FEECEC] dark:group-hover:bg-[#2A1818]'
                                : 'bg-white dark:bg-transparent group-hover:bg-slate-50 dark:group-hover:bg-zinc-900/40'
                            }`}>
                              {isRejectedOrRevision ? (
                                <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenVault(student)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-[#007AFF]/10 text-slate-700 dark:text-slate-200 hover:text-[#007AFF] text-xs font-medium transition-all active:scale-95 whitespace-nowrap shrink-0"
                                    title={t('digitalVault')}
                                  >
                                    <span className="whitespace-nowrap">{t('vaultPill')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (student.auditedAt) markAuditAsSeen(student.id, student.auditedAt);
                                      updateUrlParams({
                                        mode: 'focus',
                                        studentId: String(student.id),
                                        deckFilter: 'REJECTED',
                                      });
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FF3B30] hover:bg-[#D70015] dark:bg-[#FF453A] dark:hover:bg-[#FF3B30] text-white text-xs font-semibold shadow-sm shadow-[#FF3B30]/30 transition-all active:scale-95 whitespace-nowrap shrink-0"
                                  >
                                    {isUnread && (
                                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse shrink-0" />
                                    )}
                                    <span className="whitespace-nowrap">{t('correctInFocusMode')}</span>
                                    <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180 shrink-0" />
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenVault(student)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#007AFF]/10 text-[#007AFF] hover:bg-[#007AFF] hover:text-white dark:bg-[#0A84FF]/20 dark:text-[#0A84FF] dark:hover:bg-[#0A84FF] dark:hover:text-white text-xs font-semibold transition-all active:scale-95 whitespace-nowrap shrink-0"
                                  >
                                    <span className="whitespace-nowrap">{t('digitalVault')}</span>
                                    <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180 shrink-0" />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Table Pagination Bar */}
              <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-200 dark:border-white/[0.08] text-xs text-[#8E8E93] dark:text-[#98989D]">
                <span>
                  {t('recordsTotal', { total: totalStudents, page, totalPages })}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => updateUrlParams({ page: String(page - 1) })}
                    title={t('previous')}
                    className="w-8 h-8 rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/10 text-[#1C1C1E] dark:text-white disabled:opacity-30 disabled:cursor-not-allowed hover:bg-black/10 active:scale-95 transition-all"
                  >
                    <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => updateUrlParams({ page: String(page + 1) })}
                    title={t('next')}
                    className="w-8 h-8 rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/10 text-[#1C1C1E] dark:text-white disabled:opacity-30 disabled:cursor-not-allowed hover:bg-black/10 active:scale-95 transition-all"
                  >
                    <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODE 2 & 3: Dépôt Express (Mode Focus) & À CORRIGER SDED */}
        {/* ========================================================================= */}
        {(activeMode === 'focus' || activeMode === 'rejected') && (
          <div className="flex-1 flex flex-col p-3 sm:p-4 space-y-3 min-h-0">
            {/* Top Queue & Control Bar */}
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-2.5 bg-white dark:bg-zinc-900/60 backdrop-blur-md p-3 rounded-2xl border border-slate-200 dark:border-zinc-800/60 shadow-sm">
              {/* Left: Deck Filters */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 dark:text-[#98989D] me-1">
                  {lang === 'ar' ? 'حزمة الملفات :' : 'File Deck :'}
                </span>
                {[
                  { value: 'INCOMPLETE_OR_PARTIAL', label: lang === 'ar' ? 'للاستكمال (افتراضي)' : 'À compléter (Défaut)' },
                  { value: 'RED', label: lang === 'ar' ? 'غير مكتمل فقط' : 'Incomplets uniquement' },
                  { value: 'GREY', label: lang === 'ar' ? 'جزئي فقط' : 'Partiels uniquement' },
                  {
                    value: 'REJECTED',
                    label: lang === 'ar' ? 'ملفات للتصحيح (SDED)' : 'À corriger (SDED)',
                    icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" />,
                    count: rejectedCount,
                  },
                  { value: 'ALL', label: lang === 'ar' ? 'الكل' : 'Tous' },
                ].map((f) => {
                  const isSelected = (activeMode === 'rejected' ? 'REJECTED' : deckFilter) === f.value;
                  return (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => {
                        if (activeMode === 'rejected' && f.value !== 'REJECTED') {
                          updateUrlParams({ mode: 'focus', deckFilter: f.value, studentId: null });
                        } else {
                          setDeckFilter(f.value as FocusDeckFilter);
                          updateUrlParams({ deckFilter: f.value, studentId: null });
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl font-medium text-xs transition-all active:scale-95 flex items-center gap-1.5 ${
                        isSelected
                          ? f.value === 'REJECTED'
                            ? 'bg-[#FF3B30] text-white font-semibold shadow-xs'
                            : 'bg-[#007AFF] text-white font-semibold shadow-xs'
                          : 'bg-slate-100 dark:bg-zinc-950/60 border border-slate-200 dark:border-zinc-800/60 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {'icon' in f && f.icon}
                      <span>{f.label}</span>
                      {f.count !== undefined && f.count > 0 && (
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                            isSelected ? 'bg-white/25 text-white' : 'bg-[#FF3B30] text-white'
                          }`}
                        >
                          {f.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Right: Quick Jump, Position Counter, Auto-Advance Switch */}
              <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto justify-between lg:justify-end">
                {/* Quick Student Search / Jump */}
                <div className="relative w-44 sm:w-56">
                  <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 dark:text-slate-500 pointer-events-none" />
                  <input
                    type="text"
                    placeholder={lang === 'ar' ? 'الانتقال إلى رقم التسجيل…' : 'Sauter vers un matricule…'}
                    value={focusSearchInput}
                    onChange={(e) => setFocusSearchInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && focusSearchInput.trim()) {
                        loadFocusQueue(deckFilter, focusSearchInput.trim());
                      }
                    }}
                    className="w-full h-8 ps-8 pe-7 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                  />
                  {focusSearchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setFocusSearchInput('');
                        loadFocusQueue(deckFilter, '');
                      }}
                      className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Specialty Filter Dropdown */}
                <div className="relative w-44 sm:w-56">
                  <GraduationCap className="absolute start-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 dark:text-slate-500 pointer-events-none" />
                  <select
                    id="focus-specialty-filter"
                    value={selectedSpecialty}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedSpecialty(val);
                      setFocusIndex(0);
                      updateUrlParams({ specialty: val || null });
                    }}
                    aria-label={t('allSpecialties')}
                    className="w-full h-8 ps-8 pe-6 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF] transition-all cursor-pointer truncate rtl:text-right"
                  >
                    <option value="" className="bg-white dark:bg-black/60 text-slate-900 dark:text-white">
                      {t('allSpecialties')}
                    </option>
                    {uniqueSpecialties.map((spec) => (
                      <option key={spec} value={spec} className="bg-white dark:bg-black/60 text-slate-900 dark:text-white">
                        {spec}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Auto-Advance Switch */}
                <label className="inline-flex items-center gap-2 cursor-pointer select-none text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={autoAdvance}
                    onChange={(e) => setAutoAdvance(e.target.checked)}
                    className="sr-only"
                  />
                  <div
                    className={`w-9 h-5 rounded-full transition-colors relative flex items-center px-0.5 border border-slate-200 dark:border-slate-700 ${
                      autoAdvance ? 'bg-[#34C759]' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-white shadow-md border border-black/5 dark:border-white/10 transition-transform ${
                        autoAdvance ? 'translate-x-4 rtl:-translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </div>
                  <span className="hidden sm:inline">{t('autoAdvance')}</span>
                </label>

                {/* Position Counter */}
                {focusQueue.length > 0 && (
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF] border border-[#007AFF]/20 font-mono">
                    {lang === 'ar' ? `طالب #${focusIndex + 1} من ${focusQueue.length}` : `Étudiant #${focusIndex + 1} sur ${focusQueue.length}`}
                  </span>
                )}
              </div>
            </div>

            {/* Split Screen Workstation: Left Checklist + Right Giant Dropzone & QuickLook */}
            {isFocusLoading ? (
              <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-0 animate-pulse">
                <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-zinc-900/60 backdrop-blur-md border border-slate-200 dark:border-zinc-800/60 shadow-none p-5 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-zinc-950" />
                    <div className="space-y-2 flex-1">
                      <div className="h-4 w-32 bg-slate-200 dark:bg-zinc-950 rounded" />
                      <div className="h-3 w-20 bg-slate-200/60 dark:bg-zinc-950 rounded" />
                    </div>
                  </div>
                  <div className="h-2 w-full bg-slate-200 dark:bg-zinc-950 rounded-full" />
                  <div className="space-y-2 pt-2">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="h-14 rounded-2xl bg-slate-100 dark:bg-zinc-800/50" />
                    ))}
                  </div>
                </div>
                <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-zinc-900/60 backdrop-blur-md border border-slate-200 dark:border-zinc-800/60 shadow-none flex flex-col items-center justify-center p-8">
                  <Loader2 className="w-8 h-8 animate-spin text-[#007AFF] mb-3" />
                  <div className="h-4 w-40 bg-slate-200 dark:bg-zinc-950 rounded" />
                </div>
              </div>
            ) : !inspectedStudent ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center rounded-3xl bg-white dark:bg-zinc-900/60 backdrop-blur-md border border-slate-200 dark:border-zinc-800/60 shadow-none">
                <div className="w-16 h-16 rounded-3xl bg-[#34C759]/10 text-[#34C759] flex items-center justify-center mb-4">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold text-[#1C1C1E] dark:text-white">
                  {lang === 'ar' ? 'حزمة الإيداع السريع فارغة' : 'File de Dépôt Express vide'}
                </h3>
                <p className="text-xs text-[#8E8E93] dark:text-[#98989D] max-w-sm mt-1">
                  {lang === 'ar'
                    ? 'جميع الملفات في هذا التصنيف مكتملة. يرجى اختيار تصنيف آخر أو العودة إلى القائمة العامة.'
                    : 'Tous les dossiers de ce filtre sont complets. Choisissez un autre filtre ou consultez la liste générale.'}
                </p>
                <button
                  type="button"
                  onClick={() => setMode('list')}
                  className="mt-4 px-4 py-2 rounded-2xl bg-[#007AFF] text-white text-xs font-semibold active:scale-95 transition-all"
                >
                  {t('viewCohortList')}
                </button>
              </div>
            ) : (
              <div
                key={`${inspectedStudent.id}-${cardSlideDirection}`}
                className={`relative flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-0 ${
                  cardSlideDirection === 'prev' ? 'animate-cardSlidePrev' : 'animate-cardSlideNext'
                }`}
              >
                {isInspectedLoading && (
                  <div className="absolute inset-0 z-30 rounded-3xl bg-white/60 dark:bg-black/60 backdrop-blur-xs flex items-center justify-center animate-fadeIn">
                    <div className="p-4 rounded-2xl bg-white/95 dark:bg-black/95 shadow-xl border border-slate-200 dark:border-zinc-800/60 flex items-center gap-3 text-xs font-semibold text-slate-800 dark:text-slate-100">
                      <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />
                      <span>{t('loadingCandidate')}</span>
                    </div>
                  </div>
                )}
                {/* ========================================================================= */}
                {/* LEFT PANE (5 Cols): Candidate Identity & Tactile Upload Checklist */}
                {/* ========================================================================= */}
                <div className="lg:col-span-5 flex flex-col rounded-3xl bg-white dark:bg-zinc-900/60 backdrop-blur-md border border-slate-200 dark:border-zinc-800/60 shadow-md p-4 space-y-3 overflow-y-auto text-start">
                  {/* SDED Rejection Banner (Compact Alert Card) */}
                  {(inspectedStudent.validationStatus === 'REJECTED' ||
                    inspectedStudent.validationStatus === 'REVISION_REQUIRED') && (
                    <div
                      role="alert"
                      className="p-3 rounded-2xl bg-[#FF3B30]/10 dark:bg-[#FF453A]/15 border border-[#FF3B30]/30 dark:border-[#FF453A]/40 space-y-2 animate-fadeIn shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#D70015] dark:text-[#FF453A]">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{t('dossierRejectedSded')}</span>
                        </div>
                        {inspectedStudent.auditedAt && (
                          <span dir="ltr" className="text-[10px] text-[#8E8E93] dark:text-[#98989D] font-mono tabular-nums">
                            {formatDate(inspectedStudent.auditedAt)}
                          </span>
                        )}
                      </div>

                      {(inspectedStudent.rejectionReason || inspectedStudent.rejectionComment) && (() => {
                        const isCustom = isCustomRejectionReason(inspectedStudent.rejectionReason);
                        const primaryText = formatPrimaryRejectionReason(
                          inspectedStudent.rejectionReason,
                          inspectedStudent.rejectionComment,
                          lang
                        );

                        return (
                          <div className="p-2 rounded-xl bg-white/70 dark:bg-zinc-950/70 border border-[#FF3B30]/20 text-xs">
                            <span className="text-[10px] font-bold text-[#D70015] dark:text-[#FF453A] uppercase tracking-wider">
                              {lang === 'ar' ? 'سبب الرفض :' : 'Motif :'}
                            </span>{' '}
                            <span className="font-medium text-[#1C1C1E] dark:text-white">
                              {primaryText}
                            </span>
                            {!isCustom && inspectedStudent.rejectionComment && (
                              <p className="text-[11px] italic text-[#8E8E93] mt-0.5">
                                « {inspectedStudent.rejectionComment} »
                              </p>
                            )}
                          </div>
                        );
                      })()}

                      <div className="pt-1.5 flex items-center justify-between border-t border-[#FF3B30]/20">
                        <span className="text-[10px] text-[#8E8E93] dark:text-[#98989D]">
                          {lang === 'ar' ? 'يرجى استبدال الوثائق المطلوبة أدناه.' : 'Remplacez les pièces requises ci-dessous.'}
                        </span>
                        <button
                          type="button"
                          disabled={isResubmitting || inspectedStudent.completenessStatus !== 'GREEN'}
                          onClick={() => handleResubmitStudent(inspectedStudent.id)}
                          className="px-2.5 py-1 rounded-xl bg-[#007AFF] hover:bg-[#0066CC] text-white text-[11px] font-semibold shadow-xs flex items-center gap-1 active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {isResubmitting ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3 h-3" />
                          )}
                          <span>{t('resubmitForReaudit')}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Candidate Identity Header */}
                  {/* Candidate Identity Header */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E93] dark:text-[#98989D]">
                        {t('candidateForDegree')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <LevelBadge level={inspectedStudent.level} size="sm" />
                        <BacMethodBadge method={inspectedStudent.bacMethod} size="sm" />
                      </div>
                    </div>

                    {/* Bilingual Student Names Block (Unified) */}
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-xl font-bold tracking-tight text-[#1C1C1E] dark:text-white leading-snug">
                          {isRtl
                            ? `${inspectedStudent.lastNameAr || inspectedStudent.lastNameFr} ${inspectedStudent.firstNameAr || inspectedStudent.firstNameFr}`
                            : `${inspectedStudent.lastNameFr} ${inspectedStudent.firstNameFr}`}
                        </h2>
                        {inspectedStudent.isForeign && <ForeignStudentBadge size="md" />}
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
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-medium tracking-wide">
                        {isRtl
                          ? `${inspectedStudent.lastNameFr} ${inspectedStudent.firstNameFr}`
                          : `${inspectedStudent.lastNameAr} ${inspectedStudent.firstNameAr}`}
                      </p>
                    </div>

                    {/* Identity Details Card */}
                    <div className="rounded-2xl bg-white/70 dark:bg-zinc-950/70 border border-slate-200/80 dark:border-zinc-800/60 p-2.5 shadow-xs space-y-2">
                      {/* Row 1: Unified Long Matricule with Bac Year */}
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900/50 border border-slate-200/60 dark:border-zinc-800/40 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block mb-0.5">
                            {lang === 'ar' ? 'رقم التسجيل' : 'Matricule'}
                          </span>
                          <span dir="ltr" className="font-mono font-bold text-sm text-slate-900 dark:text-white block tabular-nums text-start">
                            {inspectedStudent.matricule}
                          </span>
                        </div>
                        {inspectedStudent.bacYear && (
                          <div className="px-2.5 py-1 rounded-xl bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF] text-xs font-semibold font-mono flex items-center gap-1">
                            <span>{lang === 'ar' ? 'بكالوريا' : 'Bac'}</span>
                            <span>{inspectedStudent.bacYear}</span>
                          </div>
                        )}
                      </div>

                      {/* Row 2: Specialty & Domain (Full Width, No Collisions) */}
                      <div className="p-2 rounded-xl bg-slate-50 dark:bg-zinc-900/50 border border-slate-200/60 dark:border-zinc-800/40 flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block">
                            {t('colSpecialite')}
                          </span>
                          <span
                            className="font-semibold text-xs text-slate-900 dark:text-white block truncate mt-0.5"
                            title={isRtl ? (inspectedStudent.specialtyAr || inspectedStudent.specialty) : inspectedStudent.specialty}
                          >
                            {isRtl ? (inspectedStudent.specialtyAr || inspectedStudent.specialty) : inspectedStudent.specialty}
                          </span>
                        </div>
                        {inspectedStudent.domainAr && (
                          <span className="shrink-0 px-2 py-0.5 rounded-lg text-[10px] font-medium bg-slate-200/60 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-arabic">
                            {inspectedStudent.domainAr}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Live Progress Bar (Clean BiDi isolation) */}
                    {(() => {
                      const uploadedRequiredCount = currentExpectedSlots
                        .filter((s) => s.isRequired)
                        .filter((s) => inspectedStudent.documents?.some((d) => d.documentTypeId === s.id && d.isCurrent)).length;
                      const totalRequiredCount = currentExpectedSlots.filter((s) => s.isRequired).length;
                      const percent = Math.round((uploadedRequiredCount / (totalRequiredCount || 1)) * 100);

                      return (
                        <div className="p-2.5 rounded-2xl bg-white/70 dark:bg-zinc-950/70 border border-slate-200/80 dark:border-zinc-800/60 space-y-2 shadow-xs">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-800 dark:text-slate-100 text-[11px]">
                              {lang === 'ar' ? 'تقدم الرقمنة' : 'Progression de numérisation'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span dir="ltr" className="font-mono font-bold text-[#007AFF] text-xs tabular-nums">
                                {uploadedRequiredCount} / {totalRequiredCount}
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                {lang === 'ar' ? 'وثائق' : 'pièces'}
                              </span>
                              <span dir="ltr" className="font-mono font-semibold text-slate-600 dark:text-slate-300 text-[11px] tabular-nums">
                                ({percent}%)
                              </span>
                            </div>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden">
                            <div
                              style={{ width: `${percent}%` }}
                              className={`h-full rounded-full transition-all duration-300 ${
                                percent === 100 ? 'bg-[#34C759]' : percent > 0 ? 'bg-[#FF9500]' : 'bg-[#FF3B30]'
                              }`}
                            />
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Interactive Required Pieces Block Grid */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-[#98989D]">
                      <div className="flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-[#007AFF]" />
                        <span>{lang === 'ar' ? `الوثائق المطلوبة (${currentExpectedSlots.length})` : `Pièces Requises (${currentExpectedSlots.length})`}</span>
                      </div>
                      <span className="text-[10px] font-normal text-slate-400 dark:text-slate-500">
                        {lang === 'ar' ? 'انقر للمعاينة أو الإيداع' : 'Cliquez pour inspecter ou déposer'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {currentExpectedSlots.map((slot) => {
                        const isSelected = selectedSlotId === slot.id;
                        const doc = inspectedStudent.documents?.find(
                          (d) => d.documentTypeId === slot.id && d.isCurrent,
                        );
                        const isUploading = uploadingSlotId === slot.id;

                        return (
                          <div
                            key={slot.id}
                            onClick={() => setSelectedSlotId(slot.id)}
                            className={`group relative p-2.5 rounded-2xl border transition-all cursor-pointer select-none flex flex-col justify-between ${
                              isSelected
                                ? 'ring-2 ring-[#007AFF] bg-white dark:bg-zinc-950 border-transparent shadow-sm'
                                : 'bg-slate-50 dark:bg-zinc-900/40 border-slate-200 dark:border-zinc-800/60 hover:border-slate-300 dark:hover:border-zinc-700 hover:bg-white dark:hover:bg-zinc-800/50'
                            }`}
                          >
                            {/* Top row: Title + Status Badge */}
                            <div className="flex items-start justify-between gap-1.5">
                              <span
                                className="text-xs font-semibold text-[#1C1C1E] dark:text-white line-clamp-2 flex-1 leading-snug"
                                title={getSlotName(slot)}
                              >
                                {getSlotName(slot)}
                              </span>

                              {isUploading ? (
                                <span className="shrink-0 px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#007AFF]/15 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF] flex items-center gap-1 animate-pulse font-mono">
                                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                  <span>{lang === 'ar' ? `v${doc ? doc.version + 1 : 1} جاري التشفير...` : `v${doc ? doc.version + 1 : 1} en cours d'encodage...`}</span>
                                </span>
                              ) : doc ? (
                                <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#34C759]/15 text-[#248A3D] dark:bg-[#30D158]/20 dark:text-[#30D158] flex items-center gap-0.5 font-mono">
                                  <Check className="w-3 h-3 stroke-[2.5]" />
                                  <span>v{doc.version}</span>
                                </span>
                              ) : slot.isRequired ? (
                                <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-[#FF3B30]/10 text-[#FF3B30] dark:bg-[#FF453A]/15 dark:text-[#FF453A]">
                                  {t('documentMissing')}
                                </span>
                              ) : (
                                <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-medium text-[#8E8E93] bg-black/5 dark:bg-white/10">
                                  {t('documentOptional')}
                                </span>
                              )}
                            </div>

                            {/* Bottom row: Requirement tag & Size/Meta */}
                            <div className="flex items-center justify-between text-[10px] mt-1.5 pt-1.5 border-t border-slate-200/60 dark:border-zinc-800/60">
                              {slot.isRequired ? (
                                <span className="font-semibold text-[#FF3B30] dark:text-[#FF453A]">
                                  {t('documentRequired')}
                                </span>
                              ) : (
                                <span className="text-[#8E8E93]">{t('documentOptional')}</span>
                              )}

                              {isUploading ? (
                                <span className="text-[9px] text-[#007AFF] font-medium flex items-center gap-1">
                                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                  <span>{t('encodingInProgress')}</span>
                                </span>
                              ) : doc ? (
                                <span className="font-mono text-[9px] text-[#8E8E93] truncate">
                                  <span dir="ltr" className="inline-block">
                                    {formatBytes(doc.sizeBytes)}
                                  </span>
                                </span>
                              ) : (
                                <span className="text-[9px] text-[#007AFF] opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1">
                                  <span>{t('depositPiece')}</span>
                                  <ArrowRight className="w-2.5 h-2.5 rtl:rotate-180" />
                                </span>
                              )}
                            </div>

                            {/* Direct drop or click file input on slot */}
                            <label
                              onClick={(e) => e.stopPropagation()}
                              className="sr-only cursor-pointer"
                            >
                              <input
                                type="file"
                                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                disabled={isUploading || isDossierLocked(inspectedStudent)}
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) handleUploadDocument(inspectedStudent.id, slot.id, f);
                                }}
                                className="sr-only"
                              />
                            </label>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* ========================================================================= */}
                {/* RIGHT PANE (7 Cols): Giant Dropzone or Live QuickLook PDF Inspector */}
                {/* ========================================================================= */}
                <div className="lg:col-span-7 flex flex-col rounded-3xl bg-white dark:bg-zinc-900/60 backdrop-blur-md border border-slate-200 dark:border-zinc-800/60 shadow-md overflow-hidden min-h-[480px]">
                  {activeDoc ? (
                    /* CASE A: DOCUMENT ALREADY EXISTS -> LIVE QUICKLOOK PDF INSPECTOR */
                    <div className="flex-1 flex flex-col min-h-0 bg-slate-100 dark:bg-zinc-950/40">
                      {/* Replacement Drop Bar */}
                      {isDossierLocked(inspectedStudent) ? lockedNotice : (
                      <label className="px-4 py-2 bg-[#007AFF]/5 dark:bg-[#0A84FF]/10 border-b border-[#007AFF]/15 flex items-center justify-between text-xs cursor-pointer hover:bg-[#007AFF]/10 transition-colors shrink-0">
                        <div className="flex items-center gap-2 text-[#007AFF] font-medium">
                          <UploadCloud className="w-4 h-4" />
                          <span>
                            {lang === 'ar'
                              ? `استبدال الصورة بمسح ضوئي جديد (النسخة v${activeDoc.version + 1})`
                              : `Remplacer cette image par un nouveau scan (Version v${activeDoc.version + 1})`}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#007AFF] underline">{t('browseOrDrop')}</span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          disabled={uploadingSlotId === activeSlot?.id}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f && activeSlot) handleUploadDocument(inspectedStudent.id, activeSlot.id, f);
                          }}
                          className="sr-only"
                        />
                      </label>
                      )}

                      {/* PDF Document Viewer (Native Toolbar & Full Canvas) */}
                      <div className="flex-1 min-h-0 overflow-hidden flex items-center justify-center bg-black">
                        <DocumentViewer
                          documentUrl={getDocumentStreamUrl(
                            inspectedStudent.id,
                            activeDoc.id,
                          )}
                          title={activeDoc.originalFilename}
                          mimeType={activeDoc.mimeType}
                        />
                      </div>
                    </div>
                  ) : (
                    isDossierLocked(inspectedStudent) ? (
                      <div className="flex-1 flex flex-col">{lockedNotice}</div>
                    ) : (
                    /* CASE B: SLOT IS EMPTY -> GIANT TACTILE DRAG & DROP TARGET ZONE */
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingOverTarget(true);
                      }}
                      onDragLeave={() => setIsDraggingOverTarget(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingOverTarget(false);
                        const file = e.dataTransfer.files?.[0];
                        if (file && activeSlot) {
                          handleUploadDocument(inspectedStudent.id, activeSlot.id, file);
                        }
                      }}
                      className="flex-1 flex flex-col p-6 items-center justify-center"
                    >
                      <label
                        className={`w-full h-full min-h-[420px] rounded-3xl border-2 border-dashed flex flex-col items-center justify-center p-8 text-center cursor-pointer transition-all ${
                          isDraggingOverTarget
                            ? 'border-[#007AFF] bg-[#007AFF]/15 scale-[1.01]'
                            : 'border-dashed border-slate-300 dark:border-zinc-700/60 bg-white dark:bg-zinc-950/40 hover:border-[#007AFF]/60 hover:bg-[#007AFF]/5'
                        }`}
                      >
                        {uploadingSlotId === activeSlot?.id ? (
                          <div className="space-y-3">
                            <Loader2 className="w-12 h-12 animate-spin text-[#007AFF] mx-auto" />
                            <h4 className="text-base font-bold text-[#1C1C1E] dark:text-white">
                              {lang === 'ar' ? 'جاري الرفع والتحقق من سلامة الوثيقة…' : 'Téléversement et vérification du document en cours…'}
                            </h4>
                            <p className="text-xs text-[#8E8E93]">
                              {lang === 'ar' ? 'الأرشفة الرقمية والتحقق من اكتمال الملف.' : 'Archivage sécurisé et contrôle de complétude.'}
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-4 max-w-md">
                            <div className="w-16 h-16 rounded-3xl bg-[#007AFF]/10 dark:bg-[#0A84FF]/20 text-[#007AFF] dark:text-[#0A84FF] flex items-center justify-center mx-auto shadow-sm">
                              <UploadCloud className="w-8 h-8 stroke-[2]" />
                            </div>

                            <div>
                              <p className="text-xs uppercase tracking-wider text-[#8E8E93] font-semibold">
                                {lang === 'ar' ? 'إيداع سريع • الوثيقة المحددة' : 'Dépôt Express • Pièce sélectionnée'}
                              </p>
                              <h3 className="text-xl font-bold tracking-tight text-[#1C1C1E] dark:text-white mt-1">
                                {getSlotName(activeSlot)}
                              </h3>
                              <p className="text-xs text-[#8E8E93] dark:text-[#98989D] mt-1 leading-relaxed">
                                {lang === 'ar'
                                  ? 'اسحب وأفلت صورة المسح الضوئي هنا (JPG، PNG)، أو انقر للتصفح من جهازك.'
                                  : 'Glissez-déposez l’image du scan ici (JPG, PNG), ou cliquez pour parcourir vos fichiers locaux.'}
                              </p>
                            </div>

                            <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#007AFF] hover:bg-[#0066CC] text-white text-xs font-semibold shadow-md shadow-[#007AFF]/25 transition-all active:scale-95">
                              <Plus className="w-4 h-4" />
                              <span>{lang === 'ar' ? 'اختيار صورة' : 'Sélectionner l’image'}</span>
                            </div>

                            <p className="text-[11px] text-[#8E8E93] dark:text-[#98989D]">
                              {lang === 'ar'
                                ? 'صور JPG / PNG / WEBP • تأكيد رقمي فوري • تقدم تلقائي ذكي'
                                : 'Images JPG / PNG / WEBP • Validation numérique immédiate • Smart auto-avance'}
                            </p>
                          </div>
                        )}

                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          disabled={uploadingSlotId === activeSlot?.id}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f && activeSlot) handleUploadDocument(inspectedStudent.id, activeSlot.id, f);
                          }}
                          className="sr-only"
                        />
                      </label>
                    </div>
                    )
                  )}
                </div>
              </div>
            )}

            {/* Bottom Navigation Dock in Mode Focus */}
            {inspectedStudent && (
              <div className="p-3.5 bg-white dark:bg-zinc-900/60 backdrop-blur-md rounded-3xl border border-slate-200 dark:border-zinc-800/60 flex items-center justify-between gap-3 shadow-md">
                <button
                  type="button"
                  disabled={focusIndex === 0}
                  onClick={handlePrevStudent}
                  className="px-4 py-2 rounded-2xl bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700/80 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5 active:scale-95 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
                  <span>{t('previous')}</span>
                </button>

                {/* Status Indicator */}
                <div className="flex items-center gap-2">
                  {inspectedStudent.completenessStatus === 'GREEN' ? (
                    <span className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#34C759]/15 text-[#248A3D] dark:bg-[#30D158]/20 dark:text-[#30D158] border border-[#34C759]/30 flex items-center gap-1.5 animate-fadeIn">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{t('readyForSdedAudit')}</span>
                    </span>
                  ) : (
                    <span className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#FF9500]/15 text-[#B26A00] dark:bg-[#FF9F0A]/20 dark:text-[#FF9F0A] border border-[#FF9500]/30 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4" />
                      <span>{t('incompleteScanRequired')}</span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleNextStudent}
                  className="px-4 py-2 rounded-2xl bg-[#007AFF] hover:bg-[#0066CC] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                >
                  <span>{t('passNext')}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </button>
              </div>
            )}
          </div>
        )}
        </div>
      </main>

      {/* Visual Document Vault Slide-Over Sheet (from List mode) */}
      <IOSSheet
        isOpen={isVaultOpen}
        onClose={() => {
          setIsVaultOpen(false);
          setIsPreviewOpen(false);
          setPreviewDocument(null);
        }}
        title={
          vaultStudent
            ? (isRtl
                ? `${vaultStudent.lastNameAr || vaultStudent.lastNameFr} ${vaultStudent.firstNameAr || vaultStudent.firstNameFr} (${vaultStudent.matricule})`
                : `${vaultStudent.lastNameFr} ${vaultStudent.firstNameFr} (${vaultStudent.matricule})`)
            : (lang === 'ar' ? 'الخزينة الرقمية' : 'Coffre Numérique')
        }
        subtitle={
          vaultStudent
            ? `${isRtl ? (vaultStudent.specialtyAr || vaultStudent.specialty) : vaultStudent.specialty} • ${lang === 'ar' ? 'بكالوريا' : 'Bac'} ${vaultStudent.bacYear} (${vaultStudent.level})${vaultStudent.isForeign ? (lang === 'ar' ? ' • 🌍 طالب أجنبي' : ' • 🌍 Étudiant étranger') : ''}`
            : undefined
        }
      >
        {isVaultLoading ? (
          <div className="py-20 text-center text-[#8E8E93]">
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-[#007AFF]" />
            {lang === 'ar' ? 'جاري تحميل الوثائق المرقمنة…' : 'Chargement des pièces numérisées…'}
          </div>
        ) : vaultStudent ? (
          <div className="space-y-6">
            {/* Red Rejection Notice */}
            {(vaultStudent.validationStatus === 'REJECTED' ||
              vaultStudent.validationStatus === 'REVISION_REQUIRED') && (
              <div
                role="alert"
                className="p-4 rounded-3xl bg-[#FF3B30]/10 dark:bg-[#FF453A]/15 border-2 border-[#FF3B30]/30 dark:border-[#FF453A]/40 space-y-3"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-[#D70015] dark:text-[#FF453A]">
                  <AlertCircle className="w-5 h-5 shrink-0" />
                  <span>{t('dossierRejectedSded')}</span>
                </div>

                {(vaultStudent.rejectionReason || vaultStudent.rejectionComment) && (() => {
                  const isCustom = isCustomRejectionReason(vaultStudent.rejectionReason);
                  const primaryText = formatPrimaryRejectionReason(
                    vaultStudent.rejectionReason,
                    vaultStudent.rejectionComment,
                    lang
                  );

                  return (
                    <>
                      <div className="p-3 rounded-2xl bg-white/70 dark:bg-zinc-950/70 border border-[#FF3B30]/20 text-xs">
                        <span className="font-bold text-[#D70015] dark:text-[#FF453A] uppercase tracking-wider">
                          {lang === 'ar' ? 'أسباب الرفض :' : 'Motifs :'}
                        </span>
                        <p className="mt-0.5 text-slate-900 dark:text-white font-medium">{primaryText}</p>
                      </div>

                      {!isCustom && vaultStudent.rejectionComment && (
                        <div className="p-3 rounded-2xl bg-white/70 dark:bg-zinc-950/70 border border-[#FF3B30]/20 text-xs">
                          <span className="font-bold text-[#8E8E93] uppercase tracking-wider">
                            {lang === 'ar' ? 'تعليمات المدقق :' : "Instructions de l'auditeur :"}
                          </span>
                          <p className="italic mt-0.5">« {vaultStudent.rejectionComment} »</p>
                        </div>
                      )}
                    </>
                  );
                })()}

                <button
                  type="button"
                  disabled={isResubmitting || vaultStudent.completenessStatus !== 'GREEN'}
                  onClick={() => handleResubmitStudent(vaultStudent.id)}
                  className="w-full h-11 rounded-2xl bg-[#007AFF] text-white font-semibold text-xs flex items-center justify-center gap-2 active:scale-95 disabled:opacity-40"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>{t('resubmitForReaudit')}</span>
                </button>
              </div>
            )}

            {/* Student Status Summary Card */}
            <div className="p-4 rounded-2xl bg-[#F2F2F7] dark:bg-[#2C2C2E]/60 border border-slate-200 dark:border-white/[0.06] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CompletenessBadge status={vaultStudent.completenessStatus} size="sm" />
                <ValidationBadge status={vaultStudent.validationStatus} size="sm" />
              </div>
              <div className="text-end">
                <span className="text-xs font-semibold text-[#1C1C1E] dark:text-white font-mono">
                  {computeStudentDocumentSlots(vaultStudent, documentTypes).filter((s) => s.hasUploaded).length} / {computeStudentDocumentSlots(vaultStudent, documentTypes).filter((s) => s.isRequired).length}
                </span>
                <span className="text-[10px] text-[#8E8E93] dark:text-[#98989D] block">
                  {lang === 'ar' ? 'وثائق مطلوبة مودعة' : 'pièces requises déposées'}
                </span>
              </div>
            </div>

            {/* Document Slots List */}
            <div className="space-y-3">
              {computeStudentDocumentSlots(vaultStudent, documentTypes).map((slot) => {
                const currentDoc = vaultStudent.documents?.find(
                  (d) =>
                    (d.documentTypeId === slot.id ||
                      (d.documentType && d.documentType.code === slot.code)) &&
                    d.isCurrent,
                );

                const isCurrentlyPreviewed =
                  isPreviewOpen && Boolean(currentDoc) && previewDocument?.id === currentDoc?.id;
                const isUploading = uploadingSlotId === slot.id;
                const isDragOver = vaultDragSlotId === slot.id;

                return (
                  <div
                    key={slot.id}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (!isUploading) setVaultDragSlotId(slot.id);
                    }}
                    onDragLeave={() => setVaultDragSlotId(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setVaultDragSlotId(null);
                      const f = e.dataTransfer.files?.[0];
                      if (f) handleUploadDocument(vaultStudent.id, slot.id, f);
                    }}
                    className={`p-4 rounded-2xl border transition-all duration-200 ${
                      isDragOver
                        ? 'bg-[#007AFF]/15 dark:bg-[#0A84FF]/20 border-[#007AFF] shadow-md ring-2 ring-[#007AFF]'
                        : isCurrentlyPreviewed
                        ? 'bg-[#007AFF]/10 dark:bg-[#0A84FF]/15 border-[#007AFF] shadow-sm ring-1 ring-[#007AFF]'
                        : 'bg-[#F2F2F7]/80 dark:bg-[#2C2C2E]/50 border-slate-200 dark:border-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-semibold text-[#1C1C1E] dark:text-white truncate">
                          {getSlotName(slot)}
                        </span>
                        {slot.isRequired ? (
                          <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-[#FF3B30]/10 text-[#FF3B30] dark:bg-[#FF453A]/20 dark:text-[#FF453A] shrink-0">
                            {lang === 'ar' ? 'مطلوب' : 'Requis'}
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.2 rounded-full text-[9px] font-medium bg-black/5 dark:bg-white/10 text-[#8E8E93] shrink-0">
                            {lang === 'ar' ? 'اختياري' : 'Optionnel'}
                          </span>
                        )}
                      </div>
                      {isUploading ? (
                        <span className="text-[10px] font-bold text-[#007AFF] flex items-center gap-1 animate-pulse">
                          <Loader2 className="w-2.5 h-2.5 animate-spin" />
                          <span>{lang === 'ar' ? `v${currentDoc ? currentDoc.version + 1 : 1} جاري التشفير...` : `v${currentDoc ? currentDoc.version + 1 : 1} en cours d'encodage...`}</span>
                        </span>
                      ) : currentDoc ? (
                        <span className="text-[10px] font-bold text-[#34C759] flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{lang === 'ar' ? `تم الإيداع (v${currentDoc.version})` : `Déposé (v${currentDoc.version})`}</span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-[#FF3B30] flex items-center gap-1 font-semibold">
                          <AlertCircle className="w-3 h-3" />
                          <span>{t('documentMissing')}</span>
                        </span>
                      )}
                    </div>

                    {currentDoc ? (
                      <div className="mt-2 pt-2 border-t border-slate-200/80 dark:border-white/[0.05] space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-[#8E8E93] dark:text-[#98989D]">
                          <span className="truncate max-w-[200px]" title={currentDoc.originalFilename}>
                            {currentDoc.originalFilename || (lang === 'ar' ? 'وثيقة ممسوحة' : 'Document numérisé')}
                          </span>
                          <span className="font-mono text-[10px] shrink-0">
                            <span dir="ltr" className="inline-block">
                              {formatBytes(currentDoc.sizeBytes)}
                            </span>
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          {/* QuickLook Preview Button */}
                          <button
                            type="button"
                            onClick={() => {
                              if (isCurrentlyPreviewed) {
                                setIsPreviewOpen(false);
                              } else {
                                setPreviewDocument(currentDoc);
                                setIsPreviewOpen(true);
                              }
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
                              isCurrentlyPreviewed
                                ? 'bg-[#007AFF] text-white shadow-xs'
                                : 'bg-[#007AFF]/10 text-[#007AFF] hover:bg-[#007AFF]/20 active:scale-95'
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>
                              {isCurrentlyPreviewed
                                ? (lang === 'ar' ? 'معاينة نشطة' : 'Aperçu actif')
                                : (lang === 'ar' ? 'معاينة سريعة QuickLook' : 'Aperçu QuickLook')}
                            </span>
                          </button>

                          {!isDossierLocked(vaultStudent) && (
                          <label
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                              isUploading
                                ? 'bg-black/5 dark:bg-white/10 text-[#8E8E93] cursor-wait'
                                : 'bg-black/5 dark:bg-white/10 text-[#1C1C1E] dark:text-white hover:bg-black/10 dark:hover:bg-white/15 active:scale-95'
                            }`}
                          >
                            {isUploading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#007AFF]" />
                            ) : (
                              <UploadCloud className="w-3.5 h-3.5" />
                            )}
                            <span>{isUploading ? (lang === 'ar' ? 'جاري التشفير…' : 'Encodage…') : (lang === 'ar' ? `استبدال (v${currentDoc.version + 1})` : `Remplacer (v${currentDoc.version + 1})`)}</span>
                            <input
                              type="file"
                              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                              disabled={isUploading}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) {
                                  handleUploadDocument(vaultStudent.id, slot.id, f);
                                }
                                e.target.value = '';
                              }}
                              className="sr-only"
                            />
                          </label>
                          )}
                        </div>
                      </div>
                    ) : isDossierLocked(vaultStudent) ? (
                      <p className="mt-2 text-[11px] text-[#8E8E93] dark:text-[#98989D]">
                        {lang === 'ar' ? 'ملف مصادق عليه — لا يمكن الإضافة.' : 'Dossier validé — dépôt impossible.'}
                      </p>
                    ) : (
                      /* Empty Slot - Upload Dropzone */
                      <label
                        className={`mt-2 block border-2 border-dashed ${
                          isDragOver
                            ? 'border-[#007AFF] bg-[#007AFF]/15 scale-[1.01]'
                            : isUploading
                            ? 'border-[#007AFF] bg-[#007AFF]/5 cursor-wait'
                            : 'border-dashed border-slate-300 dark:border-white/15 hover:border-[#007AFF]/60 rounded-xl p-3.5 text-center cursor-pointer text-xs text-[#007AFF] hover:bg-black/5 dark:hover:bg-white/5'
                        } rounded-xl p-3.5 text-center text-xs transition-all`}
                      >
                        {isUploading ? (
                          <span className="flex items-center justify-center gap-2 font-medium text-[#007AFF]">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>{lang === 'ar' ? 'جاري تشفير المسح الضوئي...' : 'Envoi de l’image en cours...'}</span>
                          </span>
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-1">
                            <div className="flex items-center gap-1.5 font-medium text-[#007AFF]">
                              <UploadCloud className="w-4 h-4" />
                              <span>{lang === 'ar' ? 'رفع صورة هذا المستند' : 'Téléverser l’image du document'}</span>
                            </div>
                            <span className="text-[10px] text-[#8E8E93] dark:text-[#98989D]">
                              {lang === 'ar' ? 'اسحب وأفلت الصورة هنا أو انقر للتصفح' : 'Glissez-déposez l’image ici ou cliquez pour parcourir'}
                            </span>
                          </div>
                        )}
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          disabled={isUploading}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              handleUploadDocument(vaultStudent.id, slot.id, f);
                            }
                            e.target.value = '';
                          }}
                          className="sr-only"
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </IOSSheet>

      {/* QuickLook Full Preview Modal (Mounted via Portal with z-[60] in split view) */}
      <QuickLookModal
        document={previewDocument}
        studentId={previewDocument?.studentId || vaultStudent?.id || inspectedStudent?.id || 0}
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        hasRightSheet={isVaultOpen}
      />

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

      {/* Student Direct Transfer Modal */}
      {isTransferModalOpen && transferStudent && (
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
              title: lang === 'ar' ? 'تم تحويل الطالب بنجاح' : 'Transfert Réalisé',
              message:
                lang === 'ar'
                  ? 'تم نقل الطالب مباشرة إلى المركز الجامعي المختار وتحديث السجل.'
                  : "L'étudiant a été directement réaffecté au centre sélectionné et le registre a été mis à jour.",
              type: 'success',
            });
            loadListStudents();
            loadStats();
            if (inspectedStudent?.id === transferStudent.id) {
              setInspectedStudent(null);
            }
          }}
        />
      )}

      {/* Profile & Security Slide-over Modal */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        currentUser={user}
      />
    </div>
  );
}

export default function CenterDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F2F2F7] dark:bg-[#000000]">
          <Loader2 className="w-8 h-8 animate-spin text-[#007AFF]" />
        </div>
      }
    >
      <CenterDashboardContent />
    </Suspense>
  );
}
