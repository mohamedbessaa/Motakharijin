'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Keyboard,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Space,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Save,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { updateUserHotkeys, getStoredUser } from '@/lib/api';
import { User } from '@/lib/types';
import {
  formatHotkeyDisplay,
  isAllowedKey,
  normalizeKey,
  DEFAULT_HOTKEYS,
  FocusHotkeysConfig,
} from '@/hooks/use-focus-hotkeys';

interface HotkeyInputProps {
  id: string;
  label: string;
  sublabel?: string;
  value: string;
  actionType: 'validate' | 'reject' | 'skip';
  onChange: (key: string) => void;
  conflictError?: string | null;
  disabled?: boolean;
}

/**
 * Strict Key Capture Input Component
 * Prevents standard character typing, captures strictly:
 * - Alphabets (A-Z)
 * - Numbers (0-9)
 * - Arrow Keys (ArrowUp, ArrowDown, ArrowLeft, ArrowRight)
 * - Space (' ')
 * Rejects modifier combos (Ctrl, Alt, Meta) and special characters.
 */
export function HotkeyInput({
  id,
  label,
  sublabel,
  value,
  actionType,
  onChange,
  conflictError,
  disabled = false,
}: HotkeyInputProps) {
  const { lang, isRtl } = useLanguage();
  const [isRecording, setIsRecording] = useState(false);
  const [invalidKeyWarning, setInvalidKeyWarning] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    e.stopPropagation();

    // Reject modifier keys or combinations with modifiers
    if (e.ctrlKey || e.altKey || e.metaKey) {
      setInvalidKeyWarning(
        lang === 'ar'
          ? 'المفاتيح المساعدة (Ctrl, Alt, Meta) غير مسموح بها'
          : 'Les modificateurs (Ctrl, Alt, Meta) ne sont pas autorisés',
      );
      return;
    }

    const key = e.key;

    // Check strict whitelist
    const isSingleAlphanumeric = /^[a-zA-Z0-9]$/.test(key);
    const isArrow = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key);
    const isSpaceKey = key === ' ' || key === 'Space';

    if (!isSingleAlphanumeric && !isArrow && !isSpaceKey) {
      setInvalidKeyWarning(
        lang === 'ar'
          ? 'يسمح فقط بالحروف (A-Z)، الأرقام (0-9)، الأسهم ومفتاح المسافة'
          : 'Seuls les lettres (A-Z), chiffres (0-9), flèches et espace sont autorisés',
      );
      return;
    }

    setInvalidKeyWarning(null);
    const canonicalKey = normalizeKey(key);
    onChange(canonicalKey);
    setIsRecording(false);
    if (inputRef.current) {
      inputRef.current.blur();
    }
  };

  const renderKeyGlyph = (keyStr: string) => {
    const normalized = normalizeKey(keyStr);

    if (normalized === ' ') {
      return (
        <span className="flex items-center gap-1.5">
          <Space className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
          <span>{lang === 'ar' ? 'مسافة' : 'Espace'}</span>
        </span>
      );
    }

    if (normalized === 'ArrowUp') {
      return (
        <span className="flex items-center gap-1.5">
          <ArrowUp className="w-3.5 h-3.5 text-[#007AFF]" />
          <span>{lang === 'ar' ? 'سهم للأعلى' : 'Flèche Haut'}</span>
        </span>
      );
    }

    if (normalized === 'ArrowDown') {
      return (
        <span className="flex items-center gap-1.5">
          <ArrowDown className="w-3.5 h-3.5 text-[#007AFF]" />
          <span>{lang === 'ar' ? 'سهم للأسفل' : 'Flèche Bas'}</span>
        </span>
      );
    }

    if (normalized === 'ArrowLeft') {
      return (
        <span className="flex items-center gap-1.5">
          <ArrowLeft className="w-3.5 h-3.5 text-[#007AFF]" />
          <span>{lang === 'ar' ? 'سهم يسار' : 'Flèche Gauche'}</span>
        </span>
      );
    }

    if (normalized === 'ArrowRight') {
      return (
        <span className="flex items-center gap-1.5">
          <ArrowRight className="w-3.5 h-3.5 text-[#007AFF]" />
          <span>{lang === 'ar' ? 'سهم يمين' : 'Flèche Droite'}</span>
        </span>
      );
    }

    return <span>{normalized.toUpperCase()}</span>;
  };

  const actionAccentClasses = {
    validate: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    reject: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-rose-200 dark:border-rose-800',
    skip: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  }[actionType];

  return (
    <div className="space-y-1.5">
      <div
        onClick={() => {
          if (!disabled) {
            setIsRecording(true);
            inputRef.current?.focus();
          }
        }}
        className={`relative flex items-center justify-between p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer select-none ${
          conflictError
            ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800 ring-1 ring-rose-400 dark:ring-rose-700'
            : isRecording
            ? 'bg-blue-50/60 dark:bg-blue-950/30 border-[#007AFF] ring-2 ring-[#007AFF]/30 dark:ring-[#0A84FF]/40 shadow-xs'
            : 'bg-slate-50/80 dark:bg-black/60 border-slate-200 dark:border-zinc-800/40 hover:border-slate-300 dark:hover:border-zinc-700 hover:bg-slate-100/70 dark:hover:bg-zinc-900/40'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <div className="min-w-0 pe-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              {label}
            </span>
            <span
              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border uppercase tracking-wider ${actionAccentClasses}`}
            >
              {actionType === 'validate'
                ? lang === 'ar' ? 'مصادقة' : 'Valider'
                : actionType === 'reject'
                ? lang === 'ar' ? 'رفض' : 'Refuser'
                : lang === 'ar' ? 'تخطي' : 'Passer'}
            </span>
          </div>
          {sublabel && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {sublabel}
            </p>
          )}
        </div>

        {/* Hidden key capture input */}
        <input
          ref={inputRef}
          id={id}
          type="text"
          readOnly
          value=""
          disabled={disabled}
          onFocus={() => setIsRecording(true)}
          onBlur={() => {
            setIsRecording(false);
            setInvalidKeyWarning(null);
          }}
          onKeyDown={handleKeyDown}
          aria-label={label}
          className="absolute inset-0 opacity-0 cursor-pointer pointer-events-auto"
        />

        {/* Visual Key Badge */}
        <div className="shrink-0 flex items-center gap-2">
          {isRecording ? (
            <span className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#007AFF] text-white animate-pulse shadow-sm flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-white animate-ping" />
              <span>
                {lang === 'ar' ? 'اضغط على مفتاح...' : 'Appuyez sur une touche...'}
              </span>
            </span>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono text-xs font-bold bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-800 text-slate-800 dark:text-slate-100 shadow-none">
              {renderKeyGlyph(value)}
            </div>
          )}
        </div>
      </div>

      {/* Subtle Conflict Error Text */}
      {conflictError && (
        <div className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400 ps-1 animate-fadeIn">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{conflictError}</span>
        </div>
      )}

      {/* Invalid Key Warning Text */}
      {invalidKeyWarning && (
        <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 ps-1 animate-fadeIn">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{invalidKeyWarning}</span>
        </div>
      )}
    </div>
  );
}

interface HotkeySettingsSectionProps {
  currentUser?: User | null;
  onHotkeysSaved?: (hotkeys: FocusHotkeysConfig) => void;
  className?: string;
}

/**
 * Hotkey Settings Section Card
 * Cupertino card layout: bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm
 */
export function HotkeySettingsSection({
  currentUser,
  onHotkeysSaved,
  className = '',
}: HotkeySettingsSectionProps) {
  const { lang, t, isRtl } = useLanguage();

  const initialUser = currentUser || (typeof window !== 'undefined' ? getStoredUser() : null);

  const [hotkeyValidate, setHotkeyValidate] = useState<string>(
    initialUser?.hotkeyValidate || DEFAULT_HOTKEYS.hotkeyValidate,
  );
  const [hotkeyReject, setHotkeyReject] = useState<string>(
    initialUser?.hotkeyReject || DEFAULT_HOTKEYS.hotkeyReject,
  );
  const [hotkeySkip, setHotkeySkip] = useState<string>(
    initialUser?.hotkeySkip || DEFAULT_HOTKEYS.hotkeySkip,
  );

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Sync when initialUser changes
  useEffect(() => {
    if (initialUser) {
      if (initialUser.hotkeyValidate) setHotkeyValidate(initialUser.hotkeyValidate);
      if (initialUser.hotkeyReject) setHotkeyReject(initialUser.hotkeyReject);
      if (initialUser.hotkeySkip) setHotkeySkip(initialUser.hotkeySkip);
    }
  }, [initialUser?.hotkeyValidate, initialUser?.hotkeyReject, initialUser?.hotkeySkip]);

  // Conflict detection
  const normalizedV = normalizeKey(hotkeyValidate);
  const normalizedR = normalizeKey(hotkeyReject);
  const normalizedS = normalizeKey(hotkeySkip);

  const conflictMessage =
    lang === 'ar' ? 'المفتاح معين مسبقاً' : 'Touche déjà assignée';

  const validateHasConflict =
    Boolean(normalizedV) && (normalizedV === normalizedR || normalizedV === normalizedS);
  const rejectHasConflict =
    Boolean(normalizedR) && (normalizedR === normalizedV || normalizedR === normalizedS);
  const skipHasConflict =
    Boolean(normalizedS) && (normalizedS === normalizedV || normalizedS === normalizedR);

  const hasAnyConflict = validateHasConflict || rejectHasConflict || skipHasConflict;

  const handleResetToDefaults = () => {
    setHotkeyValidate(DEFAULT_HOTKEYS.hotkeyValidate);
    setHotkeyReject(DEFAULT_HOTKEYS.hotkeyReject);
    setHotkeySkip(DEFAULT_HOTKEYS.hotkeySkip);
    setSaveError(null);
    setSaveSuccess(null);
  };

  const handleSave = async () => {
    setSaveError(null);
    setSaveSuccess(null);

    if (hasAnyConflict) {
      setSaveError(
        lang === 'ar'
          ? 'يرجى تصحيح التضارب بين الاختصارات قبل الحفظ'
          : 'Veuillez corriger les conflits de raccourcis avant d’enregistrer',
      );
      return;
    }

    if (!isAllowedKey(hotkeyValidate) || !isAllowedKey(hotkeyReject) || !isAllowedKey(hotkeySkip)) {
      setSaveError(
        lang === 'ar'
          ? 'أحد المفاتيح المحددة غير مسموح به'
          : 'L’une des touches sélectionnées n’est pas autorisée',
      );
      return;
    }

    setIsSaving(true);
    try {
      const payload: FocusHotkeysConfig = {
        hotkeyValidate: normalizeKey(hotkeyValidate),
        hotkeyReject: normalizeKey(hotkeyReject),
        hotkeySkip: normalizeKey(hotkeySkip),
      };

      const result = await updateUserHotkeys(payload);
      setSaveSuccess(
        lang === 'ar'
          ? 'تم حفظ اختصارات لوحة المفاتيح بنجاح'
          : 'Raccourcis clavier enregistrés avec succès',
      );

      if (onHotkeysSaved) {
        onHotkeysSaved(result.hotkeys);
      }
    } catch (err: any) {
      setSaveError(
        err.message ||
          (lang === 'ar'
            ? 'فشل حفظ الاختصارات'
            : 'Erreur lors de la sauvegarde des raccourcis'),
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className={`bg-white dark:bg-transparent border border-slate-200 dark:border-zinc-800/40 rounded-2xl p-6 shadow-none space-y-5 ${className}`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#007AFF]/20 to-[#5856D6]/20 text-[#007AFF] dark:text-[#0A84FF] flex items-center justify-center shrink-0 border border-[#007AFF]/20">
            <Keyboard className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {lang === 'ar'
                ? 'تخصيص الاختصارات'
                : 'Personnalisation des Raccourcis'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'ar'
                ? 'حدد المفاتيح المستخدمة في نمط التركيز (Focus Mode) للمصادقة، الرفض، والتخطي.'
                : 'Personnalisez les touches utilisées en Mode Focus pour valider, refuser et passer les dossiers.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleResetToDefaults}
          disabled={isSaving}
          className="self-start sm:self-auto px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-50"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>
            {lang === 'ar' ? 'استعادة الافتراضي' : 'Rétablir par défaut'}
          </span>
        </button>
      </div>

      {/* Rules Notice Badge */}
      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
        <Sparkles className="w-4 h-4 text-[#007AFF] shrink-0 mt-0.5" />
        <div className="space-y-0.5 text-[11px] leading-relaxed">
          <span className="font-semibold text-slate-800 dark:text-slate-200 block">
            {lang === 'ar' ? 'قواعد التعيين :' : 'Règles d’assignation :'}
          </span>
          <p>
            {lang === 'ar'
              ? 'المفاتيح المقبولة حصرياً : الحروف الأبجدية (A-Z)، الأرقام (0-9)، مفاتيح الأسهم الأربعة، ومفتاح المسافة (Espace). لا يمكن استخدام تركيبات المفاتيح (Ctrl, Alt).'
              : 'Touches autorisées : Lettres (A-Z), Chiffres (0-9), Flèches directionnelles et Barre d’espace. Modificateurs (Ctrl, Alt) interdits.'}
          </p>
        </div>
      </div>

      {/* Alerts */}
      {saveSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{saveSuccess}</span>
        </div>
      )}

      {saveError && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-800 dark:text-rose-300 animate-fadeIn">
          <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {/* 3 Hotkey Rows */}
      <div className="space-y-3 pt-1">
        {/* Row 1: Validate */}
        <HotkeyInput
          id="hotkey-validate"
          actionType="validate"
          label={lang === 'ar' ? 'مصادقة الملف' : 'Valider le dossier'}
          sublabel={
            lang === 'ar'
              ? 'المصادقة الرسمية على شهادة وملف الطالب'
              : 'Certifier et valider le dossier étudiant'
          }
          value={hotkeyValidate}
          onChange={(newKey) => {
            setHotkeyValidate(newKey);
            setSaveSuccess(null);
            setSaveError(null);
          }}
          conflictError={validateHasConflict ? conflictMessage : null}
          disabled={isSaving}
        />

        {/* Row 2: Reject */}
        <HotkeyInput
          id="hotkey-reject"
          actionType="reject"
          label={lang === 'ar' ? 'رفض الملف' : 'Refuser le dossier'}
          sublabel={
            lang === 'ar'
              ? 'فتح نافذة الرفض وإرجاع الملف للمركز مع الملاحظات'
              : 'Ouvrir la boîte de rejet pour motif ou correction'
          }
          value={hotkeyReject}
          onChange={(newKey) => {
            setHotkeyReject(newKey);
            setSaveSuccess(null);
            setSaveError(null);
          }}
          conflictError={rejectHasConflict ? conflictMessage : null}
          disabled={isSaving}
        />

        {/* Row 3: Skip */}
        <HotkeyInput
          id="hotkey-skip"
          actionType="skip"
          label={lang === 'ar' ? 'تخطي إلى التالي' : 'Passer au suivant'}
          sublabel={
            lang === 'ar'
              ? 'تخطي الملف الحالي والانتقال للطالب التالي في قائمة الانتظار'
              : 'Passer au dossier suivant dans la file d’attente'
          }
          value={hotkeySkip}
          onChange={(newKey) => {
            setHotkeySkip(newKey);
            setSaveSuccess(null);
            setSaveError(null);
          }}
          conflictError={skipHasConflict ? conflictMessage : null}
          disabled={isSaving}
        />
      </div>

      {/* Footer / Submit */}
      <div className="pt-2 flex items-center justify-end border-t border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving || hasAnyConflict}
          className="h-10 px-5 rounded-xl bg-[#007AFF] hover:bg-[#0066CC] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-sm active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
        >
          {isSaving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          <span>
            {lang === 'ar' ? 'حفظ التخصيص' : 'Enregistrer les raccourcis'}
          </span>
        </button>
      </div>
    </div>
  );
}
