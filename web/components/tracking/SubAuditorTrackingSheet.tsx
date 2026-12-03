'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, CircleCheck, CircleX, Undo2 } from 'lucide-react';
import { IOSSheet } from '@/components/IOSSheet';
import { ValidationBadge } from '@/components/IOSBadge';
import { fetchWithAuth } from '@/lib/api';
import { useLanguage } from '@/lib/i18n';
import { DailyBarChart, HourlyChart, KpiTile, PeriodSelector, timeAgo, fmtDateTime } from './TrackingCharts';

interface Props {
  subAuditorId: number | null;
  onClose: () => void;
}

const VALIDATED = '#34C759';
const REJECTED = '#FF3B30';

export function SubAuditorTrackingSheet({ subAuditorId, onClose }: Props) {
  const { lang, isRtl } = useLanguage();
  const ar = lang === 'ar';
  const [days, setDays] = useState(30);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!subAuditorId) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchWithAuth(`/tracking/sub-auditors/${subAuditorId}?days=${days}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j?.message || 'Erreur');
        if (!cancelled) setData(j);
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [subAuditorId, days]);

  const k = data?.kpis;
  const u = data?.user;

  return (
    <IOSSheet
      isOpen={Boolean(subAuditorId)}
      onClose={onClose}
      width="max-w-5xl"
      title={u ? `${ar ? 'متابعة' : 'Suivi'} — ${u.fullName}` : ar ? 'متابعة المدقق الفرعي' : 'Suivi du sous-auditeur'}
      subtitle={u ? `@${u.username}${data?.period?.academicYear ? ` • ${data.period.academicYear}` : ''}` : undefined}
    >
      {loading && !data ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[#007AFF]" />
        </div>
      ) : error ? (
        <p className="py-10 text-center text-sm text-red-600">{error}</p>
      ) : data ? (
        <div className="space-y-5 text-xs">
          {/* Header: presence + period */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold ${
                  u.online ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${u.online ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                {u.online ? (ar ? 'متصل الآن' : 'En ligne') : `${ar ? 'آخر نشاط' : 'Vu'} ${timeAgo(u.lastActiveAt, lang)}`}
              </span>
              {!u.isActive && (
                <span className="px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold">
                  {ar ? 'حساب معطل' : 'Compte désactivé'}
                </span>
              )}
              <span className="text-slate-500">
                {ar ? 'آخر دخول :' : 'Dernière connexion :'} {fmtDateTime(u.lastLoginAt, lang)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {loading && <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />}
              <PeriodSelector value={days} onChange={setDays} lang={lang} />
            </div>
          </div>

          {/* KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            <KpiTile label={ar ? 'القرارات' : 'Décisions'} value={k.decisions} hint={`${ar ? 'اليوم' : "Aujourd'hui"} : ${k.decisionsToday}`} tone="accent" />
            <KpiTile label={ar ? 'المصادق عليها' : 'Validés'} value={k.validated} hint={`${k.approvalRate}% ${ar ? 'نسبة القبول' : "taux d'approbation"}`} tone="good" />
            <KpiTile label={ar ? 'المرفوضة' : 'Rejetés'} value={k.rejected} hint={`${k.decisions ? Math.round((k.rejected / k.decisions) * 1000) / 10 : 0}%`} tone="bad" />
            <KpiTile
              label={ar ? 'قرارات عدّلها المركزي' : 'Décisions corrigées'}
              value={k.overturnedByCentral}
              hint={`${k.overturnRate}% ${ar ? 'من القرارات' : 'des décisions'}`}
              tone={k.overturnedByCentral > 0 ? 'warn' : 'default'}
            />
            <KpiTile label={ar ? 'أيام النشاط' : "Jours d'activité"} value={k.activeDays} hint={`${k.avgPerActiveDay} ${ar ? 'قرار/يوم' : 'décisions / jour actif'}`} />
            <KpiTile label={ar ? 'في انتظار التدقيق' : 'File en attente'} value={k.pendingInScope} hint={ar ? 'في نطاقه' : 'dans son périmètre'} tone={k.pendingInScope > 0 ? 'warn' : 'default'} />
            <KpiTile label={ar ? 'آخر قرار' : 'Dernière décision'} value={<span className="text-sm">{timeAgo(k.lastDecisionAt, lang)}</span>} hint={fmtDateTime(k.lastDecisionAt, lang)} />
            <KpiTile label={ar ? 'المجموع منذ البداية' : 'Total depuis le début'} value={k.allTimeDecisions} hint={ar ? 'كل القرارات' : 'toutes décisions'} />
          </div>

          {/* Daily decisions */}
          <section className="p-4 rounded-2xl bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">{ar ? 'القرارات اليومية' : 'Décisions par jour'}</h3>
            <DailyBarChart
              lang={lang}
              data={data.daily}
              series={[
                { key: 'validated', label: ar ? 'مصادق عليه' : 'Validés', color: VALIDATED },
                { key: 'rejected', label: ar ? 'مرفوض' : 'Rejetés', color: REJECTED },
              ]}
            />
          </section>

          <div className="grid md:grid-cols-2 gap-3">
            {/* Hours */}
            <section className="p-4 rounded-2xl bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">{ar ? 'ساعات العمل' : "Heures d'activité"}</h3>
              <HourlyChart data={data.hourly} lang={lang} unit={ar ? 'قرار' : 'décision(s)'} />
            </section>

            {/* Rejection reasons */}
            <section className="p-4 rounded-2xl bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">{ar ? 'أسباب الرفض الأكثر استعمالاً' : 'Motifs de rejet les plus utilisés'}</h3>
              {data.topRejectionReasons.length === 0 ? (
                <p className="text-slate-400 py-6 text-center">{ar ? 'لا يوجد رفض في هذه الفترة' : 'Aucun rejet sur la période'}</p>
              ) : (
                <div className="space-y-2">
                  {data.topRejectionReasons.map((r: any) => {
                    const pct = Math.round((r.count / data.topRejectionReasons[0].count) * 100);
                    return (
                      <div key={r.code}>
                        <div className="flex justify-between gap-2 mb-0.5">
                          <span className="truncate text-slate-700 dark:text-slate-200">{ar ? r.labelAr : r.labelFr}</span>
                          <span className="font-mono font-semibold text-slate-900 dark:text-white">{r.count}</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: REJECTED }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Scopes */}
          <section className="p-4 rounded-2xl bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">{ar ? 'تقدم النطاقات المسندة' : 'Avancement de ses périmètres'}</h3>
            <p className="text-[11px] text-slate-500 mb-3">
              {ar ? 'حالة كل ملفات النطاق (جميع المدققين) ونصيب هذا المدقق في الفترة' : 'État de tous les dossiers du périmètre (tous auditeurs) et part traitée par ce sous-auditeur sur la période'}
            </p>
            {data.scopes.length === 0 ? (
              <p className="text-slate-400 text-center py-4">{ar ? 'لا يوجد نطاق مسند' : 'Aucun périmètre assigné'}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-[10px] uppercase text-slate-500 border-b border-slate-200 dark:border-zinc-800">
                      <th className="py-2 text-start">{ar ? 'المركز' : 'Centre'}</th>
                      <th className="py-2 text-center">{ar ? 'الطور' : 'Cycle'}</th>
                      <th className="py-2 text-end">{ar ? 'الملفات' : 'Dossiers'}</th>
                      <th className="py-2 text-end">{ar ? 'انتظار' : 'En attente'}</th>
                      <th className="py-2 text-end">{ar ? 'مصادق' : 'Validés'}</th>
                      <th className="py-2 text-end">{ar ? 'مرفوض' : 'Rejetés'}</th>
                      <th className="py-2 text-end">{ar ? 'بواسطته (الفترة)' : 'Par lui (période)'}</th>
                      <th className="py-2 ps-4 text-start w-40">{ar ? 'نسبة المصادقة' : 'Avancement validation'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {data.scopes.map((s: any) => {
                      const pct = s.total ? Math.round((s.validated / s.total) * 100) : 0;
                      return (
                        <tr key={`${s.centerId}-${s.level}`}>
                          <td className="py-2 font-medium text-slate-900 dark:text-white">{ar ? s.centerNameAr || s.centerNameFr : s.centerNameFr}</td>
                          <td className="py-2 text-center font-semibold">{s.level}</td>
                          <td className="py-2 text-end font-mono">{s.total}</td>
                          <td className="py-2 text-end font-mono">{s.pending}</td>
                          <td className="py-2 text-end font-mono">{s.validated}</td>
                          <td className="py-2 text-end font-mono">{s.rejected}</td>
                          <td className="py-2 text-end font-mono font-semibold">{s.decidedByThisAuditorInPeriod}</td>
                          <td className="py-2 ps-4">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: VALIDATED }} />
                              </div>
                              <span className="font-mono w-9 text-end">{pct}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Recent decisions */}
          <section className="p-4 rounded-2xl bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
              {ar ? 'آخر القرارات' : 'Dernières décisions'} <span className="text-slate-400 font-normal">({data.recentDecisions.length})</span>
            </h3>
            {data.recentDecisions.length === 0 ? (
              <p className="text-slate-400 text-center py-6">{ar ? 'لا توجد قرارات في هذه الفترة' : 'Aucune décision sur la période'}</p>
            ) : (
              <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-white dark:bg-zinc-900">
                    <tr className="text-[10px] uppercase text-slate-500 border-b border-slate-200 dark:border-zinc-800">
                      <th className="py-2 text-start">{ar ? 'التاريخ' : 'Date'}</th>
                      <th className="py-2 text-start">{ar ? 'الطالب' : 'Étudiant'}</th>
                      <th className="py-2 text-start">{ar ? 'المركز' : 'Centre'}</th>
                      <th className="py-2 text-start">{ar ? 'القرار' : 'Décision'}</th>
                      <th className="py-2 text-start">{ar ? 'التفاصيل' : 'Détail'}</th>
                      <th className="py-2 text-start">{ar ? 'الحالة الحالية' : 'Statut actuel'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {data.recentDecisions.map((r: any, i: number) => (
                      <tr key={i} className="align-top">
                        <td className="py-2 font-mono whitespace-nowrap text-slate-500">{fmtDateTime(r.at, lang)}</td>
                        <td className="py-2">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {isRtl ? `${r.lastNameAr} ${r.firstNameAr}`.trim() || `${r.lastNameFr} ${r.firstNameFr}` : `${r.lastNameFr} ${r.firstNameFr}`}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500">
                            {r.matricule} {r.level ? `· ${r.level}` : ''}
                          </div>
                        </td>
                        <td className="py-2 text-slate-600 dark:text-slate-300">{ar ? r.centerAr || r.centerFr : r.centerFr}</td>
                        <td className="py-2 whitespace-nowrap">
                          {r.decision === 'VALIDATED' ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#248A3D] dark:text-[#30D158]">
                              <CircleCheck className="w-3.5 h-3.5" />
                              {ar ? 'مصادقة' : 'Validé'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#D70015] dark:text-[#FF453A]">
                              <CircleX className="w-3.5 h-3.5" />
                              {ar ? 'رفض' : 'Rejeté'}
                            </span>
                          )}
                          {r.overturnedBy && (
                            <span
                              className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-[#B25000] dark:text-[#FF9F0A]"
                              title={fmtDateTime(r.overturnedAt, lang)}
                            >
                              <Undo2 className="w-3 h-3" />
                              {ar ? 'عدّله' : 'Corrigé par'} {r.overturnedBy}
                            </span>
                          )}
                        </td>
                        <td className="py-2 text-slate-600 dark:text-slate-300 max-w-[260px]">
                          {r.reasons.length > 0 ? r.reasons.join(', ') : r.decision === 'REJECTED' ? (ar ? 'سبب مخصص' : 'Motif personnalisé') : '—'}
                          {r.comment && <span className="block italic text-slate-500">« {r.comment} »</span>}
                        </td>
                        <td className="py-2">{r.currentStatus ? <ValidationBadge status={r.currentStatus} size="sm" short /> : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </IOSSheet>
  );
}

export default SubAuditorTrackingSheet;
