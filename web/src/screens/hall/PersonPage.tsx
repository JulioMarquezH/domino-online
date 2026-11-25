import { normalizeNameKey, type HallPerson, type HallView, type Rival } from '@domino/shared';
import type { ReactNode } from 'react';
import { groupPath, navigate, personPath, tournamentPath } from '../../net/router';
import { BackIcon, TrophyIcon } from '../../ui/icons';
import { monthYear, ordinal, pct, plural, signed } from './format';
import { PersonBadge } from './PersonBadge';

/** Someone's palmarés inside the group. */
export function PersonPage({ view, personKey }: { view: HallView; personKey: string }) {
  const key = normalizeNameKey(personKey);
  const index = view.people.findIndex((p) => p.key === key);
  const p = view.people[index];
  const back = () => navigate(groupPath(view.group.id));

  if (!p) {
    return (
      <div className="screen center-screen hall-state">
        <div className="card narrow-card">
          <p className="eyebrow">Palmarés</p>
          <p>Esa persona todavía no ha jugado ningún partido en {view.group.name}.</p>
          <button type="button" className="btn primary" onClick={back}>
            Ver el salón de la fama
          </button>
        </div>
      </div>
    );
  }

  const seasonOf = (id: string) => view.seasons.find((s) => s.id === id);
  const since = view.seasons
    .filter((s) => p.placements.some((x) => x.tournamentId === s.id))
    .map((s) => s.createdAt)
    .sort()[0];

  return (
    <div className="screen hall person">
      <header className="hall-top">
        <button type="button" className="btn ghost small" onClick={back}>
          <BackIcon size={18} /> {view.group.name}
        </button>
      </header>

      <section className="person-hero">
        <PersonBadge name={p.name} personKey={p.key} size="xl" />
        <div>
          <p className="eyebrow">Palmarés · {ordinal(index + 1)} del ranking histórico</p>
          <h1 className="person-name">{p.name}</h1>
          <p className="muted">
            {plural(p.tournaments, 'torneo', 'torneos')} · {plural(p.pj, 'partido', 'partidos')}
            {since && ` · desde ${monthYear(since)}`}
          </p>
        </div>
      </section>

      <section className="cabinet" aria-label="Vitrina de trofeos">
        <Shelf kind="gold" count={p.titles} label={p.titles === 1 ? 'Título' : 'Títulos'}>
          <TrophyIcon size={30} />
        </Shelf>
        <Shelf kind="silver" count={p.seconds} label="Subcampeón">
          2º
        </Shelf>
        <Shelf kind="bronze" count={p.thirds} label="Tercero">
          3º
        </Shelf>
        <Shelf kind="spoon" count={p.spoons} label="Cuchara de palo">
          <span aria-hidden="true">🥄</span>
        </Shelf>
      </section>

      <main className="person-grid">
        <section className="card" aria-labelledby="p-numbers">
          <h2 id="p-numbers">Números</h2>
          <div className="stat-grid">
            <Stat label="Victorias" value={pct(p.winRate)} sub={`${p.pg} de ${p.pj}`} />
            <Stat label="Avg histórico" value={signed(p.avg)} tone={p.avg} />
            <Stat label="Zapateros dados" value={String(p.zap)} />
            <Stat label="Zapateros recibidos" value={String(p.zapReceived)} />
            <Stat
              label="Racha más larga"
              value={plural(p.longestStreak, 'victoria', 'victorias')}
            />
            <Stat
              label="Racha actual"
              value={
                p.currentStreak > 0
                  ? `${p.currentStreak} ganando`
                  : p.currentStreak < 0
                    ? `${-p.currentStreak} perdiendo`
                    : '—'
              }
              tone={p.currentStreak}
            />
          </div>
          {p.form.length > 0 && (
            <div className="form-strip">
              <span className="muted small">Últimos {p.form.length}</span>
              <ol aria-label="Últimos partidos, del más viejo al más reciente">
                {p.form.map((won, i) => (
                  <li key={i} className={won ? 'w' : 'l'} title={won ? 'Ganado' : 'Perdido'}>
                    {won ? 'G' : 'P'}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>

        <section className="card" aria-labelledby="p-career">
          <h2 id="p-career">Trayectoria</h2>
          <ol className="career">
            {p.placements.map((pl) => {
              const s = seasonOf(pl.tournamentId);
              return (
                <li key={pl.tournamentId} className={`career-row rank-${pl.rank}`}>
                  <a
                    href={tournamentPath(pl.tournamentId)}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(tournamentPath(pl.tournamentId));
                    }}
                  >
                    <span className="career-n">#{pl.number}</span>
                    <span className="career-when muted small">
                      {s ? monthYear(s.finishedAt ?? s.createdAt) : ''}
                    </span>
                    <span className="career-rank">
                      {pl.finished ? (
                        <>
                          {pl.rank === 1 ? (
                            <TrophyIcon size={16} />
                          ) : pl.rank <= 3 ? (
                            <i
                              className={`medal ${pl.rank === 2 ? 'silver' : 'bronze'}`}
                              aria-hidden="true"
                            />
                          ) : null}
                          {pl.rank === 1 ? 'Campeón' : ordinal(pl.rank)}
                        </>
                      ) : (
                        <span className="live-tag">
                          <span className="live-dot" aria-hidden="true" /> En juego ·{' '}
                          {ordinal(pl.rank)}
                        </span>
                      )}
                    </span>
                  </a>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="card" aria-labelledby="p-mates">
          <h2 id="p-mates">Con quién gana</h2>
          {p.bestMate && p.bestMate.pg > 0 && (
            <p className="mate-best">
              Pareja ideal:{' '}
              <PersonLink groupId={view.group.id} k={p.bestMate.key} name={p.bestMate.name} />
            </p>
          )}
          <ul className="bars">
            {p.mates.map((m) => (
              <li key={m.key}>
                <PersonLink groupId={view.group.id} k={m.key} name={m.name} />
                <Bar won={m.pg} total={m.pj} />
              </li>
            ))}
          </ul>
        </section>

        <section className="card" aria-labelledby="p-rivals">
          <h2 id="p-rivals">Contra quién</h2>
          <div className="rival-pair">
            <RivalCard title="Su bestia negra" rival={p.nemesis} groupId={view.group.id} bad />
            <RivalCard title="Su víctima favorita" rival={p.victim} groupId={view.group.id} />
          </div>
          <ul className="bars">
            {p.rivals.map((r) => (
              <li key={r.key}>
                <PersonLink groupId={view.group.id} k={r.key} name={r.name} />
                <Bar won={r.wins} total={r.meetings} />
              </li>
            ))}
          </ul>
        </section>
      </main>

      <NextPrev view={view} index={index} />
    </div>
  );
}

function Shelf({
  kind,
  count,
  label,
  children,
}: {
  kind: 'gold' | 'silver' | 'bronze' | 'spoon';
  count: number;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className={`shelf ${kind} ${count === 0 ? 'empty' : ''}`}>
      <div className="shelf-disc">{children}</div>
      <p className="shelf-count">×{count}</p>
      <p className="shelf-label">{label}</p>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: number;
}) {
  const cls = tone === undefined || tone === 0 ? '' : tone > 0 ? 'pos' : 'neg';
  return (
    <div className="stat">
      <p className="stat-label">{label}</p>
      <p className={`stat-value ${cls}`}>{value}</p>
      {sub && <p className="stat-sub muted small">{sub}</p>}
    </div>
  );
}

/** Won / played as a bar: green part = wins. */
function Bar({ won, total }: { won: number; total: number }) {
  const share = total ? won / total : 0;
  return (
    <span className="bar" aria-label={`${won} de ${total} ganados`}>
      <span className="bar-track">
        <span className="bar-fill" style={{ width: `${share * 100}%` }} />
      </span>
      <span className="bar-text small">
        {won}–{total - won}
      </span>
    </span>
  );
}

function RivalCard({
  title,
  rival,
  groupId,
  bad = false,
}: {
  title: string;
  rival: Rival | null;
  groupId: string;
  bad?: boolean;
}) {
  return (
    <div className={`rival-card ${bad ? 'bad' : 'good'}`}>
      <p className="muted small">{title}</p>
      {rival ? (
        <>
          <p className="rival-name">
            <PersonLink groupId={groupId} k={rival.key} name={rival.name} />
          </p>
          <p className="small">
            {bad
              ? `le ganó ${plural(rival.losses, 'vez', 'veces')} de ${rival.meetings}`
              : `le ganaste ${plural(rival.wins, 'vez', 'veces')} de ${rival.meetings}`}
          </p>
        </>
      ) : (
        <p className="muted small">Nadie todavía</p>
      )}
    </div>
  );
}

function PersonLink({ groupId, k, name }: { groupId: string; k: string; name: string }) {
  return (
    <a
      className="person-link"
      href={personPath(groupId, k)}
      onClick={(e) => {
        e.preventDefault();
        navigate(personPath(groupId, k));
      }}
    >
      {name}
    </a>
  );
}

/** Flip through the ranking without going back. */
function NextPrev({ view, index }: { view: HallView; index: number }) {
  const prev: HallPerson | undefined = view.people[index - 1];
  const next: HallPerson | undefined = view.people[index + 1];
  if (!prev && !next) return null;
  return (
    <nav className="person-nav" aria-label="Otros jugadores">
      {prev ? (
        <PersonLink groupId={view.group.id} k={prev.key} name={`← ${prev.name}`} />
      ) : (
        <span />
      )}
      {next && <PersonLink groupId={view.group.id} k={next.key} name={`${next.name} →`} />}
    </nav>
  );
}
