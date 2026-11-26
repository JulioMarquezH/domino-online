import { describe, expect, it } from 'vitest';
import {
  buildHallOfFame,
  cleanTournamentName,
  type HallMatchInput,
  type HallTournamentInput,
  type Pairing,
} from '../src';

let clock = 0;
/** A match where pair 1 (or 2) wins `a`-`b`. */
function m(
  jornada: number,
  slot: number,
  pairing: Pairing,
  s1: number,
  s2: number,
): HallMatchInput {
  clock++;
  return {
    jornada,
    slot,
    pairing,
    winnerPair: s1 > s2 ? 1 : 2,
    scorePair1: s1,
    scorePair2: s2,
    endedAt: `2026-02-01T00:${String(clock).padStart(2, '0')}:00Z`,
  };
}

/**
 * Tournament 1 (finished): Julio is A, Oscar B, Jesús C, Stephan D. A wins every match and
 * gives B one zapatero, so A is champion.
 */
function first(): HallTournamentInput {
  const matches = [
    m(1, 1, 'AB-CD', 100, 60), // A+B beat C+D
    m(1, 2, 'AC-BD', 105, 0), // A+C zapatero to B+D
    m(1, 3, 'AD-BC', 110, 90), // A+D
    m(2, 1, 'AB-CD', 40, 100), // C+D beat A+B
    m(2, 2, 'AC-BD', 100, 20),
    m(2, 3, 'AD-BC', 100, 70),
    m(3, 1, 'AB-CD', 100, 80),
    m(3, 2, 'AC-BD', 101, 99),
    m(3, 3, 'AD-BC', 100, 95),
    m(4, 1, 'AB-CD', 100, 50),
    m(4, 2, 'AC-BD', 100, 10),
    m(4, 3, 'AD-BC', 100, 30),
  ];
  return {
    id: 'T1',
    name: null,
    createdAt: '2026-02-01T00:00:00Z',
    finishedAt: '2026-02-02T00:00:00Z',
    status: 'finished',
    players: [
      { letter: 'A', name: 'Julio' },
      { letter: 'B', name: 'Oscar' },
      { letter: 'C', name: 'Jesús' },
      { letter: 'D', name: 'Stephan' },
    ],
    matches,
  };
}

/**
 * Tournament 2, "Copa de marzo" (ended early by an admin): same people, other letters, "jesus"
 * written without the accent.
 */
function second(status: 'active' | 'finished' = 'finished'): HallTournamentInput {
  return {
    id: 'T2',
    name: 'Copa de marzo',
    createdAt: '2026-03-01T00:00:00Z',
    finishedAt: status === 'finished' ? '2026-03-02T00:00:00Z' : null,
    status,
    players: [
      { letter: 'A', name: 'jesus' },
      { letter: 'B', name: 'Stephan' },
      { letter: 'C', name: 'Oscar' },
      { letter: 'D', name: 'Julio' },
    ],
    // jesus + Stephan beat Oscar + Julio; a voided match never counts.
    matches: [m(1, 1, 'AB-CD', 100, 0), { ...m(1, 2, 'AC-BD', 0, 100), voided: true }],
  };
}

describe('hall of fame', () => {
  it('shows every finished tournament with its name and counts every match of them', () => {
    const hall = buildHallOfFame([second(), first()]);
    expect(hall.totals).toEqual({ tournaments: 2, matches: 13, zapateros: 2, people: 4 });
    // Newest first, numbered by creation order; no name shows as "Torneo #n".
    expect(hall.seasons.map((s) => [s.id, s.number, s.label])).toEqual([
      ['T2', 2, 'Copa de marzo'],
      ['T1', 1, 'Torneo #1'],
    ]);
    expect(hall.seasons[1]?.champions).toEqual(['julio']);
    // Each tournament carries its results, in schedule order, by person.
    expect(hall.seasons[1]?.matches).toHaveLength(12);
    expect(hall.seasons[1]?.matches[1]).toEqual({
      jornada: 1,
      slot: 2,
      pairs: [
        ['julio', 'jesus'],
        ['oscar', 'stephan'],
      ],
      scores: [105, 0],
      winner: 1,
      shutout: true,
    });
    // The voided match of tournament 2 is not among its results.
    expect(hall.seasons[0]?.matches).toHaveLength(1);
    expect(hall.seasons[0]?.champions.sort()).toEqual(['jesus', 'stephan']);

    const julio = hall.people.find((p) => p.key === 'julio');
    expect(julio).toMatchObject({ titles: 1, tournaments: 2, pj: 13, pg: 11, zap: 1 });
    // Lost the last match (tournament 2) after winning the eight before it.
    expect(julio?.longestStreak).toBe(8);
    expect(julio?.currentStreak).toBe(-1);
    expect(julio?.form.at(-1)).toBe(false);
    // Placements: newest first, with the tournament's name.
    expect(julio?.placements.map((p) => [p.number, p.label])).toEqual([
      [2, 'Copa de marzo'],
      [1, 'Torneo #1'],
    ]);
    // Ranking: titles first, then podiums. Jesús and Julio have a title each; Jesús was also
    // second in tournament 1.
    expect(hall.people.slice(0, 2).map((p) => [p.key, p.titles, p.seconds])).toEqual([
      ['jesus', 1, 1],
      ['julio', 1, 0],
    ]);
  });

  it('keeps a tournament still being played out of the public hall', () => {
    const hall = buildHallOfFame([first(), second('active')]);
    expect(hall.seasons.map((s) => s.id)).toEqual(['T1']);
    expect(hall.totals.matches).toBe(12);
    expect(hall.people.find((p) => p.key === 'julio')?.pj).toBe(12);
  });

  it('is the same person whatever the accents or capitals, shown with the latest spelling', () => {
    const hall = buildHallOfFame([first(), second()]);
    const jesus = hall.people.filter((p) => p.key === 'jesus');
    expect(jesus).toHaveLength(1);
    expect(jesus[0]?.name).toBe('jesus');
    expect(jesus[0]?.tournaments).toBe(2);
  });

  it('finds the best partner, the bestia negra and the favourite victim', () => {
    const hall = buildHallOfFame([first()]);
    const oscar = hall.people.find((p) => p.key === 'oscar');
    // Oscar won 3 of 4 with Julio (AB-CD in jornadas 1, 3, 4).
    expect(oscar?.bestMate).toMatchObject({ key: 'julio', pj: 4, pg: 3 });
    // Julio was on the other side 8 times and beat Oscar every time.
    expect(oscar?.nemesis).toMatchObject({ key: 'julio', meetings: 8, wins: 0, losses: 8 });
    const julio = hall.people.find((p) => p.key === 'julio');
    expect(julio?.victim?.losses).toBe(0);
    expect(julio?.nemesis).toBeNull();
  });

  it('gives a tied first place a title each and the last place the spoon', () => {
    const tie: HallTournamentInput = {
      id: 'T3',
      name: null,
      createdAt: '2026-04-01T00:00:00Z',
      finishedAt: '2026-04-02T00:00:00Z',
      status: 'finished',
      players: [
        { letter: 'A', name: 'Ana' },
        { letter: 'B', name: 'Beto' },
        { letter: 'C', name: 'Caro' },
        { letter: 'D', name: 'Dani' },
      ],
      // A+B win twice with the same scores: A and B tie on everything.
      matches: [m(1, 1, 'AB-CD', 100, 50), m(1, 2, 'AB-CD', 100, 50)],
    };
    const hall = buildHallOfFame([tie]);
    expect(hall.seasons[0]?.champions.sort()).toEqual(['ana', 'beto']);
    expect(
      hall.people
        .filter((p) => p.titles === 1)
        .map((p) => p.key)
        .sort(),
    ).toEqual(['ana', 'beto']);
    expect(
      hall.people
        .filter((p) => p.spoons === 1)
        .map((p) => p.key)
        .sort(),
    ).toEqual(['caro', 'dani']);
    // Titles are not a record card: the ranking already leads with them.
    expect(hall.records.find((r) => r.id === 'titles')).toBeUndefined();
  });

  it('keeps records: the worst beating, the golden pair, the most zapateado', () => {
    const hall = buildHallOfFame([first(), second()]);
    const beating = hall.records.find((r) => r.id === 'beating');
    // 105-0 in tournament 1 came first; 100-0 later does not beat it.
    expect(beating).toMatchObject({ value: '105-0', holders: ['julio', 'jesus'] });
    expect(beating?.detail).toBe('a Oscar y Stephan · Torneo #1');
    // Oscar took the 105-0 in tournament 1 and the 100-0 in tournament 2.
    expect(hall.records.find((r) => r.id === 'zapped')).toMatchObject({
      holders: ['oscar'],
      value: '2',
    });
  });

  it('a tournament ended before anyone played adds nobody to the hall', () => {
    const empty: HallTournamentInput = { ...second(), id: 'T4', matches: [] };
    const hall = buildHallOfFame([empty]);
    expect(hall.people).toEqual([]);
    expect(hall.records).toEqual([]);
    expect(hall.seasons).toHaveLength(1);
  });

  it('cleans tournament names', () => {
    expect(cleanTournamentName('  Copa   de noviembre ')).toBe('Copa de noviembre');
    expect(cleanTournamentName('')).toBeNull();
    expect(cleanTournamentName('x'.repeat(41))).toBeNull();
    expect(cleanTournamentName(7)).toBeNull();
  });
});
