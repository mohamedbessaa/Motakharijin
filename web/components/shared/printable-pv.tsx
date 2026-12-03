'use client';

import React from 'react';
import { Printer } from 'lucide-react';
import { DegreeLevel, PvReport } from '@/lib/types';
import { useLanguage, formatPrimaryRejectionReason, isCustomRejectionReason } from '@/lib/i18n';
import { useAuth } from '@/providers/auth-provider';

export interface PrintablePVGraduate {
  id?: number | string;
  matricule: string;
  nin?: string | null;
  matBac?: string;
  bacYear?: number;
  lastNameFr: string;
  firstNameFr: string;
  lastNameAr: string;
  firstNameAr: string;
  dob?: string | null;
  specialty: string;
  domainAr?: string | null;
  bacMethod?: string;
  auditedAt?: string | null;
  validationStatus?: string;
  completenessStatus?: string;
  rejectionReason?: string | null;
  rejectionComment?: string | null;
  center?: {
    id?: number;
    code?: string;
    nameFr?: string;
    nameAr?: string;
  } | null;
}

export interface PrintablePVCenterDetails {
  id?: number | null;
  code?: string;
  nameFr?: string;
  nameAr?: string;
  wilayaCode?: string | number;
}

export interface PrintablePVAccount {
  id?: number;
  fullName?: string | null;
  username: string;
  role?: string;
  center?: {
    nameFr?: string;
    nameAr?: string;
    code?: string;
  } | null;
}

export interface PrintablePVProps {
  report?: PvReport | null;
  students?: PrintablePVGraduate[];
  centerDetails?: PrintablePVCenterDetails;
  academicYear?: string | { id: number; label: string };
  level?: DegreeLevel | string;
  role?: string;
  printedBy?: PrintablePVAccount | null;
  generatedAt?: string;
  totalValidated?: number;
  isAllCenters?: boolean;
  onPrint?: () => void;
  className?: string;
}

function getAccountRoleLabel(role?: string, lang: 'fr' | 'ar' = 'fr'): string {
  if (!role) return '';
  switch (role) {
    case 'CENTRAL_ADMIN':
      return lang === 'ar' ? 'المسؤول المركزي (SDED)' : 'Direction Centrale SDED';
    case 'CENTRAL_AUDITOR':
      return lang === 'ar' ? 'المدقق المركزي (SDED)' : 'Auditeur Central SDED';
    case 'SUB_AUDITOR':
      return lang === 'ar' ? 'مدقق فرعي (SDED)' : 'Auditeur Délégué SDED';
    case 'SUPER_OPERATOR':
      return lang === 'ar' ? 'مدير المركز' : 'Directeur de centre';
    case 'CENTER_LICENCE':
      return lang === 'ar' ? 'مشغل مركز (طور الليسانس)' : 'Opérateur Centre (Licence L3)';
    case 'CENTER_MASTER':
      return lang === 'ar' ? 'مشغل مركز (طور الماستر)' : 'Opérateur Centre (Master M2)';
    default:
      return role;
  }
}

type PvSectionKey = 'VALIDATED' | 'REJECTED' | 'PENDING' | 'NOT_READY';

const PV_SECTIONS: {
  key: PvSectionKey;
  statuses: string[];
  titleFr: string;
  titleAr: string;
  emptyFr: string;
  emptyAr: string;
  accent: string;
}[] = [
  { key: 'VALIDATED', statuses: ['VALIDATED'], titleFr: 'Dossiers validés', titleAr: 'الملفات المصادق عليها', emptyFr: 'Aucun dossier validé', emptyAr: 'لا توجد ملفات مصادق عليها', accent: 'text-[#248A3D] dark:text-[#30D158]' },
  { key: 'REJECTED', statuses: ['REJECTED'], titleFr: 'Dossiers rejetés', titleAr: 'الملفات المرفوضة', emptyFr: 'Aucun dossier rejeté', emptyAr: 'لا توجد ملفات مرفوضة', accent: 'text-[#D70015] dark:text-[#FF453A]' },
  { key: 'PENDING', statuses: ['PENDING_AUDIT', 'REVISION_REQUIRED'], titleFr: 'Dossiers en attente d’audit', titleAr: 'الملفات قيد انتظار التدقيق', emptyFr: 'Aucun dossier en attente', emptyAr: 'لا توجد ملفات قيد الانتظار', accent: 'text-[#007AFF] dark:text-[#0A84FF]' },
  { key: 'NOT_READY', statuses: ['NOT_READY'], titleFr: 'Dossiers non prêts', titleAr: 'الملفات غير الجاهزة', emptyFr: 'Aucun dossier non prêt', emptyAr: 'لا توجد ملفات غير جاهزة', accent: 'text-slate-600 dark:text-slate-300' },
];

export function PrintablePV({
  report,
  students,
  centerDetails,
  academicYear,
  level,
  role,
  printedBy,
  generatedAt,
  totalValidated,
  isAllCenters,
  onPrint,
  className = '',
}: PrintablePVProps) {
  const { lang, t, isRtl } = useLanguage();
  const { user: authUser } = useAuth();

  const printerAccount = printedBy || authUser;
  const printerName =
    printerAccount?.fullName?.trim() ||
    printerAccount?.username ||
    (lang === 'ar' ? 'مستخدم معتمد' : 'Utilisateur Certifié');
  const printerUsername = printerAccount?.username ? `@${printerAccount.username}` : '';
  const printerRole = printerAccount?.role || role || '';
  const printerRoleLabel = getAccountRoleLabel(printerRole, lang);
  const printerCenterLabel = printerAccount?.center
    ? isRtl
      ? printerAccount.center.nameAr || printerAccount.center.nameFr
      : printerAccount.center.nameFr || printerAccount.center.nameAr
    : '';

  const finalGraduates: PrintablePVGraduate[] = students || report?.graduates || [];
  const finalCenter: PrintablePVCenterDetails | undefined = (centerDetails || report?.center) ?? undefined;
  const finalLevel: string = level || report?.level || 'L3';
  const finalYearLabel: string =
    typeof academicYear === 'string'
      ? academicYear
      : academicYear?.label || report?.academicYear?.label || '';
  const finalTotal: number =
    totalValidated !== undefined
      ? totalValidated
      : report?.totalValidated !== undefined
      ? report.totalValidated
      : finalGraduates.length;
  const finalGeneratedAt: string = generatedAt || report?.generatedAt || new Date().toISOString();

  // Which status sections are printed (validated-only = classic certified PV)
  const includedStatuses: string[] = report?.statuses && report.statuses.length > 0 ? report.statuses : ['VALIDATED'];
  const isValidatedOnly = includedStatuses.length === 1 && includedStatuses[0] === 'VALIDATED';
  const activeSections = PV_SECTIONS.filter((sec) => sec.statuses.some((st) => includedStatuses.includes(st)));
  const rowsFor = (sec: (typeof PV_SECTIONS)[number]) =>
    isValidatedOnly
      ? finalGraduates
      : finalGraduates.filter((g) => sec.statuses.includes(g.validationStatus || 'VALIDATED'));

  const isAllCentersMode = Boolean(
    isAllCenters ||
    report?.isAllCenters ||
    finalCenter?.code === 'ALL' ||
    (finalGraduates.length > 0 && finalGraduates.some((g) => g.center && g.center.code !== finalCenter?.code))
  );

  const centerDisplay = isAllCentersMode
    ? isRtl
      ? 'جميع المراكز الجهوية (محضر وطني)'
      : 'Tous les Centres Régionaux (PV National)'
    : finalCenter
    ? isRtl
      ? `${finalCenter.nameAr || finalCenter.nameFr} (${finalCenter.nameFr || finalCenter.nameAr})`
      : `${finalCenter.nameFr || finalCenter.nameAr} (${finalCenter.nameAr || finalCenter.nameFr})`
    : '—';

  const levelDisplay =
    finalLevel === 'L3'
      ? t('levelL3')
      : finalLevel === 'M2'
      ? t('levelM2')
      : finalLevel;

  const handlePrint = () => {
    if (onPrint) {
      onPrint();
    } else {
      window.print();
    }
  };

  return (
    <div
      className={`printable-pv-root mt-4 p-5 sm:p-6 rounded-2xl bg-white dark:bg-black border border-slate-200/80 dark:border-zinc-800/40 shadow-none space-y-6 print:w-full print:max-w-full print:m-0 print:p-0 print:shadow-none print:border-none print:bg-white print:text-black print:space-y-2.5 ${className}`}
    >
      {/* Print Action Button */}
      <div className="flex justify-end print:hidden">
        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-100 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-900 dark:text-white transition-all shadow-xs active:scale-95"
        >
          <Printer className="w-4 h-4" />
          <span>
            {isValidatedOnly
              ? lang === 'ar' ? 'طباعة محضر المداولات المصادق' : 'Imprimer le Procès-Verbal Certifié'
              : lang === 'ar' ? 'طباعة وضعية الملفات' : 'Imprimer l’état des dossiers'}
          </span>
        </button>
      </div>

      {/* PV Document Header with Official Seal */}
      <div className="printable-pv-header-divider flex items-start justify-between border-b pb-4 border-slate-200 dark:border-zinc-800/40 print:pb-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#007AFF] print:text-black print:text-[10px]">
            République Algérienne Démocratique et Populaire
          </p>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white mt-1 print:text-black print:text-xs print:mt-0.5">
            Ministère de l’Enseignement Supérieur et de la Recherche Scientifique (MESRS)
          </h4>
          <p className="text-xs text-slate-500 dark:text-[#98989D] print:text-slate-800 print:text-[9.5px]">
            Université de la Formation Continue — Sous-Direction des Enseignements et des Diplômes (SDED)
          </p>
          {finalYearLabel && (
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 print:text-black mt-0.5 print:text-[10px]">
              {lang === 'ar' ? `السنة الجامعية : ${finalYearLabel}` : `Année Universitaire : ${finalYearLabel}`}
            </p>
          )}
        </div>

        <div className="text-end shrink-0">
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#34C759]/15 text-[#248A3D] dark:bg-[#30D158]/20 dark:text-[#30D158] print:border print:border-slate-300 print:bg-transparent print:text-black print:px-2.5 print:py-0.5 print:text-[9.5px]">
            {!isValidatedOnly
              ? lang === 'ar'
                ? 'وضعية الملفات'
                : 'État de situation des dossiers'
              : isAllCentersMode
              ? lang === 'ar'
                ? 'محضر وطني مصادق'
                : 'PV National Certifié'
              : lang === 'ar'
              ? 'محضر مداولات مصادق'
              : 'Procès-Verbal Certifié'}
          </span>
          <p className="text-[11px] text-slate-400 mt-1 font-mono print:text-black print:text-[8.5px] print:mt-0.5">
            {lang === 'ar' ? 'تاريخ الإصدار : ' : 'Émis le '}
            {new Date(finalGeneratedAt).toLocaleDateString(lang === 'ar' ? 'ar-DZ' : 'fr-DZ')}
          </p>
        </div>
      </div>

      {/* PV Meta summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs print:grid-cols-4 print:text-black print:gap-1.5 print:py-0.5">
        <div>
          <span className="text-slate-500 dark:text-slate-400 print:text-slate-700 print:text-[8.5px]">
            {lang === 'ar' ? 'المركز الجامعي :' : 'Centre Régional :'}
          </span>
          <p className="font-semibold text-slate-900 dark:text-white print:text-black print:text-[9.5px] truncate">
            {centerDisplay}
          </p>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400 print:text-slate-700 print:text-[8.5px]">
            {lang === 'ar' ? 'الطور الدراسي :' : 'Cycle d’Études :'}
          </span>
          <p className="font-semibold text-slate-900 dark:text-white print:text-black print:text-[9.5px]">
            {levelDisplay}
          </p>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400 print:text-slate-700 print:text-[8.5px]">
            {isValidatedOnly
              ? lang === 'ar' ? 'إجمالي المصادق عليهم :' : 'Diplômés Validés :'
              : lang === 'ar' ? 'عدد الملفات :' : 'Dossiers :'}
          </span>
          {isValidatedOnly ? (
            <p className="font-bold text-lg text-[#34C759] dark:text-[#30D158] font-mono print:text-black print:text-xs">
              {finalTotal}
            </p>
          ) : (
            <div className="mt-0.5 space-y-0.5 print:text-[8.5px]">
              {activeSections.map((sec) => (
                <p key={sec.key} className="flex justify-between gap-2">
                  <span className={`${sec.accent} print:text-black`}>{lang === 'ar' ? sec.titleAr : sec.titleFr}</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white print:text-black">{rowsFor(sec).length}</span>
                </p>
              ))}
            </div>
          )}
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400 print:text-slate-700 print:text-[8.5px]">
            {lang === 'ar' ? 'طُبع بواسطة الحساب :' : 'Imprimé par le compte :'}
          </span>
          <p className="font-bold text-slate-900 dark:text-white print:text-black print:text-[9.5px] truncate">
            {printerName}
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 print:text-slate-700 font-mono print:text-[8px] truncate">
            {printerUsername ? `${printerUsername} • ` : ''}{printerRoleLabel}
          </p>
        </div>
      </div>

      {/* Graduates / dossiers tables (one per selected status) */}
      {activeSections.map((sec) => {
        const rows = rowsFor(sec);
        return (
          <div key={sec.key} className="space-y-2 print:space-y-1 print:break-inside-auto">
            {!isValidatedOnly && (
              <h5 className={`text-xs font-bold uppercase tracking-wider ${sec.accent} print:text-black print:text-[9.5px]`}>
                {lang === 'ar' ? sec.titleAr : sec.titleFr} ({rows.length})
              </h5>
            )}
        <div className="printable-pv-table-wrapper w-full overflow-x-auto rounded-xl border border-slate-200/80 dark:border-zinc-800/40 print:overflow-visible print:rounded-none">
          <table className="w-full text-start text-xs border-collapse print:text-black print:table-fixed">
            <thead className="print:table-header-group">
              <tr className="bg-slate-50 dark:bg-black font-semibold text-slate-500 dark:text-zinc-400 uppercase text-[10px] border-b border-slate-200 dark:border-zinc-800/40 print:bg-slate-50 print:text-black">
                <th className={`p-2.5 border-e border-slate-200 dark:border-zinc-800/40 text-center ${isAllCentersMode ? 'w-[4%]' : 'w-[5%]'} print:p-1 print:text-[8.5px]`}>
                  {lang === 'ar' ? 'رقم' : 'N°'}
                </th>
                <th className={`p-2.5 border-e border-slate-200 dark:border-zinc-800/40 ${isAllCentersMode ? 'w-[13%]' : 'w-[16%]'} print:p-1 print:text-[8.5px]`}>
                  {t('colMatricule')}
                </th>
                <th className={`p-2.5 border-e border-slate-200 dark:border-zinc-800/40 ${isAllCentersMode ? 'w-[16%]' : 'w-[18%]'} print:p-1 print:text-[8.5px]`}>
                  {lang === 'ar' ? 'اللقب والاسم (فرنسية)' : 'Nom & Prénom (Fr)'}
                </th>
                <th className={`p-2.5 border-e border-slate-200 dark:border-zinc-800/40 ${isAllCentersMode ? 'w-[16%]' : 'w-[18%]'} print:p-1 print:text-[8.5px]`}>
                  {lang === 'ar' ? 'اللقب والاسم (عربية)' : 'اللقب والإسم (Ar)'}
                </th>
                <th className={`p-2.5 border-e border-slate-200 dark:border-zinc-800/40 ${isAllCentersMode ? 'w-[15%]' : 'w-[20%]'} print:p-1 print:text-[8.5px]`}>
                  {t('colSpecialty')}
                </th>
                {isAllCentersMode && (
                  <th className="p-2.5 border-e border-slate-200 dark:border-zinc-800/40 w-[16%] print:p-1 print:text-[8.5px]">
                    {lang === 'ar' ? 'المركز الجهوي' : 'Centre Régional'}
                  </th>
                )}
                <th className={`p-2.5 border-e border-slate-200 dark:border-zinc-800/40 ${isAllCentersMode ? 'w-[10%]' : 'w-[12%]'} print:p-1 print:text-[8.5px]`}>
                  {lang === 'ar' ? 'رقم البكالوريا' : 'Mat. Bac'}
                </th>
                <th className={`p-2.5 ${sec.key === 'REJECTED' ? 'border-e border-slate-200 dark:border-zinc-800/40 ' : ''}${isAllCentersMode ? 'w-[10%]' : 'w-[11%]'} print:p-1 print:text-[8.5px] text-center`}>
                  {sec.key === 'NOT_READY'
                    ? lang === 'ar' ? 'الاكتمال' : 'Complétude'
                    : lang === 'ar' ? 'تاريخ التدقيق' : 'Date Audit'}
                </th>
                {sec.key === 'REJECTED' && (
                  <th className="p-2.5 w-[18%] print:p-1 print:text-[8.5px]">
                    {lang === 'ar' ? 'سبب الرفض' : 'Motif de rejet'}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-zinc-800/40 font-mono text-[11px] print:text-[9px]">
              {rows.length === 0 ? (
                <tr className="print:break-inside-avoid">
                  <td colSpan={(isAllCentersMode ? 8 : 7) + (sec.key === 'REJECTED' ? 1 : 0)} className="p-6 text-center text-slate-400 print:text-black font-sans print:p-3">
                    {isValidatedOnly
                      ? lang === 'ar' ? 'لا يوجد طلبة مصادق عليهم حالياً' : 'Aucun diplômé validé pour ce niveau'
                      : lang === 'ar' ? sec.emptyAr : sec.emptyFr}
                  </td>
                </tr>
              ) : (
                rows.map((g, idx) => (
                  <tr
                    key={g.id || idx}
                    className="hover:bg-slate-50/80 dark:hover:bg-zinc-900/40 print:break-inside-avoid print:hover:bg-transparent"
                  >
                    <td className="p-2 border-e border-slate-200 dark:border-zinc-800/40 text-center print:p-1 font-mono">
                      {idx + 1}
                    </td>
                    <td className="p-2 border-e border-slate-200 dark:border-zinc-800/40 font-bold text-slate-900 dark:text-white print:text-black print:p-1 font-mono break-all">
                      {g.matricule}
                    </td>
                    <td className="p-2 border-e border-slate-200 dark:border-zinc-800/40 font-sans font-medium text-slate-900 dark:text-white print:text-black print:p-1 break-words">
                      {g.lastNameFr} {g.firstNameFr}
                    </td>
                    <td className="p-2 border-e border-slate-200 dark:border-zinc-800/40 font-arabic font-medium text-slate-900 dark:text-white print:text-black print:p-1 break-words">
                      {g.lastNameAr} {g.firstNameAr}
                    </td>
                    <td className="p-2 border-e border-slate-200 dark:border-zinc-800/40 font-sans text-slate-700 dark:text-slate-300 print:text-black print:p-1 break-words">
                      {g.specialty}
                    </td>
                    {isAllCentersMode && (
                      <td className="p-2 border-e border-slate-200 dark:border-zinc-800/40 font-sans text-slate-800 dark:text-slate-200 print:text-black print:p-1 break-words">
                        {g.center ? (
                          <div className="flex flex-col">
                            <span className="font-bold text-[10px] print:text-[8.5px]">
                              {g.center.code}
                            </span>
                            <span className="text-[9px] print:text-[7.5px] text-slate-500 dark:text-slate-400 print:text-slate-700 leading-tight">
                              {lang === 'ar' ? (g.center.nameAr || g.center.nameFr) : (g.center.nameFr || g.center.nameAr)}
                            </span>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                    )}
                    <td className="p-2 border-e border-slate-200 dark:border-zinc-800/40 text-slate-600 dark:text-slate-400 print:text-black print:p-1 font-mono break-words">
                      {g.matBac ? `${g.matBac}${g.bacYear ? ` (${g.bacYear})` : ''}` : '—'}
                    </td>
                    <td className={`p-2 ${sec.key === 'REJECTED' ? 'border-e border-slate-200 dark:border-zinc-800/40 ' : ''}text-slate-600 dark:text-slate-400 print:text-black print:p-1 font-mono text-center`}>
                      {sec.key === 'NOT_READY'
                        ? g.completenessStatus === 'GREY'
                          ? lang === 'ar' ? 'جزئي' : 'Partiel'
                          : g.completenessStatus === 'GREEN'
                          ? lang === 'ar' ? 'مكتمل' : 'Complet'
                          : lang === 'ar' ? 'غير مكتمل' : 'Incomplet'
                        : g.auditedAt ? new Date(g.auditedAt).toLocaleDateString(lang === 'ar' ? 'ar-DZ' : 'fr-DZ') : '—'}
                    </td>
                    {sec.key === 'REJECTED' && (
                      <td className="p-2 font-sans text-slate-800 dark:text-slate-200 print:text-black print:p-1 break-words text-[10.5px] print:text-[8.5px] leading-snug">
                        {g.rejectionReason || g.rejectionComment ? (
                          <>
                            {formatPrimaryRejectionReason(g.rejectionReason, g.rejectionComment, lang)}
                            {!isCustomRejectionReason(g.rejectionReason) && g.rejectionComment && (
                              <span className="block italic text-slate-500 dark:text-slate-400 print:text-slate-700">« {g.rejectionComment} »</span>
                            )}
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
          </div>
        );
      })}

      {/* Signature Block */}
      <div className="pt-8 grid grid-cols-2 gap-8 text-center text-xs print:break-inside-avoid print:page-break-inside-avoid print:text-black print:pt-2.5 print:gap-3">
        <div className="printable-pv-signature-box border border-slate-200/80 dark:border-zinc-800/40 p-4 rounded-xl print:rounded-none print:p-2">
          <p className="font-bold text-slate-700 dark:text-slate-300 print:text-black print:text-[10px]">
            {printerRole === 'CENTER_LICENCE' || printerRole === 'CENTER_MASTER'
              ? lang === 'ar'
                ? 'مدير المركز الجامعي UFC'
                : 'Le Directeur du Centre UFC'
              : printerRole === 'SUPER_OPERATOR'
              ? lang === 'ar'
                ? 'مدير المركز'
                : 'Le Directeur du Centre'
              : printerRole === 'SUB_AUDITOR'
              ? lang === 'ar'
                ? 'المدقق المنتدب SDED'
                : 'L’Auditeur Délégué SDED'
              : lang === 'ar'
              ? 'المدقق المركزي SDED'
              : 'L’Auditeur Central SDED'}
          </p>
          <p className="text-xs font-semibold text-slate-900 dark:text-white print:text-black mt-1 print:text-[10px] print:mt-0.5">
            {printerName} {printerUsername && <span className="font-mono text-[10px] print:text-[8.5px] font-normal">({printerUsername})</span>}
          </p>
          {printerCenterLabel && (
            <p className="text-[10px] text-slate-500 dark:text-slate-400 print:text-slate-700 print:text-[8px]">
              {printerCenterLabel}
            </p>
          )}
          <div className="h-16 flex items-center justify-center text-[11px] text-slate-400 print:text-slate-600 italic print:h-11 print:text-[8.5px]">
            (Signature & Visa)
          </div>
        </div>
        <div className="printable-pv-signature-box border border-slate-200/80 dark:border-zinc-800/40 p-4 rounded-xl print:rounded-none print:p-2">
          <p className="font-bold text-slate-700 dark:text-slate-300 print:text-black print:text-[10px]">
            {lang === 'ar' ? 'المدير الفرعي للتعليم والشهادات SDED' : 'Le Sous-Directeur SDED (Dely Ibrahim)'}
          </p>
          <p className="text-xs font-semibold text-slate-900 dark:text-white print:text-black mt-1 print:text-[10px] print:mt-0.5">
            Direction Centrale SDED
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 print:text-slate-700 print:text-[8px]">
            Université de la Formation Continue
          </p>
          <div className="h-16 flex items-center justify-center text-[11px] text-slate-400 print:text-slate-600 italic print:h-11 print:text-[8.5px]">
            (Signature & Timbre Sec)
          </div>
        </div>
      </div>

      {/* Official Audit & Print Timestamp Stripe */}
      <div className="printable-pv-footer-divider pt-4 border-t border-slate-200 dark:border-zinc-800/40 flex flex-col sm:flex-row items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 print:text-black print:text-[8px] gap-2 print:pt-1 print:mt-1">
        <div>
          {lang === 'ar'
            ? `محضر مداولات رسمي صادق عليه مركز التعليم المتواصل • طُبع بواسطة الحساب: ${printerName} (${printerUsername || printerRoleLabel})`
            : `Procès-Verbal Officiel certifié UFC • Extrait et imprimé par le compte : ${printerName} (${printerUsername || printerRoleLabel})`}
        </div>
        <div className="font-mono">
          {lang === 'ar' ? 'تاريخ ووقت الطباعة : ' : 'Date & Heure d’impression : '}
          {new Date().toLocaleString(lang === 'ar' ? 'ar-DZ' : 'fr-DZ')}
        </div>
      </div>

    </div>
  );
}
