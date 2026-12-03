'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowLeft,
  Building2,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  RefreshCw,
  FolderOpen,
  GraduationCap,
  FileSpreadsheet,
  Loader2,
  AlertCircle,
  Eye,
  SlidersHorizontal,
  LayoutList,
  Layers,
  BarChart3,
  FileCheck,
  ShieldCheck,
  ExternalLink,
  Users,
  Activity,
  Lock,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n';
import { useAuth } from '@/providers/auth-provider';
import {
  getStoredUser,
  clearStoredAuth,
  fetchTransfers,
  fetchWithAuth,
} from '@/lib/api';
import { User, Transfer, Student, Role, TransferStatus, TRANSFER_STATUS_LABELS, AcademicYearSummary } from '@/lib/types';
import { Sidebar, SidebarNavItem, getAuditorNavItems, getSuperOperatorNavItems } from '@/components/layout/sidebar';
import { DynamicIslandToast, ToastMessage } from '@/components/DynamicIslandToast';
import { ProfileModal } from '@/components/ProfileModal';
import { IOSSheet } from '@/components/IOSSheet';
import { TransferModal } from '@/components/students/TransferModal';
import { TransferStatusBadge } from '@/components/transfers/TransferStatusBadge';

const ALLOWED_ROLES: Role[] = [
  Role.SUPER_OPERATOR,
  Role.CENTRAL_AUDITOR,
  Role.SUB_AUDITOR,
  Role.CENTRAL_ADMIN,
];

export default function TransfersPage() {
  const router = useRouter();
  const { lang, t, isRtl, dir } = useLanguage();
  const { user, logout } = useAuth();

  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // Search & Academic Year
  const [searchQuery, setSearchQuery] = useState('');
  const [activeYearLabel, setActiveYearLabel] = useState('2026-2027');
  const [academicYears, setAcademicYears] = useState<AcademicYearSummary[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<number | ''>('');

  // Vault Sheet state
  const [vaultStudent, setVaultStudent] = useState<Student | null>(null);
  const [isVaultOpen, setIsVaultOpen] = useState(false);
  const [isVaultLoading, setIsVaultLoading] = useState(false);

  // Transfer Initiation Modal
  const [isInitiateModalOpen, setIsInitiateModalOpen] = useState(false);

  // Validate authentication & RBAC authorization
  useEffect(() => {
    if (!user) return;

    if (!ALLOWED_ROLES.includes(user.role)) {
      if (user.role === Role.CENTER_LICENCE || user.role === Role.CENTER_MASTER) {
        router.push('/dashboard/center?mode=list');
      } else {
        router.push('/');
      }
      return;
    }
  }, [user, router]);

  // Load Academic Years
  useEffect(() => {
    const fetchYears = async () => {
      try {
        const res = await fetchWithAuth('/centers/academic-years');
        if (res.ok) {
          const years: AcademicYearSummary[] = await res.json();
          setAcademicYears(years);
          const current = years.find((y) => y.isCurrent);
          if (current) {
            setActiveYearLabel(current.label);
            setSelectedYearId(current.id);
          } else if (years.length > 0) {
            setSelectedYearId(years[0].id);
            setActiveYearLabel(years[0].label);
          }
        }
      } catch {
        // Fallback default
      }
    };
    fetchYears();
  }, []);

  // Fetch transfers from API (scoped to selected academic year)
  const loadTransfers = useCallback(async (yearIdOverride?: number) => {
    setIsLoading(true);
    try {
      const targetYearId = yearIdOverride !== undefined
        ? yearIdOverride
        : (selectedYearId !== '' ? Number(selectedYearId) : undefined);
      const data = await fetchTransfers({ academicYearId: targetYearId });
      const stored = getStoredUser();
      const userCenterId = stored?.centerId;
      const isCenterUser = stored?.role === Role.SUPER_OPERATOR;

      // Ensure regional center users only see transfers involving their own center
      if (isCenterUser && userCenterId) {
        const centerFiltered = data.filter(
          (t) => t.fromCenterId === userCenterId || t.toCenterId === userCenterId
        );
        setTransfers(centerFiltered);
      } else {
        setTransfers(data);
      }
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ في التحميل' : 'Erreur de chargement',
        message:
          err.message ||
          (lang === 'ar'
            ? 'تعذر الاتصال بالخادم لجلب سجل التحويلات.'
            : 'Impossible de récupérer le registre des transferts.'),
        type: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  }, [lang, selectedYearId]);

  useEffect(() => {
    if (user && selectedYearId !== '') {
      loadTransfers(Number(selectedYearId));
    }
  }, [user, selectedYearId, loadTransfers]);

  const handleLogout = () => {
    void logout();
  };

  // Open Vault Sheet for quick inspection
  const handleOpenVault = async (studentId: number) => {
    setIsVaultLoading(true);
    setIsVaultOpen(true);
    try {
      const res = await fetchWithAuth(`/students/${studentId}`);
      if (!res.ok) throw new Error("Impossible de charger le dossier de l'étudiant.");
      const data = await res.json();
      setVaultStudent(data);
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ' : 'Erreur',
        message: err.message,
        type: 'error',
      });
      setIsVaultOpen(false);
    } finally {
      setIsVaultLoading(false);
    }
  };

  // Counts by status
  const counts = useMemo(() => {
    return {
      all: transfers.length,
      pending: transfers.filter((t) => t.status === 'PENDING').length,
      approved: transfers.filter((t) => t.status === 'APPROVED').length,
      rejected: transfers.filter((t) => t.status === 'REJECTED').length,
    };
  }, [transfers]);

  // Filtered transfers (defaults to all records, filtered by search query)
  const filteredTransfers = useMemo(() => {
    return transfers.filter((t) => {
      if (!searchQuery.trim()) return true;

      const q = searchQuery.trim().toLowerCase();
      const st = t.student;
      if (!st) return false;

      const mat = (st.matricule || '').toLowerCase();
      const nomFr = (st.lastNameFr || '').toLowerCase();
      const prenomFr = (st.firstNameFr || '').toLowerCase();
      const nomAr = (st.lastNameAr || '').toLowerCase();
      const prenomAr = (st.firstNameAr || '').toLowerCase();

      return (
        mat.includes(q) ||
        nomFr.includes(q) ||
        prenomFr.includes(q) ||
        nomAr.includes(q) ||
        prenomAr.includes(q)
      );
    });
  }, [transfers, searchQuery]);

  // Academic year metadata
  const selectedYear = useMemo(() => {
    return academicYears.find((y) => y.id === Number(selectedYearId)) || null;
  }, [academicYears, selectedYearId]);

  const isArchivedYear = selectedYear ? !selectedYear.isCurrent : false;

  // Role detection
  const isSuperOperator = user?.role === Role.SUPER_OPERATOR;
  const isCenterRole = isSuperOperator;
  const isCenterOperator = false;
  const isAuditor =
    user?.role === Role.CENTRAL_AUDITOR ||
    user?.role === Role.SUB_AUDITOR;

  // Build role-specific sidebar nav items
  const navItems: SidebarNavItem[] = useMemo(() => {
    // 1. Center Supervisor (SUPER_OPERATOR)
    if (isSuperOperator) {
      return getSuperOperatorNavItems('transfers', t, lang, {
        pendingTransfersCount: counts.pending,
      });
    }

    // 2. Central Administrator
    if (user?.role === Role.CENTRAL_ADMIN) {
      return [
        {
          id: 'admin',
          label: lang === 'ar' ? 'لوحة الإدارة المركزية' : "Console d'administration",
          icon: <SlidersHorizontal className="w-4 h-4 shrink-0" />,
          active: false,
          href: '/dashboard/admin',
        },
        {
          id: 'audit',
          label: lang === 'ar' ? 'التدقيق المركزي' : 'Audit Central SDED',
          icon: <ShieldCheck className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />,
          active: false,
          href: '/dashboard/audit',
        },
        {
          id: 'import',
          label: lang === 'ar' ? 'الاستيراد الوطني' : 'Importation Nationale',
          icon: <FileSpreadsheet className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />,
          active: false,
          href: '/dashboard/audit/import',
        },
        {
          id: 'transfers',
          label: lang === 'ar' ? 'التحويلات' : 'Transferts',
          icon: <ArrowLeftRight className="w-4 h-4 shrink-0 text-purple-600 dark:text-purple-400" />,
          active: true,
          href: '/dashboard/transfers',
          badge:
            counts.pending > 0 ? (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-400">
                {counts.pending}
              </span>
            ) : undefined,
        },
      ];
    }

    // 4. Central & Sub-Auditors
    if (isAuditor) {
      const canManageSubAuditors = user?.role === Role.CENTRAL_AUDITOR;
      const isSubAuditor = user?.role === Role.SUB_AUDITOR;

      return getAuditorNavItems('transfers', t, lang, {
        canManageSubAuditors,
        isSubAuditor,
        pendingTransfersCount: counts.pending,
      });
    }

    // Fallback: Safe minimal empty menu (never default to Auditor!)
    return [];
  }, [isSuperOperator, isAuditor, user?.role, t, lang, counts.pending]);

  if (!user || !ALLOWED_ROLES.includes(user.role)) {
    return null;
  }

  return (
    <div
      className="min-h-screen bg-slate-50 dark:bg-[#000000] text-slate-900 dark:text-white flex flex-col md:flex-row selection:bg-[#007AFF]/20 transition-all duration-300"
      dir={dir}
    >
      {/* Dynamic Island Toast */}
      <div className="print:hidden">
        <DynamicIslandToast toast={toast} onDismiss={() => setToast(null)} />
      </div>

      {/* Shared Collapsible Sidebar */}
      <Sidebar
        title={
          isCenterRole && user?.center
            ? isRtl
              ? user.center.nameAr || user.center.nameFr
              : user.center.nameFr || user.center.nameAr
            : user?.role === Role.CENTRAL_ADMIN
            ? lang === 'ar'
              ? 'الإدارة المركزية SDED'
              : 'Administration Centrale SDED'
            : isAuditor
            ? lang === 'ar'
              ? 'التدقيق المركزي SDED'
              : 'Audit Central SDED'
            : ''
        }
        subtitle={
          user?.role === Role.SUPER_OPERATOR && user?.center
            ? `${user.center.code || 'UFC'} • ${
                lang === 'ar' ? 'إشراف ومراقبة المركز' : 'Supervision du Centre'
              }`
            : isCenterRole && user?.center
            ? isRtl
              ? user.center.nameFr || user.center.code
              : user.center.nameAr || user.center.code
            : user?.role === Role.CENTRAL_ADMIN || isAuditor
            ? lang === 'ar'
              ? 'جامعة التكوين المتواصل'
              : 'Université de la Formation Continue'
            : ''
        }
        activeYearLabel={activeYearLabel}
        academicYears={academicYears}
        selectedAcademicYearId={selectedYearId !== '' ? Number(selectedYearId) : null}
        onSelectAcademicYear={(year) => {
          setSelectedYearId(year.id);
          setActiveYearLabel(year.label);
          loadTransfers(year.id);
          if (typeof window !== 'undefined') {
            const p = new URLSearchParams(window.location.search);
            if (year.isCurrent) {
              p.delete('academicYearId');
            } else {
              p.set('academicYearId', String(year.id));
            }
            window.history.pushState({}, '', `?${p.toString()}`);
          }
        }}
        user={user}
        userRoleLabel={
          user?.role === Role.SUPER_OPERATOR
            ? t('superOperatorRoleBadge')
            : user?.role === Role.CENTRAL_ADMIN
            ? lang === 'ar'
              ? 'المسؤول المركزي SDED'
              : 'Administrateur Central SDED'
            : user?.role === Role.SUB_AUDITOR
            ? lang === 'ar'
              ? `مدقق منتدب (${user?.auditorScopes?.length || 0} مراكز)`
              : `Sous-Auditeur (${user?.auditorScopes?.length || 0} périmètres)`
            : user?.role === Role.CENTRAL_AUDITOR
            ? lang === 'ar'
              ? 'التدقيق المركزي (SDED)'
              : 'Auditeur Central SDED'
            : undefined
        }
        navItems={navItems}
        onLogout={handleLogout}
        onOpenProfile={() => setIsProfileOpen(true)}
      />

      {/* Main Transfers Workstation */}
      <main className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden print:h-auto print:overflow-visible">
        <div className="flex-1 min-w-0 overflow-y-auto print:overflow-visible print:h-auto">
          <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6 print:p-0">
            {/* Top Bar Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-zinc-800/40 print:hidden">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center border border-purple-500/20 shrink-0">
                  <ArrowLeftRight className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                    {lang === 'ar' ? 'سجل تحويلات الطلاب' : 'Historique des Transferts'}
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'ar'
                      ? 'متابعة وسجل عمليات تحويل الطلاب بين المراكز الجامعية'
                      : 'Registre et historique des réaffectations inter-centres'}
                  </p>
                </div>
              </div>

              {/* Header Actions */}
              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
                {academicYears.length > 0 && (
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedYearId}
                      onChange={(e) => setSelectedYearId(e.target.value ? Number(e.target.value) : '')}
                      className="h-10 px-3 rounded-xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 shadow-xs cursor-pointer"
                    >
                      {academicYears.map((ay) => (
                        <option key={ay.id} value={ay.id}>
                          {ay.label} {ay.isCurrent ? (lang === 'ar' ? '• نشطة' : '• Active') : (lang === 'ar' ? '• مؤرشفة' : '• Archivée')}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => loadTransfers()}
                  disabled={isLoading}
                  title={lang === 'ar' ? 'تحديث البيانات' : 'Actualiser'}
                  className="p-2.5 rounded-xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-95 shadow-xs"
                >
                  <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-purple-600' : ''}`} />
                </button>
                {!isArchivedYear && (
                  <button
                    type="button"
                    onClick={() => setIsInitiateModalOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shadow-md shadow-purple-600/25 transition-all active:scale-95 cursor-pointer"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                    <span>
                      {lang === 'ar' ? 'طلب تحويل جديد' : 'Nouveau Transfert'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Archive Notification Banner */}
            {isArchivedYear && selectedYear && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-amber-800 dark:text-amber-300">
                <div className="flex items-center gap-2.5">
                  <Lock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div>
                    <p className="text-xs font-semibold">
                      {lang === 'ar'
                        ? `أرشيف السنة الجامعية ${selectedYear.label} • سجل التحويلات مؤرشف ومغلق للعرض والاستشارة فقط.`
                        : `Archive Promotion ${selectedYear.label} • Registre des transferts scellé en lecture seule.`}
                    </p>
                    <p className="text-[11px] text-amber-700/80 dark:text-amber-400/80">
                      {lang === 'ar'
                        ? 'لا يمكن إضافة أو تعديل طلبات التحويل للسنوات المؤرشفة.'
                        : 'Aucun nouveau transfert ou modification de décision ne peut être appliqué sur une campagne archivée.'}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 shrink-0 uppercase tracking-wider border border-amber-500/30">
                  {lang === 'ar' ? 'سجل مؤرشف' : 'Registre Archivé'}
                </span>
              </div>
            )}

            {/* Quick Metrics Ribbon */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 print:grid-cols-4">
              {/* All */}
              <div className="p-4 rounded-2xl border bg-white dark:bg-transparent border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? 'كافة التحويلات' : 'Total Transferts'}
                  </span>
                  <ArrowLeftRight className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                </div>
                <div className="mt-2 text-2xl font-bold font-mono text-slate-900 dark:text-white">
                  {counts.all}
                </div>
              </div>

              {/* Pending */}
              <div className="p-4 rounded-2xl border bg-white dark:bg-transparent border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {TRANSFER_STATUS_LABELS.PENDING[lang === 'ar' ? 'ar' : 'fr']}
                  </span>
                  <Clock className="w-4 h-4 text-amber-500" />
                </div>
                <div className="mt-2 text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 flex items-center gap-2">
                  <span>{counts.pending}</span>
                  {counts.pending > 0 && (
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  )}
                </div>
              </div>

              {/* Approved */}
              <div className="p-4 rounded-2xl border bg-white dark:bg-transparent border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? 'مقبول / محول' : 'Approuvés'}
                  </span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                </div>
                <div className="mt-2 text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                  {counts.approved}
                </div>
              </div>

              {/* Rejected */}
              <div className="p-4 rounded-2xl border bg-white dark:bg-transparent border-slate-200 dark:border-zinc-800/40 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? 'مرفوض' : 'Rejetés'}
                  </span>
                  <XCircle className="w-4 h-4 text-rose-500" />
                </div>
                <div className="mt-2 text-2xl font-bold font-mono text-rose-600 dark:text-rose-400">
                  {counts.rejected}
                </div>
              </div>
            </div>

            {/* Search Bar Container */}
            <div className="p-3 rounded-2xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-xs">
              <div className="relative w-full">
                <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'البحث برقم التسجيل، اللقب أو الاسم...'
                      : "Rechercher par matricule, nom ou prénom d'étudiant..."
                  }
                  className="w-full ps-10 pe-4 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                />
              </div>
            </div>

            {/* Transfers Data Table */}
            <div className="rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-zinc-800/40 bg-slate-50/75 dark:bg-white/[0.02] text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                      <th className="px-4 py-3.5 text-start whitespace-nowrap">
                        {lang === 'ar' ? 'الطالب' : 'Étudiant'}
                      </th>
                      <th className="px-4 py-3.5 text-start whitespace-nowrap">
                        {lang === 'ar' ? 'مركز الانطلاق (Origine)' : "Centre d'Origine"}
                      </th>
                      <th className="px-4 py-3.5 text-start whitespace-nowrap">
                        {lang === 'ar' ? 'مركز الوصول (Destination)' : 'Centre de Destination'}
                      </th>
                      <th className="px-4 py-3.5 text-start whitespace-nowrap">
                        {lang === 'ar' ? 'صاحب الطلب (Initié par)' : 'Initié par'}
                      </th>
                      <th className="px-4 py-3.5 text-start whitespace-nowrap">
                        {lang === 'ar' ? 'التاريخ' : 'Date'}
                      </th>
                      <th className="px-4 py-3.5 text-start whitespace-nowrap">
                        {lang === 'ar' ? 'السبب / المبرر' : 'Motif'}
                      </th>
                      <th className="px-4 py-3.5 text-center whitespace-nowrap">
                        {lang === 'ar' ? 'الحالة' : 'Statut'}
                      </th>
                      <th className="px-4 py-3.5 text-end whitespace-nowrap sticky right-0 rtl:right-auto rtl:left-0 inset-inline-end-0 z-10 bg-slate-50 dark:bg-black border-l rtl:border-l-0 rtl:border-r border-slate-200 dark:border-zinc-800/40">
                        {lang === 'ar' ? 'الإجراءات' : 'Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/40">
                    {isLoading ? (
                      <tr>
                        <td colSpan={8} className="py-20 text-center text-slate-400">
                          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-purple-600" />
                          <span>{lang === 'ar' ? 'جارٍ تحميل سجل التحويلات...' : 'Chargement du registre des transferts...'}</span>
                        </td>
                      </tr>
                    ) : filteredTransfers.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-20 text-center text-slate-400">
                          <ArrowLeftRight className="w-8 h-8 mx-auto mb-2 opacity-30" />
                          <p className="font-medium">
                            {lang === 'ar'
                              ? 'لا توجد طلبات تحويل مطابقة للشروط المحددة.'
                              : 'Aucun enregistrement de transfert ne correspond aux critères.'}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      filteredTransfers.map((item) => {
                        const st = item.student;
                        const isPending = item.status === 'PENDING';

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

                        const studentFr = st ? `${st.lastNameFr} ${st.firstNameFr}` : '—';
                        const studentAr = st ? `${st.lastNameAr || ''} ${st.firstNameAr || ''}` : '';

                        return (
                          <tr
                            key={item.id}
                            className={`group transition-colors ${
                              isPending
                                ? 'bg-amber-500/[0.03] dark:bg-amber-500/[0.05] hover:bg-amber-500/[0.06]'
                                : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.02]'
                            }`}
                          >
                            {/* Student */}
                            <td className="px-4 py-3.5 align-middle">
                              <div className="font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                {isRtl ? (studentAr.trim() || studentFr) : studentFr}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {isRtl ? studentFr : studentAr}
                              </div>
                              <div className="flex items-center gap-1.5 mt-1">
                                <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 font-medium">
                                  {st?.matricule}
                                </span>
                                {st?.level && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400">
                                    {st.level}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Origin Center */}
                            <td className="px-4 py-3.5 align-middle">
                              <div className="font-medium text-slate-800 dark:text-slate-200 line-clamp-1" title={originName}>
                                {originName}
                              </div>
                              <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-white/10 text-slate-500">
                                {item.fromCenter?.code}
                              </span>
                            </td>

                            {/* Destination Center */}
                            <td className="px-4 py-3.5 align-middle">
                              <div className="flex items-center gap-1.5">
                                <ArrowRight className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 rtl:rotate-180 shrink-0" />
                                <div>
                                  <div className="font-semibold text-purple-900 dark:text-purple-300 line-clamp-1" title={destName}>
                                    {destName}
                                  </div>
                                  <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-purple-500/10 text-purple-700 dark:text-purple-400 font-medium">
                                    {item.toCenter?.code}
                                  </span>
                                </div>
                              </div>
                            </td>

                            {/* Initiated By */}
                            <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                              <div className="font-medium text-slate-800 dark:text-slate-200">
                                {item.initiatedBy?.fullName || item.initiatedBy?.username || '—'}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                {item.initiatedBy?.role === Role.SUPER_OPERATOR
                                  ? lang === 'ar'
                                    ? 'مدير المركز'
                                    : 'Directeur de centre'
                                  : item.initiatedBy?.role === Role.CENTER_LICENCE || item.initiatedBy?.role === Role.CENTER_MASTER
                                  ? lang === 'ar'
                                    ? 'مشغل مركز'
                                    : 'Opérateur Centre'
                                  : lang === 'ar'
                                  ? 'تدقيق مركزي'
                                  : 'Auditeur Central'}
                              </div>
                            </td>

                            {/* Date */}
                            <td className="px-4 py-3.5 align-middle whitespace-nowrap text-slate-600 dark:text-slate-400 text-xs font-mono">
                              {new Date(item.createdAt).toLocaleDateString(lang === 'ar' ? 'ar-DZ' : 'fr-FR', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                              })}
                              <div className="text-[10px] text-slate-400 font-sans">
                                {new Date(item.createdAt).toLocaleTimeString(lang === 'ar' ? 'ar-DZ' : 'fr-FR', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </div>
                            </td>

                            {/* Reason */}
                            <td className="px-4 py-3.5 align-middle max-w-[200px]">
                              {item.reason ? (
                                <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2 leading-tight" title={item.reason}>
                                  {item.reason}
                                </p>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>

                            {/* Status Badge */}
                            <td className="px-4 py-3.5 align-middle text-center whitespace-nowrap">
                              <TransferStatusBadge status={item.status} />
                            </td>

                            {/* Actions */}
                            <td className="px-4 py-3.5 text-end whitespace-nowrap sticky right-0 rtl:right-auto rtl:left-0 inset-inline-end-0 z-10 bg-white dark:bg-black border-l rtl:border-l-0 rtl:border-r border-slate-200 dark:border-zinc-800/40 align-middle">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {/* Digital Vault button */}
                                <button
                                  type="button"
                                  onClick={() => handleOpenVault(item.studentId)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-[#007AFF]/10 text-slate-700 dark:text-slate-200 hover:text-[#007AFF] text-xs font-medium transition-all active:scale-95 whitespace-nowrap"
                                  title={t('digitalVault')}
                                >
                                  <FolderOpen className="w-3.5 h-3.5" />
                                  <span className="whitespace-nowrap">{t('vaultPill')}</span>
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
        </div>
      </main>

      {/* Digital Vault Slide-Over Preview Sheet */}
      <IOSSheet
        isOpen={isVaultOpen}
        onClose={() => {
          setIsVaultOpen(false);
          setVaultStudent(null);
        }}
        title={
          vaultStudent
            ? isRtl
              ? `${vaultStudent.lastNameAr || vaultStudent.lastNameFr} ${vaultStudent.firstNameAr || vaultStudent.firstNameFr} (${vaultStudent.matricule})`
              : `${vaultStudent.lastNameFr} ${vaultStudent.firstNameFr} (${vaultStudent.matricule})`
            : t('digitalVault')
        }
        subtitle={
          vaultStudent
            ? `${vaultStudent.specialty} — Bac ${vaultStudent.bacYear} (${vaultStudent.level})`
            : undefined
        }
      >
        {isVaultLoading ? (
          <div className="py-20 text-center text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-purple-600" />
            <p>{lang === 'ar' ? 'جارٍ تحميل المستندات...' : 'Chargement des pièces numérisées...'}</p>
          </div>
        ) : vaultStudent ? (
          <div className="p-6 space-y-6">
            {/* Student metadata banner */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">{lang === 'ar' ? 'المركز الحالي' : 'Centre actuel'}</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {vaultStudent.center ? (isRtl ? vaultStudent.center.nameAr : vaultStudent.center.nameFr) : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">{lang === 'ar' ? 'طريقة البكالوريا' : 'Triage Bac'}</span>
                <span className="font-mono font-medium px-2 py-0.5 rounded bg-blue-500/10 text-blue-600">
                  {vaultStudent.bacMethod}
                </span>
              </div>
            </div>

            {/* Document list */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {lang === 'ar' ? 'الوثائق الرقمية المودعة' : 'Pièces Déposées au Coffre'}
              </h4>
              {(!vaultStudent.documents || vaultStudent.documents.length === 0) ? (
                <div className="p-8 text-center text-slate-400 bg-slate-50 dark:bg-white/5 rounded-2xl border border-dashed border-slate-200 dark:border-zinc-800/40">
                  <p className="text-xs font-medium">
                    {lang === 'ar' ? 'لا توجد وثائق رقمية مرفوعة بعد.' : 'Aucun document numérisé pour cet étudiant.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {vaultStudent.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-zinc-800/40 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {doc.documentType ? (isRtl ? doc.documentType.nameAr : doc.documentType.nameFr) : doc.originalFilename}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono truncate">
                          {doc.originalFilename} • {(doc.sizeBytes / 1024).toFixed(1)} KB
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        {lang === 'ar' ? 'مرفوع' : 'Disponible'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Link to focus / audit view */}
            <div className="pt-4 border-t border-slate-200 dark:border-zinc-800/40">
              <Link
                href={
                  isCenterOperator
                    ? `/dashboard/center?mode=focus&studentId=${vaultStudent.id}`
                    : `/dashboard/audit?mode=focus&studentId=${vaultStudent.id}`
                }
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shadow-sm transition-all active:scale-95"
              >
                <span>{lang === 'ar' ? 'فتح في مساحة العمل الكاملة' : 'Ouvrir dans le poste de travail complet'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        ) : null}
      </IOSSheet>

      {/* Transfer Initiation Modal */}
      {isInitiateModalOpen && (
        <TransferModal
          isOpen={isInitiateModalOpen}
          student={vaultStudent || (transfers[0]?.student as any) || null}
          currentUser={user}
          onClose={() => setIsInitiateModalOpen(false)}
          onSuccess={(newTransfer) => {
            loadTransfers();
            setToast({
              id: String(Date.now()),
              title: lang === 'ar' ? 'تم تحويل الطالب بنجاح' : 'Transfert Réalisé',
              message:
                lang === 'ar'
                  ? 'تم تحويل الطالب مباشرة إلى المركز المختار وتحديث السجل.'
                  : "L'étudiant a été directement transféré vers le centre sélectionné et le registre a été mis à jour.",
              type: 'success',
            });
          }}
        />
      )}

      {/* Profile Modal */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        currentUser={user}
      />
    </div>
  );
}

