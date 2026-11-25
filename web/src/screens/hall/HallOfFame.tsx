import {
  GROUP_NAME_MAX_LENGTH,
  formatAvg,
  formatPts,
  type HallPerson,
  type HallRecord,
  type HallSeason,
  type HallView,
} from '@domino/shared';
import { useState, type FormEvent } from 'react';
import { renameGroup } from '../../net/groups';
import { groupUrl, navigate, personPath, tournamentPath } from '../../net/router';
import { useCopied } from '../../ui/hooks';
import {
  BackIcon,
  CheckIcon,
  ChevronIcon,
  LaurelIcon,
  LinkIcon,
  PencilIcon,
  PlusIcon,
  TrophyIcon,
} from '../../ui/icons';
import { monthYear, ordinal, pct, plural, signed } from './format';
import { PersonBadge } from './PersonBadge';

export function HallOfFame({ view, onRenamed }: { view: HallView; onRenamed: () => void }) {
  const [copied, copy] = useCopied();
  const nameOf = (key: string) => view.people.find((p) => p.key === key)?.name ?? key;
  const finished = view.seasons.filter((s) => s.status === 'finished');
  const live = view.seasons.filter((s) => s.status === 'active' && s.played > 0);
  const reigning = finished[0];
  const t = view.totals;

  return (
    <div className="screen hall">
      <header className="hall-top">
        <button type="button" className="btn ghost small" onClick={() => navigate('/')}>
          <BackIcon size={18} /> Inicio
        </button>
        <button
          type="button"
          className="btn secondary small"
          onClick={() => copy(groupUrl(view.group.id))}
        >
          {copied ? <CheckIcon size={18} /> : <LinkIcon size={18} />}
          {copied ? 'Enlace copiado' : 'Invitar al grupo'}
        </button>
      </header>

      <section className="hall-hero">
        <p className="eyebrow">
          <LaurelIcon size={16} /> Salón de la fama
        </p>
        <GroupName id={view.group.id} name={view.group.name} onRenamed={onRenamed} />
        <ul className="hall-totals" aria-label="Totales del grupo">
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

      {view.people.length === 0 ? (
        <section className="card hall-empty">
          <TrophyIcon size={40} />
          <h2>Aquí se escribe la historia</h2>
          <p className="muted">
            Cuando termine el primer partido de un torneo del grupo, aparecerán aquí los campeones,
            el ranking y los récords.
          </p>
          <NewTournamentButton groupId={view.group.id} />
        </section>
      ) : (
        <>
          {reigning && <Reigning season={reigning} view={view} nameOf={nameOf} />}

          <main className="hall-grid">
            <section className="card hall-ranking" aria-labelledby="h-rank">
              <h2 id="h-rank">Ranking histórico</h2>
              <Ranking view={view} />
              <p className="hall-foot muted small">
                Ordena por títulos, luego podios, luego % de victorias. Los títulos solo cuentan
                torneos terminados; los partidos cuentan todos.
              </p>
            </section>

            <section className="hall-showcase" aria-labelledby="h-cases">
              <h2 id="h-cases" className="hall-h2">
                Vitrina
              </h2>
              {live.map((s) => (
                <LiveSeason key={s.id} season={s} />
              ))}
              {finished.map((s) => (
                <SeasonCard key={s.id} season={s} groupId={view.group.id} nameOf={nameOf} />
              ))}
              <NewTournamentButton groupId={view.group.id} />
            </section>

            {view.records.length > 0 && (
              <section className="hall-records" aria-labelledby="h-records">
                <h2 id="h-records" className="hall-h2">
                  Récords
                </h2>
                <div className="records-grid">
                  {view.records.map((r) => (
                    <RecordCard key={r.id} record={r} view={view} nameOf={nameOf} />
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

function NewTournamentButton({ groupId }: { groupId: string }) {
  return (
    <button
      type="button"
      className="btn secondary hall-new"
      onClick={() => navigate(`/torneo/nuevo?grupo=${groupId}`)}
    >
      <PlusIcon size={18} /> Nuevo torneo del grupo
    </button>
  );
}

function GroupName({ id, name, onRenamed }: { id: string; name: string; onRenamed: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (value.trim() === name) {
      setEditing(false);
      return;
    }
    setBusy(true);
    const res = await renameGroup(id, value);
    setBusy(false);
    if (res.ok) {
      setEditing(false);
      onRenamed();
    } else {
      setError(
        res.code === 'GROUP_NAME_INVALID'
          ? `Entre 1 y ${GROUP_NAME_MAX_LENGTH} caracteres.`
          : 'No se pudo guardar. Inténtalo de nuevo.',
      );
    }
  };

  if (!editing) {
    return (
      <h1 className="hall-name">
        {name}
        <button
          type="button"
          className="icon-btn ghost-icon"
          onClick={() => {
            setValue(name);
            setError(null);
            setEditing(true);
          }}
          aria-label="Cambiar el nombre del grupo"
          title="Cambiar el nombre"
        >
          <PencilIcon size={18} />
        </button>
      </h1>
    );
  }
  return (
    <form className="hall-rename" onSubmit={save}>
      <input
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
        maxLength={GROUP_NAME_MAX_LENGTH}
        autoFocus
        aria-label="Nombre del grupo"
        enterKeyHint="done"
      />
      <button type="submit" className="btn primary small" disabled={busy}>
        Guardar
      </button>
      <button type="button" className="btn ghost small" onClick={() => setEditing(false)}>
        Cancelar
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

/** The latest champion, front and centre. */
function Reigning({
  season,
  view,
  nameOf,
}: {
  season: HallSeason;
  view: HallView;
  nameOf: (key: string) => string;
}) {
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
              <a
                href={personPath(view.group.id, k)}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(personPath(view.group.id, k));
                }}
              >
                {nameOf(k)}
              </a>
            </span>
          ))}
        </p>
        <p className="muted small">
          Torneo #{season.number} · {monthYear(season.finishedAt ?? season.createdAt)}
          {row && ` · ${formatPts(row.pts)} pts · Avg ${formatAvg(row.avg)}`}
        </p>
      </div>
    </section>
  );
}

function Ranking({ view }: { view: HallView }) {
  const go = (p: HallPerson) => navigate(personPath(view.group.id, p.key));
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
              onClick={() => go(p)}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  go(p);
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

function SeasonCard({
  season,
  groupId,
  nameOf,
}: {
  season: HallSeason;
  groupId: string;
  nameOf: (key: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const podium = (rank: number) =>
    season.standings.filter((r) => r.rank === rank).map((r) => nameOf(r.key));
  const second = podium(2);
  const third = podium(3);
  return (
    <article className={`season-card ${open ? 'is-open' : ''}`}>
      <button
        type="button"
        className="season-head"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <span className="season-number" aria-label={`Torneo número ${season.number}`}>
          #{season.number}
        </span>
        <span className="season-main">
          <span className="season-champ">
            <TrophyIcon size={18} />
            {season.champions.map(nameOf).join(' · ')}
          </span>
          <span className="season-podium">
            {second.length > 0 && (
              <span>
                <i className="medal silver" aria-hidden="true" />
                {second.join(' · ')}
              </span>
            )}
            {third.length > 0 && (
              <span>
                <i className="medal bronze" aria-hidden="true" />
                {third.join(' · ')}
              </span>
            )}
          </span>
        </span>
        <span className="season-date muted small">
          {monthYear(season.finishedAt ?? season.createdAt)}
        </span>
        <ChevronIcon size={18} className="season-chev" />
      </button>
      {open && (
        <div className="season-body">
          <FinalTable season={season} groupId={groupId} />
          <a
            className="btn ghost small"
            href={tournamentPath(season.id)}
            onClick={(e) => {
              e.preventDefault();
              navigate(tournamentPath(season.id));
            }}
          >
            Ver el torneo completo
          </a>
        </div>
      )}
    </article>
  );
}

function FinalTable({ season, groupId }: { season: HallSeason; groupId: string }) {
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
              <a
                href={personPath(groupId, r.key)}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(personPath(groupId, r.key));
                }}
              >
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

function LiveSeason({ season }: { season: HallSeason }) {
  const leaders = season.standings.filter((r) => r.rank === 1);
  return (
    <article className="season-card live">
      <a
        className="season-head"
        href={tournamentPath(season.id)}
        onClick={(e) => {
          e.preventDefault();
          navigate(tournamentPath(season.id));
        }}
      >
        <span className="season-number">#{season.number}</span>
        <span className="season-main">
          <span className="live-tag">
            <span className="live-dot" aria-hidden="true" /> En juego
          </span>
          <span className="season-podium">
            Va primero{leaders.length > 1 ? 's' : ''}:{' '}
            <strong>{leaders.map((r) => r.name).join(' · ')}</strong>
          </span>
          <span className="live-bar" aria-label={`${season.played} de 12 partidos`}>
            <span style={{ width: `${(season.played / 12) * 100}%` }} />
          </span>
        </span>
        <span className="season-date muted small">{season.played}/12</span>
      </a>
    </article>
  );
}

function RecordCard({
  record,
  view,
  nameOf,
}: {
  record: HallRecord;
  view: HallView;
  nameOf: (key: string) => string;
}) {
  return (
    <article className={`record-card rec-${record.id}`}>
      <p className="record-title">{record.title}</p>
      <p className="record-value">{record.value}</p>
      <p className="record-holders">
        {record.holders.map((k, i) => (
          <span key={k}>
            {i > 0 && (record.id === 'duo' || record.id === 'beating' ? ' y ' : ' · ')}
            <a
              href={personPath(view.group.id, k)}
              onClick={(e) => {
                e.preventDefault();
                navigate(personPath(view.group.id, k));
              }}
            >
              {nameOf(k)}
            </a>
          </span>
        ))}
      </p>
      {record.detail && <p className="record-detail muted small">{record.detail}</p>}
    </article>
  );
}
