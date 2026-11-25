/**
 * Hall of fame of a group: everything derived from the tournaments' match records, as pure
 * functions (the server stores nothing extra).
 *
 * People are identified across tournaments by their name key ("José" = "jose"), the same rule
 * that makes names unique inside a tournament. Titles and podiums only come from finished
 * tournaments; the career numbers (matches, wins, zapateros, Avg) count every match played,
 * including those of a tournament still in progress. Voided matches never count.
 */
import {
  computeStandings,
  isShutout,
  normalizeNameKey,
  pairingPairs,
  type Letter,
  type LetterAssignment,
  type PlayedMatch,
  type StandingRow,
} from './tournament';

export const GROUP_NAME_MAX_LENGTH = 30;
/** Fewer matches than this and a percentage is not a record yet. */
export const RECORD_MIN_MATCHES = 6;
/** Meetings needed before someone counts as your "bestia negra" or favourite victim. */
export const RIVAL_MIN_MEETINGS = 3;

/** Trimmed, single-spaced group name (1–30 chars) or null. */
export function cleanGroupName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.replace(/\s+/g, ' ').trim();
  if (name.length < 1 || [...name].length > GROUP_NAME_MAX_LENGTH) return null;
  return name;
}

export interface HallMatchInput extends PlayedMatch {
  endedAt: string;
}

export interface HallTournamentInput {
  id: string;
  createdAt: string;
  finishedAt: string | null;
  status: 'active' | 'finished';
  players: LetterAssignment[];
  matches: HallMatchInput[];
}

export interface HallSeason {
  id: string;
  /** 1 for the group's first tournament, in creation order. */
  number: number;
  status: 'active' | 'finished';
  createdAt: string;
  finishedAt: string | null;
  played: number;
  standings: (StandingRow & { key: string })[];
  /** Name keys sharing first place (finished tournaments only). */
  champions: string[];
}

export interface Placement {
  tournamentId: string;
  number: number;
  rank: number;
  finished: boolean;
}

export interface Mate {
  key: string;
  name: string;
  pj: number;
  pg: number;
}

export interface Rival {
  key: string;
  name: string;
  /** Matches where this person was on the other side. */
  meetings: number;
  wins: number;
  losses: number;
}

export interface HallPerson {
  key: string;
  /** The name as written in their latest tournament. */
  name: string;
  tournaments: number;
  /** Finished tournaments only. */
  titles: number;
  seconds: number;
  thirds: number;
  /** Last place in a finished tournament. */
  spoons: number;
  pj: number;
  pg: number;
  /** 0..1; 0 with no matches. */
  winRate: number;
  pts: number;
  avg: number;
  zap: number;
  zapReceived: number;
  longestStreak: number;
  /** Positive: wins in a row now; negative: losses in a row. */
  currentStreak: number;
  /** Most recent last: true = won. Up to 10. */
  form: boolean[];
  placements: Placement[];
  bestMate: Mate | null;
  mates: Mate[];
  /** Beat this person most often (at least RIVAL_MIN_MEETINGS meetings). */
  nemesis: Rival | null;
  /** This person beat them most often. */
  victim: Rival | null;
  rivals: Rival[];
}

export interface HallRecord {
  id: string;
  title: string;
  /** Who holds it (ties share it). */
  holders: string[];
  value: string;
  detail?: string;
}

export interface HallView {
  group: { id: string; name: string; createdAt: string };
  totals: {
    tournaments: number;
    finished: number;
    matches: number;
    zapateros: number;
    people: number;
  };
  /** Newest first. */
  seasons: HallSeason[];
  /** The historical ranking: titles, then podiums, then win rate, then Avg. */
  people: HallPerson[];
  records: HallRecord[];
}

interface Acc {
  key: string;
  name: string;
  nameAt: string;
  tournaments: Set<string>;
  results: { won: boolean; at: string; order: number }[];
  titles: number;
  seconds: number;
  thirds: number;
  spoons: number;
  pts: number;
  avg: number;
  zap: number;
  zapReceived: number;
  placements: Placement[];
  mates: Map<string, Mate>;
  rivals: Map<string, Rival>;
}

/** Ranking order of the historical table. */
export function compareHallPeople(a: HallPerson, b: HallPerson): number {
  return (
    b.titles - a.titles ||
    b.seconds - a.seconds ||
    b.thirds - a.thirds ||
    b.winRate - a.winRate ||
    b.avg - a.avg ||
    b.pj - a.pj ||
    a.name.localeCompare(b.name, 'es')
  );
}

function streaks(results: boolean[]): { longest: number; current: number } {
  let longest = 0;
  let run = 0;
  for (const won of results) {
    run = won ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let current = 0;
  for (let i = results.length - 1; i >= 0; i--) {
    const won = results[i] as boolean;
    if (current === 0) current = won ? 1 : -1;
    else if (won === current > 0) current += won ? 1 : -1;
    else break;
  }
  return { longest, current };
}

const pct = (x: number) => `${Math.round(x * 100)} %`;
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

/** Everyone tied at the top of `items` by `score` (only if the best score passes `min`). */
function leaders<T>(items: T[], score: (t: T) => number, min = 1): T[] {
  const best = Math.max(...items.map(score));
  if (!Number.isFinite(best) || best < min) return [];
  return items.filter((t) => score(t) === best);
}

export function buildHallOfFame(
  group: { id: string; name: string; createdAt: string },
  tournaments: readonly HallTournamentInput[],
): HallView {
  const ordered = [...tournaments].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const people = new Map<string, Acc>();
  const seasons: HallSeason[] = [];
  let matches = 0;
  let zapateros = 0;
  let order = 0;
  type Margin = { margin: number; winners: string[]; losers: string[]; score: string; t: number };
  // Held in an object: TypeScript can't follow a `let` reassigned inside the callbacks below.
  const beating: { best: Margin | null } = { best: null };

  const accOf = (key: string, name: string, at: string): Acc => {
    let a = people.get(key);
    if (!a) {
      a = {
        key,
        name,
        nameAt: at,
        tournaments: new Set(),
        results: [],
        titles: 0,
        seconds: 0,
        thirds: 0,
        spoons: 0,
        pts: 0,
        avg: 0,
        zap: 0,
        zapReceived: 0,
        placements: [],
        mates: new Map(),
        rivals: new Map(),
      };
      people.set(key, a);
    } else if (at >= a.nameAt) {
      a.name = name;
      a.nameAt = at;
    }
    return a;
  };

  ordered.forEach((t, index) => {
    const number = index + 1;
    const counted = t.matches.filter((m) => !m.voided);
    const keyOf = new Map<Letter, string>(
      t.players.map((p) => [p.letter, normalizeNameKey(p.name)]),
    );
    const nameOf = new Map<Letter, string>(t.players.map((p) => [p.letter, p.name]));
    const standings = computeStandings(t.players, counted).map((r) => ({
      ...r,
      key: keyOf.get(r.letter) as string,
    }));
    const finished = t.status === 'finished';
    seasons.push({
      id: t.id,
      number,
      status: t.status,
      createdAt: t.createdAt,
      finishedAt: t.finishedAt,
      played: counted.length,
      standings,
      champions: finished ? standings.filter((r) => r.rank === 1).map((r) => r.key) : [],
    });
    if (counted.length === 0) return; // a tournament nobody played yet adds nobody

    for (const p of t.players) accOf(normalizeNameKey(p.name), p.name, t.createdAt);
    const worst = Math.max(...standings.map((r) => r.rank));
    for (const r of standings) {
      const a = people.get(r.key) as Acc;
      a.tournaments.add(t.id);
      a.pts += r.pts;
      a.avg += r.avg;
      a.zap += r.zap;
      a.zapReceived += r.zapReceived;
      a.placements.push({ tournamentId: t.id, number, rank: r.rank, finished });
      if (finished) {
        if (r.rank === 1) a.titles++;
        else if (r.rank === 2) a.seconds++;
        else if (r.rank === 3) a.thirds++;
        if (r.rank === worst && worst > 1) a.spoons++;
      }
    }

    const byTime = [...counted].sort(
      (x, y) => x.endedAt.localeCompare(y.endedAt) || x.jornada - y.jornada || x.slot - y.slot,
    );
    for (const m of byTime) {
      matches++;
      order++;
      const shutout = isShutout(m);
      if (shutout) zapateros++;
      const pairs = pairingPairs(m.pairing);
      const keys = pairs.map((pair) => pair.map((l) => keyOf.get(l) as string));
      const names = pairs.map((pair) => pair.map((l) => nameOf.get(l) as string));
      pairs.forEach((_, i) => {
        const won = m.winnerPair === i + 1;
        const mine = keys[i] as string[];
        const theirs = keys[1 - i] as string[];
        mine.forEach((k, j) => {
          const a = people.get(k) as Acc;
          a.results.push({ won, at: m.endedAt, order });
          const mateKey = mine[1 - j] as string;
          const mate = a.mates.get(mateKey) ?? {
            key: mateKey,
            name: (names[i] as string[])[1 - j] as string,
            pj: 0,
            pg: 0,
          };
          mate.pj++;
          if (won) mate.pg++;
          a.mates.set(mateKey, mate);
          theirs.forEach((rk, ri) => {
            const rival = a.rivals.get(rk) ?? {
              key: rk,
              name: (names[1 - i] as string[])[ri] as string,
              meetings: 0,
              wins: 0,
              losses: 0,
            };
            rival.meetings++;
            if (won) rival.wins++;
            else rival.losses++;
            a.rivals.set(rk, rival);
          });
        });
      });
      const margin = Math.abs(m.scorePair1 - m.scorePair2);
      if (!beating.best || margin > beating.best.margin) {
        const w = m.winnerPair - 1;
        beating.best = {
          margin,
          winners: names[w] as string[],
          losers: names[1 - w] as string[],
          score: `${Math.max(m.scorePair1, m.scorePair2)}-${Math.min(m.scorePair1, m.scorePair2)}`,
          t: number,
        };
      }
    }
  });

  const list: HallPerson[] = [...people.values()].map((a) => {
    const results = a.results.sort((x, y) => x.order - y.order).map((r) => r.won);
    const pg = results.filter(Boolean).length;
    const { longest, current } = streaks(results);
    // Current display names for mates and rivals (someone may have changed how they write it).
    const fresh = <T extends { key: string; name: string }>(x: T): T => ({
      ...x,
      name: people.get(x.key)?.name ?? x.name,
    });
    const mates = [...a.mates.values()]
      .map(fresh)
      .sort((x, y) => y.pg - x.pg || y.pg / y.pj - x.pg / x.pj || y.pj - x.pj);
    const rivals = [...a.rivals.values()].map(fresh);
    const met = rivals.filter((r) => r.meetings >= RIVAL_MIN_MEETINGS);
    const nemesis =
      [...met]
        .filter((r) => r.losses > r.wins)
        .sort((x, y) => y.losses - y.wins - (x.losses - x.wins) || y.losses - x.losses)[0] ?? null;
    const victim =
      [...met]
        .filter((r) => r.wins > r.losses)
        .sort((x, y) => y.wins - y.losses - (x.wins - x.losses) || y.wins - x.wins)[0] ?? null;
    return {
      key: a.key,
      name: a.name,
      tournaments: a.tournaments.size,
      titles: a.titles,
      seconds: a.seconds,
      thirds: a.thirds,
      spoons: a.spoons,
      pj: results.length,
      pg,
      winRate: results.length ? pg / results.length : 0,
      pts: a.pts,
      avg: a.avg,
      zap: a.zap,
      zapReceived: a.zapReceived,
      longestStreak: longest,
      currentStreak: current,
      form: results.slice(-10),
      placements: [...a.placements].sort((x, y) => y.number - x.number),
      bestMate: mates[0] ?? null,
      mates,
      nemesis,
      victim,
      rivals: rivals.sort((x, y) => y.meetings - x.meetings || x.name.localeCompare(y.name, 'es')),
    };
  });
  list.sort(compareHallPeople);

  // ── records ──
  const records: HallRecord[] = [];
  const add = (
    id: string,
    title: string,
    holders: HallPerson[],
    value: string,
    detail?: string,
  ) => {
    if (holders.length)
      records.push({ id, title, holders: holders.map((h) => h.key), value, detail });
  };
  const titled = leaders(list, (p) => p.titles);
  add('titles', 'Más títulos', titled, `${titled[0]?.titles ?? 0} 🏆`);
  const regulars = list.filter((p) => p.pj >= RECORD_MIN_MATCHES);
  const best = leaders(regulars, (p) => p.winRate, 0.0001);
  add(
    'win-rate',
    'Mejor % de victorias',
    best,
    pct(best[0]?.winRate ?? 0),
    `mínimo ${RECORD_MIN_MATCHES} partidos`,
  );
  const zapper = leaders(list, (p) => p.zap);
  add('zap', 'Más zapateros dados', zapper, String(zapper[0]?.zap ?? 0));
  const zapped = leaders(list, (p) => p.zapReceived);
  add('zapped', 'El más zapateado', zapped, String(zapped[0]?.zapReceived ?? 0));
  const streak = leaders(list, (p) => p.longestStreak, 2);
  add('streak', 'Racha más larga', streak, `${streak[0]?.longestStreak ?? 0} seguidos`);
  const avg = leaders(list, (p) => p.avg, 1);
  add('avg', 'Mejor Avg histórico', avg, signed(avg[0]?.avg ?? 0));

  // The pair that won the most matches together (each pair once).
  const pairs = new Map<string, { keys: [string, string]; pg: number; pj: number }>();
  for (const p of list) {
    for (const m of p.mates) {
      const keys = [p.key, m.key].sort() as [string, string];
      pairs.set(keys.join('|'), { keys, pg: m.pg, pj: m.pj });
    }
  }
  const duo = leaders([...pairs.values()], (x) => x.pg);
  if (duo.length === 1) {
    const d = duo[0] as { keys: [string, string]; pg: number; pj: number };
    records.push({
      id: 'duo',
      title: 'Pareja de oro',
      holders: d.keys,
      value: `${d.pg} victorias juntos`,
      detail: `de ${d.pj} partidos`,
    });
  }
  const b = beating.best;
  if (b && b.margin > 0) {
    const keys = b.winners.map((n) => normalizeNameKey(n));
    records.push({
      id: 'beating',
      title: 'La paliza',
      holders: keys,
      value: b.score,
      detail: `a ${b.losers.join(' y ')} · torneo #${b.t}`,
    });
  }

  return {
    group,
    totals: {
      tournaments: ordered.length,
      finished: ordered.filter((t) => t.status === 'finished').length,
      matches,
      zapateros,
      people: list.length,
    },
    seasons: seasons.reverse(),
    people: list,
    records,
  };
}
