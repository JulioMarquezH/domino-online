import type { HallView } from '@domino/shared';
import { useCallback, useEffect, useState } from 'react';
import { fetchHall, type HallResult } from '../net/hall';
import { navigate } from '../net/router';
import { HallOfFame } from './hall/HallOfFame';
import { PersonPage } from './hall/PersonPage';
import { SeasonPage } from './hall/SeasonPage';

// The last hall loaded: going from the hall to someone's page and back is instant.
let cache: HallView | null = null;

/** /salon, /salon/torneo/<id> and /salon/<person>: all read the same public hall of fame. */
export function HallRoute({ person, season }: { person?: string; season?: string }) {
  const [res, setRes] = useState<HallResult | null>(() =>
    cache ? { ok: true, view: cache } : null,
  );

  const apply = useCallback((r: HallResult) => {
    if (r.ok) cache = r.view;
    // Offline with something on screen: keep showing it.
    setRes((old) => (!r.ok && r.code === 'OFFLINE' && old?.ok ? old : r));
  }, []);
  const load = useCallback(() => void fetchHall().then(apply), [apply]);

  useEffect(() => {
    let alive = true;
    const run = () => void fetchHall().then((r) => alive && apply(r));
    run();
    // A tournament may have finished while the page sat in the background.
    const onVisible = () => {
      if (document.visibilityState === 'visible') run();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [apply]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [person, season]);

  if (!res) {
    return (
      <div className="screen center-screen hall-state" aria-busy="true">
        <div className="hall-spinner" />
        <p className="muted">Abriendo el salón de la fama…</p>
      </div>
    );
  }
  if (!res.ok) {
    const text =
      res.code === 'RATE_LIMITED'
        ? 'Demasiados intentos seguidos. Espera unos minutos.'
        : 'No pudimos abrir el salón de la fama. Revisa tu conexión.';
    return (
      <div className="screen center-screen hall-state">
        <div className="card narrow-card">
          <p className="eyebrow">Salón de la fama</p>
          <p>{text}</p>
          <button type="button" className="btn primary" onClick={load}>
            Reintentar
          </button>
          <button type="button" className="btn ghost small" onClick={() => navigate('/')}>
            Ir al inicio
          </button>
        </div>
      </div>
    );
  }
  if (season !== undefined) {
    return <SeasonPage view={res.view} id={season} />;
  }
  if (person !== undefined) {
    return <PersonPage view={res.view} personKey={person} />;
  }
  return <HallOfFame view={res.view} />;
}
