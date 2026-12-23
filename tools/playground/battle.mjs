// Plays a two-player Memory battle in the playground (both players side by side) and checks
// lobby → countdown → race → standings.
//   node tools/playground/battle-server.mjs & pnpm run playground &
//   node tools/playground/battle.mjs <outDir> [sdk=web]
import { chromium } from 'playwright';
import { createRequire } from 'module';
import fs from 'fs';

const require = createRequire(import.meta.url);
const { memoryMatchRules } = require('../../games/memory-match/dist/index.js');

const out = process.argv[2] ?? 'battle-shots';
const extra = process.argv[3] ? `&${process.argv[3]}` : '';
fs.mkdirSync(out, { recursive: true });
const failures = [];
const check = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!cond) failures.push(msg);
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 820, height: 900 }, deviceScaleFactor: 1.5 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
let battle = null;
page.on('response', async (res) => {
  if (res.url().endsWith('/dev/battle') && res.request().method() === 'POST') battle = await res.json();
});
// Everything the players' apps receive over the match sockets.
const frames = [];
page.on('websocket', (ws) => ws.on('framereceived', (f) => frames.push(String(f.payload))));

const col = (i) => page.getByTestId(`player-${i}`);
const text = async (i) => (await col(i).innerText()).replace(/\s+/g, ' ');
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });

await page.goto(`http://localhost:5199/?view=battle${extra}`, { waitUntil: 'networkidle' });
await col(0).getByText("I'm ready").waitFor({ timeout: 10000 });
await col(1).getByText("I'm ready").waitFor();
await page.waitForTimeout(300);
await shot('1_lobby');
check((await text(0)).includes('Ada (You)') && (await text(0)).includes('Bayo'), 'lobby lists both players');

await col(0).getByText("I'm ready").click();
await page.waitForTimeout(300);
await shot('2_one_ready');
check((await text(1)).includes('Ready'), "the other player sees Ada is ready");

await col(1).getByText("I'm ready").click();
await col(0).getByText('Starting in').waitFor({ timeout: 5000 });
await shot('3_countdown');
check(true, 'countdown shown after both are ready');

await col(0).getByTestId('memory-card-0').waitFor({ timeout: 6000 });
const state = memoryMatchRules.init(battle.seed, battle.config);
const pairs = new Map();
state.cards.forEach((c, i) => pairs.set(c.face, [...(pairs.get(c.face) ?? []), i]));
const list = [...pairs.values()];

// Memory hides card faces in battles: before anyone flips, no face has reached either app.
const faces = [...new Set(state.cards.map((c) => c.face))];
const received = frames.join('\n');
check(
  received.includes('"type":"state"') &&
    !received.includes(battle.seed) && faces.every((f) => !received.includes(JSON.stringify(f).slice(1, -1)) && !received.includes(f)),
  'no seed or card face reaches the apps before a flip'
);

const flip = async (player, i) => col(player).getByTestId(`memory-card-${i}`).click();
for (const [a, b] of list.slice(0, 2)) {
  await flip(1, a);
  await flip(1, b);
  await page.waitForTimeout(120);
}
for (const [a, b] of list.slice(0, 3)) {
  await flip(0, a);
  await flip(0, b);
  await page.waitForTimeout(120);
}
await page.waitForTimeout(500);
await shot('4_racing');
check((await text(1)).includes('450'), "Bayo sees Ada's live score");

for (const [a, b] of list.slice(3)) {
  await flip(0, a);
  await flip(0, b);
  await page.waitForTimeout(120);
}
// 2.3: the finished board first, then Continue → waiting.
await col(0).getByTestId('sage-review-continue').waitFor({ timeout: 5000 });
await page.waitForTimeout(300);
await shot('5_review');
check((await text(0)).includes('Finished!'), 'finisher reviews their board before waiting');
await col(0).getByTestId('sage-review-continue').click();
await col(0).getByText('You finished').waitFor({ timeout: 5000 });
await page.waitForTimeout(300);
await shot('5b_waiting');
check(true, 'finisher waits for the others');

await col(1).getByText('Leave').click();
await col(1).getByTestId('sage-review-continue').waitFor({ timeout: 5000 });
check((await text(1)).includes('Game over'), 'a player who leaves gets the review too');
await col(1).getByTestId('sage-review-continue').click();
await col(0).getByText('You won!').waitFor({ timeout: 5000 });
await col(1).getByText('You placed #2').waitFor({ timeout: 5000 });
await page.waitForTimeout(300);
await shot('6_standings');
check((await text(0)).includes('Standings'), 'both players see the final standings');

// ---- A game that crashes on screen, in a battle and in Play a friend: the player gets Try again,
// the host hears about it, and trying again brings the board back.
for (const [name, query, board] of [
  ['battle', 'crash=1', 'memory-card-0'],
  ['play a friend', 'crash=1&kind=turns&game=game_ayo_001', 'ayo-board'],
]) {
  await page.goto(`http://localhost:5199/?view=battle&${query}${extra}`, { waitUntil: 'networkidle' });
  if (!query.includes('turns')) for (const i of [0, 1]) await col(i).getByText("I'm ready").click();
  const crash = page.getByTestId('sage-crash').first();
  await crash.waitFor({ timeout: 10000 });
  await shot(`7_crash_${name.replace(/ /g, '_')}`);
  check((await crash.innerText()).includes('Try again'), `${name}: a crash shows Try again`);
  check((await page.evaluate(() => window.reported)).every((r) => r.gameId && r.message === 'playground crash'), `${name}: onCrash hears which game crashed and why`);
  while (await page.getByTestId('sage-crash-retry').count()) await page.getByTestId('sage-crash-retry').first().click();
  await col(0).getByTestId(board).waitFor({ timeout: 5000 });
  await col(1).getByTestId(board).waitFor({ timeout: 5000 });
  check(true, `${name}: Try again brings the board back`);
}

console.log(errors.length ? `page errors:\n${errors.join('\n')}` : 'no page errors');
await browser.close();
process.exit(failures.length ? 1 : 0);
