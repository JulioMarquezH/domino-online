/**
 * The public hall of fame through the real screens. Needs a server with at least one finished
 * tournament (e.g. a copy of production data):
 *   BASE_URL=http://localhost:5181 node scripts/e2e-hall.mjs
 * Home → hall: a list of the finished tournaments → one's page (podium, table, results) → the
 * champion's palmarés → a new named tournament whose names come from the hall as chips → it stays
 * out of the hall while it is being played. The desktop page scrolls with the mouse wheel.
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
const errors = [];
const mk = async (opts) => {
  const c = await browser.newContext(opts);
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  return p;
};

try {
  // ── a phone: home → hall ──
  const p = await mk({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  await p.goto(BASE);
  await p.getByRole('button', { name: 'Salón de la fama' }).click();
  await p.waitForURL(/\/salon$/);
  await p.locator('.season-row').first().waitFor({ timeout: 10000 });
  const cards = await p.locator('.season-row').count();
  const row = p.locator('.season-row').first();
  const title = (await row.locator('.season-title').innerText()).trim();
  const champion = (await row.locator('.season-champ').innerText()).trim();
  assert(title.length > 0, 'the tournament has a name');
  assert(champion.length > 0, 'the list shows the champion');
  assert(
    (await p.locator('.hall-totals').innerText()).includes(`${cards} torneo`),
    'totals count the list',
  );
  await p.screenshot({ path: `${OUT}/hall-01-phone.png`, fullPage: true });
  log(`hall: a list of ${cards} finished tournament(s); latest "${title}", won by ${champion}`);

  // Its page: podium, who played, final table and every result.
  await row.click();
  await p.waitForURL(/\/salon\/torneo\/\w+$/);
  await p.locator('.podium').waitFor();
  assert(
    (await p.locator('.hall-name').innerText()).trim() === title,
    'the page is the tournament',
  );
  const gold = (await p.locator('.podium-col.gold .podium-name').first().innerText()).trim();
  assert(champion.includes(gold), `the podium matches the list (${gold})`);
  assert((await p.locator('.final-table tbody tr').count()) === 4, 'final table of four');
  const results = await p.locator('.season-match').count();
  assert(results >= 1, 'the results are listed');
  await p.screenshot({ path: `${OUT}/hall-02-torneo.png`, fullPage: true });
  log(`tournament page: podium (${gold} first), table of 4, ${results} results`);

  // From the podium to the champion's palmarés, whose career links back to this page.
  await p.locator('.podium-col.gold .podium-person').first().click();
  await p.locator('.person-name').waitFor();
  assert((await p.locator('.person-name').innerText()).trim() === gold, 'palmarés opens');
  assert((await p.locator('.career').innerText()).includes(title), 'career lists it by name');
  await p.screenshot({ path: `${OUT}/hall-03-palmares.png`, fullPage: true });
  await p.locator('.career a').first().click();
  await p.waitForURL(/\/salon\/torneo\/\w+$/);
  log(`palmarés of ${gold} lists "${title}" and links back to it`);
  await p.getByRole('button', { name: 'Salón de la fama' }).click();
  await p.waitForURL(/\/salon$/);

  // ── a new tournament: named, with names from the hall as chips ──
  await p.getByRole('button', { name: 'Nuevo torneo' }).click();
  await p.locator('.name-suggestions').waitFor();
  const chips = p.locator('.name-suggestions .chip-btn');
  assert((await chips.count()) >= 4, 'the hall people are chips');
  const chipNames = (await chips.allInnerTexts()).slice(0, 3);
  for (const n of chipNames)
    await p.locator('.name-suggestions').getByRole('button', { name: n, exact: true }).click();
  assert(await chips.first().isDisabled(), 'a used name is greyed out');
  assert((await p.getByLabel('Jugador 1').inputValue()) === chipNames[0], 'chips fill in order');
  await p.getByLabel('Jugador 4').fill('Invitado');
  const NAME = `Copa e2e ${Math.random().toString(36).slice(2, 6)}`;
  await p.getByLabel('Nombre del torneo').fill('x'.repeat(45));
  await p.getByRole('button', { name: 'Continuar' }).click();
  assert(
    (await p.locator('.form-error').innerText()).includes('nombre del torneo'),
    'too long a name is refused',
  );
  await p.getByLabel('Nombre del torneo').fill(NAME);
  await p.screenshot({ path: `${OUT}/hall-04-new.png`, fullPage: true });
  await p.getByRole('button', { name: 'Continuar' }).click();
  assert((await p.locator('.confirm-title').innerText()).includes(NAME), 'confirm shows the name');
  await p.getByRole('button', { name: 'Crear torneo' }).click();
  await p.getByRole('button', { name: 'Entrar al torneo' }).waitFor({ timeout: 15000 });
  await p.getByRole('button', { name: 'Entrar al torneo' }).click();
  await p.getByLabel('Tu nombre').fill('Invitado');
  await p.getByRole('button', { name: /Entrar/ }).click();
  await p.locator('.t-name').waitFor({ timeout: 10000 });
  assert((await p.locator('.t-name').innerText()).trim() === NAME, 'the page shows its name');
  log(`new tournament "${NAME}" with three names from chips`);

  // While it is being played it is not in the public hall.
  await p.goto(`${BASE}/salon`);
  await p.locator('.season-row').first().waitFor();
  assert((await p.locator('.season-row').count()) === cards, 'still the same tournaments');
  assert(!(await p.locator('.hall').innerText()).includes(NAME), 'not in the hall yet');
  log('the tournament being played stays out of the hall');

  // ── a desktop: the page scrolls with the mouse wheel (it did not before) ──
  const d = await mk({ viewport: { width: 1440, height: 700 } });
  await d.goto(`${BASE}/salon`);
  await d.locator('.season-row').first().waitFor();
  await d.mouse.move(700, 500);
  await d.mouse.wheel(0, 600);
  await d.waitForTimeout(600);
  const y = await d.evaluate(() => scrollY);
  assert(y > 0, `the wheel scrolls the page (scrollY ${y})`);
  await d.evaluate(() => scrollTo(0, 0));
  await d.screenshot({ path: `${OUT}/hall-05-desktop.png` });
  await d.locator('.season-row').first().click();
  await d.locator('.podium').waitFor();
  await d.screenshot({ path: `${OUT}/hall-06-desktop-torneo.png`, fullPage: true });
  log(`desktop: wheel scrolls (${y}px)`);

  assert(errors.length === 0, `page errors: ${errors.join(' | ')}`);
  log('ALL CHECKS PASSED');
} finally {
  await browser.close();
}
