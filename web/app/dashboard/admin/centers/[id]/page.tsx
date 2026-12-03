'use client';

import React, { useState, useEffect, useCallback, useMemo, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  fetchCenterById,
  clearCenterDocuments,
  deleteCenterCohort,
  resetCenterVault,
} from '@/lib/api';
import { useAuth } from '@/providers/auth-provider';
import { Center, Role } from '@/lib/types';
import { useLanguage } from '@/lib/i18n';
import { ThemeToggle } from '@/components/ThemeToggle';
import { DynamicIslandToast, ToastMessage } from '@/components/DynamicIslandToast';
import {
  ArrowLeft,
  Building2,
  GraduationCap,
  FileSpreadsheet,
  FileText,
  Users,
  AlertTriangle,
  FileX,
  Trash2,
  ArchiveX,
  ShieldAlert,
  Loader2,
  Lock,
  Unlock,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';

type DangerActionType = 'DOCUMENTS' | 'COHORT' | 'VAULT';

function CenterDetailsAdminContent() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const { t, lang, dir, toggleLanguage } = useLanguage();

  const centerId = Number(params?.id);

  const [center, setCenter] = useState<Center | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Security Lock Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeAction, setActiveAction] = useState<DangerActionType | null>(null);
  const [confirmationInput, setConfirmationInput] = useState('');
  const [isExecuting, setIsExecuting] = useState(false);

  // Load center details
  const loadCenter = useCallback(async () => {
    if (!centerId || isNaN(centerId)) return;
    try {
      setLoading(true);
      const data = await fetchCenterById(centerId);
      setCenter(data);
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ في التحميل' : 'Erreur de chargement',
        message: err.message || (lang === 'ar' ? 'تعذر تحميل بيانات المركز.' : 'Impossible de charger le centre.'),
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [centerId, lang]);

  // Auth enforcement
  useEffect(() => {
    if (!user) return;
    if (user.role !== 'CENTRAL_ADMIN') {
      router.push('/');
      return;
    }
    loadCenter();
  }, [user, router, loadCenter]);

  // Expected confirmation string
  const expectedConfirmationString = useMemo(() => {
    if (!center) return '';
    return `SUPPRIMER-${center.code}`;
  }, [center]);

  const isConfirmationMatch = confirmationInput.trim() === expectedConfirmationString;

  // Open modal for a specific action
  const handleOpenDangerModal = (action: DangerActionType) => {
    setActiveAction(action);
    setConfirmationInput('');
    setIsModalOpen(true);
  };

  const handleCloseDangerModal = () => {
    if (isExecuting) return;
    setIsModalOpen(false);
    setActiveAction(null);
    setConfirmationInput('');
  };

  // Execute the confirmed danger action
  const handleExecuteDangerAction = async () => {
    if (!center || !activeAction || !isConfirmationMatch || isExecuting) return;

    setIsExecuting(true);
    try {
      if (activeAction === 'DOCUMENTS') {
        const res = await clearCenterDocuments(center.id);
        setToast({
          id: String(Date.now()),
          title: lang === 'ar' ? 'تم تفريغ الخزينة' : 'Coffre-fort vidé',
          message: res.message,
          type: 'success',
        });
      } else if (activeAction === 'COHORT') {
        const res = await deleteCenterCohort(center.id);
        setToast({
          id: String(Date.now()),
          title: lang === 'ar' ? 'تم حذف الدفعة' : 'Cohorte supprimée',
          message: res.message,
          type: 'success',
        });
      } else if (activeAction === 'VAULT') {
        const res = await resetCenterVault(center.id);
        setToast({
          id: String(Date.now()),
          title: lang === 'ar' ? 'إعادة تهيئة شاملة' : 'Réinitialisation totale',
          message: res.message,
          type: 'success',
        });
      }

      handleCloseDangerModal();
      await loadCenter();
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'فشل الإجراء' : 'Échec de l’opération',
        message: err.message || (lang === 'ar' ? 'حدث خطأ أثناء تنفيذ الحذف.' : 'Erreur lors de la suppression.'),
        type: 'error',
      });
    } finally {
      setIsExecuting(false);
    }
  };

  if (loading && !center) {
    return (
      <div className="min-h-screen bg-[#F2F2F7] dark:bg-[#000000] flex items-center justify-center p-4" dir={dir}>
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#007AFF]" />
          <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
            {lang === 'ar' ? 'جاري تحميل ملف المركز…' : 'Chargement du centre régional…'}
          </p>
        </div>
      </div>
    );
  }

  if (!center) {
    return (
      <div className="min-h-screen bg-[#F2F2F7] dark:bg-[#000000] flex items-center justify-center p-4" dir={dir}>
        <div className="text-center space-y-3 bg-white dark:bg-transparent p-8 rounded-3xl border border-black dark:border-slate-800 shadow-sm max-w-md w-full">
          <Building2 className="w-10 h-10 text-slate-400 mx-auto" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {lang === 'ar' ? 'المركز الإقليمي غير موجود' : 'Centre régional introuvable'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'ar' ? 'المعرف المطلوب غير مسجل في المنصة.' : 'L’identifiant spécifié n’existe pas dans la base.'}
          </p>
          <button
            type="button"
            onClick={() => router.push('/dashboard/admin')}
            className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#007AFF] text-white text-xs font-semibold shadow-sm hover:bg-[#0066CC] active:scale-95 transition-all"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            <span>{t('backToCentersList')}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-slate-50 dark:bg-[#000000] text-slate-900 dark:text-white flex flex-col selection:bg-[#007AFF]/20 transition-all duration-300"
      dir={dir}
    >
      {/* Toast Notification Container */}
      <DynamicIslandToast toast={toast} onDismiss={() => setToast(null)} />

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/80 dark:bg-black/80 backdrop-blur-md border-b border-black dark:border-zinc-800/40 px-4 sm:px-6 py-3.5 transition-colors">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => router.push('/dashboard/admin')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-black dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all active:scale-95 shrink-0"
              title={t('backToCentersList')}
            >
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
              <span className="hidden sm:inline">{t('backToCentersList')}</span>
            </button>

            <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono font-bold text-xs bg-[#007AFF]/10 dark:bg-[#007AFF]/20 text-[#007AFF] border border-blue-300 dark:border-blue-800 px-2 py-0.5 rounded-md">
                  {center.code}
                </span>
                <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                  {center.nameFr}
                </h1>
                <span className="text-xs text-slate-400 font-arabic font-medium truncate">
                  ({center.nameAr})
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadCenter}
              disabled={loading}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-black dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
              title={t('refreshData')}
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={toggleLanguage}
              className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-black dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors uppercase"
            >
              {lang === 'fr' ? 'العربية' : 'Français'}
            </button>

            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Center Overview Hero Card */}
        <section className="bg-white dark:bg-transparent border border-black dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-[#007AFF] border border-blue-200 dark:border-blue-900/60">
                <Building2 className="w-3.5 h-3.5" />
                <span>{t('centerManagementTitle')}</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {center.nameFr} • <span className="font-arabic font-medium">{center.nameAr}</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-[#98989D]">
                {t('centerManagementSubtitle')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-1 rounded-xl text-xs font-bold border border-black dark:border-slate-800 ${
                  center.isActive
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                }`}
              >
                {center.isActive ? t('active') : t('inactive')}
              </span>

              <span
                className={`px-3 py-1 rounded-xl text-xs font-bold border border-black dark:border-slate-800 ${
                  center.level === 'L3'
                    ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                    : center.level === 'M2'
                    ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300'
                    : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300'
                }`}
              >
                {center.level === 'L3'
                  ? t('centerCycleLicence')
                  : center.level === 'M2'
                  ? t('centerCycleMaster')
                  : t('centerCycleAll')}
              </span>
            </div>
          </div>

          {/* Statistics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 pt-4 border-t border-black dark:border-zinc-800/40">
            {/* 1. Students Count */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-transparent border border-black dark:border-zinc-800/40 space-y-1">
              <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold">
                <GraduationCap className="w-4 h-4 text-[#5856D6]" />
                <span>{t('centerStatStudents')}</span>
              </div>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {(center.studentCount ?? 0).toLocaleString()}
              </p>
              <div className="text-[10px] text-slate-500 flex items-center gap-2">
                <span>L3: {(center.l3Count ?? 0).toLocaleString()}</span>
                <span>•</span>
                <span>M2: {(center.m2Count ?? 0).toLocaleString()}</span>
              </div>
            </div>

            {/* 2. Documents in Vault */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-transparent border border-black dark:border-zinc-800/40 space-y-1">
              <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold">
                <FileText className="w-4 h-4 text-[#007AFF]" />
                <span>{t('centerStatDocs')}</span>
              </div>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {(center.documentsCount ?? 0).toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500">
                {lang === 'ar' ? 'ملفات رقمية مؤمنة' : 'Fichiers numérisés en coffre'}
              </p>
            </div>

            {/* 3. Excel Import Batches */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-transparent border border-black dark:border-zinc-800/40 space-y-1">
              <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>{t('centerStatBatches')}</span>
              </div>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {(center.importBatchCount ?? 0).toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500">
                {lang === 'ar' ? 'دفعات إكسل مستوردة' : 'Fichiers Excel importés'}
              </p>
            </div>

            {/* 4. Active Operators */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-transparent border border-black dark:border-zinc-800/40 space-y-1">
              <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold">
                <Users className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>{t('centerStatOperators')}</span>
              </div>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {(center.operatorCount ?? 0).toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500">
                {lang === 'ar' ? 'حسابات مستخدمين نشطة' : 'Comptes actifs rattachés'}
              </p>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* ZONE DE DANGER (DANGER ZONE SECTION) */}
        {/* ========================================================================= */}
        <section className="rounded-3xl border border-red-600 dark:border-red-900 bg-red-50 dark:bg-red-950/10 p-6 sm:p-8 space-y-6 shadow-sm">
          {/* Section Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-red-300 dark:border-red-900/60">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-red-900 dark:text-red-300 tracking-tight">
                  {t('dangerZoneTitle')}
                </h3>
                <p className="text-xs text-red-700/80 dark:text-red-400/80">
                  {t('dangerZoneSubtitle')}
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200 text-xs font-semibold border border-red-300 dark:border-red-800/60 self-start sm:self-auto">
              <ShieldAlert className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
              <span>{lang === 'ar' ? 'صلاحيات الإدارة المركزية فقط' : 'Admin Central Uniquement'}</span>
            </div>
          </div>

          <p className="text-xs text-red-800 dark:text-red-300/90 leading-relaxed">
            {t('dangerZoneWarning')}
          </p>

          {/* Danger Zone Actions Cards Grid */}
          <div className="space-y-4">
            {/* ACTION 1: Vider le Coffre-Fort Documentaire */}
            <div className="bg-white dark:bg-transparent border border-black dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors">
              <div className="flex items-start gap-3.5 max-w-2xl">
                <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                  <FileX className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {t('clearDocumentsAction')}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {t('clearDocumentsDesc')}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                    {lang === 'ar'
                      ? `التأثير: حذف ${(center.documentsCount ?? 0).toLocaleString()} وثيقة محفوظة مع الإبقاء على ${(center.studentCount ?? 0).toLocaleString()} طالب.`
                      : `Impact : Suppression de ${(center.documentsCount ?? 0).toLocaleString()} documents, conservation des ${(center.studentCount ?? 0).toLocaleString()} étudiants.`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleOpenDangerModal('DOCUMENTS')}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold border border-black dark:border-slate-800 shadow-sm active:scale-95 transition-all shrink-0"
              >
                <FileX className="w-4 h-4" />
                <span>{t('clearDocumentsAction')}</span>
              </button>
            </div>

            {/* ACTION 2: Supprimer la Cohorte (Excel) */}
            <div className="bg-white dark:bg-transparent border border-black dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors">
              <div className="flex items-start gap-3.5 max-w-2xl">
                <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {t('deleteCohortAction')}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {t('deleteCohortDesc')}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                    {lang === 'ar'
                      ? `التأثير: حذف ${(center.studentCount ?? 0).toLocaleString()} طالب وكافة وثائقهم الرقمية.`
                      : `Impact : Suppression de ${(center.studentCount ?? 0).toLocaleString()} étudiants et de tous leurs documents.`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleOpenDangerModal('COHORT')}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold border border-black dark:border-slate-800 shadow-sm active:scale-95 transition-all shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t('deleteCohortAction')}</span>
              </button>
            </div>

            {/* ACTION 3: Réinitialisation Totale (Les deux) */}
            <div className="bg-white dark:bg-transparent border border-black dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors">
              <div className="flex items-start gap-3.5 max-w-2xl">
                <div className="w-9 h-9 rounded-xl bg-red-100 dark:bg-red-950/60 border border-red-400 dark:border-red-800 text-red-700 dark:text-red-400 flex items-center justify-center shrink-0 mt-0.5">
                  <ArchiveX className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-red-600 dark:text-red-400">
                    {t('resetVaultAction')}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {t('resetVaultDesc')}
                  </p>
                  <p className="text-[11px] font-mono text-red-500 dark:text-red-400 font-semibold">
                    {lang === 'ar'
                      ? 'التأثير الأقصى: تصفير كامل وشامل لجميع الملفات والطلبة ودفعات الاستيراد لهذا المركز.'
                      : 'Impact maximal : Remise à zéro complète du coffre, des cohortes et des lots d’importation.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleOpenDangerModal('VAULT')}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold border border-black dark:border-slate-800 shadow-sm active:scale-95 transition-all shrink-0"
              >
                <ArchiveX className="w-4 h-4" />
                <span>{t('resetVaultAction')}</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* ========================================================================= */}
      {/* THE SECURITY LOCK (CONFIRMATION MODAL) */}
      {/* ========================================================================= */}
      {isModalOpen && center && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-transparent border-2 border-red-600 dark:border-red-800 rounded-3xl max-w-lg w-full p-6 sm:p-7 space-y-5 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-2xl bg-red-100 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {t('securityLockTitle')}
                </h3>
                <p className="text-xs text-red-600 dark:text-red-400 font-semibold">
                  {activeAction === 'DOCUMENTS' && t('clearDocumentsAction')}
                  {activeAction === 'COHORT' && t('deleteCohortAction')}
                  {activeAction === 'VAULT' && t('resetVaultAction')}
                </p>
              </div>
            </div>

            {/* Instruction Warning */}
            <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 text-xs text-red-900 dark:text-red-200 leading-relaxed">
              {lang === 'ar' ? (
                <span>
                  لتأكيد هذا الحذف النهائي، يرجى كتابة{' '}
                  <b className="font-mono font-bold text-red-600 dark:text-red-400 bg-red-100/80 dark:bg-red-900/50 px-1.5 py-0.5 rounded select-all">
                    SUPPRIMER-{center.code}
                  </b>{' '}
                  أدناه.
                </span>
              ) : (
                <span>
                  Pour confirmer cette destruction irréversible, veuillez taper{' '}
                  <b className="font-mono font-bold text-red-600 dark:text-red-400 bg-red-100/80 dark:bg-red-900/50 px-1.5 py-0.5 rounded select-all">
                    SUPPRIMER-{center.code}
                  </b>{' '}
                  ci-dessous.
                </span>
              )}
            </div>

            {/* Input Field for typed validation string */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                <span>{lang === 'ar' ? 'رمز التأكيد الإلزامي :' : 'Code de confirmation obligatoire :'}</span>
                <span className="font-mono text-[11px] text-slate-400">
                  SUPPRIMER-{center.code}
                </span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  autoFocus
                  value={confirmationInput}
                  onChange={(e) => setConfirmationInput(e.target.value)}
                  placeholder={`SUPPRIMER-${center.code}`}
                  disabled={isExecuting}
                  className="w-full h-11 px-4 rounded-xl bg-slate-50 dark:bg-black/60 border border-black dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-red-500 shadow-2xs"
                />
                <div className="absolute end-3.5 top-1/2 -translate-y-1/2">
                  {isConfirmationMatch ? (
                    <Unlock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Lock className="w-4 h-4 text-slate-400" />
                  )}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleCloseDangerModal}
                disabled={isExecuting}
                className="w-full sm:w-auto h-10 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold border border-black dark:border-slate-700 transition-colors"
              >
                {t('cancelAction')}
              </button>

              <button
                type="button"
                onClick={handleExecuteDangerAction}
                disabled={!isConfirmationMatch || isExecuting}
                className={`w-full sm:w-auto h-10 px-5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border border-black dark:border-slate-800 shadow-sm transition-all ${
                  isConfirmationMatch && !isExecuting
                    ? 'bg-red-600 hover:bg-red-700 text-white cursor-pointer active:scale-95'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-60'
                }`}
              >
                {isExecuting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>{lang === 'ar' ? 'جاري التنفيذ…' : 'Destruction en cours…'}</span>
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
        </div>
      )}
    </div>
  );
}

export default function CenterDetailsAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 dark:bg-[#121212] flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#007AFF]" />
        </div>
      }
    >
      <CenterDetailsAdminContent />
    </Suspense>
  );
}
