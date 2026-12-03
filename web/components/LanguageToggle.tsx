'use client';

import React, { useRef, useState, useEffect } from 'react';
import { Globe } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';

interface LanguageToggleProps {
  className?: string;
  showIcon?: boolean;
  size?: 'sm' | 'md';
}

export function LanguageToggle({
  className = '',
  showIcon = true,
  size = 'md',
}: LanguageToggleProps) {
  const { lang, setLang, dir, isRtl } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const frBtnRef = useRef<HTMLButtonElement>(null);
  const arBtnRef = useRef<HTMLButtonElement>(null);
  const [pillStyle, setPillStyle] = useState<React.CSSProperties>({ opacity: 0 });

  const isSmall = size === 'sm';

  useEffect(() => {
    const updatePill = () => {
      const container = containerRef.current;
      const targetBtn = lang === 'fr' ? frBtnRef.current : arBtnRef.current;
      if (!container || !targetBtn) return;

      const containerRect = container.getBoundingClientRect();
      const btnRect = targetBtn.getBoundingClientRect();

      if (isRtl) {
        const offsetRight = containerRect.right - btnRect.right;
        setPillStyle({
          width: `${btnRect.width}px`,
          height: `${btnRect.height}px`,
          top: `${btnRect.top - containerRect.top}px`,
          right: `${offsetRight}px`,
          left: 'auto',
          opacity: 1,
        });
      } else {
        const offsetLeft = btnRect.left - containerRect.left;
        setPillStyle({
          width: `${btnRect.width}px`,
          height: `${btnRect.height}px`,
          top: `${btnRect.top - containerRect.top}px`,
          left: `${offsetLeft}px`,
          right: 'auto',
          opacity: 1,
        });
      }
    };

    updatePill();
    const raf = requestAnimationFrame(updatePill);
    window.addEventListener('resize', updatePill);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePill);
    };
  }, [lang, isRtl]);

  return (
    <div
      dir={dir}
      className={`inline-flex items-center gap-1.5 p-1 rounded-2xl bg-white dark:bg-black border border-slate-200 dark:border-zinc-800 shadow-sm transition-all ${className}`}
      role="group"
      aria-label="Sélecteur de langue / اختيار اللغة"
    >
      {showIcon && (
        <div className="ps-1.5 pe-0.5 text-slate-700 dark:text-slate-300 flex items-center justify-center">
          <Globe className={`${isSmall ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-[#007AFF] shrink-0`} />
        </div>
      )}

      <div
        ref={containerRef}
        className="relative flex items-center bg-slate-100 dark:bg-zinc-900 p-0.5 rounded-xl border border-slate-200/80 dark:border-zinc-800"
      >
        {/* Sliding Cupertino active pill */}
        <div
          aria-hidden="true"
          className="absolute rounded-lg bg-black text-white dark:bg-white transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] pointer-events-none shadow-sm"
          style={pillStyle}
        />

        <button
          ref={frBtnRef}
          type="button"
          onClick={() => setLang('fr')}
          className={`relative z-10 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors duration-200 select-none ${
            lang === 'fr'
              ? 'text-white dark:text-black font-semibold'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          } ${isSmall ? 'text-[11px] px-2 py-0.5' : ''}`}
          aria-pressed={lang === 'fr'}
          title="Français"
        >
          FR
        </button>

        <button
          ref={arBtnRef}
          type="button"
          onClick={() => setLang('ar')}
          className={`relative z-10 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors duration-200 font-arabic select-none ${
            lang === 'ar'
              ? 'text-white dark:text-black font-semibold'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          } ${isSmall ? 'text-[11px] px-2 py-0.5' : ''}`}
          aria-pressed={lang === 'ar'}
          title="العربية (الجزائر)"
        >
          عربي
        </button>
      </div>
    </div>
  );
}
