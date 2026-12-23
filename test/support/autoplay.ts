/**
 * Plays any of the games by itself, for tests that need every game in the middle of play or
 * finished: views under an unusual theme, results on a leaderboard. Moves are legal for the state
 * they are asked for; a few are deliberate mistakes, so views also draw their "wrong" marks.
 */
import { AnyGameRules, RulesAction } from '@sagegames/types';
import { GameRuntime } from '@sagegames/core';
import { createRng } from '@sagegames/engine';
import { ayoPlayablePits } from '@sagegames/game-ayo';
import { backgammonSuggest } from '@sagegames/game-backgammon';
import { chessMovePayload, chessPlayerMoves } from '@sagegames/game-chess';
import { ccPlayerMoves } from '@sagegames/game-chinese-checkers';
import { crazyEightsOptions } from '@sagegames/game-crazy-eights';
import { daraPlayerMoves } from '@sagegames/game-dara';
import { dominoOptions } from '@sagegames/game-dominoes';
import { dotsBoxesPlayerMoves } from '@sagegames/game-dots-boxes';
import { draughtsPlayerMoves } from '@sagegames/game-draughts';
import { dropFourPlayerMoves } from '@sagegames/game-drop-four';
import { fanoronaPlayerMoves } from '@sagegames/game-fanorona';
import { fiveDiceOptions } from '@sagegames/game-five-dice';
import { fiveInARowPlayerMoves } from '@sagegames/game-five-in-a-row';
import { fleetOpenCells } from '@sagegames/game-fleet-hunt';
import { freecellMoves } from '@sagegames/game-freecell';
import { goLegalPoints } from '@sagegames/game-go';
import { chooseHeartsPass, heartsPlayable } from '@sagegames/game-hearts';
import { hexPlayerMoves } from '@sagegames/game-hex';
import { ludoPlayerMoves } from '@sagegames/game-ludo';
import { mahjongOpenPairs } from '@sagegames/game-mahjong-solitaire';
import { moraPlayerMoves } from '@sagegames/game-morabaraba';
import { nmmPlayerMoves } from '@sagegames/game-nine-mens-morris';
import { numberMergeMoves } from '@sagegames/game-number-merge';
import { ntSuggest } from '@sagegames/game-number-tiles';
import { pegLegalJumps } from '@sagegames/game-peg-solitaire';
import { ptSuggest } from '@sagegames/game-property-trade';
import { reversiPlayerMoves } from '@sagegames/game-reversi';
import { chooseRummyAction } from '@sagegames/game-rummy';
import { solitaireMoves } from '@sagegames/game-solitaire';
import { spadesPlayable } from '@sagegames/game-spades';
import { spiderMoves } from '@sagegames/game-spider-solitaire';
import { ticTacToePlayerMoves } from '@sagegames/game-tic-tac-toe';
import { tsoro4PlayableHoles } from '@sagegames/game-tsoro';
import { tsoroPlayerMoves } from '@sagegames/game-tsoro-yematatu';
import { whotPlayableCards } from '@sagegames/game-whot';
import { chooseWordGridMove } from '@sagegames/game-word-grid';
import { wordLadderHint } from '@sagegames/game-word-ladder';
import { xiangqiPlayerMoves } from '@sagegames/game-xiangqi';

export type Move = [type: string, payload?: unknown];
// Each entry knows its own game's state; the table as a whole can't.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Mover = (s: any, n: number) => Move[];

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const LETTERS = 'ETAOINSRHLDUCMFYWGPBVKXQJZ'.split('');
const open = (values: number[], solution: number[]) => range(values.length).filter((i) => solution[i] > 0 && values[i] !== solution[i]);
/** Digit grids: a wrong digit second, then the right ones (with a note along the way). */
const digits: Mover = (s, n) => {
  const cells = open(s.values, s.solution).filter((i) => !s.givens?.[i]);
  if (!cells.length) return [];
  const cell = cells[n % cells.length];
  const right = s.solution[cell];
  if (n === 1) return [['ENTER', { cell, value: right === 1 ? 2 : 1 }]];
  if (n === 2) return [['NOTE', { cell, value: right }]];
  return [['ENTER', { cell, value: right }]];
};
const paths = (moves: number[][]): Move[] => moves.map((path) => ['MOVE', { path }]);

/** Moves to try, by game: the first the rules accept is played. `n` counts the moves so far. */
const MOVERS: Record<string, Mover> = {
  game_quiz_001: (s, n) => [['ANSWER', { qIndex: s.index ?? s.current ?? n, choice: s.questions[Math.min(n, s.questions.length - 1)].correctIndex }], ...range(s.questions.length).map((q): Move => ['ANSWER', { qIndex: q, choice: 0 }])],
  game_memory_001: (s) => {
    const shown = s.revealed.length === 1 ? s.revealed[0] : -1;
    const closed = range(s.cards.length).filter((i) => i !== shown);
    const mate = shown >= 0 ? closed.filter((i) => s.cards[i].face === s.cards[shown].face) : [];
    return [...mate, ...closed].map((index) => ['FLIP', { index }]);
  },
  game_sudoku_001: digits,
  game_word_search_001: (s) => {
    const rc = (i: number) => [Math.floor(i / s.size), i % s.size];
    return s.words.filter((w: { found?: boolean }) => !w.found).map((w: { cells: number[] }) => ['SELECT', { from: rc(w.cells[0]), to: rc(w.cells[w.cells.length - 1]) }]);
  },
  game_word_001: (_s, n) => [['SUBMIT', { path: [n % 2, (n % 2) + 1, (n % 2) + 5] }]],
  game_ayo_001: (s) => ayoPlayablePits(s).map((pit) => ['SOW', { pit }]),
  game_draughts_001: (s) => draughtsPlayerMoves(s).map((m) => ['MOVE', { from: m.from, path: m.path }]),
  game_whot_001: (s) => [...whotPlayableCards(s).map((card): Move => ['PLAY', { card, call: 'circle' }]), ...whotPlayableCards(s).map((card): Move => ['PLAY', { card }]), ['DRAW', {}]],
  game_tsoro_yematatu_001: (s) => paths(tsoroPlayerMoves(s) as number[][]),
  game_dara_001: (s) => paths(daraPlayerMoves(s) as number[][]),
  game_morabaraba_001: (s) => paths(moraPlayerMoves(s) as number[][]),
  game_tsoro_001: (s) => tsoro4PlayableHoles(s).map((hole) => ['SOW', { hole }]),
  game_fanorona_001: (s) => paths(fanoronaPlayerMoves(s) as number[][]),
  game_backgammon_001: (s) => (s.phase === 'move' ? backgammonSuggest(s).map((m): Move => ['MOVE', { from: m.from, to: m.to, die: m.die }]) : [['ROLL', {}]]),
  game_chess_001: (s) => chessPlayerMoves(s).map((m) => ['MOVE', chessMovePayload(m)]),
  game_chinese_checkers_001: (s) => (ccPlayerMoves(s) as unknown as Array<{ from: number; to: number } | number[]>).map((m) => ['MOVE', Array.isArray(m) ? { from: m[0], to: m[m.length - 1] } : { from: m.from, to: m.to }]),
  game_code_breaker_001: (s, n) => [['GUESS', { pegs: n < 2 ? range(s.length).map((i) => (i + n) % s.colours) : s.code }]],
  game_crazy_eights_001: (s) => {
    const o = crazyEightsOptions(s);
    return [...o.play.map((card): Move => ['PLAY', { card }]), ...o.play.map((card): Move => ['PLAY', { card, suit: 0 }]), ['DRAW', {}], ['PASS', {}]];
  },
  game_crossword_001: (s, n) => {
    const cell = range(s.solution.length).find((i) => s.solution[i] && s.entries[i] !== s.solution[i]);
    if (cell === undefined) return [];
    if (n === 1) return [['ENTER', { cell, letter: s.solution[cell].toLowerCase() === 'z' ? 'Y' : 'Z' }]];
    if (n === 2) return [['CHECK', { scope: 'puzzle', cell, dir: 'across' }], ['CHECK', { scope: 'grid', cell, dir: 'across' }]];
    return [['ENTER', { cell, letter: s.solution[cell] }]];
  },
  game_cryptogram_001: (s, n) => [
    ...(n === 0 ? range(s.guesses.length).map((code): Move => ['SET', { code, letter: s.key[code] === 'Q' ? 'X' : 'Q' }]) : []),
    ...range(s.guesses.length).filter((c) => s.guesses[c] !== s.key[c]).map((code): Move => ['SET', { code, letter: s.key[code] }]),
    ['HINT', {}],
  ],
  game_dominoes_001: (s) => {
    const o = dominoOptions(s, 0);
    return [...o.plays.map((p): Move => ['PLAY', { tile: p.tile, end: p.end }]), ['DRAW', {}], ['PASS', {}], ['NEXT', {}]];
  },
  game_dots_boxes_001: (s) => dotsBoxesPlayerMoves(s).map((line) => ['MOVE', { line }]),
  game_drop_four_001: (s) => dropFourPlayerMoves(s).map((m) => ['MOVE', m]),
  game_five_dice_001: (s) => (s.rollsLeft === 3 ? [['ROLL', {}]] : [...fiveDiceOptions(s).sort((a, b) => b.points - a.points).map((o): Move => ['SCORE', { box: o.box }])]),
  game_five_in_a_row_001: (s) => (fiveInARowPlayerMoves(s) as number[]).map((point) => ['MOVE', { point }]),
  game_fleet_hunt_001: (s) => {
    if (s.phase === 'setup') return s.ships.some((c: number[] | null) => !c?.length) ? [['AUTO', {}]] : [['START', {}], ['AUTO', {}]];
    const cells = fleetOpenCells(s) as number[];
    return range(5).map((k): Move => ['FIRE', { cells: cells.slice(0, 5 - k) }]);
  },
  game_freecell_001: (s) => [...freecellMoves(s).map((m): Move => ['MOVE', m]), ['HINT', {}]],
  game_go_001: (s, n) => [...(n > 20 ? ([['PASS', {}]] as Move[]) : []), ...goLegalPoints(s).map((point): Move => ['MOVE', { point }]), ['PASS', {}]],
  game_guess_five_001: (s, n) => [...(n < 2 ? ['stone', 'crane', 'light', 'house'].slice(n).map((word): Move => ['GUESS', { word }]) : []), ['GUESS', { word: s.answer }]],
  game_hangman_001: (s, n) => {
    const untried = LETTERS.filter((l) => !s.guessed.some((g: string) => g.toUpperCase() === l));
    const inWord = (l: string) => s.answer.toUpperCase().includes(l);
    const wrong = untried.filter((l) => !inWord(l));
    const right = untried.filter(inWord);
    return [...(n < 2 ? wrong : right), ...right].flatMap((l): Move[] => [['GUESS', { letter: l }], ['GUESS', { letter: l.toLowerCase() }]]);
  },
  game_hearts_001: (s) => (s.phase === 'pass' ? [['PASS', { cards: chooseHeartsPass(s, 0) }]] : heartsPlayable(s).map((card): Move => ['PLAY', { card }])),
  game_hex_001: (s) => hexPlayerMoves(s).map((cell) => ['MOVE', { cell }]),
  game_kakuro_001: digits,
  game_letter_hive_001: (s, n) => [...(n === 1 ? ([['WORD', { word: `${s.centre}${s.centre}${s.centre}${s.centre}` }]] as Move[]) : []), ...s.answers.filter((w: string) => !s.found.includes(w)).map((word: string): Move => ['WORD', { word }]), ['FINISH', {}]],
  game_ludo_001: (s) => (s.phase === 'move' ? ludoPlayerMoves(s).map((m): Move => ['MOVE', { token: m.token }]) : [['ROLL', {}]]),
  game_mahjong_solitaire_001: (s) => [...mahjongOpenPairs(s).map(([a, b]): Move => ['MATCH', { a, b }]), ['SHUFFLE', {}]],
  game_math_cage_001: digits,
  game_mine_field_001: (s, n) => {
    if (n === 1) return range(s.open.length).filter((i) => s.mine[i] && !s.flag[i]).map((cell) => ['FLAG', { cell }]);
    return range(s.open.length).filter((i) => !s.open[i] && !s.flag[i] && (!s.started || !s.mine[i])).map((cell) => ['REVEAL', { cell }]);
  },
  game_nine_mens_morris_001: (s) => paths(nmmPlayerMoves(s) as number[][]),
  game_nonogram_001: (s, n) => {
    const todo = range(s.solution.length).filter((i) => s.solution[i] && s.marks[i] !== 1 && !s.locked[i]);
    const blank = range(s.solution.length).filter((i) => !s.solution[i] && s.marks[i] === 0);
    if (n === 1 && blank.length) return [['MARK', { cells: [blank[0]], mark: 1 }]];
    if (n === 2 && blank.length > 1) return [['MARK', { cells: [blank[1]], mark: 2 }]];
    return [...todo.map((c): Move => ['MARK', { cells: [c], mark: 1 }]), ['HINT', {}]];
  },
  game_number_merge_001: (s) => numberMergeMoves(s).map((dir) => ['MOVE', { dir }]),
  game_number_tiles_001: (s) => {
    const a = ntSuggest(s) as { type: string; payload: unknown };
    return [[a.type, a.payload], ['DRAW', {}]];
  },
  game_peg_solitaire_001: (s) => [...pegLegalJumps(s).map((j): Move => ['JUMP', { from: j.from, to: j.to }]), ['END', {}]],
  game_property_trade_001: (s) => {
    const a = ptSuggest(s) as unknown as { type: string; payload?: unknown } | null;
    return [...(a ? ([[a.type, a.payload ?? {}]] as Move[]) : []), ['ROLL', {}], ['DECLINE', {}], ['FOLD', {}], ['END', {}], ['PAY', {}], ['RAISE', {}], ['BANKRUPT', {}]];
  },
  game_reversi_001: (s) => reversiPlayerMoves(s).map((cell) => ['MOVE', { cell }]),
  game_rummy_001: (s) => {
    const a = chooseRummyAction(s, 0) as { type: string; payload: unknown } | null;
    return a ? [[a.type, a.payload]] : [];
  },
  game_sliding_puzzle_001: (_s, n) => ['up', 'left', 'down', 'right'].map((_, i): Move => ['MOVE', { dir: ['up', 'left', 'down', 'right'][(i + n) % 4] }]),
  game_snakes_ladders_001: () => [['ROLL', {}]],
  game_solitaire_001: (s, n) => {
    const moves = solitaireMoves(s).map((m): Move => ['MOVE', m]);
    return n % 3 === 0 ? [['DRAW', {}], ...moves] : [...moves, ['DRAW', {}]];
  },
  game_spades_001: (s) => (s.phase === 'bid' ? [['BID', { bid: 3 }]] : spadesPlayable(s).map((card): Move => ['PLAY', { card }])),
  game_spider_solitaire_001: (s, n) => {
    const moves = spiderMoves(s).map((m): Move => ['MOVE', m]);
    return n % 5 === 4 ? [['DEAL', {}], ...moves] : [...moves, ['DEAL', {}]];
  },
  game_tangram_001: () => [['HINT', {}]],
  game_tic_tac_toe_001: (s) => ticTacToePlayerMoves(s).map((cell) => ['MOVE', { cell }]),
  game_unscramble_001: (s, n) => (n === 0 ? [['HINT', {}]] : [['GUESS', { word: s.words[s.round] }], ['SKIP', {}]]),
  game_word_grid_001: (s) => {
    const a = chooseWordGridMove(s, 0) as { type: string; payload: unknown };
    return [[a.type, a.payload], ['PASS', {}]];
  },
  game_word_ladder_001: (s, n) => {
    if (n === 0) return [['STEP', { word: 'zzzz' }], ['HINT', {}]];
    const next = wordLadderHint(s);
    return [...(next ? ([['STEP', { word: next }]] as Move[]) : []), ['HINT', {}]];
  },
  game_xiangqi_001: (s) => xiangqiPlayerMoves(s).map(([from, to]) => ['MOVE', { from, to }]),
};

export const autoplayGames = Object.keys(MOVERS);

/** The next move for a game, or null when none is accepted. Tries candidates in a seeded order. */
export function nextMove(rules: AnyGameRules, state: unknown, n: number, elapsedMs: number, seed = 'auto'): Move | null {
  const mover = MOVERS[rules.gameId];
  if (!mover) throw new Error(`autoplay has no moves for ${rules.gameId}`);
  const candidates = mover(state, n);
  // Moves listed first are preferred for scripted games; long lists of equal moves are mixed up.
  const ordered = candidates.length > 6 && candidates.every((c) => c[0] === candidates[0][0]) && n > 2 ? createRng(`${seed}|${n}`).fork('auto').shuffle(candidates.slice()) : candidates;
  for (const [type, payload] of ordered) {
    const action = rules.parseAction(type, payload) as RulesAction | null;
    if (!action) continue;
    const after = rules.reduce(state, action as never, elapsedMs);
    if (after !== state && JSON.stringify(after) !== JSON.stringify(state)) return [type, payload];
  }
  return null;
}

/** Every state a game goes through in its first `moves` moves, the start included. */
export function statesDuringPlay(rules: AnyGameRules, seed: string, config: unknown = {}, moves = 6): unknown[] {
  let t = 0;
  let state = rules.init(seed, rules.parseConfig(config));
  const out = [state];
  for (let n = 0; n < moves && !rules.isOver(state); n++) {
    t += 3000;
    state = rules.advance(state, t);
    const move = nextMove(rules, state, n, t, seed);
    if (!move) break;
    state = rules.reduce(state, rules.parseAction(move[0], move[1]) as never, t);
    out.push(state);
  }
  return out;
}

/**
 * Play a runtime until its rules end the game, `maxMoves` is reached (the player then ends it) or
 * no move is left. `wait` moves the test's clock on.
 */
export function autoplay(runtime: GameRuntime<unknown, unknown, never, unknown>, wait: (ms: number) => void, opts: { maxMoves?: number; stepMs?: number; seed?: string } = {}): number {
  const rules = runtime.rules as unknown as AnyGameRules;
  let n = 0;
  while (n < (opts.maxMoves ?? 60) && !runtime.getSnapshot().ended) {
    wait(opts.stepMs ?? 2500);
    runtime.tick();
    const snap = runtime.getSnapshot();
    if (snap.ended) break;
    const move = nextMove(rules, snap.state, n, snap.elapsedMs, opts.seed);
    if (!move) break;
    runtime.dispatch(move[0] as never, move[1] as never);
    n++;
  }
  wait(1000);
  runtime.finish('quit');
  return n;
}
