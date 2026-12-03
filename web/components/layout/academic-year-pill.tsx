'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown, Check, Lock, Calendar, Loader2, History } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';
import { AcademicYearSummary } from '@/lib/types';
import { fetchAcademicYears } from '@/lib/api';
import { cn } from '@/lib/utils';

export interface AcademicYearPillProps {
  academicYears?: AcademicYearSummary[];
  selectedYearId?: number | null;
  activeYearLabel?: string;
  onSelectYear?: (year: AcademicYearSummary) => void;
  isCollapsed?: boolean;
  className?: string;
}

/**
 * Universal Academic Year Selector Pill
 * Allows users across any role to view and switch between the active campaign
 * and closed/archived academic years to browse (surf) historical data.
 */
export function AcademicYearPill({
  academicYears: propYears,
  selectedYearId: propSelectedYearId,
  activeYearLabel: propActiveYearLabel,
  onSelectYear,
  isCollapsed = false,
  className = '',
}: AcademicYearPillProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { lang, t, isRtl } = useLanguage();

  const [years, setYears] = useState<AcademicYearSummary[]>(propYears || []);
  const [isLoading, setIsLoading] = useState<boolean>(!propYears || propYears.length === 0);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Sync prop changes
  useEffect(() => {
    if (propYears && propYears.length > 0) {
      const cleanYears = propYears.filter(
        (y) => !y.label.startsWith('TEST') && !y.label.startsWith('ARCHIVE-TEST')
      );
      setYears(cleanYears);
      setIsLoading(false);
    }
  }, [propYears]);

  // Load academic years if not provided via props
  useEffect(() => {
    let isMounted = true;
    if (!propYears || propYears.length === 0) {
      setIsLoading(true);
      fetchAcademicYears()
        .then((data) => {
          if (isMounted && Array.isArray(data)) {
            const cleanYears = data.filter(
              (y) => !y.label.startsWith('TEST') && !y.label.startsWith('ARCHIVE-TEST')
            );
            setYears(cleanYears);
          }
        })
        .catch((err) => {
          console.error('Failed to load academic years for selector pill:', err);
        })
        .finally(() => {
          if (isMounted) setIsLoading(false);
        });
    }
    return () => {
      isMounted = false;
    };
  }, [propYears]);

  // Handle outside click & escape key to close popover
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Resolve current active year
  const currentActiveYear = years.find((y) => y.isCurrent) || null;

  // Resolve effective selected academic year
  const resolvedSelectedYear = (() => {
    if (propSelectedYearId) {
      const match = years.find((y) => y.id === propSelectedYearId);
      if (match) return match;
    }
    const paramId = searchParams?.get('academicYearId');
    if (paramId) {
      const match = years.find((y) => y.id === Number(paramId));
      if (match) return match;
    }
    if (currentActiveYear) return currentActiveYear;
    if (propActiveYearLabel) {
      const match = years.find((y) => y.label === propActiveYearLabel);
      if (match) return match;
      return {
        id: 0,
        label: propActiveYearLabel,
        isCurrent: true,
        status: 'ACTIVE',
      } as AcademicYearSummary;
    }
    return (
      years[0] || {
        id: 0,
        label: '2026-2027',
        isCurrent: true,
        status: 'ACTIVE',
      }
    );
  })();

  const isArchived = Boolean(resolvedSelectedYear && !resolvedSelectedYear.isCurrent);

  const handleSelect = (year: AcademicYearSummary) => {
    setIsOpen(false);
    if (onSelectYear) {
      onSelectYear(year);
      return;
    }

    // Default URL sync behavior across pages
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(searchParams ? searchParams.toString() : window.location.search);
      if (year.isCurrent) {
        p.delete('academicYearId');
      } else {
        p.set('academicYearId', String(year.id));
      }
      router.push(`?${p.toString()}`);
    }
  };

  // Tooltip descriptions
  const tooltipText = isArchived
    ? lang === 'ar'
      ? `وضع الأرشيف (للقراءة فقط) : ${resolvedSelectedYear.label} - انقر للتبديل`
      : `Campagne Archivée (Lecture seule) : ${resolvedSelectedYear.label} - Cliquer pour changer`
    : lang === 'ar'
    ? `الحملة الجامعية النشطة : ${resolvedSelectedYear.label} - انقر للاطلاع على الأرشيف`
    : `Campagne Active : ${resolvedSelectedYear.label} - Cliquer pour consulter les archives`;

  return (
    <div ref={containerRef} className={cn('relative select-none', className)}>
      {/* ========================================================================= */}
      {/* 1. COLLAPSED VIEW TRIGGER */}
      {/* ========================================================================= */}
      {isCollapsed ? (
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          title={tooltipText}
          aria-label={tooltipText}
          className={cn(
            'w-10 h-10 mx-auto rounded-2xl flex items-center justify-center cursor-pointer transition-all duration-200 active:scale-95 relative border shadow-2xs',
            isArchived
              ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border-amber-500/35 hover:border-amber-500/50'
              : 'bg-[#34C759]/10 hover:bg-[#34C759]/20 text-[#248A3D] dark:text-[#30D158] border-[#34C759]/25 hover:border-[#34C759]/40'
          )}
        >
          {isArchived ? (
            <Lock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
          ) : (
            <Calendar className="w-4 h-4 shrink-0 text-[#248A3D] dark:text-[#30D158]" />
          )}

          {/* Indicator Dot */}
          <span
            className={cn(
              'absolute top-1 end-1 w-2 h-2 rounded-full ring-2 ring-white dark:ring-black',
              isArchived ? 'bg-amber-500' : 'bg-[#34C759] animate-pulse'
            )}
          />
        </button>
      ) : (
        /* ========================================================================= */
        /* 2. EXPANDED VIEW TRIGGER PILL */
        /* ========================================================================= */
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          title={tooltipText}
          aria-label={tooltipText}
          className={cn(
            'group relative flex items-center justify-between w-full gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all duration-200 cursor-pointer shadow-2xs active:scale-[0.98] border',
            isArchived
              ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-300 border-amber-500/35 hover:border-amber-500/55'
              : 'bg-[#34C759]/10 hover:bg-[#34C759]/20 text-[#248A3D] dark:text-[#30D158] border-[#34C759]/25 hover:border-[#34C759]/45'
          )}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {isArchived ? (
              <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            ) : (
              <span className="w-1.5 h-1.5 rounded-full bg-[#34C759] animate-pulse shrink-0" />
            )}
            <span className="truncate">
              {t('academicYear')} :{' '}
              <span className="numeric-data font-mono font-bold tracking-tight">
                {resolvedSelectedYear.label}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isArchived && (
              <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-amber-500/30 uppercase tracking-wider">
                {lang === 'ar' ? 'أرشيف' : 'Archivé'}
              </span>
            )}
            <ChevronDown
              className={cn(
                'w-3 h-3 transition-transform duration-200 opacity-70 group-hover:opacity-100',
                isArchived
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-[#248A3D] dark:text-[#30D158]',
                isOpen && 'rotate-180'
              )}
            />
          </div>
        </button>
      )}

      {/* ========================================================================= */}
      {/* 3. CUPERTINO POPOVER DROPDOWN MENU */}
      {/* ========================================================================= */}
      {isOpen && (
        <div
          className={cn(
            'absolute z-50 p-1.5 rounded-2xl bg-white/95 dark:bg-black/95 backdrop-blur-2xl border border-slate-200/90 dark:border-zinc-800 shadow-2xl min-w-[240px] max-w-[280px] animate-in fade-in zoom-in-95 duration-150',
            isCollapsed
              ? isRtl
                ? 'end-full top-0 me-2.5'
                : 'start-full top-0 ms-2.5'
              : 'top-full mt-2 start-0 w-full'
          )}
        >
          {/* Popover Header */}
          <div className="px-3 py-2 border-b border-slate-100 dark:border-zinc-800/80 mb-1">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                {lang === 'ar' ? 'السنوات الجامعية' : 'Années Universitaires'}
              </span>
              {isLoading && <Loader2 className="w-3 h-3 animate-spin text-slate-400" />}
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
              {lang === 'ar'
                ? 'اختر سنة لتصفح بياناتها أو العودة للحملة النشطة'
                : 'Sélectionner une campagne pour naviguer'}
            </p>
          </div>

          {/* List of Years */}
          <div className="max-h-56 overflow-y-auto space-y-1 p-0.5 no-scrollbar">
            {years.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400">
                {isLoading
                  ? lang === 'ar'
                    ? 'جاري التحميل...'
                    : 'Chargement...'
                  : lang === 'ar'
                  ? 'لا توجد سنوات متاحة'
                  : 'Aucune année disponible'}
              </div>
            ) : (
              years.map((year) => {
                const isSelected = resolvedSelectedYear.id === year.id;
                const isCurrent = year.isCurrent;

                return (
                  <button
                    key={year.id}
                    type="button"
                    onClick={() => handleSelect(year)}
                    className={cn(
                      'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs transition-all text-start cursor-pointer',
                      isSelected
                        ? isCurrent
                          ? 'bg-[#34C759]/15 text-[#1b6b2f] dark:text-[#30D158] font-bold border border-[#34C759]/30'
                          : 'bg-amber-500/15 text-amber-900 dark:text-amber-200 font-bold border border-amber-500/35'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-900/60'
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isCurrent ? (
                        <span className="w-2 h-2 rounded-full bg-[#34C759] shrink-0 animate-pulse" />
                      ) : (
                        <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                      )}

                      <div className="min-w-0 flex flex-col">
                        <span className="font-mono font-semibold text-xs leading-snug">
                          {year.label}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                          {isCurrent
                            ? lang === 'ar'
                              ? 'الحملة النشطة'
                              : 'Campagne Active'
                            : lang === 'ar'
                            ? 'أرشيف مغلق'
                            : 'Campagne Archivée'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isCurrent ? (
                        <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-[#34C759]/20 text-[#248A3D] dark:text-[#30D158]">
                          {lang === 'ar' ? 'حالي' : 'Actif'}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300">
                          {lang === 'ar' ? 'مؤرشف' : 'Archive'}
                        </span>
                      )}

                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-[#007AFF] dark:text-[#0A84FF] ms-0.5" />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

