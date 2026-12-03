'use client';

import React from 'react';
import { X } from 'lucide-react';
import { Center } from '@/lib/types';
import { IOSSegmentedControl } from '@/components/IOSSegmentedControl';

export interface SpecialtyItem {
  id?: number | string;
  code?: string;
  nameFr: string;
  nameAr?: string | null;
}

export interface FocusToolbarProps {
  centers: Center[];
  selectedCenterId: string;
  onSelectCenter: (centerId: string) => void;
  queueLevelFilter: 'ALL' | 'L3' | 'M2';
  onSelectQueueLevel: (level: 'ALL' | 'L3' | 'M2') => void;
  queueFilterCorrectedOnly?: boolean;
  onToggleCorrectedOnly?: () => void;
  correctedInQueueCount?: number;
  specialties?: (SpecialtyItem | string)[];
  selectedSpecialty?: string;
  onSelectSpecialty?: (specialty: string) => void;
  urlStudentId?: string | number | null;
  inspectedStudent?: {
    matricule: string;
    lastNameFr?: string;
    lastNameAr?: string;
  } | null;
  onClearTargetedStudent?: () => void;
  queueIndex?: number;
  queueTotal?: number;
  lang?: 'fr' | 'ar';
  isRtl?: boolean;
  className?: string;
}

export function FocusToolbar({
  centers,
  selectedCenterId,
  onSelectCenter,
  queueLevelFilter,
  onSelectQueueLevel,
  queueFilterCorrectedOnly = false,
  onToggleCorrectedOnly,
  correctedInQueueCount = 0,
  specialties = [],
  selectedSpecialty = 'ALL',
  onSelectSpecialty,
  urlStudentId,
  inspectedStudent,
  onClearTargetedStudent,
  queueIndex = 0,
  queueTotal = 0,
  lang = 'fr',
  isRtl = false,
  className = '',
}: FocusToolbarProps) {
  return (
    <div
      className={`shrink-0 flex flex-row items-center gap-3 overflow-x-auto scrollbar-hide w-full p-2.5 sm:px-4 rounded-2xl bg-white dark:bg-zinc-900/60 backdrop-blur-md border border-slate-200 dark:border-zinc-800/60 shadow-sm ${className}`}
    >
      {/* 1. Center Dropdown */}
      <select
        value={selectedCenterId}
        onChange={(e) => onSelectCenter(e.target.value)}
        className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800/60 text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-[#007AFF] font-medium shrink-0"
      >
        <option value="ALL">
          {lang === 'ar' ? 'جميع المراكز الـ 60' : 'Tous les 60 Centres'}
        </option>
        {centers.map((c) => (
          <option key={c.id} value={c.id}>
            {c.code} — {lang === 'ar' ? c.nameAr || c.nameFr : c.nameFr || c.nameAr}
          </option>
        ))}
      </select>

      {/* 2. Degree Cycle Toggle Group */}
      <div className="shrink-0">
        <IOSSegmentedControl
          size="sm"
          options={[
            { value: 'ALL', label: lang === 'ar' ? 'الكل' : 'Tous' },
            { value: 'L3', label: lang === 'ar' ? 'ليسانس (L3)' : 'Licence (L3)' },
            { value: 'M2', label: lang === 'ar' ? 'ماستر (M2)' : 'Master (M2)' },
          ]}
          value={queueLevelFilter}
          onChange={(val) => onSelectQueueLevel(val as 'ALL' | 'L3' | 'M2')}
        />
      </div>

      {/* 3. File Status Filter (Corrigés à ré-auditer) */}
      {!urlStudentId && onToggleCorrectedOnly && (
        <button
          type="button"
          onClick={onToggleCorrectedOnly}
          className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all active:scale-95 border ${
            queueFilterCorrectedOnly
              ? 'bg-[#5856D6] text-white border-[#5856D6] shadow-sm font-semibold'
              : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
          }`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#5856D6] dark:bg-[#5E5CE6] animate-pulse" />
          <span>{lang === 'ar' ? 'ملفات مصححة للتدقيق' : 'Corrigés à ré-auditer'}</span>
          {correctedInQueueCount > 0 && (
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                queueFilterCorrectedOnly
                  ? 'bg-white/25 text-white'
                  : 'bg-[#5856D6]/20 text-[#5856D6] dark:text-[#5E5CE6]'
              }`}
            >
              {correctedInQueueCount}
            </span>
          )}
        </button>
      )}

      {/* 4. Specialty Filter */}
      {onSelectSpecialty && (
        <select
          value={selectedSpecialty}
          onChange={(e) => onSelectSpecialty(e.target.value)}
          className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-[#007AFF] font-medium shrink-0 max-w-[220px] truncate"
          title={lang === 'ar' ? 'تصفية حسب التخصص' : 'Filtrer par spécialité'}
        >
          <option value="ALL">
            {lang === 'ar' ? 'جميع التخصصات' : 'Toutes les spécialités'}
          </option>
          {specialties.map((s) => {
            const val = typeof s === 'string' ? s : s.nameFr || s.code || '';
            const label =
              typeof s === 'string'
                ? s
                : lang === 'ar'
                  ? s.nameAr || s.nameFr || s.code || ''
                  : s.nameFr || s.code || '';
            return (
              <option key={val} value={val}>
                {label}
              </option>
            );
          })}
        </select>
      )}

      {/* 5. Target File Badge & Counter (Pushed to far edge) */}
      <div className="shrink-0 flex items-center gap-2.5 ml-auto rtl:mr-auto rtl:ml-0 ms-auto text-xs text-slate-500 dark:text-[#98989D]">
        {urlStudentId && inspectedStudent && (
          <div className="flex items-center gap-2 px-3 py-1 rounded-2xl bg-[#007AFF]/12 border border-[#007AFF]/25 text-[#0051A8] dark:text-[#0A84FF] text-xs shadow-xs animate-fadeIn shrink-0">
            <span className="font-semibold">{lang === 'ar' ? 'الملف المحدد :' : 'Dossier ciblé :'}</span>
            <span className="font-mono font-bold">{inspectedStudent.matricule}</span>
            <span className="hidden sm:inline font-medium">
              ({isRtl ? inspectedStudent.lastNameAr || inspectedStudent.lastNameFr : inspectedStudent.lastNameFr})
            </span>
            {onClearTargetedStudent && (
              <button
                type="button"
                onClick={onClearTargetedStudent}
                className="ml-1.5 rtl:mr-1.5 rtl:ml-0 px-2 py-0.5 rounded-lg bg-[#007AFF] text-white hover:bg-[#0051A8] text-[10px] font-semibold transition-all active:scale-95 flex items-center gap-1 shadow-xs"
              >
                <span>{lang === 'ar' ? 'عودة للانتظار' : 'Retour file'}</span>
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        {queueTotal > 0 && (
          <span className="shrink-0 px-3 py-1 rounded-full font-semibold bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF] border border-[#007AFF]/20 whitespace-nowrap">
            {lang === 'ar'
              ? `ملف ${queueIndex + 1} من ${queueTotal}`
              : `Dossier #${queueIndex + 1} sur ${queueTotal}`}
          </span>
        )}
      </div>
    </div>
  );
}

export default FocusToolbar;
