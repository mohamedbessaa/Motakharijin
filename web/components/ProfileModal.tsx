'use client';

import React, { useState, useEffect } from 'react';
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
  Globe,
} from 'lucide-react';
import { IOSSheet } from '@/components/IOSSheet';
import { useLanguage } from '@/components/LanguageProvider';
import { User, Role } from '@/lib/types';
import { fetchUserProfile, updatePassword, getStoredUser } from '@/lib/api';
import { HotkeySettingsSection } from '@/components/HotkeySettingsSection';
import { FocusHotkeysConfig } from '@/hooks/use-focus-hotkeys';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser?: User | null;
  onHotkeysUpdated?: (hotkeys: FocusHotkeysConfig) => void;
}

const ROLE_LABELS: Record<Role, { fr: string; ar: string; badgeClass: string }> = {
  CENTRAL_ADMIN: {
    fr: 'Administrateur Central',
    ar: 'المسؤول المركزي',
    badgeClass: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800',
  },
  CENTRAL_AUDITOR: {
    fr: 'Auditeur Central SDED',
    ar: 'مدقق مركزي SDED',
    badgeClass: 'bg-blue-50 text-[#007AFF] dark:bg-blue-950/60 dark:text-[#0A84FF] border-blue-200 dark:border-blue-800',
  },
  SUB_AUDITOR: {
    fr: 'Sous-Auditeur Délégué',
    ar: 'مدقق منتدب',
    badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  },
  CENTER_LICENCE: {
    fr: 'Opérateur de Centre — Licence (L3)',
    ar: 'مشغل المركز الجامعي — ليسانس (L3)',
    badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
  CENTER_MASTER: {
    fr: 'Opérateur de Centre — Master (M2)',
    ar: 'مشغل المركز الجامعي — ماستر (M2)',
    badgeClass: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-800',
  },
  SUPER_OPERATOR: {
    fr: 'Directeur de centre',
    ar: 'مدير المركز',
    badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
  },
};

export function ProfileModal({
  isOpen,
  onClose,
  currentUser,
  onHotkeysUpdated,
}: ProfileModalProps) {
  const { lang, setLang, dir, toggleLanguage, t, isRtl } = useLanguage();
  const language = lang;

  const [profile, setProfile] = useState<User | null>(currentUser || null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);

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

  // Fetch updated profile on modal open
  useEffect(() => {
    if (isOpen) {
      setPasswordError(null);
      setPasswordSuccess(null);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

      const fallback = currentUser || getStoredUser();
      if (fallback) setProfile(fallback);

      setIsLoadingProfile(true);
      fetchUserProfile()
        .then((data) => {
          if (data) setProfile(data);
        })
        .catch(() => {
          // Keep fallback
        })
        .finally(() => {
          setIsLoadingProfile(false);
        });
    }
  }, [isOpen, currentUser]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError(t('currentPasswordPlaceholder'));
      return;
    }

    if (newPassword.length < 6) {
      setPasswordError(t('passwordTooShort'));
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError(t('passwordMismatch'));
      return;
    }

    if (currentPassword === newPassword) {
      setPasswordError(t('passwordSameAsCurrent'));
      return;
    }

    setIsSubmittingPassword(true);
    try {
      const res = await updatePassword(currentPassword, newPassword);
      setPasswordSuccess(res.message || t('passwordSuccess'));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPasswordError(err?.message || 'Erreur lors de la mise à jour du mot de passe.');
    } finally {
      setIsSubmittingPassword(false);
    }
  };

  const roleMeta = profile?.role ? ROLE_LABELS[profile.role] : null;
  const roleText = roleMeta ? (language === 'ar' ? roleMeta.ar : roleMeta.fr) : profile?.role || 'Utilisateur';

  return (
    <IOSSheet
      isOpen={isOpen}
      onClose={onClose}
      title={t('profileTitle')}
      subtitle={t('profileSubtitle')}
    >
      <div className="space-y-6 pb-6 text-slate-900 dark:text-white" dir={dir}>
        {/* Top Header Card with User Avatar & Role */}
        <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#007AFF] to-[#5856D6] text-white flex items-center justify-center text-lg font-bold shadow-md shrink-0 border border-white/20 dark:border-white/10">
                {profile?.fullName ? profile.fullName.charAt(0).toUpperCase() : 'U'}
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  {profile?.fullName || 'Utilisateur Motakharijin'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#98989D] font-mono truncate">
                  @{profile?.username || 'utilisateur'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            {roleMeta && (
              <span className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border ${roleMeta.badgeClass}`}>
                {roleText}
              </span>
            )}
            <span className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>{t('active')}</span>
            </span>
          </div>
        </div>

        {/* Detailed User Information Card */}
        <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-[#007AFF]/15 text-[#007AFF] flex items-center justify-center">
              <UserCircle className="w-4 h-4" />
            </div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              {t('accountInfo')}
            </h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-800">
              <span className="text-[11px] text-slate-500 dark:text-[#98989D] block mb-0.5">
                {t('fullName')}
              </span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {profile?.fullName || '—'}
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-800">
              <span className="text-[11px] text-slate-500 dark:text-[#98989D] block mb-0.5">
                {t('username')}
              </span>
              <span className="font-mono font-bold text-[#007AFF]">
                {profile?.username || '—'}
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-800">
              <span className="text-[11px] text-slate-500 dark:text-[#98989D] block mb-0.5">
                {t('email')}
              </span>
              <span className="font-medium text-slate-900 dark:text-white">
                {profile?.email || 'Non renseigné'}
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-800">
              <span className="text-[11px] text-slate-500 dark:text-[#98989D] block mb-0.5 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-slate-400" />
                <span>{t('lastLogin')}</span>
              </span>
              <span className="font-medium text-slate-900 dark:text-white">
                {profile?.lastLoginAt
                  ? new Date(profile.lastLoginAt).toLocaleString(language === 'ar' ? 'ar-DZ' : 'fr-FR', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })
                  : t('neverLoggedIn')}
              </span>
            </div>
          </div>

          {/* Regional Center & Auditor Scopes Section */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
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
                        : t('assignedCenter')}
                    </span>
                  </span>

                  {profile?.center ? (
                    <div className="p-3 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-xs text-slate-900 dark:text-white">
                          {isRtl ? (profile.center.nameAr || profile.center.nameFr) : (profile.center.nameFr || profile.center.nameAr)}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-[#98989D] font-arabic mt-0.5">
                          {isRtl ? profile.center.nameFr : profile.center.nameAr}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-[#007AFF]/15 text-[#007AFF]">
                        {profile.center.code}
                      </span>
                    </div>
                  ) : isSubAuditor ? (
                    <div className="p-3 rounded-2xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200/80 dark:border-teal-800/60 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                          <Layers className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-semibold text-xs text-slate-900 dark:text-white">
                            {isRtl ? 'نطاقات تدقيق متعددة (مدقق منتدب)' : 'Périmètres Multiples (Délégué)'}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {scopesCount > 0
                              ? (isRtl
                                  ? `${scopesCount} نطاق جهوي معين`
                                  : `${scopesCount} périmètre${scopesCount > 1 ? 's' : ''} rattaché${scopesCount > 1 ? 's' : ''}`)
                              : (isRtl
                                  ? 'في انتظار تعيين النطاقات'
                                  : 'En attente d’assignation')}
                          </p>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/25">
                        {scopesCount > 0 ? `${scopesCount} ${isRtl ? 'نطاق' : 'périmètres'}` : (isRtl ? 'منتدب' : 'Délégué')}
                      </span>
                    </div>
                  ) : (
                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                          <ShieldCheck className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {isRtl ? 'الإدارة المركزية (SDED)' : 'Administration Centrale (SDED)'}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {isRtl ? 'المقر الرئيسي لجامعة التكوين المتواصل' : "Siège Central de l'UFC (Dely Ibrahim)"}
                          </p>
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

            {/* Scopes for Sub-Auditors */}
            {profile?.auditorScopes && profile.auditorScopes.length > 0 && (
              <div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-[#98989D] block mb-1.5 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#5856D6]" />
                  <span>{t('auditScopes')}</span>
                </span>
                <div className="space-y-1.5 max-h-36 overflow-y-auto pe-1">
                  {profile.auditorScopes.map((scope) => (
                    <div
                      key={scope.id}
                      className="p-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                    >
                      <span className="font-medium text-slate-900 dark:text-white">
                        {isRtl ? (scope.center?.nameAr || scope.center?.nameFr || `مركز #${scope.centerId}`) : (scope.center?.nameFr || `Centre #${scope.centerId}`)}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#5856D6]/15 text-[#5856D6]">
                        {scope.level}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Preferences / Language Section */}
        <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-blue-500/15 text-[#007AFF] dark:text-[#0A84FF] flex items-center justify-center">
              <Languages className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                {lang === 'ar' ? 'التفضيلات / اللغة' : 'Préférences / Langue'}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-[#98989D]">
                {lang === 'ar'
                  ? 'اختر لغة واجهة النظام (الفرنسية أو العربية مع الدعم الكامل لاتجاه الكتابة)'
                  : "Choisissez la langue de l'interface (Français ou Arabe avec support RTL complet)"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {/* Option 1: Français */}
            <button
              type="button"
              onClick={() => setLang('fr')}
              className={`p-3.5 rounded-2xl border transition-all text-start flex items-center justify-between active:scale-[0.98] ${
                lang === 'fr'
                  ? 'bg-blue-50/70 dark:bg-blue-950/30 border-[#007AFF] text-slate-900 dark:text-white shadow-xs ring-1 ring-[#007AFF]'
                  : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-lg bg-black/5 dark:bg-white/10 font-mono">
                  FR
                </span>
                <div>
                  <p className="text-xs font-bold">Français</p>
                  <p className="text-[10px] text-slate-500 dark:text-[#98989D]">Langue de travail</p>
                </div>
              </div>
              {lang === 'fr' && (
                <div className="w-5 h-5 rounded-full bg-[#007AFF] text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </div>
              )}
            </button>

            {/* Option 2: العربية */}
            <button
              type="button"
              onClick={() => setLang('ar')}
              className={`p-3.5 rounded-2xl border transition-all text-start flex items-center justify-between active:scale-[0.98] ${
                lang === 'ar'
                  ? 'bg-blue-50/70 dark:bg-blue-950/30 border-[#007AFF] text-slate-900 dark:text-white shadow-xs ring-1 ring-[#007AFF]'
                  : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-black/5 dark:bg-white/10 font-arabic">
                  عربي
                </span>
                <div>
                  <p className="text-xs font-bold font-arabic">العربية</p>
                  <p className="text-[10px] text-slate-500 dark:text-[#98989D] font-arabic">اللغة الوطنية (RTL)</p>
                </div>
              </div>
              {lang === 'ar' && (
                <div className="w-5 h-5 rounded-full bg-[#007AFF] text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </div>
              )}
            </button>
          </div>
        </div>

        {/* Hotkey Customization Section (Auditors & Sub-Auditors) */}
        {(profile?.role === 'CENTRAL_AUDITOR' ||
          profile?.role === 'SUB_AUDITOR' ||
          profile?.role === 'CENTRAL_ADMIN') && (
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
              if (onHotkeysUpdated) {
                onHotkeysUpdated(newHotkeys);
              }
            }}
          />
        )}

        {/* Password Reset Section */}
        <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 shadow-none space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                {t('securityTitle')}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-[#98989D]">
                {t('securitySubtitle')}
              </p>
            </div>
          </div>

          {passwordSuccess && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-300 animate-fadeIn">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{passwordSuccess}</span>
            </div>
          )}

          {passwordError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 flex items-center gap-2.5 text-xs text-rose-800 dark:text-rose-300 animate-fadeIn">
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="space-y-3 pt-1">
            {/* Current Password */}
            <div>
              <label className="text-[11px] font-semibold text-slate-900 dark:text-white block mb-1">
                {t('currentPassword')} *
              </label>
              <div className="relative">
                <input
                  type={showCurrentPass ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder={t('currentPasswordPlaceholder')}
                  className="w-full h-10 ps-3.5 pe-10 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none text-start"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPass(!showCurrentPass)}
                  title={showCurrentPass ? t('hidePassword') : t('showPassword')}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* New Password */}
            <div>
              <label className="text-[11px] font-semibold text-slate-900 dark:text-white block mb-1">
                {t('newPassword')} *
              </label>
              <div className="relative">
                <input
                  type={showNewPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={t('newPasswordPlaceholder')}
                  className="w-full h-10 ps-3.5 pe-10 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none text-start"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass(!showNewPass)}
                  title={showNewPass ? t('hidePassword') : t('showPassword')}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Confirm New Password */}
            <div>
              <label className="text-[11px] font-semibold text-slate-900 dark:text-white block mb-1">
                {t('confirmPassword')} *
              </label>
              <div className="relative">
                <input
                  type={showConfirmPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t('confirmPasswordPlaceholder')}
                  className="w-full h-10 ps-3.5 pe-10 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-1 focus:ring-[#007AFF] outline-none text-start"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPass(!showConfirmPass)}
                  title={showConfirmPass ? t('hidePassword') : t('showPassword')}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isSubmittingPassword || !currentPassword || !newPassword || !confirmPassword}
                className="h-10 px-5 rounded-2xl bg-[#007AFF] hover:bg-[#0066CC] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-md active:scale-95 transition-all flex items-center gap-2"
              >
                {isSubmittingPassword ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <KeyRound className="w-4 h-4" />
                )}
                <span>{t('updatePasswordButton')}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </IOSSheet>
  );
}
