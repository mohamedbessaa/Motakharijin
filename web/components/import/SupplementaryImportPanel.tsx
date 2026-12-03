'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  UploadCloud,
  FileSpreadsheet,
  Loader2,
  X,
  Search,
  UserPlus,
  CheckCircle2,
  SkipForward,
  Copy as CopyIcon,
  AlertTriangle,
  ScanSearch,
} from 'lucide-react';
import { fetchWithAuth, formatBytes } from '@/lib/api';
import { DegreeLevel, SupplementaryImportResult, SupplementaryRow } from '@/lib/types';

interface Props {
  lang: string;
  academicYearId: number | null;
  onToast: (t: { title: string; message: string; type: 'success' | 'error' | 'warning' | 'info' }) => void;
}

type ListTab = 'new' | 'existing' | 'probable' | 'infile' | 'errors';

/**
 * "Ajout complémentaire": upload a file containing students forgotten in the first national
 * upload. Step 1 analyses the file (nothing written); step 2 inserts ONLY the new students.
 * Students already registered are never modified.
 */
export function SupplementaryImportPanel({ lang, academicYearId, onToast }: Props) {
  const ar = lang === 'ar';
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [level, setLevel] = useState<DegreeLevel | 'ALL'>('ALL');
  const [isDragging, setIsDragging] = useState(false);
  const [busy, setBusy] = useState<'analyse' | 'commit' | null>(null);
  const [preview, setPreview] = useState<SupplementaryImportResult | null>(null);
  const [committed, setCommitted] = useState<SupplementaryImportResult | null>(null);
  const [tab, setTab] = useState<ListTab>('new');
  const [search, setSearch] = useState('');

  const reset = () => {
    setFile(null);
    setPreview(null);
    setCommitted(null);
    setSearch('');
    setTab('new');
    if (inputRef.current) inputRef.current.value = '';
  };

  const pickFile = (f: File | undefined | null) => {
    if (!f) return;
    if (!/\.(xlsx|xls)$/i.test(f.name)) {
      onToast({
        title: ar ? 'صيغة غير صالحة' : 'Format non supporté',
        message: ar ? 'يرجى اختيار ملف .xlsx أو .xls' : 'Veuillez sélectionner un fichier .xlsx ou .xls',
        type: 'error',
      });
      return;
    }
    setFile(f);
    setPreview(null);
    setCommitted(null);
  };

  const send = async (dryRun: boolean): Promise<SupplementaryImportResult | null> => {
    if (!file) return null;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('dryRun', dryRun ? 'true' : 'false');
    if (academicYearId) fd.append('academicYearId', String(academicYearId));
    if (level !== 'ALL') fd.append('level', level);
    const res = await fetchWithAuth('/students/import/supplementary', { method: 'POST', body: fd });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = Array.isArray(data?.message) ? data.message.join(', ') : data?.message;
      throw new Error(msg || (ar ? 'فشل المعالجة' : 'Échec du traitement'));
    }
    return data.data as SupplementaryImportResult;
  };

  const handleAnalyse = async () => {
    setBusy('analyse');
    setCommitted(null);
    try {
      const r = await send(true);
      setPreview(r);
      setTab(r && r.newCount > 0 ? 'new' : 'existing');
    } catch (err: any) {
      onToast({ title: ar ? 'خطأ في التحليل' : "Erreur d'analyse", message: err.message, type: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const handleCommit = async () => {
    if (!preview || preview.newCount === 0) return;
    const ok = window.confirm(
      ar
        ? `إضافة ${preview.newCount} طالب جديد؟ لن يتم تعديل الطلبة المسجلين مسبقاً.`
        : `Ajouter ${preview.newCount} nouvel(s) étudiant(s) ? Les étudiants déjà inscrits ne seront pas modifiés.`,
    );
    if (!ok) return;
    setBusy('commit');
    try {
      const r = await send(false);
      setCommitted(r);
      setPreview(r);
      onToast({
        title: ar ? 'تمت الإضافة' : 'Ajout terminé',
        message: ar
          ? `${r?.insertedCount ?? 0} طالب جديد أضيف`
          : `${r?.insertedCount ?? 0} nouvel(s) étudiant(s) ajouté(s)`,
        type: 'success',
      });
    } catch (err: any) {
      onToast({ title: ar ? 'خطأ في الإضافة' : "Erreur d'ajout", message: err.message, type: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const lists: Record<ListTab, SupplementaryRow[] | { row: number; matricule?: string; center?: string; reason: string }[]> = {
    new: preview?.newStudents || [],
    existing: preview?.alreadyExisting || [],
    probable: preview?.probableDuplicates || [],
    infile: preview?.duplicatesInFile || [],
    errors: preview?.errors || [],
  };

  const filtered = useMemo(() => {
    const rows = lists[tab] as any[];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.matricule, r.nin, r.lastNameFr, r.firstNameFr, r.lastNameAr, r.firstNameAr, r.center, r.reason, String(r.row)]
        .filter(Boolean)
        .some((v: string) => String(v).toLowerCase().includes(q)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview, tab, search]);

  const copyList = () => {
    const rows = filtered as any[];
    const text = rows
      .map((r) =>
        [r.row, r.matricule || '', r.nin || '', `${r.lastNameFr || ''} ${r.firstNameFr || ''}`.trim(), r.level || '', r.center || '', r.reason || '']
          .join('\t'),
      )
      .join('\n');
    navigator.clipboard?.writeText(text).then(
      () => onToast({ title: ar ? 'تم النسخ' : 'Copié', message: `${rows.length} ${ar ? 'سطر' : 'ligne(s)'}`, type: 'info' }),
      () => {},
    );
  };

  const metric = (label: string, value: number, cls: string, key?: ListTab) => (
    <button
      type="button"
      disabled={!key}
      onClick={() => key && setTab(key)}
      className={`p-3 rounded-2xl border text-center transition-all ${cls} ${key && tab === key ? 'ring-2 ring-offset-1 ring-[#007AFF]/60 dark:ring-offset-black' : ''} ${key ? 'cursor-pointer hover:scale-[1.02]' : 'cursor-default'}`}
    >
      <p className="text-[11px] font-semibold opacity-80">{label}</p>
      <p className="text-2xl font-bold font-mono mt-0.5">{value}</p>
    </button>
  );

  const tabLabel: Record<ListTab, string> = {
    new: ar ? 'طلبة جدد' : 'Nouveaux',
    existing: ar ? 'مسجلون مسبقاً' : 'Déjà inscrits',
    probable: ar ? 'تكرار محتمل (NIN)' : 'Doublons probables (NIN)',
    infile: ar ? 'مكرر في الملف' : 'Répétés dans le fichier',
    errors: ar ? 'أخطاء' : 'Erreurs',
  };

  return (
    <div className="space-y-6">
      {/* Explanation */}
      <div className="p-4 sm:p-5 rounded-3xl bg-[#007AFF]/5 dark:bg-[#0A84FF]/10 border border-[#007AFF]/20 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#007AFF]/15 text-[#007AFF] flex items-center justify-center shrink-0">
          <UserPlus className="w-5 h-5" />
        </div>
        <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
          <p className="font-bold text-sm text-slate-900 dark:text-white">
            {ar ? 'الإضافة التكميلية للطلبة' : 'Ajout complémentaire d’étudiants'}
          </p>
          <p>
            {ar
              ? 'ارفع ملفاً يضم الطلبة المنسيين في الرفع الأول (أو القائمة الكاملة). يتم أولاً تحليل الملف دون أي تسجيل، ثم تُضاف فقط الحالات الجديدة. الطلبة المسجلون مسبقاً لا يتم تعديلهم أبداً.'
              : 'Téléversez un fichier contenant les étudiants oubliés lors du premier import (ou la liste complète). Le fichier est d’abord analysé sans rien enregistrer, puis seuls les nouveaux étudiants sont ajoutés. Les étudiants déjà inscrits ne sont jamais modifiés.'}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {ar
              ? 'كشف التكرار: نفس رقم التسجيل والطور، أو نفس الرقم التعريفي الوطني (NIN)، أو سطر مكرر داخل الملف.'
              : 'Détection des doublons : même matricule et même cycle, même NIN, ou ligne répétée dans le fichier.'}
          </p>
        </div>
      </div>

      {/* Level + file */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 space-y-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              {ar ? 'طور التخرج' : 'Cycle de Diplôme'}
            </label>
            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
              {(['ALL', 'L3', 'M2'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    setLevel(lvl);
                    setPreview(null);
                    setCommitted(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                    level === lvl
                      ? 'bg-white dark:bg-black/60 text-[#007AFF] dark:text-[#0A84FF] shadow-xs font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {lvl === 'ALL' ? (ar ? 'جميع الأطوار' : 'Tous cycles') : lvl}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            pickFile(e.dataTransfer.files?.[0]);
          }}
          onClick={() => inputRef.current?.click()}
          className={`border-2 border-dashed rounded-3xl p-8 text-center cursor-pointer transition-all ${
            isDragging
              ? 'border-[#007AFF] bg-[#007AFF]/5'
              : file
              ? 'border-emerald-500/60 bg-emerald-500/5'
              : 'border-slate-300 dark:border-slate-800 hover:border-[#007AFF]/50'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx, .xls"
            className="hidden"
            onChange={(e) => pickFile(e.target.files?.[0])}
          />
          <div className="flex flex-col items-center gap-2">
            {file ? <FileSpreadsheet className="w-8 h-8 text-emerald-600" /> : <UploadCloud className="w-8 h-8 text-[#007AFF]" />}
            {file ? (
              <p className="text-sm font-bold font-mono break-all">
                {file.name}{' '}
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">
                  {formatBytes(file.size)}
                </span>
              </p>
            ) : (
              <p className="text-sm font-semibold">
                {ar ? 'اسحب ملف Excel التكميلي أو انقر للاختيار' : 'Glissez le fichier Excel complémentaire ou cliquez pour choisir'}
              </p>
            )}
            <p className="text-[11px] text-slate-500">
              {ar ? 'نفس تنسيق أعمدة الملف الوطني' : 'Même format de colonnes que la liste nationale'}
            </p>
          </div>
        </div>

        {file && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={reset}
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-slate-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <X className="w-4 h-4" />
              {ar ? 'إلغاء' : 'Annuler'}
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAnalyse}
                disabled={Boolean(busy)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold active:scale-95 disabled:opacity-50"
              >
                {busy === 'analyse' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanSearch className="w-4 h-4" />}
                {ar ? '1. تحليل الملف' : '1. Analyser le fichier'}
              </button>
              <button
                type="button"
                onClick={handleCommit}
                disabled={Boolean(busy) || !preview || preview.mode !== 'PREVIEW' || preview.newCount === 0}
                title={!preview ? (ar ? 'قم بالتحليل أولاً' : 'Analysez d’abord le fichier') : undefined}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#34C759] hover:bg-[#2DB14F] text-white text-xs font-semibold shadow-md active:scale-95 disabled:opacity-40"
              >
                {busy === 'commit' ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                {preview && preview.mode === 'PREVIEW'
                  ? ar
                    ? `2. إضافة ${preview.newCount} طالب جديد`
                    : `2. Ajouter les ${preview.newCount} nouveaux étudiants`
                  : ar
                  ? '2. إضافة الطلبة الجدد'
                  : '2. Ajouter les nouveaux étudiants'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Results */}
      {preview && (
        <section className="p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 space-y-4 animate-fadeIn">
          {committed ? (
            <div className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-5 h-5" />
              {ar
                ? `تمت إضافة ${committed.insertedCount} طالب جديد. لم يتم تعديل أي طالب مسجل مسبقاً.`
                : `${committed.insertedCount} nouvel(s) étudiant(s) ajouté(s). Aucun étudiant existant n’a été modifié.`}
            </div>
          ) : (
            <div className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs font-medium text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {ar
                ? 'هذا تحليل فقط: لم يتم تسجيل أي شيء بعد. راجع القوائم ثم اضغط على "إضافة".'
                : 'Ceci est une analyse : rien n’a encore été enregistré. Vérifiez les listes puis cliquez sur « Ajouter ».'}
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            {metric(ar ? 'الأسطر المقروءة' : 'Lignes lues', preview.totalRows, 'bg-slate-50 dark:bg-zinc-950 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white')}
            {metric(
              committed ? (ar ? 'تمت إضافتهم' : 'Ajoutés') : ar ? 'طلبة جدد' : 'Nouveaux',
              committed ? committed.insertedCount : preview.newCount,
              'bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-300',
              'new',
            )}
            {metric(ar ? 'مسجلون مسبقاً' : 'Déjà inscrits', preview.alreadyExistingCount, 'bg-blue-500/10 border-blue-500/25 text-[#007AFF] dark:text-[#0A84FF]', 'existing')}
            {metric(ar ? 'تكرار محتمل' : 'Doublons (NIN)', preview.probableDuplicateCount, 'bg-amber-500/10 border-amber-500/25 text-amber-700 dark:text-amber-300', 'probable')}
            {metric(ar ? 'مكرر في الملف' : 'Répétés fichier', preview.duplicateInFileCount, 'bg-purple-500/10 border-purple-500/25 text-purple-700 dark:text-purple-300', 'infile')}
            {metric(ar ? 'أخطاء' : 'Erreurs', preview.errorCount, 'bg-red-500/10 border-red-500/25 text-red-600 dark:text-red-400', 'errors')}
          </div>

          {/* List */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold flex items-center gap-2">
                {tab === 'new' ? <UserPlus className="w-4 h-4 text-emerald-600" /> : <SkipForward className="w-4 h-4 text-slate-500" />}
                {tabLabel[tab]} ({(lists[tab] as any[]).length})
              </h3>
              <div className="flex items-center gap-2">
                <div className="relative w-56">
                  <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={ar ? 'بحث…' : 'Filtrer…'}
                    className="w-full h-8 ps-8 pe-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-1 focus:ring-[#007AFF]"
                  />
                </div>
                <button
                  type="button"
                  onClick={copyList}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                >
                  <CopyIcon className="w-3.5 h-3.5" />
                  {ar ? 'نسخ' : 'Copier'}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-zinc-800/40 max-h-[460px] overflow-y-auto">
              <table className="w-full text-start text-xs">
                <thead className="sticky top-0 bg-slate-100 dark:bg-zinc-950 text-slate-600 dark:text-slate-400 font-semibold">
                  <tr>
                    <th className="py-2 px-3 text-start w-14">{ar ? 'السطر' : 'Ligne'}</th>
                    <th className="py-2 px-3 text-start">{ar ? 'رقم التسجيل' : 'Matricule'}</th>
                    {tab !== 'errors' && <th className="py-2 px-3 text-start">{ar ? 'الاسم' : 'Nom & Prénom'}</th>}
                    {tab !== 'errors' && <th className="py-2 px-3 text-center">{ar ? 'الطور' : 'Cycle'}</th>}
                    <th className="py-2 px-3 text-start">{ar ? 'المركز' : 'Centre'}</th>
                    {tab !== 'new' && <th className="py-2 px-3 text-start">{ar ? 'التفاصيل' : 'Détail'}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/40">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        {ar ? 'لا توجد أسطر' : 'Aucune ligne'}
                      </td>
                    </tr>
                  ) : (
                    (filtered as any[]).slice(0, 500).map((r, i) => (
                      <tr key={`${r.row}-${i}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2 px-3 font-mono text-slate-500">{r.row}</td>
                        <td className="py-2 px-3 font-mono font-semibold">{r.matricule || '—'}</td>
                        {tab !== 'errors' && (
                          <td className="py-2 px-3">
                            <div className="font-medium">{`${r.lastNameFr || ''} ${r.firstNameFr || ''}`.trim() || '—'}</div>
                            <div className="text-[10px] text-slate-500 font-arabic">{`${r.lastNameAr || ''} ${r.firstNameAr || ''}`.trim()}</div>
                          </td>
                        )}
                        {tab !== 'errors' && <td className="py-2 px-3 text-center font-semibold">{r.level}</td>}
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{r.center || '—'}</td>
                        {tab !== 'new' && (
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                            {r.reason}
                            {r.existing && (
                              <span className="block text-[10px] text-slate-500 mt-0.5">
                                {ar ? 'المسجل : ' : 'Inscrit : '}
                                {r.existing.lastNameFr} {r.existing.firstNameFr} · {r.existing.matricule} · {r.existing.level} · {r.existing.center}
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {filtered.length > 500 && (
              <p className="text-[11px] text-slate-400 text-center">
                {ar ? `عرض أول 500 من ${filtered.length}` : `Affichage des 500 premières lignes sur ${filtered.length}`}
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

export default SupplementaryImportPanel;
