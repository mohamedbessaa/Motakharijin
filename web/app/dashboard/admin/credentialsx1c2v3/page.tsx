'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  KeyRound,
  ShieldAlert,
  Search,
  Copy,
  Check,
  Eye,
  EyeOff,
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Lock,
  Mail,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '@/providers/auth-provider';
import { useLanguage } from '@/lib/i18n';
import { fetchClearPasswords, resetSdedPassword } from '@/lib/api';
import { SdedCredentialItem, Role } from '@/lib/types';
import { isUserOnline, formatLastActive } from '@/lib/presence';
import { RoleBadge } from '@/components/ui/role-badge';
import { IOSSegmentedControl } from '@/components/IOSSegmentedControl';

export default function SdedCredentialsPage() {
  const router = useRouter();
  const { lang, dir, isRtl } = useLanguage();
  const { user, role, isInitializing } = useAuth();

  const [credentials, setCredentials] = useState<SdedCredentialItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'CENTRAL_AUDITOR' | 'SUB_AUDITOR' | 'CENTRAL_ADMIN'>('ALL');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [visiblePasswords, setVisiblePasswords] = useState<Record<number, boolean>>({});
  const [resettingUserId, setResettingUserId] = useState<number | null>(null);
  const [resetSuccessMessage, setResetSuccessMessage] = useState<string | null>(null);

  // Strict Role Guard: Only CENTRAL_ADMIN is authorized
  useEffect(() => {
    if (!isInitializing) {
      if (!user || role !== Role.CENTRAL_ADMIN) {
        router.replace('/dashboard');
      }
    }
  }, [user, role, isInitializing, router]);

  // Load clear passwords
  const loadCredentials = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchClearPasswords();
      setCredentials(data);
    } catch {
      // Silently handle or fallback
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (role === Role.CENTRAL_ADMIN) {
      loadCredentials();
    }
  }, [role, loadCredentials]);

  // Copy password to clipboard
  const handleCopyPassword = async (userId: number, passwordText: string) => {
    try {
      await navigator.clipboard.writeText(passwordText);
      setCopiedId(userId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback manual copy
    }
  };

  // Toggle password visibility
  const toggleVisibility = (userId: number) => {
    setVisiblePasswords((prev) => ({
      ...prev,
      [userId]: !prev[userId],
    }));
  };

  // Trigger IT password reset
  const handleResetPassword = async (targetUser: SdedCredentialItem) => {
    const confirmPrompt = window.confirm(
      lang === 'ar'
        ? `هل تريد حقاً إعادة تعيين كلمة مرور الحساب (${targetUser.fullName})؟ سيتم إنشاء كلمة مرور عشوائية جديدة وتخزينها في مستودع الدعم الفني.`
        : `Voulez-vous réinitialiser le mot de passe de ${targetUser.fullName} (@${targetUser.username}) ? Une nouvelle clé temporaire sécurisée sera générée et consignée dans le coffre IT.`,
    );

    if (!confirmPrompt) return;

    setResettingUserId(targetUser.userId);
    try {
      const res = await resetSdedPassword(targetUser.userId);
      setCredentials((prev) =>
        prev.map((c) =>
          c.userId === targetUser.userId
            ? { ...c, clearPassword: res.clearPassword, updatedAt: res.updatedAt }
            : c,
        ),
      );
      setResetSuccessMessage(
        lang === 'ar'
          ? `تم تحديث كلمة المرور لـ ${targetUser.fullName} بنجاح.`
          : `Mot de passe réinitialisé avec succès pour ${targetUser.fullName}.`,
      );
      setTimeout(() => setResetSuccessMessage(null), 4000);
    } catch {
      alert(
        lang === 'ar'
          ? 'تعذر إعادة تعيين كلمة المرور.'
          : 'Échec de la réinitialisation du mot de passe.',
      );
    } finally {
      setResettingUserId(null);
    }
  };

  // Filtered credentials list
  const filteredCredentials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return credentials.filter((item) => {
      const matchesSearch =
        q === '' ||
        item.fullName.toLowerCase().includes(q) ||
        item.username.toLowerCase().includes(q) ||
        (item.email && item.email.toLowerCase().includes(q));

      const matchesRole =
        roleFilter === 'ALL' || item.role === roleFilter;

      return matchesSearch && matchesRole;
    });
  }, [credentials, searchQuery, roleFilter]);

  // Statistics
  const totalSded = credentials.length;
  const centralAuditorsCount = credentials.filter((c) => c.role === Role.CENTRAL_AUDITOR).length;
  const subAuditorsCount = credentials.filter((c) => c.role === Role.SUB_AUDITOR).length;
  const onlineCount = credentials.filter((c) => isUserOnline(c.lastActiveAt)).length;

  if (isInitializing || role !== Role.CENTRAL_ADMIN) {
    return (
      <div className="min-h-screen w-full bg-black flex items-center justify-center text-white">
        <RefreshCw className="w-6 h-6 animate-spin text-[#007AFF]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-black text-white antialiased p-6 sm:p-10 select-none" dir={dir}>
      {/* Top Header & Breadcrumbs */}
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-zinc-900">
          <div>
            <div className="flex items-center gap-2 text-xs text-zinc-400 mb-2">
              <Link
                href="/dashboard/admin"
                className="hover:text-white transition-colors flex items-center gap-1"
              >
                {isRtl ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
                <span>{lang === 'ar' ? 'الإدارة المركزية' : 'Administration Centrale'}</span>
              </Link>
              <span>/</span>
              <span className="text-zinc-200">
                {lang === 'ar' ? 'مستودع كلمات المرور SDED' : 'Coffre Mots de Passe SDED'}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                <KeyRound className="w-5 h-5 stroke-[1.8]" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                  {lang === 'ar'
                    ? 'مستودع كلمات المرور المباشرة — دعم SDED'
                    : 'Coffre IT • Mots de Passe SDED (Support Technique)'}
                </h1>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {lang === 'ar'
                    ? 'الوصول الحصري للإدارة المركزية لمساعدة المدققين والمدققين الفرعيين'
                    : 'Accès exclusif Direction SDED pour assistance immédiate aux auditeurs ministériels'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadCredentials}
              disabled={isLoading}
              className="h-9 px-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs font-medium border border-zinc-800 flex items-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-[#007AFF]' : ''}`} />
              <span>{lang === 'ar' ? 'تحديث' : 'Actualiser'}</span>
            </button>
          </div>
        </div>

        {/* Success Alert Banner */}
        {resetSuccessMessage && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2.5 animate-fadeIn">
            <Check className="w-4 h-4 shrink-0" />
            <span className="font-medium">{resetSuccessMessage}</span>
          </div>
        )}

        {/* Stat Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-2xl bg-zinc-950/60 border border-zinc-900">
            <p className="text-xs text-zinc-400">
              {lang === 'ar' ? 'إجمالي حسابات SDED' : 'Comptes SDED'}
            </p>
            <p className="text-2xl font-bold text-white mt-1">{totalSded}</p>
          </div>

          <div className="p-4 rounded-2xl bg-zinc-950/60 border border-zinc-900">
            <p className="text-xs text-purple-400">
              {lang === 'ar' ? 'مدققون مركزيون' : 'Auditeurs Centraux'}
            </p>
            <p className="text-2xl font-bold text-purple-400 mt-1">{centralAuditorsCount}</p>
          </div>

          <div className="p-4 rounded-2xl bg-zinc-950/60 border border-zinc-900">
            <p className="text-xs text-[#007AFF]">
              {lang === 'ar' ? 'مدققون فرعيون' : 'Sous-Auditeurs'}
            </p>
            <p className="text-2xl font-bold text-[#007AFF] mt-1">{subAuditorsCount}</p>
          </div>

          <div className="p-4 rounded-2xl bg-zinc-950/60 border border-zinc-900">
            <div className="flex items-center justify-between">
              <p className="text-xs text-emerald-400">
                {lang === 'ar' ? 'متصلون الآن' : 'En Ligne'}
              </p>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(52,199,89,0.8)]" />
            </div>
            <p className="text-2xl font-bold text-emerald-400 mt-1">{onlineCount}</p>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-zinc-950/60 border border-zinc-900">
          <div className="relative w-full sm:w-80">
            <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <input
              type="text"
              placeholder={lang === 'ar' ? 'البحث بالاسم، المعرف أو البريد…' : 'Rechercher par nom, identifiant ou email…'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 ps-9 pe-4 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder-zinc-500 focus:ring-1 focus:ring-[#007AFF] outline-none"
            />
          </div>

          <div className="w-full sm:w-auto overflow-x-auto">
            <IOSSegmentedControl
              size="sm"
              options={[
                { value: 'ALL', label: lang === 'ar' ? 'الكل' : 'Tous' },
                { value: 'CENTRAL_AUDITOR', label: lang === 'ar' ? 'مدقق مركزي' : 'Auditeurs' },
                { value: 'SUB_AUDITOR', label: lang === 'ar' ? 'مدقق فرعي' : 'Sous-Auditeurs' },
                { value: 'CENTRAL_ADMIN', label: lang === 'ar' ? 'إدارة مركزية' : 'Admin' },
              ]}
              value={roleFilter}
              onChange={(val) => setRoleFilter(val as any)}
            />
          </div>
        </div>

        {/* Pure Black Borderless Administrative Table */}
        <div className="rounded-2xl border border-zinc-900 bg-black overflow-hidden">
          <div className="w-full overflow-x-auto">
            <table className="w-full text-start text-xs border-collapse">
              <thead>
                <tr className="border-b border-zinc-900 bg-zinc-950/80 text-zinc-400 uppercase text-[10px] tracking-wider font-semibold">
                  <th className="px-5 py-3.5 text-start">
                    {lang === 'ar' ? 'المستخدم' : 'Utilisateur SDED'}
                  </th>
                  <th className="px-5 py-3.5 text-start whitespace-nowrap">
                    {lang === 'ar' ? 'الدور الوزاري' : 'Rôle Système'}
                  </th>
                  <th className="px-5 py-3.5 text-start">
                    {lang === 'ar' ? 'حالة التواجد' : 'Présence'}
                  </th>
                  <th className="px-5 py-3.5 text-start">
                    {lang === 'ar' ? 'كلمة المرور في الكتالوج' : 'Mot de Passe en Clair'}
                  </th>
                  <th className="px-5 py-3.5 text-start">
                    {lang === 'ar' ? 'آخر تعديل' : 'Dernière MàJ'}
                  </th>
                  <th className="px-5 py-3.5 text-end">
                    {lang === 'ar' ? 'إجراءات' : 'Actions'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-900">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="py-16 text-center text-zinc-500">
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#007AFF] mb-2" />
                      <p>{lang === 'ar' ? 'جاري قراءة مستودع بيانات الدعم الفني…' : 'Accès sécurisé au coffre IT…'}</p>
                    </td>
                  </tr>
                ) : filteredCredentials.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-16 text-center text-zinc-500">
                      <Lock className="w-8 h-8 mx-auto text-zinc-700 mb-2" />
                      <p className="font-medium text-zinc-400">
                        {lang === 'ar' ? 'لم يتم العثور على أي حساب مطابق.' : 'Aucun compte SDED correspondant trouvé.'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredCredentials.map((item) => {
                    const isOnline = isUserOnline(item.lastActiveAt);
                    const isVisible = !!visiblePasswords[item.userId];
                    const isCopied = copiedId === item.userId;
                    const isResetting = resettingUserId === item.userId;

                    return (
                      <tr
                        key={item.userId}
                        className="hover:bg-zinc-950/60 transition-colors"
                      >
                        {/* User Identity Column */}
                        <td className="px-5 py-3.5 text-start">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-white">
                              {item.fullName}
                            </span>
                            {isOnline && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                                title={lang === 'ar' ? 'متصل الآن' : 'En ligne'}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                <span>{lang === 'ar' ? 'متصل' : 'En ligne'}</span>
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] text-zinc-400 font-mono">
                            <span>@{item.username}</span>
                            {item.email && (
                              <>
                                <span>•</span>
                                <span className="text-zinc-500">{item.email}</span>
                              </>
                            )}
                          </div>
                        </td>

                        {/* Role Column */}
                        <td className="px-5 py-3.5 text-start whitespace-nowrap">
                          <RoleBadge role={item.role} className="whitespace-nowrap inline-flex w-auto" />
                        </td>

                        {/* Presence Column */}
                        <td className="px-5 py-3.5 text-start">
                          {isOnline ? (
                            <span className="text-emerald-400 font-medium text-xs">
                              {lang === 'ar' ? 'متصل الآن' : 'En session'}
                            </span>
                          ) : item.lastActiveAt ? (
                            <span className="text-zinc-400 text-xs">
                              {formatLastActive(item.lastActiveAt)}
                            </span>
                          ) : (
                            <span className="text-zinc-600 italic text-xs">
                              {lang === 'ar' ? 'غير مسجل' : 'Inactif'}
                            </span>
                          )}
                        </td>

                        {/* Clear-Text Password Column with Monospace & Copy */}
                        <td className="px-5 py-3.5 text-start">
                          <div className="inline-flex items-center gap-1.5 bg-zinc-900/80 px-2.5 py-1 rounded-xl border border-zinc-800">
                            <span className="font-mono text-xs font-semibold text-emerald-400 tracking-wider">
                              {isVisible ? item.clearPassword : '••••••••••••'}
                            </span>

                            <button
                              type="button"
                              onClick={() => toggleVisibility(item.userId)}
                              title={isVisible ? (lang === 'ar' ? 'إخفاء' : 'Masquer') : (lang === 'ar' ? 'إظهار' : 'Afficher')}
                              className="p-1 rounded-md text-zinc-400 hover:text-white transition-colors cursor-pointer"
                            >
                              {isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleCopyPassword(item.userId, item.clearPassword)}
                              title={lang === 'ar' ? 'نسخ كلمة المرور' : 'Copier le mot de passe'}
                              className="p-1 rounded-md text-zinc-400 hover:text-white transition-colors cursor-pointer"
                            >
                              {isCopied ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>

                        {/* Updated At Column */}
                        <td className="px-5 py-3.5 text-start text-zinc-400 text-xs">
                          {new Date(item.updatedAt).toLocaleDateString(lang === 'ar' ? 'ar-DZ' : 'fr-FR', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>

                        {/* Actions Column */}
                        <td className="px-5 py-3.5 text-end">
                          <button
                            type="button"
                            disabled={isResetting}
                            onClick={() => handleResetPassword(item)}
                            title={lang === 'ar' ? 'إعادة توليد كلمة مرور جديدة' : 'Régénérer une nouvelle clé'}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white text-xs font-medium border border-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <RotateCw className={`w-3.5 h-3.5 ${isResetting ? 'animate-spin text-[#007AFF]' : ''}`} />
                            <span>{lang === 'ar' ? 'إعادة تعيين' : 'Réinitialiser'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Security Notice Footer */}
        <div className="p-4 rounded-2xl bg-zinc-950/40 border border-zinc-900 text-xs text-zinc-500 flex items-center gap-3">
          <ShieldAlert className="w-4 h-4 text-amber-500/80 shrink-0" />
          <span>
            {lang === 'ar'
              ? 'تنبيه أمني : هذا الجدول مخصص فقط للدعم الفني من طرف الإدارة المركزية (SDED). لا تشارك بيانات الاعتماد عبر قنوات غير مشفرة.'
              : 'Avertissement de sécurité : Ce registre est réservé exclusivement à l assistance IT ministérielle (SDED). Ne divulguez jamais de clés de secours en clair via des canaux non sécurisés.'}
          </span>
        </div>
      </div>
    </div>
  );
}

