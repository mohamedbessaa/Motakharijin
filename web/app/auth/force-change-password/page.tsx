'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  Lock,
  KeyRound,
  ShieldCheck,
  Eye,
  EyeOff,
  Check,
  AlertCircle,
  Loader2,
  LogOut,
  ArrowRight,
  ArrowLeft,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '@/providers/auth-provider';
import { useLanguage } from '@/lib/i18n';
import { LanguageToggle } from '@/components/LanguageToggle';
import { ThemeToggle } from '@/components/ThemeToggle';
import { updateInitialPassword, setStoredAuth } from '@/lib/api';

export default function ForceChangePasswordPage() {
  const router = useRouter();
  const { lang, dir, isRtl } = useLanguage();
  const { user, token, isInitializing, isAuthenticated, login, logout } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  // Redirect users if not logged in or if password change is not required
  useEffect(() => {
    if (!isInitializing) {
      if (!isAuthenticated || !user) {
        router.replace('/');
        return;
      }
      if (user.mustChangePassword === false) {
        redirectByRole(user.role);
      }
    }
  }, [isInitializing, isAuthenticated, user, router]);

  const redirectByRole = (role: string) => {
    router.refresh();
    switch (role) {
      case 'CENTRAL_ADMIN':
        router.push('/dashboard/admin');
        break;
      case 'CENTRAL_AUDITOR':
      case 'SUB_AUDITOR':
        router.push('/dashboard/audit?mode=list');
        break;
      case 'SUPER_OPERATOR':
        router.push('/dashboard/super-operator');
        break;
      case 'CENTER_LICENCE':
      case 'CENTER_MASTER':
        router.push('/dashboard/center?mode=list');
        break;
      default:
        router.push('/dashboard/center?mode=list');
        break;
    }
    router.refresh();
  };

  // Live password validation criteria
  const hasMinLength = newPassword.length >= 8;
  const hasLetterAndNumber = /^(?=.*[A-Za-z])(?=.*\d)/.test(newPassword);
  const isDifferentFromCurrent = currentPassword.length > 0 && newPassword.length > 0 && newPassword !== currentPassword;
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  const isFormValid = useMemo(() => {
    return (
      currentPassword.trim().length > 0 &&
      hasMinLength &&
      hasLetterAndNumber &&
      isDifferentFromCurrent &&
      passwordsMatch
    );
  }, [currentPassword, hasMinLength, hasLetterAndNumber, isDifferentFromCurrent, passwordsMatch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!currentPassword) {
      setErrorMessage(
        lang === 'ar'
          ? 'يرجى إدخال كلمة المرور المؤقتة الحالية.'
          : 'Veuillez renseigner votre mot de passe temporaire actuel.',
      );
      return;
    }

    if (!hasMinLength) {
      setErrorMessage(
        lang === 'ar'
          ? 'يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل.'
          : 'Le nouveau mot de passe doit comporter au moins 8 caractères.',
      );
      return;
    }

    if (!hasLetterAndNumber) {
      setErrorMessage(
        lang === 'ar'
          ? 'يجب أن تحتوي كلمة المرور على حرف واحد ورقم واحد على الأقل.'
          : 'Le mot de passe doit contenir au moins une lettre et un chiffre.',
      );
      return;
    }

    if (!isDifferentFromCurrent) {
      setErrorMessage(
        lang === 'ar'
          ? 'يجب أن تكون كلمة المرور الجديدة مختلفة عن كلمة المرور الحالية.'
          : 'Le nouveau mot de passe doit être différent du mot de passe temporaire actuel.',
      );
      return;
    }

    if (!passwordsMatch) {
      setErrorMessage(
        lang === 'ar'
          ? 'كلمتا المرور غير متطابقتين.'
          : 'La confirmation ne correspond pas au nouveau mot de passe.',
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await updateInitialPassword(currentPassword, newPassword);

      if (!response.success) {
        throw new Error(response.message || 'Échec de mise à jour du mot de passe');
      }

      const refreshedToken = response.accessToken || response.access_token || token;
      const refreshedUser = response.user || {
        ...user!,
        mustChangePassword: false,
      };

      // The API refreshed the HttpOnly session cookie; keep only the updated profile
      setStoredAuth(null, refreshedUser);
      login(refreshedToken || '', refreshedUser);

      setIsSuccess(true);

      setTimeout(() => {
        redirectByRole(refreshedUser.role);
      }, 1200);
    } catch (err: any) {
      setErrorMessage(
        err.message ||
          (lang === 'ar'
            ? 'تعذر تحديث كلمة المرور. يرجى التحقق من صحة البيانات والمحاولة مجددا.'
            : 'Impossible de mettre à jour le mot de passe. Veuillez vérifier vos données et réessayer.'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await logout();
  };

  if (isInitializing) {
    return (
      <div
        className="min-h-screen flex flex-col justify-center items-center bg-[#F2F2F7] dark:bg-black text-[#1C1C1E] dark:text-white"
        dir={dir}
      >
        <Loader2 className="w-8 h-8 animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
      </div>
    );
  }

  return (
    <div
      className="relative min-h-screen w-full flex flex-col justify-between items-center bg-[#F2F2F7] dark:bg-black text-[#1C1C1E] dark:text-white transition-colors duration-300 overflow-x-hidden selection:bg-[#007AFF]/25 selection:text-white"
      dir={dir}
    >
      {/* Ambient Cupertino Lighting Backdrops */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-[20%] -left-[10%] w-[60vw] h-[60vw] rounded-full bg-gradient-to-br from-[#007AFF]/15 to-[#AF52DE]/10 dark:from-[#0A84FF]/20 dark:to-[#BF5AF2]/15 blur-[120px]" />
        <div className="absolute -bottom-[20%] -right-[10%] w-[55vw] h-[55vw] rounded-full bg-gradient-to-tl from-[#34C759]/10 to-[#007AFF]/15 dark:from-[#30D158]/15 dark:to-[#0A84FF]/20 blur-[130px]" />
      </div>

      {/* Top Bar: Brand Identifier, Controls & Logout */}
      <header className="w-full max-w-6xl px-6 py-6 flex items-center justify-between z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-1.5 flex items-center justify-center shadow-sm ring-1 ring-black/5 dark:ring-white/10">
            <Image
              src="/images/ufc-logo.png"
              alt="UFC"
              width={40}
              height={40}
              unoptimized
              className="w-full h-full object-contain"
            />
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              {lang === 'ar' ? 'جامعة التكوين المتواصل' : 'Université Formation Continue'}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-zinc-400 font-medium">
              SDED • Motakharijin
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <LanguageToggle size="sm" />
          <ThemeToggle />
          <button
            type="button"
            onClick={handleLogout}
            title={lang === 'ar' ? 'تسجيل الخروج' : 'Déconnexion'}
            aria-label={lang === 'ar' ? 'تسجيل الخروج' : 'Déconnexion'}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-slate-200/80 hover:bg-slate-300/80 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-300/70 dark:border-zinc-800 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {lang === 'ar' ? 'تسجيل الخروج' : 'Déconnexion'}
            </span>
          </button>
        </div>
      </header>

      {/* Main Centered Cupertino Card Wrapper (Fully Transparent) */}
      <div className="w-full max-w-xl px-4 py-8 my-auto z-10 bg-transparent dark:bg-transparent border-0 border-none shadow-none">
        <div className="w-full bg-white/95 dark:bg-zinc-950/80 backdrop-blur-2xl rounded-3xl sm:rounded-[32px] border border-slate-200/80 dark:border-zinc-800/60 shadow-2xl p-7 sm:p-10 transition-all duration-300">
          {/* Card Header & Shield Icon */}
          <div className="flex flex-col items-center text-center mb-8">
            <div className="w-16 h-16 rounded-3xl bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mb-4 shadow-inner ring-4 ring-amber-500/5">
              <KeyRound className="w-8 h-8 text-amber-600 dark:text-amber-400 stroke-[1.8]" />
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {lang === 'ar'
                ? 'تحديد كلمة المرور الشخصية'
                : 'Initialisation du Mot de Passe'}
            </h1>

            <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-2 max-w-md leading-relaxed">
              {lang === 'ar'
                ? 'تم إنشاء حسابك بكلمة مرور مؤقتة من طرف الإدارة. لحماية أمان المنصة، يجب عليك تعيين كلمة مرور شخصية قوية للمتابعة.'
                : 'Votre compte a été initialisé avec un mot de passe temporaire. Par mesure de sécurité, veuillez définir un nouveau mot de passe permanent pour continuer.'}
            </p>

            {/* Authenticated User Identity Pill */}
            {user && (
              <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-100 dark:bg-zinc-900 border-0 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                <UserIcon className="w-3.5 h-3.5 text-[#007AFF] dark:text-[#0A84FF]" />
                <span className="font-mono">{user.username}</span>
                <span className="text-slate-400 dark:text-zinc-600">•</span>
                <span className="truncate max-w-[200px]">{user.fullName}</span>
              </div>
            )}
          </div>

          {/* Success Banner */}
          {isSuccess && (
            <div
              role="status"
              className="mb-6 p-4 rounded-2xl bg-emerald-500/15 dark:bg-emerald-500/20 border border-emerald-500/40 text-emerald-900 dark:text-emerald-300 text-xs flex items-center gap-3 animate-fadeIn"
            >
              <div className="w-7 h-7 rounded-xl bg-emerald-500/20 flex items-center justify-center shrink-0">
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="flex flex-col">
                <span className="font-bold">
                  {lang === 'ar'
                    ? 'تم تحديث كلمة المرور بنجاح'
                    : 'Mot de passe initialisé avec succès'}
                </span>
                <span className="text-[11px] opacity-90">
                  {lang === 'ar'
                    ? 'جاري توجيهك إلى واجهة العمل الخاصة بك...'
                    : 'Redirection sécurisée vers votre espace de travail...'}
                </span>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <div
              role="alert"
              className="mb-6 p-3.5 rounded-2xl bg-rose-500/15 dark:bg-rose-500/20 border border-rose-600/30 dark:border-rose-500/40 text-rose-800 dark:text-rose-300 text-xs flex items-center gap-2.5 animate-fadeIn"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span className="font-medium">{errorMessage}</span>
            </div>
          )}

          {/* Password Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* 1. Temporary Current Password */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 text-start">
                {lang === 'ar'
                  ? 'كلمة المرور المؤقتة الحالية'
                  : 'Mot de passe temporaire actuel'}
              </label>
              <div
                className={`group relative flex items-center rounded-2xl border border-slate-200/90 dark:border-zinc-800/90 bg-slate-50/70 dark:bg-zinc-900/60 transition-all duration-200 focus-within:border-transparent focus-within:ring-2 focus-within:ring-[#007AFF] dark:focus-within:ring-[#0A84FF] focus-within:bg-white dark:focus-within:bg-black shadow-xs ${
                  isSubmitting || isSuccess ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                <div className="absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center text-slate-400 dark:text-zinc-500 group-focus-within:text-[#007AFF] dark:group-focus-within:text-[#0A84FF] transition-colors duration-200">
                  <Lock className="w-4 h-4 stroke-[1.8]" />
                </div>
                <input
                  type={showCurrentPassword ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'أدخل كلمة المرور المسلمة لك'
                      : 'Mot de passe temporaire'
                  }
                  required
                  autoComplete="current-password"
                  disabled={isSubmitting || isSuccess}
                  className="w-full h-11 ps-10 pe-11 bg-transparent text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword((prev) => !prev)}
                  tabIndex={-1}
                  className="absolute end-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 dark:text-zinc-500 hover:text-slate-600 dark:hover:text-zinc-300 transition-colors"
                >
                  {showCurrentPassword ? (
                    <EyeOff className="w-4 h-4 stroke-[1.8]" />
                  ) : (
                    <Eye className="w-4 h-4 stroke-[1.8]" />
                  )}
                </button>
              </div>
            </div>

            {/* 2. New Password */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 text-start">
                {lang === 'ar'
                  ? 'كلمة المرور الجديدة'
                  : 'Nouveau mot de passe permanent'}
              </label>
              <div
                className={`group relative flex items-center rounded-2xl border border-slate-200/90 dark:border-zinc-800/90 bg-slate-50/70 dark:bg-zinc-900/60 transition-all duration-200 focus-within:border-transparent focus-within:ring-2 focus-within:ring-[#007AFF] dark:focus-within:ring-[#0A84FF] focus-within:bg-white dark:focus-within:bg-black shadow-xs ${
                  isSubmitting || isSuccess ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                <div className="absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center text-slate-400 dark:text-zinc-500 group-focus-within:text-[#007AFF] dark:group-focus-within:text-[#0A84FF] transition-colors duration-200">
                  <KeyRound className="w-4 h-4 stroke-[1.8]" />
                </div>
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? '8 أحرف على الأقل، حرف ورقم'
                      : '8 caractères min., lettre et chiffre'
                  }
                  required
                  autoComplete="new-password"
                  disabled={isSubmitting || isSuccess}
                  className="w-full h-11 ps-10 pe-11 bg-transparent text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  tabIndex={-1}
                  className="absolute end-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 dark:text-zinc-500 hover:text-slate-600 dark:hover:text-zinc-300 transition-colors"
                >
                  {showNewPassword ? (
                    <EyeOff className="w-4 h-4 stroke-[1.8]" />
                  ) : (
                    <Eye className="w-4 h-4 stroke-[1.8]" />
                  )}
                </button>
              </div>
            </div>

            {/* 3. Confirm New Password */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 text-start">
                {lang === 'ar'
                  ? 'تأكيد كلمة المرور الجديدة'
                  : 'Confirmer le nouveau mot de passe'}
              </label>
              <div
                className={`group relative flex items-center rounded-2xl border border-slate-200/90 dark:border-zinc-800/90 bg-slate-50/70 dark:bg-zinc-900/60 transition-all duration-200 focus-within:border-transparent focus-within:ring-2 focus-within:ring-[#007AFF] dark:focus-within:ring-[#0A84FF] focus-within:bg-white dark:focus-within:bg-black shadow-xs ${
                  isSubmitting || isSuccess ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                <div className="absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center text-slate-400 dark:text-zinc-500 group-focus-within:text-[#007AFF] dark:group-focus-within:text-[#0A84FF] transition-colors duration-200">
                  <ShieldCheck className="w-4 h-4 stroke-[1.8]" />
                </div>
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'أعد إدخال كلمة المرور للتأكيد'
                      : 'Répétez le nouveau mot de passe'
                  }
                  required
                  autoComplete="new-password"
                  disabled={isSubmitting || isSuccess}
                  className="w-full h-11 ps-10 pe-11 bg-transparent text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  tabIndex={-1}
                  className="absolute end-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 dark:text-zinc-500 hover:text-slate-600 dark:hover:text-zinc-300 transition-colors"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4 stroke-[1.8]" />
                  ) : (
                    <Eye className="w-4 h-4 stroke-[1.8]" />
                  )}
                </button>
              </div>
            </div>

            {/* Live Password Criteria Badges */}
            <div className="p-4 rounded-2xl bg-slate-100/70 dark:bg-zinc-900/50 border border-slate-200/80 dark:border-zinc-800/80 space-y-2">
              <span className="block text-[11px] font-bold text-slate-600 dark:text-zinc-400 uppercase tracking-wider">
                {lang === 'ar' ? 'معايير الأمان الإلزامية' : 'Critères de conformité'}
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                {/* Rule 1: Min 8 chars */}
                <div className="flex items-center gap-2">
                  <div
                    className={`w-4 h-4 rounded-full flex items-center justify-center transition-colors ${
                      hasMinLength
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-300 dark:bg-zinc-800 text-slate-500 dark:text-zinc-500'
                    }`}
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </div>
                  <span
                    className={
                      hasMinLength
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : 'text-slate-500 dark:text-zinc-400'
                    }
                  >
                    {lang === 'ar' ? '8 أحرف على الأقل' : 'Au moins 8 caractères'}
                  </span>
                </div>

                {/* Rule 2: Letter and number */}
                <div className="flex items-center gap-2">
                  <div
                    className={`w-4 h-4 rounded-full flex items-center justify-center transition-colors ${
                      hasLetterAndNumber
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-300 dark:bg-zinc-800 text-slate-500 dark:text-zinc-500'
                    }`}
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </div>
                  <span
                    className={
                      hasLetterAndNumber
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : 'text-slate-500 dark:text-zinc-400'
                    }
                  >
                    {lang === 'ar' ? 'حرف ورقم على الأقل' : 'Lettre et chiffre requis'}
                  </span>
                </div>

                {/* Rule 3: Passwords match */}
                <div className="flex items-center gap-2">
                  <div
                    className={`w-4 h-4 rounded-full flex items-center justify-center transition-colors ${
                      passwordsMatch
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-300 dark:bg-zinc-800 text-slate-500 dark:text-zinc-500'
                    }`}
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </div>
                  <span
                    className={
                      passwordsMatch
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : 'text-slate-500 dark:text-zinc-400'
                    }
                  >
                    {lang === 'ar' ? 'تطابق كلمتي المرور' : 'Mots de passe identiques'}
                  </span>
                </div>

                {/* Rule 4: Different from old */}
                <div className="flex items-center gap-2">
                  <div
                    className={`w-4 h-4 rounded-full flex items-center justify-center transition-colors ${
                      isDifferentFromCurrent
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-300 dark:bg-zinc-800 text-slate-500 dark:text-zinc-500'
                    }`}
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </div>
                  <span
                    className={
                      isDifferentFromCurrent
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : 'text-slate-500 dark:text-zinc-400'
                    }
                  >
                    {lang === 'ar' ? 'مختلف عن المؤقت' : 'Différent du temporaire'}
                  </span>
                </div>
              </div>
            </div>

            {/* Submit Action Button */}
            <button
              type="submit"
              disabled={!isFormValid || isSubmitting || isSuccess}
              className={`w-full h-12 rounded-2xl flex items-center justify-center gap-2 font-semibold text-sm transition-all duration-200 cursor-pointer ${
                isFormValid && !isSubmitting && !isSuccess
                  ? 'bg-[#007AFF] dark:bg-[#0A84FF] hover:bg-[#0062CC] dark:hover:bg-[#0071E3] text-white shadow-lg shadow-[#007AFF]/25 active:scale-[0.98]'
                  : 'bg-slate-200 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500 cursor-not-allowed'
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {lang === 'ar' ? 'جارٍ الحفظ والتحقق...' : 'Mise à jour en cours...'}
                  </span>
                </>
              ) : isSuccess ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>
                    {lang === 'ar' ? 'تم التحديث بنجاح' : 'Mot de passe mis à jour'}
                  </span>
                </>
              ) : (
                <>
                  <span>
                    {lang === 'ar'
                      ? 'حفظ كلمة المرور والدخول'
                      : 'Enregistrer et accéder à la plateforme'}
                  </span>
                  {isRtl ? (
                    <ArrowLeft className="w-4 h-4" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Footer Legal Row */}
      <footer className="w-full max-w-6xl px-6 py-6 text-center text-xs text-slate-400 dark:text-zinc-600 z-10">
        <span>
          {lang === 'ar'
            ? 'الجمهورية الجزائرية الديمقراطية الشعبية • وزارة التعليم العالي والبحث العلمي • جامعة التكوين المتواصل'
            : 'République Algérienne Démocratique et Populaire • MESRS • Université de la Formation Continue'}
        </span>
      </footer>
    </div>
  );
}
