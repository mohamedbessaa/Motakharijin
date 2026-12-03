'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Globe2,
  Search,
  Loader2,
  Plus,
  Trash2,
  FileText,
  ChevronLeft,
  ChevronRight,
  Flag,
  UserCheck,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n';
import { useAuth } from '@/providers/auth-provider';
import {
  fetchWithAuth,
  fetchAcademicYears,
  fetchCenters,
  setStudentsForeignStatus,
  fetchForeignDocumentTypes,
  createForeignDocumentType,
  updateForeignDocumentType,
  deleteForeignDocumentType,
} from '@/lib/api';
import { AcademicYearSummary, Center, DocumentType, Role, Student } from '@/lib/types';
import { Sidebar, getAuditorNavItems, getAdminNavItems } from '@/components/layout/sidebar';
import { DynamicIslandToast, ToastMessage } from '@/components/DynamicIslandToast';
import { ProfileModal } from '@/components/ProfileModal';
import { IOSSegmentedControl } from '@/components/IOSSegmentedControl';
import { LevelBadge, ValidationBadge } from '@/components/IOSBadge';

const ALLOWED_ROLES: string[] = [Role.CENTRAL_ADMIN, Role.CENTRAL_AUDITOR, Role.SUB_AUDITOR];
const PAGE_SIZE = 30;

type NationalityFilter = 'ALL' | 'FOREIGN' | 'ALGERIAN';

export default function ForeignStudentsPage() {
  const router = useRouter();
  const { lang, t, isRtl, dir } = useLanguage();
  const { user, logout } = useAuth();
  const ar = lang === 'ar';

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // Context
  const [currentYear, setCurrentYear] = useState<AcademicYearSummary | null>(null);
  const [academicYears, setAcademicYears] = useState<AcademicYearSummary[]>([]);
  const [centers, setCenters] = useState<Center[]>([]);

  // Students search
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [nationality, setNationality] = useState<NationalityFilter>('ALL');
  const [levelFilter, setLevelFilter] = useState<'ALL' | 'L3' | 'M2'>('ALL');
  const [centerFilter, setCenterFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [students, setStudents] = useState<Student[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [isApplying, setIsApplying] = useState(false);

  // Foreign-only documents
  const [foreignDocs, setForeignDocs] = useState<DocumentType[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [newNameFr, setNewNameFr] = useState('');
  const [newNameAr, setNewNameAr] = useState('');
  const [newL3, setNewL3] = useState(true);
  const [newM2, setNewM2] = useState(true);
  const [docBusyId, setDocBusyId] = useState<number | 'new' | null>(null);

  const isArchived = Boolean(currentYear && (!currentYear.isCurrent || (currentYear as any).status === 'ARCHIVED'));

  // RBAC
  useEffect(() => {
    if (user && !ALLOWED_ROLES.includes(user.role)) {
      router.replace('/');
    }
  }, [user, router]);

  // Bootstrap: years, centers, foreign documents
  useEffect(() => {
    if (!user || !ALLOWED_ROLES.includes(user.role)) return;
    fetchAcademicYears()
      .then((years) => {
        setAcademicYears(years);
        setCurrentYear(years.find((y) => y.isCurrent) || years[0] || null);
      })
      .catch(() => {});
    fetchCenters()
      .then((all) => {
        // Sub-auditors only see the centers of their assigned scope
        if (user.role === Role.SUB_AUDITOR) {
          const ids = new Set((user.auditorScopes || []).map((s) => s.centerId));
          setCenters(all.filter((c) => ids.has(c.id)));
        } else {
          setCenters(all);
        }
      })
      .catch(() => {});
  }, [user]);

  const loadForeignDocs = useCallback(async () => {
    setDocsLoading(true);
    try {
      setForeignDocs(await fetchForeignDocumentTypes());
    } catch (err: any) {
      setToast({ id: String(Date.now()), title: 'Erreur', message: err.message, type: 'error' });
    } finally {
      setDocsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user && ALLOWED_ROLES.includes(user.role)) loadForeignDocs();
  }, [user, loadForeignDocs]);

  // Debounced search
  useEffect(() => {
    const h = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(h);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, nationality, levelFilter, centerFilter]);

  const loadStudents = useCallback(async () => {
    if (!currentYear) return;
    setLoading(true);
    try {
      const p = new URLSearchParams();
      p.set('academicYearId', String(currentYear.id));
      p.set('skip', String((page - 1) * PAGE_SIZE));
      p.set('take', String(PAGE_SIZE));
      if (debouncedSearch) p.set('search', debouncedSearch);
      if (nationality !== 'ALL') p.set('nationality', nationality);
      if (levelFilter !== 'ALL') p.set('level', levelFilter);
      if (centerFilter !== 'ALL') p.set('centerId', centerFilter);
      const res = await fetchWithAuth(`/students?${p.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Erreur de chargement');
      setStudents(data.students || []);
      setTotal(data.total || 0);
    } catch (err: any) {
      setToast({ id: String(Date.now()), title: 'Erreur', message: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [currentYear, page, debouncedSearch, nationality, levelFilter, centerFilter]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  // Selection helpers
  const pageIds = students.map((s) => s.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const toggleOne = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const togglePage = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allPageSelected) pageIds.forEach((id) => next.delete(id));
      else pageIds.forEach((id) => next.add(id));
      return next;
    });

  const activeForeignDocs = useMemo(() => foreignDocs.filter((d) => d.isActive !== false), [foreignDocs]);

  const applyNationality = async (isForeign: boolean) => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;

    // Warn when validated dossiers may lose their validation (new mandatory pieces)
    const validatedSelected = students.filter((s) => selected.has(s.id) && s.validationStatus === 'VALIDATED').length;
    if (isForeign && validatedSelected > 0 && activeForeignDocs.length > 0) {
      const ok = window.confirm(
        ar
          ? `${validatedSelected} ملف(ات) مصادق عليها ضمن الاختيار. إذا كانت الوثائق الخاصة بالأجانب ناقصة، ستصبح هذه الملفات غير مكتملة وتفقد المصادقة. هل تريد المتابعة؟`
          : `${validatedSelected} dossier(s) validé(s) dans la sélection. Si les pièces obligatoires pour étudiants étrangers manquent, ces dossiers redeviendront incomplets et perdront leur validation. Continuer ?`,
      );
      if (!ok) return;
    }

    setIsApplying(true);
    try {
      const r = await setStudentsForeignStatus(ids, isForeign);
      const failed = r.results.filter((x) => x.error);
      setToast({
        id: String(Date.now()),
        title: isForeign
          ? ar ? 'تم التصنيف كطلبة أجانب' : 'Marqués comme étrangers'
          : ar ? 'تم التصنيف كطلبة جزائريين' : 'Marqués comme algériens',
        message:
          (ar
            ? `${r.updatedCount} طالب(ة) محدث، ${r.statusChangedCount} حالة ملف تغيرت`
            : `${r.updatedCount} étudiant(s) mis à jour, ${r.statusChangedCount} statut(s) de dossier modifié(s)`) +
          (failed.length ? ` — ${failed.length} ${ar ? 'خطأ' : 'erreur(s)'} : ${failed[0].error}` : ''),
        type: failed.length ? 'warning' : 'success',
      });
      setSelected(new Set());
      await loadStudents();
    } catch (err: any) {
      setToast({ id: String(Date.now()), title: 'Erreur', message: err.message, type: 'error' });
    } finally {
      setIsApplying(false);
    }
  };

  const recomputeToast = (title: string, r: { recomputedStudents?: number; statusChangedCount?: number }) =>
    setToast({
      id: String(Date.now()),
      title,
      message: ar
        ? `${r.recomputedStudents ?? 0} ملف طالب أجنبي أعيد حسابه، ${r.statusChangedCount ?? 0} حالة تغيرت`
        : `${r.recomputedStudents ?? 0} dossier(s) étranger(s) recalculé(s), ${r.statusChangedCount ?? 0} statut(s) modifié(s)`,
      type: 'success',
    });

  const handleCreateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNameFr.trim() || !newNameAr.trim()) return;
    if (!newL3 && !newM2) {
      setToast({
        id: String(Date.now()),
        title: ar ? 'الطور مطلوب' : 'Cycle requis',
        message: ar ? 'اختر L3 أو M2 على الأقل.' : 'Cochez au moins L3 ou M2.',
        type: 'warning',
      });
      return;
    }
    setDocBusyId('new');
    try {
      const r = await createForeignDocumentType({
        nameFr: newNameFr.trim(),
        nameAr: newNameAr.trim(),
        isMandatoryForL3: newL3,
        isMandatoryForM2: newM2,
      });
      setNewNameFr('');
      setNewNameAr('');
      recomputeToast(ar ? 'تمت إضافة الوثيقة' : 'Document ajouté', r);
      await Promise.all([loadForeignDocs(), loadStudents()]);
    } catch (err: any) {
      setToast({ id: String(Date.now()), title: 'Erreur', message: err.message, type: 'error' });
    } finally {
      setDocBusyId(null);
    }
  };

  const handleToggleDoc = async (
    doc: DocumentType,
    patch: { isMandatoryForL3?: boolean; isMandatoryForM2?: boolean; isActive?: boolean },
  ) => {
    setDocBusyId(doc.id);
    try {
      const r = await updateForeignDocumentType(doc.id, patch);
      recomputeToast(ar ? 'تم تحديث الوثيقة' : 'Document mis à jour', r);
      await Promise.all([loadForeignDocs(), loadStudents()]);
    } catch (err: any) {
      setToast({ id: String(Date.now()), title: 'Erreur', message: err.message, type: 'error' });
    } finally {
      setDocBusyId(null);
    }
  };

  const handleDeleteDoc = async (doc: DocumentType) => {
    const ok = window.confirm(
      ar ? `حذف الوثيقة "${doc.nameAr || doc.nameFr}" ؟` : `Supprimer le document « ${doc.nameFr} » ?`,
    );
    if (!ok) return;
    setDocBusyId(doc.id);
    try {
      const r = await deleteForeignDocumentType(doc.id);
      recomputeToast(ar ? 'تم حذف الوثيقة' : 'Document supprimé', r);
      await Promise.all([loadForeignDocs(), loadStudents()]);
    } catch (err: any) {
      setToast({ id: String(Date.now()), title: 'Erreur', message: err.message, type: 'error' });
    } finally {
      setDocBusyId(null);
    }
  };

  if (!user || !ALLOWED_ROLES.includes(user.role)) return null;

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const selectedCount = selected.size;

  return (
    <div
      className="min-h-screen bg-slate-50 dark:bg-[#000000] text-slate-900 dark:text-white flex flex-col md:flex-row transition-all duration-300"
      dir={dir}
    >
      <DynamicIslandToast toast={toast} onDismiss={() => setToast(null)} />

      <Sidebar
        title={
          user.role === Role.CENTRAL_ADMIN
            ? ar ? 'الإدارة المركزية SDED' : 'Administration Centrale SDED'
            : ar ? 'التدقيق المركزي SDED' : 'Audit Central SDED'
        }
        subtitle={ar ? 'جامعة التكوين المتواصل' : 'Université de la Formation Continue'}
        user={user}
        userRoleLabel={
          user.role === Role.CENTRAL_ADMIN
            ? ar ? 'المسؤول المركزي SDED' : 'Administrateur Central SDED'
            : user.role === Role.SUB_AUDITOR
            ? ar ? `مدقق منتدب (${user.auditorScopes?.length || 0} مراكز)` : `Sous-Auditeur (${user.auditorScopes?.length || 0} périmètres)`
            : ar ? 'مدقق مركزي SDED' : 'Auditeur Central SDED'
        }
        activeYearLabel={currentYear?.label || ''}
        academicYears={academicYears}
        selectedAcademicYearId={currentYear?.id ?? null}
        onSelectAcademicYear={(year) => {
          setCurrentYear(year);
          setSelected(new Set());
        }}
        navItems={
          // The admin keeps his own console menu; auditors / sub-auditors get the audit menu
          user.role === Role.CENTRAL_ADMIN
            ? getAdminNavItems('foreign', t, lang)
            : getAuditorNavItems('foreign', t, lang, {
                canManageSubAuditors: user.role === Role.CENTRAL_AUDITOR,
                isSubAuditor: user.role === Role.SUB_AUDITOR,
                isAdmin: false,
              })
        }
        onLogout={() => logout()}
        onOpenProfile={() => setIsProfileOpen(true)}
      />

      <main className="flex-1 min-w-0 flex flex-col h-screen overflow-y-auto">
        <div className="p-4 sm:p-6 space-y-4 max-w-7xl w-full mx-auto">
          {/* Header */}
          <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-zinc-800/40">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center border border-sky-500/20 shrink-0">
              <Globe2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">{ar ? 'الطلبة الأجانب' : 'Étudiants étrangers'}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ar
                  ? 'تصنيف الطلبة الأجانب وتحديد الوثائق الإلزامية الخاصة بهم'
                  : 'Identifier les étudiants étrangers et définir les pièces obligatoires qui leur sont propres'}
              </p>
            </div>
          </div>

          {isArchived && (
            <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
              {ar
                ? 'هذا الموسم مؤرشف: لا يمكن تعديل تصنيف الطلبة.'
                : 'Campagne archivée : la nationalité des étudiants ne peut plus être modifiée.'}
            </div>
          )}

          {/* ============================== FOREIGN-ONLY DOCUMENTS ============================== */}
          <section className="rounded-2xl bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800/40 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <FileText className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  {ar ? 'الوثائق الإلزامية للطلبة الأجانب' : 'Pièces obligatoires pour étudiants étrangers'}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {ar
                    ? 'تضاف إلى الوثائق العادية، وتُطلب فقط من الطلبة المصنفين كأجانب. الاستثناءات حسب التخصص تُدار من إعدادات الوثائق.'
                    : 'S’ajoutent aux pièces habituelles et ne sont exigées que des étudiants marqués étrangers. Les exceptions par spécialité se gèrent dans la configuration des documents (administration).'}
                </p>
              </div>
              {docsLoading && <Loader2 className="w-4 h-4 animate-spin text-sky-600" />}
            </div>

            {foreignDocs.length === 0 && !docsLoading ? (
              <p className="text-xs text-slate-400 py-2">
                {ar ? 'لا توجد وثائق خاصة بالأجانب بعد.' : 'Aucune pièce spécifique aux étrangers pour le moment.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-zinc-800 rounded-xl border border-slate-200 dark:border-zinc-800 overflow-hidden">
                {foreignDocs.map((doc) => {
                  const busy = docBusyId === doc.id;
                  const chip = (on: boolean, label: string, onClick: () => void, color: string) => (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onClick}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                        on ? color : 'border-slate-200 dark:border-zinc-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {label}
                    </button>
                  );
                  return (
                    <div
                      key={doc.id}
                      className={`flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-xs ${doc.isActive === false ? 'opacity-60' : ''}`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{ar ? doc.nameAr || doc.nameFr : doc.nameFr}</p>
                        <p className={`text-[11px] text-slate-500 dark:text-slate-400 truncate ${ar ? '' : 'font-arabic'}`}>
                          {ar ? doc.nameFr : doc.nameAr} · <span className="font-mono">{doc.code}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {busy && <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600" />}
                        {chip(doc.isMandatoryForL3, 'L3', () => handleToggleDoc(doc, { isMandatoryForL3: !doc.isMandatoryForL3 }), 'bg-[#007AFF] text-white border-[#007AFF]')}
                        {chip(doc.isMandatoryForM2, 'M2', () => handleToggleDoc(doc, { isMandatoryForM2: !doc.isMandatoryForM2 }), 'bg-[#5856D6] text-white border-[#5856D6]')}
                        {chip(
                          doc.isActive !== false,
                          doc.isActive !== false ? (ar ? 'مفعلة' : 'Active') : (ar ? 'معطلة' : 'Inactive'),
                          () => handleToggleDoc(doc, { isActive: doc.isActive === false }),
                          'bg-[#34C759] text-white border-[#34C759]',
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteDoc(doc)}
                          title={ar ? 'حذف' : 'Supprimer'}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#FF3B30] hover:bg-[#FF3B30]/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Add a foreign-only document */}
            <form onSubmit={handleCreateDoc} className="flex flex-wrap items-center gap-2">
              <input
                value={newNameFr}
                onChange={(e) => setNewNameFr(e.target.value)}
                placeholder={ar ? 'التسمية بالفرنسية (مثال: Passeport)' : 'Intitulé français (ex : Passeport)'}
                maxLength={150}
                className="h-8 flex-1 min-w-[180px] px-3 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              <input
                value={newNameAr}
                onChange={(e) => setNewNameAr(e.target.value)}
                placeholder="التسمية بالعربية (مثال: جواز السفر)"
                dir="rtl"
                maxLength={150}
                className="h-8 flex-1 min-w-[180px] px-3 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs font-arabic focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              <label className="flex items-center gap-1 text-xs font-semibold">
                <input type="checkbox" checked={newL3} onChange={(e) => setNewL3(e.target.checked)} /> L3
              </label>
              <label className="flex items-center gap-1 text-xs font-semibold">
                <input type="checkbox" checked={newM2} onChange={(e) => setNewM2(e.target.checked)} /> M2
              </label>
              <button
                type="submit"
                disabled={docBusyId === 'new' || !newNameFr.trim() || !newNameAr.trim()}
                className="h-8 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"
              >
                {docBusyId === 'new' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                {ar ? 'إضافة الوثيقة' : 'Ajouter la pièce'}
              </button>
            </form>
          </section>

          {/* ============================== STUDENTS ============================== */}
          <section className="rounded-2xl bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800/40 overflow-hidden flex flex-col">
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2 p-3 border-b border-slate-200 dark:border-zinc-800/40">
              <div className="relative w-64 max-w-full">
                <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={ar ? 'بحث: رقم التسجيل، الاسم، رقم البكالوريا…' : 'Rechercher : matricule, nom, mat. bac…'}
                  className="w-full h-8 ps-9 pe-3 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                />
              </div>
              <IOSSegmentedControl
                size="sm"
                options={[
                  { value: 'ALL', label: ar ? 'الكل' : 'Tous' },
                  { value: 'FOREIGN', label: ar ? 'أجانب' : 'Étrangers' },
                  { value: 'ALGERIAN', label: ar ? 'جزائريون' : 'Algériens' },
                ]}
                value={nationality}
                onChange={(v) => setNationality(v as NationalityFilter)}
              />
              <IOSSegmentedControl
                size="sm"
                options={[
                  { value: 'ALL', label: ar ? 'كل الأطوار' : 'Tous cycles' },
                  { value: 'L3', label: 'L3' },
                  { value: 'M2', label: 'M2' },
                ]}
                value={levelFilter}
                onChange={(v) => setLevelFilter(v as 'ALL' | 'L3' | 'M2')}
              />
              <select
                value={centerFilter}
                onChange={(e) => setCenterFilter(e.target.value)}
                className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs font-medium max-w-[220px]"
              >
                <option value="ALL">{ar ? 'جميع المراكز' : 'Tous les centres'}</option>
                {centers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {ar ? c.nameAr || c.nameFr : c.nameFr || c.nameAr}
                  </option>
                ))}
              </select>
              <span className="ms-auto text-xs font-semibold px-3 py-1 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300">
                {total} {ar ? 'طالب' : 'étudiant(s)'}
              </span>
            </div>

            {/* Bulk action bar */}
            <div
              className={`flex flex-wrap items-center gap-2 px-3 py-2 border-b border-slate-200 dark:border-zinc-800/40 text-xs ${
                selectedCount > 0 ? 'bg-sky-500/5' : ''
              }`}
            >
              <span className="font-semibold">
                {selectedCount > 0
                  ? ar ? `${selectedCount} طالب محدد` : `${selectedCount} sélectionné(s)`
                  : ar ? 'حدد طلبة لتغيير تصنيفهم' : 'Sélectionnez des étudiants pour changer leur nationalité'}
              </span>
              {selectedCount > 0 && (
                <button type="button" onClick={() => setSelected(new Set())} className="text-slate-500 underline">
                  {ar ? 'إلغاء التحديد' : 'Tout désélectionner'}
                </button>
              )}
              <div className="ms-auto flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectedCount === 0 || isApplying || isArchived}
                  onClick={() => applyNationality(true)}
                  className="h-8 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold flex items-center gap-1.5 disabled:opacity-40"
                >
                  {isApplying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe2 className="w-3.5 h-3.5" />}
                  {ar ? 'تصنيف كأجانب' : 'Marquer étranger'}
                </button>
                <button
                  type="button"
                  disabled={selectedCount === 0 || isApplying || isArchived}
                  onClick={() => applyNationality(false)}
                  className="h-8 px-3 rounded-xl bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 font-semibold flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Flag className="w-3.5 h-3.5" />
                  {ar ? 'تصنيف كجزائريين' : 'Marquer algérien'}
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider">
                    <th className="px-3 py-2 w-8">
                      <input type="checkbox" checked={allPageSelected} onChange={togglePage} aria-label="select page" />
                    </th>
                    <th className="px-3 py-2 text-start">{t('colMatricule')}</th>
                    <th className="px-3 py-2 text-start">{t('colStudentName')}</th>
                    <th className="px-3 py-2 text-start">{t('colCenter')}</th>
                    <th className="px-3 py-2 text-center">{ar ? 'الطور' : 'Cycle'}</th>
                    <th className="px-3 py-2 text-center">{ar ? 'الجنسية' : 'Nationalité'}</th>
                    <th className="px-3 py-2 text-center">{ar ? 'اكتمال' : 'Compl.'}</th>
                    <th className="px-3 py-2 text-start">{t('colValidation')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/40">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center">
                        <Loader2 className="w-5 h-5 animate-spin text-sky-600 mx-auto" />
                      </td>
                    </tr>
                  ) : students.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        {ar ? 'لا يوجد طلبة مطابقون' : 'Aucun étudiant ne correspond'}
                      </td>
                    </tr>
                  ) : (
                    students.map((st) => {
                      const isSel = selected.has(st.id);
                      return (
                        <tr
                          key={st.id}
                          onClick={() => toggleOne(st.id)}
                          className={`cursor-pointer transition-colors ${isSel ? 'bg-sky-500/10' : 'hover:bg-slate-50 dark:hover:bg-zinc-900/40'}`}
                        >
                          <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                            <input type="checkbox" checked={isSel} onChange={() => toggleOne(st.id)} />
                          </td>
                          <td className="px-3 py-2 font-mono font-medium whitespace-nowrap">{st.matricule}</td>
                          <td className="px-3 py-2">
                            <div className="font-semibold">
                              {isRtl ? `${st.lastNameAr || st.lastNameFr} ${st.firstNameAr || st.firstNameFr}` : `${st.lastNameFr} ${st.firstNameFr}`}
                            </div>
                            <div className={`text-[10px] text-slate-500 ${isRtl ? '' : 'font-arabic'}`}>
                              {isRtl ? `${st.lastNameFr} ${st.firstNameFr}` : `${st.lastNameAr} ${st.firstNameAr}`}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-slate-600 dark:text-slate-300 max-w-[200px] truncate">
                            {st.center ? (isRtl ? st.center.nameAr || st.center.nameFr : st.center.nameFr || st.center.nameAr) : '—'}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <LevelBadge level={st.level} size="sm" />
                          </td>
                          <td className="px-3 py-2 text-center">
                            {st.isForeign ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                                <Globe2 className="w-3 h-3" />
                                {ar ? 'أجنبي' : 'Étranger'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-slate-300">
                                <UserCheck className="w-3 h-3" />
                                {ar ? 'جزائري' : 'Algérien'}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <span
                              title={st.completenessStatus}
                              className={`inline-block w-2.5 h-2.5 rounded-full ${
                                st.completenessStatus === 'GREEN'
                                  ? 'bg-[#34C759]'
                                  : st.completenessStatus === 'GREY'
                                  ? 'bg-slate-400'
                                  : 'bg-[#FF3B30]'
                              }`}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <ValidationBadge status={st.validationStatus} size="sm" short />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between px-3 py-2 border-t border-slate-200 dark:border-zinc-800/40 text-xs text-slate-500">
              <span>
                {ar ? `صفحة ${page} من ${totalPages}` : `Page ${page} / ${totalPages}`}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-zinc-800 disabled:opacity-30"
                >
                  <ChevronLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-zinc-800 disabled:opacity-30"
                >
                  <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>

      <ProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
    </div>
  );
}
