'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  UserCheck,
  UserPlus,
  Shield,
  Key,
  Mail,
  User,
  GraduationCap,
  AlertCircle,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { User as UserType, DegreeLevel } from '@/lib/types';
import { useLanguage } from '@/lib/i18n';

interface OperatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  operatorToEdit?: UserType | null;
  onSave: (payload: {
    username: string;
    fullName: string;
    password?: string;
    email?: string;
    role: 'CENTER_LICENCE' | 'CENTER_MASTER';
    isActive?: boolean;
  }) => Promise<void>;
}

export function OperatorModal({
  isOpen,
  onClose,
  operatorToEdit,
  onSave,
}: OperatorModalProps) {
  const { lang, dir } = useLanguage();
  const isEditing = Boolean(operatorToEdit);

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'CENTER_LICENCE' | 'CENTER_MASTER'>('CENTER_LICENCE');
  const [isActive, setIsActive] = useState(true);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (operatorToEdit) {
      setFullName(operatorToEdit.fullName || '');
      setUsername(operatorToEdit.username || '');
      setEmail(operatorToEdit.email || '');
      setPassword('');
      setRole(
        operatorToEdit.role === 'CENTER_MASTER' ? 'CENTER_MASTER' : 'CENTER_LICENCE'
      );
      setIsActive(operatorToEdit.isActive ?? true);
      setError(null);
    } else {
      setFullName('');
      setUsername('');
      setEmail('');
      setPassword('');
      setRole('CENTER_LICENCE');
      setIsActive(true);
      setError(null);
    }
  }, [operatorToEdit, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError(
        lang === 'ar'
          ? 'يرجى إدخال الاسم واللقب'
          : 'Le nom complet de l’opérateur est obligatoire'
      );
      return;
    }

    if (!isEditing && !username.trim()) {
      setError(
        lang === 'ar'
          ? 'يرجى إدخال اسم المستخدم'
          : 'Le nom d’utilisateur est obligatoire'
      );
      return;
    }

    if (!isEditing && (!password || password.length < 6)) {
      setError(
        lang === 'ar'
          ? 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل'
          : 'Le mot de passe doit contenir au moins 6 caractères'
      );
      return;
    }

    if (isEditing && password && password.length < 6) {
      setError(
        lang === 'ar'
          ? 'يجب أن تتكون كلمة المرور الجديدة من 6 أحرف على الأقل'
          : 'Le nouveau mot de passe doit contenir au moins 6 caractères'
      );
      return;
    }

    try {
      setIsLoading(true);
      await onSave({
        username: username.trim(),
        fullName: fullName.trim(),
        email: email.trim() || undefined,
        password: password ? password : undefined,
        role,
        isActive,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || (lang === 'ar' ? 'حدث خطأ أثناء الحفظ' : 'Erreur lors de l’enregistrement'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity animate-fadeIn"
        onClick={() => {
          if (!isLoading) onClose();
        }}
      />

      {/* Dialog Card */}
      <div
        dir={dir}
        className="relative z-10 w-full max-w-md bg-white dark:bg-black border border-slate-200 dark:border-zinc-800 rounded-3xl shadow-2xl p-6 focus:outline-none animate-scaleUp text-start"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center shrink-0">
              {isEditing ? (
                <UserCheck className="w-5 h-5" />
              ) : (
                <UserPlus className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {isEditing
                  ? lang === 'ar'
                    ? 'تعديل حساب المشغل'
                    : 'Modifier le compte opérateur'
                  : lang === 'ar'
                  ? 'إضافة مشغل جديد'
                  : 'Ajouter un nouvel opérateur'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'إدارة صلاحيات المشغلين التابعين للمركز الجامعي'
                  : 'Gestion des accès opérateurs au sein de votre centre'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="p-3 rounded-2xl bg-[#FF3B30]/10 border border-[#FF3B30]/20 text-[#FF3B30] text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Full Name */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {lang === 'ar' ? 'الاسم واللقب' : 'Nom & Prénom'} *
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-400">
                <User className="w-4 h-4" />
              </div>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={
                  lang === 'ar' ? 'مثال: بن علي أحمد' : 'Ex: Benali Ahmed'
                }
                className="w-full ps-10 pe-4 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF] transition-all"
              />
            </div>
          </div>

          {/* Username */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {lang === 'ar' ? 'اسم المستخدم (تسجيل الدخول)' : 'Identifiant de connexion'} *
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-400">
                <span className="text-xs font-mono">@</span>
              </div>
              <input
                type="text"
                required
                disabled={isEditing}
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
                placeholder={
                  lang === 'ar' ? 'مثال: bejaia.licence.01' : 'Ex: bejaia.licence.01'
                }
                className="w-full ps-10 pe-4 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF] disabled:opacity-60 transition-all"
              />
            </div>
            {isEditing && (
              <p className="text-[10px] text-slate-400 mt-1">
                {lang === 'ar'
                  ? 'اسم المستخدم ثابت ولا يمكن تغييره'
                  : 'L’identifiant unique est immuable'}
              </p>
            )}
          </div>

          {/* Role / Cycle */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {lang === 'ar' ? 'الدورة / الطور المسند' : 'Cycle universitaire assigné'} *
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRole('CENTER_LICENCE')}
                className={`p-3 rounded-2xl border text-start transition-all flex items-center gap-2.5 cursor-pointer ${
                  role === 'CENTER_LICENCE'
                    ? 'border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF] ring-1 ring-[#007AFF]'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                }`}
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-tight">
                    {lang === 'ar' ? 'طور الليسانس' : 'Licence (L3)'}
                  </p>
                  <p className="text-[10px] opacity-75 truncate">
                    CENTER_LICENCE
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setRole('CENTER_MASTER')}
                className={`p-3 rounded-2xl border text-start transition-all flex items-center gap-2.5 cursor-pointer ${
                  role === 'CENTER_MASTER'
                    ? 'border-[#34C759] bg-[#34C759]/10 text-[#34C759] ring-1 ring-[#34C759]'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                }`}
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-tight">
                    {lang === 'ar' ? 'طور الماستر' : 'Master (M2)'}
                  </p>
                  <p className="text-[10px] opacity-75 truncate">
                    CENTER_MASTER
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Email (Optional) */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {lang === 'ar' ? 'البريد الإلكتروني (اختياري)' : 'Adresse Email (optionnelle)'}
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-400">
                <Mail className="w-4 h-4" />
              </div>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nom@ufc-universite.dz"
                className="w-full ps-10 pe-4 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF] transition-all"
              />
            </div>
          </div>

          {/* Password */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {isEditing
                ? lang === 'ar'
                  ? 'كلمة المرور الجديدة (اتركه فارغاً لعدم التغيير)'
                  : 'Nouveau mot de passe (laisser vide pour conserver)'
                : lang === 'ar'
                ? 'كلمة المرور'
                : 'Mot de passe initial'} {!isEditing && '*'}
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-400">
                <Key className="w-4 h-4" />
              </div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  isEditing
                    ? lang === 'ar'
                      ? 'أدخل كلمة مرور جديدة للتعديل'
                      : '••••••••••••'
                    : lang === 'ar'
                    ? '6 أحرف على الأقل'
                    : 'Au moins 6 caractères'
                }
                className="w-full ps-10 pe-4 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF] transition-all"
              />
            </div>
          </div>

          {/* Status Toggle (if editing) */}
          {isEditing && (
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  {lang === 'ar' ? 'حالة الحساب' : 'Statut du compte'}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {isActive
                    ? lang === 'ar'
                      ? 'الحساب نشط ويمكنه العمل والرفع'
                      : 'Compte actif pouvant se connecter et numériser'
                    : lang === 'ar'
                    ? 'الحساب معطل وممنوع من الولوج'
                    : 'Accès suspendu pour cet opérateur'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsActive(!isActive)}
                className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-200 ease-in-out ${
                  isActive ? 'bg-[#34C759]' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-200 ease-in-out ${
                    isActive ? 'translate-x-6 rtl:-translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="px-4 py-2.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              {lang === 'ar' ? 'إلغاء' : 'Annuler'}
            </button>

            <button
              type="submit"
              disabled={isLoading}
              className="px-5 py-2.5 rounded-xl bg-[#007AFF] hover:bg-[#0062CC] text-white text-xs font-semibold shadow-sm flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{lang === 'ar' ? 'جاري الحفظ…' : 'Enregistrement…'}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'حفظ البيانات' : 'Enregistrer'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
