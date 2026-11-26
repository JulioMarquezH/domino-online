import type { HallView } from '@domino/shared';
import { emitAck } from './client';

export type HallResult =
  { ok: true; view: HallView } | { ok: false; code: 'RATE_LIMITED' | 'OFFLINE' | 'FAILED' };

/** The public hall of fame: every finished tournament. */
export async function fetchHall(): Promise<HallResult> {
  const res = await emitAck<{ view: HallView }>('hall:get');
  if (res.ok) return { ok: true, view: res.view };
  if (res.code === 'RATE_LIMITED') return { ok: false, code: 'RATE_LIMITED' };
  if (res.code === 'TIMEOUT') return { ok: false, code: 'OFFLINE' };
  return { ok: false, code: 'FAILED' };
}
