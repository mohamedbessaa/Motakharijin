'use client';

import React from 'react';

interface IOSToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
}

export function IOSToggleSwitch({
  checked,
  onChange,
  disabled = false,
  id,
  ariaLabel = 'Basculer',
}: IOSToggleSwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border border-black/10 dark:border-zinc-800 p-0.5 transition-colors duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] focus-visible:ring-offset-2 ${
        checked
          ? 'bg-[#34C759] dark:bg-[#30D158]'
          : 'bg-[#E9E9EB] dark:bg-zinc-800'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : 'active:scale-95'}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-5.5 w-5.5 transform rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,0.15)] ring-0 border border-black/5 dark:border-white/10 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          checked ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}
