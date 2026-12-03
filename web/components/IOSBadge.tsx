'use client';

import React from 'react';
import Image from 'next/image';
import {
  CompletenessStatus,
  ValidationStatus,
  BacMethod,
  DegreeLevel,
} from '@/lib/types';
import {
  mapCompletenessStatus,
  mapValidationStatus,
  mapBacMethod,
} from '@/lib/api';
import { useLanguage } from '@/lib/i18n';

interface CompletenessBadgeProps {
  status: CompletenessStatus;
  showDot?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export function CompletenessBadge({
  status,
  showDot = true,
  size = 'md',
  className = '',
}: CompletenessBadgeProps) {
  const { lang } = useLanguage();
  const config = mapCompletenessStatus(status);
  const sizeClasses =
    size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-semibold rounded-full border transition-colors whitespace-nowrap shrink-0 ${config.bgLight} ${config.textLight} ${config.borderLight} ${config.bgDark} ${config.textDark} ${config.borderDark} ${sizeClasses} ${className}`}
    >
      {showDot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${config.dotColor} animate-pulse`}
        />
      )}
      <span className="whitespace-nowrap">{lang === 'ar' ? config.labelAr : config.label}</span>
    </span>
  );
}

interface ValidationBadgeProps {
  status: ValidationStatus;
  showDot?: boolean;
  size?: 'sm' | 'md';
  className?: string;
  /** Short labels for compact lists: "Validé" / "Rejeté" (other statuses unchanged) */
  short?: boolean;
}

const SHORT_VALIDATION_LABELS: Partial<Record<string, { fr: string; ar: string }>> = {
  VALIDATED: { fr: 'Validé', ar: 'مصادق عليه' },
  REJECTED: { fr: 'Rejeté', ar: 'مرفوض' },
  PENDING_AUDIT: { fr: 'En attente', ar: 'قيد الانتظار' },
};

export function ValidationBadge({
  status,
  showDot = true,
  size = 'md',
  className = '',
  short = false,
}: ValidationBadgeProps) {
  const { lang } = useLanguage();
  const config = mapValidationStatus(status);
  const shortLabel = short ? SHORT_VALIDATION_LABELS[status as string] : undefined;
  const sizeClasses =
    size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-semibold rounded-full border transition-colors whitespace-nowrap shrink-0 ${config.bgLight} ${config.textLight} ${config.borderLight} ${config.bgDark} ${config.textDark} ${config.borderDark} ${sizeClasses} ${className}`}
    >
      {showDot && (
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${config.dotColor}`} />
      )}
      <span className="whitespace-nowrap">
        {shortLabel ? (lang === 'ar' ? shortLabel.ar : shortLabel.fr) : lang === 'ar' ? config.labelAr : config.label}
      </span>
    </span>
  );
}

interface BacMethodBadgeProps {
  method: BacMethod | string | null | undefined;
  year?: number | string | null;
  size?: 'sm' | 'md';
  className?: string;
}

export function BacMethodBadge({
  method,
  year,
  size = 'md',
  className = '',
}: BacMethodBadgeProps) {
  const { lang } = useLanguage();
  const config = mapBacMethod((method || 'VISUAL') as BacMethod);
  const sizeClasses =
    size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';

  if (method === 'PROGRES') {
    const isSm = size === 'sm';
    return (
      <span
        title={config.description || (lang === 'ar' ? 'الوضعية 1 : موثق عبر PROGRES' : 'Situation 1 : Authentifié PROGRES')}
        className={`inline-flex items-center justify-center rounded-full bg-white dark:bg-white border border-slate-200 dark:border-transparent shadow-xs transition-colors shrink-0 whitespace-nowrap ${
          isSm ? 'h-6 px-2.5 py-0.5' : 'h-7 px-3 py-1'
        } ${className}`}
      >
        <span
          className={`relative inline-flex items-center justify-center overflow-hidden shrink-0 ${
            isSm ? 'w-[72px] h-5' : 'w-20 h-6'
          }`}
        >
          <Image
            src="/images/progres-logo.png"
            alt="PROGRES"
            width={160}
            height={50}
            className={`${isSm ? 'h-14' : 'h-16'} w-auto max-w-none object-contain`}
            priority
          />
        </span>
        {year && (
          <span className="text-[10px] text-slate-800 font-bold ms-1.5 font-mono whitespace-nowrap shrink-0">
            ({year})
          </span>
        )}
      </span>
    );
  }

  return (
    <span
      title={config.description}
      className={`inline-flex items-center gap-1.5 font-semibold rounded-full border transition-colors whitespace-nowrap shrink-0 ${config.badgeClass} ${sizeClasses} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${config.dotColor}`} />
      <span className="whitespace-nowrap">{config.code}</span>
      {year && <span className="opacity-75 font-normal whitespace-nowrap">({year})</span>}
    </span>
  );
}

interface LevelBadgeProps {
  level: DegreeLevel | string;
  size?: 'sm' | 'md';
  className?: string;
}

export function LevelBadge({
  level,
  size = 'md',
  className = '',
}: LevelBadgeProps) {
  const { lang } = useLanguage();
  const isL3 = level === 'L3';
  const sizeClasses =
    size === 'sm' ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1 font-semibold rounded-full border transition-colors whitespace-nowrap shrink-0 ${
        isL3
          ? 'bg-blue-500/15 text-blue-800 border-blue-600/30 dark:bg-blue-500/25 dark:text-blue-300 dark:border-blue-400/40'
          : 'bg-purple-500/15 text-purple-900 border-purple-600/35 dark:bg-purple-500/25 dark:text-purple-300 dark:border-purple-400/40'
      } ${sizeClasses} ${className}`}
    >
      <span className="whitespace-nowrap">{isL3 ? (lang === 'ar' ? 'ليسانس L3' : 'Licence L3') : (lang === 'ar' ? 'ماستر M2' : 'Master M2')}</span>
    </span>
  );
}

/** Small informative badge shown next to a foreign (non-Algerian) student's name. */
export function ForeignStudentBadge({ size = 'sm', className = '' }: { size?: 'sm' | 'md'; className?: string }) {
  const { lang } = useLanguage();
  return (
    <span
      title={
        lang === 'ar'
          ? 'طالب أجنبي: قد تُطلب منه وثائق إضافية خاصة بالأجانب'
          : 'Étudiant étranger : des pièces supplémentaires propres aux étrangers peuvent être exigées'
      }
      className={`inline-flex items-center gap-1 rounded-full font-bold whitespace-nowrap shrink-0 bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 ${
        size === 'sm' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
      } ${className}`}
    >
      <span aria-hidden>🌍</span>
      {lang === 'ar' ? 'أجنبي' : 'Étranger'}
    </span>
  );
}
