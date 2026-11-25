import {
  isValidTournamentId,
  normalizeTournamentId,
  type GroupSummary,
  type HallView,
} from '@domino/shared';
import { emitAck } from './client';
import { storage } from './storage';

export type HallResult =
  | { ok: true; view: HallView }
  | { ok: false; code: 'NOT_FOUND' | 'RATE_LIMITED' | 'OFFLINE' | 'FAILED' };

/** The hall of fame of a group; opening it means this device belongs to the group. */
export async function fetchHall(rawId: string): Promise<HallResult> {
  const id = normalizeTournamentId(rawId);
  if (!isValidTournamentId(id)) return { ok: false, code: 'NOT_FOUND' };
  const res = await emitAck<{ view: HallView }>('group:get', { id });
  if (res.ok) {
    storage.rememberGroup({ id, name: res.view.group.name });
    return { ok: true, view: res.view };
  }
  if (res.code === 'NOT_FOUND') {
    storage.forgetGroup(id);
    return { ok: false, code: 'NOT_FOUND' };
  }
  if (res.code === 'RATE_LIMITED') return { ok: false, code: 'RATE_LIMITED' };
  if (res.code === 'TIMEOUT') return { ok: false, code: 'OFFLINE' };
  return { ok: false, code: 'FAILED' };
}

/** The groups this device knows, checked against the server (dead ones are dropped). */
export async function refreshKnownGroups(): Promise<GroupSummary[]> {
  const known = storage.getKnownGroups();
  if (known.length === 0) return [];
  const res = await emitAck<{ items: GroupSummary[] }>('group:list', {
    ids: known.map((g) => g.id),
  });
  if (!res.ok) return [];
  const alive = new Map(res.items.map((g) => [g.id, g]));
  for (const g of known) {
    const live = alive.get(g.id);
    if (!live) storage.forgetGroup(g.id);
    else if (live.name !== g.name) storage.rememberGroup(live, false);
  }
  return res.items;
}

export async function renameGroup(id: string, name: string) {
  const res = await emitAck<{ name: string }>('group:rename', { id, name });
  if (res.ok) storage.rememberGroup({ id, name: res.name }, false);
  return res;
}
