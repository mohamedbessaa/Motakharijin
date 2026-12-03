'use client';

import React from 'react';
import { TransferStatus, TRANSFER_STATUS_LABELS } from '@/lib/types';
import { mapTransferStatus } from '@/lib/api';
import { useLanguage } from '@/lib/i18n';
import { CheckCircle2, XCircle } from 'lucide-react';

interface TransferStatusBadgeProps {
  status: TransferStatus;
  className?: string;
}

export function TransferStatusBadge({
  status,
  className = '',
}: TransferStatusBadgeProps) {
  const { lang } = useLanguage();
  const config = mapTransferStatus(status);
  const label = lang === 'ar' ? config.labelAr : config.label;

  if (status === 'PENDING') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 whitespace-nowrap ${className}`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
        <span>{label}</span>
      </span>
    );
  }

  if (status === 'APPROVED') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 whitespace-nowrap ${className}`}
      >
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 whitespace-nowrap ${className}`}
    >
      <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

export default TransferStatusBadge;
