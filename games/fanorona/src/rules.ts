import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const FANORONA_GAME_ID = 'game_fanorona_001';

/**
 * Fanorona, the capturing game of Madagascar, against the computer.
 *
 * The board is 9 points across and 5 down, joined along every row and column, and along the
 * diagonals through every point whose column and row add up to an even number. Points are numbered
 * from the top left, row by row. Each side has 22 pieces: the computer fills the two top rows, you
 * fill the two bottom rows, and the middle row alternates with the centre point left empty.
 *
 * A turn moves one piece along a line to the next empty point. A move captures in one of two ways:
 *  - approach: the point just beyond where the piece lands, in the same direction, holds an
 *    opponent piece. That piece is taken, with every opponent piece straight behind it until a gap
 *    or one of your own;
 *  - withdrawal: the point just behind where the piece started, opposite to the move, holds an
 *    opponent piece. That piece and the unbroken line of opponent pieces behind it are taken.
 * When one move could do both, the mover picks which. Capturing is compulsory: a move that captures
 * nothing is only allowed when no move captures.
 *
 * After a capture the same piece may capture again, and again, as long as each step changes
 * direction and never lands on a point it has already visited this turn. Stopping is allowed at any
 * point. On the very first turn of the game only one capture may be made.
 *
 * A side with no pieces, or none that can move, loses. The game is a draw after 40 of your moves
 * with nothing taken by either side, or after 120 of your moves. The player always goes first.
 */

export type FanoronaLevel = 'easy' | 'medium' | 'hard';
export type FanoronaSide = 1 | -1;
export type FanoronaCell = -1 | 0 | 1;

export const FANO_COLS = 9;
export const FANO_ROWS = 5;
export const FANO_POINTS = FANO_COLS * FANO_ROWS;
export const FANO_PIECES = 22;

const DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
];

const strong = (p: number) => ((p % FANO_COLS) + Math.floor(p / FANO_COLS)) % 2 === 0;

/** The point one step from `p` in direction `d`, or -1 when there is no line that way. */
function step(p: number, d: number): number {
  const [dx, dy] = DIRS[d];
  if (dx !== 0 && dy !== 0 && !strong(p)) return -1;
  const x = (p % FANO_COLS) + dx;
  const y = Math.floor(p / FANO_COLS) + dy;
  return x < 0 || x >= FANO_COLS || y < 0 || y >= FANO_ROWS ? -1 : y * FANO_COLS + x;
}
const opposite = (d: number) => d ^ 1;
const STEP: number[][] = Array.from({ length: FANO_POINTS }, (_, p) => DIRS.map((_, d) => step(p, d)));

/** Where each point sits on the board, from 0 to 1 across and down (for the views). */
export const FANO_LAYOUT: ReadonlyArray<readonly [number, number]> = Array.from(
  { length: FANO_POINTS },
  (_, p) => [(p % FANO_COLS) / (FANO_COLS - 1), Math.floor(p / FANO_COLS) / (FANO_ROWS - 1)] as const
);

/** The lines drawn on the board: rows, columns and the diagonals, as segments between points. */
export const FANO_LINES: ReadonlyArray<readonly [number, number]> = [
  ...Array.from({ length: FANO_ROWS }, (_, r) => [r * FANO_COLS, r * FANO_COLS + FANO_COLS - 1] as const),
  ...Array.from({ length: FANO_COLS }, (_, c) => [c, (FANO_ROWS - 1) * FANO_COLS + c] as const),
  ...Array.from({ length: FANO_POINTS }, (_, p) => p)
    .filter(strong)
    .flatMap((p) => [STEP[p][4], STEP[p][6]].filter((q) => q >= 0).map((q) => [p, q] as const)),
];

export function fanoronaStartBoard(): FanoronaCell[] {
  const board: FanoronaCell[] = Array(FANO_POINTS).fill(0);
  for (let p = 0; p < 2 * FANO_COLS; p++) board[p] = -1;
  for (let p = 3 * FANO_COLS; p < FANO_POINTS; p++) board[p] = 1;
  const middle: FanoronaCell[] = [-1, 1, -1, 1, 0, -1, 1, -1, 1];
  middle.forEach((c, x) => (board[2 * FANO_COLS + x] = c));
  return board;
}

export interface FanoronaConfig {
  level: FanoronaLevel;
  /** Capturing is compulsory (on by default). */
  mustCapture: boolean;
  /** After a capture the same piece may carry on capturing (on by default). */
  captureRuns: boolean;
  /** The game's very first turn takes one capture only (on by default). */
  firstTurnSingle: boolean;
}

/** The rules switched on or off before the game; a missing one is on. */
export interface FanoronaRules {
  mustCapture?: boolean;
  captureRuns?: boolean;
}

/**
 * One step as tapped: [from, to], or [from, to, first] when the step could capture both by
 * approach and by withdrawal and `first` is the nearest piece of the line the mover chose.
 */
export type FanoronaPath = number[];

export interface FanoronaPlayed {
  by: 'you' | 'cpu';
  from: number;
  to: number;
  taken: number[];
  /** Your move number the step belongs to, so a turn's steps can be told apart. */
  turn: number;
}

export interface FanoronaChain {
  /** The point the capturing piece now stands on. */
  at: number;
  /** Direction of its last step. */
  dir: number;
  /** Points visited this turn, the start included. */
  visited: number[];
}

export interface FanoronaState {
  level: FanoronaLevel;
  /** The "must capture" switch picked before the game; read as on when missing. */
  mustCapture: boolean;
  /** The "capture runs" switch; read as on when missing. */
  captureRuns?: boolean;
  /** The "one capture on the first turn" switch; read as on when missing. */
  firstTurnSingle?: boolean;
  seed: string;
  board: FanoronaCell[];
  /** Your turns started so far. */
  moves: number;
  /** Steps made by either side, used for the computer's randomness. */
  plies: number;
  /** Pieces taken: [by you, by the computer]. */
  captured: [number, number];
  /** Your move number when anything was last taken. */
  lastCapture: number;
  /** Set while your piece is in the middle of a capturing run and may capture again. */
  chain: FanoronaChain | null;
  lastMoves: FanoronaPlayed[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  endReason?: 'no_pieces' | 'no_moves' | 'no_captures' | 'move_limit';
  elapsedMs: number;
}

export interface FanoronaResult {
  outcome: 'win' | 'loss' | 'draw';
  moves: number;
  captured: number;
  lost: number;
  level: FanoronaLevel;
}

export type FanoronaAction = RulesAction<'MOVE', { path: FanoronaPath }> | RulesAction<'STOP', Record<string, never>>;

const LOG_SIZE = 16;
/** Your moves before the game is a draw. */
export const FANO_MAX_MOVES = 120;
/** Your moves in a row with nothing taken by either side before the game is a draw. */
export const FANO_QUIET_MOVES = 40;
const LEVEL_MULTIPLIER: Record<FanoronaLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const DEPTH: Record<FanoronaLevel, number> = { easy: 1, medium: 2, hard: 3 };
const NODE_BUDGET: Record<FanoronaLevel, number> = { easy: 200, medium: 1200, hard: 4000 };
/** Chance in ten that the computer plays any move at all instead of its best one. */
const SLIP: Record<FanoronaLevel, number> = { easy: 4, medium: 1, hard: 0 };
const WIN_POINTS = 800;
const DRAW_POINTS = 250;
const SPEED_BONUS = 400;

// ---------------------------------------------------------------- Moves

/** The unbroken line of `enemy` pieces from `p` onwards in direction `d`. */
function run(board: readonly FanoronaCell[], p: number, d: number, enemy: FanoronaCell): number[] {
  const out: number[] = [];
  for (let q = p; q >= 0 && board[q] === enemy; q = STEP[q][d]) out.push(q);
  return out;
}

export interface FanoronaStep {
  path: FanoronaPath;
  dir: number;
  taken: number[];
}

/** Every step the piece on `from` can make, with what each takes. */
function stepsFrom(board: readonly FanoronaCell[], from: number, side: FanoronaSide, chain: FanoronaChain | null): FanoronaStep[] {
  const enemy = -side as FanoronaCell;
  const out: FanoronaStep[] = [];
  for (let d = 0; d < 8; d++) {
    const to = STEP[from][d];
    if (to < 0 || board[to] !== 0) continue;
    if (chain && (d === chain.dir || chain.visited.includes(to))) continue;
    const ahead = STEP[to][d];
    const behind = STEP[from][opposite(d)];
    const approach = ahead >= 0 ? run(board, ahead, d, enemy) : [];
    const withdraw = behind >= 0 ? run(board, behind, opposite(d), enemy) : [];
    if (approach.length && withdraw.length) {
      out.push({ path: [from, to, approach[0]], dir: d, taken: approach });
      out.push({ path: [from, to, withdraw[0]], dir: d, taken: withdraw });
    } else if (approach.length || withdraw.length) {
      out.push({ path: [from, to], dir: d, taken: approach.length ? approach : withdraw });
    } else if (!chain) {
      out.push({ path: [from, to], dir: d, taken: [] });
    }
  }
  return out;
}

/**
 * The steps `side` may make: captures when any capture exists, otherwise plain moves. With
 * `mustCapture` false (the switch turned off before the game) plain moves are open too.
 */
export function fanoronaSteps(board: readonly FanoronaCell[], side: FanoronaSide, chain: FanoronaChain | null = null, mustCapture = true): FanoronaStep[] {
  if (chain) return stepsFrom(board, chain.at, side, chain);
  const all: FanoronaStep[] = [];
  for (let p = 0; p < FANO_POINTS; p++) if (board[p] === side) all.push(...stepsFrom(board, p, side, null));
  if (!mustCapture) return all;
  const captures = all.filter((s) => s.taken.length > 0);
  return captures.length ? captures : all;
}

export function applyFanoronaStep(board: readonly FanoronaCell[], s: FanoronaStep): FanoronaCell[] {
  const next = board.slice();
  next[s.path[1]] = next[s.path[0]];
  next[s.path[0]] = 0;
  for (const q of s.taken) next[q] = 0;
  return next;
}

const count = (board: readonly FanoronaCell[], side: FanoronaSide) => board.reduce<number>((n, c) => (c === side ? n + 1 : n), 0);

// ---------------------------------------------------------------- Computer player

interface Turn {
  steps: FanoronaStep[];
  board: FanoronaCell[];
  taken: number;
}

/** Every whole turn `side` can play, stopping after any capture or carrying on. */
function turns(board: readonly FanoronaCell[], side: FanoronaSide, single: boolean, must = true, limit = 400): Turn[] {
  const out: Turn[] = [];
  const grow = (b: FanoronaCell[], steps: FanoronaStep[], taken: number, chain: FanoronaChain | null) => {
    for (const s of fanoronaSteps(b, side, chain, must)) {
      if (out.length >= limit) return;
      const nb = applyFanoronaStep(b, s);
      const t = { steps: [...steps, s], board: nb, taken: taken + s.taken.length };
      out.push(t);
      if (s.taken.length && !single) {
        const visited = chain ? [...chain.visited, s.path[1]] : [s.path[0], s.path[1]];
        grow(nb, t.steps, t.taken, { at: s.path[1], dir: s.dir, visited });
      }
    }
  };
  grow(board.slice(), [], 0, null);
  return out;
}

const WIN_VALUE = 100_000;

interface SearchCtx {
  nodes: number;
  budget: number;
  must: boolean;
  single: boolean;
}

/** The rules of a game in progress. */
export const fanoronaSwitches = (state: Pick<FanoronaState, 'mustCapture' | 'captureRuns'>): FanoronaRules => ({
  mustCapture: state.mustCapture !== false,
  captureRuns: state.captureRuns !== false,
});

/** True when a turn ends after this capture: runs switched off, or the game's first turn takes one capture only. */
const turnEndsAfterCapture = (state: FanoronaState, first: boolean) => state.captureRuns === false || (first && state.firstTurnSingle !== false);

function negamax(board: FanoronaCell[], side: FanoronaSide, depth: number, alpha: number, beta: number, ply: number, ctx: SearchCtx): number {
  ctx.nodes++;
  const mine = count(board, side);
  const theirs = count(board, -side as FanoronaSide);
  if (mine === 0) return -WIN_VALUE + ply;
  if (depth <= 0 || ctx.nodes >= ctx.budget) return (mine - theirs) * 10;
  const options = turns(board, side, ctx.single, ctx.must);
  if (options.length === 0) return -WIN_VALUE + ply;
  options.sort((a, b) => b.taken - a.taken);
  let value = -Infinity;
  for (const t of options) {
    const v = -negamax(t.board, -side as FanoronaSide, depth - 1, -beta, -alpha, ply + 1, ctx);
    if (v > value) value = v;
    if (value > alpha) alpha = value;
    if (alpha >= beta) break;
  }
  return value;
}

/** The computer's whole turn as a list of steps. Deterministic for a seed and ply, so the server's replay matches. */
export function chooseFanoronaTurn(board: FanoronaCell[], level: FanoronaLevel, seed: string, plies: number, rules: FanoronaRules = {}): FanoronaStep[] {
  const rng = createRng(`${seed}|${plies}`).fork('fanorona-cpu');
  const must = rules.mustCapture !== false;
  const single = rules.captureRuns === false;
  const options = rng.shuffle(turns(board, -1, single, must));
  if (options.length <= 1) return options[0]?.steps ?? [];
  if (rng.int(10) < SLIP[level]) return options[0].steps;
  const ctx: SearchCtx = { nodes: 0, budget: NODE_BUDGET[level], must, single };
  options.sort((a, b) => b.taken - a.taken);
  let best = options[0];
  let bestValue = -Infinity;
  for (const t of options) {
    const value = -negamax(t.board, 1, DEPTH[level] - 1, -Infinity, -bestValue, 1, ctx);
    if (value > bestValue) {
      bestValue = value;
      best = t;
    }
  }
  return best.steps;
}

// ---------------------------------------------------------------- Game

const sameStep = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((p, i) => b[i] === p);

function logStep(state: FanoronaState, s: FanoronaStep, by: 'you' | 'cpu'): FanoronaState {
  const taken = s.taken.length;
  return {
    ...state,
    board: applyFanoronaStep(state.board, s),
    plies: state.plies + 1,
    captured: by === 'you' ? [state.captured[0] + taken, state.captured[1]] : [state.captured[0], state.captured[1] + taken],
    lastCapture: taken ? state.moves : state.lastCapture,
    lastMoves: [...state.lastMoves, { by, from: s.path[0], to: s.path[1], taken: s.taken, turn: state.moves }].slice(-LOG_SIZE),
  };
}

/** Your turn is over: the computer plays its whole turn, then the game checks for an end. */
function endTurn(state: FanoronaState): FanoronaState {
  let next: FanoronaState = { ...state, chain: null };
  if (count(next.board, -1) === 0) return { ...next, over: true, outcome: 'win', endReason: 'no_pieces' };
  const reply = chooseFanoronaTurn(next.board, next.level, next.seed, next.plies, fanoronaSwitches(next));
  if (reply.length === 0) return { ...next, over: true, outcome: 'win', endReason: 'no_moves' };
  for (const s of reply) next = logStep(next, s, 'cpu');
  if (count(next.board, 1) === 0) return { ...next, over: true, outcome: 'loss', endReason: 'no_pieces' };
  if (fanoronaSteps(next.board, 1).length === 0) return { ...next, over: true, outcome: 'loss', endReason: 'no_moves' };
  if (next.moves - next.lastCapture >= FANO_QUIET_MOVES) return { ...next, over: true, outcome: 'draw', endReason: 'no_captures' };
  if (next.moves >= FANO_MAX_MOVES) return { ...next, over: true, outcome: 'draw', endReason: 'move_limit' };
  return next;
}

export const fanoronaRules: GameRules<FanoronaConfig, FanoronaState, FanoronaAction, FanoronaResult> = {
  gameId: FANORONA_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('mustCapture', 'Must capture'), ruleSwitch('captureRuns', 'Keep capturing after a capture'), ruleSwitch('firstTurnSingle', 'One capture on the first turn')],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), mustCapture: readBool(config, 'mustCapture', true),
      captureRuns: readBool(config, 'captureRuns', true),
      firstTurnSingle: readBool(config, 'firstTurnSingle', true),
    };
  },

  init(seed, config) {
    return {
      level: config.level,
      mustCapture: config.mustCapture,
      captureRuns: config.captureRuns,
      firstTurnSingle: config.firstTurnSingle,
      seed,
      board: fanoronaStartBoard(),
      moves: 0,
      plies: 0,
      captured: [0, 0],
      lastCapture: 0,
      chain: null,
      lastMoves: [],
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if (type === 'STOP') return { type: 'STOP', payload: {} as Record<string, never> };
    if (type !== 'MOVE' || !isRecord(payload) || !Array.isArray(payload.path)) return null;
    const path = payload.path;
    if (path.length < 2 || path.length > 3 || !path.every((p) => isNonNegativeInt(p) && p < FANO_POINTS)) return null;
    return { type: 'MOVE', payload: { path: path as number[] } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    if (state.over) return state;
    if (action.type === 'STOP') return state.chain ? endTurn(state) : state;
    const s = fanoronaSteps(state.board, 1, state.chain, state.mustCapture !== false).find((x) => sameStep(x.path, action.payload.path));
    if (!s) return state;
    const starting = !state.chain;
    let next = logStep(starting ? { ...state, moves: state.moves + 1 } : state, s, 'you');
    if (s.taken.length === 0 || turnEndsAfterCapture(state, next.moves === 1)) return endTurn(next);
    const chain: FanoronaChain = {
      at: s.path[1],
      dir: s.dir,
      visited: state.chain ? [...state.chain.visited, s.path[1]] : [s.path[0], s.path[1]],
    };
    if (count(next.board, -1) > 0 && fanoronaSteps(next.board, 1, chain).length > 0) return { ...next, chain };
    next = { ...next, chain };
    return endTurn(next);
  },

  isOver: (state) => state.over,

  score: (state) => {
    if (!state.over) return 0;
    const points =
      state.outcome === 'win'
        ? WIN_POINTS + Math.max(0, SPEED_BONUS - 5 * state.moves) + 10 * count(state.board, 1)
        : state.outcome === 'draw'
          ? DRAW_POINTS + 5 * state.captured[0]
          : 5 * state.captured[0];
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, Math.max(state.moves / FANO_MAX_MOVES, (state.captured[0] + state.captured[1]) / (2 * FANO_PIECES)))),

  achievements: [
    { id: 'fanorona_first_win', name: 'First win', description: 'Win a game', earned: (r) => r.outcome === 'win' },
    { id: 'fanorona_hard_win', name: 'Master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'fanorona_flawless', name: 'Flawless', description: 'Win without losing a piece', earned: (r) => r.outcome === 'win' && r.lost === 0 },
  ],

  result: (state) => ({ outcome: state.outcome ?? 'draw', moves: state.moves, captured: state.captured[0], lost: state.captured[1], level: state.level }),

  limits: {
    maxActions: 600,
    maxDurationMs: () => 45 * 60 * 1000,
    minActionIntervalMs: 200,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  // Nothing is hidden, but the seed would let a battle opponent predict the computer, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      if (state.over) return null;
      if (action.type === 'STOP') return state.chain ? { state: endVersusTurn(state), turnOver: true } : null;
      const s = fanoronaSteps(state.board, 1, state.chain, state.mustCapture !== false).find((x) => sameStep(x.path, action.payload.path));
      if (!s) return null;
      // The game's very first move takes one capture only.
      const first = state.plies === 0;
      const next = logStep(state.chain ? state : { ...state, moves: state.moves + 1 }, s, 'you');
      if (s.taken.length === 0 || turnEndsAfterCapture(state, first)) return { state: endVersusTurn(next), turnOver: true };
      const chain: FanoronaChain = {
        at: s.path[1],
        dir: s.dir,
        visited: state.chain ? [...state.chain.visited, s.path[1]] : [s.path[0], s.path[1]],
      };
      if (count(next.board, -1) > 0 && fanoronaSteps(next.board, 1, chain).length > 0) return { state: { ...next, chain }, turnOver: false };
      return { state: endVersusTurn(next), turnOver: true };
    },
    flip: flipFanorona,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/**
 * Two people: a turn ends and the game checks for an end. Turns of both players count here, so
 * the quiet-play and length limits are twice the solo ones (which count only your turns).
 */
function endVersusTurn(state: FanoronaState): FanoronaState {
  const next: FanoronaState = { ...state, chain: null };
  if (count(next.board, -1) === 0) return { ...next, over: true, outcome: 'win', endReason: 'no_pieces' };
  if (fanoronaSteps(next.board, -1).length === 0) return { ...next, over: true, outcome: 'win', endReason: 'no_moves' };
  if (next.moves - next.lastCapture >= FANO_QUIET_MOVES * 2) return { ...next, over: true, outcome: 'draw', endReason: 'no_captures' };
  if (next.moves >= FANO_MAX_MOVES * 2) return { ...next, over: true, outcome: 'draw', endReason: 'move_limit' };
  return next;
}

/** The board turned half round for the other player: points rotate, colours and step directions swap. */
export function flipFanorona(state: FanoronaState): FanoronaState {
  const pt = (p: number) => FANO_POINTS - 1 - p;
  return {
    ...state,
    board: state.board.map((_, p) => (state.board[pt(p)] === 0 ? 0 : -state.board[pt(p)])) as FanoronaCell[],
    captured: [state.captured[1], state.captured[0]],
    chain: state.chain && { at: pt(state.chain.at), dir: opposite(state.chain.dir), visited: state.chain.visited.map(pt) },
    lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by), from: pt(m.from), to: pt(m.to), taken: m.taken.map(pt) })),
    outcome: flipOutcome(state.outcome),
  };
}

/** The steps you may tap now (empty when the game is over). */
export function fanoronaPlayerMoves(state: FanoronaState): FanoronaPath[] {
  return state.over ? [] : fanoronaSteps(state.board, 1, state.chain, state.mustCapture !== false).map((s) => s.path);
}
