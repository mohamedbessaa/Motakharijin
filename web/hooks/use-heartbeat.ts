'use client';

import { useEffect, useRef } from 'react';
import { getStoredUser, sendHeartbeat } from '@/lib/api';

const HEARTBEAT_INTERVAL_MS = 30_000; // 30 seconds

/**
 * Client-side hook that sends an active presence heartbeat to the backend.
 * Triggers immediately upon mounting for authenticated users, then polls
 * in the background every 30 seconds. Silently swallows network drops.
 */
export function useHeartbeat(): void {
  const isRunningRef = useRef(false);

  useEffect(() => {
    // Only run for a logged-in user (session = HttpOnly cookie)
    if (!getStoredUser()) {
      return;
    }

    let isMounted = true;

    const performHeartbeat = async () => {
      if (isRunningRef.current || !isMounted) return;
      isRunningRef.current = true;
      try {
        await sendHeartbeat();
      } catch {
        // Silently handle any transient network drops or disconnection
      } finally {
        isRunningRef.current = false;
      }
    };

    // Immediate ping on mount
    performHeartbeat();

    // Background interval every 30 seconds
    const intervalId = window.setInterval(performHeartbeat, HEARTBEAT_INTERVAL_MS);

    // Also ping when tab regains focus or visibility
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isMounted) {
        performHeartbeat();
      }
    };

    window.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', performHeartbeat);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
      window.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', performHeartbeat);
    };
  }, []);
}

