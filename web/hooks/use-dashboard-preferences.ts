'use client';

import { useSyncExternalStore, useCallback } from 'react';

const STORAGE_KEY = 'ufc_pref_show_import_banner';
const CHANGE_EVENT = 'ufc:dashboard-preferences-changed';

function subscribe(callback: () => void) {
  if (typeof window === 'undefined') return () => {};

  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

function getSnapshot(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const item = window.localStorage.getItem(STORAGE_KEY);
    return item !== null ? item === 'true' : true;
  } catch {
    return true;
  }
}

function getServerSnapshot(): boolean {
  return true;
}

export function useDashboardPreferences() {
  const showImportBanner = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setShowImportBanner = useCallback((value: boolean | ((prev: boolean) => boolean)) => {
    if (typeof window === 'undefined') return;
    try {
      const current = getSnapshot();
      const nextValue = typeof value === 'function' ? value(current) : value;
      window.localStorage.setItem(STORAGE_KEY, String(nextValue));
      window.dispatchEvent(new Event(CHANGE_EVENT));
    } catch (e) {
      console.error('Failed to save dashboard preferences to localStorage:', e);
    }
  }, []);

  const toggleImportBanner = useCallback(() => {
    setShowImportBanner((prev) => !prev);
  }, [setShowImportBanner]);

  return {
    showImportBanner,
    setShowImportBanner,
    toggleImportBanner,
    isHydrated: true,
  };
}
