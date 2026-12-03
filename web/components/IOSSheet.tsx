'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';

interface IOSSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  width?: string;
}

export function IOSSheet({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  width = 'max-w-2xl',
}: IOSSheetProps) {
  const { dir, t } = useLanguage();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        if (typeof document !== 'undefined' && document.querySelector('[data-quicklook-modal]')) {
          return;
        }
        onClose();
      }
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div dir={dir} className="fixed inset-0 z-50">
      {/* Blurred backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-md transition-opacity duration-300 animate-fadeIn"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over sheet */}
      <div
        role="dialog"
        aria-modal="true"
        className={`fixed inset-y-0 right-0 rtl:right-auto rtl:left-0 z-10 w-full ${width} h-full bg-white dark:bg-black border-s border-slate-200 dark:border-zinc-800 shadow-2xl flex flex-col transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${dir === 'rtl' ? 'animate-slideInLeft' : 'animate-slideInRight'}`}
      >
        {/* iOS Grab Handle */}
        <div className="pt-3 pb-1">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-zinc-800 mx-auto" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-zinc-800">
          <div className="min-w-0 flex-1 pe-4 text-start">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-100 dark:bg-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white active:scale-95 transition-all shrink-0"
          >
            <X className="w-4 h-4 stroke-[2.2]" />
          </button>
        </div>

        {/* Sheet Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 text-start">
          {children}
        </div>
      </div>
    </div>
  );
}
