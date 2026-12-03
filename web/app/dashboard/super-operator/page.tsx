'use client';

import React, { useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  fetchWithAuth,
  getStoredUser,
  clearStoredAuth,
  logoutUser,
  fetchCenterOperators,
  createCenterOperator,
  updateCenterOperator,
  deleteCenterOperator,
  fetchOperatorAnalytics,
  fetchDocumentTypes,
  computeStudentDocumentSlots,
  getDocumentStreamUrl,
  formatBytes,
  fetchStudentComments,
  upsertStudentComment,
  deleteStudentComment,
} from '@/lib/api';
import { useAuth } from '@/providers/auth-provider';
import { OperatorTrackingSheet } from '@/components/tracking/OperatorTrackingSheet';
import {
  Student,
  StudentDocument,
  DocumentType,
  DynamicRequirementSlot,
  User,
  Role,
  OperatorWithCounts,
  OperatorAnalyticsResponse,
  DegreeLevel,
  CompletenessStatus,
  ValidationStatus,
  PvReport,
} from '@/lib/types';
import { useLanguage, localizeDocumentTypeName, localizeRejectionReason, formatDate, formatBirthDate } from '@/lib/i18n';
import { Sidebar, getSuperOperatorNavItems } from '@/components/layout/sidebar';
import { CompletenessBadge, ValidationBadge, LevelBadge, ForeignStudentBadge } from '@/components/IOSBadge';
import { IOSSheet } from '@/components/IOSSheet';
import { QuickLookModal } from '@/components/QuickLookModal';
import { DynamicIslandToast, ToastMessage } from '@/components/DynamicIslandToast';
import { ProfileModal } from '@/components/ProfileModal';
import { OperatorModal } from '@/components/super-operator/OperatorModal';
import { PrintablePV } from '@/components/shared/printable-pv';
import { TransferModal } from '@/components/students/TransferModal';
import { StudentContextMenu } from '@/components/StudentContextMenu';
import { StudentCommentModal } from '@/components/StudentCommentModal';
import { StudentCommentIndicator } from '@/components/StudentCommentIndicator';
import { isUserOnline, formatLastActive } from '@/lib/presence';
import {
  Users,
  UserPlus,
  Activity,
  LayoutList,
  Search,
  RefreshCw,
  Eye,
  Lock,
  ShieldCheck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Upload,
  LogIn,
  LogOut,
  Pencil,
  Trash2,
  GraduationCap,
  FileText,
  Filter,
  Check,
  Building2,
  TrendingUp,
  FileSpreadsheet,
  Loader2,
  ArrowLeftRight,
} from 'lucide-react';

function SuperOperatorDashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const { lang, dir, isRtl, t } = useLanguage();

  // Active user & profile state
  const { user: currentUser, logout } = useAuth();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [activeYearLabel, setActiveYearLabel] = useState('2026-2027');

  // Active Tab: 'students' | 'team' | 'activity' | 'pv' (URL-synced)
  const [activeTab, setActiveTab] = useState<'students' | 'team' | 'activity' | 'pv'>(() => {
    if (tabParam === 'team' || tabParam === 'activity' || tabParam === 'pv') return tabParam;
    return 'students';
  });

  // Sync tab state when URL changes
  useEffect(() => {
    if (tabParam === 'students' || tabParam === 'team' || tabParam === 'activity' || tabParam === 'pv') {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleSelectTab = useCallback(
    (tabKey: string) => {
      if (tabKey === 'students' || tabKey === 'team' || tabKey === 'activity' || tabKey === 'pv') {
        setActiveTab(tabKey as any);
        const p = new URLSearchParams(searchParams?.toString() || '');
        p.set('tab', tabKey);
        router.replace(`/dashboard/super-operator?${p.toString()}`);
      }
    },
    [router, searchParams],
  );

  // Toast notifications
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (title: string, message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info') => {
    setToast({
      id: Date.now().toString(),
      title,
      message,
      type,
    });
  };

  // Document types master list
  const [documentTypes, setDocumentTypes] = useState<DocumentType[]>([]);

  // ----------------------------------------------------
  // TAB 1: READ-ONLY STUDENT FILE DECK STATE
  // ----------------------------------------------------
  const [students, setStudents] = useState<Student[]>([]);
  const [isLoadingStudents, setIsLoadingStudents] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedCycle, setSelectedCycle] = useState<'ALL' | DegreeLevel>('ALL');
  const [selectedValidationStatus, setSelectedValidationStatus] = useState<string>('ALL');
  const [selectedCompleteness, setSelectedCompleteness] = useState<string>('ALL');

  // Vault drawer & preview modal
  const [inspectedStudent, setInspectedStudent] = useState<Student | null>(null);
  const [previewDocument, setPreviewDocument] = useState<{
    document: StudentDocument;
    studentId: number;
  } | null>(null);

  // ----------------------------------------------------
  // TAB 2: TEAM MANAGEMENT STATE
  // ----------------------------------------------------
  const [operators, setOperators] = useState<OperatorWithCounts[]>([]);
  const [isLoadingOperators, setIsLoadingOperators] = useState(false);
  const [isOperatorModalOpen, setIsOperatorModalOpen] = useState(false);
  const [operatorToEdit, setOperatorToEdit] = useState<User | null>(null);

  // ----------------------------------------------------
  // TAB 3: PRODUCTIVITY ANALYTICS STATE
  // ----------------------------------------------------
  const [analytics, setAnalytics] = useState<OperatorAnalyticsResponse | null>(null);
  // Detailed tracking panel of an operator
  const [trackingOperatorId, setTrackingOperatorId] = useState<number | null>(null);
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);

  // Initial authentication & role check
  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role !== 'SUPER_OPERATOR' && currentUser.role !== 'CENTRAL_ADMIN') {
      router.push('/');
      return;
    }

    // Fetch document types
    fetchDocumentTypes()
      .then(setDocumentTypes)
      .catch((err) => console.error('Failed to load document types:', err));

    // Fetch active academic year
    fetchWithAuth('/centers/academic-years')
      .then((res) => (res.ok ? res.json() : []))
      .then((years) => {
        const current = Array.isArray(years) ? years.find((y: any) => y.isCurrent) : null;
        if (current?.label) setActiveYearLabel(current.label);
      })
      .catch((err) => console.error('Failed to load academic years:', err));
  }, [currentUser, router]);

  // Effective center ID (current operator's center or URL parameter for admin supervision)
  const effectiveCenterId = useMemo(() => {
    if (currentUser?.centerId) return currentUser.centerId;
    const urlCenterId = searchParams.get('centerId');
    if (urlCenterId) return parseInt(urlCenterId, 10);
    if (currentUser?.role === 'CENTRAL_ADMIN') return 6; // Default to Béjaïa for SDED admin preview
    return undefined;
  }, [currentUser?.centerId, currentUser?.role, searchParams]);

  // Load students for their center (read-only)
  const loadStudents = useCallback(async () => {
    setIsLoadingStudents(true);
    try {
      const p = new URLSearchParams();
      if (effectiveCenterId) p.set('centerId', String(effectiveCenterId));
      const yearIdParam = searchParams.get('academicYearId');
      if (yearIdParam) p.set('academicYearId', yearIdParam);
      const q = p.toString() ? `?${p.toString()}` : '';
      const res = await fetchWithAuth(`/students${q}`);
      if (!res.ok) throw new Error('Erreur lors du chargement des étudiants');
      const data = await res.json();
      setStudents(data?.students || (Array.isArray(data) ? data : []));
    } catch (err: any) {
      showToast(lang === 'ar' ? 'خطأ' : 'Erreur', err.message, 'error');
    } finally {
      setIsLoadingStudents(false);
    }
  }, [effectiveCenterId, searchParams, lang]);

  // Load team operators
  const loadOperators = useCallback(async () => {
    setIsLoadingOperators(true);
    try {
      const ops = await fetchCenterOperators(effectiveCenterId);
      setOperators(ops);
    } catch (err: any) {
      showToast(lang === 'ar' ? 'خطأ' : 'Erreur', err.message, 'error');
    } finally {
      setIsLoadingOperators(false);
    }
  }, [effectiveCenterId, lang]);

  // Load productivity analytics
  const loadAnalytics = useCallback(async () => {
    setIsLoadingAnalytics(true);
    try {
      const data = await fetchOperatorAnalytics(effectiveCenterId);
      setAnalytics(data);
    } catch (err: any) {
      showToast(lang === 'ar' ? 'خطأ' : 'Erreur', err.message, 'error');
    } finally {
      setIsLoadingAnalytics(false);
    }
  }, [effectiveCenterId, lang]);

  // ----------------------------------------------------
  // TAB 4: OFFICIAL CERTIFIED PV REPORT STATE
  // ----------------------------------------------------
  const [selectedPvCycle, setSelectedPvCycle] = useState<'L3' | 'M2'>('L3');
  const [pvReport, setPvReport] = useState<PvReport | null>(null);
  const [pvLoading, setPvLoading] = useState(false);

  // Transfer modal state for direct student transfer
  const [transferStudent, setTransferStudent] = useState<Student | null>(null);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);

  // Context Menu & Comments state
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    student: Student;
  } | null>(null);
  const [commentsMap, setCommentsMap] = useState<Record<number, { content: string; updatedAt: string }>>({});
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
    } catch {
      // Optional comments loading
    }
  }, []);

  useEffect(() => {
    if (currentUser) {
      loadUserComments();
    }
  }, [currentUser, loadUserComments]);

  const handleSaveComment = async (studentId: number, content: string) => {
    try {
      const saved = await upsertStudentComment(studentId, content);
      setCommentsMap((prev) => ({
        ...prev,
        [studentId]: { content: saved.content, updatedAt: saved.updatedAt },
      }));
      showToast(
        lang === 'ar' ? 'تم الحفظ' : 'Note enregistrée',
        lang === 'ar' ? 'تم حفظ الملاحظة بنجاح.' : 'Votre note a été enregistrée avec succès.',
        'success'
      );
    } catch (err: any) {
      showToast(lang === 'ar' ? 'خطأ' : 'Erreur', err.message || "Impossible d'enregistrer la note.", 'error');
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
      showToast(
        lang === 'ar' ? 'تم الحذف' : 'Note supprimée',
        lang === 'ar' ? 'تم حذف الملاحظة بنجاح.' : 'La note a été supprimée.',
        'info'
      );
    } catch (err: any) {
      showToast(lang === 'ar' ? 'خطأ' : 'Erreur', err.message || 'Impossible de supprimer la note.', 'error');
    }
  };

  const handleLoadSuperPv = useCallback(
    async (level: 'L3' | 'M2' = selectedPvCycle) => {
      if (!effectiveCenterId) return;
      setPvLoading(true);
      try {
        const res = await fetchWithAuth(
          `/analytics/pv-report?centerId=${effectiveCenterId}&level=${level}`
        );
        if (res.ok) {
          setPvReport(await res.json());
        } else {
          setPvReport(null);
        }
      } catch {
        setPvReport(null);
      } finally {
        setPvLoading(false);
      }
    },
    [effectiveCenterId, selectedPvCycle]
  );

  // Trigger loads when tab changes or initially
  useEffect(() => {
    if (!currentUser) return;
    if (activeTab === 'students') {
      loadStudents();
    } else if (activeTab === 'team') {
      loadOperators();
    } else if (activeTab === 'activity') {
      loadAnalytics();
    } else if (activeTab === 'pv') {
      handleLoadSuperPv(selectedPvCycle);
    }
  }, [activeTab, currentUser, loadStudents, loadOperators, loadAnalytics, handleLoadSuperPv, selectedPvCycle]);

  // Periodic background refresh for real-time presence on Team and Activity tabs (no UI flicker)
  useEffect(() => {
    if (!currentUser) return;
    if (activeTab !== 'team' && activeTab !== 'activity') return;

    const interval = window.setInterval(() => {
      if (activeTab === 'team') {
        fetchCenterOperators(effectiveCenterId).then(setOperators).catch(() => {});
      } else if (activeTab === 'activity') {
        fetchOperatorAnalytics(effectiveCenterId).then(setAnalytics).catch(() => {});
      }
    }, 30_000);

    return () => window.clearInterval(interval);
  }, [activeTab, currentUser, effectiveCenterId]);

  // Handle Logout
  const handleLogout = async () => {
    void logout();
  };

  // ----------------------------------------------------
  // TEAM OPERATORS ACTIONS
  // ----------------------------------------------------
  const handleOpenAddOperator = () => {
    setOperatorToEdit(null);
    setIsOperatorModalOpen(true);
  };

  const handleOpenEditOperator = (op: User) => {
    setOperatorToEdit(op);
    setIsOperatorModalOpen(true);
  };

  const handleSaveOperator = async (payload: {
    username: string;
    fullName: string;
    password?: string;
    email?: string;
    role: 'CENTER_LICENCE' | 'CENTER_MASTER';
    isActive?: boolean;
  }) => {
    if (operatorToEdit) {
      await updateCenterOperator(
        operatorToEdit.id,
        {
          fullName: payload.fullName,
          email: payload.email,
          password: payload.password,
          role: payload.role,
          isActive: payload.isActive,
        },
        effectiveCenterId,
      );
      showToast(
        lang === 'ar' ? 'تم التحديث' : 'Opérateur mis à jour',
        lang === 'ar'
          ? 'تم تعديل بيانات المشغل بنجاح.'
          : 'Le compte de l’opérateur a été actualisé.',
        'success',
      );
    } else {
      await createCenterOperator(
        {
          username: payload.username,
          fullName: payload.fullName,
          password: payload.password!,
          email: payload.email,
          role: payload.role,
        },
        effectiveCenterId,
      );
      showToast(
        lang === 'ar' ? 'تم الإنشاء' : 'Opérateur créé',
        lang === 'ar'
          ? 'تم إنشاء حساب المشغل الجديد بنجاح.'
          : 'Le nouveau compte opérateur est opérationnel.',
        'success',
      );
    }
    loadOperators();
  };

  const handleDeleteOperator = async (op: User) => {
    const confirmMessage =
      lang === 'ar'
        ? `هل أنت متأكد من حذف أو تعطيل حساب المشغل ${op.fullName}؟`
        : `Voulez-vous désactiver ou supprimer le compte de ${op.fullName} ?`;
    if (!window.confirm(confirmMessage)) return;

    try {
      const res = await deleteCenterOperator(op.id, effectiveCenterId);
      showToast(
        lang === 'ar' ? 'تم التنفيذ' : 'Succès',
        res.message || (lang === 'ar' ? 'تم تعديل حالة الحساب.' : 'Opération réussie.'),
        'success',
      );
      loadOperators();
    } catch (err: any) {
      showToast(lang === 'ar' ? 'خطأ' : 'Erreur', err.message, 'error');
    }
  };

  // ----------------------------------------------------
  // FILTERED STUDENTS FOR TAB 1
  // ----------------------------------------------------
  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      // Cycle filter
      if (selectedCycle !== 'ALL' && s.level !== selectedCycle) return false;

      // Validation status filter
      if (selectedValidationStatus !== 'ALL' && s.validationStatus !== selectedValidationStatus)
        return false;

      // Completeness status filter
      if (selectedCompleteness !== 'ALL' && s.completenessStatus !== selectedCompleteness)
        return false;

      // Search filter
      if (studentSearch.trim()) {
        const query = studentSearch.toLowerCase().trim();
        const matricule = (s.matricule || '').toLowerCase();
        const nameFr = `${s.firstNameFr || ''} ${s.lastNameFr || ''}`.toLowerCase();
        const nameAr = `${s.firstNameAr || ''} ${s.lastNameAr || ''}`.toLowerCase();
        const specialty = (s.specialty || '').toLowerCase();
        const specialtyAr = (s.specialtyAr || '').toLowerCase();

        return (
          matricule.includes(query) ||
          nameFr.includes(query) ||
          nameAr.includes(query) ||
          specialty.includes(query) ||
          specialtyAr.includes(query)
        );
      }

      return true;
    });
  }, [students, selectedCycle, selectedValidationStatus, selectedCompleteness, studentSearch]);

  // Compute student summary counts
  const studentMetrics = useMemo(() => {
    const total = students.length;
    const completed = students.filter((s) => s.completenessStatus === 'GREEN').length;
    const validated = students.filter((s) => s.validationStatus === 'VALIDATED').length;
    const toFix = students.filter(
      (s) =>
        s.validationStatus === 'REJECTED' || s.validationStatus === 'REVISION_REQUIRED',
    ).length;
    return { total, completed, validated, toFix };
  }, [students]);

  // Center display labels
  const centerName =
    currentUser?.center
      ? isRtl
        ? currentUser.center.nameAr || currentUser.center.nameFr
        : currentUser.center.nameFr
      : 'Centre Régional';
  const centerCode = currentUser?.center?.code || 'UFC';

  if (!currentUser || (currentUser.role !== 'SUPER_OPERATOR' && currentUser.role !== 'CENTRAL_ADMIN')) {
    return null;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#000000] text-slate-900 dark:text-white flex flex-col md:flex-row selection:bg-[#007AFF]/20 transition-all duration-300" dir={dir}>
      {/* Toast Notification Container */}
      <DynamicIslandToast
        toast={toast}
        onDismiss={() => setToast(null)}
      />

      {/* Main Sidebar */}
      <Sidebar
        title={centerName}
        subtitle={`${centerCode} • ${
          lang === 'ar' ? 'إشراف ومراقبة المركز' : 'Supervision du Centre'
        }`}
        activeYearLabel={activeYearLabel}
        navItems={getSuperOperatorNavItems(activeTab, t, lang, handleSelectTab)}
        user={currentUser}
        userRoleLabel={t('superOperatorRoleBadge')}
        onOpenProfile={() => setIsProfileOpen(true)}
        onLogout={handleLogout}
      />

      {/* Main View Area */}
      <main className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden bg-slate-50 dark:bg-[#000000] border-s border-slate-200 dark:border-zinc-800/40">
        {/* Top Header Bar */}
        <header className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800/40 bg-white/80 dark:bg-black/80 backdrop-blur-md flex items-center justify-between shrink-0 z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/60 flex items-center justify-center shrink-0 shadow-xs">
              {activeTab === 'students' ? (
                <LayoutList className="w-5 h-5" />
              ) : activeTab === 'team' ? (
                <Users className="w-5 h-5" />
              ) : (
                <Activity className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                  {activeTab === 'students'
                    ? lang === 'ar'
                      ? 'ملفات الطلبة (قراءة فقط)'
                      : 'Dossiers Étudiants (Consultation)'
                    : activeTab === 'team'
                    ? lang === 'ar'
                      ? 'إدارة فريق المشغلين'
                      : 'Gestion de l’Équipe Opérateurs'
                    : lang === 'ar'
                    ? 'لوحة متابعة النشاط والإنتاجية'
                    : 'Suivi de Productivité Quotidienne'}
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                  {lang === 'ar' ? 'مدير المركز' : 'Directeur de centre'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeTab === 'students'
                  ? lang === 'ar'
                    ? 'معاينة وفحص كافة ملفات الليسانس والماستر التابعة لمركزكم دون إمكانية التعديل'
                    : 'Consultation intégrale des coffres numériques L3 & M2 de votre centre (accès sécurisé en lecture seule)'
                  : activeTab === 'team'
                  ? lang === 'ar'
                    ? 'إدارة حسابات مشغلي المركز، تغيير كلمات المرور، وتعيين الأدوار'
                    : 'Création et gestion des accès opérateurs Licence et Master de votre centre régional'
                  : lang === 'ar'
                  ? 'رصد فوري لعمليات تسجيل الدخول والخروج وعدد الملفات المنجزة اليوم'
                  : 'Indicateurs en direct des sessions actives et des dépôts de pièces numérisées aujourd’hui'}
              </p>
            </div>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-2">
            {activeTab === 'team' && (
              <button
                type="button"
                onClick={handleOpenAddOperator}
                className="px-4 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0062CC] text-white text-xs font-semibold shadow-sm flex items-center gap-2 transition-all cursor-pointer active:scale-95"
              >
                <UserPlus className="w-4 h-4" />
                <span>{lang === 'ar' ? 'إضافة مشغل' : 'Ajouter un Opérateur'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (activeTab === 'students') loadStudents();
                else if (activeTab === 'team') loadOperators();
                else if (activeTab === 'activity') loadAnalytics();
                else if (activeTab === 'pv') handleLoadSuperPv(selectedPvCycle);
              }}
              title={lang === 'ar' ? 'تحديث البيانات' : 'Actualiser les données'}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-zinc-800/40 transition-all cursor-pointer"
            >
              <RefreshCw
                className={`w-4 h-4 ${
                  isLoadingStudents || isLoadingOperators || isLoadingAnalytics || pvLoading
                    ? 'animate-spin text-[#007AFF]'
                    : ''
                }`}
              />
            </button>
          </div>
        </header>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* ========================================================================= */}
          {/* TAB 1: READ-ONLY STUDENT FILE DECK */}
          {/* ========================================================================= */}
          {activeTab === 'students' && (
            <div className="space-y-5 animate-fadeIn">
              {/* Read-Only Safety Banner */}
              <div className="p-3.5 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/40 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-indigo-950 dark:text-indigo-200">
                      {lang === 'ar'
                        ? 'وضع الرقابة والمطالعة فقط (مفعل)'
                        : 'Mode Supervision & Lecture Seule (Actif)'}
                    </p>
                    <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                      {lang === 'ar'
                        ? 'بصفتك مديراً للمركز، يمكنك فحص محتويات الكشوفات والملفات لجميع الأطوار، دون إمكانية الرفع أو التعديل المباشر.'
                        : 'En tant que Directeur de centre, vous inspectez les pièces déposées et l’état d’avancement de vos cohortes sans pouvoir téléverser ni modifier les documents.'}
                    </p>
                  </div>
                </div>
                <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-white dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-700">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {lang === 'ar' ? 'وصول مقروء فقط' : 'Accès Consultation'}
                </span>
              </div>

              {/* Summary Metric Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? 'إجمالي الطلبة بالمركز' : 'Total Étudiants Centre'}
                  </p>
                  <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                    {studentMetrics.total}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                  <p className="text-xs text-emerald-600 dark:text-emerald-400">
                    {lang === 'ar' ? 'الملفات المكتملة (100%)' : 'Dossiers Complets'}
                  </p>
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                    {studentMetrics.completed}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                  <p className="text-xs text-blue-600 dark:text-blue-400">
                    {lang === 'ar' ? 'مصادق عليها SDED' : 'Validés SDED'}
                  </p>
                  <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                    {studentMetrics.validated}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                  <p className="text-xs text-rose-600 dark:text-rose-400">
                    {lang === 'ar' ? 'ملفات للتصحيح' : 'À Corriger / Rejetés'}
                  </p>
                  <p className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">
                    {studentMetrics.toFix}
                  </p>
                </div>
              </div>

              {/* Filter Controls Bar */}
              <div className="p-3.5 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                {/* Search */}
                <div className="relative flex-1 min-w-[240px]">
                  <div className="absolute inset-y-0 start-0 ps-3 flex items-center pointer-events-none text-slate-400">
                    <Search className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder={
                      lang === 'ar'
                        ? 'بحث برقم التسجيل، الاسم، أو التخصص…'
                        : 'Rechercher par matricule, nom, ou spécialité…'
                    }
                    className="w-full ps-9 pe-4 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF] transition-all"
                  />
                </div>

                {/* Filters */}
                <div className="flex items-center gap-2">
                  {/* Cycle Filter */}
                  <select
                    value={selectedCycle}
                    onChange={(e) => setSelectedCycle(e.target.value as any)}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40 text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">{lang === 'ar' ? 'كافة الأطوار (L3 + M2)' : 'Tous les cycles'}</option>
                    <option value="L3">{lang === 'ar' ? 'طور الليسانس (L3)' : 'Licence (L3)'}</option>
                    <option value="M2">{lang === 'ar' ? 'طور الماستر (M2)' : 'Master (M2)'}</option>
                  </select>

                  {/* Validation Filter */}
                  <select
                    value={selectedValidationStatus}
                    onChange={(e) => setSelectedValidationStatus(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40 text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">{lang === 'ar' ? 'كافة حالات التدقيق' : 'Tous les statuts'}</option>
                    <option value="VALIDATED">{lang === 'ar' ? 'مصادق عليه' : 'Validé'}</option>
                    <option value="PENDING_AUDIT">{lang === 'ar' ? 'في انتظار التدقيق' : 'En attente SDED'}</option>
                    <option value="REJECTED">{lang === 'ar' ? 'مرفوض' : 'Rejeté'}</option>
                    <option value="REVISION_REQUIRED">{lang === 'ar' ? 'يتطلب تصحيح' : 'Révision requise'}</option>
                    <option value="NOT_READY">{lang === 'ar' ? 'غير جاهز' : 'Non prêt'}</option>
                  </select>

                  {/* Completeness Filter */}
                  <select
                    value={selectedCompleteness}
                    onChange={(e) => setSelectedCompleteness(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40 text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">{lang === 'ar' ? 'كافة حالات الاكتمال' : 'Toute complétude'}</option>
                    <option value="GREEN">{lang === 'ar' ? 'ملف مكتمل' : 'Complet (Vert)'}</option>
                    <option value="GREY">{lang === 'ar' ? 'ملف غير مكتمل' : 'Incomplet (Gris)'}</option>
                  </select>
                </div>
              </div>

              {/* Students Data Table */}
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800/40 bg-white dark:bg-transparent overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50/75 dark:bg-white/5 text-slate-500 dark:text-slate-400 font-medium">
                        <th className="px-4 py-3 text-start">{lang === 'ar' ? 'رقم التسجيل (البكالوريا)' : 'Matricule Bac'}</th>
                        <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الطالب (الاسم واللقب)' : 'Nom & Prénom'}</th>
                        <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الطور' : 'Cycle'}</th>
                        <th className="px-4 py-3 text-start">{lang === 'ar' ? 'التخصص' : 'Spécialité'}</th>
                        <th className="px-4 py-3 text-center">{lang === 'ar' ? 'الاكتمال' : 'Complétude'}</th>
                        <th className="px-4 py-3 text-center">{lang === 'ar' ? 'حالة التدقيق' : 'Statut SDED'}</th>
                        <th className="px-4 py-3 text-center">{lang === 'ar' ? 'الوثائق المرفوعة' : 'Pièces Déposées'}</th>
                        <th className="px-4 py-3 text-end">{lang === 'ar' ? 'معاينة الملف' : 'Consulter'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/40/60">
                      {isLoadingStudents ? (
                        <tr>
                          <td colSpan={8} className="py-12 text-center text-slate-400">
                            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#007AFF] mb-2" />
                            <p>{lang === 'ar' ? 'جاري تحميل ملفات الطلبة…' : 'Chargement des étudiants…'}</p>
                          </td>
                        </tr>
                      ) : filteredStudents.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-12 text-center text-slate-400">
                            <FileText className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                            <p className="font-medium text-slate-600 dark:text-slate-400">
                              {lang === 'ar' ? 'لا توجد نتائج مطابقة' : 'Aucun étudiant trouvé'}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {lang === 'ar'
                                ? 'جرب تعديل معايير البحث أو مرشح الأطوار'
                                : 'Ajustez votre recherche ou vos filtres de cycle'}
                            </p>
                          </td>
                        </tr>
                      ) : (
                        filteredStudents.map((student) => {
                          const slots = computeStudentDocumentSlots(student, documentTypes);
                          const uploadedCount = slots.filter((s) => s.hasUploaded).length;
                          const requiredCount = slots.filter((s) => s.isRequired).length;

                          return (
                            <tr
                              key={student.id}
                              className="hover:bg-slate-50/70 dark:hover:bg-white/5 transition-colors cursor-pointer group"
                              onClick={() => setInspectedStudent(student)}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                setContextMenu({
                                  x: e.clientX,
                                  y: e.clientY,
                                  student,
                                });
                              }}
                            >
                              <td className="px-4 py-3 font-mono font-medium text-slate-900 dark:text-white">
                                {student.matricule}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <p className="font-semibold text-slate-900 dark:text-white leading-tight">
                                    {isRtl
                                      ? `${student.lastNameAr || student.lastNameFr} ${student.firstNameAr || student.firstNameFr}`
                                      : `${student.lastNameFr} ${student.firstNameFr}`}
                                  </p>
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
                                </div>
                                <p className="text-[10px] text-slate-400">
                                  {student.dob ? formatBirthDate(student.dob) : ''}
                                </p>
                              </td>
                              <td className="px-4 py-3">
                                <LevelBadge level={student.level} />
                              </td>
                              <td className="px-4 py-3 text-slate-600 dark:text-slate-300 max-w-[200px] truncate">
                                {isRtl ? student.specialtyAr || student.specialty : student.specialty}
                              </td>
                              <td className="px-4 py-3 text-center">
                                <CompletenessBadge status={student.completenessStatus} size="sm" />
                              </td>
                              <td className="px-4 py-3 text-center">
                                <ValidationBadge status={student.validationStatus} size="sm" />
                              </td>
                              <td className="px-4 py-3 text-center font-mono">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                    uploadedCount >= requiredCount
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300'
                                  }`}
                                >
                                  {uploadedCount} / {requiredCount}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-end" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => setInspectedStudent(student)}
                                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-[#007AFF] hover:text-white dark:bg-white/5 dark:hover:bg-[#007AFF] text-slate-600 dark:text-slate-300 transition-all font-medium inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>{lang === 'ar' ? 'الكشف' : 'Coffre'}</span>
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

          {/* ========================================================================= */}
          {/* TAB 2: TEAM MANAGEMENT ("GESTION DE L'ÉQUIPE") */}
          {/* ========================================================================= */}
          {activeTab === 'team' && (
            <div className="space-y-5 animate-fadeIn">
              {/* Team Statistics Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? 'إجمالي المشغلين بالمركز' : 'Total Opérateurs'}
                  </p>
                  <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                    {operators.length}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                      {lang === 'ar' ? 'متصلون الآن' : 'En Ligne'}
                    </p>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(52,199,89,0.8)]" />
                  </div>
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                    {operators.filter((o) => isUserOnline(o.lastActiveAt)).length}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                  <p className="text-xs text-[#007AFF]">
                    {lang === 'ar' ? 'مشغلو طور الليسانس (L3)' : 'Opérateurs Licence (L3)'}
                  </p>
                  <p className="text-2xl font-bold text-[#007AFF] mt-1">
                    {operators.filter((o) => o.role === 'CENTER_LICENCE').length}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                  <p className="text-xs text-indigo-600 dark:text-indigo-400">
                    {lang === 'ar' ? 'مشغلو طور الماستر (M2)' : 'Opérateurs Master (M2)'}
                  </p>
                  <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
                    {operators.filter((o) => o.role === 'CENTER_MASTER').length}
                  </p>
                </div>
              </div>

              {/* Operators Table */}
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800/40 bg-white dark:bg-transparent overflow-hidden shadow-2xs">
                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      {lang === 'ar' ? 'قائمة مشغلي المركز الجامعي' : 'Liste des Opérateurs du Centre'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'ar'
                        ? 'تحديد أطوار العمل، إعادة تعيين كلمات المرور، أو تعليق الحسابات'
                        : 'Affectation des cycles, réinitialisation de mots de passe, et suspension d’accès'}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50/75 dark:bg-white/5 text-slate-500 dark:text-slate-400 font-medium">
                        <th className="px-4 py-3 text-start">{lang === 'ar' ? 'المشغل' : 'Opérateur'}</th>
                        <th className="px-4 py-3 text-start">{lang === 'ar' ? 'اسم المستخدم' : 'Identifiant'}</th>
                        <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الدورة المسندة' : 'Cycle Assigné'}</th>
                        <th className="px-4 py-3 text-center">{lang === 'ar' ? 'الحالة' : 'Statut'}</th>
                        <th className="px-4 py-3 text-center">{lang === 'ar' ? 'الملفات المرفوعة' : 'Pièces Déposées'}</th>
                        <th className="px-4 py-3 text-start">{lang === 'ar' ? 'آخر نشاط' : 'Dernière Activité'}</th>
                        <th className="px-4 py-3 text-end">{lang === 'ar' ? 'إجراءات' : 'Actions'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/40/60">
                      {isLoadingOperators ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400">
                            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#007AFF] mb-2" />
                            <p>{lang === 'ar' ? 'جاري تحميل قائمة المشغلين…' : 'Chargement de l’équipe…'}</p>
                          </td>
                        </tr>
                      ) : operators.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400">
                            <Users className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                            <p className="font-medium text-slate-600 dark:text-slate-400">
                              {lang === 'ar' ? 'لا يوجد مشغلون مسجلون حالياً' : 'Aucun opérateur enregistré pour ce centre'}
                            </p>
                            <button
                              type="button"
                              onClick={handleOpenAddOperator}
                              className="mt-3 px-4 py-2 rounded-xl bg-[#007AFF] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer shadow-xs"
                            >
                              <UserPlus className="w-4 h-4" />
                              <span>{lang === 'ar' ? 'إضافة أول مشغل' : 'Ajouter le premier opérateur'}</span>
                            </button>
                          </td>
                        </tr>
                      ) : (
                        operators.map((op) => {
                          const initial = op.fullName?.trim()?.charAt(0)?.toUpperCase() || 'O';
                          const isLicence = op.role === 'CENTER_LICENCE';

                          return (
                            <tr key={op.id} className="hover:bg-slate-50/70 dark:hover:bg-white/5 transition-colors">
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center font-bold text-xs shrink-0">
                                    {initial}
                                  </div>
                                  <div>
                                    <p className="font-semibold text-slate-900 dark:text-white leading-tight">
                                      {op.fullName}
                                    </p>
                                    {op.email && (
                                      <p className="text-[10px] text-slate-400">
                                        {op.email}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </td>

                              <td className="px-4 py-3 font-mono text-slate-700 dark:text-slate-300">
                                @{op.username}
                              </td>

                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                                    isLicence
                                      ? 'bg-blue-50 text-[#007AFF] border-blue-200 dark:bg-blue-950/60 dark:text-[#0A84FF] dark:border-blue-800'
                                      : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                  }`}
                                >
                                  <GraduationCap className="w-3.5 h-3.5" />
                                  <span>{isLicence ? 'Licence (L3)' : 'Master (M2)'}</span>
                                </span>
                              </td>

                              <td className="px-4 py-3 text-center">
                                {!op.isActive ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                    <span>{lang === 'ar' ? 'معطل' : 'Désactivé'}</span>
                                  </span>
                                ) : isUserOnline(op.lastActiveAt) ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shadow-xs">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(52,199,89,0.8)] animate-pulse" />
                                    <span>{lang === 'ar' ? 'متصل الآن' : 'En ligne'}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500 dark:bg-zinc-800/60 dark:text-zinc-400 border border-slate-200 dark:border-zinc-700/50">
                                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-zinc-500" />
                                    <span>{lang === 'ar' ? 'غير متصل' : 'Hors ligne'}</span>
                                  </span>
                                )}
                              </td>

                              <td className="px-4 py-3 text-center font-mono">
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 text-[11px] font-semibold">
                                  {op._count?.uploadedDocuments || 0}
                                </span>
                              </td>

                              <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                                {op.lastActiveAt || op.lastLoginAt ? (
                                  <div className="flex flex-col gap-0.5">
                                    <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                      <span className="font-medium text-[11px]">{formatLastActive(op.lastActiveAt || op.lastLoginAt)}</span>
                                    </div>
                                    <span className="text-[10px] text-slate-400">
                                      {new Date(op.lastActiveAt || op.lastLoginAt!).toLocaleString(lang === 'ar' ? 'ar-DZ' : 'fr-FR', {
                                        dateStyle: 'short',
                                        timeStyle: 'short',
                                      })}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-slate-400 italic">
                                    {lang === 'ar' ? 'لم يسجل أي نشاط بعد' : 'Jamais connecté'}
                                  </span>
                                )}
                              </td>

                              <td className="px-4 py-3 text-end">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditOperator(op)}
                                    title={lang === 'ar' ? 'تعديل الحساب' : 'Modifier le compte'}
                                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleDeleteOperator(op)}
                                    title={
                                      op.isActive
                                        ? lang === 'ar'
                                          ? 'تعطيل الحساب'
                                          : 'Désactiver le compte'
                                        : lang === 'ar'
                                        ? 'حذف أو تفعيل'
                                        : 'Supprimer / Activer'
                                    }
                                    className="p-1.5 rounded-lg bg-[#FF3B30]/10 hover:bg-[#FF3B30]/20 text-[#FF3B30] transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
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
          {/* TAB 3: PRODUCTIVITY MONITORING ("SUIVI D'ACTIVITÉ") */}
          {/* ========================================================================= */}
          {activeTab === 'activity' && (
            <div className="space-y-6 animate-fadeIn">
              {/* Daily KPI Metric Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
                    <span className="text-xs">{lang === 'ar' ? 'المشغلون النشطون اليوم' : 'Opérateurs Actifs Aujourd’hui'}</span>
                    <Users className="w-4 h-4 text-[#007AFF]" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 dark:text-white">
                    {analytics?.summary.activeTodayCount ?? 0}
                    <span className="text-xs font-normal text-slate-400 ms-1.5">
                      / {analytics?.summary.totalOperators ?? 0}
                    </span>
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
                    <span className="text-xs">{lang === 'ar' ? 'جلسات الدخول المسجلة' : 'Sessions Enregistrées'}</span>
                    <LogIn className="w-4 h-4 text-indigo-500" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 dark:text-white">
                    {analytics?.operators.reduce((acc, curr) => acc + (curr.loginsTodayCount || 0), 0) ?? 0}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                  <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 mb-1">
                    <span className="text-xs font-medium">{lang === 'ar' ? 'ملفات رُفعت اليوم' : 'Dossiers Traités Aujourd’hui'}</span>
                    <Upload className="w-4 h-4" />
                  </div>
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                    {analytics?.summary.totalUploadedToday ?? 0}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
                    <span className="text-xs">{lang === 'ar' ? 'المعدل لكل مشغل نشط' : 'Moyenne / Opérateur Actif'}</span>
                    <TrendingUp className="w-4 h-4 text-amber-500" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 dark:text-white">
                    {analytics && analytics.summary.activeTodayCount > 0
                      ? Math.round(analytics.summary.totalUploadedToday / analytics.summary.activeTodayCount)
                      : 0}
                    <span className="text-xs font-normal text-slate-400 ms-1.5">
                      {lang === 'ar' ? 'وثيقة' : 'docs'}
                    </span>
                  </p>
                </div>
              </div>

              {/* Operators Productivity Table */}
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800/40 bg-white dark:bg-transparent overflow-hidden shadow-2xs">
                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      {lang === 'ar' ? 'إنتاجية المشغلين خلال اليوم' : 'Productivité des Opérateurs Aujourd’hui'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'ar'
                        ? 'تتبع أوقات الحضور الفعلي، فترات النشاط، وحجم الوثائق المرفوعة لكل مشغل'
                        : 'Suivi nominatif des plages de travail, heures de connexion et quotas numérisés'}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50/75 dark:bg-white/5 text-slate-500 dark:text-slate-400 font-medium">
                        <th className="px-4 py-3 text-start">{lang === 'ar' ? 'اسم المشغل' : 'Nom de l’Opérateur'}</th>
                        <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الطور' : 'Cycle'}</th>
                        <th className="px-4 py-3 text-start">{lang === 'ar' ? 'أول اتصال اليوم' : 'Heure de Connexion'}</th>
                        <th className="px-4 py-3 text-start">{lang === 'ar' ? 'آخر نشاط / خروج' : 'Heure de Déconnexion'}</th>
                        <th className="px-4 py-3 text-center">{lang === 'ar' ? 'مرات الدخول' : 'Connexions'}</th>
                        <th className="px-4 py-3 text-center">{lang === 'ar' ? 'ملفات رُفعت اليوم' : 'Dossiers Traités Aujourd’hui'}</th>
                        <th className="px-4 py-3 text-center">{lang === 'ar' ? 'الإجمالي التاريخي' : 'Total Numérisé'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/40/60">
                      {isLoadingAnalytics ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400">
                            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#007AFF] mb-2" />
                            <p>{lang === 'ar' ? 'جاري تجميع إحصائيات النشاط…' : 'Agrégation des statistiques en direct…'}</p>
                          </td>
                        </tr>
                      ) : !analytics || analytics.operators.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-400">
                            <Activity className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                            <p>{lang === 'ar' ? 'لا توجد بيانات إنتاجية مسجلة حتى الآن' : 'Aucune donnée d’activité enregistrée aujourd’hui'}</p>
                          </td>
                        </tr>
                      ) : (
                        analytics.operators.map((item) => {
                          const initial = item.fullName?.trim()?.charAt(0)?.toUpperCase() || 'O';
                          const isLicence = item.role === 'CENTER_LICENCE';

                          return (
                            <tr
                              key={item.id}
                              onClick={() => setTrackingOperatorId(item.id)}
                              title={lang === 'ar' ? 'عرض المتابعة المفصلة' : 'Voir le suivi détaillé'}
                              className="hover:bg-slate-50/70 dark:hover:bg-white/5 transition-colors cursor-pointer"
                            >
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center font-bold text-xs shrink-0">
                                    {initial}
                                  </div>
                                  <div>
                                    <p className="font-semibold text-slate-900 dark:text-white leading-tight">
                                      {item.fullName}
                                    </p>
                                    <p className="text-[10px] text-slate-400 font-mono">
                                      @{item.username}
                                    </p>
                                    <span className="text-[10px] font-semibold text-[#007AFF]">
                                      {lang === 'ar' ? 'عرض المتابعة المفصلة ←' : 'Voir le suivi détaillé →'}
                                    </span>
                                  </div>
                                </div>
                              </td>

                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                    isLicence
                                      ? 'bg-blue-50 text-[#007AFF] border-blue-200 dark:bg-blue-950/60 dark:text-[#0A84FF]'
                                      : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  }`}
                                >
                                  {isLicence ? 'L3' : 'M2'}
                                </span>
                              </td>

                              <td className="px-4 py-3">
                                {item.firstLoginToday ? (
                                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                                    <LogIn className="w-3.5 h-3.5 text-indigo-500" />
                                    {new Date(item.firstLoginToday).toLocaleTimeString(lang === 'ar' ? 'ar-DZ' : 'fr-FR', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 italic">
                                    {lang === 'ar' ? 'غير متصل اليوم' : 'Non connecté'}
                                  </span>
                                )}
                              </td>

                              <td className="px-4 py-3">
                                {isUserOnline(item.lastActiveAt) ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shadow-xs">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(52,199,89,0.8)] animate-pulse" />
                                    <span>{lang === 'ar' ? 'متصل الآن' : 'En ligne'}</span>
                                  </span>
                                ) : item.lastLogoutToday ? (
                                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-400">
                                    <LogOut className="w-3.5 h-3.5 text-rose-500" />
                                    {new Date(item.lastLogoutToday).toLocaleTimeString(lang === 'ar' ? 'ar-DZ' : 'fr-FR', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                ) : item.lastActiveAt || item.lastLoginToday ? (
                                  <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-zinc-400 text-[11px]">
                                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-zinc-500" />
                                    <span>{formatLastActive(item.lastActiveAt || item.lastLoginToday)}</span>
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>

                              <td className="px-4 py-3 text-center font-mono">
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 font-bold">
                                  {item.loginsTodayCount}
                                </span>
                              </td>

                              <td className="px-4 py-3 text-center">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                                    item.documentsUploadedToday > 0
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                                      : 'bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-400'
                                  }`}
                                >
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>{item.documentsUploadedToday}</span>
                                </span>
                              </td>

                              <td className="px-4 py-3 text-center font-mono text-slate-500 dark:text-slate-400">
                                {item.totalDocumentsUploaded}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Real-Time Live Activity Feed */}
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800/40 bg-white dark:bg-transparent p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#007AFF]" />
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      {lang === 'ar' ? 'سجل العمليات المباشر (اليوم)' : 'Journal d’Activité en Direct'}
                    </h2>
                  </div>
                  <span className="text-xs text-slate-400">
                    {analytics?.recentActivity.length ?? 0} {lang === 'ar' ? 'عملية مسجلة' : 'événements récents'}
                  </span>
                </div>

                <div className="space-y-2.5 max-h-80 overflow-y-auto no-scrollbar">
                  {!analytics || analytics.recentActivity.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-6">
                      {lang === 'ar' ? 'لا توجد أحداث مسجلة لهذا اليوم' : 'Aucun événement récent enregistré'}
                    </p>
                  ) : (
                    analytics.recentActivity.map((log) => {
                      const isLogin = log.action === 'LOGIN';
                      const isLogout = log.action === 'LOGOUT';
                      const isUpload = log.action === 'UPLOAD_DOCUMENT';

                      return (
                        <div
                          key={log.id}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                isLogin
                                  ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                                  : isLogout
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              }`}
                            >
                              {isLogin ? (
                                <LogIn className="w-3.5 h-3.5" />
                              ) : isLogout ? (
                                <LogOut className="w-3.5 h-3.5" />
                              ) : (
                                <Upload className="w-3.5 h-3.5" />
                              )}
                            </div>

                            <div>
                              <p className="font-semibold text-slate-900 dark:text-white leading-tight">
                                {log.user?.fullName || 'Opérateur'}
                                <span className="font-normal text-slate-400 ms-1.5">
                                  @{log.user?.username}
                                </span>
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {isLogin
                                  ? lang === 'ar'
                                    ? 'تسجيل الدخول إلى النظام'
                                    : 'Connexion à la plateforme'
                                  : isLogout
                                  ? lang === 'ar'
                                    ? 'تسجيل الخروج من الجلسة'
                                    : 'Déconnexion de la session'
                                  : `${lang === 'ar' ? 'رفع وثيقة جديدة' : 'Téléversement de pièce'} ${
                                      log.metadata?.matricule
                                        ? `• ${lang === 'ar' ? 'طالب' : 'Étudiant'} ${log.metadata.matricule}`
                                        : ''
                                    }`}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 text-slate-400 text-[11px] font-mono">
                            <Clock className="w-3.5 h-3.5" />
                            <span>
                              {new Date(log.createdAt).toLocaleTimeString(lang === 'ar' ? 'ar-DZ' : 'fr-FR', {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 4: PROCÈS-VERBAL OFFICIEL (PV) */}
          {/* ========================================================================= */}
          {activeTab === 'pv' && (
            <div className="space-y-6 animate-fadeIn max-w-7xl mx-auto w-full print:p-0 print:space-y-0">
              {/* Top Toolbar */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none print:hidden">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {lang === 'ar'
                      ? 'محضر المداولات الرسمي للطلبة المتخرجين (PV)'
                      : 'Procès-Verbal Officiel des Diplômés (PV Certifié)'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {lang === 'ar'
                      ? 'معاينة وطباعة القائمة الاسمية المعتمدة للطلبة المصادق عليهم نهائياً من قبل الإدارة المركزية SDED.'
                      : 'Consultation et impression du bordereau certifié des étudiants validés par la Direction SDED.'}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  {/* Cycle Switcher */}
                  <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-slate-800 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPvCycle('L3');
                        handleLoadSuperPv('L3');
                      }}
                      className={`px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                        selectedPvCycle === 'L3'
                          ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs font-semibold'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {lang === 'ar' ? 'طور الليسانس (L3)' : 'Licence (L3)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPvCycle('M2');
                        handleLoadSuperPv('M2');
                      }}
                      className={`px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                        selectedPvCycle === 'M2'
                          ? 'bg-white dark:bg-slate-800 text-purple-600 dark:text-purple-400 shadow-xs font-semibold'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {lang === 'ar' ? 'طور الماستر (M2)' : 'Master (M2)'}
                    </button>
                  </div>

                  {/* Refresh Button */}
                  <button
                    type="button"
                    disabled={pvLoading}
                    onClick={() => handleLoadSuperPv(selectedPvCycle)}
                    className="h-9 px-4 rounded-xl bg-[#007AFF] text-white text-xs font-semibold shadow-xs active:scale-95 transition-all disabled:opacity-40 flex items-center gap-2 cursor-pointer"
                  >
                    {pvLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    <span>{lang === 'ar' ? 'تحديث المحضر' : 'Actualiser'}</span>
                  </button>
                </div>
              </div>

              {pvLoading ? (
                <div className="p-12 text-center text-slate-500 flex flex-col items-center justify-center gap-3 print:hidden">
                  <Loader2 className="w-8 h-8 animate-spin text-[#007AFF]" />
                  <span className="text-xs">{lang === 'ar' ? 'جاري جلب محضر المداولات…' : 'Chargement du procès-verbal certifié…'}</span>
                </div>
              ) : pvReport ? (
                <PrintablePV report={pvReport} role={currentUser?.role} level={selectedPvCycle} printedBy={currentUser} />
              ) : (
                <div className="p-12 text-center text-slate-400 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 print:hidden">
                  <FileSpreadsheet className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  <p className="font-medium text-xs">
                    {lang === 'ar' ? 'لم يتم العثور على محضر مداولات لهذا الطور.' : 'Aucun procès-verbal disponible pour ce cycle.'}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* ========================================================================= */}
      {/* READ-ONLY STUDENT DIGITAL VAULT DRAWER (`IOSSheet`) */}
      {/* ========================================================================= */}
      <IOSSheet
        isOpen={Boolean(inspectedStudent)}
        onClose={() => setInspectedStudent(null)}
        title={
          inspectedStudent
            ? isRtl
              ? `${inspectedStudent.lastNameAr || inspectedStudent.lastNameFr} ${inspectedStudent.firstNameAr || inspectedStudent.firstNameFr} (${inspectedStudent.matricule})`
              : `${inspectedStudent.lastNameFr} ${inspectedStudent.firstNameFr} (${inspectedStudent.matricule})`
            : ''
        }
        subtitle={
          inspectedStudent
            ? `${isRtl ? inspectedStudent.specialtyAr || inspectedStudent.specialty : inspectedStudent.specialty} • ${
                lang === 'ar' ? 'بكالوريا' : 'Bac'
              } ${inspectedStudent.bacYear} (${inspectedStudent.level})${inspectedStudent.isForeign ? (lang === 'ar' ? ' • 🌍 طالب أجنبي' : ' • 🌍 Étudiant étranger') : ''}`
            : ''
        }
      >
        {inspectedStudent && (
          <div className="space-y-6 p-1">
            {/* Read-Only Notice Badge */}
            <div className="p-3 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40 flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                <Lock className="w-4 h-4 text-slate-400" />
                <span className="font-medium">
                  {lang === 'ar'
                    ? 'الكشف الرقمي مفتوح في وضع المعاينة فقط (غير قابل للرفع أو التعديل)'
                    : 'Coffre numérique en mode consultation seule (téléversement réservé aux opérateurs)'}
                </span>
              </div>
              <LevelBadge level={inspectedStudent.level} />
            </div>

            {/* Rejection / Revision Banner if present */}
            {(inspectedStudent.validationStatus === 'REJECTED' ||
              inspectedStudent.validationStatus === 'REVISION_REQUIRED') && (
              <div className="p-4 rounded-2xl bg-[#FF3B30]/10 border border-[#FF3B30]/20 text-[#FF3B30] text-xs space-y-1.5">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    {inspectedStudent.validationStatus === 'REJECTED'
                      ? lang === 'ar'
                        ? 'الملف مرفوض من طرف المدقق المركزي SDED'
                        : 'Dossier rejeté par l’Auditeur Central SDED'
                      : lang === 'ar'
                      ? 'الملف يتطلب تصحيحاً ومراجعة'
                      : 'Révision requise par l’Audit'}
                  </span>
                </div>
                {inspectedStudent.rejectionComment && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 italic">
                    « {inspectedStudent.rejectionComment} »
                  </p>
                )}
              </div>
            )}

            {/* Badges Bar */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <CompletenessBadge status={inspectedStudent.completenessStatus} size="sm" />
                <ValidationBadge status={inspectedStudent.validationStatus} size="sm" />
              </div>

              <div className="text-xs text-slate-500 font-mono">
                {computeStudentDocumentSlots(inspectedStudent, documentTypes).filter((s) => s.hasUploaded).length} /{' '}
                {computeStudentDocumentSlots(inspectedStudent, documentTypes).filter((s) => s.isRequired).length}{' '}
                {lang === 'ar' ? 'وثائق' : 'pièces'}
              </div>
            </div>

            {/* Required Documents Checklist (Read-Only) */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {lang === 'ar' ? 'كشف الوثائق الرسمية المطلوبة' : 'Inventaire des Pièces Justificatives'}
              </h3>

              <div className="space-y-2.5">
                {computeStudentDocumentSlots(inspectedStudent, documentTypes).map((slot) => {
                  const currentDoc = inspectedStudent.documents?.find(
                    (d) => d.documentTypeId === slot.id,
                  );

                  return (
                    <div
                      key={slot.id}
                      className={`p-3.5 rounded-2xl border transition-all ${
                        slot.hasUploaded
                          ? 'bg-white dark:bg-transparent border-slate-200 dark:border-zinc-800/40'
                          : 'bg-slate-50/50 dark:bg-white/2 border-dashed border-slate-200 dark:border-zinc-800/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              slot.hasUploaded
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-200 dark:bg-white/10 text-slate-400'
                            }`}
                          >
                            {slot.hasUploaded ? (
                              <CheckCircle2 className="w-5 h-5" />
                            ) : (
                              <FileText className="w-5 h-5" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {localizeDocumentTypeName(slot.code, slot.nameFr)}
                            </p>
                            <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                              {slot.isRequired ? (
                                <span className="text-[#FF3B30] font-medium">
                                  {lang === 'ar' ? 'إلزامية' : 'Obligatoire'}
                                </span>
                              ) : (
                                <span>{lang === 'ar' ? 'اختيارية' : 'Optionnelle'}</span>
                              )}

                              {currentDoc && (
                                <>
                                  <span>•</span>
                                  <span>{formatBytes(currentDoc.sizeBytes)}</span>
                                  <span>•</span>
                                  <span>{formatDate(currentDoc.uploadedAt)}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Action: QuickLook Preview (if uploaded) */}
                        <div>
                          {slot.hasUploaded && currentDoc ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewDocument({
                                  document: currentDoc,
                                  studentId: inspectedStudent.id,
                                });
                              }}
                              className="px-3 py-1.5 rounded-xl bg-[#007AFF]/10 hover:bg-[#007AFF] text-[#007AFF] hover:text-white transition-all text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{lang === 'ar' ? 'معاينة' : 'Aperçu'}</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">
                              {lang === 'ar' ? 'غير مرفوعة' : 'Non déposée'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Action Bar: Direct Student Transfer */}
            <div className="pt-4 border-t border-slate-200 dark:border-zinc-800/40">
              <button
                type="button"
                onClick={() => {
                  setTransferStudent(inspectedStudent);
                  setIsTransferModalOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shadow-xs transition-all active:scale-95 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تحويل الطالب إلى مركز آخر' : "Transférer l'étudiant vers un autre centre"}</span>
              </button>
            </div>
          </div>
        )}
      </IOSSheet>

      {/* QuickLook Modal for Read-Only Inspection */}
      {previewDocument && (
        <QuickLookModal
          isOpen={Boolean(previewDocument)}
          onClose={() => setPreviewDocument(null)}
          document={previewDocument.document}
          studentId={previewDocument.studentId}
        />
      )}

      {/* Operator Add / Edit Modal */}
      <OperatorModal
        isOpen={isOperatorModalOpen}
        onClose={() => setIsOperatorModalOpen(false)}
        operatorToEdit={operatorToEdit}
        onSave={handleSaveOperator}
      />

      {/* Profile & Security Modal */}
      <OperatorTrackingSheet operatorId={trackingOperatorId} onClose={() => setTrackingOperatorId(null)} />

      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        currentUser={currentUser}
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
            currentUser?.role !== Role.CENTRAL_ADMIN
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
      {isTransferModalOpen && (
        <TransferModal
          isOpen={isTransferModalOpen}
          student={transferStudent}
          currentUser={currentUser}
          onClose={() => {
            setIsTransferModalOpen(false);
            setTransferStudent(null);
          }}
          onSuccess={() => {
            showToast(
              lang === 'ar' ? 'تم تحويل الطالب بنجاح' : 'Transfert Réalisé',
              lang === 'ar'
                ? 'تم نقل الطالب مباشرة إلى المركز الجامعي المختار وتحديث السجل.'
                : "L'étudiant a été directement réaffecté au centre sélectionné et le registre a été mis à jour.",
              'success'
            );
            loadStudents();
            setInspectedStudent(null);
          }}
        />
      )}
    </div>
  );
}

export default function SuperOperatorDashboard() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#000000]">
          <div className="w-8 h-8 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin" />
        </div>
      }
    >
      <SuperOperatorDashboardContent />
    </Suspense>
  );
}
