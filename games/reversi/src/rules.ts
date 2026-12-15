import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const REVERSI_GAME_ID = 'game_reversi_001';

/**
 * Reversi on an 8 by 8 board, squares numbered row by row from the top left (square = row * 8 +
 * col). Each game starts with two discs of each colour crossed in the middle. You play dark and go
 * first; the computer plays light. A move puts a disc on an empty square so that it closes off one
 * or more straight lines (across, down or diagonal) of the other side's discs with another of your
 * own; every disc so closed off turns over to your colour. A side with no such move passes; when
 * neither side can move the game ends, and the side with more discs wins.
 *
 * With the "anti" switch on, the side with fewer discs at the end wins instead.
 */

export type ReversiLevel = 'easy' | 'medium' | 'hard';
export type ReversiCell = -1 | 0 | 1;

export const REVERSI_SIZE = 8;
export const REVERSI_CELLS = 64;
const N = REVERSI_SIZE;

export interface ReversiConfig {
  level: ReversiLevel;
  /** Fewest discs wins. Off by default. */
  anti: boolean;
}

export interface ReversiPlayed {
  /** The square played, or -1 for a pass. */
  cell: number;
  /** The discs it turned over. */
  flipped: number[];
  by: 'you' | 'cpu';
}

export interface ReversiState {
  level: ReversiLevel;
  anti: boolean;
  seed: string;
  board: ReversiCell[];
  /** Your discs played. */
  moves: number;
  /** Discs played by both sides. */
  plies: number;
  /** Turns taken by both sides, passes included (lastMoves keeps the latest of them). */
  turns: number;
  lastMoves: ReversiPlayed[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  elapsedMs: number;
}

export interface ReversiResult {
  outcome: 'win' | 'loss' | 'draw';
  /** Your discs at the end, and the computer's. */
  discs: number;
  cpuDiscs: number;
  /** Corners you hold at the end. */
  corners: number;
  moves: number;
  level: ReversiLevel;
  anti: boolean;
}

export type ReversiAction = RulesAction<'MOVE', { cell: number }>;

const LEVEL_MULTIPLIER: Record<ReversiLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const WIN_POINTS = 500;
const DRAW_POINTS = 250;
/** Each disc of winning margin adds this much. */
const MARGIN_POINTS = 8;

// ---------------------------------------------------------------- Board

const STEPS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];
/** For each square and direction, the squares in order out to the edge. */
const RAYS: number[][][] = Array.from({ length: N * N }, (_, p) =>
  STEPS.map(([dr, dc]) => {
    const out: number[] = [];
    for (let r = Math.floor(p / N) + dr, c = (p % N) + dc; r >= 0 && r < N && c >= 0 && c < N; r += dr, c += dc) out.push(r * N + c);
    return out;
  }).filter((ray) => ray.length > 1)
);

export const REVERSI_CORNERS = [0, 7, 56, 63];

/** The starting board: two discs of each colour crossed in the middle (dark on e4 and d5). */
export function reversiStart(): ReversiCell[] {
  const b = Array(REVERSI_CELLS).fill(0) as ReversiCell[];
  b[3 * N + 3] = -1;
  b[4 * N + 4] = -1;
  b[3 * N + 4] = 1;
  b[4 * N + 3] = 1;
  return b;
}

/** The discs `side` would turn over by playing `cell` (empty when the move isn't legal). */
export function reversiFlips(board: ArrayLike<number>, cell: number, side: number): number[] {
  if (board[cell] !== 0) return [];
  const out: number[] = [];
  for (const ray of RAYS[cell]) {
    let k = 0;
    while (k < ray.length && board[ray[k]] === -side) k++;
    if (k > 0 && k < ray.length && board[ray[k]] === side) for (let j = 0; j < k; j++) out.push(ray[j]);
  }
  return out;
}

function canFlip(board: ArrayLike<number>, cell: number, side: number): boolean {
  if (board[cell] !== 0) return false;
  for (const ray of RAYS[cell]) {
    if (board[ray[0]] !== -side) continue;
    let k = 1;
    while (k < ray.length && board[ray[k]] === -side) k++;
    if (k < ray.length && board[ray[k]] === side) return true;
  }
  return false;
}

/** Squares where `side` may play. */
export function reversiMoves(board: ArrayLike<number>, side: number): number[] {
  const out: number[] = [];
  for (let p = 0; p < REVERSI_CELLS; p++) if (canFlip(board, p, side)) out.push(p);
  return out;
}

/** Discs of each side: [yours, the computer's]. */
export function reversiCount(board: ArrayLike<number>): [number, number] {
  let a = 0;
  let b = 0;
  for (let p = 0; p < REVERSI_CELLS; p++) {
    if (board[p] === 1) a++;
    else if (board[p] === -1) b++;
  }
  return [a, b];
}

// ---------------------------------------------------------------- Computer player

/**
 * How good each square is to hold: corners best, the squares next to an empty corner worst (they
 * hand it over), edges good, the middle plain.
 */
// prettier-ignore
const SQUARE_WORTH = [
  100, -25, 10, 5, 5, 10, -25, 100,
  -25, -45, -2, -2, -2, -2, -45, -25,
  10, -2, 2, 1, 1, 2, -2, 10,
  5, -2, 1, 0, 0, 1, -2, 5,
  5, -2, 1, 0, 0, 1, -2, 5,
  10, -2, 2, 1, 1, 2, -2, 10,
  -25, -45, -2, -2, -2, -2, -45, -25,
  100, -25, 10, 5, 5, 10, -25, 100,
];
/** The squares next to each corner, which stop being bad once the corner is taken. */
const CORNER_NEIGHBOURS: Array<[number, number[]]> = [
  [0, [1, 8, 9]],
  [7, [6, 15, 14]],
  [56, [57, 48, 49]],
  [63, [62, 55, 54]],
];

const WIN_VALUE = 1_000_000;

interface Ctx {
  anti: boolean;
  nodes: number;
  budget: number;
  aborted: boolean;
  /** How much the computer cares about where discs sit and about having moves (easy cares less). */
  craft: number;
}

/** The position for `side`, who is to move. */
function evaluate(b: Int8Array, side: number, ctx: Ctx): number {
  let empty = 0;
  let place = 0;
  let discs = 0;
  for (let p = 0; p < REVERSI_CELLS; p++) {
    const v = b[p];
    if (v === 0) {
      empty++;
      continue;
    }
    discs += v === side ? 1 : -1;
    place += v === side ? SQUARE_WORTH[p] : -SQUARE_WORTH[p];
  }
  // Next to a corner that's already taken, a square is no longer a danger.
  for (const [corner, near] of CORNER_NEIGHBOURS) {
    if (b[corner] === 0) continue;
    for (const q of near) if (b[q] !== 0) place -= (b[q] === side ? 1 : -1) * SQUARE_WORTH[q] * 0.8;
  }
  const mine = reversiMoves(b, side).length;
  const theirs = reversiMoves(b, -side).length;
  const mobility = (100 * (mine - theirs)) / (mine + theirs + 2);
  const late = empty < 16;
  if (ctx.anti) {
    // Fewer discs is the goal; corners and edges fix discs in place, so they hurt.
    return ctx.craft * (mobility * 1.2 - place * 0.5) - discs * (late ? 6 : 1.5);
  }
  return ctx.craft * (place + mobility * (late ? 0.6 : 1.4)) + discs * (late ? 4 : -0.5);
}

/** The final result for `side` once neither side can move: quicker wins and bigger margins first. */
function finalValue(b: Int8Array, side: number, ctx: Ctx, ply: number): number {
  let d = 0;
  for (let p = 0; p < REVERSI_CELLS; p++) d += b[p] === side ? 1 : b[p] === 0 ? 0 : -1;
  if (ctx.anti) d = -d;
  return d > 0 ? WIN_VALUE + 100 * d - ply : d < 0 ? -WIN_VALUE + 100 * d + ply : 0;
}

/** Play `cell` for `side`; returns the discs turned over. */
function play(b: Int8Array, cell: number, side: number): number[] {
  const flips = reversiFlips(b, cell, side);
  b[cell] = side;
  for (const q of flips) b[q] = side;
  return flips;
}
function unplay(b: Int8Array, cell: number, side: number, flips: number[]) {
  b[cell] = 0;
  for (const q of flips) b[q] = -side;
}

/** Moves in a sensible order: good squares first (corners, then edges), bad ones last. */
function ordered(b: Int8Array, side: number, anti: boolean): number[] {
  const moves = reversiMoves(b, side);
  const w = (p: number) => (anti ? -SQUARE_WORTH[p] : SQUARE_WORTH[p]);
  return moves.sort((x, y) => w(y) - w(x) || x - y);
}

function negamax(b: Int8Array, side: number, depth: number, alpha: number, beta: number, ply: number, passed: boolean, ctx: Ctx): number {
  if (++ctx.nodes > ctx.budget) {
    ctx.aborted = true;
    return 0;
  }
  const moves = ordered(b, side, ctx.anti);
  if (!moves.length) {
    if (passed) return finalValue(b, side, ctx, ply);
    return -negamax(b, -side, depth, -beta, -alpha, ply + 1, true, ctx);
  }
  if (depth <= 0) return evaluate(b, side, ctx);
  let best = -Infinity;
  for (const m of moves) {
    const flips = play(b, m, side);
    const v = -negamax(b, -side, depth - 1, -beta, -alpha, ply + 1, false, ctx);
    unplay(b, m, side, flips);
    if (ctx.aborted) return 0;
    if (v > best) best = v;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/** Search depth (plies) by level; hard deepens until its node budget runs out. */
const DEPTH: Record<ReversiLevel, number> = { easy: 1, medium: 3, hard: 60 };
const NODE_BUDGET: Record<ReversiLevel, number> = { easy: 400, medium: 4_000, hard: 9_000 };
/** Anti games read further: their positions are cheaper to judge and harder to get right. */
const ANTI_BUDGET = 1.6;
/** Chance in ten that the computer plays any legal move instead of its best one. */
const SLIP: Record<ReversiLevel, number> = { easy: 4, medium: 1, hard: 0 };
const CRAFT: Record<ReversiLevel, number> = { easy: 0.25, medium: 1, hard: 1 };

/** The computer's move (as side -1), or -1 when it must pass. Deterministic for a seed and ply. */
export function chooseReversiMove(board: readonly ReversiCell[], level: ReversiLevel, seed: string, plies: number, anti = false): number {
  const b = Int8Array.from(board);
  let moves = ordered(b, -1, anti);
  if (moves.length <= 1) return moves.length ? moves[0] : -1;
  const rng = createRng(`${seed}|${plies}`).fork('reversi-cpu');
  if (rng.int(10) < SLIP[level]) return rng.pick(moves);
  // Break ties differently from game to game, keeping the good-squares-first order.
  moves = moves.map((m, i) => ({ m, k: i * 4 + rng.int(3) })).sort((x, y) => x.k - y.k).map((x) => x.m);
  const ctx: Ctx = { anti, nodes: 0, budget: NODE_BUDGET[level] * (anti && level === 'hard' ? ANTI_BUDGET : 1), aborted: false, craft: CRAFT[level] };
  const empty = board.filter((c) => c === 0).length;
  let best = moves[0];
  for (let depth = 1; depth <= DEPTH[level]; depth++) {
    let bestHere = moves[0];
    let bestValue = -Infinity;
    for (const m of moves) {
      const flips = play(b, m, -1);
      const v = -negamax(b, 1, depth - 1, -Infinity, -bestValue, 1, false, ctx);
      unplay(b, m, -1, flips);
      if (ctx.aborted) break;
      if (v > bestValue) {
        bestValue = v;
        bestHere = m;
      }
    }
    if (ctx.aborted) break;
    best = bestHere;
    moves = [best, ...moves.filter((m) => m !== best)];
    // The search has seen to the end of the game.
    if (depth >= empty || Math.abs(bestValue) > WIN_VALUE / 2) break;
  }
  return best;
}

// ---------------------------------------------------------------- Game

function place(state: ReversiState, side: 1 | -1, cell: number): ReversiState {
  const board = state.board.slice() as ReversiCell[];
  const flipped = reversiFlips(board, cell, side);
  board[cell] = side;
  for (const q of flipped) board[q] = side;
  const by = side === 1 ? ('you' as const) : ('cpu' as const);
  return { ...state, board, plies: state.plies + 1, moves: state.moves + (side === 1 ? 1 : 0), turns: state.turns + 1, lastMoves: [...state.lastMoves, { cell, flipped, by }].slice(-8) };
}

const pass = (state: ReversiState, by: 'you' | 'cpu'): ReversiState => ({ ...state, turns: state.turns + 1, lastMoves: [...state.lastMoves, { cell: -1, flipped: [], by }].slice(-8) });

/** Ends the game when neither side can move. */
function settle(state: ReversiState): ReversiState {
  if (reversiMoves(state.board, 1).length || reversiMoves(state.board, -1).length) return state;
  const [mine, theirs] = reversiCount(state.board);
  const diff = state.anti ? theirs - mine : mine - theirs;
  return { ...state, over: true, outcome: diff > 0 ? 'win' : diff < 0 ? 'loss' : 'draw' };
}

const legal = (state: ReversiState, cell: number) => !state.over && canFlip(state.board, cell, 1);

export const reversiRules: GameRules<ReversiConfig, ReversiState, ReversiAction, ReversiResult> = {
  gameId: REVERSI_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('anti', 'Anti: fewest discs wins', false)],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), anti: readBool(config, 'anti', false) };
  },

  init(seed, config) {
    return { level: config.level, anti: config.anti, seed, board: reversiStart(), moves: 0, plies: 0, turns: 0, lastMoves: [], over: false, elapsedMs: 0 };
  },

  parseAction(type, payload) {
    if (type !== 'MOVE' || !isRecord(payload) || !isNonNegativeInt(payload.cell) || payload.cell >= REVERSI_CELLS) return null;
    return { type: 'MOVE', payload: { cell: payload.cell } };
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    if (!legal(state, action.payload.cell)) return state;
    let next = settle(place(state, 1, action.payload.cell));
    // The computer answers, and keeps playing while you have no move.
    while (!next.over) {
      const cpu = chooseReversiMove(next.board, next.level, next.seed, next.plies, next.anti);
      next = cpu < 0 ? pass(next, 'cpu') : settle(place(next, -1, cpu));
      if (next.over || reversiMoves(next.board, 1).length) break;
      next = pass(next, 'you');
    }
    return next;
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    const [mine, theirs] = reversiCount(state.board);
    const margin = Math.abs(mine - theirs);
    const points = state.outcome === 'win' ? WIN_POINTS + MARGIN_POINTS * margin : state.outcome === 'draw' ? DRAW_POINTS : Math.min(150, 4 * (state.anti ? theirs : mine));
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress(state) {
    if (state.over) return 1;
    const [a, b] = reversiCount(state.board);
    return Math.min(0.95, (a + b - 4) / 60);
  },

  achievements: [
    { id: 'rev_first_win', name: 'Tables turned', description: 'Win a game', earned: (r) => r.outcome === 'win' },
    { id: 'rev_hard_win', name: 'Flip master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'rev_corners', name: 'Four corners', description: 'Win holding all four corners', earned: (r) => r.outcome === 'win' && r.corners === 4 },
    { id: 'rev_anti_win', name: 'Less is more', description: 'Win an anti game', earned: (r) => r.outcome === 'win' && r.anti },
  ],

  result(state) {
    const [discs, cpuDiscs] = reversiCount(state.board);
    return { outcome: state.outcome ?? 'draw', discs, cpuDiscs, corners: REVERSI_CORNERS.filter((p) => state.board[p] === 1).length, moves: state.moves, level: state.level, anti: state.anti };
  },

  limits: { maxActions: 70, maxDurationMs: () => 40 * 60 * 1000, minActionIntervalMs: 200, allowPause: true },

  race: { ranking: 'score_then_time' },

  // Nothing is hidden, but the seed would let a battle opponent predict the computer, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      if (!legal(state, action.payload.cell)) return null;
      const next = settle(place(state, 1, action.payload.cell));
      if (next.over) return { state: next, turnOver: true };
      // The other side has no move: they pass and you play again.
      if (!reversiMoves(next.board, -1).length) return { state: pass(next, 'cpu'), turnOver: false };
      return { state: next, turnOver: true };
    },
    flip: flipReversi,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** The game from the other player's side: the colours swap. */
export function flipReversi(state: ReversiState): ReversiState {
  return {
    ...state,
    board: state.board.map((c) => (c === 0 ? 0 : -c)) as ReversiCell[],
    lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by) })),
    outcome: flipOutcome(state.outcome),
  };
}

/** Squares you may play now (empty once the game is over). */
export function reversiPlayerMoves(state: ReversiState): number[] {
  return state.over ? [] : reversiMoves(state.board, 1);
}
