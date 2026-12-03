'use client';

import React from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  UserCircle,
  BarChart3,
  LayoutList,
  Layers,
  AlertCircle,
  ArrowLeftRight,
  Users,
  Activity,
  SlidersHorizontal,
  FileCheck,
  FileSpreadsheet,
  ShieldCheck,
  Globe2,
  GraduationCap,
  AlertTriangle,
  Calendar,
  FileText,
  Building2,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n';
import { useSidebar } from '@/hooks/use-sidebar';
import { ThemeToggle } from '@/components/ThemeToggle';
import { UserNavDropdown } from './UserNavDropdown';
import { RoleBadge } from '@/components/ui/role-badge';
import { AcademicYearPill } from './academic-year-pill';
import { AcademicYearSummary } from '@/lib/types';

function cn(...inputs: (string | boolean | undefined | null)[]): string {
  return inputs.filter(Boolean).join(' ');
}

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  active: boolean;
  onClick?: () => void;
  href?: string;
  badge?: React.ReactNode;
  variant?: 'default' | 'danger';
}

export interface SidebarProps {
  title?: string;
  subtitle?: string;
  logoSrc?: string;
  headerContent?: React.ReactNode;
  navItems?: SidebarNavItem[];
  children?: React.ReactNode;
  user?: {
    fullName?: string | null;
    username?: string | null;
    role?: string | null;
  } | null;
  userRoleLabel?: string;
  activeYearLabel?: string;
  academicYears?: AcademicYearSummary[];
  selectedAcademicYearId?: number | null;
  onSelectAcademicYear?: (year: AcademicYearSummary) => void;
  onOpenProfile?: () => void;
  onLogout?: () => void;
  className?: string;
}

export function Sidebar({
  title,
  subtitle,
  logoSrc = '/images/ufc-logo.png',
  headerContent,
  navItems = [],
  children,
  user,
  userRoleLabel,
  activeYearLabel,
  academicYears,
  selectedAcademicYearId,
  onSelectAcademicYear,
  onOpenProfile,
  onLogout,
  className = '',
}: SidebarProps) {
  const router = useRouter();
  const { lang, t, isRtl } = useLanguage();
  const { isCollapsed, toggleSidebar } = useSidebar();

  // Strict Role Guard: Never mount or render sidebar if role is unresolved
  if (!user || !user.role) {
    return null;
  }

  const toggleTitle = isCollapsed ? t('expandSidebar') : t('collapseSidebar');

  return (
    <aside
      className={cn(
        'relative flex flex-col h-screen shrink-0 transition-all duration-300 ease-in-out bg-white dark:bg-black border-r rtl:border-l rtl:border-r-0 border-slate-200 dark:border-zinc-800/40 p-3.5 z-20 justify-between print:hidden',
        isCollapsed ? 'w-20' : 'w-64',
        className
      )}
    >
      {/* Floating Minimize / Expand Toggle Button */}
      <button
        type="button"
        onClick={toggleSidebar}
        title={toggleTitle}
        aria-label={toggleTitle}
        className="absolute -end-3 top-7 w-6 h-6 rounded-full bg-white dark:bg-black border border-slate-200 dark:border-zinc-800 shadow-md flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:scale-110 active:scale-95 transition-all z-30 cursor-pointer"
      >
        <ChevronLeft
          className={cn(
            'w-3.5 h-3.5 transition-transform duration-300',
            isCollapsed ? 'rotate-180 rtl:rotate-0' : 'rtl:rotate-180'
          )}
        />
      </button>

      {/* Top Section: Brand & Nav */}
      <div className="space-y-5 overflow-y-auto overflow-x-hidden no-scrollbar">
        {/* Brand Header */}
        <div
          className={cn(
            'flex items-center gap-3 px-1 transition-all duration-300',
            isCollapsed ? 'justify-center' : 'justify-start'
          )}
        >
          <div className="w-10 h-10 rounded-full bg-white shadow-sm border border-slate-200 dark:border-zinc-800 p-0.5 flex items-center justify-center shrink-0 overflow-hidden ring-2 ring-black/5 dark:ring-white/10">
            <Image
              src={logoSrc}
              alt="UFC"
              width={80}
              height={80}
              unoptimized
              className="w-full h-full object-contain scale-[1.12]"
            />
          </div>
          {!isCollapsed && (
            <div className="min-w-0 flex-1 transition-opacity duration-200">
              {title && (
                <h1 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p
                  className={cn(
                    'text-[11px] text-slate-500 dark:text-slate-400 truncate leading-tight',
                    isRtl ? '' : 'font-arabic'
                  )}
                  title={subtitle}
                >
                  {subtitle}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Dynamic Role Badge and Academic Year Header */}
        {(user?.role || activeYearLabel || headerContent) && (
          <div className={cn("px-1 space-y-1.5 transition-all duration-200", isCollapsed && "flex flex-col items-center")}>
            {!isCollapsed && user?.role && (
              <RoleBadge role={user.role} label={userRoleLabel} className="w-full" />
            )}
            <AcademicYearPill
              academicYears={academicYears}
              selectedYearId={selectedAcademicYearId}
              activeYearLabel={activeYearLabel}
              onSelectYear={onSelectAcademicYear}
              isCollapsed={isCollapsed}
              className="w-full"
            />
            {!isCollapsed && headerContent}
          </div>
        )}

        {/* Menu Navigation Container */}
        <nav
          className={cn(
            'flex flex-col space-y-1 w-full',
            isCollapsed ? 'items-center' : 'items-stretch'
          )}
        >
          <ul
            className={cn(
              'flex flex-col space-y-1 w-full m-0 p-0 list-none',
              isCollapsed ? 'items-center' : 'items-stretch'
            )}
          >
            {navItems.map((item) => {
              const isDanger = item.variant === 'danger';
              const isPurple = item.id === 'subauditors';
              const activeBg = isDanger
                ? 'bg-[#FF3B30] text-white shadow-sm font-semibold'
                : isPurple
                ? 'bg-[#5856D6] text-white shadow-sm font-semibold'
                : 'bg-[#007AFF] text-white shadow-sm font-semibold';
              const inactiveBg = isDanger
                ? 'text-[#3C3C43] dark:text-[#98989D] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] dark:hover:text-[#FF453A]'
                : 'text-[#3C3C43] dark:text-[#98989D] hover:bg-black/[0.06] dark:hover:bg-white/10 hover:text-[#1C1C1E] dark:hover:text-white';

              return (
                <li
                  key={item.id}
                  className={cn(
                    'w-full flex',
                    isCollapsed ? 'justify-center' : 'justify-stretch'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (item.onClick) item.onClick();
                      else if (item.href) router.push(item.href);
                    }}
                    title={isCollapsed ? item.label : undefined}
                    className={cn(
                      'rounded-2xl text-xs font-medium transition-all active:scale-[0.98]',
                      isCollapsed
                        ? 'w-10 h-10 p-0 flex items-center justify-center relative'
                        : 'w-full px-3.5 py-2.5 flex items-center justify-start gap-3',
                      item.active ? activeBg : inactiveBg
                    )}
                  >
                    <div className="shrink-0 flex items-center justify-center">
                      {item.icon}
                    </div>
                    {!isCollapsed && (
                      <div className="flex-1 flex items-center justify-between min-w-0 transition-opacity duration-200">
                        <span className="truncate text-start">{item.label}</span>
                        {item.badge && <span className="ms-2 shrink-0">{item.badge}</span>}
                      </div>
                    )}
                    {isCollapsed && item.badge && (
                      <span className="absolute top-1 end-1 w-2 h-2 rounded-full bg-current ring-2 ring-white dark:ring-black" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {children}
        </nav>
      </div>

      {/* Bottom Section: Theme & Consolidated User Account Card */}
      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 mt-auto">
        {/* Theme Switcher */}
        <div
          className={cn(
            'flex items-center transition-all duration-200',
            isCollapsed ? 'justify-center py-1 w-full' : 'justify-between px-1'
          )}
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
          userRoleLabel={userRoleLabel}
          isCollapsed={isCollapsed}
          avatarBgColor="bg-[#007AFF]"
          onOpenProfile={onOpenProfile}
          onLogout={onLogout}
        />
      </div>
    </aside>
  );
}

export function getCenterNavItems(
  pathname: string,
  t: (key: string) => string,
  lang: string,
  badges?: { incompleteCount?: number; rejectedCount?: number },
): SidebarNavItem[] {
  return [
    {
      id: 'list',
      label: t('navStudentsList'),
      icon: <LayoutList className="w-5 h-5 shrink-0" />,
      active: pathname === '/dashboard/center' || pathname === '/dashboard/center/',
      href: '/dashboard/center?mode=list',
    },
    {
      id: 'focus',
      label: t('navFocusMode'),
      icon: <Layers className="w-5 h-5 shrink-0" />,
      active: pathname.includes('mode=focus'),
      href: '/dashboard/center?mode=focus',
      badge: badges?.incompleteCount && badges.incompleteCount > 0 ? (
        <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-white/20 text-white">
          {badges.incompleteCount}
        </span>
      ) : undefined,
    },
    {
      id: 'rejected',
      label: t('navRejectedSded'),
      icon: <AlertCircle className="w-5 h-5 shrink-0" />,
      active: pathname.includes('mode=rejected'),
      href: '/dashboard/center?mode=rejected',
      variant: 'danger',
      badge: badges?.rejectedCount && badges.rejectedCount > 0 ? (
        <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-white/25 text-white">
          {badges.rejectedCount}
        </span>
      ) : undefined,
    },
  ];
}

export function getSuperOperatorNavItems(
  activeTab: string,
  t: (key: string) => string,
  lang: string,
  options?:
    | {
        onSelectTab?: (tab: string) => void;
        pendingTransfersCount?: number;
      }
    | ((tab: string) => void),
): SidebarNavItem[] {
  const onSelectTab = typeof options === 'function' ? options : options?.onSelectTab;
  const pendingTransfers =
    typeof options === 'object' && options !== null ? options.pendingTransfersCount : undefined;

  return [
    {
      id: 'students',
      label: lang === 'ar' ? 'ملفات الطلبة' : 'Dossiers Étudiants',
      icon: <LayoutList className="w-5 h-5 shrink-0" />,
      active: activeTab === 'students',
      onClick: onSelectTab ? () => onSelectTab('students') : undefined,
      href: onSelectTab ? undefined : '/dashboard/super-operator?tab=students',
    },
    {
      id: 'team',
      label: lang === 'ar' ? 'إدارة الفريق' : "Gestion de l'Équipe",
      icon: <Users className="w-5 h-5 shrink-0" />,
      active: activeTab === 'team',
      onClick: onSelectTab ? () => onSelectTab('team') : undefined,
      href: onSelectTab ? undefined : '/dashboard/super-operator?tab=team',
    },
    {
      id: 'activity',
      label: lang === 'ar' ? 'تتبع النشاط' : "Suivi d'Activité",
      icon: <Activity className="w-5 h-5 shrink-0" />,
      active: activeTab === 'activity',
      onClick: onSelectTab ? () => onSelectTab('activity') : undefined,
      href: onSelectTab ? undefined : '/dashboard/super-operator?tab=activity',
    },
    {
      id: 'analytics',
      label: lang === 'ar' ? 'الإحصائيات' : 'Analytiques',
      icon: <BarChart3 className="w-5 h-5 shrink-0" />,
      active: activeTab === 'analytics',
      href: '/dashboard/center/analytics',
    },
    {
      id: 'pv',
      label: lang === 'ar' ? 'محضر المداولات (PV)' : 'Procès-Verbal (PV)',
      icon: <FileSpreadsheet className="w-5 h-5 shrink-0" />,
      active: activeTab === 'pv',
      onClick: onSelectTab ? () => onSelectTab('pv') : undefined,
      href: onSelectTab ? undefined : '/dashboard/super-operator?tab=pv',
    },
    {
      id: 'transfers',
      label: lang === 'ar' ? 'التحويلات' : 'Transferts',
      icon: <ArrowLeftRight className="w-5 h-5 shrink-0" />,
      active: activeTab === 'transfers',
      href: '/dashboard/transfers',
      badge:
        pendingTransfers && pendingTransfers > 0 ? (
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-400">
            {pendingTransfers}
          </span>
        ) : undefined,
    },
  ];
}

/**
 * Navigation of the Central Admin console. Used by standalone pages reached from the admin
 * console (e.g. Étudiants étrangers) so the admin keeps his own menu instead of the auditor one.
 */
export function getAdminNavItems(activeItem: string, t: (key: string) => string, lang: string): SidebarNavItem[] {
  const tab = (id: string, label: string, icon: React.ReactNode): SidebarNavItem => ({
    id,
    label,
    icon,
    active: activeItem === id,
    href: id === 'foreign' ? '/dashboard/foreign-students' : `/dashboard/admin?tab=${id}`,
  });
  return [
    tab('users', t('tabUsers'), <Users className="w-4 h-4 shrink-0" />),
    tab('specialties', t('tabSpecialties'), <GraduationCap className="w-4 h-4 shrink-0" />),
    tab('reasons', t('tabReasons'), <AlertTriangle className="w-4 h-4 shrink-0" />),
    tab('years', t('tabYears'), <Calendar className="w-4 h-4 shrink-0" />),
    tab('documents', t('tabDocuments'), <FileText className="w-4 h-4 shrink-0" />),
    tab('centers', t('tabCenters'), <Building2 className="w-4 h-4 shrink-0" />),
    tab('excel-mapping', t('tabExcelMapping'), <FileSpreadsheet className="w-4 h-4 shrink-0" />),
    tab(
      'foreign',
      lang === 'ar' ? 'الطلبة الأجانب' : 'Étudiants étrangers',
      <Globe2 className={`w-4 h-4 shrink-0 ${activeItem === 'foreign' ? '' : 'text-sky-600 dark:text-sky-400'}`} />,
    ),
  ];
}

export function getAuditorNavItems(
  activeItem: string,
  t: (key: string) => string,
  lang: string,
  options?: {
    canManageSubAuditors?: boolean;
    subAuditorsCount?: number;
    queueTotal?: number;
    pendingTransfersCount?: number;
    isSubAuditor?: boolean;
    isAdmin?: boolean;
    academicYearId?: number | string | null;
    onSelectMode?: (mode: string) => void;
  },
): SidebarNavItem[] {
  const items: SidebarNavItem[] = [];

  // 0. Administration Console (Top item for Central Admin)
  if (options?.isAdmin) {
    items.push({
      id: 'admin',
      label: lang === 'ar' ? 'لوحة الإدارة المركزية' : "Console d'administration",
      icon: <SlidersHorizontal className="w-4 h-4 shrink-0" />,
      active: activeItem === 'admin',
      href: '/dashboard/admin',
    });
  }

  const yearQuery = options?.academicYearId ? `&academicYearId=${options.academicYearId}` : '';

  // 1. Liste des étudiants
  items.push({
    id: 'list',
    label: t('navStudentsList'),
    icon: <LayoutList className="w-4 h-4 shrink-0" />,
    active: activeItem === 'list',
    onClick: options?.onSelectMode ? () => options.onSelectMode!('list') : undefined,
    href: options?.onSelectMode ? undefined : `/dashboard/audit?mode=list${yearQuery}`,
  });

  // 2. Mode Focus
  items.push({
    id: 'focus',
    label: t('navFocusModeAudit'),
    icon: <SlidersHorizontal className="w-4 h-4 shrink-0" />,
    active: activeItem === 'focus',
    onClick: options?.onSelectMode ? () => options.onSelectMode!('focus') : undefined,
    href: options?.onSelectMode ? undefined : `/dashboard/audit?mode=focus${yearQuery}`,
    badge:
      options?.queueTotal && options.queueTotal > 0 ? (
        <span
          className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold shrink-0 ${
            activeItem === 'focus'
              ? 'bg-white/20 text-white'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          {options.queueTotal}
        </span>
      ) : undefined,
  });

  // 3. Procès-Verbaux & Bordereaux (sub-auditors included, limited to their scope server-side)
  {
    items.push({
      id: 'pv',
      label: t('navDeliberationPv'),
      icon: <FileCheck className="w-4 h-4 shrink-0" />,
      active: activeItem === 'pv',
      onClick: options?.onSelectMode ? () => options.onSelectMode!('pv') : undefined,
      href: options?.onSelectMode ? undefined : `/dashboard/audit?mode=pv${yearQuery}`,
    });
  }

  // 4. Statistiques & Performances
  items.push({
    id: 'stats',
    label: t('navStatsPerformance'),
    icon: <BarChart3 className="w-4 h-4 shrink-0" />,
    active: activeItem === 'stats',
    onClick: options?.onSelectMode ? () => options.onSelectMode!('stats') : undefined,
    href: options?.onSelectMode ? undefined : `/dashboard/audit?mode=stats${yearQuery}`,
  });

  // 5. Gestion des Sous-Auditeurs (only if permitted)
  if (options?.canManageSubAuditors) {
    items.push({
      id: 'subauditors',
      label: t('navSubAuditors'),
      icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
      active: activeItem === 'subauditors',
      onClick: options?.onSelectMode ? () => options.onSelectMode!('subauditors') : undefined,
      href: options?.onSelectMode ? undefined : `/dashboard/audit?mode=subauditors${yearQuery}`,
      badge:
        options?.subAuditorsCount && options.subAuditorsCount > 0 ? (
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold shrink-0 ${
              activeItem === 'subauditors'
                ? 'bg-white/20 text-white'
                : 'bg-[#5856D6]/15 text-[#5856D6] dark:bg-[#5E5CE6]/25 dark:text-[#5E5CE6]'
            }`}
          >
            {options.subAuditorsCount}
          </span>
        ) : undefined,
    });
  }

  // 6. Importation Nationale (SDED central only, never sub-auditor)
  if (!options?.isSubAuditor) {
    items.push({
      id: 'import',
      label: lang === 'ar' ? 'الاستيراد الوطني' : 'Importation Nationale',
      icon: <FileSpreadsheet className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />,
      active: activeItem === 'import',
      href: '/dashboard/audit/import',
    });
  }

  // 6b. Étudiants étrangers (central auditors, admin and sub-auditors — scoped server-side)
  {
    items.push({
      id: 'foreign',
      label: lang === 'ar' ? 'الطلبة الأجانب' : 'Étudiants étrangers',
      icon: <Globe2 className="w-4 h-4 shrink-0 text-sky-600 dark:text-sky-400" />,
      active: activeItem === 'foreign',
      href: '/dashboard/foreign-students',
    });
  }

  // 7. Transferts
  items.push({
    id: 'transfers',
    label: lang === 'ar' ? 'التحويلات' : 'Transferts',
    icon: <ArrowLeftRight className="w-4 h-4 shrink-0 text-purple-600 dark:text-purple-400" />,
    active: activeItem === 'transfers',
    href: '/dashboard/transfers',
    badge:
      options?.pendingTransfersCount && options.pendingTransfersCount > 0 ? (
        <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold shrink-0 bg-amber-500/20 text-amber-700 dark:text-amber-400">
          {options.pendingTransfersCount}
        </span>
      ) : undefined,
  });

  return items;
}

export default Sidebar;
