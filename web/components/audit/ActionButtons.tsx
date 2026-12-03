'use client';

import React from 'react';
import { CheckCircle2, XCircle, SkipForward, Loader2, Lock } from 'lucide-react';
import { User } from '@/lib/types';
import { useUserHotkeys, FocusHotkeysConfig } from '@/hooks/use-focus-hotkeys';

export interface ActionButtonsProps {
  onValidate: () => void;
  onReject: () => void;
  onSkip: () => void;
  isSubmitting?: boolean;
  isValidated?: boolean;
  isArchived?: boolean;
  isLockedByCentral?: boolean;
  academicYearLabel?: string;
  candidateName?: string;
  user?: User | null;
  customHotkeys?: Partial<FocusHotkeysConfig>;
  lang?: 'fr' | 'ar';
  className?: string;
}

export function ActionButtons({
  onValidate,
  onReject,
  onSkip,
  isSubmitting = false,
  isValidated = false,
  isArchived = false,
  isLockedByCentral = false,
  academicYearLabel = '',
  candidateName = '',
  user,
  lang = 'fr',
  className = '',
}: ActionButtonsProps) {
  const { validateKeyDisplay, rejectKeyDisplay, skipKeyDisplay } = useUserHotkeys(user);

  return (
    <div
      className={`shrink-0 p-3.5 sm:p-4 bg-white dark:bg-black border-t border-slate-200 dark:border-zinc-800/40 flex items-center justify-between gap-4 ${className}`}
    >
      <span className="text-xs text-slate-500 dark:text-[#98989D] hidden sm:inline">
        {candidateName ? (
          lang === 'ar' ? (
            <>
              القرار النهائي لـ SDED للمترشح{' '}
              <strong className="text-slate-900 dark:text-white">{candidateName}</strong>
            </>
          ) : (
            <>
              Décision SDED finale pour{' '}
              <strong className="text-slate-900 dark:text-white">{candidateName}</strong>
            </>
          )
        ) : null}
      </span>

      {isArchived ? (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-semibold">
          <Lock className="w-4 h-4" />
          <span>
            {lang === 'ar'
              ? `الموسم الجامعي ${academicYearLabel} مؤرشف — تم تعطيل القرارات`
              : `Campagne ${academicYearLabel} archivée — Décisions désactivées`}
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
          {/* Subtle indicator for Central Auditor lock */}
          {isLockedByCentral && (
            <div
              title={lang === 'ar' ? 'القرار مقفل من قبل المدقق المركزي' : "Décision verrouillée par l'Auditeur Central"}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/25 text-amber-800 dark:text-amber-300 text-xs font-medium shrink-0 animate-fadeIn shadow-2xs"
            >
              <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                {lang === 'ar'
                  ? 'القرار مقفل من قبل المدقق المركزي'
                  : "Décision verrouillée par l'Auditeur Central"}
              </span>
            </div>
          )}

          {/* Skip / Passer Pill Button */}
          <button
            type="button"
            onClick={onSkip}
            className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 sm:gap-2 active:scale-95 transition-all cursor-pointer"
          >
            <SkipForward className="w-4 h-4 rtl:rotate-180" />
            <span>{lang === 'ar' ? 'تخطي' : 'Passer'}</span>
            <kbd className="px-1.5 py-0.5 rounded-md text-[10px] font-mono bg-black/5 dark:bg-white/10 text-slate-700 dark:text-slate-300 font-bold border border-slate-200 dark:border-white/10 ms-1 inline-flex items-center">
              ({skipKeyDisplay(lang)})
            </kbd>
          </button>

          {/* Reject / Refuser Pill Button */}
          <button
            type="button"
            disabled={isSubmitting || isLockedByCentral}
            onClick={onReject}
            title={
              isLockedByCentral
                ? (lang === 'ar' ? 'القرار مقفل من قبل المدقق المركزي' : "Décision verrouillée par l'Auditeur Central")
                : undefined
            }
            className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-2xl bg-[#FF3B30] hover:bg-[#D70015] dark:bg-[#FF453A] text-white text-xs font-semibold shadow-md shadow-[#FF3B30]/25 flex items-center justify-center gap-1.5 sm:gap-2 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
          >
            <XCircle className="w-4 h-4" />
            <span>
              {isValidated
                ? lang === 'ar'
                  ? 'إلغاء المصادقة والرفض'
                  : 'Révoquer & Rejeter'
                : lang === 'ar'
                  ? 'رفض'
                  : 'Refuser'}
            </span>
            <kbd className="px-1.5 py-0.5 rounded-md text-[10px] font-mono bg-white/20 text-white font-bold border border-white/20 ms-1 inline-flex items-center">
              ({rejectKeyDisplay(lang)})
            </kbd>
          </button>

          {/* Approve / Valider Pill Button */}
          <button
            type="button"
            disabled={isSubmitting || isLockedByCentral}
            onClick={onValidate}
            title={
              isLockedByCentral
                ? (lang === 'ar' ? 'القرار مقفل من قبل المدقق المركزي' : "Décision verrouillée par l'Auditeur Central")
                : undefined
            }
            className="flex-1 sm:flex-none h-11 px-5 sm:px-6 rounded-2xl bg-[#34C759] hover:bg-[#28A745] dark:bg-[#30D158] text-white text-xs font-semibold shadow-md shadow-[#34C759]/25 flex items-center justify-center gap-1.5 sm:gap-2 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>
                  {lang === 'ar' ? 'جاري المصادقة المركزية…' : 'Validation SDED en cours…'}
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isValidated
                    ? lang === 'ar'
                      ? 'الملف مصادق عليه مسبقاً'
                      : 'Dossier déjà validé'
                    : lang === 'ar'
                      ? 'المصادقة على الملف'
                      : 'Valider'}
                </span>
                <kbd className="px-1.5 py-0.5 rounded-md text-[10px] font-mono bg-white/20 text-white font-bold border border-white/20 ms-1 inline-flex items-center">
                  ({validateKeyDisplay(lang)})
                </kbd>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

export default ActionButtons;
