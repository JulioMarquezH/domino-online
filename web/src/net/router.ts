import { useSyncExternalStore } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'room'; roomId: string }
  | { name: 'torneo-nuevo' }
  | { name: 'torneo'; id: string }
  | { name: 'salon' }
  | { name: 'salon-torneo'; id: string }
  | { name: 'jugador'; key: string };

function parse(path: string): Route {
  // Only the path decides the screen; a query or hash is the screen's own business.
  const pathname = path.split(/[?#]/)[0] ?? '';
  const m = /^\/sala\/([^/]+)\/?$/i.exec(pathname);
  if (m?.[1]) return { name: 'room', roomId: decodeURIComponent(m[1]).toUpperCase() };
  if (/^\/torneo\/nuevo\/?$/i.test(pathname)) return { name: 'torneo-nuevo' };
  if (/^\/salon\/?$/i.test(pathname)) return { name: 'salon' };
  const st = /^\/salon\/torneo\/([^/]+)\/?$/i.exec(pathname);
  if (st?.[1]) return { name: 'salon-torneo', id: decodeURIComponent(st[1]).toUpperCase() };
  const j = /^\/salon\/([^/]+)\/?$/i.exec(pathname);
  if (j?.[1]) return { name: 'jugador', key: decodeURIComponent(j[1]) };
  const t = /^\/torneo\/([^/]+)\/?$/i.exec(pathname);
  if (t?.[1]) return { name: 'torneo', id: decodeURIComponent(t[1]).toUpperCase() };
  return { name: 'home' };
}

const listeners = new Set<() => void>();
let current = parse(window.location.pathname);

window.addEventListener('popstate', () => {
  current = parse(window.location.pathname);
  listeners.forEach((l) => l());
});

export function navigate(path: string, replace = false): void {
  if (replace) window.history.replaceState(null, '', path);
  else window.history.pushState(null, '', path);
  current = parse(path);
  listeners.forEach((l) => l());
}

export function useRoute(): Route {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

export const roomPath = (roomId: string) => `/sala/${roomId}`;
export const roomUrl = (roomId: string) => `${window.location.origin}${roomPath(roomId)}`;
export const tournamentPath = (id: string) => `/torneo/${id}`;
export const tournamentUrl = (id: string) => `${window.location.origin}${tournamentPath(id)}`;
export const hallPath = '/salon';
export const hallUrl = () => `${window.location.origin}${hallPath}`;
export const personPath = (key: string) => `${hallPath}/${encodeURIComponent(key)}`;
/** A finished tournament inside the public hall (its own page is private to its players). */
export const seasonPath = (id: string) => `${hallPath}/torneo/${id}`;
