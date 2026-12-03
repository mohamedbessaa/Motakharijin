'use client';

import React, { useEffect } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/providers/auth-provider';
import { useLanguage } from '@/lib/i18n';
import { useHeartbeat } from '@/hooks/use-heartbeat';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { user, role, isInitializing, isAuthenticated } = useAuth();
  const { lang, dir } = useLanguage();

  // Active presence heartbeat for authenticated operators and administrators
  useHeartbeat();

  useEffect(() => {
    if (!isInitializing && (!isAuthenticated || !user || !role)) {
      router.replace('/');
      return;
    }
    if (!isInitializing && isAuthenticated && user?.mustChangePassword) {
      router.replace('/auth/force-change-password');
    }
  }, [isInitializing, isAuthenticated, user, role, router]);

  // Strict Loading Block:
  // Neither children nor sidebar may mount until auth hydration and role resolution are 100% complete,
  // and force-change password verification has cleared.
  if (isInitializing || !isAuthenticated || !user || !role || user.mustChangePassword) {
    return (
      <div
        className="min-h-screen flex flex-col justify-center items-center bg-[#F2F2F7] dark:bg-black text-[#1C1C1E] dark:text-white transition-colors duration-300 relative overflow-hidden select-none"
        dir={dir}
      >
        <div className="fixed inset-0 pointer-events-none overflow-hidden">
          <div className="absolute -top-[25%] -left-[10%] w-[60vw] h-[60vw] rounded-full bg-gradient-to-br from-[#007AFF]/15 to-[#AF52DE]/10 dark:from-[#0A84FF]/20 dark:to-[#BF5AF2]/15 blur-[120px]" />
          <div className="absolute -bottom-[20%] -right-[10%] w-[55vw] h-[55vw] rounded-full bg-gradient-to-tl from-[#34C759]/10 to-[#007AFF]/15 dark:from-[#30D158]/15 dark:to-[#0A84FF]/20 blur-[130px]" />
        </div>

        <div className="relative z-10 flex flex-col items-center gap-5 p-8 rounded-3xl bg-white/80 dark:bg-black/90 backdrop-blur-2xl border border-slate-200/80 dark:border-zinc-800/80 shadow-2xl max-w-sm w-full mx-4">
          <div className="w-14 h-14 rounded-2xl bg-white shadow-sm border border-slate-200 dark:border-zinc-800 p-1 flex items-center justify-center shrink-0 overflow-hidden ring-2 ring-black/5 dark:ring-white/10">
            <Image
              src="/images/ufc-logo.png"
              alt="UFC"
              width={112}
              height={112}
              unoptimized
              className="w-full h-full object-contain scale-[1.12]"
              priority
            />
          </div>

          <div className="flex flex-col items-center gap-1.5 text-center">
            <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
              {lang === 'ar'
                ? 'جامعة التكوين المتواصل'
                : 'Université de la Formation Continue'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              {lang === 'ar'
                ? 'التحقق من جلسة العمل والدور المصرح...'
                : 'Vérification des habilitations...'}
            </p>
          </div>

          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-100 dark:bg-zinc-900/60 border border-slate-200/80 dark:border-zinc-800 text-[#007AFF] dark:text-[#0A84FF] text-xs font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>
              {lang === 'ar'
                ? 'تهيئة مساحة العمل'
                : 'Initialisation de votre environnement'}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#F2F2F7] dark:bg-black text-[#1C1C1E] dark:text-white antialiased transition-colors duration-200">
      {children}
    </div>
  );
}
