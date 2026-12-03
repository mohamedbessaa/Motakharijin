/**
 * Utility to merge conditional CSS class strings.
 */
export function cn(...inputs: (string | boolean | undefined | null)[]): string {
  return inputs.filter(Boolean).join(' ');
}

/**
 * Converts byte numbers into readable strings using French standard abbreviations.
 * Hardcoded to ['Octets', 'Ko', 'Mo', 'Go', 'To'] universally regardless of locale.
 * Removes any i18n locale dependency so that numbers and units render identically in LTR and RTL.
 */
export function formatBytes(bytes: number, decimals = 1, _lang?: string): string {
  if (bytes === 0) return '0 Octets';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Octets', 'Ko', 'Mo', 'Go', 'To'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const safeIndex = Math.min(i, sizes.length - 1);
  return `${parseFloat((bytes / Math.pow(k, safeIndex)).toFixed(dm))} ${sizes[safeIndex]}`;
}
