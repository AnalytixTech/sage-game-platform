import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const DARA_GAME_ID = 'game_dara_001';

/**
 * Dara, the three-in-a-row capture game of the Dakarkari people of north-west Nigeria and Niger.
 *
 * The board is 5 rows of 6 points, numbered row by row from the top left (point = row * 6 + col).
 * Each side has 12 pieces. First the pieces are placed one at a time on empty points; a piece may
 * not be placed where it makes three or more in a row. Then a turn moves one piece one step up,
 * down, left or right to an empty point. A move that makes exactly three of your pieces in a row
 * (across or down, not diagonally) takes any one of the opponent's pieces. A row of four or more
 * takes nothing. A side left with fewer than three pieces, or with no move, loses. The player
 * always goes first.
 */

export type DaraLevel = 'easy' | 'medium' | 'hard';
export type DaraSide = 1 | -1;
export type DaraCell = -1 | 0 | 1;

export const DARA_ROWS = 5;
export const DARA_COLS = 6;
export const DARA_POINTS = DARA_ROWS * DARA_COLS;
export const DARA_PIECES = 12;

/** Where each point sits on the board, from 0 to 1 across and down (for the views). */
export const DARA_LAYOUT: ReadonlyArray<readonly [number, number]> = Array.from(
  { length: DARA_POINTS },
  (_, p) => [(p % DARA_COLS) / (DARA_COLS - 1), Math.floor(p / DARA_COLS) / (DARA_ROWS - 1)] as const
);
/** The lines drawn on the board: each row and each column, end to end. */
export const DARA_LINES: ReadonlyArray<readonly [number, number]> = [
  ...Array.from({ length: DARA_ROWS }, (_, r) => [r * DARA_COLS, r * DARA_COLS + DARA_COLS - 1] as const),
  ...Array.from({ length: DARA_COLS }, (_, c) => [c, (DARA_ROWS - 1) * DARA_COLS + c] as const),
];

const NEIGHBOURS: number[][] = Array.from({ length: DARA_POINTS }, (_, p) => {
  const r = Math.floor(p / DARA_COLS);
  const c = p % DARA_COLS;
  const out: number[] = [];
  if (r > 0) out.push(p - DARA_COLS);
  if (r < DARA_ROWS - 1) out.push(p + DARA_COLS);
  if (c > 0) out.push(p - 1);
  if (c < DARA_COLS - 1) out.push(p + 1);
  return out;
});

export interface DaraConfig {
  level: DaraLevel;
  /** Placed pieces may make rows of three (which take nothing). Off by default: such placements are not allowed. */
  placeRows: boolean;
  /** A move may make a row of four or more (which takes nothing). On by default. */
  rowsOfFour: boolean;
}

/** The rules switched on or off before the game: `placeRows` is off and `rowsOfFour` on when missing. */
export interface DaraRules {
  placeRows?: boolean;
  rowsOfFour?: boolean;
}

/** A move as tapped: [point] to place, [from, to] to move, [from, to, taken] when the move takes a piece. */
export type DaraPath = number[];

export interface DaraPlayed {
  path: DaraPath;
  by: 'you' | 'cpu';
}

export interface DaraState {
  level: DaraLevel;
  /** The "rows of three while placing" switch picked before the game; read as off when missing. */
  placeRows: boolean;
  /** The "rows of four allowed" switch; read as on when missing. */
  rowsOfFour?: boolean;
  seed: string;
  board: DaraCell[];
  /** Pieces each side has placed so far: [you, computer]. */
  placed: [number, number];
  /** Pieces each side has taken: [you, computer]. */
  captured: [number, number];
  /** Your moves (placements included). */
  moves: number;
  plies: number;
  /** Positions seen since placing finished, with you to move: a third repeat is a draw. */
  seen: string[];
  lastMoves: DaraPlayed[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  endReason?: 'too_few_pieces' | 'no_moves' | 'repetition' | 'move_limit';
  /** The row of three made by the latest move, when it took a piece. */
  line?: number[];
  elapsedMs: number;
}

export interface DaraResult {
  outcome: 'win' | 'loss' | 'draw';
  moves: number;
  captured: number;
  lost: number;
  level: DaraLevel;
}

export type DaraAction = RulesAction<'MOVE', { path: DaraPath }>;

const LOG_SIZE = 6;
/** Your moves (placements included) before a game is called a draw. */
export const DARA_MAX_MOVES = 120;
const LEVEL_MULTIPLIER: Record<DaraLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
/** Plies the computer looks ahead, and the most positions it looks at for one move. */
const DEPTH: Record<DaraLevel, number> = { easy: 1, medium: 2, hard: 3 };
const NODE_BUDGET: Record<DaraLevel, number> = { easy: 400, medium: 2500, hard: 6000 };
/** Chance in ten that the computer plays any move at all instead of its best one. */
const SLIP: Record<DaraLevel, number> = { easy: 4, medium: 1, hard: 0 };
const WIN_POINTS = 800;
const DRAW_POINTS = 250;
/** A quick win scores up to this much more: 5 less for each of your moves. */
const SPEED_BONUS = 400;

// ---------------------------------------------------------------- Lines and moves

/** Length of the run of `side` through `p` along one axis (step 1 across, step DARA_COLS down). */
function run(board: readonly DaraCell[], p: number, side: DaraSide, across: boolean): number[] {
  const out = [p];
  const r = Math.floor(p / DARA_COLS);
  const c = p % DARA_COLS;
  if (across) {
    for (let x = c - 1; x >= 0 && board[r * DARA_COLS + x] === side; x--) out.unshift(r * DARA_COLS + x);
    for (let x = c + 1; x < DARA_COLS && board[r * DARA_COLS + x] === side; x++) out.push(r * DARA_COLS + x);
  } else {
    for (let y = r - 1; y >= 0 && board[y * DARA_COLS + c] === side; y--) out.unshift(y * DARA_COLS + c);
    for (let y = r + 1; y < DARA_ROWS && board[y * DARA_COLS + c] === side; y++) out.push(y * DARA_COLS + c);
  }
  return out;
}

/** The row of exactly three that a piece of `side` at `p` makes, if any (the board already has it there). */
export function daraLineAt(board: readonly DaraCell[], p: number, side: DaraSide): number[] | undefined {
  const across = run(board, p, side, true);
  if (across.length === 3) return across;
  const down = run(board, p, side, false);
  return down.length === 3 ? down : undefined;
}

/** True when a piece of `side` at `p` would be in a row of three or more (the board already has it there). */
function longRun(board: readonly DaraCell[], p: number, side: DaraSide): boolean {
  return run(board, p, side, true).length >= 3 || run(board, p, side, false).length >= 3;
}

/** True when a piece of `side` at `p` would be in a row of four or more (the board already has it there). */
function tooLong(board: readonly DaraCell[], p: number, side: DaraSide): boolean {
  return run(board, p, side, true).length >= 4 || run(board, p, side, false).length >= 4;
}

/** The rules of a game in progress. */
export const daraSwitches = (state: Pick<DaraState, 'placeRows' | 'rowsOfFour'>): DaraRules => ({ placeRows: state.placeRows === true, rowsOfFour: state.rowsOfFour !== false });

const placing = (placed: readonly number[], side: DaraSide) => placed[side === 1 ? 0 : 1] < DARA_PIECES;

/** Every legal move for `side`, as tap paths, under the rules switched on or off before the game. */
export function daraMoves(board: readonly DaraCell[], placed: readonly number[], side: DaraSide, rules: DaraRules = {}): DaraPath[] {
  const out: DaraPath[] = [];
  const work = board.slice() as DaraCell[];
  const fours = rules.rowsOfFour !== false;
  if (placing(placed, side)) {
    // With "rows of three while placing" switched on, any empty point will do (a row made now takes nothing),
    // except one that makes a row of four when those are switched off.
    if (rules.placeRows) {
      const any: DaraPath[] = [];
      for (let p = 0; p < DARA_POINTS; p++) {
        if (board[p] !== 0) continue;
        any.push([p]);
        work[p] = side;
        if (fours || !tooLong(work, p, side)) out.push([p]);
        work[p] = 0;
      }
      return out.length ? out : any;
    }
    const any: DaraPath[] = [];
    for (let p = 0; p < DARA_POINTS; p++) {
      if (board[p] !== 0) continue;
      any.push([p]);
      work[p] = side;
      if (!longRun(work, p, side)) out.push([p]);
      work[p] = 0;
    }
    // When every empty point would make a row, any empty point will do (it takes nothing).
    return out.length ? out : any;
  }
  const victims: number[] = [];
  for (let p = 0; p < DARA_POINTS; p++) if (board[p] === -side) victims.push(p);
  for (let from = 0; from < DARA_POINTS; from++) {
    if (board[from] !== side) continue;
    work[from] = 0;
    for (const to of NEIGHBOURS[from]) {
      if (board[to] !== 0) continue;
      work[to] = side;
      if (!fours && tooLong(work, to, side)) {
        work[to] = 0;
        continue;
      }
      if (daraLineAt(work, to, side)) for (const v of victims) out.push([from, to, v]);
      else out.push([from, to]);
      work[to] = 0;
    }
    work[from] = side;
  }
  return out;
}

export function applyDaraMove(board: readonly DaraCell[], path: DaraPath, side: DaraSide): DaraCell[] {
  const next = board.slice() as DaraCell[];
  if (path.length === 1) next[path[0]] = side;
  else {
    next[path[0]] = 0;
    next[path[1]] = side;
    if (path.length === 3) next[path[2]] = 0;
  }
  return next;
}

/** Pieces a side has, on the board and still to place. */
const strength = (board: readonly DaraCell[], placed: readonly number[], side: DaraSide) =>
  board.reduce<number>((n, c) => n + (c === side ? 1 : 0), 0) + DARA_PIECES - placed[side === 1 ? 0 : 1];

const samePath = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((p, i) => p === b[i]);
const nextPlaced = (placed: [number, number], path: DaraPath, side: DaraSide): [number, number] =>
  path.length === 1 ? (side === 1 ? [placed[0] + 1, placed[1]] : [placed[0], placed[1] + 1]) : placed;

// ---------------------------------------------------------------- Computer player

const WIN_VALUE = 100_000;

interface SearchCtx {
  nodes: number;
  budget: number;
  rules: DaraRules;
}

/** Steps that would make a row of three for `side` (each one a capture waiting to happen). */
function threats(board: readonly DaraCell[], side: DaraSide): number {
  const work = board.slice() as DaraCell[];
  let n = 0;
  for (let from = 0; from < DARA_POINTS; from++) {
    if (board[from] !== side) continue;
    work[from] = 0;
    for (const to of NEIGHBOURS[from]) {
      if (board[to] !== 0) continue;
      work[to] = side;
      if (daraLineAt(work, to, side)) n++;
      work[to] = 0;
    }
    work[from] = side;
  }
  return n;
}

/** Pairs of `side` in a row with an empty point at either end: rows that are one piece short. */
function pairs(board: readonly DaraCell[], side: DaraSide): number {
  let n = 0;
  for (let p = 0; p < DARA_POINTS; p++) {
    if (board[p] !== side) continue;
    const c = p % DARA_COLS;
    if (c < DARA_COLS - 1 && board[p + 1] === side) n++;
    if (p + DARA_COLS < DARA_POINTS && board[p + DARA_COLS] === side) n++;
  }
  return n;
}

function evaluate(board: readonly DaraCell[], placed: readonly number[], side: DaraSide): number {
  const material = strength(board, placed, side) - strength(board, placed, -side as DaraSide);
  return material * 100 + (threats(board, side) - threats(board, -side as DaraSide)) * 12 + (pairs(board, side) - pairs(board, -side as DaraSide)) * 3;
}

/** Moves that take a piece first, so the search cuts off sooner. */
const ordered = (moves: DaraPath[]) => [...moves.filter((m) => m.length === 3), ...moves.filter((m) => m.length !== 3)];

function negamax(board: DaraCell[], placed: [number, number], side: DaraSide, depth: number, alpha: number, beta: number, ply: number, ctx: SearchCtx): number {
  ctx.nodes++;
  if (strength(board, placed, side) < 3) return -WIN_VALUE + ply;
  const moves = daraMoves(board, placed, side, ctx.rules);
  if (moves.length === 0) return -WIN_VALUE + ply;
  if (depth <= 0 || ctx.nodes >= ctx.budget) return evaluate(board, placed, side);
  let value = -Infinity;
  for (const m of ordered(moves)) {
    const v = -negamax(applyDaraMove(board, m, side), nextPlaced(placed, m, side), -side as DaraSide, depth - 1, -beta, -alpha, ply + 1, ctx);
    if (v > value) value = v;
    if (value > alpha) alpha = value;
    if (alpha >= beta) break;
  }
  return value;
}

/** The computer's move. Deterministic for a seed and ply, so the server's replay matches. */
export function chooseDaraMove(board: DaraCell[], placed: [number, number], level: DaraLevel, seed: string, plies: number, rules: DaraRules = {}): DaraPath {
  const rng = createRng(`${seed}|${plies}`).fork('dara-cpu');
  const moves = rng.shuffle(daraMoves(board, placed, -1, rules));
  if (moves.length <= 1) return moves[0];
  if (rng.int(10) < SLIP[level]) return moves[0];
  const ctx: SearchCtx = { nodes: 0, budget: NODE_BUDGET[level], rules };
  let best = moves[0];
  let bestValue = -Infinity;
  for (const m of ordered(moves)) {
    const value = -negamax(applyDaraMove(board, m, -1), nextPlaced(placed, m, -1), 1, DEPTH[level] - 1, -Infinity, -bestValue, 1, ctx);
    if (value > bestValue) {
      bestValue = value;
      best = m;
    }
  }
  return best;
}

// ---------------------------------------------------------------- Game

const positionKey = (board: readonly DaraCell[]) => board.map((c) => c + 1).join('');

function ply(state: DaraState, side: DaraSide, path: DaraPath): DaraState {
  const board = applyDaraMove(state.board, path, side);
  const placed = nextPlaced(state.placed, path, side);
  const took = path.length === 3;
  const captured: [number, number] = took ? (side === 1 ? [state.captured[0] + 1, state.captured[1]] : [state.captured[0], state.captured[1] + 1]) : state.captured;
  const next: DaraState = {
    ...state,
    board,
    placed,
    captured,
    plies: state.plies + 1,
    line: took ? daraLineAt(board, path[1], side) : undefined,
    lastMoves: [...state.lastMoves, { path: path.slice(), by: side === 1 ? ('you' as const) : ('cpu' as const) }].slice(-LOG_SIZE),
  };
  const other = -side as DaraSide;
  const outcome = side === 1 ? 'win' : 'loss';
  if (strength(board, placed, other) < 3) return { ...next, over: true, outcome, endReason: 'too_few_pieces' };
  if (daraMoves(board, placed, other, daraSwitches(state)).length === 0) return { ...next, over: true, outcome, endReason: 'no_moves' };
  return next;
}

export const daraRules: GameRules<DaraConfig, DaraState, DaraAction, DaraResult> = {
  gameId: DARA_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('placeRows', 'Rows of three while placing', false), ruleSwitch('rowsOfFour', 'Rows of four allowed')],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), placeRows: readBool(config, 'placeRows', false), rowsOfFour: readBool(config, 'rowsOfFour', true) };
  },

  init(seed, config) {
    return {
      level: config.level,
      placeRows: config.placeRows,
      rowsOfFour: config.rowsOfFour,
      seed,
      board: Array(DARA_POINTS).fill(0) as DaraCell[],
      placed: [0, 0],
      captured: [0, 0],
      moves: 0,
      plies: 0,
      seen: [],
      lastMoves: [],
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if (type !== 'MOVE' || !isRecord(payload) || !Array.isArray(payload.path)) return null;
    const path = payload.path;
    if (path.length < 1 || path.length > 3 || !path.every((p) => isNonNegativeInt(p) && p < DARA_POINTS)) return null;
    return { type: 'MOVE', payload: { path: path.slice() as number[] } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    if (state.over) return state;
    const path = action.payload.path;
    if (!daraMoves(state.board, state.placed, 1, daraSwitches(state)).some((m) => samePath(m, path))) return state;
    let next = ply({ ...state, moves: state.moves + 1 }, 1, path);
    if (next.over) return next;
    // The computer answers straight away, inside the same deterministic step.
    const yourLine = next.line;
    next = ply(next, -1, chooseDaraMove(next.board, next.placed, next.level, next.seed, next.plies, daraSwitches(next)));
    // Keep your row of three on show unless the computer's move made one of its own.
    if (!next.line && yourLine && yourLine.every((p) => next.board[p] === 1)) next = { ...next, line: yourLine };
    if (next.over) return next;
    if (next.placed[0] === DARA_PIECES && next.placed[1] === DARA_PIECES) {
      const key = positionKey(next.board);
      const repeats = next.seen.filter((k) => k === key).length;
      next = { ...next, seen: [...next.seen, key] };
      if (repeats >= 2) return { ...next, over: true, outcome: 'draw', endReason: 'repetition' };
    }
    if (next.moves >= DARA_MAX_MOVES) return { ...next, over: true, outcome: 'draw', endReason: 'move_limit' };
    return next;
  },

  isOver: (state) => state.over,

  score: (state) => {
    if (!state.over) return 0;
    const taken = state.captured[0];
    const left = DARA_PIECES - state.captured[1];
    const points =
      state.outcome === 'win'
        ? WIN_POINTS + Math.max(0, SPEED_BONUS - 5 * state.moves) + 20 * left
        : state.outcome === 'draw'
          ? DRAW_POINTS + 10 * taken
          : 10 * taken;
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, (state.captured[0] + state.captured[1]) / 20 + state.placed[0] / 60)),

  achievements: [
    { id: 'dara_first_win', name: 'First win', description: 'Win a game', earned: (r) => r.outcome === 'win' },
    { id: 'dara_hard_win', name: 'Master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'dara_flawless', name: 'Flawless', description: 'Win without losing a piece', earned: (r) => r.outcome === 'win' && r.lost === 0 },
  ],

  result: (state) => ({ outcome: state.outcome ?? 'draw', moves: state.moves, captured: state.captured[0], lost: state.captured[1], level: state.level }),

  limits: {
    maxActions: 250,
    maxDurationMs: () => 40 * 60 * 1000,
    minActionIntervalMs: 250,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  // Nothing is hidden, but the seed would let a battle opponent predict the computer, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      if (state.over) return null;
      const path = action.payload.path;
      if (!daraMoves(state.board, state.placed, 1, daraSwitches(state)).some((m) => samePath(m, path))) return null;
      let next = ply({ ...state, moves: state.moves + 1 }, 1, path);
      if (next.over) return { state: next, turnOver: true };
      if (next.placed[0] === DARA_PIECES && next.placed[1] === DARA_PIECES) {
        // Positions are kept with whose turn it is: O when the opponent is to move.
        const key = `O${positionKey(next.board)}`;
        const repeats = next.seen.filter((k) => k === key).length;
        next = { ...next, seen: [...next.seen, key] };
        if (repeats >= 2) next = { ...next, over: true, outcome: 'draw', endReason: 'repetition' };
      }
      if (!next.over && next.plies >= DARA_MAX_MOVES * 2) next = { ...next, over: true, outcome: 'draw', endReason: 'move_limit' };
      return { state: next, turnOver: true };
    },
    flip: flipDara,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** The player's legal moves now (empty when the game is over); the views use them to highlight points. */
/** The game from the other player's side: the colours swap. */
export function flipDara(state: DaraState): DaraState {
  const flipKey = (k: string) => k.replace(/[02OY]/g, (ch) => ({ '0': '2', '2': '0', O: 'Y', Y: 'O' })[ch] as string);
  return {
    ...state,
    board: state.board.map((c) => (c === 0 ? 0 : -c)) as DaraCell[],
    placed: [state.placed[1], state.placed[0]],
    captured: [state.captured[1], state.captured[0]],
    seen: state.seen.map(flipKey),
    lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by) })),
    outcome: flipOutcome(state.outcome),
  };
}

export function daraPlayerMoves(state: DaraState): DaraPath[] {
  return state.over ? [] : daraMoves(state.board, state.placed, 1, daraSwitches(state));
}
