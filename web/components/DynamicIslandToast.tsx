'use client';

import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  title: string;
  message?: string;
  type: ToastType;
}

interface DynamicIslandToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function DynamicIslandToast({ toast, onDismiss }: DynamicIslandToastProps) {
  const { dir, t } = useLanguage();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      onDismiss();
    }, 4500);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const iconMap = {
    success: <CheckCircle2 className="w-5 h-5 text-[#30D158] shrink-0" />,
    error: <AlertCircle className="w-5 h-5 text-[#FF453A] shrink-0" />,
    warning: <AlertTriangle className="w-5 h-5 text-[#FF9F0A] shrink-0" />,
    info: <Info className="w-5 h-5 text-[#0A84FF] shrink-0" />,
  };

  return (
    <div dir={dir} className="fixed top-5 inset-x-0 z-[9999] pointer-events-none flex justify-center px-4">
      <div
        role="alert"
        className="pointer-events-auto flex items-start gap-3.5 px-5 py-3.5 rounded-[26px] bg-[#000000]/92 dark:bg-black/95 text-white backdrop-blur-3xl shadow-[0_16px_48px_rgba(0,0,0,0.45)] border border-white/20 dark:border-zinc-800 transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] animate-dynamicIslandExpand min-w-[320px] max-w-lg sm:max-w-xl w-auto text-start"
      >
        <div className="mt-0.5 shrink-0">
          {iconMap[toast.type]}
        </div>
        <div className="flex-1 min-w-0 pe-1">
          <p className="text-xs font-semibold leading-snug text-white break-words">
            {toast.title}
          </p>
          {toast.message && (
            <p className="text-[11px] text-zinc-300 mt-1 leading-relaxed break-words">
              {toast.message}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="w-6 h-6 -me-1 -mt-0.5 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          title={t('close')}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
