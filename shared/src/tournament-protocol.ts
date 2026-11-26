/** Wire types for the tournament feature (Socket.IO). The client never sends results or schedules. */
import type { HallView } from './hall';
import type { Ack, MicState, RTCIceServerConfig, SignalPayload } from './protocol';
import type { Letter, LetterAssignment, Pair, Pairing, StandingRow } from './tournament';

export type MatchStatus = 'pendiente' | 'jugando' | 'terminado';

export interface TournamentMatchView {
  /** 1..12 across the whole tournament. */
  number: number;
  jornada: number;
  /** 1..3 inside the jornada. */
  slot: number;
  pairing: Pairing;
  pairs: [Pair, Pair];
  status: MatchStatus;
  result: {
    winnerPair: 1 | 2;
    scorePair1: number;
    scorePair2: number;
    shutout: boolean;
    /** ISO UTC; the client renders it in the viewer's local time. */
    endedAt: string;
  } | null;
}

export interface TournamentView {
  id: string;
  /** What the players called it; null for tournaments created before names existed. */
  name: string | null;
  createdAt: string;
  target: number;
  status: 'active' | 'finished';
  players: LetterAssignment[];
  /** Only the jornadas already drawn (the next one appears when the previous finishes). */
  jornadas: { number: number; matches: TournamentMatchView[] }[];
  currentJornada: number | null;
  /** The one match with a "Jugar" button. */
  next: { jornada: number; slot: number; number: number } | null;
  standings: StandingRow[];
  /** Filled once all 12 matches are recorded; several letters = tied champions. */
  champions: Letter[];
  played: number;
}

export interface TournamentCreated {
  id: string;
  name: string | null;
  /** In the order the names were typed, each with the letter the server drew. */
  players: LetterAssignment[];
}

export interface TournamentEntered {
  id: string;
  /** For the tournament's voice call. */
  iceServers: RTCIceServerConfig[];
  /** Stored by the device (localStorage `tournament:<id>`) to skip the name prompt next time. */
  token: string;
  you: LetterAssignment;
  view: TournamentView;
}

/** Someone in the tournament's voice call. `session` changes on every reconnection. */
export interface TournamentVoiceMember {
  letter: Letter;
  session: string;
  mic: MicState;
}

export interface TournamentSummary {
  id: string;
  status: 'active' | 'finished';
  played: number;
  name: string | null;
}

/** Full export for "Descargar respaldo": everything stored, including voided matches. */
export interface TournamentExport {
  format: 'domino-torneo/1';
  exportedAt: string;
  tournament: {
    id: string;
    createdAt: string;
    target: number;
    status: 'active' | 'finished';
    finishedAt: string | null;
  };
  players: LetterAssignment[];
  jornadas: { number: number; matchOrder: Pairing[]; createdAt: string }[];
  matches: {
    id: number;
    jornada: number;
    slot: number;
    pairing: Pairing;
    roomId: string | null;
    startedAt: string | null;
    endedAt: string;
    winnerPair: 1 | 2;
    scorePair1: number;
    scorePair2: number;
    shutout: boolean;
    hands: unknown;
    voidedAt: string | null;
    voidedReason: string | null;
  }[];
}

export type TournamentErrorCode =
  | 'NOT_FOUND'
  | 'NEED_NAME'
  | 'NAME_INVALID'
  | 'NAME_UNKNOWN'
  | 'RATE_LIMITED'
  | 'NOT_AUTHENTICATED'
  | 'FINISHED'
  | 'INVALID'
  | 'NAMES_COUNT'
  | 'NAME_DUPLICATE'
  | 'TOURNAMENT_NAME_INVALID'
  | 'FAILED';

export interface TournamentClientToServer {
  'tournament:create': (
    p: { names: string[]; name?: string },
    ack: (r: Ack<TournamentCreated>) => void,
  ) => void;
  'tournament:enter': (
    p: { id: string; name?: string; token?: string },
    ack: (r: Ack<TournamentEntered>) => void,
  ) => void;
  /** Validates the IDs a device remembers; unknown ones are simply absent from the answer. */
  'tournament:list': (
    p: { ids: string[] },
    ack: (r: Ack<{ items: TournamentSummary[] }>) => void,
  ) => void;
  /** Opens (or returns the already-open) room of the next pending match. */
  'tournament:play': (ack: (r: Ack<{ roomId: string }>) => void) => void;
  'tournament:export': (ack: (r: Ack<{ data: TournamentExport }>) => void) => void;
  'tournament:leave': () => void;
  /** The public hall of fame: every finished tournament. */
  'hall:get': (ack: (r: Ack<{ view: HallView }>) => void) => void;
  /** Voice call of the tournament (one per tournament, from its page through its matches). */
  'tvoice:signal': (p: { to: Letter; toSession: string; data: SignalPayload }) => void;
  'tvoice:mic': (p: { mic: MicState }) => void;
}

export interface TournamentServerToClient {
  'tournament:state': (view: TournamentView) => void;
  'tvoice:members': (p: { id: string; members: TournamentVoiceMember[] }) => void;
  'tvoice:signal': (p: { from: Letter; fromSession: string; data: SignalPayload }) => void;
}

/** What a tournament room tells its four players about itself. */
export interface TournamentRoomInfo {
  id: string;
  jornada: number;
  slot: number;
  number: number;
  pairing: Pairing;
  /** True once the result is in the database (the room then shows "Partido guardado"). */
  saved: boolean;
  /** The four registered players and their fixed seats (so the lobby can say who is missing). */
  roster: { letter: Letter; name: string; seat: 0 | 1 | 2 | 3 }[];
}
