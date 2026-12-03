'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { User } from '@/lib/types';
import { useLanguage } from '@/lib/i18n';
import { ROLE_STYLING_MAP } from '@/components/ui/role-badge';

export interface UserNavDropdownProps {
  user?: {
    fullName?: string | null;
    username?: string | null;
    role?: string | null;
  } | User | null;
  userRoleLabel?: string;
  isCollapsed?: boolean;
  avatarBgColor?: string;
  onOpenProfile?: () => void;
  onLogout?: () => void;
  className?: string;
}

export function UserNavDropdown({
  user,
  userRoleLabel,
  isCollapsed = false,
  avatarBgColor = 'bg-[#007AFF]',
  onOpenProfile,
  onLogout,
  className = '',
}: UserNavDropdownProps) {
  const router = useRouter();
  const { lang } = useLanguage();

  const handleProfileClick = () => {
    if (onOpenProfile) {
      onOpenProfile();
    } else {
      router.push('/dashboard/profile');
    }
  };

  const handleLogoutAction = async () => {
    if (onLogout) {
      onLogout();
    } else {
      const { logoutUser, clearStoredAuth } = await import('@/lib/api');
      try {
        await logoutUser();
      } finally {
        clearStoredAuth();
        if (typeof window !== 'undefined') {
          window.location.href = '/';
        }
      }
    }
  };

  const initial =
    user?.fullName?.trim()?.charAt(0)?.toUpperCase() ||
    user?.username?.trim()?.charAt(0)?.toUpperCase() ||
    'U';
  const roleDisplay =
    userRoleLabel ||
    (user?.role && ROLE_STYLING_MAP[user.role]
      ? lang === 'ar'
        ? ROLE_STYLING_MAP[user.role].labelAr
        : ROLE_STYLING_MAP[user.role].labelFr
      : lang === 'ar'
      ? 'مستخدم النظام'
      : 'Utilisateur');

  if (isCollapsed) {
    return (
      <div className={`flex flex-col items-center gap-2 py-1 ${className}`}>
        <button
          type="button"
          onClick={handleProfileClick}
          title={`${user?.fullName || ''} (${roleDisplay})`}
          aria-label={`${user?.fullName || ''} (${roleDisplay})`}
          className={`w-9 h-9 rounded-full text-white flex items-center justify-center text-xs font-bold shrink-0 hover:ring-2 hover:ring-[#007AFF]/40 transition-all active:scale-95 cursor-pointer shadow-xs focus:outline-none ${avatarBgColor}`}
        >
          {initial}
        </button>
        <button
          type="button"
          onClick={handleLogoutAction}
          title={lang === 'ar' ? 'تسجيل الخروج' : 'Déconnexion'}
          aria-label={lang === 'ar' ? 'تسجيل الخروج' : 'Déconnexion'}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[#FF3B30] dark:text-[#FF453A] hover:bg-[#FF3B30]/10 dark:hover:bg-[#FF453A]/15 active:scale-95 transition-all cursor-pointer focus:outline-none"
        >
          <LogOut className="w-4 h-4 shrink-0" />
        </button>
      </div>
    );
  }

  return (
    <div className={`space-y-1.5 ${className}`}>
      {/* Static User Profile Card */}
      <div
        onClick={handleProfileClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            handleProfileClick();
          }
        }}
        title={lang === 'ar' ? 'الملف الشخصي والأمان' : 'Mon Profil & Sécurité'}
        className="flex items-center gap-3 p-2 rounded-2xl bg-slate-50/70 hover:bg-slate-100/90 dark:bg-transparent dark:hover:bg-zinc-900/40 border border-slate-200/70 dark:border-zinc-800/50 transition-all cursor-pointer group select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]"
      >
        <div
          className={`w-9 h-9 rounded-full text-white flex items-center justify-center text-xs font-bold shrink-0 shadow-xs ring-1 ring-black/5 dark:ring-white/10 group-hover:scale-105 transition-transform ${avatarBgColor}`}
        >
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF] transition-colors">
            {user?.fullName || (user?.username ? `@${user.username}` : (lang === 'ar' ? 'مستخدم' : 'Utilisateur'))}
          </p>
          {user?.username && (
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono truncate leading-tight">
              @{user.username}
            </p>
          )}
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate font-medium leading-tight mt-0.5">
            {roleDisplay}
          </p>
        </div>
      </div>

      {/* Permanently Visible Sign Out Action Button */}
      <button
        type="button"
        onClick={handleLogoutAction}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#FF3B30] dark:text-[#FF453A] hover:bg-[#FF3B30]/10 dark:hover:bg-[#FF453A]/15 active:scale-[0.98] transition-all cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B30]/40"
      >
        <LogOut className="w-4 h-4 shrink-0 transition-transform group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5" />
        <span className="flex-1 text-start">
          {lang === 'ar' ? 'تسجيل الخروج' : 'Déconnexion'}
        </span>
      </button>
    </div>
  );
}

export { UserNavDropdown as UserProfileFooter };
export default UserNavDropdown;
