/**
 * Groups and their hall of fame, through the real screens on a phone:
 * a tournament with a new group → its (empty) hall → a second tournament from the hall with the
 * group's names as chips → rename → a device that only knows a tournament finds the group at home.
 *   BASE_URL=http://localhost:5180 node scripts/e2e-hall.mjs   (a running server)
 */
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const OUT = 'e2e-artifacts';
const log = (...a) => console.log(`[hall ${new Date().toISOString().slice(11, 19)}]`, ...a);
const assert = (c, m) => {
  if (!c) throw new Error(`ASSERT: ${m}`);
};
const browser = await chromium.launch({
  channel: process.env.E2E_CHANNEL ?? 'chrome',
  headless: !process.env.E2E_HEADFUL,
});
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const errors = [];
const mk = async () => {
  const c = await browser.newContext({ ...phone, deviceScaleFactor: 2 });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  return p;
};
const suffix = Math.random().toString(36).slice(2, 6);
const GROUP = `Peña ${suffix}`;
const NAMES = ['Ana', 'Beto', 'Caro', 'Dani'];

try {
  const p = await mk();
  await p.goto(`${BASE}/torneo/nuevo`);
  // A device with no groups starts a new one.
  assert(
    await p.getByRole('button', { name: '+ Grupo nuevo' }).getAttribute('aria-pressed'),
    'new group preselected',
  );
  for (const [i, n] of NAMES.entries()) await p.getByLabel(`Jugador ${i + 1}`).fill(n);
  await p.getByRole('button', { name: 'Continuar' }).click();
  assert(
    (await p.locator('.form-error').innerText()).includes('nombre al grupo'),
    'the group needs a name',
  );
  await p.getByLabel('Nombre del grupo').fill(GROUP);
  await p.getByRole('button', { name: 'Continuar' }).click();
  assert((await p.locator('.card').innerText()).includes(`Grupo: ${GROUP}`), 'confirm shows it');
  await p.getByRole('button', { name: 'Crear torneo' }).click();
  await p.getByRole('button', { name: `Salón de la fama de ${GROUP}` }).waitFor({ timeout: 10000 });
  const firstUrl = await p.locator('.t-id.big').innerText();
  log(`tournament ${firstUrl} created in a new group "${GROUP}"`);

  // Its hall: empty until someone plays, with a way to start the next tournament.
  await p.getByRole('button', { name: `Salón de la fama de ${GROUP}` }).click();
  await p.locator('.hall-name').waitFor();
  const groupId = new URL(p.url()).pathname.split('/')[2];
  assert((await p.locator('.hall-name').innerText()).trim() === GROUP, 'hall title');
  await p.locator('.hall-empty').waitFor();
  await p.screenshot({ path: `${OUT}/hall-01-empty.png`, fullPage: true });
  log(`hall /grupo/${groupId}: empty state until the first match`);

  // Second tournament from the hall: the group is preselected and its people are chips.
  await p.getByRole('button', { name: 'Nuevo torneo del grupo' }).click();
  await p.locator('.name-suggestions').waitFor();
  assert(
    (await p.getByRole('button', { name: GROUP }).getAttribute('aria-pressed')) === 'true',
    'group preselected from the hall',
  );
  for (const n of ['Dani', 'Ana', 'Caro']) {
    await p.locator('.name-suggestions').getByRole('button', { name: n }).click();
  }
  assert(
    await p.locator('.name-suggestions').getByRole('button', { name: 'Ana' }).isDisabled(),
    'a used name is greyed out',
  );
  await p.getByLabel('Jugador 4').fill('Eva');
  assert((await p.getByLabel('Jugador 1').inputValue()) === 'Dani', 'chips fill in order');
  await p.screenshot({ path: `${OUT}/hall-02-new-with-chips.png`, fullPage: true });
  await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByRole('button', { name: 'Crear torneo' }).click();
  await p.getByRole('button', { name: 'Entrar al torneo' }).waitFor({ timeout: 10000 });
  log('second tournament: group preselected, three names by tapping chips');

  // The tournament page links to the hall.
  await p.getByRole('button', { name: 'Entrar al torneo' }).click();
  await p.getByLabel('Tu nombre').fill('Eva');
  await p.getByRole('button', { name: /Entrar/ }).click();
  await p.locator('.t-group-link').waitFor({ timeout: 10000 });
  assert((await p.locator('.t-group-link').innerText()).includes(GROUP), 'link to the hall');
  await p.locator('.t-group-link').click();
  await p.locator('.hall-totals').waitFor();
  assert((await p.locator('.hall-totals').innerText()).includes('2 torneos'), 'two tournaments');
  log('tournament page → hall: 2 tournaments');

  // Rename the group.
  await p.getByRole('button', { name: 'Cambiar el nombre del grupo' }).click();
  await p.getByLabel('Nombre del grupo').fill(`${GROUP} FC`);
  await p.getByRole('button', { name: 'Guardar' }).click();
  await p.locator('.hall-name', { hasText: `${GROUP} FC` }).waitFor();
  log('rename: the hall shows the new name');

  // Home lists the group.
  await p.goto(BASE);
  await p.locator('.group-entry', { hasText: `${GROUP} FC` }).waitFor({ timeout: 10000 });
  await p.screenshot({ path: `${OUT}/hall-03-home.png`, fullPage: true });
  log('home: the group appears as "Salón de la fama"');

  // A friend's phone that only ever opened the first tournament finds the group at home too.
  const friend = await mk();
  await friend.goto(BASE);
  const firstId = firstUrl.trim();
  await friend.evaluate(
    (id) =>
      localStorage.setItem(
        'domino:tournaments',
        JSON.stringify([{ id, label: 'Ana · Beto · Caro · Dani', at: Date.now() }]),
      ),
    firstId,
  );
  await friend.reload();
  await friend.locator('.group-entry', { hasText: `${GROUP} FC` }).waitFor({ timeout: 10000 });
  log('a device that only knew the tournament now sees its group at home');

  // A wrong group link says so, without leaking anything.
  await friend.goto(`${BASE}/grupo/ZZZZZZZZZZZZ`);
  await friend.getByText('Ese enlace no corresponde a ningún grupo').waitFor();
  log('wrong link: clear message');

  assert(errors.length === 0, `page errors: ${errors.join(' | ')}`);
  log('ALL CHECKS PASSED');
} finally {
  await browser.close();
}
