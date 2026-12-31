import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The microphone when the tournament link is opened directly. The page enters the tournament
 * when it loads and once more when the socket connects, usually while the browser is still
 * opening the mic. That used to throw the mic away for good.
 */

type Handler = (...args: unknown[]) => void;

/** A stand-in for socket.io: records what is emitted and lets the test play the server. */
const fake = vi.hoisted(() => ({
  handlers: new Map<string, ((...args: unknown[]) => void)[]>(),
  sent: [] as { event: string; args: unknown[] }[],
}));

vi.mock('socket.io-client', () => {
  const emit = (event: string, ...args: unknown[]) => void fake.sent.push({ event, args });
  return {
    io: () => ({
      on: (event: string, fn: Handler) => {
        fake.handlers.set(event, [...(fake.handlers.get(event) ?? []), fn]);
      },
      emit,
      timeout: () => ({ emit }),
    }),
  };
});

const TOURNAMENT = 'S5869A58WA83';

class FakeTrack {
  enabled = true;
  readyState = 'live';
  addEventListener() {}
  stop() {
    this.readyState = 'ended';
  }
}

/** One getUserMedia call the test answers whenever it wants. */
interface MicRequest {
  track: FakeTrack;
  allow: () => Promise<void>;
  deny: () => Promise<void>;
}
let requests: MicRequest[] = [];
const settle = () => new Promise<void>((r) => setTimeout(r, 0));

function getUserMedia(): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const track = new FakeTrack();
    const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
    requests.push({
      track,
      allow: () => (resolve(stream), settle()),
      deny: () => (reject(new DOMException('no', 'NotAllowedError')), settle()),
    });
  });
}

const fire = (event: string, ...args: unknown[]) =>
  fake.handlers.get(event)?.forEach((fn) => fn(...args));

/** The server accepts every tournament:enter that is waiting, in order. */
async function acceptEntries(): Promise<number> {
  const entries = fake.sent.filter((m) => m.event === 'tournament:enter');
  fake.sent = fake.sent.filter((m) => m.event !== 'tournament:enter');
  for (const e of entries) {
    const ack = e.args.at(-1) as Handler;
    ack(null, {
      ok: true,
      id: TOURNAMENT,
      token: 'token',
      you: { letter: 'D', name: 'Julio' },
      view: { id: TOURNAMENT, players: [{ letter: 'D', name: 'Julio' }] },
      iceServers: [],
    });
    await settle();
  }
  return entries.length;
}

const micSent = () => fake.sent.filter((m) => m.event === 'tvoice:mic').map((m) => m.args[0]);

async function load() {
  const { voice } = await import('./voice');
  const tournament = await import('../net/tournament');
  return { voice, ...tournament };
}

beforeEach(() => {
  vi.resetModules();
  fake.handlers.clear();
  fake.sent = [];
  requests = [];
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal('navigator', { userAgent: 'test', mediaDevices: { getUserMedia } });
  vi.stubGlobal('document', { hidden: false, addEventListener: () => undefined });
  vi.stubGlobal('window', {
    isSecureContext: true,
    location: { pathname: `/torneo/${TOURNAMENT}`, origin: 'http://test' },
    addEventListener: () => undefined,
  });
});

afterEach(async () => {
  const { voice } = await import('./voice');
  voice.leave();
  vi.unstubAllGlobals();
});

describe('opening the tournament link directly', () => {
  it('turns the mic on although the page enters twice while the mic is opening', async () => {
    const { voice, enterTournament } = await load();
    void enterTournament(TOURNAMENT); // the page loads…
    fire('connect'); // …and the socket connects while it is still entering
    expect(await acceptEntries()).toBe(2);

    expect(requests).toHaveLength(1);
    expect(voice.getSnapshot().mic).toBe('pending');
    await requests[0]?.allow();

    expect(voice.getSnapshot().mic).toBe('on');
    expect(requests[0]?.track.readyState).toBe('live');
    expect(micSent().at(-1)).toEqual({ mic: 'on' });
  });

  it('turns the mic on when the connection drops while the permission question is open', async () => {
    const { voice, enterTournament } = await load();
    void enterTournament(TOURNAMENT);
    await acceptEntries();
    fire('disconnect');
    fire('connect');
    await acceptEntries();
    await requests[0]?.allow();
    expect(voice.getSnapshot().mic).toBe('on');
  });

  it('entering once (from the home screen) keeps working', async () => {
    const { voice, enterTournament } = await load();
    void enterTournament(TOURNAMENT);
    await acceptEntries();
    await requests[0]?.allow();
    expect(voice.getSnapshot().mic).toBe('on');
  });
});

describe('leaving while the mic is opening', () => {
  it('does not leave a mic open after hanging up', async () => {
    const { voice, enterTournament, leaveTournament } = await load();
    void enterTournament(TOURNAMENT);
    await acceptEntries();
    leaveTournament();
    await requests[0]?.allow();
    expect(requests[0]?.track.readyState).toBe('ended');
    expect(voice.getSnapshot().mic).toBe('pending');
  });

  it('coming back uses the new mic and drops the old one', async () => {
    const { voice, enterTournament, leaveTournament } = await load();
    void enterTournament(TOURNAMENT);
    await acceptEntries();
    leaveTournament();
    void enterTournament(TOURNAMENT);
    await acceptEntries();
    expect(requests).toHaveLength(2);
    await requests[1]?.allow();
    await requests[0]?.allow();
    expect(voice.getSnapshot().mic).toBe('on');
    expect(requests[0]?.track.readyState).toBe('ended');
    expect(requests[1]?.track.readyState).toBe('live');
  });
});

describe('the mic button', () => {
  it('asks for the mic again after a refusal, without leaving the tournament', async () => {
    const { voice, enterTournament } = await load();
    void enterTournament(TOURNAMENT);
    await acceptEntries();
    await requests[0]?.deny();
    expect(voice.getSnapshot()).toMatchObject({ mic: 'off', micIssue: 'denied' });

    voice.toggleMute();
    voice.toggleMute(); // a second tap while it opens does not ask twice
    expect(requests).toHaveLength(2);
    await requests[1]?.allow();
    expect(voice.getSnapshot()).toMatchObject({ mic: 'on', micIssue: null });
  });

  it('mutes and unmutes an open mic', async () => {
    const { voice, enterTournament } = await load();
    void enterTournament(TOURNAMENT);
    await acceptEntries();
    await requests[0]?.allow();
    voice.toggleMute();
    expect(voice.getSnapshot().mic).toBe('muted');
    expect(requests[0]?.track.enabled).toBe(false);
    voice.toggleMute();
    expect(voice.getSnapshot().mic).toBe('on');
    expect(requests).toHaveLength(1);
  });
});
