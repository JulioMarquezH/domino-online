import {
  formatAvg,
  formatPts,
  type HallPerson,
  type HallRecord,
  type HallSeason,
  type HallView,
} from '@domino/shared';
import { useState, type MouseEvent } from 'react';
import { hallUrl, navigate, personPath, tournamentPath } from '../../net/router';
import { useCopied } from '../../ui/hooks';
import {
  BackIcon,
  CheckIcon,
  ChevronIcon,
  LaurelIcon,
  LinkIcon,
  PlusIcon,
  TrophyIcon,
} from '../../ui/icons';
import { monthYear, ordinal, pct, plural, signed } from './format';
import { PersonBadge } from './PersonBadge';

/** In-app link: a real <a> (opens in a new tab with a long press) that navigates without reload. */
const go = (path: string) => (e: MouseEvent) => {
  e.preventDefault();
  navigate(path);
};

export function HallOfFame({ view }: { view: HallView }) {
  const [copied, copy] = useCopied();
  const nameOf = (key: string) => view.people.find((p) => p.key === key)?.name ?? key;
  const reigning = view.seasons[0];
  const t = view.totals;

  return (
    <div className="screen hall">
      <header className="hall-top">
        <button type="button" className="btn ghost small" onClick={() => navigate('/')}>
          <BackIcon size={18} /> Inicio
        </button>
        <button type="button" className="btn secondary small" onClick={() => copy(hallUrl())}>
          {copied ? <CheckIcon size={18} /> : <LinkIcon size={18} />}
          {copied ? 'Enlace copiado' : 'Compartir'}
        </button>
      </header>

      <section className="hall-hero">
        <p className="eyebrow">
          <LaurelIcon size={16} /> Dominó
        </p>
        <h1 className="hall-name">Salón de la fama</h1>
        <ul className="hall-totals" aria-label="Totales">
          <li>
            <strong>{t.tournaments}</strong> {t.tournaments === 1 ? 'torneo' : 'torneos'}
          </li>
          <li>
            <strong>{t.matches}</strong> {t.matches === 1 ? 'partido' : 'partidos'}
          </li>
          <li>
            <strong>{t.zapateros}</strong> {t.zapateros === 1 ? 'zapatero' : 'zapateros'}
          </li>
          <li>
            <strong>{t.people}</strong> {t.people === 1 ? 'jugador' : 'jugadores'}
          </li>
        </ul>
      </section>

      {view.seasons.length === 0 ? (
        <section className="card hall-empty">
          <TrophyIcon size={40} />
          <h2>Aquí se escribe la historia</h2>
          <p className="muted">
            Cuando termine el primer torneo, aquí saldrán su nombre, quiénes jugaron, el podio, el
            ranking y los récords.
          </p>
          <NewTournamentButton />
        </section>
      ) : (
        <>
          {reigning && <Reigning season={reigning} nameOf={nameOf} />}

          <main className="hall-grid">
            <section className="hall-showcase" aria-labelledby="h-cases">
              <h2 id="h-cases" className="hall-h2">
                Torneos
              </h2>
              {view.seasons.map((s) => (
                <SeasonCard key={s.id} season={s} nameOf={nameOf} />
              ))}
              <NewTournamentButton />
            </section>

            <section className="card hall-ranking" aria-labelledby="h-rank">
              <h2 id="h-rank">Ranking histórico</h2>
              <Ranking view={view} />
              <p className="hall-foot muted small">
                Ordena por títulos, luego podios, luego % de victorias. Solo cuentan los torneos
                terminados.
              </p>
            </section>

            {view.records.length > 0 && (
              <section className="hall-records" aria-labelledby="h-records">
                <h2 id="h-records" className="hall-h2">
                  Récords
                </h2>
                <div className="records-grid">
                  {view.records.map((r) => (
                    <RecordCard key={r.id} record={r} nameOf={nameOf} />
                  ))}
                </div>
              </section>
            )}
          </main>
        </>
      )}
    </div>
  );
}

function NewTournamentButton() {
  return (
    <button
      type="button"
      className="btn secondary hall-new"
      onClick={() => navigate('/torneo/nuevo')}
    >
      <PlusIcon size={18} /> Nuevo torneo
    </button>
  );
}

/** The latest champion, front and centre. */
function Reigning({ season, nameOf }: { season: HallSeason; nameOf: (key: string) => string }) {
  const champs = season.champions;
  const row = season.standings.find((r) => r.key === champs[0]);
  const tied = champs.length > 1;
  return (
    <section className="hall-reigning" aria-label="Campeón vigente">
      <div className="reigning-cup" aria-hidden="true">
        <TrophyIcon size={56} />
      </div>
      <div className="reigning-text">
        <p className="eyebrow">{tied ? 'Campeones vigentes' : 'Campeón vigente'}</p>
        <p className="reigning-names">
          {champs.map((k, i) => (
            <span key={k}>
              {i > 0 && <span className="muted"> · </span>}
              <a href={personPath(k)} onClick={go(personPath(k))}>
                {nameOf(k)}
              </a>
            </span>
          ))}
        </p>
        <p className="muted small">
          {season.label} · {monthYear(season.finishedAt ?? season.createdAt)}
          {row && ` · ${formatPts(row.pts)} pts · Avg ${formatAvg(row.avg)}`}
        </p>
      </div>
    </section>
  );
}

function Ranking({ view }: { view: HallView }) {
  const open = (p: HallPerson) => navigate(personPath(p.key));
  return (
    <div className="rank-wrap">
      <table className="rank-table">
        <thead>
          <tr>
            <th scope="col" className="c-pos">
              <span className="sr-only">Posición</span>
            </th>
            <th scope="col" className="c-name">
              Jugador
            </th>
            <th scope="col" title="Títulos">
              <TrophyIcon size={15} />
              <span className="sr-only">Títulos</span>
            </th>
            <th scope="col" title="Podios (2º y 3º)">
              Pod.
            </th>
            <th scope="col" title="Partidos jugados" className="c-wide">
              PJ
            </th>
            <th scope="col" title="Partidos ganados" className="c-wide">
              PG
            </th>
            <th scope="col" title="Porcentaje de victorias">
              %
            </th>
            <th scope="col" title="Zapateros dados">
              Zap
            </th>
            <th scope="col" title="Diferencia de puntos histórica" className="c-wide">
              Avg
            </th>
          </tr>
        </thead>
        <tbody>
          {view.people.map((p, i) => (
            <tr
              key={p.key}
              className={`rank-row pos-${i + 1}`}
              onClick={() => open(p)}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  open(p);
                }
              }}
              aria-label={`${p.name}: ${plural(p.titles, 'título', 'títulos')}, ${pct(p.winRate)} de victorias`}
            >
              <td className="c-pos">
                <span className="pos-chip">{i + 1}</span>
              </td>
              <td className="c-name">
                <PersonBadge name={p.name} personKey={p.key} size="sm" />
                <span className="rank-name">{p.name}</span>
              </td>
              <td className="c-titles">
                {p.titles > 0 ? p.titles : <span className="muted">–</span>}
              </td>
              <td>{p.seconds + p.thirds || <span className="muted">–</span>}</td>
              <td className="c-wide">{p.pj}</td>
              <td className="c-wide">{p.pg}</td>
              <td>{pct(p.winRate)}</td>
              <td>{p.zap}</td>
              <td className={`c-wide ${p.avg > 0 ? 'pos' : p.avg < 0 ? 'neg' : ''}`}>
                {signed(p.avg)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One finished tournament: its name, who played and the podium; the final table on demand. */
function SeasonCard({ season, nameOf }: { season: HallSeason; nameOf: (key: string) => string }) {
  const [open, setOpen] = useState(false);
  const at = (rank: number) => season.standings.filter((r) => r.rank === rank);
  const steps = [
    { rank: 1, cls: 'gold', rows: at(1) },
    { rank: 2, cls: 'silver', rows: at(2) },
    { rank: 3, cls: 'bronze', rows: at(3) },
  ].filter((s) => s.rows.length > 0);
  return (
    <article className={`season-card ${open ? 'is-open' : ''}`}>
      <button
        type="button"
        className="season-head"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <span className="season-number" aria-hidden="true">
          #{season.number}
        </span>
        <span className="season-main">
          <span className="season-title">{season.label}</span>
          <span className="season-meta muted small">
            {monthYear(season.finishedAt ?? season.createdAt)} ·{' '}
            {plural(season.played, 'partido', 'partidos')}
          </span>
        </span>
        <ChevronIcon size={18} className="season-chev" />
      </button>

      <ol className="season-podium" aria-label="Podio">
        {steps.map((s) => (
          <li key={s.rank} className={`podium-step ${s.cls}`}>
            <span className="podium-mark" aria-hidden="true">
              {s.rank === 1 ? <TrophyIcon size={16} /> : <i className={`medal ${s.cls}`} />}
            </span>
            <span className="sr-only">{ordinal(s.rank)}:</span>
            {s.rows.map((r, i) => (
              <span key={r.key}>
                {i > 0 && ' · '}
                <a href={personPath(r.key)} onClick={go(personPath(r.key))}>
                  {nameOf(r.key)}
                </a>
              </span>
            ))}
          </li>
        ))}
      </ol>

      <p className="season-players">
        <span className="muted small">Jugaron</span>
        {season.standings.map((r) => (
          <a
            key={r.key}
            className="season-player"
            href={personPath(r.key)}
            onClick={go(personPath(r.key))}
          >
            <PersonBadge name={nameOf(r.key)} personKey={r.key} size="sm" />
            {nameOf(r.key)}
          </a>
        ))}
      </p>

      {open && (
        <div className="season-body">
          <FinalTable season={season} />
          <a
            className="btn ghost small"
            href={tournamentPath(season.id)}
            onClick={go(tournamentPath(season.id))}
          >
            Ver el torneo completo
          </a>
        </div>
      )}
    </article>
  );
}

function FinalTable({ season }: { season: HallSeason }) {
  return (
    <table className="final-table">
      <thead>
        <tr>
          <th scope="col">
            <span className="sr-only">Puesto</span>
          </th>
          <th scope="col" className="c-name">
            Jugador
          </th>
          <th scope="col">PJ</th>
          <th scope="col">PG</th>
          <th scope="col">Zap</th>
          <th scope="col">Pts</th>
          <th scope="col">Avg</th>
        </tr>
      </thead>
      <tbody>
        {season.standings.map((r) => (
          <tr key={r.key}>
            <td>{ordinal(r.rank)}</td>
            <td className="c-name">
              <a href={personPath(r.key)} onClick={go(personPath(r.key))}>
                {r.name}
              </a>
            </td>
            <td>{r.pj}</td>
            <td>{r.pg}</td>
            <td>{r.zap}</td>
            <td>
              <strong>{formatPts(r.pts)}</strong>
            </td>
            <td>{formatAvg(r.avg)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RecordCard({ record, nameOf }: { record: HallRecord; nameOf: (key: string) => string }) {
  return (
    <article className={`record-card rec-${record.id}`}>
      <p className="record-title">{record.title}</p>
      <p className="record-value">{record.value}</p>
      <p className="record-holders">
        {record.holders.map((k, i) => (
          <span key={k}>
            {i > 0 && (record.id === 'duo' || record.id === 'beating' ? ' y ' : ' · ')}
            <a href={personPath(k)} onClick={go(personPath(k))}>
              {nameOf(k)}
            </a>
          </span>
        ))}
      </p>
      {record.detail && <p className="record-detail muted small">{record.detail}</p>}
    </article>
  );
}
