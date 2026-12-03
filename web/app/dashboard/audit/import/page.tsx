'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import {
  fetchWithAuth,
  getStoredUser,
  clearStoredAuth,
  formatBytes,
  fetchExcelMappings,
  updateExcelMapping,
  fetchAcademicYears,
} from '@/lib/api';
import { useAuth } from '@/providers/auth-provider';
import { SupplementaryImportPanel } from '@/components/import/SupplementaryImportPanel';
import {
  CohortImportResult,
  ExcelColumnMapping,
  DegreeLevel,
  User,
  AcademicYearSummary,
} from '@/lib/types';
import { useLanguage } from '@/lib/i18n';
import { IOSSheet } from '@/components/IOSSheet';
import { DynamicIslandToast, ToastMessage } from '@/components/DynamicIslandToast';
import { ProfileModal } from '@/components/ProfileModal';
import { Sidebar, getAuditorNavItems } from '@/components/layout/sidebar';
import {
  ArrowLeftRight,
  LayoutList,
  SlidersHorizontal,
  FileCheck,
  BarChart3,
  ShieldCheck,
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  X,
  FileText,
  HelpCircle,
  Loader2,
  ChevronLeft,
  Settings2,
  Edit3,
  Check,
  ArrowRight,
  ArrowLeft,
  Building2,
  GraduationCap,
  Download,
  AlertCircle,
  Copy,
  Info,
  UserPlus,
} from 'lucide-react';

function NationalImportContent() {
  const router = useRouter();
  const { lang, dir, isRtl, t } = useLanguage();

  // 1. Current Operator Auth State
  const { user, logout } = useAuth();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // 2. Active Campaign State
  const [academicYears, setAcademicYears] = useState<AcademicYearSummary[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<number | null>(null);
  const [targetLevel, setTargetLevel] = useState<DegreeLevel | 'ALL'>('ALL');

  // 3. File Selection & Upload State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressStep, setProgressStep] = useState(1);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 4. Ingestion Results & Errors
  const [importResult, setImportResult] = useState<CohortImportResult | null>(null);
  const [errorSearch, setErrorSearch] = useState('');

  // 5. Column Mapping State
  const [activeTab, setActiveTab] = useState<'upload' | 'supplement' | 'mapping'>('upload');
  const [excelMappings, setExcelMappings] = useState<ExcelColumnMapping[]>([]);
  const [isMappingsLoading, setIsMappingsLoading] = useState(false);
  const [mappingSearch, setMappingSearch] = useState('');
  const [editingMapping, setEditingMapping] = useState<ExcelColumnMapping | null>(null);
  const [editHeaderInput, setEditHeaderInput] = useState('');
  const [isSavingMapping, setIsSavingMapping] = useState(false);
  const [isEditSheetOpen, setIsEditSheetOpen] = useState(false);

  // Auth Guard
  useEffect(() => {
    if (!user) return;
    const isAuditor =
      user.role === 'CENTRAL_AUDITOR' ||
      user.role === 'CENTRAL_ADMIN';

    if (!isAuditor) {
      router.push('/dashboard/center');
    }
  }, [user, router]);

  // Load Academic Years
  useEffect(() => {
    fetchAcademicYears()
      .then((years) => {
        setAcademicYears(years);
        const current = years.find((y) => y.isCurrent);
        if (current) setSelectedYearId(current.id);
      })
      .catch((err) => {
        console.warn('Failed to load academic years:', err);
      });
  }, []);

  // Load Column Mappings
  const loadMappings = useCallback(async () => {
    setIsMappingsLoading(true);
    try {
      const data = await fetchExcelMappings();
      if (Array.isArray(data)) {
        setExcelMappings(data);
      }
    } catch (err: any) {
      console.warn('Could not load Excel column mappings:', err?.message);
    } finally {
      setIsMappingsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMappings();
  }, [loadMappings]);

  // Current Academic Year Label
  const activeYear = useMemo(() => {
    return academicYears.find((y) => y.id === selectedYearId) || academicYears.find((y) => y.isCurrent);
  }, [academicYears, selectedYearId]);

  // Filtered Mappings
  const filteredMappings = useMemo(() => {
    if (!mappingSearch.trim()) return excelMappings;
    const q = mappingSearch.toLowerCase();
    return excelMappings.filter(
      (m) =>
        m.dbField.toLowerCase().includes(q) ||
        m.excelHeader.toLowerCase().includes(q) ||
        m.labelFr.toLowerCase().includes(q) ||
        m.labelAr.toLowerCase().includes(q),
    );
  }, [excelMappings, mappingSearch]);

  // Filtered Errors
  const filteredErrors = useMemo(() => {
    if (!importResult?.errors) return [];
    if (!errorSearch.trim()) return importResult.errors;
    const q = errorSearch.toLowerCase();
    return importResult.errors.filter(
      (e) =>
        (e.matricule && e.matricule.toLowerCase().includes(q)) ||
        (e.center && e.center.toLowerCase().includes(q)) ||
        e.reason.toLowerCase().includes(q) ||
        String(e.row).includes(q),
    );
  }, [importResult, errorSearch]);

  // File Selection Handlers
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setImportResult(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && (file.name.endsWith('.xlsx') || file.name.endsWith('.xls'))) {
      setSelectedFile(file);
      setImportResult(null);
    } else {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'صيغة غير صالحة' : 'Format non supporté',
        message:
          lang === 'ar'
            ? 'يرجى اختيار ملف بصيغة .xlsx أو .xls'
            : 'Veuillez sélectionner un fichier au format .xlsx ou .xls',
        type: 'error',
      });
    }
  };

  // Run Ingestion
  const handleRunIngestion = async () => {
    if (!selectedFile) return;

    setIsProcessing(true);
    setProgressStep(1);
    setImportResult(null);

    const timer1 = setTimeout(() => setProgressStep(2), 1400);
    const timer2 = setTimeout(() => setProgressStep(3), 2800);

    const formData = new FormData();
    formData.append('file', selectedFile);
    if (selectedYearId) formData.append('academicYearId', String(selectedYearId));
    if (targetLevel !== 'ALL') formData.append('level', targetLevel);

    try {
      const res = await fetchWithAuth('/students/import', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || (lang === 'ar' ? 'فشل استيراد القائمة الوطنية' : "Échec de l'importation"));
      }

      setImportResult(data.data);
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'اكتملت العملية' : 'Ingestion Réussie',
        message: data.message,
        type: 'success',
      });
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ في الاستيراد' : "Erreur d'importation",
        message: err?.message || (lang === 'ar' ? 'حدث خطأ أثناء معالجة الملف' : 'Erreur inattendue'),
        type: 'error',
      });
    } finally {
      clearTimeout(timer1);
      clearTimeout(timer2);
      setIsProcessing(false);
    }
  };

  // Edit Mapping
  const handleOpenEditMapping = (mapping: ExcelColumnMapping) => {
    setEditingMapping(mapping);
    setEditHeaderInput(mapping.excelHeader);
    setIsEditSheetOpen(true);
  };

  const handleSaveMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMapping) return;

    if (!editHeaderInput.trim()) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'حقل فارغ' : 'Champ vide',
        message:
          lang === 'ar'
            ? 'لا يمكن أن يكون اسم العمود فارغاً'
            : "L'en-tête de colonne ne peut pas être vide",
        type: 'error',
      });
      return;
    }

    setIsSavingMapping(true);
    try {
      const updated = await updateExcelMapping(editingMapping.id, {
        excelHeader: editHeaderInput.trim(),
      });
      setExcelMappings((prev) =>
        prev.map((m) => (m.id === editingMapping.id ? updated : m)),
      );
      setIsEditSheetOpen(false);
      setEditingMapping(null);
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'تم الحفظ' : 'Configuration mise à jour',
        message:
          lang === 'ar'
            ? `تم تحديث عمود ${editingMapping.dbField} بنجاح`
            : `Colonne ${editingMapping.dbField} mise à jour avec succès`,
        type: 'success',
      });
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ' : 'Erreur',
        message: err?.message || 'Erreur lors de la sauvegarde du mapping',
        type: 'error',
      });
    } finally {
      setIsSavingMapping(false);
    }
  };

  // Copy errors to clipboard
  const handleCopyErrors = () => {
    if (!importResult?.errors || importResult.errors.length === 0) return;
    const text = importResult.errors
      .map(
        (e) =>
          `Ligne ${e.row} | Matricule: ${e.matricule || 'N/A'} | Centre: ${e.center || 'N/A'} | Motif: ${e.reason}`,
      )
      .join('\n');
    navigator.clipboard.writeText(text);
    setToast({
      id: String(Date.now()),
      title: lang === 'ar' ? 'تم النسخ' : 'Copié',
      message:
        lang === 'ar'
          ? 'تم نسخ تقرير الأخطاء إلى الحافظة'
          : 'Rapport des erreurs copié dans le presse-papier',
      type: 'info',
    });
  };

  const handleLogout = () => {
    void logout();
  };

  return (
    <div
      className="min-h-screen bg-slate-50 dark:bg-black text-slate-900 dark:text-white flex flex-col md:flex-row selection:bg-[#007AFF]/20 transition-all duration-300"
      dir={dir}
    >
      {/* Dynamic Island Toast */}
      <div className="print:hidden">
        <DynamicIslandToast toast={toast} onDismiss={() => setToast(null)} />
      </div>

      {/* Unified Auditor Sidebar */}
      <Sidebar
        title={
          user?.role === 'CENTRAL_ADMIN'
            ? lang === 'ar'
              ? 'الإدارة المركزية SDED'
              : 'Administration Centrale SDED'
            : user?.role === 'CENTRAL_AUDITOR' || user?.role === 'SUB_AUDITOR'
            ? lang === 'ar'
              ? 'التدقيق المركزي SDED'
              : 'Audit Central SDED'
            : ''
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
        activeYearLabel={activeYear?.label || '2026-2027'}
        navItems={getAuditorNavItems('import', t, lang, {
          canManageSubAuditors:
            user?.role === 'CENTRAL_AUDITOR' ||
            user?.role === 'CENTRAL_ADMIN',
          isSubAuditor: user?.role === 'SUB_AUDITOR',
          isAdmin: user?.role === 'CENTRAL_ADMIN',
        })}
        onLogout={handleLogout}
        onOpenProfile={() => setIsProfileOpen(true)}
      />

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-screen overflow-y-auto no-scrollbar p-4 sm:p-8 space-y-6">
        {/* Top Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-zinc-800/40/80">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#007AFF]/10 dark:bg-[#0A84FF]/20 text-[#007AFF] dark:text-[#0A84FF] flex items-center justify-center border border-[#007AFF]/20">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {lang === 'ar' ? 'الاستيراد الوطني لقوائم المتخرجين' : 'Importation Nationale des Diplômés'}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'ar'
                    ? 'SDED دالي براهيم • التوجيه التلقائي للمراكز الجهوية وتحديث الملفات عبر المعالجة المجمعة'
                    : 'SDED Dely Ibrahim • Ingestion centrale, routage dynamique par centre et lots de 500'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {user?.role === 'CENTRAL_ADMIN' && (
              <button
                type="button"
                onClick={() => router.push('/dashboard/admin')}
                className="h-8 px-3 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'لوحة الإدارة' : "Administration"}</span>
              </button>
            )}
            {/* Active Academic Year Pill */}
            {activeYear && (
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-600/25 text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                <span>{lang === 'ar' ? `الموسم الجامعي : ${activeYear.label}` : `Campagne : ${activeYear.label}`}</span>
              </span>
            )}

            {/* Tab Switcher */}
            <div className="flex items-center p-1 rounded-2xl bg-slate-200/70 dark:bg-zinc-950 border border-slate-300/60 dark:border-slate-700/60 text-xs font-medium">
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl transition-all ${
                  activeTab === 'upload'
                    ? 'bg-white dark:bg-black/60 text-slate-900 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'الرفع والمعالجة' : 'Téléversement & Ingestion'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('supplement')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl transition-all ${
                  activeTab === 'supplement'
                    ? 'bg-white dark:bg-black/60 text-slate-900 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'إضافة تكميلية' : 'Ajout complémentaire'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('mapping')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl transition-all ${
                  activeTab === 'mapping'
                    ? 'bg-white dark:bg-black/60 text-slate-900 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تطابق الأعمدة' : 'Configuration des Colonnes'}</span>
              </button>
            </div>
          </div>
        </header>

        {/* TAB 1: UPLOAD & INGESTION */}
        {activeTab === 'upload' && (
          <div className="space-y-6">
            {/* Filter & Target Controls */}
            <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                {/* Academic Year Selection */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    {lang === 'ar' ? 'الموسم الجامعي المستهدف' : 'Campagne Académique'}
                  </label>
                  <select
                    value={selectedYearId || ''}
                    onChange={(e) => setSelectedYearId(Number(e.target.value))}
                    className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#007AFF]"
                  >
                    {academicYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.label} {y.isCurrent ? (lang === 'ar' ? '(الحالي)' : '(Active)') : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Target Degree Level */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    {lang === 'ar' ? 'طور التخرج' : 'Cycle de Diplôme'}
                  </label>
                  <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                    {(['ALL', 'L3', 'M2'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setTargetLevel(lvl)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                          targetLevel === lvl
                            ? 'bg-white dark:bg-black/60 text-[#007AFF] dark:text-[#0A84FF] shadow-xs font-bold'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {lvl === 'ALL'
                          ? lang === 'ar'
                            ? 'جميع الأطوار'
                            : 'Tous cycles'
                          : lvl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('mapping')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs text-slate-700 dark:text-slate-300 font-medium transition-all active:scale-95"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'التحقق من تسمية الأعمدة' : 'Vérifier colonnes requises'}</span>
                </button>
              </div>
            </div>

            {/* Dropzone Card */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`relative border-2 border-dashed rounded-3xl p-8 sm:p-12 text-center transition-all cursor-pointer ${
                isDragging
                  ? 'border-[#007AFF] bg-[#007AFF]/5 dark:bg-[#0A84FF]/10 scale-[1.005]'
                  : selectedFile
                  ? 'border-emerald-500/60 bg-emerald-500/5 dark:bg-emerald-500/10'
                  : 'border-slate-300 dark:border-slate-800 bg-white dark:bg-transparent hover:border-[#007AFF]/50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx, .xls"
                onChange={handleFileChange}
                className="hidden"
              />

              <div className="max-w-md mx-auto space-y-4">
                <div
                  className={`w-16 h-16 rounded-3xl flex items-center justify-center mx-auto transition-transform ${
                    selectedFile
                      ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 ring-2 ring-emerald-500/30'
                      : 'bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]'
                  }`}
                >
                  {selectedFile ? (
                    <FileSpreadsheet className="w-8 h-8" />
                  ) : (
                    <UploadCloud className="w-8 h-8" />
                  )}
                </div>

                {selectedFile ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-center gap-2">
                      <span className="font-bold text-sm text-slate-900 dark:text-white font-mono break-all">
                        {selectedFile.name}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-semibold">
                        {formatBytes(selectedFile.size)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'ar'
                        ? 'الملف جاهز للمعالجة. انقر على زر التشغيل أدناه.'
                        : 'Fichier prêt pour le traitement. Cliquez sur Ingestion ci-dessous.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <p className="text-base font-semibold text-slate-900 dark:text-white">
                      {lang === 'ar'
                        ? 'اسحب وأفلت الملف الوطني الرسمي للمتخرجين (.xlsx)'
                        : 'Glissez-déposez la liste maîtresse nationale (.xlsx)'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'ar'
                        ? 'أو انقر هنا لتصفح الملفات من جهازك. يدعم ملفات Excel الوطنية التي تضم مختلف المراكز الجامعية.'
                        : 'ou cliquez pour parcourir vos dossiers. Le fichier national peut regrouper les 60 centres régionaux.'}
                    </p>
                  </div>
                )}

                <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                    <span>{lang === 'ar' ? 'توجيه آلي حسب المركز' : 'Routage automatique par centre'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    <Check className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300" />
                    <span>{lang === 'ar' ? 'تحديث بالماتريكول (Upsert)' : 'Upsert matricule Bac'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    <Check className="w-3.5 h-3.5 text-purple-700 dark:text-purple-300" />
                    <span>{lang === 'ar' ? 'دفعات 500 سطر' : 'Lots de 500'}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Action Bar */}
            {selectedFile && (
              <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none animate-fadeIn">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      setImportResult(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    disabled={isProcessing}
                    className="p-2 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                    title={lang === 'ar' ? 'إلغاء الملف' : 'Annuler'}
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {lang === 'ar'
                      ? 'جاهز لتنفيذ الإدراج المجمّع والتوجيه للمراكز.'
                      : 'Prêt pour l’ingestion groupée et le routage vers les centres.'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleRunIngestion}
                  disabled={isProcessing}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-2xl bg-[#007AFF] hover:bg-[#0066CC] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] text-white text-xs font-semibold shadow-md shadow-[#007AFF]/25 cursor-pointer active:scale-95 transition-all disabled:opacity-50"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{lang === 'ar' ? 'جاري المعالجة المجمعة...' : 'Ingestion en cours...'}</span>
                    </>
                  ) : (
                    <>
                      <UploadCloud className="w-4 h-4" />
                      <span>{lang === 'ar' ? 'تشغيل المعالجة الوطنية' : "Lancer l'Ingestion Nationale"}</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Processing Modal Overlay */}
            {isProcessing && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fadeIn">
                <div className="relative w-full max-w-sm bg-white/95 dark:bg-black/95 backdrop-blur-2xl rounded-3xl border border-slate-200 dark:border-zinc-800/40/90 shadow-2xl p-6 space-y-5 text-center animate-scaleUp">
                  <div className="w-16 h-16 rounded-2xl bg-[#007AFF]/10 dark:bg-[#0A84FF]/20 text-[#007AFF] dark:text-[#0A84FF] flex items-center justify-center mx-auto shadow-inner">
                    <Loader2 className="w-8 h-8 animate-spin" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      {lang === 'ar' ? 'معالجة الدفعة الوطنية' : 'Traitement de la Cohorte Nationale'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 min-h-[32px] flex items-center justify-center">
                      {progressStep === 1 &&
                        (lang === 'ar'
                          ? 'تحليل ملف Excel والتعرف على المراكز الجامعية...'
                          : 'Analyse du classeur Excel et détection des centres...')}
                      {progressStep === 2 &&
                        (lang === 'ar'
                          ? 'تنفيذ التوجيه والتحديث المجمّع (باقة 500 سطر)...'
                          : 'Routage dynamique et upsert par lots de 500 lignes...')}
                      {progressStep >= 3 &&
                        (lang === 'ar'
                          ? 'إنهاء وحفظ سجلات التوثيق والتوزيع...'
                          : 'Finalisation et enregistrement du lot national...')}
                    </p>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden shadow-inner">
                    <div
                      className="h-full bg-gradient-to-r from-[#007AFF] to-[#5856D6] dark:from-[#0A84FF] dark:to-[#5E5CE6] transition-all duration-700 ease-out rounded-full"
                      style={{
                        width: progressStep === 1 ? '35%' : progressStep === 2 ? '70%' : '94%',
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'ar'
                      ? 'معالجة مجمعة قيد التنفيذ • يرجى عدم إغلاق النافذة'
                      : 'Traitement sécurisé en cours • Ne fermez pas cette page'}
                  </p>
                </div>
              </div>
            )}

            {/* RESULTS SUMMARY CARD */}
            {importResult && (
              <section className="space-y-6 animate-fadeIn">
                <div className="p-6 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-zinc-800/40">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        {lang === 'ar' ? 'تقرير نتائج الاستيراد الوطني' : "Rapport d'Ingestion Nationale"}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'ar'
                          ? 'ملخص عمليات التوجيه نحو المراكز الجهوية والتحديثات المنفذة'
                          : 'Synthèse des opérations de routage et de synchronisation des centres'}
                      </p>
                    </div>

                    {importResult.errors && importResult.errors.length > 0 && (
                      <button
                        type="button"
                        onClick={handleCopyErrors}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-all active:scale-95"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{lang === 'ar' ? 'نسخ تقرير الأخطاء' : 'Copier les erreurs'}</span>
                      </button>
                    )}
                  </div>

                  {/* 4 Metrics Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-950 border border-slate-200/80 dark:border-slate-700/80 text-center">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {lang === 'ar' ? 'إجمالي الأسطر المقروءة' : 'Lignes traitées'}
                      </p>
                      <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono mt-1">
                        {importResult.totalRows}
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/25 text-center">
                      <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                        {lang === 'ar' ? 'تسجيلات جديدة' : 'Nouveaux inscrits'}
                      </p>
                      <p className="text-2xl font-bold text-emerald-800 dark:text-emerald-300 font-mono mt-1">
                        {importResult.importedCount}
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl bg-blue-500/10 dark:bg-blue-500/15 border border-blue-500/25 text-center">
                      <p className="text-[11px] font-semibold text-[#007AFF] dark:text-[#0A84FF]">
                        {lang === 'ar' ? 'فواتير محدثة (Upsert)' : 'Fiches actualisées'}
                      </p>
                      <p className="text-2xl font-bold text-[#007AFF] dark:text-[#0A84FF] font-mono mt-1">
                        {importResult.updatedCount}
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl bg-red-500/10 dark:bg-red-500/15 border border-red-500/25 text-center">
                      <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                        {lang === 'ar' ? 'أسطر غير مطابقة / مرفوضة' : 'Rejets / Erreurs'}
                      </p>
                      <p className="text-2xl font-bold text-red-600 dark:text-red-400 font-mono mt-1">
                        {importResult.skippedCount}
                      </p>
                    </div>
                  </div>
                </div>

                {/* FAILED ROWS TABLE */}
                {importResult.errors && importResult.errors.length > 0 && (
                  <div className="p-6 rounded-3xl bg-white dark:bg-transparent border border-red-200/80 dark:border-red-900/40 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-red-500/15 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                          <AlertTriangle className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {lang === 'ar' ? 'سجل الأسطر المرفوضة للمراجعة والتصحيح' : 'Lignes nécessitant une correction'}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {lang === 'ar'
                              ? 'الأسطر التي لم يتمكن النظام من ربطها بمركز جامعي معتمد أو تحوي بيانات غير صالحة'
                              : 'Ces lignes n’ont pas pu être affectées à un centre actif ou comportent des données invalides.'}
                          </p>
                        </div>
                      </div>

                      {/* Error Search Filter */}
                      <div className="relative w-full sm:w-64">
                        <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                        <input
                          type="text"
                          placeholder={lang === 'ar' ? 'بحث في الأخطاء...' : 'Filtrer les erreurs...'}
                          value={errorSearch}
                          onChange={(e) => setErrorSearch(e.target.value)}
                          className="w-full h-8 ps-8 pe-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-red-500"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-zinc-800/40">
                      <table className="w-full text-start text-xs">
                        <thead className="bg-slate-100/80 dark:bg-zinc-950 text-slate-600 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700">
                          <tr>
                            <th className="py-2.5 px-3.5 text-start w-16">{lang === 'ar' ? 'السطر' : 'Ligne'}</th>
                            <th className="py-2.5 px-3.5 text-start w-36">{lang === 'ar' ? 'رقم التسجيل' : 'Matricule'}</th>
                            <th className="py-2.5 px-3.5 text-start w-48">{lang === 'ar' ? 'المركز في الملف' : 'Centre extrait'}</th>
                            <th className="py-2.5 px-3.5 text-start">{lang === 'ar' ? 'سبب الرفض' : 'Motif du rejet'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/40">
                          {filteredErrors.slice(0, 100).map((err, idx) => (
                            <tr
                              key={`${err.row}-${idx}`}
                              className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                            >
                              <td className="py-2.5 px-3.5 font-mono font-bold text-slate-500">
                                {err.row}
                              </td>
                              <td className="py-2.5 px-3.5 font-mono text-slate-800 dark:text-slate-200">
                                {err.matricule || '—'}
                              </td>
                              <td className="py-2.5 px-3.5 font-medium text-amber-700 dark:text-amber-400">
                                {err.center || (lang === 'ar' ? 'غير محدد' : 'Non spécifié')}
                              </td>
                              <td className="py-2.5 px-3.5 text-red-600 dark:text-red-400 leading-relaxed font-sans">
                                {err.reason}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {filteredErrors.length > 100 && (
                      <p className="text-[11px] text-slate-400 text-center">
                        {lang === 'ar'
                          ? `يتم عرض أول 100 خطأ من إجمالي ${filteredErrors.length}`
                          : `Affichage des 100 premières erreurs sur un total de ${filteredErrors.length}`}
                      </p>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* TAB 1b: SUPPLEMENTARY IMPORT (students forgotten in the first upload) */}
        {activeTab === 'supplement' && (
          <SupplementaryImportPanel
            lang={lang}
            academicYearId={selectedYearId}
            onToast={(t) => setToast({ id: String(Date.now()), ...t })}
          />
        )}

        {/* TAB 2: COLUMN MAPPING CONFIGURATION */}
        {activeTab === 'mapping' && (
          <div className="space-y-6">
            <div className="p-6 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {lang === 'ar' ? 'تطابق أعمدة ملف Excel الرسمي' : 'Configuration des En-têtes Excel'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'ar'
                      ? 'حدد أسماء الأعمدة في ملف Excel للربط الدقيق مع قاعدة بيانات منصة المتخرجين'
                      : 'Définissez la correspondance entre les colonnes de votre fichier et les champs de la plateforme.'}
                  </p>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder={lang === 'ar' ? 'بحث في الأعمدة...' : 'Filtrer les champs...'}
                    value={mappingSearch}
                    onChange={(e) => setMappingSearch(e.target.value)}
                    className="w-full h-8 ps-8 pe-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#007AFF]"
                  />
                </div>
              </div>

              {/* Notice Card for Center Column */}
              <div className="p-4 rounded-2xl bg-blue-500/10 dark:bg-blue-500/15 border border-blue-500/20 flex items-start gap-3">
                <Info className="w-5 h-5 text-[#007AFF] dark:text-[#0A84FF] shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <span className="font-bold text-[#007AFF] dark:text-[#0A84FF]">
                    {lang === 'ar' ? 'عمود المركز إلزامي للاستيراد الوطني : ' : 'Champ Centre obligatoire pour le routage national : '}
                  </span>
                  {lang === 'ar'
                    ? 'يجب أن يحتوي الملف على عمود يعين المركز الجامعي (رمز أو اسم) لتوزيع المتخرجين تلقائياً على مراكزهم.'
                    : 'Le fichier Excel doit comporter une colonne identifiant le centre universitaire régional (code, nom ou structure) pour permettre au moteur de router automatiquement chaque étudiant.'}
                </div>
              </div>

              {/* Mappings Table */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-zinc-800/40">
                <table className="w-full text-start text-xs">
                  <thead className="bg-slate-100/80 dark:bg-zinc-950 text-slate-600 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-3 px-4 text-start">{lang === 'ar' ? 'الحقل البرمجي' : 'Champ Système'}</th>
                      <th className="py-3 px-4 text-start">{lang === 'ar' ? 'العمود في ملف Excel' : 'En-tête dans Excel'}</th>
                      <th className="py-3 px-4 text-start">{lang === 'ar' ? 'التسمية' : 'Libellé'}</th>
                      <th className="py-3 px-4 text-start">{lang === 'ar' ? 'الحالة' : 'Obligation'}</th>
                      <th className="py-3 px-4 text-end">{lang === 'ar' ? 'إجراء' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/40">
                    {filteredMappings.map((m) => {
                      const isCenterField = m.dbField === 'center';
                      return (
                        <tr
                          key={m.id}
                          className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                            isCenterField ? 'bg-blue-500/5 dark:bg-blue-500/10' : ''
                          }`}
                        >
                          <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-200">
                            {m.dbField}
                            {isCenterField && (
                              <span className="ms-2 px-1.5 py-0.5 rounded-md text-[10px] bg-blue-500/20 text-[#007AFF] dark:text-[#0A84FF] font-semibold">
                                {lang === 'ar' ? 'مفتاح التوجيه' : 'Clé de routage'}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2.5 py-1 rounded-xl bg-slate-200/80 dark:bg-slate-800 font-mono font-semibold text-slate-900 dark:text-white border border-slate-300/60 dark:border-slate-700">
                              {m.excelHeader}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                            {lang === 'ar' ? m.labelAr : m.labelFr}
                          </td>
                          <td className="py-3 px-4">
                            {m.isRequired ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/15 text-red-600 dark:text-red-400">
                                {lang === 'ar' ? 'إلزامي' : 'Obligatoire'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                {lang === 'ar' ? 'اختياري' : 'Optionnel'}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-end">
                            <button
                              type="button"
                              onClick={() => handleOpenEditMapping(m)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-[#007AFF] hover:text-white text-slate-700 dark:text-slate-300 text-xs font-medium transition-all active:scale-95"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{lang === 'ar' ? 'تعديل' : 'Modifier'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Sheet: Edit Column Header */}
      <IOSSheet
        isOpen={isEditSheetOpen}
        onClose={() => {
          if (!isSavingMapping) {
            setIsEditSheetOpen(false);
            setEditingMapping(null);
          }
        }}
        title={lang === 'ar' ? 'تعديل اسم عمود Excel' : 'Modifier l’en-tête de colonne'}
      >
        {editingMapping && (
          <form onSubmit={handleSaveMapping} className="p-6 space-y-5 text-start">
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                {lang === 'ar' ? 'الحقل في قاعدة البيانات' : 'Champ Système Interne'}
              </label>
              <input
                type="text"
                disabled
                value={editingMapping.dbField}
                className="w-full h-10 px-3.5 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-600 dark:text-slate-400 cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-900 dark:text-white mb-1">
                {lang === 'ar' ? 'الاسم المطابق في ملف Excel' : 'En-tête attendu dans le fichier Excel'}
              </label>
              <input
                type="text"
                value={editHeaderInput}
                onChange={(e) => setEditHeaderInput(e.target.value)}
                placeholder="ex : centre, Structure, Code Centre..."
                className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-black/60 border border-slate-300 dark:border-slate-700 text-xs font-mono font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                autoFocus
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                {lang === 'ar'
                  ? 'يقوم النظام بمطابقة هذا الاسم بالضبط أو كجزء من ترويسة ورقة Excel.'
                  : 'Le système analysera la première ligne de votre fichier pour détecter cet intitulé exact.'}
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-zinc-800/40">
              <button
                type="button"
                onClick={() => {
                  setIsEditSheetOpen(false);
                  setEditingMapping(null);
                }}
                disabled={isSavingMapping}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {lang === 'ar' ? 'إلغاء' : 'Annuler'}
              </button>
              <button
                type="submit"
                disabled={isSavingMapping || !editHeaderInput.trim()}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0066CC] dark:bg-[#0A84FF] text-white text-xs font-semibold transition-all active:scale-95 disabled:opacity-50"
              >
                {isSavingMapping ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{lang === 'ar' ? 'جاري الحفظ...' : 'Enregistrement...'}</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'حفظ التعديل' : 'Enregistrer'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </IOSSheet>

      {/* Profile Modal */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        currentUser={user}
      />
    </div>
  );
}

export default function NationalImportPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-black">
          <Loader2 className="w-8 h-8 animate-spin text-[#007AFF]" />
        </div>
      }
    >
      <NationalImportContent />
    </Suspense>
  );
}
