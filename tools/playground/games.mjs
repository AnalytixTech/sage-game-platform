// Every game from start to finish, as a player meets it: open, a few moves, then its results and
// leaderboard (needs `pnpm run playground`). The React Native SDK runs with only what phones have.
//   node tools/playground/games.mjs [options]     options: sdk=web, gfx=rich, or 'sdk=web&gfx=rich'
import { chromium } from 'playwright';
import { leftOver, likeAPhone } from './hermes.mjs';

const EXTRA = process.argv[2] ? `&${process.argv[2]}` : '';
const PHONE = !process.argv[2]?.includes('sdk=web');
const AT_ONCE = 5;
const url = (query) => `http://localhost:5199/?${query}${EXTRA}`;
const failures = [];
const check = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!cond) failures.push(msg);
};

const browser = PHONE ? likeAPhone(await chromium.launch()) : await chromium.launch();
const page = await browser.newPage();
await page.goto(url('view=launcher'));
if (PHONE) {
  const extra = await leftOver(page);
  check(!extra.length, `the browser has only what phones have${extra.length ? ` (still there: ${extra.join(', ')})` : ''}`);
}
await page.waitForFunction(() => window.gameIds, null, { timeout: 60000 });
const queue = await page.evaluate(() => window.gameIds);
await page.close();
let reached = 0;
/** One game from start to leaderboard. Says where it stopped, or null when it got there. */
const playThrough = async (p, id) => {
  let at = 'opening';
  const crashed = () => p.evaluate(() => window.reported.map((r) => r.message).join('; '));
  try {
    await p.goto(url(`view=launcher&game=${id}&auto=1&motion=off`), { waitUntil: 'load', timeout: 90000 }); // the first pages wait for Vite to compile
    await p.getByRole('button', { name: 'Play', exact: true }).click({ timeout: 20000 });
    await p.waitForFunction(() => window.autoplay[0] || window.reported.length, null, { timeout: 10000 });
    at = 'the moves';
    for (let n = 0; n < 4 && !(await crashed()); n++) {
      if (await p.getByTestId('sage-review-continue').count()) break;
      await p.evaluate(() => window.autoplay[0]?.());
      await p.waitForTimeout(120);
    }
    if (await crashed()) return `${id} crashed at ${at}: ${await crashed()}`;
    at = 'ending the game';
    const over = p.getByTestId('sage-review-continue');
    const end = p.getByRole('button', { name: 'End game', exact: true });
    if (!(await over.count())) {
      await end.first().click({ timeout: 8000 });
      const under = await hidden(p);
      if (under) return `${id} has its board over the "End game?" box: ${under}`;
      await end.last().click({ timeout: 8000 });
    }
    await over.click({ timeout: 15000 });
    at = 'the results';
    await p.waitForFunction(() => window.reported.length || (/1 day in a row/.test(document.body.innerText) && /New badge/.test(document.body.innerText) && /Amara/.test(document.body.innerText)), null, { timeout: 10000 });
    if (await crashed()) return `${id} crashed at ${at}: ${await crashed()}`;
    return null;
  } catch (e) {
    return `${id} stopped at ${at}: ${(await crashed().catch(() => '')) || e.message.split('\n')[0]}`;
  }
};
/** What covers any part of the box over the board, or null. Looks at a grid of points across it. */
const hidden = (p) =>
  p.getByTestId('sage-cover').evaluate((cover) => {
    const box = cover.firstElementChild.getBoundingClientRect();
    const over = new Set();
    for (let i = 1; i < 12; i++)
      for (let j = 1; j < 12; j++) {
        const x = box.left + (box.width * i) / 12;
        const y = box.top + (box.height * j) / 12;
        const at = y < innerHeight ? document.elementFromPoint(x, y) : null;
        if (at && !cover.contains(at)) over.add(at.closest('[data-testid]')?.dataset.testid ?? at.tagName);
      }
    return [...over].slice(0, 3).join(', ') || null;
  });
const problems = [];
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    while (queue.length) {
      const problem = await playThrough(p, queue.shift());
      if (problem) problems.push(problem);
      else reached++;
    }
    await p.close();
  })
);
for (const p of problems.sort()) check(false, p);
check(reached === 57, `${reached} of 57 games open, take moves and reach their results and leaderboard`);

await browser.close();
process.exit(failures.length ? 1 : 0);
