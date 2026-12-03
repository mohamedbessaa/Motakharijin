'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  BarChart3,
  Clock,
  Calendar,
  TrendingUp,
  GraduationCap,
  ArrowLeft,
  RefreshCw,
  LayoutList,
  Layers,
  AlertCircle,
  ArrowLeftRight,
  Loader2,
  CheckCircle2,
  FileCheck,
  FileSpreadsheet,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n';
import { useAuth } from '@/providers/auth-provider';
import { getStoredUser, clearStoredAuth, fetchCenterProgress, fetchWithAuth } from '@/lib/api';
import { User, CenterProgressResponse, SpecialtyProgress, StudentStats } from '@/lib/types';
import { Sidebar, SidebarNavItem, getSuperOperatorNavItems } from '@/components/layout/sidebar';
import { DynamicIslandToast, ToastMessage } from '@/components/DynamicIslandToast';
import { ProfileModal } from '@/components/ProfileModal';

export default function CenterAnalyticsPage() {
  const router = useRouter();
  const { lang, t, isRtl } = useLanguage();
  const { user, logout } = useAuth();

  const [data, setData] = useState<CenterProgressResponse | null>(null);
  const [stats, setStats] = useState<StudentStats | null>(null);
  const [activeYearLabel, setActiveYearLabel] = useState<string>('2026-2027');
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // Authentication validation: Accessible to Center Supervisor (SUPER_OPERATOR) and Central Admin
  useEffect(() => {
    if (!user) return;
    if (
      user.role !== 'SUPER_OPERATOR' &&
      user.role !== 'CENTRAL_ADMIN'
    ) {
      if (user.role === 'CENTER_LICENCE' || user.role === 'CENTER_MASTER') {
        router.push('/dashboard/center?mode=list');
      } else {
        router.push('/');
      }
      return;
    }
  }, [user, router]);

  // Load Active Academic Year & Global Counts
  useEffect(() => {
    const fetchCurrentYear = async () => {
      try {
        const res = await fetchWithAuth('/centers/academic-years');
        if (res.ok) {
          const years = await res.json();
          const current = years.find((y: any) => y.isCurrent);
          if (current) {
            setActiveYearLabel(current.label);
          }
        }
      } catch {
        // Fallback default
      }
    };
    const loadStats = async () => {
      try {
        const res = await fetchWithAuth('/students/stats');
        if (res.ok) {
          setStats(await res.json());
        }
      } catch {
        // Fallback
      }
    };
    fetchCurrentYear();
    loadStats();
  }, []);

  // Load progress data from API
  const loadProgress = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetchCenterProgress();
      setData(res);
    } catch (err: any) {
      setToast({
        id: String(Date.now()),
        title: lang === 'ar' ? 'خطأ في جلب الإحصائيات' : 'Erreur de chargement',
        message: err.message || (lang === 'ar' ? 'تعذر الاتصال بالخادم.' : 'Impossible de contacter le serveur.'),
        type: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    if (user) {
      loadProgress();
    }
  }, [user, loadProgress]);

  const handleLogout = () => {
    void logout();
  };

  // Compute overall totals across all specialties
  const overallStats = useMemo(() => {
    if (!data?.specialties || data.specialties.length === 0) {
      return { total: 0, completed: 0, percentage: 0 };
    }
    const total = data.specialties.reduce((acc, curr) => acc + curr.totalStudents, 0);
    const completed = data.specialties.reduce((acc, curr) => acc + curr.completedStudents, 0);
    const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, percentage };
  }, [data]);

  // Badges calculation matching center page
  const rejectedCount = (stats?.byValidation?.REJECTED || 0) + (stats?.byValidation?.REVISION_REQUIRED || 0);
  const incompleteCount = (stats?.byCompleteness?.RED || 0) + (stats?.byCompleteness?.GREY || 0);


  // Navigation Items (Super Operator or Central Admin)
  const navItems: SidebarNavItem[] = useMemo(() => {
    if (user?.role === 'SUPER_OPERATOR') {
      return getSuperOperatorNavItems('analytics', t, lang);
    }
    if (user?.role === 'CENTRAL_ADMIN') {
      return [
        {
          id: 'users',
          label: lang === 'ar' ? 'المستخدمين' : 'Utilisateurs',
          icon: <LayoutList className="w-4 h-4 shrink-0" />,
          active: false,
          href: '/dashboard/admin',
        },
        {
          id: 'analytics',
          label: lang === 'ar' ? 'الإحصائيات' : 'Analytiques',
          icon: <BarChart3 className="w-4 h-4 shrink-0" />,
          active: true,
          href: '/dashboard/center/analytics',
        },
        {
          id: 'transfers',
          label: lang === 'ar' ? 'التحويلات' : 'Transferts',
          icon: <ArrowLeftRight className="w-4 h-4 shrink-0" />,
          active: false,
          href: '/dashboard/transfers',
        },
      ];
    }
    return [];
  }, [user?.role, t, lang]);

  if (!user || (user.role !== 'SUPER_OPERATOR' && user.role !== 'CENTRAL_ADMIN')) {
    return null;
  }

  return (
    <div
      className="min-h-screen bg-slate-50 dark:bg-[#000000] text-slate-900 dark:text-white flex flex-col md:flex-row selection:bg-[#007AFF]/20 transition-all duration-300"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Dynamic Island Notification Toast */}
      <div className="print:hidden">
        <DynamicIslandToast toast={toast} onDismiss={() => setToast(null)} />
      </div>

      {/* Shared Collapsible Sidebar */}
      <Sidebar
        title={
          user?.center
            ? isRtl
              ? user.center.nameAr || user.center.nameFr
              : user.center.nameFr || user.center.nameAr
            : lang === 'ar'
            ? 'المركز الجامعي للتعليم المتواصل'
            : 'Centre Régional'
        }
        subtitle={
          user?.center
            ? isRtl
              ? user.center.nameFr || ''
              : user.center.nameAr || ''
            : lang === 'ar'
            ? 'جامعة التكوين المتواصل'
            : 'Université de la Formation Continue'
        }
        activeYearLabel={activeYearLabel}
        user={user}
        userRoleLabel={lang === 'ar' ? 'مشغل المركز الجامعي' : 'Opérateur Centre Régional'}
        navItems={navItems}
        onLogout={handleLogout}
        onOpenProfile={() => setIsProfileOpen(true)}
      />

      {/* Main Analytics Content View */}
      <main className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden print:h-auto print:overflow-visible">
        <div className="flex-1 min-w-0 overflow-y-auto print:overflow-visible print:h-auto">
        <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6 sm:space-y-8 print:p-0 print:space-y-4">
          {/* Top Bar Navigation & Actions */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-zinc-800/40 print:hidden">
            <div className="flex items-center gap-3">
              <Link
                href={user?.role === 'SUPER_OPERATOR' ? '/dashboard/super-operator' : '/dashboard/admin'}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-all shadow-xs active:scale-95"
              >
                <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
                <span>{t('analyticsBackToDashboard')}</span>
              </Link>
              {user?.role === 'SUPER_OPERATOR' && (
                <Link
                  href="/dashboard/super-operator?tab=pv"
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-all shadow-xs active:scale-95"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#007AFF]" />
                  <span>{lang === 'ar' ? 'محضر المداولات (PV)' : 'Procès-Verbal (PV)'}</span>
                </Link>
              )}
            </div>

            <button
              type="button"
              onClick={loadProgress}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-all shadow-xs active:scale-95 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-[#007AFF]' : ''}`} />
              <span>{t('refreshData')}</span>
            </button>
          </div>

          {/* Page Hero Header */}
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t('analyticsCenterTitle')}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {t('analyticsCenterSubtitle')}
            </p>
          </div>

          {/* Section 1: Activité de Numérisation (Time-Based Tracker) */}
          <section className="space-y-3.5">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('analyticsTimeActivityTitle')}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Card 1: Aujourd'hui */}
              <div className="bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none rounded-xl p-5 flex items-center justify-between">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t('analyticsToday')}
                  </p>
                  <p className="text-3xl font-bold font-mono text-slate-900 dark:text-white">
                    {isLoading ? (
                      <span className="inline-block w-12 h-8 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                    ) : (
                      data?.activity?.uploadedToday ?? 0
                    )}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('analyticsDocsScanned')}
                  </p>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-500/20">
                  <Clock className="w-6 h-6 stroke-[2]" />
                </div>
              </div>

              {/* Card 2: Cette Semaine */}
              <div className="bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none rounded-xl p-5 flex items-center justify-between">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t('analyticsThisWeek')}
                  </p>
                  <p className="text-3xl font-bold font-mono text-slate-900 dark:text-white">
                    {isLoading ? (
                      <span className="inline-block w-12 h-8 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                    ) : (
                      data?.activity?.uploadedThisWeek ?? 0
                    )}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('analyticsDocsScanned')}
                  </p>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-500/20">
                  <Calendar className="w-6 h-6 stroke-[2]" />
                </div>
              </div>

              {/* Card 3: Ce Mois */}
              <div className="bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none rounded-xl p-5 flex items-center justify-between">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t('analyticsThisMonth')}
                  </p>
                  <p className="text-3xl font-bold font-mono text-slate-900 dark:text-white">
                    {isLoading ? (
                      <span className="inline-block w-12 h-8 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                    ) : (
                      data?.activity?.uploadedThisMonth ?? 0
                    )}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('analyticsDocsScanned')}
                  </p>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/20">
                  <TrendingUp className="w-6 h-6 stroke-[2]" />
                </div>
              </div>
            </div>
          </section>

          {/* Section 2: Progression par Spécialité (Specialty Breakdown) */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('analyticsSpecialtyBreakdown')}
                </h2>
              </div>
              {data?.specialties && data.specialties.length > 0 && (
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {data.specialties.length} {lang === 'ar' ? 'تخصصات مسجلة' : 'spécialités'}
                </span>
              )}
            </div>

            {/* Overall Cohort Completion Card */}
            <div className="bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none rounded-2xl p-5 space-y-3">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {t('analyticsOverallProgress')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('analyticsSpecialtySubtitle')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                    {overallStats.completed} / {overallStats.total} {t('analyticsDossiersFraction')}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-600 text-white font-mono shadow-2xs">
                    {overallStats.percentage}%
                  </span>
                </div>
              </div>

              {/* Progress Bar Track */}
              <div className="h-3 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-200/50 dark:border-slate-700/50">
                <div
                  className="h-full bg-blue-600 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(overallStats.percentage, 100)}%` }}
                />
              </div>
            </div>

            {/* List of Specialty Progress Rows */}
            <div className="bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none rounded-2xl divide-y divide-slate-100 dark:divide-zinc-800/40 overflow-hidden">
              {isLoading ? (
                <div className="p-8 flex flex-col items-center justify-center gap-3 text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                  <span className="text-xs font-medium">
                    {lang === 'ar' ? 'جاري تحميل إحصائيات التخصصات…' : 'Chargement des statistiques par spécialité…'}
                  </span>
                </div>
              ) : !data?.specialties || data.specialties.length === 0 ? (
                <div className="p-12 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    {t('analyticsNoSpecialties')}
                  </p>
                </div>
              ) : (
                data.specialties.map((item: SpecialtyProgress, index: number) => {
                  const percentage =
                    item.totalStudents > 0
                      ? Math.round((item.completedStudents / item.totalStudents) * 100)
                      : 0;

                  return (
                    <div
                      key={item.specialty || index}
                      className="p-4 sm:p-5 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors space-y-2.5"
                    >
                      {/* Top Row: Specialty Name + Fraction & Percentage */}
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/60 dark:border-blue-900/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                            <GraduationCap className="w-4 h-4" />
                          </div>
                          <span
                            className="font-semibold text-sm text-slate-900 dark:text-white truncate"
                            title={item.specialty}
                          >
                            {item.specialty}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0 ms-auto sm:ms-0">
                          <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {item.completedStudents} / {item.totalStudents} {t('analyticsDossiersFraction')}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold font-mono shrink-0 ${
                              percentage === 100
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25'
                                : percentage > 0
                                ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-500/25'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {percentage}%
                          </span>
                        </div>
                      </div>

                      {/* Smooth Tailwind Progress Bar */}
                      <div className="h-2.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-200/40 dark:border-slate-700/40">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            percentage === 100 ? 'bg-emerald-500' : 'bg-blue-600'
                          }`}
                          style={{
                            width: `${Math.min(percentage, 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
        </div>
      </main>

      {/* Operator Profile Modal */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        currentUser={user}
      />
    </div>
  );
}
