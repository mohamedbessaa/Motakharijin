'use client';

import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquareText, Clock } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';

interface StudentCommentIndicatorProps {
  content: string;
  updatedAt?: string;
  onClick: (e: React.MouseEvent) => void;
  className?: string;
}

export function StudentCommentIndicator({
  content,
  updatedAt,
  onClick,
  className = '',
}: StudentCommentIndicatorProps) {
  const { lang, dir } = useLanguage();
  const [showTooltip, setShowTooltip] = useState(false);
  // Tooltip is rendered with position:fixed from the icon's screen position, so it never
  // widens or scrolls the table/list that contains the icon.
  const [tipPos, setTipPos] = useState<{ left: number; top: number; below: boolean } | null>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const TIP_WIDTH = 288;

  const openTooltip = () => {
    const el = anchorRef.current;
    if (el && typeof window !== 'undefined') {
      const r = el.getBoundingClientRect();
      const left = Math.min(Math.max(8, r.left), window.innerWidth - TIP_WIDTH - 8);
      const below = r.top < 160; // not enough room above: show under the icon
      setTipPos({ left, top: below ? r.bottom + 6 : r.top - 6, below });
    }
    setShowTooltip(true);
  };

  const formattedDate = updatedAt
    ? new Date(updatedAt).toLocaleDateString(lang === 'ar' ? 'ar-DZ' : 'fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div
      dir={dir}
      ref={anchorRef}
      className={`relative inline-flex items-center shrink-0 ${className}`}
      onMouseEnter={openTooltip}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClick(e);
        }}
        onFocus={openTooltip}
        onBlur={() => setShowTooltip(false)}
        aria-label={lang === 'ar' ? 'عرض أو تعديل الملاحظة' : 'Voir ou modifier la note'}
        className="group inline-flex items-center justify-center w-5 h-5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30 hover:bg-amber-500/20 active:scale-95 transition-all shadow-2xs"
      >
        <MessageSquareText className="w-3 h-3 shrink-0 stroke-[2.2]" />
      </button>

      {/* Floating Cupertino Tooltip */}
      {showTooltip && tipPos && typeof document !== 'undefined' && createPortal(
        <div
          dir={dir}
          style={{
            position: 'fixed',
            left: tipPos.left,
            top: tipPos.top,
            width: TIP_WIDTH,
            transform: tipPos.below ? undefined : 'translateY(-100%)',
          }}
          className="z-[100] p-3 bg-white/95 dark:bg-black/95 backdrop-blur-xl border border-slate-200 dark:border-zinc-800 shadow-xl rounded-xl text-start pointer-events-none animate-fadeIn transition-opacity"
        >
          <div className="flex items-center justify-between gap-2 mb-1.5 border-b border-slate-100 dark:border-zinc-800/80 pb-1">
            <span className="text-[10px] font-semibold tracking-wider uppercase text-amber-600 dark:text-amber-400 flex items-center gap-1">
              <MessageSquareText className="w-3 h-3" />
              {lang === 'ar' ? 'ملاحظة / تذكير' : 'Note / Rappel'}
            </span>
            {formattedDate && (
              <span className="text-[9.5px] text-slate-400 dark:text-slate-500 flex items-center gap-1 font-mono">
                <Clock className="w-2.5 h-2.5" />
                {formattedDate}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words font-normal">
            {content}
          </p>
          <div className="mt-2 pt-1 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[9px] text-slate-400 dark:text-slate-500">
            <span>{lang === 'ar' ? 'انقر للعرض أو التعديل' : 'Cliquez pour afficher ou modifier'}</span>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
