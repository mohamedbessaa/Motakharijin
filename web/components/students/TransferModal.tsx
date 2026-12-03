'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeftRight,
  Building2,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Check,
  ChevronDown,
  Search,
  Info,
  GraduationCap,
} from 'lucide-react';
import { Student, Center, User, Transfer, Role } from '@/lib/types';
import { useLanguage } from '@/lib/i18n';
import { fetchCenters, initiateTransfer } from '@/lib/api';

export interface TransferModalProps {
  isOpen: boolean;
  student: Student | null;
  currentUser?: User | null;
  onClose: () => void;
  onSuccess: (transfer: Transfer) => void;
}

export function TransferModal({
  isOpen,
  student,
  currentUser,
  onClose,
  onSuccess,
}: TransferModalProps) {
  const { lang, isRtl, dir } = useLanguage();

  const [centers, setCenters] = useState<Center[]>([]);
  const [selectedCenterId, setSelectedCenterId] = useState<number | ''>('');
  const [isCenterDropdownOpen, setIsCenterDropdownOpen] = useState(false);
  const [centerSearch, setCenterSearch] = useState('');
  const [reason, setReason] = useState('');
  const [isLoadingCenters, setIsLoadingCenters] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const centerDropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Load active centers when modal opens
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setIsLoadingCenters(true);
    setError(null);
    setSelectedCenterId('');
    setIsCenterDropdownOpen(false);
    setCenterSearch('');
    setReason('');

    fetchCenters(false)
      .then((data) => {
        if (isMounted) {
          // Exclude student's current center
          const filtered = data.filter(
            (c) => c.isActive && c.id !== student?.centerId
          );
          setCenters(filtered);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(
            err.message ||
              (lang === 'ar'
                ? 'تعذر تحميل قائمة المراكز الجامعية.'
                : 'Impossible de charger la liste des centres.')
          );
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingCenters(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, student]);

  // Click outside and Escape handlers
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        centerDropdownRef.current &&
        !centerDropdownRef.current.contains(e.target as Node)
      ) {
        setIsCenterDropdownOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isCenterDropdownOpen) {
          setIsCenterDropdownOpen(false);
        } else if (!isSubmitting) {
          onClose();
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isCenterDropdownOpen, isSubmitting, onClose]);

  // Auto-focus search input when dropdown opens
  useEffect(() => {
    if (isCenterDropdownOpen) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isCenterDropdownOpen]);

  if (!isOpen || !student) return null;

  const isAuditorOrAdmin =
    currentUser?.role === Role.CENTRAL_ADMIN ||
    currentUser?.role === Role.CENTRAL_AUDITOR ||
    currentUser?.role === Role.SUB_AUDITOR;

  const studentDisplayName = isRtl
    ? `${student.lastNameAr || student.lastNameFr} ${student.firstNameAr || student.firstNameFr}`
    : `${student.lastNameFr} ${student.firstNameFr}`;

  const currentCenterName = student.center
    ? isRtl
      ? student.center.nameAr || student.center.nameFr
      : student.center.nameFr || student.center.nameAr
    : lang === 'ar'
    ? 'المركز الحالي'
    : 'Centre actuel';

  const selectedCenter = centers.find((c) => c.id === selectedCenterId);

  const filteredCenters = centers.filter((c) => {
    if (!centerSearch.trim()) return true;
    const q = centerSearch.toLowerCase().trim();
    return (
      c.code.toLowerCase().includes(q) ||
      (c.nameFr && c.nameFr.toLowerCase().includes(q)) ||
      (c.nameAr && c.nameAr.toLowerCase().includes(q))
    );
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCenterId) {
      setError(
        lang === 'ar'
          ? 'يرجى اختيار مركز الاستقبال الوجهة.'
          : 'Veuillez sélectionner un centre de destination.'
      );
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const transfer = await initiateTransfer({
        studentId: student.id,
        toCenterId: Number(selectedCenterId),
        reason: reason.trim() || undefined,
      });

      onSuccess(transfer);
      onClose();
    } catch (err: any) {
      setError(
        err.message ||
          (lang === 'ar'
            ? 'حدث خطأ أثناء تسجيل طلب التحويل.'
            : "Une erreur est survenue lors de l'enregistrement du transfert.")
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-md transition-opacity animate-fadeIn"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
      />

      {/* Cupertino Dialog Card */}
      <div
        dir={dir}
        className="relative z-10 w-full max-w-lg bg-white dark:bg-black rounded-3xl border border-slate-200 dark:border-zinc-800 shadow-2xl p-6 space-y-5 animate-scaleUp text-start overflow-visible"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0 border border-purple-500/20">
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-tight">
                {lang === 'ar'
                  ? 'التحويل المباشر للطالب'
                  : "Transfert Direct d'Étudiant"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'إعادة توجيه ملف الطالب فورياً نحو مركز جامعي آخر'
                  : 'Réaffectation immédiate du dossier étudiant vers un autre centre'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            title={lang === 'ar' ? 'إغلاق' : 'Fermer'}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Student Summary Card */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {studentDisplayName}
            </span>
            <span className="font-mono text-xs px-2 py-0.5 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 font-medium">
              {student.matricule}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <GraduationCap className="w-3.5 h-3.5 text-slate-400" />
              <span>{student.level} — {student.specialty}</span>
            </span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
              <Building2 className="w-3.5 h-3.5 text-slate-400" />
              <span>{currentCenterName}</span>
            </span>
          </div>
        </div>

        {/* Workflow Info Banner */}
        <div className="p-3 rounded-2xl border text-xs flex items-start gap-2.5 bg-emerald-500/10 border-emerald-500/20 text-emerald-800 dark:text-emerald-300">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {lang === 'ar'
              ? 'يتم تحويل الطالب فورياً إلى المركز المستقبل دون الحاجة لانتظار موافقة التدقيق. يتم تقييد العملية بالكامل في السجل لمتابعة مسار التحويل من وإلى المركز كالمعتاد.'
              : "Le transfert est directement exécuté et l'étudiant est immédiatement réaffecté au centre de destination sans validation préalable de l'audit. L'opération est archivée dans le registre pour consultation par l'audit."}
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="flex-1">{error}</span>
          </div>
        )}

        {/* Transfer Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Destination Center Dropdown */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'ar' ? 'مركز الاستقبال الوجهة *' : 'Centre de destination *'}
            </label>
            {isLoadingCenters ? (
              <div className="h-11 rounded-2xl bg-slate-100 dark:bg-white/5 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
                <span>{lang === 'ar' ? 'جارٍ تحميل المراكز...' : 'Chargement des centres...'}</span>
              </div>
            ) : (
              <div className="relative" ref={centerDropdownRef}>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setIsCenterDropdownOpen((prev) => !prev);
                    setCenterSearch('');
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border text-xs font-medium transition-all text-start cursor-pointer ${
                    isCenterDropdownOpen
                      ? 'border-purple-500 ring-2 ring-purple-500/20 bg-white dark:bg-black'
                      : 'border-slate-200 dark:border-zinc-800 bg-slate-50 hover:bg-slate-100 dark:bg-white/5 dark:hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-7 h-7 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    {selectedCenter ? (
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white truncate">
                            {isRtl
                              ? selectedCenter.nameAr || selectedCenter.nameFr
                              : selectedCenter.nameFr || selectedCenter.nameAr}
                          </span>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-300 font-bold shrink-0">
                            {selectedCenter.code}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">
                        {lang === 'ar' ? '— اختر مركز الاستقبال الوجهة —' : '— Sélectionner le centre de destination —'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {selectedCenter && !isSubmitting && (
                      <span
                        role="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedCenterId('');
                        }}
                        className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/10 transition-colors"
                        title={lang === 'ar' ? 'مسح الاختيار' : 'Effacer la sélection'}
                      >
                        <X className="w-3.5 h-3.5" />
                      </span>
                    )}
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                        isCenterDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>

                {/* Dropdown Menu Popover */}
                {isCenterDropdownOpen && (
                  <div
                    className="absolute top-full mt-1.5 inset-x-0 z-50 p-2 rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 shadow-2xl space-y-2 animate-scaleUp text-start"
                  >
                    {/* Search Field */}
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={centerSearch}
                        onChange={(e) => setCenterSearch(e.target.value)}
                        placeholder={
                          lang === 'ar'
                            ? 'بحث باسم المركز، الرمز أو الولاية...'
                            : 'Rechercher par nom, code ou wilaya...'
                        }
                        className="w-full h-8 ps-8 pe-7 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-slate-700/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-purple-500"
                      />
                      {centerSearch && (
                        <button
                          type="button"
                          onClick={() => setCenterSearch('')}
                          className="absolute end-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {/* Filtered Centers List */}
                    <div className="max-h-52 overflow-y-auto space-y-0.5 pe-1">
                      {filteredCenters.length === 0 ? (
                        <div className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                          {lang === 'ar' ? 'لا يوجد مركز يطابق هذا البحث' : 'Aucun centre correspondant'}
                        </div>
                      ) : (
                        filteredCenters.map((c) => {
                          const isSelected = c.id === selectedCenterId;
                          const centerName = isRtl
                            ? c.nameAr || c.nameFr
                            : c.nameFr || c.nameAr;

                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                setSelectedCenterId(c.id);
                                setIsCenterDropdownOpen(false);
                                setError(null);
                              }}
                              className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-xs text-start transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 font-semibold'
                                  : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-300 font-bold shrink-0">
                                  {c.code}
                                </span>
                                <span className="truncate">{centerName}</span>
                              </div>
                              {isSelected && (
                                <Check className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Reason Textarea */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {lang === 'ar' ? 'سبب / مبرر التحويل (اختياري)' : 'Motif ou justification (Optionnel)'}
              </label>
              <span className="text-[10px] text-slate-400 font-mono">
                {reason.length}/500
              </span>
            </div>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={isSubmitting}
              maxLength={500}
              rows={3}
              placeholder={
                lang === 'ar'
                  ? 'أدخل سبب التحويل (مثال: تغيير مكان الإقامة، تصحيح تسجيل، إلخ)...'
                  : "Précisez la raison (ex: déménagement de l'étudiant, réaffectation pédagogique, rectification...)"
              }
              className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all resize-none"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-95"
            >
              {lang === 'ar' ? 'إلغاء' : 'Annuler'}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !selectedCenterId}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white shadow-md shadow-purple-600/25 transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{lang === 'ar' ? 'جارٍ التسجيل...' : 'Traitement...'}</span>
                </>
              ) : (
                <>
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'ar'
                      ? 'تأكيد التحويل المباشر'
                      : 'Confirmer le transfert direct'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default TransferModal;

