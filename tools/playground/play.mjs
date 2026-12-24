// Plays each game in the playground with real clicks, drags and taps, and screenshots key moments.
//   node tools/playground/play.mjs <outDir>
// Uses the compiled rules (pnpm run build:packages) with the playground's seed to know the answers.
import { chromium } from 'playwright';
import { leftOver, likeAPhone } from './hermes.mjs';
import { createRequire } from 'module';
import fs from 'fs';

const require = createRequire(import.meta.url);
const { memoryMatchRules } = require('../../games/memory-match/dist/index.js');
const { quizMasterRules } = require('../../games/quiz-master/dist/index.js');
const { sudokuRules } = require('../../games/sudoku/dist/index.js');
const { wordSearchRules } = require('../../games/word-search/dist/index.js');
const { wordRushRules, isDictionaryWord, areAdjacent } = require('../../games/word-rush/dist/index.js');
const { ayoRules, ayoPlayablePits } = require('../../games/ayo/dist/index.js');
const { draughtsRules, draughtsPlayerMoves } = require('../../games/draughts/dist/index.js');
const { whotRules, whotPlayableCards, WHOT_DECK } = require('../../games/whot/dist/index.js');
const { tsoroYematatuRules } = require('../../games/tsoro-yematatu/dist/index.js');
const { daraRules, daraPlayerMoves } = require('../../games/dara/dist/index.js');
const { morabarabaRules, moraPlayerMoves } = require('../../games/morabaraba/dist/index.js');
const { tsoroRules, tsoro4PlayableHoles } = require('../../games/tsoro/dist/index.js');
const { fanoronaRules, fanoronaPlayerMoves } = require('../../games/fanorona/dist/index.js');

const out = process.argv[2] ?? 'shots';
fs.mkdirSync(out, { recursive: true });
const SEED = 'playground';
// Extra query (e.g. 'sdk=web') is appended to every page.
const EXTRA = process.argv[3] ? `&${process.argv[3]}` : '';
const BASE = 'http://localhost:5199/';
const failures = [];
const check = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!cond) failures.push(msg);
};

// The React Native SDK runs with only what phones have; the web SDK keeps the whole browser.
const PHONE = process.argv[3] !== 'sdk=web';
const browser = PHONE ? likeAPhone(await chromium.launch()) : await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (name) => page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
const text = () => page.locator('body').innerText();
/**
 * True once the move count shows n (a move plays back step by step, so the count can take a
 * moment). On a miss, the message names the count on screen, to help read a failure.
 */
async function movesAt(n, ms = 15000) {
  const ok = await page
    .waitForFunction((want) => new RegExp(`MOVES\\s*${want}\\b`, 'i').test(document.body.innerText), n, { timeout: ms })
    .then(() => true, () => false);
  if (!ok) {
    const now = (await text()).match(/MOVES\s*(\d+)/i);
    console.log(`  (moves on screen: ${now ? now[1] : 'none'}, wanted ${n})`);
  }
  return ok;
}
/** The count reached n and stays there (a tap that should have been ignored didn't play). */
async function movesStayAt(n) {
  if (!(await movesAt(n))) return false;
  await settle();
  return new RegExp(`MOVES\\s*${n}\\b`, 'i').test(await text());
}
/** Wait until a board game has finished playing the last moves back (your move, then the reply). */
async function settle() {
  await page.waitForTimeout(80);
  await page.waitForFunction(() => !document.body.innerText.includes('Computer is moving'), null, { timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(150);
}

/** Centre of cell (row, col) in an n x n grid element, in page coordinates. */
async function cellCenter(testId, n, row, col, gap = 0, border = 1) {
  const box = await page.getByTestId(testId).boundingBox();
  const inner = box.width - 2 * border;
  const size = (inner - gap * (n - 1)) / n;
  return { x: box.x + border + col * (size + gap) + size / 2, y: box.y + border + row * (size + gap) + size / 2 };
}

if (PHONE) {
  await page.goto(BASE);
  const extra = await leftOver(page);
  check(!extra.length, `the browser has only what phones have${extra.length ? ` (still there: ${extra.join(', ')})` : ''}`);
}

// ---- Memory, through the full launcher: intro → play → verified result + leaderboard
{
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=launcher&game=game_memory_001`, { waitUntil: 'networkidle' });
  await page.getByText('Play', { exact: true }).click();
  const state = memoryMatchRules.init(SEED, memoryMatchRules.parseConfig({}));
  const pairs = new Map();
  state.cards.forEach((c, i) => pairs.set(c.face, [...(pairs.get(c.face) ?? []), i]));
  const list = [...pairs.values()];

  // One deliberate miss, then every pair.
  await page.getByTestId(`memory-card-${list[0][0]}`).click();
  await page.getByTestId(`memory-card-${list[1][0]}`).click();
  await page.waitForTimeout(300);
  await shot('memory_1_mismatch');
  check((await text()).includes('MOVES\n1') || (await text()).includes('Moves\n1'), 'memory: a move is counted after two flips');
  await page.waitForTimeout(1000);
  for (const [a, b] of list.slice(0, 3)) {
    await page.getByTestId(`memory-card-${a}`).click();
    await page.getByTestId(`memory-card-${b}`).click();
    await page.waitForTimeout(250);
  }
  await shot('memory_2_midgame');
  for (const [a, b] of list.slice(3)) {
    await page.getByTestId(`memory-card-${a}`).click();
    await page.getByTestId(`memory-card-${b}`).click();
    await page.waitForTimeout(250);
  }
  // 2.3: the finished board stays up with a summary and Continue while the score is verified.
  await page.getByTestId('sage-review-continue').waitFor({ timeout: 5000 });
  await page.waitForTimeout(400);
  await shot('memory_3_review');
  const r = await text();
  check(r.includes('You did it!') && r.includes('Continue'), 'memory: review shows the finished board with Continue');
  check(!r.includes('Your score'), 'memory: result waits for Continue');
  await page.getByTestId('memory-card-0').click({ force: true });
  check((await text()).includes('You did it!'), 'memory: taps on the review board change nothing');
  await page.getByTestId('sage-review-continue').click();
  await page.getByText('Your score', { exact: false }).waitFor({ timeout: 5000 });
  await page.waitForTimeout(1300); // the score counts up and confetti settles
  await shot('memory_4_result');
  const t = await text();
  check(t.includes('800'), 'memory: server-verified score shown (6 pairs, one missed pair loses its bonus = 800)');
  check(t.includes('Leaderboard') && t.includes('Amara'), 'memory: chat leaderboard shown on the result screen');
  check(t.includes('Verified score'), 'memory: verified badge shown');
}

// ---- Quiz: answer correctly and see feedback
{
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=quiz`, { waitUntil: 'networkidle' });
  const state = quizMasterRules.init(SEED, quizMasterRules.parseConfig({}));
  await page.getByTestId(`quiz-option-${state.questions[0].correctIndex}`).click();
  await page.waitForTimeout(150);
  await shot('quiz_1_correct');
  check((await text()).includes('Correct!'), 'quiz: correct answer shows "Correct!"');
  const wrong = (state.questions[1].correctIndex + 1) % 4;
  await page.getByTestId(`quiz-option-${wrong}`).click();
  await page.waitForTimeout(150);
  await shot('quiz_2_wrong');
  check((await text()).includes(`The answer was: ${state.questions[1].options[state.questions[1].correctIndex]}`), 'quiz: wrong answer reveals the right one');
}

// ---- Sudoku: select a cell, enter right and wrong digits
{
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=sudoku`, { waitUntil: 'networkidle' });
  const state = sudokuRules.init(SEED, sudokuRules.parseConfig({ variant: '9x9' }));
  const open = state.givens.map((g, i) => (g ? -1 : i)).filter((i) => i >= 0);
  const [a, b] = [open[3], open[4]];
  await page.getByTestId(`sudoku-cell-${a}`).click();
  await page.getByRole('button', { name: `Enter ${state.solution[a]}` }).click();
  await page.getByTestId(`sudoku-cell-${b}`).click();
  await page.getByRole('button', { name: `Enter ${(state.solution[b] % 9) + 1}` }).click();
  await page.getByRole('button', { name: /Notes/ }).click();
  await page.getByTestId(`sudoku-cell-${open[5]}`).click();
  for (const d of [1, 4, 7]) await page.getByRole('button', { name: `Note ${d}` }).click();
  await page.waitForTimeout(150);
  await shot('sudoku_1_entries');
  const t = await text();
  check(/MISTAKES\s*1/i.test(t), 'sudoku: wrong digit counts a mistake');
}

// ---- Review after quitting (Sudoku launcher), and the 2.2 flow with reviewBeforeResult={false}
{
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=launcher&game=game_sudoku_001`, { waitUntil: 'networkidle' });
  await page.getByText('Play', { exact: true }).click();
  await page.getByTestId('sudoku-cell-0').waitFor({ timeout: 5000 });
  await page.getByRole('button', { name: 'End game', exact: true }).first().click();
  await page.getByRole('button', { name: 'End game', exact: true }).last().click();
  await page.getByTestId('sage-review-continue').waitFor({ timeout: 5000 });
  check((await text()).includes('Game over'), 'review: quitting shows the board with "Game over"');
  await page.getByTestId('sage-review-continue').click();
  await page.getByText('Your score', { exact: false }).waitFor({ timeout: 5000 });
  check(true, 'review: Continue after quitting shows the result');

  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=launcher&game=game_sudoku_001&review=0`, { waitUntil: 'networkidle' });
  await page.getByText('Play', { exact: true }).click();
  await page.getByTestId('sudoku-cell-0').waitFor({ timeout: 5000 });
  await page.getByRole('button', { name: 'End game', exact: true }).first().click();
  await page.getByRole('button', { name: 'End game', exact: true }).last().click();
  await page.getByText('Your score', { exact: false }).waitFor({ timeout: 5000 });
  check((await page.getByTestId('sage-review-continue').count()) === 0, 'review: reviewBeforeResult={false} goes straight to the result');
}

// ---- Word search: drag across one word, tap-tap another
{
  const config = {
    categoryName: 'Custom Terms',
    wordSelectionMode: 'combine',
    words: [
      { token: 'PASSPORT', display: 'Passport', definition: 'An official document that proves who you are when you travel abroad' },
      { token: 'VISA', display: 'Visa', definition: 'Permission from a country to enter, stay or study there', note: 'Apply early: processing can take weeks.' },
      { token: 'IMMIGRATION', display: 'Immigration', definition: 'Moving to live permanently in another country' },
      { token: 'CAMPUS', display: 'Campus', definition: 'The grounds and buildings of a university or college' },
      { token: 'SCHOLARSHIP', display: 'Scholarship', definition: 'Money given to a student to help pay for their education' },
    ],
    gridSize: 10,
    difficulty: 'medium',
  };
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=wordsearch`, { waitUntil: 'networkidle' });
  const state = wordSearchRules.init(SEED, wordSearchRules.parseConfig(config));
  const n = state.size;
  const rc = (i) => [Math.floor(i / n), i % n];

  const [w1, w2] = [state.words.find((w) => w.token === 'IMMIGRATION'), state.words.find((w) => w.token === 'VISA')];
  const from = await cellCenter('word-search-grid', n, ...rc(w1.cells[0]), 0, 0);
  const to = await cellCenter('word-search-grid', n, ...rc(w1.cells[w1.cells.length - 1]), 0, 0);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 5 });
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.mouse.up();

  const a = await cellCenter('word-search-grid', n, ...rc(w2.cells[0]), 0, 0);
  const b = await cellCenter('word-search-grid', n, ...rc(w2.cells[w2.cells.length - 1]), 0, 0);
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await page.waitForTimeout(150);
  await shot('wordsearch_1_found');
  check((await text()).includes('2/13'), 'word search: drag and tap-tap both find words (2/13)');
  check((await text()).includes('Tap a found word to see its meaning'), 'word search: definition hint shown once a found word has one');

  // 2.3: tap a found word's letter → its definition; nothing is dispatched.
  const own = w1.cells.find((i) => !w2.cells.includes(i));
  const p = await cellCenter('word-search-grid', n, ...rc(own), 0, 0);
  await page.mouse.click(p.x, p.y);
  await page.getByTestId('word-definition').waitFor({ timeout: 3000 });
  await page.waitForTimeout(400); // fade-in
  await shot('wordsearch_2_definition');
  let t = await text();
  check(t.includes('Moving to live permanently in another country'), 'word search: tapping a found word in the grid shows its definition');
  await page.getByTestId('word-definition-dismiss').click();
  await page.getByTestId('word-definition').waitFor({ state: 'detached', timeout: 3000 });
  check((await text()).includes('2/13'), 'word search: a definition tap dispatches nothing (still 2/13)');

  // The chip of a found word opens it too (with the note), and the backdrop closes it.
  await page.getByTestId(`word-chip-${state.words.indexOf(w2)}`).click();
  await page.getByTestId('word-definition').waitFor({ timeout: 3000 });
  t = await text();
  check(t.includes('Permission from a country') && t.includes('Apply early'), 'word search: a found chip shows the definition and note');
  await page.mouse.click(8, 8);
  await page.getByTestId('word-definition').waitFor({ state: 'detached', timeout: 3000 });
  check(true, 'word search: the backdrop dismisses the definition');

  // Unfound words give no hint.
  const unfound = state.words.findIndex((w) => w.token === 'CAMPUS');
  await page.getByTestId(`word-chip-${unfound}`).click({ force: true });
  await page.waitForTimeout(200);
  check((await page.getByTestId('word-definition').count()) === 0, 'word search: an unfound word opens nothing');
  const u = await cellCenter('word-search-grid', n, ...rc(state.words[unfound].cells[1]), 0, 0);
  await page.mouse.click(u.x, u.y);
  await page.waitForTimeout(200);
  check((await page.getByTestId('word-definition').count()) === 0, 'word search: tapping an unfound word in the grid opens nothing');
  await page.mouse.click(u.x, u.y); // cancel the anchor again
}

// ---- Word rush: drag a real word, and tap another
{
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=wordrush`, { waitUntil: 'networkidle' });
  const state = wordRushRules.init(SEED, wordRushRules.parseConfig({}));
  const found = [];
  const walk = (path) => {
    const w = path.map((i) => state.grid[i]).join('').toLowerCase();
    if (w.length >= 3 && isDictionaryWord(w) && !found.some((f) => f.w === w)) found.push({ w, path });
    if (path.length === 4) return;
    for (let j = 0; j < 16; j++) if (!path.includes(j) && areAdjacent(4, path[path.length - 1], j)) walk([...path, j]);
  };
  for (let s = 0; s < 16; s++) walk([s]);
  const [first, second] = found.sort((x, y) => y.w.length - x.w.length);

  const center = async (i) => cellCenter('word-rush-grid', 4, Math.floor(i / 4), i % 4, 8);
  const p0 = await center(first.path[0]);
  await page.mouse.move(p0.x, p0.y);
  await page.mouse.down();
  for (const i of first.path.slice(1)) {
    const p = await center(i);
    await page.mouse.move(p.x, p.y, { steps: 6 });
  }
  await page.mouse.up();
  await page.waitForTimeout(150);
  check((await text()).includes(`${first.w.toUpperCase()} +`), `word rush: dragging "${first.w}" scores it`);

  for (const i of second.path) {
    const p = await center(i);
    await page.mouse.click(p.x, p.y);
  }
  await page.waitForTimeout(100);
  await shot('wordrush_1_tapping');
  await page.getByText('Submit', { exact: true }).click();
  await page.waitForTimeout(150);
  await shot('wordrush_2_scored');
  check(/WORDS\s*2/i.test(await text()), `word rush: tapping "${second.w}" + Submit scores it (2 words)`);
}

// ---- Ayo: fits phone, landscape phone and laptop screens; a double tap plays once; keys on the web
{
  const web = EXTRA.includes('sdk=web');
  for (const [w, h] of [[390, 844], [844, 390], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${BASE}?${EXTRA.slice(1)}&view=ayo&wide=1`, { waitUntil: 'networkidle' });
    const board = await page.getByTestId('ayo-board').boundingBox();
    const pit = await page.getByTestId('ayo-pit-0').boundingBox();
    await page.screenshot({ path: `${out}/ayo_${w}x${h}.png` });
    check(board && board.x >= 0 && board.x + board.width <= w + 1 && board.y + board.height <= h + 1, `ayo: the board fits a ${w}x${h} screen`);
    check(pit && pit.width >= 40, `ayo: pits are at least 40 px at ${w}x${h} (got ${pit && Math.round(pit.width)})`);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=ayo`, { waitUntil: 'networkidle' });
  let state = ayoRules.reduce(ayoRules.init(SEED, ayoRules.parseConfig({})), { type: 'SOW', payload: { pit: 2 } }, 0);
  const second = ayoPlayablePits(state).find((p) => p !== 2);
  const target = await page.getByTestId(`ayo-pit-${second}`).boundingBox();
  // Two quick taps: the second lands while the computer's reply is showing and is ignored.
  await page.getByTestId('ayo-pit-2').click();
  await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2);
  await settle();
  await shot('ayo_1_after_move');
  check(await movesStayAt(1), 'ayo: a quick second tap does not play a second move');
  await page.waitForTimeout(600);
  await page.getByTestId(`ayo-pit-${second}`).click();
  await settle();
  check(await movesAt(2), 'ayo: a tap after the reply plays the next move');
  state = ayoRules.reduce(state, { type: 'SOW', payload: { pit: second } }, 0);
  if (web && !state.over) {
    await page.waitForTimeout(600);
    await page.keyboard.press(String(ayoPlayablePits(state)[0] + 1));
    await settle();
    check(await movesAt(3), 'ayo: a number key sows that pit');
  }
}

// ---- Draughts: the 10x10 board fits phone, landscape phone and laptop screens; tap a piece then
// its square; a quick second move while the reply shows is ignored; keys on the web
{
  const web = EXTRA.includes('sdk=web');
  for (const [w, h] of [[390, 844], [844, 390], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${BASE}?${EXTRA.slice(1)}&view=draughts&wide=1`, { waitUntil: 'networkidle' });
    const board = await page.getByTestId('draughts-board').boundingBox();
    const square = await page.getByTestId('draughts-sq-61').boundingBox();
    await page.screenshot({ path: `${out}/draughts_${w}x${h}.png` });
    check(board && board.x >= 0 && board.x + board.width <= w + 1 && board.y + board.height <= h + 1, `draughts: the board fits a ${w}x${h} screen`);
    check(square && square.width >= 30, `draughts: squares are at least 30 px at ${w}x${h} (got ${square && Math.round(square.width)})`);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=draughts`, { waitUntil: 'networkidle' });
  const tapSquare = async (sq) => {
    const b = await page.getByTestId(`draughts-sq-${sq}`).boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  };
  // 61 is the square in row 6, column 1; it steps to 52.
  await page.getByTestId('draughts-sq-61').click();
  await page.waitForTimeout(80);
  await shot('draughts_0_selected');
  // The web build marks the picked piece with aria-pressed; the React Native build with aria-selected.
  const picked = async (id) => {
    const el = page.getByTestId(id);
    return (await el.getAttribute('aria-pressed')) === 'true' || (await el.getAttribute('aria-selected')) === 'true';
  };
  check(await picked('draughts-sq-61'), 'draughts: tapping a piece picks it up');
  await page.getByTestId('draughts-sq-52').click();
  let state = draughtsRules.reduce(draughtsRules.init(SEED, draughtsRules.parseConfig({})), { type: 'MOVE', payload: { from: 61, path: [52] } }, 0);
  // Straight away, a second move: it lands while the computer's reply is showing and is ignored.
  const quick = draughtsPlayerMoves(state).find((m) => m.path.length === 1);
  await tapSquare(quick.from);
  await tapSquare(quick.path[0]);
  await settle();
  await shot('draughts_1_after_move');
  check(await movesStayAt(1), 'draughts: a quick second move does not play');
  await page.waitForTimeout(600);
  const next = draughtsPlayerMoves(state)[0];
  for (const sq of [next.from, ...next.path]) {
    await page.getByTestId(`draughts-sq-${sq}`).click();
    await page.waitForTimeout(60);
    const now = await text();
    if (!/MOVES\s*1\b/i.test(now) || now.includes('Computer is moving')) break; // a single route plays as soon as it is clear
  }
  await settle();
  await shot('draughts_2_second_move');
  check(await movesAt(2), 'draughts: tapping a piece and its square after the reply plays the move');
  state = draughtsRules.reduce(state, { type: 'MOVE', payload: { from: next.from, path: next.path } }, 0);
  if (web && !state.over) {
    await page.waitForTimeout(600);
    const m = draughtsPlayerMoves(state)[0];
    // The cursor sits on the last square tapped; walk it with the arrow keys.
    let cursor = next.path[next.path.length - 1];
    const walkTo = async (sq) => {
      const dr = Math.floor(sq / 10) - Math.floor(cursor / 10);
      const dc = (sq % 10) - (cursor % 10);
      for (let i = 0; i < Math.abs(dr); i++) await page.keyboard.press(dr > 0 ? 'ArrowDown' : 'ArrowUp');
      for (let i = 0; i < Math.abs(dc); i++) await page.keyboard.press(dc > 0 ? 'ArrowRight' : 'ArrowLeft');
      cursor = sq;
      await page.keyboard.press('Enter');
      await page.waitForTimeout(60);
    };
    await walkTo(m.from);
    for (const sq of m.path) {
      if (!/MOVES\s*2\b/i.test(await text())) break;
      await walkTo(sq);
    }
    await settle();
    check(await movesAt(3), 'draughts: arrows and Enter play a move');
  }
}

// ---- Naija Whot: the table fits phone, landscape phone and laptop screens with tappable cards;
// tap a card to play it; a quick second tap is ignored; the market draws; keys on the web
{
  const web = EXTRA.includes('sdk=web');
  for (const [w, h] of [[390, 844], [844, 390], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${BASE}?${EXTRA.slice(1)}&view=whot&wide=1`, { waitUntil: 'networkidle' });
    const table = await page.getByTestId('whot-table').boundingBox();
    const card = await page.getByTestId('whot-hand').locator('[data-testid^="whot-card-"]').first().boundingBox();
    await page.screenshot({ path: `${out}/whot_${w}x${h}.png` });
    check(table && table.x >= 0 && table.x + table.width <= w + 1, `whot: the table fits across a ${w}x${h} screen`);
    check(card && card.width >= 44, `whot: cards are at least 44 px wide at ${w}x${h} (got ${card && Math.round(card.width)})`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=whot`, { waitUntil: 'networkidle' });
  let state = whotRules.init(SEED, whotRules.parseConfig({}));
  const plain = (s) => whotPlayableCards(s).filter((id) => WHOT_DECK[id].shape !== 'whot');
  const first = plain(state)[0];
  if (first !== undefined) {
    await page.getByTestId(`whot-card-${first}`).click();
    state = whotRules.reduce(state, { type: 'PLAY', payload: { card: first } }, 0);
  } else {
    await page.getByTestId('whot-market').click();
    state = whotRules.reduce(state, { type: 'DRAW', payload: {} }, 0);
  }
  // A second tap straight away lands inside the input lock and is ignored.
  const quick = plain(state)[0];
  if (quick !== undefined) await page.getByTestId(`whot-card-${quick}`).click({ force: true, timeout: 500 }).catch(() => undefined);
  await settle();
  await shot('whot_0_after_play');
  check(await movesStayAt(1), 'whot: tapping a card plays it, and a quick second tap does not');
  await page.waitForTimeout(600);
  if (!state.over) {
    await page.getByTestId('whot-market').click();
    await page.waitForTimeout(150);
    await shot('whot_1_market');
    state = whotRules.reduce(state, { type: 'DRAW', payload: {} }, 0);
    check(await movesAt(2), 'whot: tapping the market draws');
  }
  if (web && !state.over) {
    await page.waitForTimeout(600);
    await page.keyboard.press('m');
    await settle();
    check(await movesAt(3), 'whot: M goes to market from the keyboard');
  }
}

// ---- Tsoro Yematatu: the triangle fits phone, landscape phone and laptop screens with tappable points;
// tap an empty point to place; a quick second tap is ignored; the next tap places again
{
  for (const [w, h] of [[390, 844], [844, 390], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${BASE}?${EXTRA.slice(1)}&view=tsoro&wide=1`, { waitUntil: 'networkidle' });
    const board = await page.getByTestId('tsoro-board').boundingBox();
    const point = await page.getByTestId('tsoro-pt-0').boundingBox();
    await page.screenshot({ path: `${out}/tsoro_${w}x${h}.png` });
    check(board && board.x >= 0 && board.x + board.width <= w + 1 && board.y + board.height <= h + 1, `tsoro: the board fits a ${w}x${h} screen`);
    check(point && point.width >= 36, `tsoro: points are at least 36 px wide at ${w}x${h} (got ${point && Math.round(point.width)})`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=tsoro`, { waitUntil: 'networkidle' });
  let state = tsoroYematatuRules.init(SEED, tsoroYematatuRules.parseConfig({}));
  const empty = (s) => s.board.findIndex((c) => c === 0);
  await page.getByTestId('tsoro-pt-0').click();
  state = tsoroYematatuRules.reduce(state, { type: 'MOVE', payload: { path: [0] } }, 0);
  // A second tap straight away lands inside the input lock and is ignored.
  await page.getByTestId(`tsoro-pt-${empty(state)}`).click({ force: true, timeout: 500 }).catch(() => undefined);
  await settle();
  await shot('tsoro_0_after_place');
  check(await movesStayAt(1), 'tsoro: tapping a point places a piece, and a quick second tap does not');
  await page.waitForTimeout(600);
  if (!state.over) {
    await page.getByTestId(`tsoro-pt-${empty(state)}`).click();
    await settle();
    await shot('tsoro_1_second_place');
    check(await movesAt(2), 'tsoro: the next tap places another piece');
  }
}

// ---- Dara: the board fits phone, landscape phone and laptop screens with tappable points;
// tap a point to place; a quick second tap is ignored; the next tap places again
{
  for (const [w, h] of [[390, 844], [844, 390], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${BASE}?${EXTRA.slice(1)}&view=dara&wide=1`, { waitUntil: 'networkidle' });
    const board = await page.getByTestId('dara-board').boundingBox();
    const point = await page.getByTestId('dara-pt-0').boundingBox();
    await page.screenshot({ path: `${out}/dara_${w}x${h}.png` });
    check(board && board.x >= 0 && board.x + board.width <= w + 1 && board.y + board.height <= h + 1, `dara: the board fits a ${w}x${h} screen`);
    check(point && point.width >= 36, `dara: points are at least 36 px wide at ${w}x${h} (got ${point && Math.round(point.width)})`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=dara`, { waitUntil: 'networkidle' });
  let state = daraRules.init(SEED, daraRules.parseConfig({}));
  const place = (s) => daraPlayerMoves(s)[0][0];
  const first = place(state);
  await page.getByTestId(`dara-pt-${first}`).click();
  state = daraRules.reduce(state, { type: 'MOVE', payload: { path: [first] } }, 0);
  // A second tap straight away lands inside the input lock and is ignored.
  await page.getByTestId(`dara-pt-${place(state)}`).click({ force: true, timeout: 500 }).catch(() => undefined);
  await settle();
  await shot('dara_0_after_place');
  check(await movesStayAt(1), 'dara: tapping a point places a piece, and a quick second tap does not');
  await page.waitForTimeout(600);
  await page.getByTestId(`dara-pt-${place(state)}`).click();
  await settle();
  await shot('dara_1_second_place');
  check(await movesAt(2), 'dara: the next tap places another piece');
}

// ---- Morabaraba: the board fits phone, landscape phone and laptop screens with tappable points;
// tap a point to place; a quick second tap is ignored; the next tap places again
{
  for (const [w, h] of [[390, 844], [844, 390], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${BASE}?${EXTRA.slice(1)}&view=mora&wide=1`, { waitUntil: 'networkidle' });
    const board = await page.getByTestId('mora-board').boundingBox();
    const point = await page.getByTestId('mora-pt-0').boundingBox();
    await page.screenshot({ path: `${out}/mora_${w}x${h}.png` });
    check(board && board.x >= 0 && board.x + board.width <= w + 1 && board.y + board.height <= h + 1, `morabaraba: the board fits a ${w}x${h} screen`);
    check(point && point.width >= 36, `morabaraba: points are at least 36 px wide at ${w}x${h} (got ${point && Math.round(point.width)})`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=mora`, { waitUntil: 'networkidle' });
  let state = morabarabaRules.init(SEED, morabarabaRules.parseConfig({}));
  const place = (s) => moraPlayerMoves(s).find((m) => m.length === 1)[0];
  const first = place(state);
  await page.getByTestId(`mora-pt-${first}`).click();
  state = morabarabaRules.reduce(state, { type: 'MOVE', payload: { path: [first] } }, 0);
  // A second tap straight away lands inside the input lock and is ignored.
  await page.getByTestId(`mora-pt-${place(state)}`).click({ force: true, timeout: 500 }).catch(() => undefined);
  await settle();
  await shot('mora_0_after_place');
  check(await movesStayAt(1), 'morabaraba: tapping a point places a piece, and a quick second tap does not');
  await page.waitForTimeout(600);
  await page.getByTestId(`mora-pt-${place(state)}`).click();
  await settle();
  await shot('mora_1_second_place');
  check(await movesAt(2), 'morabaraba: the next tap places another piece');
}

// ---- Tsoro: the four rows fit phone, landscape phone and laptop screens; tap a hole to sow;
// a quick second tap is ignored; the next tap sows again; Enter sows on the web
{
  const web = EXTRA.includes('sdk=web');
  for (const [w, h] of [[390, 844], [844, 390], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${BASE}?${EXTRA.slice(1)}&view=tsoro4&wide=1`, { waitUntil: 'networkidle' });
    const board = await page.getByTestId('tsoro4-board').boundingBox();
    const pit = await page.getByTestId('tsoro4-pit-0').boundingBox();
    await page.screenshot({ path: `${out}/tsoro4_${w}x${h}.png` });
    check(board && board.x >= 0 && board.x + board.width <= w + 1 && board.y + board.height <= h + 1, `tsoro: the board fits a ${w}x${h} screen`);
    check(pit && pit.width >= 34, `tsoro: holes are at least 34 px at ${w}x${h} (got ${pit && Math.round(pit.width)})`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=tsoro4`, { waitUntil: 'networkidle' });
  let state = tsoroRules.init(SEED, tsoroRules.parseConfig({}));
  const first = tsoro4PlayableHoles(state)[0];
  await page.getByTestId(`tsoro4-pit-${first}`).click();
  state = tsoroRules.reduce(state, { type: 'SOW', payload: { hole: first } }, 0);
  const next = tsoro4PlayableHoles(state)[0];
  // A second tap straight away lands inside the input lock and is ignored.
  await page.getByTestId(`tsoro4-pit-${next}`).click({ force: true, timeout: 500 }).catch(() => undefined);
  await settle();
  await shot('tsoro4_0_after_sow');
  check(await movesStayAt(1), 'tsoro: tapping a hole sows it, and a quick second tap does not');
  await page.waitForTimeout(600);
  await page.getByTestId(`tsoro4-pit-${next}`).click();
  await settle();
  await shot('tsoro4_1_second_sow');
  check(await movesAt(2), 'tsoro: the next tap sows again');
  state = tsoroRules.reduce(state, { type: 'SOW', payload: { hole: next } }, 0);
  if (web && !state.over) {
    await page.waitForTimeout(600);
    await page.keyboard.press('Enter');
    await settle();
    check(await movesAt(3), 'tsoro: Enter sows the hole under the cursor');
  }
}

// ---- Fanorona: the board fits phone, landscape phone and laptop screens with tappable points;
// tap a piece then where it goes; a quick second tap is ignored; the next move plays
{
  for (const [w, h] of [[390, 844], [844, 390], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${BASE}?${EXTRA.slice(1)}&view=fano&wide=1`, { waitUntil: 'networkidle' });
    const board = await page.getByTestId('fano-board').boundingBox();
    const point = await page.getByTestId('fano-pt-0').boundingBox();
    await page.screenshot({ path: `${out}/fano_${w}x${h}.png` });
    check(board && board.x >= 0 && board.x + board.width <= w + 1 && board.y + board.height <= h + 1, `fanorona: the board fits a ${w}x${h} screen`);
    check(point && point.width >= 36, `fanorona: points are at least 36 px wide at ${w}x${h} (got ${point && Math.round(point.width)})`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=fano`, { waitUntil: 'networkidle' });
  let state = fanoronaRules.init(SEED, fanoronaRules.parseConfig({}));
  const plain = (s) => fanoronaPlayerMoves(s).find((m) => m.length === 2);
  const first = plain(state);
  // A piece with only one way to go moves on the first tap, so the second tap is only needed
  // when the move is still open (a later tap would wait out the input lock and pick a piece up).
  await page.getByTestId(`fano-pt-${first[0]}`).click();
  const picked = await text();
  if (/MOVES\s*0\b/i.test(picked) && !picked.includes('Computer is moving')) await page.getByTestId(`fano-pt-${first[1]}`).click();
  state = fanoronaRules.reduce(state, { type: 'MOVE', payload: { path: first } }, 0);
  // A tap straight away lands inside the input lock and is ignored.
  const next = plain(state);
  if (next) await page.getByTestId(`fano-pt-${next[0]}`).click({ force: true, timeout: 500 }).catch(() => undefined);
  await settle();
  await shot('fano_0_after_move');
  check(await movesStayAt(1), 'fanorona: tapping a piece and its landing plays one move, and a quick tap after it does not');
  if (next && !state.over && !state.chain) {
    await page.waitForTimeout(600);
    // Tap the piece, wait until it shows as picked up, then tap where it goes.
    const from = page.getByTestId(`fano-pt-${next[0]}`);
    await from.click();
    let up = false;
    for (let i = 0; i < 20 && !up; i++) {
      up = (await from.getAttribute('aria-pressed')) === 'true' || (await from.getAttribute('aria-selected')) === 'true';
      if (!up) await page.waitForTimeout(50);
    }
    await shot('fano_1_picked');
    await page.getByTestId(`fano-pt-${next[1]}`).click();
    await settle();
    await shot('fano_1_second_move');
    const after = (await text()).match(/MOVES\s*(\d+)/i);
    check(after && after[1] === '2', `fanorona: the next move plays (${next.join('-')}, picked ${up}, moves ${after && after[1]})`);
  }
}

// ---- Game options: the intro card offers the level and rules; a pick starts a new session with them
{
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=launcher&game=game_ayo_001`, { waitUntil: 'networkidle' });
  const medium = page.getByTestId('option-level-medium');
  check((await medium.getAttribute('aria-checked')) === 'true', 'options: the intro card shows the level the session has (medium)');
  await page.getByTestId('option-variant-oware').click();
  await page.getByTestId('option-variant-oware').waitFor({ timeout: 5000 });
  await page.waitForTimeout(300);
  await shot('options_0_oware');
  const oware = await page.getByTestId('option-variant-oware').getAttribute('aria-checked');
  check(oware === 'true', `options: picking Oware starts a session with Oware rules (aria-checked ${oware})`);
  // A rule switch: on by default, and turning it off starts a session with the rule off.
  const feed = page.getByTestId('option-mustFeed');
  check((await feed.getAttribute('aria-checked')) === 'true', 'options: the must-feed switch starts on');
  await feed.click();
  let fed = 'true';
  for (let i = 0; i < 25 && fed !== 'false'; i++) {
    await page.waitForTimeout(200);
    fed = await page.getByTestId('option-mustFeed').getAttribute('aria-checked');
  }
  check(fed === 'false', `options: turning must-feed off starts a session with it off (aria-checked ${fed})`);
  await shot('options_1_switch_off');
  await page.getByText('Play', { exact: true }).click();
  await page.getByTestId('ayo-board').waitFor({ timeout: 5000 });
  check(true, 'options: Play starts the game after a pick');
}

// ---- Tournament bracket: each round lines up with the one before it; a phone swipes sideways to
// the round being played; the standings and league table open; nothing breaks on any sample
{
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=tournament&t=semis&you=chidi`, { waitUntil: 'networkidle' });
  await page.getByTestId('bracket-game-2-1').waitFor({ timeout: 5000 });
  await settle();
  await shot('tournament_0_knockout_phone');
  const box = async (id) => page.getByTestId(id).boundingBox();
  const [a, b, semi] = [await box('bracket-game-1-0'), await box('bracket-game-1-1'), await box('bracket-game-2-0')];
  const mid = (r) => r.y + r.height / 2;
  check(a && b && semi && Math.abs(mid(semi) - (mid(a) + mid(b)) / 2) < 2, `tournament: a semi-final sits between the two games that feed it (${a && mid(a)}, ${b && mid(b)} -> ${semi && mid(semi)})`);
  check(semi && a && semi.x > a.x + a.width, 'tournament: each round is a column to the right of the one before');
  const scroll = await page.getByTestId('tournament-bracket-scroll').evaluate((el) => ({ left: el.scrollLeft, width: el.scrollWidth, room: el.clientWidth }));
  check(scroll.width > scroll.room && scroll.left > 0, `tournament: on a phone the bracket scrolls sideways, opened at the semi-finals (left ${scroll.left}, ${scroll.width} in ${scroll.room})`);
  check(await page.getByTestId('tournament-your-game').isVisible(), 'tournament: your game being played shows a Play button');
  check((await text()).includes('To be decided'), 'tournament: the final shows a place still to be decided');
  await page.getByRole('tab', { name: 'Standings' }).click();
  await page.getByTestId('standing-ada').waitFor({ timeout: 5000 });
  await shot('tournament_1_knockout_standings');
  check((await text()).includes('Out in Quarter-finals'), 'tournament: the standings say who went out in which round');

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=tournament&t=semis&you=chidi&wide=1`, { waitUntil: 'networkidle' });
  await page.getByTestId('bracket-game-3-0').waitFor({ timeout: 5000 });
  await settle();
  await shot('tournament_2_knockout_laptop');
  const wide = await page.getByTestId('tournament-bracket-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
  check(wide, 'tournament: on a laptop the whole bracket fits without scrolling');

  await page.setViewportSize({ width: 390, height: 844 });
  for (const t of ['byes', 'league', 'finished', 'open']) {
    await page.goto(`${BASE}?${EXTRA.slice(1)}&view=tournament&t=${t}&you=bayo`, { waitUntil: 'networkidle' });
    await page.getByTestId('tournament-bracket').waitFor({ timeout: 5000 });
    await settle();
    await shot(`tournament_3_${t}`);
  }
  await page.goto(`${BASE}?${EXTRA.slice(1)}&view=tournament&t=league&you=bayo`, { waitUntil: 'networkidle' });
  await page.getByTestId('standing-ada').waitFor({ timeout: 5000 });
  check((await text()).includes('Office Whot league'), 'tournament: a league opens on its table');
  await page.getByRole('tab', { name: 'Games' }).click();
  await page.getByTestId('bracket-game-2-1').waitFor({ timeout: 5000 });
  await shot('tournament_4_league_games');
  check((await text()).includes('1 more round to come'), 'tournament: the league games list the rounds still to come');
}

console.log(errors.length ? `page errors:\n${errors.join('\n')}` : 'no page errors');
await browser.close();
process.exit(failures.length ? 1 : 0);
