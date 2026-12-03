'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import {
  setStoredAuth,
  getStoredUser,
  getApiBaseUrl,
} from '@/lib/api';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LanguageToggle } from '@/components/LanguageToggle';
import { useLanguage } from '@/lib/i18n';
import { useAuth } from '@/providers/auth-provider';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldAlert,
  Loader2,
} from 'lucide-react';

export default function UnifiedLoginPage() {
  const router = useRouter();
  const { lang, dir, isRtl, t } = useLanguage();
  const { login } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const existingUser = getStoredUser();
    if (existingUser?.role) {
      if (existingUser.mustChangePassword) {
        router.push('/auth/force-change-password');
        return;
      }
      redirectByRole(existingUser.role);
    }
  }, []);

  const redirectByRole = (role: string) => {
    // A single replace() navigation: the extra refresh() calls before/after the push
    // could race with it and make the page flicker without moving.
    switch (role) {
      case 'CENTRAL_ADMIN':
        router.replace('/dashboard/admin');
        break;
      case 'CENTRAL_AUDITOR':
      case 'SUB_AUDITOR':
        router.replace('/dashboard/audit?mode=list');
        break;
      case 'SUPER_OPERATOR':
        router.replace('/dashboard/super-operator');
        break;
      case 'CENTER_LICENCE':
      case 'CENTER_MASTER':
      default:
        router.replace('/dashboard/center?mode=list');
        break;
    }
  };

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const targetUser = username.trim();
    const targetPass = password;

    if (!targetUser || !targetPass) {
      setErrorMessage(
        lang === 'ar'
          ? 'يرجى إدخال اسم المستخدم وكلمة المرور للمتابعة.'
          : "Veuillez renseigner votre nom d'utilisateur et mot de passe.",
      );
      return;
    }

    setErrorMessage(null);
    setIsLoading(true);

    try {
      const response = await fetch(`${getApiBaseUrl()}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          username: targetUser,
          password: targetPass,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.message ||
          data?.error ||
          t('loginErrorInvalid'),
        );
      }

      const token = data.accessToken || data.access_token;
      setStoredAuth(token, data.user);
      login(token, data.user);
      if (data.user?.mustChangePassword) {
        router.replace('/auth/force-change-password');
        return;
      }
      redirectByRole(data.user.role);
    } catch (err: any) {
      setErrorMessage(err.message || t('loginErrorInvalid'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="relative min-h-screen w-full flex flex-col lg:grid lg:grid-cols-2 bg-[#F2F2F7] dark:bg-[#000000] text-[#1C1C1E] dark:text-white transition-colors duration-300 overflow-x-hidden selection:bg-[#007AFF]/25 selection:text-white"
      dir={dir}
    >
      {/* ========================================================================= */}
      {/* LEFT / VISUAL PANE (BRANDING & ATMOSPHERIC IMAGERY) */}
      {/* ========================================================================= */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#070A10] via-[#0D1424] to-[#050811] text-white p-8 sm:p-12 lg:p-16 flex flex-col justify-between min-h-[460px] lg:min-h-screen border-b lg:border-b-0 lg:border-r rtl:lg:border-r-0 rtl:lg:border-l border-slate-800/80">
        {/* Ambient atmospheric lighting gradients */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute -top-[20%] -start-[10%] w-[55vw] h-[55vw] max-w-[650px] max-h-[650px] rounded-full bg-gradient-to-br from-[#007AFF]/25 to-[#5856D6]/15 blur-[120px]" />
          <div className="absolute -bottom-[20%] -end-[10%] w-[50vw] h-[50vw] max-w-[600px] max-h-[600px] rounded-full bg-gradient-to-tl from-[#30D158]/15 via-[#0A84FF]/20 to-transparent blur-[130px]" />
          <div className="absolute top-[40%] start-[30%] w-[35vw] h-[35vw] max-w-[400px] max-h-[400px] rounded-full bg-indigo-500/10 blur-[100px]" />

          {/* Micro-dot matrix grid overlay for ministerial security aesthetic */}
          <div
            className="absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.8) 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          />
        </div>

        {/* Top Institutional Header */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-xl border border-white/20 p-1 flex items-center justify-center shrink-0 shadow-lg shadow-black/40 ring-1 ring-white/10">
              <Image
                src="/images/ufc-logo.png"
                alt="UFC Logo"
                width={96}
                height={96}
                unoptimized
                className="w-full h-full object-contain scale-[1.12]"
                priority
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-bold tracking-tight text-white uppercase">
                  {lang === 'ar' ? 'جامعة التكوين المتواصل' : 'Université de la Formation Continue'}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A84FF]/20 text-[#64D2FF] border border-[#0A84FF]/30 tracking-wider">
                  MESRS
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-medium tracking-tight">
                {lang === 'ar'
                  ? 'المديرية الفرعية للتعليم عن بعد • SDED'
                  : 'Sous-Direction de l’Enseignement à Distance • SDED'}
              </p>
            </div>
          </div>
        </div>

        {/* Core Visual Presentation (Branding Centerpiece) */}
        <div className="relative z-10 my-auto py-8 lg:py-12 max-w-xl">
          {/* Primary Platform Title */}
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight mb-4">
            {lang === 'ar' ? 'المتخرجين • Motakharijin' : 'Motakharijin • المتخرجين'}
          </h1>

          {/* Primary Subtitle */}
          <p className="text-base sm:text-lg text-slate-300 font-medium leading-relaxed text-balance">
            {lang === 'ar'
              ? 'مراقبة المطابقة الأكاديمية، الرقمنة والتوثيق الرقمي للمتخرجين'
              : 'Contrôle de conformité académique, numérisation et scellement numérique'}
          </p>
        </div>

        {/* Visual Pane Legal Footer */}
        <div className="relative z-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            {lang === 'ar'
              ? 'الجمهورية الجزائرية الديمقراطية الشعبية • وزارة التعليم العالي والبحث العلمي'
              : 'Rép. Algérienne Démocratique et Populaire • MESRS'}
          </span>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* RIGHT / FORM PANE (AUTHENTICATION ZONE) */}
      {/* ========================================================================= */}
      <section className="relative flex flex-col justify-between items-center p-6 sm:p-10 lg:p-14 w-full h-full min-h-screen lg:min-h-full">
        {/* Top Navigation Row: Language Toggle & Theme Toggle */}
        <div className="w-full flex items-center justify-between lg:justify-end gap-3 mb-6 sm:mb-8 z-10">
          <div className="lg:hidden flex items-center gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              UFC SDED
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <LanguageToggle size="sm" />
            <ThemeToggle />
          </div>
        </div>

        {/* Main Authentication Container */}
        <div className="w-full max-w-md my-auto z-10">
          <div className="w-full bg-white dark:bg-black/90 backdrop-blur-2xl rounded-[32px] border border-slate-200/90 dark:border-zinc-800 shadow-2xl p-7 sm:p-10 transition-all duration-300">
            {/* Form Header */}
            <div className="mb-8">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-2 flex items-center justify-center mb-5 shadow-sm ring-1 ring-black/5 dark:ring-white/10">
                <Image
                  src="/images/ufc-logo.png"
                  alt="UFC"
                  width={56}
                  height={56}
                  unoptimized
                  className="w-full h-full object-contain"
                />
              </div>

              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {lang === 'ar' ? 'فضاء المصادقة والولوج' : 'Espace d’Authentification'}
              </h2>

              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                {lang === 'ar'
                  ? 'أدخل بيانات الاعتماد الخاصة بك للوصول إلى محطة العمل المركزية أو الجهوية.'
                  : 'Renseignez vos identifiants pour accéder à votre poste de travail ministériel ou régional.'}
              </p>
            </div>

            {/* Error Notification Banner */}
            {errorMessage && (
              <div
                role="alert"
                className="mb-6 p-3.5 rounded-2xl bg-rose-500/15 dark:bg-rose-500/20 border border-rose-600/30 dark:border-rose-500/40 text-rose-800 dark:text-rose-300 text-xs flex items-center gap-2.5 animate-fadeIn"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span className="font-semibold text-start leading-snug">{errorMessage}</span>
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleLogin} className="space-y-4">
              {/* Username Input Field */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 text-start">
                  {lang === 'ar' ? 'اسم المستخدم / المعرف' : 'Nom d’utilisateur / Identifiant'}
                </label>
                <div
                  className={`group relative flex items-center rounded-2xl border border-slate-200/90 dark:border-zinc-800/90 bg-slate-50/70 dark:bg-zinc-950/80 transition-all duration-200 focus-within:border-transparent focus-within:ring-2 focus-within:ring-[#007AFF] dark:focus-within:ring-[#0A84FF] focus-within:bg-white dark:focus-within:bg-black shadow-xs ${
                    isLoading ? 'opacity-60 pointer-events-none' : ''
                  }`}
                >
                  <div className="absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center text-slate-400 dark:text-zinc-500 group-focus-within:text-[#007AFF] dark:group-focus-within:text-[#0A84FF] transition-colors duration-200">
                    <User className="w-4 h-4 stroke-[1.8]" />
                  </div>
                  <input
                    type="text"
                    placeholder={t('usernamePlaceholder')}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={isLoading}
                    autoComplete="username"
                    required
                    className="w-full h-12 bg-transparent ps-10 pe-4 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none disabled:cursor-not-allowed rounded-2xl font-normal"
                  />
                </div>
              </div>

              {/* Password Input Field */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 text-start">
                  {lang === 'ar' ? 'كلمة المرور' : 'Mot de passe'}
                </label>
                <div
                  className={`group relative flex items-center rounded-2xl border border-slate-200/90 dark:border-zinc-800/90 bg-slate-50/70 dark:bg-zinc-950/80 transition-all duration-200 focus-within:border-transparent focus-within:ring-2 focus-within:ring-[#007AFF] dark:focus-within:ring-[#0A84FF] focus-within:bg-white dark:focus-within:bg-black shadow-xs ${
                    isLoading ? 'opacity-60 pointer-events-none' : ''
                  }`}
                >
                  <div className="absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center text-slate-400 dark:text-zinc-500 group-focus-within:text-[#007AFF] dark:group-focus-within:text-[#0A84FF] transition-colors duration-200">
                    <Lock className="w-4 h-4 stroke-[1.8]" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder={t('passwordPlaceholder')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isLoading}
                    autoComplete="current-password"
                    required
                    className="w-full h-12 bg-transparent ps-10 pe-11 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 placeholder:tracking-wider focus:outline-none disabled:cursor-not-allowed rounded-2xl font-normal"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    disabled={isLoading}
                    className="absolute end-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800/60 transition-colors disabled:opacity-40 cursor-pointer"
                    aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4 stroke-[1.8]" />
                    ) : (
                      <Eye className="w-4 h-4 stroke-[1.8]" />
                    )}
                  </button>
                </div>
              </div>

              {/* Signature Primary Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 rounded-2xl bg-[#007AFF] hover:bg-[#0066CC] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#007AFF]/25 hover:shadow-xl hover:shadow-[#007AFF]/35 transition-all duration-200 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer pt-0.5 mt-5"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>{t('signingIn')}</span>
                  </>
                ) : (
                  <>
                    <span>{t('signInButton')}</span>
                    <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Global Bottom Legal Attribution */}
        <footer className="w-full text-center py-4 text-xs text-slate-500 dark:text-slate-400 z-10">
          <p>
            © 2026 {t('institutionName')} • SDED — MESRS
          </p>
        </footer>
      </section>
    </div>
  );
}
