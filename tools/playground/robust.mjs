// What a player sees when something goes wrong, in a real browser (needs `pnpm run playground`).
//   node tools/playground/robust.mjs <outDir> [sdk=web, gfx=rich, or 'sdk=web&gfx=rich']
import { chromium } from 'playwright';
import { leftOver, likeAPhone } from './hermes.mjs';
import fs from 'fs';

const out = process.argv[2] ?? 'shots';
fs.mkdirSync(out, { recursive: true });
const EXTRA = process.argv[3] ? `&${process.argv[3]}` : '';
const url = (query) => `http://localhost:5199/?${query}${EXTRA}`;
const failures = [];
const check = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!cond) failures.push(msg);
};

// The React Native SDK runs with only what phones have; the web SDK keeps the whole browser.
const PHONE = !process.argv[3]?.includes('sdk=web');
const browser = PHONE ? likeAPhone(await chromium.launch()) : await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const shot = (name) => page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
const text = () => page.locator('body').innerText();

// ---- Every game plays its first moves with see-through text and borders
{
  await page.goto(url('view=auto&colors=rgba&motion=off'), { waitUntil: 'networkidle' });
  await page.getByTestId('auto-done').waitFor({ timeout: 420000 });
  const crashes = await page.evaluate(() => window.crashes ?? []);
  check(crashes.length === 0, `rgba() colours: no game crashes${crashes.length ? ` (${crashes.join('; ')})` : ''}`);
  check((await text()).includes('57 games played'), 'rgba() colours: all 57 games were played');
}

if (PHONE) {
  const extra = await leftOver(page);
  check(!extra.length, `the browser has only what phones have${extra.length ? ` (still there: ${extra.join(', ')})` : ''}`);
}

// ---- A game that crashes while it is being played, inside the host's own screen
{
  const start = async (crash) => {
    await page.goto(url(`view=launcher&game=game_memory_001&crash=${crash}&motion=off`), { waitUntil: 'networkidle' });
    await page.getByText('Play', { exact: true }).click();
    await page.getByTestId('sage-crash').waitFor({ timeout: 5000 });
  };
  await start(1);
  await shot('crash_0_fallback');
  const t = await text();
  check(t.includes('Try again') && t.includes('Close'), 'crash: the player gets Try again and Close');
  await page.getByTestId('host-back').click();
  check((await text()).includes('Back (1)'), "crash: the host's own Back button still works");
  const reports = await page.evaluate(() => window.reported);
  check(reports.length === 1 && reports[0].gameId === 'game_memory_001' && reports[0].message === 'playground crash', 'crash: onCrash is called once, with the game and the error');
  await page.getByTestId('sage-crash-retry').click();
  await page.getByText('Resume', { exact: true }).click();
  await page.getByTestId('memory-card-0').waitFor({ timeout: 5000 });
  check((await page.evaluate(() => window.sessionsMade)) === 1, 'crash: Try again carries on with the same game');

  // Crashing again straight away: the next Try again starts over with a new session.
  await start(2);
  await page.getByTestId('sage-crash-retry').click();
  await page.waitForFunction(() => window.reported.length === 2);
  await page.getByTestId('sage-crash-retry').click();
  await page.getByText('Play', { exact: true }).waitFor({ timeout: 5000 });
  check((await page.evaluate(() => window.sessionsMade)) === 2, 'crash: if it crashes again, Try again starts a new game');
}

// ---- The leaderboard on the result screen
/** Open a game with a mock leaderboard, start it and end it, up to the result screen. */
async function toResult(query) {
  await page.goto(url(`view=launcher&game=game_hangman_001&motion=off&${query}`), { waitUntil: 'networkidle' });
  await page.getByText('Play', { exact: true }).click();
  await page.getByRole('button', { name: 'End game', exact: true }).first().click();
  await page.getByRole('button', { name: 'End game', exact: true }).last().click();
  await page.getByTestId('sage-review-continue').click({ timeout: 5000 });
  await page.getByText('Play again', { exact: true }).waitFor({ timeout: 5000 });
  await page.waitForTimeout(700);
}
{
  await toResult('board=hidden');
  await shot('board_hidden');
  const t = await text();
  check(t.includes("Solo scores in this game don't go on the leaderboard.") && !t.includes('Be the first'), 'board: a game with no solo ranking says so and invites nobody');

  await toResult('board=casual');
  await shot('board_casual');
  check((await text()).includes('Casual scores') && (await text()).includes('Amara'), 'board: casual boards are marked');

  await toResult('board=fails');
  await page.getByTestId('sage-board-error').waitFor({ timeout: 15000 });
  await shot('board_error');
  check(!(await text()).includes('No scores yet'), 'board: a failed request is not an empty board');
  await page.evaluate(() => (window.boardWorks = true));
  await page.getByText('Try again', { exact: true }).click();
  await page.getByText('Amara').waitFor({ timeout: 15000 });
  check(true, 'board: Try again loads it');

  await toResult('board=ties');
  await shot('board_ties');
  const you = page.getByTestId('sage-board-you');
  check((await you.count()) === 1 && (await you.innerText()).includes('Ada'), 'board: only the player is marked among tied players');
  check(!(await text()).includes('u_7f3a9c') && /\bPlayer\b/.test(await text()), 'board: a player with no name is "Player", not an id');

  await toResult('board=outside');
  await shot('board_outside');
  check((await you.count()) === 1 && /47[\s\S]*Ada/.test(await you.innerText()), "board: a player outside the top 10 sees their own row");

  await toResult('board=late');
  await shot('board_late');
  check(/too late for the leaderboard/.test(await text()), 'board: a late result says why it has no rank');

  await toResult('board=practice');
  check(/aren.t ranked/.test(await text()) && !(await text()).includes('#2'), 'board: practice explains itself and shows no rank');
}

// ---- A leaderboard outside a game, from the host's own backend
{
  // One picture loads and one doesn't.
  await page.route('**/avatar-ok.svg', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#22c55e"/></svg>' }));
  await page.route('**/avatar-missing.svg', (r) => r.fulfill({ status: 404, body: '' }));
  const warnings = [];
  page.on('console', (m) => m.type() === 'warning' && m.text().includes('No baseUrl given') && warnings.push(m.text()));
  const asked = () => page.evaluate(() => window.boardAsked);
  const tab = (name) => page.getByRole('button', { name, exact: true });

  await page.goto(url('view=board&motion=off'), { waitUntil: 'networkidle' });
  await page.getByText('Bayo').waitFor({ timeout: 5000 });
  await page.getByText('BA', { exact: true }).or(page.getByText('B', { exact: true })).first().waitFor({ timeout: 5000 });
  await shot('host_board_all_time');
  const you = page.getByTestId('sage-board-you');
  check((await asked()).join() === 'all_time', 'host board: starts on all time, with one request');
  check(/47[\s\S]*Ada/.test(await you.innerText()), 'host board: the player sees their own row');
  check((await page.locator('img').count()) >= 2, 'host board: pictures show');
  check(!(await text()).includes('u_7f3a9c'), 'host board: no ids');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'host board: a long name does not push the board off the screen');
  check(warnings.length === 1, 'no baseUrl: one warning in development');

  await tab('Today').click();
  await page.getByText('No scores yet').waitFor({ timeout: 5000 });
  check(true, 'host board: an empty day says so');
  await tab('This week').click();
  await page.getByTestId('sage-board-error').waitFor({ timeout: 5000 });
  await shot('host_board_error');
  check(!(await text()).includes('Amara'), "host board: a failed week does not show another period's scores");
  await page.evaluate(() => (window.boardWorks = true));
  await page.getByText('Try again', { exact: true }).click();
  await page.getByText('320').waitFor({ timeout: 5000 });
  check((await you.innerText()).includes('Ada'), 'host board: Try again loads it, and `you` marks the player');

  await page.goto(url('view=board&from=given&motion=off'), { waitUntil: 'networkidle' });
  check((await text()).includes('Amara') && !(await text()).includes('This week'), 'host board: a board passed in shows with no tabs');
  check((await asked()).length === 0, 'host board: a board passed in makes no request');
}

await browser.close();
process.exit(failures.length ? 1 : 0);
