import { normalizeNameKey } from '@domino/shared';

/** "nov 2026" */
export function monthYear(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es', { month: 'short', year: 'numeric' }).replace('.', '');
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
export const ordinal = (rank: number) => `${rank}º`;

/** The same warm hue for a person everywhere (avatar ring, bars). */
export function hueOf(key: string): number {
  let h = 0;
  for (const c of normalizeNameKey(key)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

export const initialOf = (name: string) => [...name.trim()][0]?.toLocaleUpperCase('es') ?? '?';

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
