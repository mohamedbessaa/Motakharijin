'use client';

import React from 'react';
import { useTheme } from './ThemeProvider';
import { Sun, Moon } from 'lucide-react';

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Basculer le thème iOS"
      className={`relative inline-flex items-center h-8 w-14 rounded-full p-1 transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] shadow-inner border border-black/10 dark:border-zinc-800 ${
        isDark ? 'bg-zinc-900' : 'bg-[#E5E5EA]'
      } ${className}`}
    >
      {/* Sliding pill */}
      <span
        className={`flex items-center justify-center w-6 h-6 rounded-full bg-white dark:bg-black border border-black/5 dark:border-zinc-800 shadow-[0_2px_8px_rgba(0,0,0,0.18)] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isDark ? 'translate-x-6 rtl:-translate-x-6 text-[#FF9F0A]' : 'translate-x-0 text-[#007AFF]'
        }`}
      >
        {isDark ? (
          <Moon className="w-3.5 h-3.5 stroke-[2.2]" />
        ) : (
          <Sun className="w-3.5 h-3.5 stroke-[2.2]" />
        )}
      </span>
    </button>
  );
}
