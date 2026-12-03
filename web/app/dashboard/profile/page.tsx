'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  UserCircle,
  ShieldCheck,
  Building2,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Calendar,
  Layers,
  Languages,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { useAuth } from '@/providers/auth-provider';
import { User, Role } from '@/lib/types';
import { fetchUserProfile, updatePassword, getStoredUser, clearStoredAuth } from '@/lib/api';
import { HotkeySettingsSection } from '@/components/HotkeySettingsSection';

const ROLE_LABELS: Record<Role, { fr: string; ar: string; badgeClass: string }> = {
  CENTRAL_ADMIN: {
    fr: 'Administrateur Central',
    ar: 'المسؤول المركزي',
    badgeClass:
      'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800',
  },
  CENTRAL_AUDITOR: {
    fr: 'Auditeur Central SDED',
    ar: 'مدقق مركزي SDED',
    badgeClass:
      'bg-blue-50 text-[#007AFF] dark:bg-blue-950/60 dark:text-[#0A84FF] border-blue-200 dark:border-blue-800',
  },
  SUB_AUDITOR: {
    fr: 'Sous-Auditeur Délégué',
    ar: 'مدقق منتدب',
    badgeClass:
      'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  },
  CENTER_LICENCE: {
    fr: 'Opérateur de Centre — Licence (L3)',
    ar: 'مشغل المركز الجامعي — ليسانس (L3)',
    badgeClass:
      'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
  CENTER_MASTER: {
    fr: 'Opérateur de Centre — Master (M2)',
    ar: 'مشغل المركز الجامعي — ماستر (M2)',
    badgeClass:
      'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-800',
  },
  SUPER_OPERATOR: {
    fr: 'Directeur de centre',
    ar: 'مدير المركز',
    badgeClass:
      'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
  },
};

export default function ProfilePage() {
  const router = useRouter();
  const { lang, setLang, dir, t, isRtl } = useLanguage();
  const { user, setUser } = useAuth();

  const [profile, setProfile] = useState<User | null>(user);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);

  // Password reset state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);

  const [isSubmittingPassword, setIsSubmittingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (user && !profile) {
      setProfile(user);
    }

    setIsLoadingProfile(true);
    fetchUserProfile()
      .then((data) => {
        if (data) {
          setProfile(data);
          setUser(data);
          if (typeof window !== 'undefined') {
            localStorage.setItem('user', JSON.stringify(data));
          }
        }
      })
      .catch((err) => {
        console.warn('Could not fetch fresh user profile:', err);
      })
      .finally(() => {
        setIsLoadingProfile(false);
      });
  }, [user, setUser, profile]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError(
        lang === 'ar'
          ? 'يرجى إدخال كلمة المرور الحالية'
          : 'Veuillez saisir le mot de passe actuel',
      );
      return;
    }

    if (newPassword.length < 6) {
      setPasswordError(
        lang === 'ar'
          ? 'يجب أن تحتوي كلمة المرور على 6 أحرف على الأقل'
          : 'Le mot de passe doit comporter au moins 6 caractères',
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError(
        lang === 'ar'
          ? 'كلمتا المرور غير متطابقتين'
          : 'Les mots de passe ne correspondent pas',
      );
      return;
    }

    if (currentPassword === newPassword) {
      setPasswordError(
        lang === 'ar'
          ? 'يجب أن تختلف كلمة المرور الجديدة عن الحالية'
          : 'Le nouveau mot de passe doit être différent du mot de passe actuel',
      );
      return;
    }

    setIsSubmittingPassword(true);
    try {
      const res = await updatePassword(currentPassword, newPassword);
      setPasswordSuccess(
        res.message ||
          (lang === 'ar'
            ? 'تم تحديث كلمة المرور بنجاح'
            : 'Mot de passe mis à jour avec succès'),
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPasswordError(
        err?.message ||
          (lang === 'ar'
            ? 'خطأ أثناء تحديث كلمة المرور'
            : 'Erreur lors de la mise à jour du mot de passe'),
      );
    } finally {
      setIsSubmittingPassword(false);
    }
  };

  const handleBackToDashboard = () => {
    if (!profile) {
      router.back();
      return;
    }
    if (
      profile.role === 'CENTRAL_AUDITOR' ||
      profile.role === 'SUB_AUDITOR'
    ) {
      router.push('/dashboard/audit');
    } else if (profile.role === 'CENTRAL_ADMIN') {
      router.push('/dashboard/admin');
    } else {
      router.push('/dashboard/center');
    }
  };

  const isAuditorRole = Boolean(
    profile &&
      (profile.role === 'CENTRAL_AUDITOR' ||
        profile.role === 'SUB_AUDITOR' ||
        profile.role === 'CENTRAL_ADMIN')
  );

  const roleMeta = profile?.role ? ROLE_LABELS[profile.role] : null;
  const roleText = roleMeta
    ? lang === 'ar'
      ? roleMeta.ar
      : roleMeta.fr
    : profile?.role || 'Utilisateur';

  return (
    <div
      className="min-h-screen bg-slate-50 dark:bg-[#000000] text-slate-900 dark:text-white transition-colors duration-300 selection:bg-[#007AFF]/20"
      dir={dir}
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        {/* Navigation Bar */}
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={handleBackToDashboard}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 text-xs font-bold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-700 shadow-sm transition-all active:scale-95 cursor-pointer"
          >
            {isRtl ? (
              <ArrowRight className="w-4 h-4 text-[#007AFF]" />
            ) : (
              <ArrowLeft className="w-4 h-4 text-[#007AFF]" />
            )}
            <span>
              {lang === 'ar' ? 'العودة للوحة التحكم' : 'Retour au tableau de bord'}
            </span>
          </button>

          <div className="flex items-center gap-2">
            {/* Language Switch */}
            <div className="flex items-center p-1 rounded-xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-xs">
              <button
                type="button"
                onClick={() => setLang('fr')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                  lang === 'fr'
                    ? 'bg-[#007AFF] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                FR
              </button>
              <button
                type="button"
                onClick={() => setLang('ar')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold font-arabic transition-all ${
                  lang === 'ar'
                    ? 'bg-[#007AFF] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                العربية
              </button>
            </div>
          </div>
        </div>

        {/* Page Title & Intro */}
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            {lang === 'ar' ? 'الملف الشخصي والإعدادات' : 'Profil & Paramètres'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'ar'
              ? 'إدارة تفاصيل الحساب، كلمة المرور وتخصيص اختصارات نمط التركيز'
              : 'Gérez vos informations de compte, sécurité et raccourcis de validation.'}
          </p>
        </div>

        {/* User Identity Card */}
        <div className="bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#007AFF] to-[#5856D6] text-white flex items-center justify-center text-xl font-black shadow-md shrink-0 border border-white/20 dark:border-white/10">
                {profile?.fullName ? profile.fullName.charAt(0).toUpperCase() : 'U'}
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  {profile?.fullName || 'Utilisateur Motakharijin'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                  @{profile?.username || 'utilisateur'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              {roleMeta && (
                <span
                  className={`px-3 py-1 rounded-xl text-xs font-bold border ${roleMeta.badgeClass}`}
                >
                  {roleText}
                </span>
              )}
              <span className="px-2.5 py-1 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>{lang === 'ar' ? 'نشط' : 'Actif'}</span>
              </span>
            </div>
          </div>

          {/* User Fields Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-2 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200/80 dark:border-slate-800">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-0.5">
                {lang === 'ar' ? 'الاسم واللقب' : 'Nom complet'}
              </span>
              <span className="font-semibold text-slate-900 dark:text-white truncate block">
                {profile?.fullName || '—'}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200/80 dark:border-slate-800">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-0.5">
                {lang === 'ar' ? 'البريد الإلكتروني' : 'Adresse e-mail'}
              </span>
              <span className="font-medium text-slate-900 dark:text-white truncate block">
                {profile?.email || (lang === 'ar' ? 'غير مسجل' : 'Non renseigné')}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200/80 dark:border-slate-800">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-0.5 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-slate-400" />
                <span>{lang === 'ar' ? 'آخر تسجيل دخول' : 'Dernière connexion'}</span>
              </span>
              <span className="font-medium text-slate-900 dark:text-white truncate block">
                {profile?.lastLoginAt
                  ? new Date(profile.lastLoginAt).toLocaleString(
                      lang === 'ar' ? 'ar-DZ' : 'fr-FR',
                      { dateStyle: 'medium', timeStyle: 'short' },
                    )
                  : lang === 'ar'
                  ? 'الجلسة الأولى'
                  : 'Première connexion'}
              </span>
            </div>
          </div>

          {/* Regional Center & Auditor Scopes Section */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            {(() => {
              const isSubAuditor = profile?.role === 'SUB_AUDITOR';
              const scopesCount = profile?.auditorScopes?.length || 0;

              return (
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-[#98989D] block mb-1.5 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#007AFF]" />
                    <span>
                      {isSubAuditor
                        ? (isRtl ? 'نطاق التدقيق الجهوي المعين' : 'Périmètres Régionaux Rattachés')
                        : (isRtl ? 'المركز الجامعي التابع له' : 'Centre Régional Rattaché')}
                    </span>
                  </span>

                  {profile?.center ? (
                    <div className="p-3 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/60 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5">
                        <Building2 className="w-4 h-4 text-[#007AFF] shrink-0" />
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white block">
                            {isRtl
                              ? profile.center.nameAr || profile.center.nameFr
                              : profile.center.nameFr || profile.center.nameAr}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {isRtl ? profile.center.nameFr : profile.center.nameAr}
                          </span>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-[#007AFF]/15 text-[#007AFF]">
                        {profile.center.code}
                      </span>
                    </div>
                  ) : isSubAuditor ? (
                    <div className="space-y-2">
                      <div className="p-3 rounded-xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200/80 dark:border-teal-800/60 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                            <Layers className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {isRtl ? 'نطاقات تدقيق متعددة (مدقق منتدب)' : 'Périmètres Multiples (Délégué)'}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {scopesCount > 0
                                ? (isRtl
                                    ? `${scopesCount} نطاق جهوي معين`
                                    : `${scopesCount} périmètre${scopesCount > 1 ? 's' : ''} rattaché${scopesCount > 1 ? 's' : ''}`)
                                : (isRtl ? 'في انتظار تعيين النطاقات' : 'En attente d’assignation')}
                            </span>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/25">
                          {scopesCount > 0 ? `${scopesCount} ${isRtl ? 'نطاق' : 'périmètres'}` : (isRtl ? 'منتدب' : 'Délégué')}
                        </span>
                      </div>

                      {profile?.auditorScopes && profile.auditorScopes.length > 0 && (
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pe-1">
                          {profile.auditorScopes.map((scope) => (
                            <div
                              key={scope.id}
                              className="p-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                            >
                              <span className="font-medium text-slate-900 dark:text-white">
                                {isRtl
                                  ? scope.center?.nameAr || scope.center?.nameFr || `مركز #${scope.centerId}`
                                  : scope.center?.nameFr || `Centre #${scope.centerId}`}
                              </span>
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#5856D6]/15 text-[#5856D6]">
                                {scope.level}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                          <ShieldCheck className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white block">
                            {isRtl ? 'الإدارة المركزية (SDED)' : 'Administration Centrale (SDED)'}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {isRtl ? 'المقر الرئيسي لجامعة التكوين المتواصل' : "Siège Central de l'UFC (Dely Ibrahim)"}
                          </span>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/25">
                        SDED
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* Hotkey Customization Section (Auditors & Sub-Auditors)        */}
        {/* ------------------------------------------------------------- */}
        {isAuditorRole && (
          <HotkeySettingsSection
            currentUser={profile}
            onHotkeysSaved={(newHotkeys) => {
              if (profile) {
                setProfile({
                  ...profile,
                  hotkeyValidate: newHotkeys.hotkeyValidate,
                  hotkeyReject: newHotkeys.hotkeyReject,
                  hotkeySkip: newHotkeys.hotkeySkip,
                });
              }
            }}
          />
        )}

        {/* Password Reset Card */}
        <div className="bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'تغيير كلمة المرور' : 'Sécurité & Mot de passe'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'قم بتحديث كلمة المرور الخاصة بحسابك لضمان أمان البيانات'
                  : 'Modifiez votre mot de passe pour garantir la confidentialité de vos accès.'}
              </p>
            </div>
          </div>

          {passwordSuccess && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 animate-fadeIn">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{passwordSuccess}</span>
            </div>
          )}

          {passwordError && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-800 dark:text-rose-300 animate-fadeIn">
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="space-y-3 pt-1">
            <div>
              <label className="text-xs font-semibold text-slate-900 dark:text-white block mb-1">
                {lang === 'ar' ? 'كلمة المرور الحالية' : 'Mot de passe actuel'} *
              </label>
              <div className="relative">
                <input
                  type={showCurrentPass ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'أدخل كلمة المرور الحالية'
                      : 'Saisissez votre mot de passe actuel'
                  }
                  className="w-full h-10 ps-3.5 pe-10 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none text-start"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPass(!showCurrentPass)}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-900 dark:text-white block mb-1">
                  {lang === 'ar' ? 'كلمة المرور الجديدة' : 'Nouveau mot de passe'} *
                </label>
                <div className="relative">
                  <input
                    type={showNewPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={
                      lang === 'ar'
                        ? '6 أحرف على الأقل'
                        : 'Au moins 6 caractères'
                    }
                    className="w-full h-10 ps-3.5 pe-10 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none text-start"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass(!showNewPass)}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-900 dark:text-white block mb-1">
                  {lang === 'ar' ? 'تأكيد كلمة المرور' : 'Confirmer le mot de passe'} *
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={
                      lang === 'ar'
                        ? 'أعد إدخال كلمة المرور الجديدة'
                        : 'Confirmez le nouveau mot de passe'
                    }
                    className="w-full h-10 ps-3.5 pe-10 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none text-start"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPass(!showConfirmPass)}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={
                  isSubmittingPassword ||
                  !currentPassword ||
                  !newPassword ||
                  !confirmPassword
                }
                className="h-10 px-5 rounded-xl bg-[#007AFF] hover:bg-[#0066CC] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-sm active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
              >
                {isSubmittingPassword ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <KeyRound className="w-4 h-4" />
                )}
                <span>
                  {lang === 'ar'
                    ? 'تحديث كلمة المرور'
                    : 'Mettre à jour le mot de passe'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
