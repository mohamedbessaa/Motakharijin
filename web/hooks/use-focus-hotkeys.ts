'use client';

import { useEffect, useMemo } from 'react';
import { getStoredUser } from '@/lib/api';
import { User } from '@/lib/types';

export const ALLOWED_ARROW_KEYS = [
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
] as const;

export type AllowedArrowKey = (typeof ALLOWED_ARROW_KEYS)[number];

export interface FocusHotkeysConfig {
  hotkeyValidate: string;
  hotkeyReject: string;
  hotkeySkip: string;
}

export const DEFAULT_HOTKEYS: FocusHotkeysConfig = {
  hotkeyValidate: 'A',
  hotkeyReject: 'R',
  hotkeySkip: 'S',
};

/**
 * Normalizes a raw key value to its canonical internal string representation.
 */
export function normalizeKey(rawKey: string): string {
  if (!rawKey) return '';
  if (rawKey === ' ' || rawKey.toLowerCase() === 'space' || rawKey.toLowerCase() === 'espace') {
    return ' ';
  }
  if (ALLOWED_ARROW_KEYS.includes(rawKey as AllowedArrowKey)) {
    return rawKey;
  }
  return rawKey.trim().toUpperCase();
}

/**
 * Formats a key for clean human-readable UI display in French or Arabic.
 * Examples: ' ' -> 'Espace' / 'مسافة', 'ArrowRight' -> 'Flèche Droite' / 'سهم يمين'.
 */
export function formatHotkeyDisplay(key: string, lang: 'fr' | 'ar' = 'fr'): string {
  if (!key) return '';
  if (key === ' ' || key.toLowerCase() === 'space') {
    return lang === 'ar' ? 'مسافة' : 'Espace';
  }
  switch (key) {
    case 'ArrowUp':
      return lang === 'ar' ? 'سهم للأعلى' : 'Flèche Haut';
    case 'ArrowDown':
      return lang === 'ar' ? 'سهم للأسفل' : 'Flèche Bas';
    case 'ArrowLeft':
      return lang === 'ar' ? 'سهم يسار' : 'Flèche Gauche';
    case 'ArrowRight':
      return lang === 'ar' ? 'سهم يمين' : 'Flèche Droite';
    default:
      return key.toUpperCase();
  }
}

/**
 * Validates whether a key string is strictly within allowed keys:
 * Alphabets (A-Z), Numbers (0-9), Arrow Keys, or Space.
 */
export function isAllowedKey(key: string): boolean {
  if (!key) return false;
  if (key === ' ' || key === 'Space') return true;
  if (ALLOWED_ARROW_KEYS.includes(key as AllowedArrowKey)) return true;
  return /^[a-zA-Z0-9]$/.test(key);
}

/**
 * Tests whether a keyboard event matches a target configured hotkey.
 */
export function doesEventMatchHotkey(event: KeyboardEvent, targetKey: string): boolean {
  if (!targetKey) return false;
  if (event.ctrlKey || event.altKey || event.metaKey) return false;

  const normalizedTarget = normalizeKey(targetKey);

  if (normalizedTarget === ' ') {
    return event.key === ' ' || event.code === 'Space';
  }

  if (ALLOWED_ARROW_KEYS.includes(normalizedTarget as AllowedArrowKey)) {
    return event.key === normalizedTarget;
  }

  return event.key.toUpperCase() === normalizedTarget.toUpperCase();
}

export interface UseFocusHotkeysOptions {
  enabled?: boolean;
  user?: User | null;
  customHotkeys?: Partial<FocusHotkeysConfig>;
  onValidate: () => void;
  onReject: () => void;
  onSkip: () => void;
  onEscape?: () => void;
  onNavigateNextDoc?: () => void;
  onNavigatePrevDoc?: () => void;
}

/**
 * Focus Mode dynamic hotkey listener hook.
 * Consumes custom preferences from user profile / session, falls back to A / R / S.
 */
export function useFocusHotkeys({
  enabled = true,
  user,
  customHotkeys,
  onValidate,
  onReject,
  onSkip,
  onEscape,
  onNavigateNextDoc,
  onNavigatePrevDoc,
}: UseFocusHotkeysOptions) {
  // Derive effective hotkeys from provided props, stored user, or defaults
  const effectiveHotkeys: FocusHotkeysConfig = useMemo(() => {
    const stored = user || (typeof window !== 'undefined' ? getStoredUser() : null);

    const validate =
      customHotkeys?.hotkeyValidate ||
      stored?.hotkeyValidate ||
      DEFAULT_HOTKEYS.hotkeyValidate;
    const reject =
      customHotkeys?.hotkeyReject ||
      stored?.hotkeyReject ||
      DEFAULT_HOTKEYS.hotkeyReject;
    const skip =
      customHotkeys?.hotkeySkip ||
      stored?.hotkeySkip ||
      DEFAULT_HOTKEYS.hotkeySkip;

    return {
      hotkeyValidate: normalizeKey(validate),
      hotkeyReject: normalizeKey(reject),
      hotkeySkip: normalizeKey(skip),
    };
  }, [user, customHotkeys]);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // CRITICAL GUARD: Check document.activeElement.tagName.
      // If the user is currently focused inside a TEXTAREA or INPUT (like the rejection motives text box),
      // immediately return and ignore the shortcut so typing does not accidentally close the modal.
      if (typeof document !== 'undefined' && document.activeElement) {
        const activeTag = document.activeElement.tagName?.toUpperCase();
        if (
          activeTag === 'TEXTAREA' ||
          activeTag === 'INPUT' ||
          (document.activeElement as HTMLElement).isContentEditable
        ) {
          return;
        }
      }

      const target = e.target as HTMLElement | null;
      if (target) {
        const targetTag = target.tagName?.toUpperCase();
        if (
          targetTag === 'TEXTAREA' ||
          targetTag === 'INPUT' ||
          target.isContentEditable ||
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement
        ) {
          return;
        }
      }

      // Reject combinations with modifiers (Ctrl, Alt, Meta)
      if (e.ctrlKey || e.altKey || e.metaKey) {
        return;
      }

      // 0. Escape shortcut: explicitly close modals / cancel
      if (e.key === 'Escape') {
        if (onEscape) {
          e.preventDefault();
          onEscape();
          return;
        }
      }

      // 1. Reject dossier ('r' / 'R' or user configured hotkey)
      if (
        doesEventMatchHotkey(e, effectiveHotkeys.hotkeyReject) ||
        e.key.toUpperCase() === 'R'
      ) {
        e.preventDefault();
        onReject();
        return;
      }

      // 2. Validate dossier ('v' / 'V' or user configured hotkey)
      if (
        doesEventMatchHotkey(e, effectiveHotkeys.hotkeyValidate) ||
        e.key.toUpperCase() === 'V'
      ) {
        e.preventDefault();
        onValidate();
        return;
      }

      // 3. Skip dossier (' ' / 'Space' or user configured hotkey)
      if (
        doesEventMatchHotkey(e, effectiveHotkeys.hotkeySkip) ||
        e.key === ' ' ||
        e.code === 'Space'
      ) {
        e.preventDefault();
        onSkip();
        return;
      }

      // 4. Document tabs navigation via Arrow Keys (if arrow keys aren't used for decisions)
      if (
        e.key === 'ArrowRight' &&
        effectiveHotkeys.hotkeyValidate !== 'ArrowRight' &&
        effectiveHotkeys.hotkeyReject !== 'ArrowRight' &&
        effectiveHotkeys.hotkeySkip !== 'ArrowRight'
      ) {
        if (onNavigateNextDoc) {
          e.preventDefault();
          onNavigateNextDoc();
        }
        return;
      }

      if (
        e.key === 'ArrowLeft' &&
        effectiveHotkeys.hotkeyValidate !== 'ArrowLeft' &&
        effectiveHotkeys.hotkeyReject !== 'ArrowLeft' &&
        effectiveHotkeys.hotkeySkip !== 'ArrowLeft'
      ) {
        if (onNavigatePrevDoc) {
          e.preventDefault();
          onNavigatePrevDoc();
        }
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    enabled,
    effectiveHotkeys,
    onValidate,
    onReject,
    onSkip,
    onEscape,
    onNavigateNextDoc,
    onNavigatePrevDoc,
  ]);

  return {
    hotkeys: effectiveHotkeys,
    validateKeyDisplay: (lang: 'fr' | 'ar') =>
      formatHotkeyDisplay(effectiveHotkeys.hotkeyValidate, lang),
    rejectKeyDisplay: (lang: 'fr' | 'ar') =>
      formatHotkeyDisplay(effectiveHotkeys.hotkeyReject, lang),
    skipKeyDisplay: (lang: 'fr' | 'ar') =>
      formatHotkeyDisplay(effectiveHotkeys.hotkeySkip, lang),
  };
}

/**
 * Hook to read and format active user hotkey preferences without binding keydown listeners.
 */
export function useUserHotkeys(user?: User | null) {
  const effectiveHotkeys: FocusHotkeysConfig = useMemo(() => {
    const stored = user || (typeof window !== 'undefined' ? getStoredUser() : null);

    const validate = stored?.hotkeyValidate || DEFAULT_HOTKEYS.hotkeyValidate;
    const reject = stored?.hotkeyReject || DEFAULT_HOTKEYS.hotkeyReject;
    const skip = stored?.hotkeySkip || DEFAULT_HOTKEYS.hotkeySkip;

    return {
      hotkeyValidate: normalizeKey(validate),
      hotkeyReject: normalizeKey(reject),
      hotkeySkip: normalizeKey(skip),
    };
  }, [user]);

  return {
    hotkeys: effectiveHotkeys,
    hotkeyValidate: effectiveHotkeys.hotkeyValidate,
    hotkeyReject: effectiveHotkeys.hotkeyReject,
    hotkeySkip: effectiveHotkeys.hotkeySkip,
    validateKeyDisplay: (lang: 'fr' | 'ar' = 'fr') =>
      formatHotkeyDisplay(effectiveHotkeys.hotkeyValidate, lang),
    rejectKeyDisplay: (lang: 'fr' | 'ar' = 'fr') =>
      formatHotkeyDisplay(effectiveHotkeys.hotkeyReject, lang),
    skipKeyDisplay: (lang: 'fr' | 'ar' = 'fr') =>
      formatHotkeyDisplay(effectiveHotkeys.hotkeySkip, lang),
  };
}

