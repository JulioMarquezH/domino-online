import {
  GROUP_NAME_MAX_LENGTH,
  LETTERS,
  NAME_MAX_LENGTH,
  TOURNAMENT_PLAYERS,
  cleanGroupName,
  normalizeNameKey,
  validateTournamentNames,
  type GroupChoice,
  type GroupRef,
  type GroupSummary,
  type LetterAssignment,
} from '@domino/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { refreshKnownGroups } from '../net/groups';
import { createTournament } from '../net/tournament';
import { groupPath, navigate, tournamentPath, tournamentUrl } from '../net/router';
import { storage } from '../net/storage';
import { useCopied } from '../ui/hooks';
import { CheckIcon, LinkIcon } from '../ui/icons';

type Step =
  | { kind: 'names' }
  | { kind: 'confirm'; names: string[]; group: GroupChoice; groupName: string }
  | { kind: 'reveal'; id: string; players: LetterAssignment[]; group: GroupRef | null };

export function TournamentCreate() {
  const [step, setStep] = useState<Step>({ kind: 'names' });
  return (
    <div className="screen center-screen tournament-create">
      {step.kind === 'names' && (
        <NamesStep
          onNext={(names, group, groupName) =>
            setStep({ kind: 'confirm', names, group, groupName })
          }
        />
      )}
      {step.kind === 'confirm' && (
        <ConfirmStep
          names={step.names}
          group={step.group}
          groupName={step.groupName}
          onBack={() => setStep({ kind: 'names' })}
          onCreated={(id, players, group) => setStep({ kind: 'reveal', id, players, group })}
        />
      )}
      {step.kind === 'reveal' && (
        <RevealStep id={step.id} players={step.players} group={step.group} />
      )}
    </div>
  );
}

/** The group to preselect: the one in the link (from its hall), else the latest one used. */
function initialGroup(): string {
  const wanted = new URLSearchParams(window.location.search).get('grupo')?.toUpperCase();
  const known = storage.getKnownGroups();
  if (wanted && known.some((g) => g.id === wanted)) return wanted;
  return known[0]?.id ?? 'new';
}

function NamesStep({
  onNext,
}: {
  onNext: (names: string[], group: GroupChoice, groupName: string) => void;
}) {
  const [names, setNames] = useState<string[]>(() => Array(TOURNAMENT_PLAYERS).fill(''));
  const [error, setError] = useState<string | null>(null);
  const [groups, setGroups] = useState(() => storage.getKnownGroups());
  const [people, setPeople] = useState<Record<string, GroupSummary['people']>>({});
  const [groupId, setGroupId] = useState(initialGroup);
  const [newGroup, setNewGroup] = useState('');

  useEffect(() => {
    let alive = true;
    void refreshKnownGroups().then((items) => {
      if (!alive) return;
      setGroups(storage.getKnownGroups());
      setPeople(Object.fromEntries(items.map((g) => [g.id, g.people])));
      // The preselected group no longer exists: start a new one.
      setGroupId((id) => (id === 'new' || items.some((g) => g.id === id) ? id : 'new'));
    });
    return () => {
      alive = false;
    };
  }, []);

  const used = new Set(names.map((n) => normalizeNameKey(n)).filter(Boolean));
  const suggestions = groupId === 'new' ? [] : (people[groupId] ?? []);
  const fill = (name: string) => {
    const i = names.findIndex((n) => n.trim() === '');
    if (i < 0) return;
    setNames(names.map((x, j) => (j === i ? name : x)));
    setError(null);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    let group: GroupChoice;
    let groupName: string;
    if (groupId === 'new') {
      const clean = cleanGroupName(newGroup);
      if (!clean) {
        setError(`Ponle un nombre al grupo (máximo ${GROUP_NAME_MAX_LENGTH} caracteres).`);
        return;
      }
      group = { newName: clean };
      groupName = clean;
    } else {
      group = { id: groupId };
      groupName = groups.find((g) => g.id === groupId)?.name ?? '';
    }
    const check = validateTournamentNames(names);
    if (check.ok) return onNext(check.names, group, groupName);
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

      <div className="group-choice" role="group" aria-label="Grupo del torneo">
        <span className="field-label">Grupo (su salón de la fama)</span>
        <div className="group-options">
          {groups.map((g) => (
            <button
              type="button"
              key={g.id}
              className={`chip-btn ${groupId === g.id ? 'on' : ''}`}
              aria-pressed={groupId === g.id}
              onClick={() => setGroupId(g.id)}
            >
              {g.name}
            </button>
          ))}
          <button
            type="button"
            className={`chip-btn ${groupId === 'new' ? 'on' : ''}`}
            aria-pressed={groupId === 'new'}
            onClick={() => setGroupId('new')}
          >
            + Grupo nuevo
          </button>
        </div>
        {groupId === 'new' && (
          <label className="field">
            <span>Nombre del grupo</span>
            <input
              value={newGroup}
              onChange={(e) => {
                setNewGroup(e.target.value);
                setError(null);
              }}
              maxLength={GROUP_NAME_MAX_LENGTH}
              placeholder="Los de siempre"
              autoComplete="off"
            />
          </label>
        )}
        {suggestions.length > 0 && (
          <div className="name-suggestions" aria-label="Jugadores del grupo">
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
      </div>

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
  group,
  groupName,
  onBack,
  onCreated,
}: {
  names: string[];
  group: GroupChoice;
  groupName: string;
  onBack: () => void;
  onCreated: (id: string, players: LetterAssignment[], group: GroupRef | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    const res = await createTournament(names, group);
    if (res.ok) return onCreated(res.id, res.players, res.group);
    setBusy(false);
    setError(
      res.code === 'RATE_LIMITED'
        ? 'Has creado muchos torneos seguidos. Espera un rato y vuelve a intentarlo.'
        : res.code === 'GROUP_NOT_FOUND'
          ? 'Ese grupo ya no existe. Vuelve atrás y elige otro.'
          : 'No pudimos crear el torneo. Revisa tu conexión e inténtalo de nuevo.',
    );
  };

  return (
    <div className="card narrow-card" role="group" aria-label="Confirmar nombres">
      <p className="eyebrow">Confirma</p>
      <h1 className="title">¿Están bien escritos?</h1>
      <ul className="confirm-names">
        {names.map((n, i) => (
          <li key={i}>
            <span className="muted small">Jugador {i + 1}</span>
            <strong>{n}</strong>
          </li>
        ))}
      </ul>
      <p className="muted small">
        Grupo: <strong>{groupName}</strong>
        {'newName' in group && ' (nuevo)'}
      </p>
      <p className="notice-lock">Estos nombres no se pueden cambiar después.</p>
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
  group,
}: {
  id: string;
  players: LetterAssignment[];
  group: GroupRef | null;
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
      <p className="eyebrow">El sorteo de letras</p>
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
          {group && (
            <button
              type="button"
              className="btn ghost small"
              onClick={() => navigate(groupPath(group.id))}
            >
              Salón de la fama de {group.name}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
