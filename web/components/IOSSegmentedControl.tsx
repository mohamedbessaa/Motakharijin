'use client';

import React, { useRef, useState, useEffect } from 'react';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

interface IOSSegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function IOSSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = '',
  size = 'md',
}: IOSSegmentedControlProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const [pillStyle, setPillStyle] = useState<React.CSSProperties>({ opacity: 0 });

  const activeIndex = options.findIndex((option) => option.value === value);

  useEffect(() => {
    const updatePill = () => {
      const container = containerRef.current;
      const tab = tabsRef.current[activeIndex];
      if (!container || !tab) return;

      const containerRect = container.getBoundingClientRect();
      const tabRect = tab.getBoundingClientRect();
      const isRtl =
        document.documentElement.dir === 'rtl' ||
        getComputedStyle(container).direction === 'rtl';

      if (isRtl) {
        // Distance from container's right edge to tab's right edge
        const offsetRight = containerRect.right - tabRect.right;
        setPillStyle({
          width: `${tabRect.width}px`,
          height: `${tabRect.height}px`,
          top: `${tabRect.top - containerRect.top}px`,
          right: `${offsetRight}px`,
          left: 'auto',
          opacity: 1,
        });
      } else {
        // Distance from container's left edge to tab's left edge
        const offsetLeft = tabRect.left - containerRect.left;
        setPillStyle({
          width: `${tabRect.width}px`,
          height: `${tabRect.height}px`,
          top: `${tabRect.top - containerRect.top}px`,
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
  }, [activeIndex, options, value]);

  const sizeClasses = {
    sm: 'p-0.5 text-xs h-8',
    md: 'p-1 text-xs sm:text-sm h-10',
    lg: 'p-1.5 text-sm h-12',
  }[size];

  const itemPadding = {
    sm: 'px-2.5 py-1',
    md: 'px-3.5 py-1.5',
    lg: 'px-5 py-2',
  }[size];

  return (
    <div
      ref={containerRef}
      role="tablist"
      className={`relative inline-flex items-center rounded-2xl bg-slate-200/70 dark:bg-black p-1 backdrop-blur-md transition-all border border-slate-300/70 dark:border-zinc-800 ${sizeClasses} ${className}`}
    >
      {/* Sliding Cupertino active tab indicator pill */}
      <div
        aria-hidden="true"
        className="absolute rounded-xl bg-white dark:bg-zinc-800 shadow-sm border border-black/5 dark:border-zinc-700/60 transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] pointer-events-none"
        style={pillStyle}
      />

      {options.map((option, idx) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              tabsRef.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(option.value)}
            className={`relative z-10 flex items-center justify-center gap-1.5 font-medium rounded-xl transition-colors duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.97] whitespace-nowrap select-none ${itemPadding} ${
              isActive
                ? 'text-slate-900 dark:text-white font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {option.icon && <span className="opacity-80">{option.icon}</span>}
            <span>{option.label}</span>
            {typeof option.count === 'number' && (
              <span
                className={`ms-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  isActive
                    ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                    : 'bg-slate-300/80 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300'
                }`}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
