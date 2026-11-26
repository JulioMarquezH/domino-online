import {
  LETTERS,
  NAME_MAX_LENGTH,
  TOURNAMENT_PLAYERS,
  TOURNAMENT_TITLE_MAX_LENGTH,
  cleanTournamentName,
  normalizeNameKey,
  validateTournamentNames,
  type LetterAssignment,
} from '@domino/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { fetchHall } from '../net/hall';
import { createTournament } from '../net/tournament';
import { hallPath, navigate, tournamentPath, tournamentUrl } from '../net/router';
import { useCopied } from '../ui/hooks';
import { CheckIcon, LinkIcon } from '../ui/icons';

type Step =
  | { kind: 'names' }
  | { kind: 'confirm'; names: string[]; title: string | null }
  | { kind: 'reveal'; id: string; players: LetterAssignment[]; title: string | null };

export function TournamentCreate() {
  const [step, setStep] = useState<Step>({ kind: 'names' });
  return (
    <div className="screen center-screen tournament-create">
      {step.kind === 'names' && (
        <NamesStep onNext={(names, title) => setStep({ kind: 'confirm', names, title })} />
      )}
      {step.kind === 'confirm' && (
        <ConfirmStep
          names={step.names}
          title={step.title}
          onBack={() => setStep({ kind: 'names' })}
          onCreated={(id, players, title) => setStep({ kind: 'reveal', id, players, title })}
        />
      )}
      {step.kind === 'reveal' && (
        <RevealStep id={step.id} players={step.players} title={step.title} />
      )}
    </div>
  );
}

function NamesStep({ onNext }: { onNext: (names: string[], title: string | null) => void }) {
  const [names, setNames] = useState<string[]>(() => Array(TOURNAMENT_PLAYERS).fill(''));
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  // People from the hall of fame, as chips: same spelling every time, so their palmarés adds up.
  const [people, setPeople] = useState<{ key: string; name: string }[]>([]);

  useEffect(() => {
    let alive = true;
    void fetchHall().then((r) => {
      if (alive && r.ok) setPeople(r.view.people.map((p) => ({ key: p.key, name: p.name })));
    });
    return () => {
      alive = false;
    };
  }, []);

  const used = new Set(names.map((n) => normalizeNameKey(n)).filter(Boolean));
  const suggestions = people.slice(0, 16);
  const fill = (name: string) => {
    const i = names.findIndex((n) => n.trim() === '');
    if (i < 0) return;
    setNames(names.map((x, j) => (j === i ? name : x)));
    setError(null);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim() ? cleanTournamentName(title) : null;
    if (title.trim() && !cleanTitle) {
      setError(`El nombre del torneo puede tener hasta ${TOURNAMENT_TITLE_MAX_LENGTH} caracteres.`);
      return;
    }
    const check = validateTournamentNames(names);
    if (check.ok) return onNext(check.names, cleanTitle);
    if (check.code === 'NAME_INVALID') {
      setError(
        `El nombre del jugador ${check.index + 1} debe tener entre 1 y ${NAME_MAX_LENGTH} caracteres.`,
      );
    } else if (check.code === 'NAME_DUPLICATE') {
      setError(
        `El jugador ${check.index + 1} repite un nombre (sin importar mayúsculas ni tildes).`,
      );
    } else {
      setError('Escribe los nombres de los cuatro jugadores.');
    }
  };

  return (
    <form className="card narrow-card" onSubmit={submit}>
      <p className="eyebrow">Torneo privado</p>
      <h1 className="title">Los cuatro jugadores</h1>
      <p className="muted">
        Doce partidos, cuatro jornadas. Escribe los nombres tal como cada quien los usará para
        entrar.
      </p>

      <label className="field">
        <span>Nombre del torneo (opcional)</span>
        <input
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setError(null);
          }}
          maxLength={TOURNAMENT_TITLE_MAX_LENGTH + 5}
          placeholder="Copa de diciembre"
          autoComplete="off"
          autoCapitalize="sentences"
          enterKeyHint="next"
        />
      </label>

      {suggestions.length > 0 && (
        <div className="name-suggestions" aria-label="Jugadores del salón de la fama">
          <span className="field-label">Toca para añadir</span>
          {suggestions.map((p) => (
            <button
              type="button"
              key={p.key}
              className="chip-btn"
              disabled={used.has(p.key) || names.every((n) => n.trim() !== '')}
              onClick={() => fill(p.name)}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}

      {names.map((n, i) => (
        <label className="field" key={i}>
          <span>Jugador {i + 1}</span>
          <input
            value={n}
            onChange={(e) => {
              setNames(names.map((x, j) => (j === i ? e.target.value : x)));
              setError(null);
            }}
            maxLength={NAME_MAX_LENGTH + 5}
            autoComplete="off"
            autoCapitalize="words"
            placeholder={['Ana', 'Beto', 'Caro', 'Dani'][i]}
            enterKeyHint={i === TOURNAMENT_PLAYERS - 1 ? 'go' : 'next'}
          />
        </label>
      ))}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn primary">
        Continuar
      </button>
      <button type="button" className="btn ghost small" onClick={() => navigate('/')}>
        Cancelar
      </button>
    </form>
  );
}

function ConfirmStep({
  names,
  title,
  onBack,
  onCreated,
}: {
  names: string[];
  title: string | null;
  onBack: () => void;
  onCreated: (id: string, players: LetterAssignment[], title: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    const res = await createTournament(names, title ?? undefined);
    if (res.ok) return onCreated(res.id, res.players, res.name);
    setBusy(false);
    setError(
      res.code === 'RATE_LIMITED'
        ? 'Has creado muchos torneos seguidos. Espera un rato y vuelve a intentarlo.'
        : res.code === 'TOURNAMENT_NAME_INVALID'
          ? 'Ese nombre de torneo no vale. Vuelve atrás y corrígelo.'
          : 'No pudimos crear el torneo. Revisa tu conexión e inténtalo de nuevo.',
    );
  };

  return (
    <div className="card narrow-card" role="group" aria-label="Confirmar nombres">
      <p className="eyebrow">Confirma</p>
      <h1 className="title">¿Están bien escritos?</h1>
      {title && (
        <p className="confirm-title">
          <span className="muted small">Torneo</span>
          <strong>{title}</strong>
        </p>
      )}
      <ul className="confirm-names">
        {names.map((n, i) => (
          <li key={i}>
            <span className="muted small">Jugador {i + 1}</span>
            <strong>{n}</strong>
          </li>
        ))}
      </ul>
      <p className="notice-lock">
        Estos nombres no se pueden cambiar después. Cuando termine, el torneo saldrá en el salón de
        la fama, que puede ver cualquiera.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn primary" onClick={create} disabled={busy}>
        {busy ? 'Creando…' : 'Crear torneo'}
      </button>
      <button type="button" className="btn ghost small" onClick={onBack} disabled={busy}>
        Corregir nombres
      </button>
    </div>
  );
}

const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The server already drew the letters; this only reveals them one by one. */
function RevealStep({
  id,
  players,
  title,
}: {
  id: string;
  players: LetterAssignment[];
  title: string | null;
}) {
  const [revealed, setRevealed] = useState(() => (prefersReducedMotion() ? players.length : 0));
  const [spin, setSpin] = useState(0);
  const [linkCopied, copyLink] = useCopied();
  const done = revealed >= players.length;

  useEffect(() => {
    if (done) return;
    const t = setTimeout(() => setRevealed((r) => r + 1), 1100);
    return () => clearTimeout(t);
  }, [revealed, done]);

  useEffect(() => {
    if (done) return;
    const t = setInterval(() => setSpin((s) => s + 1), 90);
    return () => clearInterval(t);
  }, [done]);

  const url = tournamentUrl(id);
  return (
    <div className="card narrow-card reveal-card">
      <p className="eyebrow">{title ?? 'El sorteo de letras'}</p>
      <h1 className="title">{done ? 'Letras asignadas' : 'Sorteando…'}</h1>
      <ul className="reveal-list" aria-live="polite">
        {players.map((p, i) => {
          const shown = i < revealed;
          const letter = shown ? p.letter : LETTERS[(spin + i) % LETTERS.length];
          return (
            <li
              key={p.letter}
              className={shown ? 'is-revealed' : 'is-spinning'}
              data-letter={shown ? p.letter : ''}
            >
              <span className="reveal-name">{p.name}</span>
              <span className="letter-badge big">{letter}</span>
            </li>
          );
        })}
      </ul>
      {done && (
        <div className="reveal-share">
          <p className="muted">
            Las letras ya no cambian. Comparte este enlace: cada quien entra escribiendo su nombre.
          </p>
          <p className="t-id big" aria-label="Código del torneo">
            {id}
          </p>
          <div className="row">
            <button type="button" className="btn secondary" onClick={() => copyLink(url)}>
              {linkCopied ? <CheckIcon size={18} /> : <LinkIcon size={18} />}
              {linkCopied ? 'Enlace copiado' : 'Copiar enlace'}
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => navigate(tournamentPath(id))}
            >
              Entrar al torneo
            </button>
          </div>
          <button type="button" className="btn ghost small" onClick={() => navigate(hallPath)}>
            Salón de la fama
          </button>
        </div>
      )}
    </div>
  );
}
