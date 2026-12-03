import React, { useRef, useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, FileText } from 'lucide-react';
import { StudentDocument } from '@/lib/types';

interface DocumentTabsProps {
  documents: StudentDocument[];
  activeDocIndex: number;
  onSelectDoc: (index: number) => void;
  getSlotName?: (type?: any) => string;
  isRtl?: boolean;
  lang?: string;
}

export function DocumentTabs({
  documents,
  activeDocIndex,
  onSelectDoc,
  getSlotName,
  isRtl = false,
  lang = 'fr',
}: DocumentTabsProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeTabRef = useRef<HTMLButtonElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Checks scroll boundaries to conditionally display gradient mask scroll buttons
  const checkScrollPosition = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;

    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 2) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }

    if (isRtl) {
      // In RTL, scrollLeft is 0 at start (rightmost edge) and negative towards the left (or positive in some WebKit)
      const currentScroll = Math.abs(el.scrollLeft);
      // Can scroll to the right (towards start) if we have scrolled left
      setCanScrollRight(currentScroll > 4);
      // Can scroll to the left (towards end) if we have not reached maxScroll
      setCanScrollLeft(currentScroll < maxScroll - 4);
    } else {
      // In LTR, scrollLeft is 0 at start (leftmost edge)
      setCanScrollLeft(el.scrollLeft > 4);
      setCanScrollRight(el.scrollLeft < maxScroll - 4);
    }
  }, [isRtl]);

  // Keep scroll state updated on resize and document changes
  useEffect(() => {
    checkScrollPosition();
    const el = containerRef.current;
    if (!el) return;

    const handleResize = () => checkScrollPosition();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [checkScrollPosition, documents]);

  // Ensure active tab is smoothly scrolled into viewport when index changes
  useEffect(() => {
    if (activeTabRef.current) {
      activeTabRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'nearest',
      });
      const timer = setTimeout(checkScrollPosition, 300);
      return () => clearTimeout(timer);
    }
  }, [activeDocIndex, checkScrollPosition]);

  // Visual scroll to the left
  const scrollLeft = () => {
    if (!containerRef.current) return;
    containerRef.current.scrollBy({ left: -200, behavior: 'smooth' });
    setTimeout(checkScrollPosition, 250);
  };

  // Visual scroll to the right
  const scrollRight = () => {
    if (!containerRef.current) return;
    containerRef.current.scrollBy({ left: 200, behavior: 'smooth' });
    setTimeout(checkScrollPosition, 250);
  };

  return (
    <div className="relative flex items-center w-full bg-slate-50 dark:bg-black border-b border-slate-200 dark:border-zinc-800/40">
      {/* Left Scroll Arrow with Cupertino Gradient Mask */}
      {canScrollLeft && (
        <div className="absolute left-0 top-0 bottom-0 z-10 flex items-center pr-4 pl-1 bg-gradient-to-r from-slate-50 via-slate-50/95 to-transparent dark:from-black dark:via-black/95 dark:to-transparent pointer-events-none">
          <button
            type="button"
            onClick={scrollLeft}
            aria-label={lang === 'ar' ? 'تمرير لليمين' : 'Défiler vers la gauche'}
            className="pointer-events-auto w-7 h-7 rounded-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-md flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:scale-105 active:scale-95 transition-all"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Horizontal Scrollable Tabs Strip */}
      <div
        ref={containerRef}
        onScroll={checkScrollPosition}
        className="w-full overflow-x-auto flex items-center gap-2 p-2.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden scroll-smooth"
      >
        {documents && documents.length > 0 ? (
          documents.map((doc, idx) => {
            const isActive = idx === activeDocIndex;
            const isReplaced = doc.version > 1;

            return (
              <button
                key={doc.id}
                ref={isActive ? activeTabRef : null}
                type="button"
                onClick={() => onSelectDoc(idx)}
                className={`flex items-center gap-2 px-3 py-2 rounded-2xl text-xs transition-all active:scale-95 shrink-0 border ${
                  isActive
                    ? 'bg-[#007AFF] text-white border-[#007AFF] shadow-sm font-semibold'
                    : isReplaced
                    ? 'bg-[#34C759]/10 text-[#248A3D] dark:bg-[#30D158]/15 dark:text-[#30D158] border-[#34C759]/30 hover:bg-[#34C759]/20'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 shadow-xs'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="truncate max-w-[130px]">
                  {(getSlotName ? getSlotName(doc.documentType) : null) ||
                    (isRtl ? doc.documentType?.nameAr : doc.documentType?.nameFr) ||
                    doc.originalFilename}
                </span>
                {isReplaced ? (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold flex items-center gap-1 ${
                      isActive
                        ? 'bg-white/25 text-white'
                        : 'bg-[#34C759]/20 text-[#248A3D] dark:bg-[#30D158]/30 dark:text-[#30D158] border border-[#34C759]/40'
                    }`}
                  >
                    <span className="w-1 h-1 rounded-full bg-[#34C759] dark:bg-[#30D158] animate-pulse" />
                    <span>v{doc.version} • {lang === 'ar' ? 'مصحح' : 'Corrigé'}</span>
                  </span>
                ) : (
                  <span
                    className={`px-1 py-0.2 rounded-full text-[9px] font-bold ${
                      isActive ? 'bg-white/25 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    v{doc.version}
                  </span>
                )}
              </button>
            );
          })
        ) : (
          <span className="text-xs text-slate-400 italic px-2">
            {lang === 'ar' ? 'لا توجد وثائق مودعة لهذا الملف' : 'Aucun document téléversé pour ce dossier'}
          </span>
        )}
      </div>

      {/* Right Scroll Arrow with Cupertino Gradient Mask */}
      {canScrollRight && (
        <div className="absolute right-0 top-0 bottom-0 z-10 flex items-center pl-4 pr-1 bg-gradient-to-l from-slate-50 via-slate-50/95 to-transparent dark:from-black dark:via-black/95 dark:to-transparent pointer-events-none">
          <button
            type="button"
            onClick={scrollRight}
            aria-label={lang === 'ar' ? 'تمرير لليسار' : 'Défiler vers la droite'}
            className="pointer-events-auto w-7 h-7 rounded-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-md flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:scale-105 active:scale-95 transition-all"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
