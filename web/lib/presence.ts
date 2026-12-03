/**
 * Operator Presence & Activity Utilities
 * Motakharijin Platform
 * Evaluates whether an operator or user is currently active/online based on heartbeat timestamps.
 */

export const PRESENCE_ONLINE_THRESHOLD_MS = 120_000; // 2 minutes

/**
 * Returns true if the user sent a heartbeat within the last 2 minutes.
 */
export function isUserOnline(lastActiveAt?: string | null | Date): boolean {
  if (!lastActiveAt) return false;
  const time = new Date(lastActiveAt).getTime();
  if (isNaN(time)) return false;
  return Date.now() - time <= PRESENCE_ONLINE_THRESHOLD_MS;
}

/**
 * Formats the relative or formatted time of the last active presence ping.
 */
export function formatLastActive(lastActiveAt?: string | null | Date): string {
  if (!lastActiveAt) return 'Jamais';
  const date = new Date(lastActiveAt);
  const time = date.getTime();
  if (isNaN(time)) return 'Jamais';

  const diffMs = Date.now() - time;
  if (diffMs < 0) return 'À l\'instant';

  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSec < 60) {
    return 'À l\'instant';
  }
  if (diffMin < 60) {
    return `Il y a ${diffMin} min`;
  }
  if (diffHours < 24) {
    return `Il y a ${diffHours} h`;
  }
  if (diffDays === 1) {
    return 'Hier';
  }
  if (diffDays < 7) {
    return `Il y a ${diffDays} j`;
  }

  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

