'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, UploadCloud, RefreshCw, LogIn, LogOut } from 'lucide-react';
import { IOSSheet } from '@/components/IOSSheet';
import { ValidationBadge } from '@/components/IOSBadge';
import { fetchWithAuth, formatBytes } from '@/lib/api';
import { useLanguage } from '@/lib/i18n';
import { DailyBarChart, HourlyChart, KpiTile, PeriodSelector, timeAgo, fmtDateTime } from './TrackingCharts';

interface Props {
  operatorId: number | null;
  onClose: () => void;
  /** Only needed for CENTRAL_ADMIN (a center director is always scoped to his own center). */
  centerId?: number | null;
}

const UPLOADS = '#007AFF';

function dot(status: string) {
  return status === 'GREEN' ? 'bg-[#34C759]' : status === 'GREY' ? 'bg-slate-400' : 'bg-[#FF3B30]';
}

export function OperatorTrackingSheet({ operatorId, onClose, centerId }: Props) {
  const { lang, isRtl } = useLanguage();
  const ar = lang === 'ar';
  const [days, setDays] = useState(30);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'timeline' | 'students' | 'days'>('timeline');

  useEffect(() => {
    if (!operatorId) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    const q = new URLSearchParams({ days: String(days) });
    if (centerId) q.set('centerId', String(centerId));
    fetchWithAuth(`/tracking/operators/${operatorId}?${q.toString()}`)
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
  }, [operatorId, days, centerId]);

  const k = data?.kpis;
  const u = data?.user;
  const activeDaysRows = (data?.daily || []).filter((d: any) => d.uploads > 0 || d.logins > 0).reverse();
  const timeOnly = (iso: string | null) =>
    iso ? new Date(iso).toLocaleTimeString(ar ? 'ar-DZ' : 'fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—';

  return (
    <IOSSheet
      isOpen={Boolean(operatorId)}
      onClose={onClose}
      width="max-w-5xl"
      title={u ? `${ar ? 'متابعة' : 'Suivi'} — ${u.fullName}` : ar ? 'متابعة المشغل' : "Suivi de l'opérateur"}
      subtitle={u ? `@${u.username} • ${u.role === 'CENTER_LICENCE' ? 'Licence (L3)' : 'Master (M2)'}` : undefined}
    >
      {loading && !data ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[#007AFF]" />
        </div>
      ) : error ? (
        <p className="py-10 text-center text-sm text-red-600">{error}</p>
      ) : data ? (
        <div className="space-y-5 text-xs">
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

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            <KpiTile label={ar ? 'وثائق مرفوعة' : 'Documents déposés'} value={k.uploads} hint={`${ar ? 'اليوم' : "Aujourd'hui"} : ${k.uploadsToday}`} tone="accent" />
            <KpiTile label={ar ? 'طلبة تمت معالجتهم' : 'Étudiants traités'} value={k.distinctStudents} hint={`${k.studentsComplete} ${ar ? 'ملف مكتمل' : 'dossier(s) complet(s)'}`} />
            <KpiTile label={ar ? 'استبدالات' : 'Remplacements'} value={k.replacements} hint={ar ? 'وثائق أعيد رفعها' : 'pièces redéposées'} tone={k.replacements > 0 ? 'warn' : 'default'} />
            <KpiTile
              label={ar ? 'ملفات مرفوضة' : 'Dossiers rejetés'}
              value={k.studentsRejected}
              hint={`${k.studentsValidated} ${ar ? 'مصادق عليه' : 'validé(s)'}`}
              tone={k.studentsRejected > 0 ? 'bad' : 'good'}
            />
            <KpiTile label={ar ? 'أيام النشاط' : "Jours d'activité"} value={k.activeDays} hint={`${k.avgUploadsPerActiveDay} ${ar ? 'وثيقة/يوم' : 'docs / jour actif'}`} />
            <KpiTile label={ar ? 'مرات الدخول' : 'Connexions'} value={k.logins} />
            <KpiTile label={ar ? 'آخر رفع' : 'Dernier dépôt'} value={<span className="text-sm">{timeAgo(k.lastUploadAt, lang)}</span>} hint={fmtDateTime(k.lastUploadAt, lang)} />
            <KpiTile label={ar ? 'المجموع منذ البداية' : 'Total depuis le début'} value={k.allTimeUploads} hint={formatBytes(k.totalBytes) + (ar ? ' في الفترة' : ' sur la période')} />
          </div>

          <section className="p-4 rounded-2xl bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">{ar ? 'الوثائق المرفوعة يومياً' : 'Documents déposés par jour'}</h3>
            <DailyBarChart lang={lang} data={data.daily} series={[{ key: 'uploads', label: ar ? 'وثائق' : 'Documents', color: UPLOADS }]} />
          </section>

          <div className="grid md:grid-cols-2 gap-3">
            <section className="p-4 rounded-2xl bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">{ar ? 'ساعات العمل' : "Heures d'activité"}</h3>
              <HourlyChart data={data.hourly} lang={lang} unit={ar ? 'وثيقة' : 'document(s)'} color={UPLOADS} />
            </section>
            <section className="p-4 rounded-2xl bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">{ar ? 'حسب نوع الوثيقة' : 'Par type de document'}</h3>
              {data.byDocumentType.length === 0 ? (
                <p className="text-slate-400 py-6 text-center">{ar ? 'لا توجد وثائق في هذه الفترة' : 'Aucun document sur la période'}</p>
              ) : (
                <div className="space-y-2">
                  {data.byDocumentType.map((t: any) => (
                    <div key={t.code}>
                      <div className="flex justify-between gap-2 mb-0.5">
                        <span className="truncate text-slate-700 dark:text-slate-200">{ar ? t.nameAr || t.nameFr : t.nameFr}</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">{t.count}</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${Math.round((t.count / data.byDocumentType[0].count) * 100)}%`, background: UPLOADS }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="p-4 rounded-2xl bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{ar ? 'التفاصيل' : 'Détail'}</h3>
              <div className="inline-flex p-0.5 rounded-xl bg-slate-200/70 dark:bg-zinc-950 border border-slate-300/70 dark:border-zinc-800">
                {([
                  ['timeline', ar ? 'سجل النشاط' : "Journal d'activité"],
                  ['students', ar ? 'الطلبة المعالجون' : 'Étudiants traités'],
                  ['days', ar ? 'الحضور اليومي' : 'Présence par jour'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    className={`px-3 py-1 rounded-lg font-medium ${tab === key ? 'bg-white dark:bg-zinc-800 shadow-sm text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[420px] overflow-y-auto">
              {tab === 'timeline' &&
                (data.timeline.length === 0 ? (
                  <p className="text-slate-400 text-center py-6">{ar ? 'لا يوجد نشاط' : 'Aucune activité'}</p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {data.timeline.map((e: any, i: number) => (
                      <li key={i} className="flex items-start gap-3 py-2">
                        <span
                          className={`mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            e.type === 'UPLOAD'
                              ? 'bg-[#007AFF]/10 text-[#007AFF]'
                              : e.type === 'REPLACE'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-slate-100 dark:bg-zinc-800 text-slate-500'
                          }`}
                        >
                          {e.type === 'UPLOAD' ? <UploadCloud className="w-3.5 h-3.5" /> : e.type === 'REPLACE' ? <RefreshCw className="w-3.5 h-3.5" /> : e.type === 'LOGIN' ? <LogIn className="w-3.5 h-3.5" /> : <LogOut className="w-3.5 h-3.5" />}
                        </span>
                        <div className="flex-1 min-w-0">
                          {e.type === 'LOGIN' || e.type === 'LOGOUT' ? (
                            <p className="text-slate-700 dark:text-slate-200">
                              {e.type === 'LOGIN' ? (ar ? 'تسجيل الدخول' : 'Connexion') : ar ? 'تسجيل الخروج' : 'Déconnexion'}
                            </p>
                          ) : (
                            <p className="text-slate-700 dark:text-slate-200">
                              <span className="font-semibold">{ar ? e.documentAr || e.documentFr : e.documentFr}</span>
                              {e.type === 'REPLACE' && <span className="text-amber-700 dark:text-amber-300"> · v{e.version}</span>}
                              <span className="text-slate-500"> — {isRtl ? e.studentNameAr || e.studentNameFr : e.studentNameFr}</span>
                              <span className="font-mono text-[10px] text-slate-400"> ({e.matricule})</span>
                            </p>
                          )}
                        </div>
                        <span className="font-mono text-[10.5px] text-slate-400 whitespace-nowrap">{fmtDateTime(e.at, lang)}</span>
                      </li>
                    ))}
                  </ul>
                ))}

              {tab === 'students' &&
                (data.students.length === 0 ? (
                  <p className="text-slate-400 text-center py-6">{ar ? 'لا يوجد طلبة' : 'Aucun étudiant'}</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-white dark:bg-zinc-900">
                      <tr className="text-[10px] uppercase text-slate-500 border-b border-slate-200 dark:border-zinc-800">
                        <th className="py-2 text-start">{ar ? 'الطالب' : 'Étudiant'}</th>
                        <th className="py-2 text-center">{ar ? 'وثائق' : 'Docs'}</th>
                        <th className="py-2 text-center">{ar ? 'اكتمال' : 'Compl.'}</th>
                        <th className="py-2 text-start">{ar ? 'التدقيق' : 'Audit'}</th>
                        <th className="py-2 text-end">{ar ? 'آخر رفع' : 'Dernier dépôt'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                      {data.students.map((s: any) => (
                        <tr key={s.id}>
                          <td className="py-2">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {isRtl ? `${s.lastNameAr} ${s.firstNameAr}` : `${s.lastNameFr} ${s.firstNameFr}`}
                            </div>
                            <div className="font-mono text-[10px] text-slate-500">
                              {s.matricule} · {s.level}
                            </div>
                          </td>
                          <td className="py-2 text-center font-mono">{s.uploads}</td>
                          <td className="py-2 text-center">
                            <span className={`inline-block w-2.5 h-2.5 rounded-full ${dot(s.completenessStatus)}`} title={s.completenessStatus} />
                          </td>
                          <td className="py-2">
                            <ValidationBadge status={s.validationStatus} size="sm" short />
                          </td>
                          <td className="py-2 text-end font-mono text-slate-500 whitespace-nowrap">{fmtDateTime(s.lastUploadAt, lang)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}

              {tab === 'days' &&
                (activeDaysRows.length === 0 ? (
                  <p className="text-slate-400 text-center py-6">{ar ? 'لا يوجد نشاط' : 'Aucune activité'}</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-white dark:bg-zinc-900">
                      <tr className="text-[10px] uppercase text-slate-500 border-b border-slate-200 dark:border-zinc-800">
                        <th className="py-2 text-start">{ar ? 'اليوم' : 'Jour'}</th>
                        <th className="py-2 text-center">{ar ? 'أول نشاط' : 'Première activité'}</th>
                        <th className="py-2 text-center">{ar ? 'آخر نشاط' : 'Dernière activité'}</th>
                        <th className="py-2 text-center">{ar ? 'دخول' : 'Connexions'}</th>
                        <th className="py-2 text-end">{ar ? 'وثائق' : 'Documents'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                      {activeDaysRows.map((d: any) => (
                        <tr key={d.date}>
                          <td className="py-2 font-medium text-slate-900 dark:text-white">
                            {new Date(d.date + 'T12:00:00').toLocaleDateString(ar ? 'ar-DZ' : 'fr-FR', { weekday: 'short', day: '2-digit', month: 'short' })}
                          </td>
                          <td className="py-2 text-center font-mono">{timeOnly(d.firstAt)}</td>
                          <td className="py-2 text-center font-mono">{timeOnly(d.lastAt)}</td>
                          <td className="py-2 text-center font-mono">{d.logins}</td>
                          <td className="py-2 text-end font-mono font-semibold">{d.uploads}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}
            </div>
          </section>
        </div>
      ) : null}
    </IOSSheet>
  );
}

export default OperatorTrackingSheet;
