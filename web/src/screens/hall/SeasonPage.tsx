import { formatAvg, formatPts, type HallSeason, type HallView } from '@domino/shared';
import type { MouseEvent } from 'react';
import { hallPath, navigate, personPath, seasonPath } from '../../net/router';
import { BackIcon, TrophyIcon } from '../../ui/icons';
import { monthYear, ordinal, plural } from './format';
import { PersonBadge } from './PersonBadge';

const go = (path: string) => (e: MouseEvent) => {
  e.preventDefault();
  navigate(path);
};

/** One finished tournament: podium, who played, final table and every result. */
export function SeasonPage({ view, id }: { view: HallView; id: string }) {
  const index = view.seasons.findIndex((s) => s.id === id);
  const season = view.seasons[index];
  const back = () => navigate(hallPath);

  if (!season) {
    return (
      <div className="screen center-screen hall-state">
        <div className="card narrow-card">
          <p className="eyebrow">Salón de la fama</p>
          <p>Ese torneo no está en el salón de la fama. Solo salen los torneos terminados.</p>
          <button type="button" className="btn primary" onClick={back}>
            Ver el salón de la fama
          </button>
        </div>
      </div>
    );
  }

  const nameOf = (key: string) =>
    view.people.find((p) => p.key === key)?.name ??
    season.standings.find((r) => r.key === key)?.name ??
    key;
  const zapateros = season.matches.filter((m) => m.shutout).length;
  const jornadas = [...new Set(season.matches.map((m) => m.jornada))];
  // view.seasons is newest first: the next one in time is the previous index.
  const newer = view.seasons[index - 1];
  const older = view.seasons[index + 1];

  return (
    <div className="screen hall season-page">
      <header className="hall-top">
        <button type="button" className="btn ghost small" onClick={back}>
          <BackIcon size={18} /> Salón de la fama
        </button>
      </header>

      <section className="hall-hero">
        <p className="eyebrow">
          Torneo #{season.number} · {monthYear(season.finishedAt ?? season.createdAt)}
        </p>
        <h1 className="hall-name">{season.label}</h1>
        <ul className="hall-totals" aria-label="Totales del torneo">
          <li>
            <strong>{season.played}</strong> {season.played === 1 ? 'partido' : 'partidos'}
          </li>
          <li>
            <strong>{jornadas.length}</strong> {jornadas.length === 1 ? 'jornada' : 'jornadas'}
          </li>
          <li>
            <strong>{zapateros}</strong> {zapateros === 1 ? 'zapatero' : 'zapateros'}
          </li>
        </ul>
      </section>

      <Podium season={season} nameOf={nameOf} />

      <main className="season-grid">
        <section className="card" aria-labelledby="s-table">
          <h2 id="s-table">Tabla final</h2>
          <div className="rank-wrap">
            <table className="final-table">
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">Puesto</span>
                  </th>
                  <th scope="col" className="c-name">
                    Jugador
                  </th>
                  <th scope="col" title="Partidos jugados" className="c-wide">
                    PJ
                  </th>
                  <th scope="col" title="Partidos ganados">
                    PG
                  </th>
                  <th scope="col" title="Zapateros dados">
                    Zap
                  </th>
                  <th scope="col" title="Zapateros recibidos" className="c-wide">
                    ZapR
                  </th>
                  <th scope="col">Pts</th>
                  <th scope="col">Avg</th>
                </tr>
              </thead>
              <tbody>
                {season.standings.map((r) => (
                  <tr key={r.key} className={`rank-${r.rank}`}>
                    <td>{ordinal(r.rank)}</td>
                    <td className="c-name">
                      <a href={personPath(r.key)} onClick={go(personPath(r.key))}>
                        <PersonBadge name={nameOf(r.key)} personKey={r.key} size="sm" />
                        {r.name}
                      </a>
                    </td>
                    <td className="c-wide">{r.pj}</td>
                    <td>{r.pg}</td>
                    <td>{r.zap}</td>
                    <td className="c-wide">{r.zapReceived}</td>
                    <td>
                      <strong>{formatPts(r.pts)}</strong>
                    </td>
                    <td className={r.avg > 0 ? 'pos' : r.avg < 0 ? 'neg' : ''}>
                      {formatAvg(r.avg)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card" aria-labelledby="s-matches">
          <h2 id="s-matches">Partidos</h2>
          {jornadas.map((j) => (
            <div key={j} className="season-jornada">
              <h3 className="eyebrow">Jornada {j}</h3>
              <ol className="season-matches">
                {season.matches
                  .filter((m) => m.jornada === j)
                  .map((m) => (
                    <li key={m.slot} className="season-match">
                      {m.pairs.map((pair, i) => (
                        <span
                          key={i}
                          className={`sm-pair ${m.winner === i + 1 ? 'won' : 'lost'} ${i === 0 ? 'left' : 'right'}`}
                        >
                          {pair.map(nameOf).join(' + ')}
                        </span>
                      ))}
                      <span className="sm-score" aria-label={`${m.scores[0]} a ${m.scores[1]}`}>
                        <span className={m.winner === 1 ? 'won' : ''}>{m.scores[0]}</span>–
                        <span className={m.winner === 2 ? 'won' : ''}>{m.scores[1]}</span>
                      </span>
                      {m.shutout && <span className="sm-zap">Zapatero</span>}
                    </li>
                  ))}
              </ol>
            </div>
          ))}
        </section>
      </main>

      {(newer || older) && (
        <nav className="person-nav" aria-label="Otros torneos">
          {older ? (
            <a
              className="person-link"
              href={seasonPath(older.id)}
              onClick={go(seasonPath(older.id))}
            >
              ← {older.label}
            </a>
          ) : (
            <span />
          )}
          {newer && (
            <a
              className="person-link"
              href={seasonPath(newer.id)}
              onClick={go(seasonPath(newer.id))}
            >
              {newer.label} →
            </a>
          )}
        </nav>
      )}
    </div>
  );
}

/** First, second and third on steps (2 · 1 · 3), ties sharing their step. */
function Podium({ season, nameOf }: { season: HallSeason; nameOf: (key: string) => string }) {
  const at = (rank: number) => season.standings.filter((r) => r.rank === rank);
  const steps = [
    { rank: 2, cls: 'silver', rows: at(2) },
    { rank: 1, cls: 'gold', rows: at(1) },
    { rank: 3, cls: 'bronze', rows: at(3) },
  ];
  return (
    <section className="podium" aria-label="Podio">
      {steps.map((s) => (
        <div key={s.rank} className={`podium-col ${s.cls} ${s.rows.length ? '' : 'empty'}`}>
          <div className="podium-people">
            {s.rows.map((r) => (
              <a
                key={r.key}
                className="podium-person"
                href={personPath(r.key)}
                onClick={go(personPath(r.key))}
              >
                <PersonBadge
                  name={nameOf(r.key)}
                  personKey={r.key}
                  size={s.rank === 1 ? 'xl' : 'md'}
                />
                <span className="podium-name">{nameOf(r.key)}</span>
                <span className="podium-pts muted small">
                  {formatPts(r.pts)} pts · Avg {formatAvg(r.avg)}
                </span>
              </a>
            ))}
          </div>
          <div className="podium-step-block">
            {s.rank === 1 ? <TrophyIcon size={26} /> : <span>{ordinal(s.rank)}</span>}
            <span className="sr-only">
              {s.rank === 1 ? 'Campeón' : ordinal(s.rank)}
              {s.rows.length > 1 ? ` (${plural(s.rows.length, 'empatado', 'empatados')})` : ''}
            </span>
          </div>
        </div>
      ))}
    </section>
  );
}
