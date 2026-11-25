import { useSyncExternalStore } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'room'; roomId: string }
  | { name: 'torneo-nuevo' }
  | { name: 'torneo'; id: string }
  | { name: 'grupo'; id: string }
  | { name: 'jugador'; id: string; key: string };

function parse(path: string): Route {
  // Only the path decides the screen; a query (?grupo=…) is read by the screen itself.
  const pathname = path.split(/[?#]/)[0] ?? '';
  const m = /^\/sala\/([^/]+)\/?$/i.exec(pathname);
  if (m?.[1]) return { name: 'room', roomId: decodeURIComponent(m[1]).toUpperCase() };
  if (/^\/torneo\/nuevo\/?$/i.test(pathname)) return { name: 'torneo-nuevo' };
  const g = /^\/grupo\/([^/]+)\/?$/i.exec(pathname);
  if (g?.[1]) return { name: 'grupo', id: decodeURIComponent(g[1]).toUpperCase() };
  const j = /^\/grupo\/([^/]+)\/([^/]+)\/?$/i.exec(pathname);
  if (j?.[1] && j[2]) {
    return {
      name: 'jugador',
      id: decodeURIComponent(j[1]).toUpperCase(),
      key: decodeURIComponent(j[2]),
    };
  }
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
export const groupPath = (id: string) => `/grupo/${id}`;
export const groupUrl = (id: string) => `${window.location.origin}${groupPath(id)}`;
export const personPath = (id: string, key: string) => `/grupo/${id}/${encodeURIComponent(key)}`;
