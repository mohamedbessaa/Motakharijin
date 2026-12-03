'use client';

import React from 'react';
import { User, Users } from 'lucide-react';

export type StatsScopeType = 'personal' | 'team';

interface StatsScopeToggleProps {
  scope: StatsScopeType;
  onChange: (scope: StatsScopeType) => void;
  disabled?: boolean;
  className?: string;
}

export function StatsScopeToggle({
  scope,
  onChange,
  disabled = false,
  className = '',
}: StatsScopeToggleProps) {
  return (
    <div
      role="group"
      aria-label="Portée des statistiques"
      className={`relative inline-flex items-center p-1 rounded-2xl bg-slate-200/80 dark:bg-zinc-950/80 border border-slate-300/70 dark:border-zinc-800/80 backdrop-blur-md transition-all select-none ${className}`}
    >
      <button
        type="button"
        role="radio"
        aria-checked={scope === 'personal'}
        disabled={disabled}
        onClick={() => onChange('personal')}
        className={`relative z-10 flex items-center gap-2 px-3.5 sm:px-4 py-1.5 rounded-xl text-xs font-semibold transition-all duration-200 ${
          scope === 'personal'
            ? 'bg-white dark:bg-zinc-800 text-[#007AFF] dark:text-white shadow-xs border border-slate-200/60 dark:border-zinc-700/60'
            : 'text-slate-600 dark:text-[#98989D] hover:text-slate-900 dark:hover:text-white'
        } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer active:scale-95'}`}
      >
        <User className="w-3.5 h-3.5 shrink-0" />
        <span className="whitespace-nowrap">Mes Statistiques</span>
      </button>

      <button
        type="button"
        role="radio"
        aria-checked={scope === 'team'}
        disabled={disabled}
        onClick={() => onChange('team')}
        className={`relative z-10 flex items-center gap-2 px-3.5 sm:px-4 py-1.5 rounded-xl text-xs font-semibold transition-all duration-200 ${
          scope === 'team'
            ? 'bg-white dark:bg-zinc-800 text-[#007AFF] dark:text-white shadow-xs border border-slate-200/60 dark:border-zinc-700/60'
            : 'text-slate-600 dark:text-[#98989D] hover:text-slate-900 dark:hover:text-white'
        } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer active:scale-95'}`}
      >
        <Users className="w-3.5 h-3.5 shrink-0" />
        <span className="whitespace-nowrap">Statistiques de l&apos;Équipe</span>
      </button>
    </div>
  );
}

