'use client';

import React from 'react';
import {
  ShieldCheck,
  FileEdit,
  FileCheck,
  Eye,
  ShieldAlert,
  Shield,
  LucideIcon,
} from 'lucide-react';
import { Role } from '@/lib/types';
import { useLanguage } from '@/lib/i18n';

export interface RoleBadgeConfig {
  icon: LucideIcon;
  badgeClasses: string;
  iconClasses?: string;
  labelFr: string;
  labelAr: string;
}

/**
 * Unified Role Styling Configuration Map
 * Implements strict role-specific color schemes, subtle background tints,
 * colored borders, and designated Lucide React icons.
 */
export const ROLE_STYLING_MAP: Record<string, RoleBadgeConfig> = {
  [Role.SUPER_OPERATOR]: {
    icon: ShieldCheck,
    badgeClasses:
      'bg-indigo-50/90 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200/90 dark:border-indigo-800/80',
    iconClasses: 'text-indigo-600 dark:text-indigo-400',
    labelFr: 'Directeur de centre',
    labelAr: 'مدير المركز',
  },
  [Role.CENTER_LICENCE]: {
    icon: FileEdit,
    badgeClasses:
      'bg-blue-50/90 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200/90 dark:border-blue-800/80',
    iconClasses: 'text-blue-600 dark:text-blue-400',
    labelFr: 'Opérateur Licence (L3)',
    labelAr: 'مشغل طور الليسانس (L3)',
  },
  [Role.CENTER_MASTER]: {
    icon: FileEdit,
    badgeClasses:
      'bg-blue-50/90 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200/90 dark:border-blue-800/80',
    iconClasses: 'text-blue-600 dark:text-blue-400',
    labelFr: 'Opérateur Master (M2)',
    labelAr: 'مشغل طور الماستر (M2)',
  },
  [Role.CENTRAL_AUDITOR]: {
    icon: FileCheck,
    badgeClasses:
      'bg-amber-50/90 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200/90 dark:border-amber-800/80',
    iconClasses: 'text-amber-600 dark:text-amber-400',
    labelFr: 'Auditeur Central SDED',
    labelAr: 'التدقيق المركزي (SDED)',
  },
  [Role.SUB_AUDITOR]: {
    icon: Eye,
    badgeClasses:
      'bg-emerald-50/90 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200/90 dark:border-emerald-800/80',
    iconClasses: 'text-emerald-600 dark:text-emerald-400',
    labelFr: 'Sous-Auditeur Délégué',
    labelAr: 'مدقق منتدب',
  },
  [Role.CENTRAL_ADMIN]: {
    icon: ShieldAlert,
    badgeClasses:
      'bg-rose-50/90 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200/90 dark:border-rose-800/80',
    iconClasses: 'text-rose-600 dark:text-rose-400',
    labelFr: 'Administrateur Central SDED',
    labelAr: 'المسؤول المركزي SDED',
  },
};

const DEFAULT_FALLBACK_CONFIG: RoleBadgeConfig = {
  icon: Shield,
  badgeClasses:
    'bg-slate-50 text-slate-700 dark:bg-slate-900/60 dark:text-slate-300 border-slate-200 dark:border-slate-800',
  iconClasses: 'text-slate-500 dark:text-slate-400',
  labelFr: 'Utilisateur',
  labelAr: 'مستخدم النظام',
};

export interface RoleBadgeProps {
  role?: Role | string | null;
  label?: string;
  className?: string;
  iconClassName?: string;
}

/**
 * Premium pill-shaped dynamic badge for all system roles.
 * Retains Cupertino rounded-full contours, subtle translucent tints,
 * matching colored borders, and designated Lucide icons.
 */
export function RoleBadge({
  role,
  label,
  className = '',
  iconClassName = '',
}: RoleBadgeProps) {
  const { lang } = useLanguage();

  if (!role) return null;

  const config = (ROLE_STYLING_MAP as Record<string, RoleBadgeConfig>)[role] || DEFAULT_FALLBACK_CONFIG;
  const Icon = config.icon;

  const resolvedLabel =
    label || (lang === 'ar' ? config.labelAr : config.labelFr);

  return (
    <span
      className={`px-3 py-1.5 rounded-full text-xs font-semibold border inline-flex items-center justify-center gap-1.5 shadow-2xs select-none whitespace-nowrap transition-all duration-200 ${config.badgeClasses} ${className}`}
    >
      <Icon className={`w-3.5 h-3.5 shrink-0 ${config.iconClasses || ''} ${iconClassName}`} />
      <span className="whitespace-nowrap truncate">{resolvedLabel}</span>
    </span>
  );
}

export default RoleBadge;

