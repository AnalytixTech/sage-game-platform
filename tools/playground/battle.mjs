// Plays a two-player Memory battle in the playground (both players side by side) and checks
// lobby → countdown → race → standings.
//   node tools/playground/battle-server.mjs & pnpm run playground &
//   node tools/playground/battle.mjs <outDir> [sdk=web]
import { chromium } from 'playwright';
import { leftOver, likeAPhone } from './hermes.mjs';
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

// The React Native SDK runs with only what phones have; the web SDK keeps the whole browser.
const PHONE = process.argv[3] !== 'sdk=web';
const browser = PHONE ? likeAPhone(await chromium.launch()) : await chromium.launch();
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

// ---- Play a friend: whose move it is, in every game two people can play
{
  await page.goto(`http://localhost:5199/?view=battle&kind=turns&game=game_ayo_001${extra}`, { waitUntil: 'load' });
  if (PHONE) check(!(await leftOver(page)).length, 'the browser has only what phones have');
  const queue = await page.evaluate(() => window.friendGames);
  const total = queue.length;
  let good = 0;
  const problems = [];
  // A board that talks to the player as if it were their move.
  const YOURS = /your (turn|move|roll)|your first word|pick a (piece|pit|card)|tap |roll the/i;
  const oneGame = async (p, id) => {
    const seat = (i) => p.getByTestId(`player-${i}`);
    const say = async (i) => (await seat(i).innerText()).replace(/\s+/g, ' ');
    await p.goto(`http://localhost:5199/?view=battle&kind=turns&auto=1&motion=off&game=${id}${extra}`, { waitUntil: 'load' });
    await seat(0).getByText('Your move', { exact: true }).waitFor({ timeout: 20000 });
    await seat(1).getByText('Waiting for Ada…').first().waitFor({ timeout: 20000 });
    const wrong = [];
    const waits = async (i, name) => {
      await p.waitForTimeout(150);
      const t = await say(i);
      if (YOURS.test(t)) wrong.push(`${name}: "${t.match(new RegExp(`.{0,30}(${YOURS.source}).{0,30}`, 'i'))[0]}"`);
    };
    await waits(1, 'before the first move');
    // Play until it is the other player's move (some games take a few taps to a turn).
    for (let n = 0; n < 25; n++) {
      if (await seat(1).getByText('Your move', { exact: true }).count()) break;
      await p.evaluate(() => window.autoplay[0]());
      await p.waitForTimeout(150);
    }
    if (!(await seat(1).getByText('Your move', { exact: true }).count())) wrong.push('the move never went over');
    else await waits(0, 'after a move');
    if (await p.getByTestId('sage-crash').count()) wrong.push('crashed');
    return wrong;
  };
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      const p = await browser.newPage({ viewport: { width: 820, height: 900 } });
      while (queue.length) {
        const id = queue.shift();
        const wrong = await oneGame(p, id).catch((e) => [e.message.split('\n')[0]]);
        if (wrong.length) problems.push(`${id}: ${wrong.join('; ')}`);
        else good++;
      }
      await p.close();
    })
  );
  for (const p of problems.sort()) check(false, `play a friend, ${p}`);
  check(good === total, `play a friend: in ${good} of ${total} games the board never says "your turn" while you wait`);
}

// ---- Play a friend: leaving and coming back, without resigning
{
  const open = (query) => page.goto(`http://localhost:5199/?view=battle&kind=turns&auto=1&motion=off&game=game_tic_tac_toe_001&${query}${extra}`, { waitUntil: 'load' });
  const close = (i) => col(i).getByTestId('turn-close');
  await open('close=1&watch=1');
  await col(0).getByText('Your move', { exact: true }).waitFor({ timeout: 20000 });
  await col(2).getByText("Ada's move").first().waitFor({ timeout: 20000 });
  await shot('8_friend_close');
  check((await close(0).count()) && (await close(1).count()) && (await close(2).count()), 'close: there during the game for both players and a watcher');
  check((await text(0)).includes('Your game is saved') && !(await text(2)).includes('Your game is saved'), 'close: tells players the game is kept');
  check(!(await text(2)).includes('Resign') && !/your turn/i.test(await text(2)), "a watcher sees whose move it is, and no Resign");
  await col(0).getByTestId('ttt-cell-4').click();
  await col(1).getByText('Your move', { exact: true }).waitFor({ timeout: 5000 });
  await close(0).click();
  await col(0).getByTestId('reopen-0').waitFor({ timeout: 5000 });
  await page.waitForTimeout(400);
  check((await text(1)).includes('Your move') && !(await text(1)).includes('resigned'), 'close: the game goes on for the other player');
  await col(1).getByTestId('ttt-cell-0').click();
  await page.waitForTimeout(400);
  await col(0).getByTestId('reopen-0').click();
  await col(0).getByText('Your move', { exact: true }).waitFor({ timeout: 10000 });
  check(/B2, cross/.test(await col(0).innerHTML()) && /A1, ring/.test(await col(0).innerHTML()), 'close: coming back shows the same game, with the move made meanwhile');

  await col(0).getByText('Resign', { exact: true }).click();
  await shot('8_friend_resign');
  check((await col(0).getByText('Keep playing', { exact: true }).count()) === 1 && (await col(0).getByText('Close', { exact: true }).count()) === 1, 'resign: the way back is "Keep playing", not a second "Close"');
  await col(0).getByText('Keep playing', { exact: true }).click();
  check((await text(0)).includes('Your move'), 'resign: Keep playing carries on');
  await col(0).getByText('Resign', { exact: true }).click();
  await col(0).getByText('Resign', { exact: true }).last().click();
  await col(1).getByText('Ada resigned').waitFor({ timeout: 5000 });
  check((await col(1).getByText('Close', { exact: true }).count()) === 1, 'close: one Close once the game is over');

  await open('close=own');
  await col(0).getByText('Your move', { exact: true }).waitFor({ timeout: 20000 });
  check((await close(0).count()) === 0, 'close: closeButton={false} hides it');
  await open('');
  await col(0).getByText('Your move', { exact: true }).waitFor({ timeout: 20000 });
  check((await page.getByText('Close', { exact: true }).count()) === 0, 'close: none without onClose');
}

console.log(errors.length ? `page errors:\n${errors.join('\n')}` : 'no page errors');
await browser.close();
process.exit(failures.length ? 1 : 0);
