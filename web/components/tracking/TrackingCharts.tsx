'use client';

import React, { useState } from 'react';

/**
 * Small dependency-free charts for the tracking panels.
 * Specs: bars <= 24px, 4px rounded data-end / square baseline, 2px surface gap between
 * stacked segments, hairline recessive gridline, hover tooltip on every bar,
 * legend for >= 2 series, text in text tokens (never in the series color).
 */

export interface StackSeries {
  key: string;
  label: string;
  color: string;
}

function formatDay(iso: string, lang: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(lang === 'ar' ? 'ar-DZ' : 'fr-FR', { day: '2-digit', month: 'short' });
}

/** Clean axis maximum (1, 2, 5 × 10^n). */
function niceMax(v: number) {
  if (v <= 4) return Math.max(v, 1);
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const s of [1, 2, 5, 10]) if (s * p >= v) return s * p;
  return 10 * p;
}

export function DailyBarChart({
  data,
  series,
  lang,
  height = 150,
  emptyLabel,
}: {
  data: Array<Record<string, any> & { date: string }>;
  series: StackSeries[];
  lang: string;
  height?: number;
  emptyLabel?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const totals = data.map((d) => series.reduce((a, s) => a + (Number(d[s.key]) || 0), 0));
  const max = niceMax(Math.max(0, ...totals));
  const allZero = totals.every((t) => t === 0);
  const labelIdx = new Set([0, Math.floor((data.length - 1) / 2), data.length - 1]);

  return (
    <div className="w-full">
      {series.length > 1 && (
        <div className="flex items-center gap-4 mb-2 text-[11px] text-slate-600 dark:text-slate-300">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[3px]" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      )}
      <div className="relative" style={{ height }}>
        {/* recessive gridlines: max + mid + baseline */}
        <div className="absolute inset-x-0 top-0 border-t border-slate-200 dark:border-zinc-800" />
        <div className="absolute inset-x-0 top-1/2 border-t border-slate-200/70 dark:border-zinc-800/70" />
        <div className="absolute inset-x-0 bottom-0 border-t border-slate-300 dark:border-zinc-700" />
        <span className="absolute -top-2 end-0 translate-y-[-100%] text-[10px] text-slate-400 font-mono">{max}</span>

        {allZero ? (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400">
            {emptyLabel || (lang === 'ar' ? 'لا يوجد نشاط في هذه الفترة' : 'Aucune activité sur la période')}
          </div>
        ) : (
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {data.map((d, i) => {
              const total = totals[i];
              return (
                <div
                  key={d.date}
                  className="relative flex-1 h-full flex flex-col justify-end items-center cursor-default"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                >
                  <div className="w-full max-w-[24px] flex flex-col-reverse gap-[2px]">
                    {series.map((s, si) => {
                      const v = Number(d[s.key]) || 0;
                      if (!v) return null;
                      const isTop = series.slice(si + 1).every((t) => !Number(d[t.key]));
                      return (
                        <div
                          key={s.key}
                          className={isTop ? 'rounded-t-[4px]' : ''}
                          style={{
                            height: Math.max(2, (v / max) * (height - 4)),
                            background: s.color,
                            opacity: hover === null || hover === i ? 1 : 0.45,
                          }}
                        />
                      );
                    })}
                  </div>
                  {hover === i && (
                    <div className="pointer-events-none absolute bottom-full mb-2 z-20 min-w-[130px] px-2.5 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-[11px] shadow-lg whitespace-nowrap">
                      <div className="font-semibold mb-0.5">{formatDay(d.date, lang)}</div>
                      {series.map((s) => (
                        <div key={s.key} className="flex items-center justify-between gap-3">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-[2px]" style={{ background: s.color }} />
                            {s.label}
                          </span>
                          <span className="font-mono">{Number(d[s.key]) || 0}</span>
                        </div>
                      ))}
                      {series.length > 1 && (
                        <div className="flex justify-between gap-3 border-t border-white/20 dark:border-black/10 mt-0.5 pt-0.5">
                          <span>{lang === 'ar' ? 'المجموع' : 'Total'}</span>
                          <span className="font-mono">{total}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="relative h-4 mt-1 text-[10px] text-slate-400">
        {data.map((d, i) =>
          labelIdx.has(i) ? (
            <span
              key={d.date}
              className="absolute -translate-x-1/2 rtl:translate-x-1/2 whitespace-nowrap"
              style={{ insetInlineStart: `${((i + 0.5) / data.length) * 100}%` }}
            >
              {formatDay(d.date, lang)}
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}

export function HourlyChart({
  data,
  lang,
  color = '#007AFF',
  unit,
}: {
  data: { hour: number; count: number }[];
  lang: string;
  color?: string;
  unit: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...data.map((d) => d.count)));
  const height = 90;
  return (
    <div className="w-full">
      <div className="relative" style={{ height }}>
        <div className="absolute inset-x-0 bottom-0 border-t border-slate-300 dark:border-zinc-700" />
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {data.map((d, i) => (
            <div
              key={d.hour}
              className="relative flex-1 h-full flex items-end justify-center"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              {d.count > 0 && (
                <div
                  className="w-full max-w-[18px] rounded-t-[4px]"
                  style={{ height: Math.max(2, (d.count / max) * (height - 4)), background: color, opacity: hover === null || hover === i ? 1 : 0.45 }}
                />
              )}
              {hover === i && (
                <div className="pointer-events-none absolute bottom-full mb-1 z-20 px-2 py-1 rounded-md bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-[11px] whitespace-nowrap shadow-lg">
                  {String(d.hour).padStart(2, '0')}h–{String(d.hour + 1).padStart(2, '0')}h · <span className="font-mono">{d.count}</span> {unit}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-between mt-1 text-[10px] text-slate-400 font-mono" dir="ltr">
        <span>00h</span>
        <span>06h</span>
        <span>12h</span>
        <span>18h</span>
        <span>23h</span>
      </div>
      <p className="sr-only">{lang === 'ar' ? 'توزيع النشاط حسب ساعات اليوم' : 'Répartition de l’activité par heure'}</p>
    </div>
  );
}

export function KpiTile({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: 'default' | 'good' | 'warn' | 'bad' | 'accent';
}) {
  const toneCls =
    tone === 'good'
      ? 'text-[#248A3D] dark:text-[#30D158]'
      : tone === 'warn'
      ? 'text-[#B25000] dark:text-[#FF9F0A]'
      : tone === 'bad'
      ? 'text-[#D70015] dark:text-[#FF453A]'
      : tone === 'accent'
      ? 'text-[#0062CC] dark:text-[#0A84FF]'
      : 'text-slate-900 dark:text-white';
  return (
    <div className="p-3 rounded-xl bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800">
      <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`text-xl font-bold mt-0.5 tabular-nums tracking-tight ${toneCls}`}>{value}</p>
      {hint && <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">{hint}</p>}
    </div>
  );
}

export function PeriodSelector({
  value,
  onChange,
  lang,
}: {
  value: number;
  onChange: (d: number) => void;
  lang: string;
}) {
  const opts = [
    { v: 7, fr: '7 jours', ar: '7 أيام' },
    { v: 30, fr: '30 jours', ar: '30 يوماً' },
    { v: 90, fr: '90 jours', ar: '90 يوماً' },
    { v: 3650, fr: 'Tout', ar: 'الكل' },
  ];
  return (
    <div className="inline-flex p-0.5 rounded-xl bg-slate-200/70 dark:bg-zinc-950 border border-slate-300/70 dark:border-zinc-800 text-xs">
      {opts.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(o.v)}
          className={`px-3 py-1 rounded-lg font-medium transition-all ${
            value === o.v ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {lang === 'ar' ? o.ar : o.fr}
        </button>
      ))}
    </div>
  );
}

export function timeAgo(iso: string | null | undefined, lang: string): string {
  if (!iso) return lang === 'ar' ? 'أبداً' : 'Jamais';
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.round(diff / 60000);
  if (m < 1) return lang === 'ar' ? 'الآن' : "à l'instant";
  if (m < 60) return lang === 'ar' ? `منذ ${m} د` : `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return lang === 'ar' ? `منذ ${h} سا` : `il y a ${h} h`;
  const d = Math.round(h / 24);
  return lang === 'ar' ? `منذ ${d} يوم` : `il y a ${d} j`;
}

export function fmtDateTime(iso: string | null | undefined, lang: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(lang === 'ar' ? 'ar-DZ' : 'fr-FR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
