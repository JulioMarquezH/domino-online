/**
 * The tournament link opened directly (a shared link, a reload), with 4 real browsers:
 * everybody's microphone must turn on and everybody must hear the other three, without going
 * back to the home screen. It runs with the browser's REAL autoplay rules (unlike the other
 * e2e scripts) and with a microphone that takes a moment to open, like on a phone.
 *
 *   npm run e2e:enlace   (builds first; starts its own server with a temporary database)
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const log = (...a) => console.log(`[enlace ${new Date().toISOString().slice(11, 19)}]`, ...a);

/** A steady 220 Hz tone as everybody's voice. */
function toneWav(path) {
  const rate = 48000;
  const n = rate * 5;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const v = (i / rate) % 0.8 < 0.45 ? Math.sin((2 * Math.PI * 220 * i) / rate) * 0.45 : 0;
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  writeFileSync(path, buf);
}

const dir = mkdtempSync(join(tmpdir(), 'domino-enlace-'));
const wav = join(dir, 'voice.wav');
toneWav(wav);
const port = await new Promise((res) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const { port: p } = s.address();
    s.close(() => res(p));
  });
});
const BASE = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server/dist/index.js'], {
  env: {
    ...process.env,
    NODE_ENV: 'development',
    PORT: String(port),
    DATABASE_PATH: join(dir, 'domino.db'),
    WEB_DIST: resolve('web/dist'),
  },
  stdio: ['ignore', 'ignore', 'inherit'],
});
for (let i = 0; i < 100; i++) {
  try {
    if ((await fetch(`${BASE}/healthz`)).ok) break;
  } catch {
    // starting
  }
  await new Promise((r) => setTimeout(r, 100));
}

const browser = await chromium.launch({
  channel: process.env.E2E_CHANNEL ?? 'chrome',
  headless: !process.env.E2E_HEADFUL,
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${wav}`,
  ],
});

const NAMES = ['Julio', 'Oscar', 'John', 'Stephan'];
const desktop = { viewport: { width: 1200, height: 800 } };
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const players = [];
for (const [i, name] of NAMES.entries()) {
  const context = await browser.newContext({
    ...(i < 2 ? desktop : phone),
    permissions: ['microphone'],
  });
  await context.addInitScript(() => {
    localStorage.setItem('domino:debug', '1');
    const delay = Number(localStorage.getItem('e2e:mic-delay') ?? 0);
    const md = navigator.mediaDevices;
    const real = md.getUserMedia.bind(md);
    md.getUserMedia = async (c) => {
      await new Promise((r) => setTimeout(r, delay));
      return real(c);
    };
  });
  players.push({ name, context, page: await context.newPage(), touch: i >= 2 });
}

const until = async (fn, ms) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
};

/** What this person really gets: their mic, and which of the others sound on their device. */
const hears = (p) =>
  p.page.evaluate(async () => {
    const voice = window.__domino?.voice;
    if (!voice) return { mic: 'no page', connected: 0, receiving: 0, playing: 0 };
    const out = { mic: voice.getSnapshot().mic, connected: 0, receiving: 0, playing: 0 };
    for (const peer of voice.peers.values()) {
      if (peer.pc.connectionState === 'connected') out.connected += 1;
      for (const s of (await peer.pc.getStats()).values()) {
        // totalAudioEnergy only grows when real sound arrives (silence adds nothing).
        if (s.type === 'inbound-rtp' && s.totalAudioEnergy > 0.001) out.receiving += 1;
      }
      if (peer.stream && !peer.audio.paused) out.playing += 1;
    }
    return out;
  });
const good = (h) => h.mic === 'on' && h.connected === 3 && h.receiving === 3 && h.playing === 3;

let failed = 0;
async function check(what, ms = 15000) {
  await until(async () => (await Promise.all(players.map(hears))).every(good), ms);
  const all = await Promise.all(players.map(hears));
  const ok = all.every(good);
  if (!ok) failed += 1;
  log(ok ? 'OK  ' : 'FAIL', what);
  if (!ok) for (const [i, p] of players.entries()) log('      ', p.name, JSON.stringify(all[i]));
}

try {
  // The tournament, and everybody identified once (the device remembers who it is).
  const [julio] = players;
  await julio.page.goto(BASE);
  await julio.page.getByRole('button', { name: 'Torneo' }).click();
  for (const [i, n] of NAMES.entries()) await julio.page.getByLabel(`Jugador ${i + 1}`).fill(n);
  await julio.page.getByRole('button', { name: 'Continuar' }).click();
  await julio.page.getByRole('button', { name: 'Crear torneo' }).click();
  await julio.page.getByRole('heading', { name: 'Letras asignadas' }).waitFor({ timeout: 15000 });
  const tid = (await julio.page.locator('.reveal-share .t-id').textContent()).trim();
  const link = `${BASE}/torneo/${tid}`;
  for (const p of players) {
    await p.page.goto(link);
    await p.page.getByLabel('Tu nombre').fill(p.name);
    await p.page.getByRole('button', { name: 'Entrar al torneo' }).click();
    await p.page.locator('.t-call').waitFor();
  }
  await check('first visit: link + name');

  for (const delay of [0, 300, 1500]) {
    for (const p of players) {
      await p.page.evaluate((d) => localStorage.setItem('e2e:mic-delay', String(d)), delay);
      // A new tab with the link, as if it came from the chat.
      await p.page.close();
      p.page = await p.context.newPage();
      p.page.on('pageerror', (e) => log(p.name, 'pageerror', e.message));
    }
    await Promise.all(players.map((p) => p.page.goto(link)));
    await Promise.all(players.map((p) => p.page.locator('.t-call').waitFor()));
    await check(`direct link, nobody touches anything, mic opens in ${delay} ms`, 9000);
    // One tap anywhere is the most a browser may ask for before it plays sound.
    for (const p of players) {
      const title = p.page.locator('#t-call-title');
      await (p.touch ? title.tap() : title.click());
    }
    await check(`direct link + one tap, mic opens in ${delay} ms`, 6000);
  }
  if (failed) throw new Error(`${failed} checks failed`);
  log('ALL CHECKS PASSED');
} catch (e) {
  log(e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}
