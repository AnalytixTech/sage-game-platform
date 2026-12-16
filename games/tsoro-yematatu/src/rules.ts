import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const TSORO_YEMATATU_GAME_ID = 'game_tsoro_yematatu_001';

/**
 * Tsoro Yematatu, the Zimbabwean three-in-a-row game on a triangle of seven points.
 *
 * Points are numbered from the apex down, left to right:
 *
 *            0
 *         1  2  3
 *       4    5    6
 *
 * Each side has three pieces. First the pieces are placed one at a time; then a turn moves a piece
 * along a line to the next point, or jumps it over one piece (of either side) to the empty point
 * beyond. Three in a line wins. There are no captures. The player always goes first.
 */

export type TsoroLevel = 'easy' | 'medium' | 'hard';
export type TsoroSide = 1 | -1;
export type TsoroCell = -1 | 0 | 1;

export const TSORO_POINTS = 7;
export const TSORO_PIECES = 3;
/** The five lines of three points. */
export const TSORO_LINES: ReadonlyArray<readonly [number, number, number]> = [
  [0, 1, 4],
  [0, 2, 5],
  [0, 3, 6],
  [1, 2, 3],
  [4, 5, 6],
];
/** Where each point sits on the board, from 0 to 1 across and down (for the views). */
export const TSORO_LAYOUT: ReadonlyArray<readonly [number, number]> = [
  [0.5, 0.06],
  [0.31, 0.5],
  [0.5, 0.5],
  [0.69, 0.5],
  [0.08, 0.94],
  [0.5, 0.94],
  [0.92, 0.94],
];

const STEPS: number[][] = Array.from({ length: TSORO_POINTS }, () => []);
const JUMPS: Array<Array<[number, number]>> = Array.from({ length: TSORO_POINTS }, () => []); // [over, to]
for (const [a, b, c] of TSORO_LINES) {
  STEPS[a].push(b);
  STEPS[b].push(a, c);
  STEPS[c].push(b);
  JUMPS[a].push([b, c]);
  JUMPS[c].push([b, a]);
}

export interface TsoroConfig {
  level: TsoroLevel;
  /** A piece may jump over one piece to the empty point beyond (on by default). */
  jumping: boolean;
}

/** A move as tapped: [point] to place a piece, [from, to] to move one. */
export type TsoroPath = number[];

export interface TsoroPlayed {
  path: TsoroPath;
  by: 'you' | 'cpu';
}

export interface TsoroState {
  level: TsoroLevel;
  /** The "jumping" switch picked before the game; read as on when missing. */
  jumping: boolean;
  seed: string;
  board: TsoroCell[];
  /** Pieces each side has placed so far: [you, computer]. */
  placed: [number, number];
  /** Your moves (placements included). */
  moves: number;
  plies: number;
  /** Positions seen since placing finished, with you to move: a third repeat is a draw. */
  seen: string[];
  lastMoves: TsoroPlayed[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  endReason?: 'three_in_line' | 'no_moves' | 'repetition' | 'move_limit';
  /** The winning line, when there is one. */
  line?: number[];
  elapsedMs: number;
}

export interface TsoroResult {
  outcome: 'win' | 'loss' | 'draw';
  moves: number;
  level: TsoroLevel;
}

export type TsoroAction = RulesAction<'MOVE', { path: TsoroPath }>;

const LOG_SIZE = 6;
/** Your moves before a game that goes round in circles is called a draw. */
export const TSORO_MAX_MOVES = 60;
const LEVEL_MULTIPLIER: Record<TsoroLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
/** Plies the computer looks ahead. Hard looks far enough to play every position perfectly. */
const DEPTH: Record<TsoroLevel, number> = { easy: 1, medium: 2, hard: 10 };
/** Chance in ten that the computer plays any move at all instead of its best one. */
const SLIP: Record<TsoroLevel, number> = { easy: 5, medium: 2, hard: 0 };
const WIN_POINTS = 700;
const DRAW_POINTS = 250;
/** A quick win scores up to this much more: 20 less for each of your moves. */
const SPEED_BONUS = 300;

// ---------------------------------------------------------------- Moves

const placing = (placed: readonly number[], side: TsoroSide) => placed[side === 1 ? 0 : 1] < TSORO_PIECES;

/** Every legal move for `side`, as tap paths. `jump` false when the "jumping" switch is off. */
export function tsoroMoves(board: readonly TsoroCell[], placed: readonly number[], side: TsoroSide, jump = true): TsoroPath[] {
  const out: TsoroPath[] = [];
  if (placing(placed, side)) {
    for (let p = 0; p < TSORO_POINTS; p++) if (board[p] === 0) out.push([p]);
    return out;
  }
  for (let p = 0; p < TSORO_POINTS; p++) {
    if (board[p] !== side) continue;
    for (const to of STEPS[p]) if (board[to] === 0) out.push([p, to]);
    if (jump) for (const [over, to] of JUMPS[p]) if (board[over] !== 0 && board[to] === 0) out.push([p, to]);
  }
  return out;
}

export function applyTsoroMove(board: readonly TsoroCell[], path: TsoroPath, side: TsoroSide): TsoroCell[] {
  const next = board.slice() as TsoroCell[];
  if (path.length === 1) next[path[0]] = side;
  else {
    next[path[0]] = 0;
    next[path[1]] = side;
  }
  return next;
}

/** The line `side` has made, if any. */
export function tsoroLine(board: readonly TsoroCell[], side: TsoroSide): number[] | undefined {
  const line = TSORO_LINES.find((l) => l.every((p) => board[p] === side));
  return line ? line.slice() : undefined;
}

const samePath = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((p, i) => p === b[i]);

// ---------------------------------------------------------------- Computer player

const WIN_VALUE = 10_000;

/** Lines `side` could still finish (two of theirs and an empty point), less the opponent's. */
function evaluate(board: readonly TsoroCell[], side: TsoroSide): number {
  let score = 0;
  for (const line of TSORO_LINES) {
    let mine = 0;
    let theirs = 0;
    for (const p of line) {
      if (board[p] === side) mine++;
      else if (board[p] === -side) theirs++;
    }
    if (theirs === 0) score += mine * mine;
    if (mine === 0) score -= theirs * theirs;
  }
  // The middle point sits on three lines.
  if (board[2] === side) score += 2;
  else if (board[2] === -side) score -= 2;
  return score;
}

function negamax(board: TsoroCell[], placed: [number, number], side: TsoroSide, depth: number, alpha: number, beta: number, ply: number, memo: Map<string, number>, jump = true): number {
  const key = `${board.join('')}|${placed[0]}${placed[1]}|${side}|${depth}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  const moves = tsoroMoves(board, placed, side, jump);
  let value: number;
  if (moves.length === 0) value = -WIN_VALUE + ply;
  else if (depth <= 0) value = evaluate(board, side);
  else {
    value = -Infinity;
    for (const m of moves) {
      const next = applyTsoroMove(board, m, side);
      const nextPlaced: [number, number] = m.length === 1 ? (side === 1 ? [placed[0] + 1, placed[1]] : [placed[0], placed[1] + 1]) : placed;
      const v = tsoroLine(next, side) ? WIN_VALUE - ply - 1 : -negamax(next, nextPlaced, -side as TsoroSide, depth - 1, -beta, -alpha, ply + 1, memo, jump);
      if (v > value) value = v;
      if (value > alpha) alpha = value;
      if (alpha >= beta) break;
    }
  }
  // Only exact values are safe to reuse; cut-off ones are bounds.
  if (value > -beta && value < beta) memo.set(key, value);
  return value;
}

/** The computer's move. Deterministic for a seed and ply, so the server's replay matches. */
export function chooseTsoroMove(board: TsoroCell[], placed: [number, number], level: TsoroLevel, seed: string, plies: number, jump = true): TsoroPath {
  const rng = createRng(`${seed}|${plies}`).fork('tsoro-cpu');
  const moves = rng.shuffle(tsoroMoves(board, placed, -1, jump));
  if (moves.length <= 1) return moves[0];
  // A finishing move is never missed, whatever the level.
  const winning = moves.find((m) => tsoroLine(applyTsoroMove(board, m, -1), -1));
  if (winning) return winning;
  if (rng.int(10) < SLIP[level]) return moves[0];
  let best = moves[0];
  let bestValue = -Infinity;
  for (const m of moves) {
    const next = applyTsoroMove(board, m, -1);
    const nextPlaced: [number, number] = m.length === 1 ? [placed[0], placed[1] + 1] : placed;
    const value = -negamax(next, nextPlaced, 1, DEPTH[level] - 1, -Infinity, Infinity, 1, new Map(), jump);
    if (value > bestValue) {
      bestValue = value;
      best = m;
    }
  }
  return best;
}

// ---------------------------------------------------------------- Game

const positionKey = (board: readonly TsoroCell[]) => board.map((c) => c + 1).join('');

function ply(state: TsoroState, side: TsoroSide, path: TsoroPath): TsoroState {
  const board = applyTsoroMove(state.board, path, side);
  const placed: [number, number] = path.length === 1 ? (side === 1 ? [state.placed[0] + 1, state.placed[1]] : [state.placed[0], state.placed[1] + 1]) : state.placed;
  const next: TsoroState = {
    ...state,
    board,
    placed,
    plies: state.plies + 1,
    lastMoves: [...state.lastMoves, { path: path.slice(), by: side === 1 ? ('you' as const) : ('cpu' as const) }].slice(-LOG_SIZE),
  };
  const line = tsoroLine(board, side);
  if (line) return { ...next, over: true, outcome: side === 1 ? 'win' : 'loss', endReason: 'three_in_line', line };
  // A side with no move loses (it can happen once all six pieces are down).
  if (tsoroMoves(board, placed, -side as TsoroSide, state.jumping !== false).length === 0) return { ...next, over: true, outcome: side === 1 ? 'win' : 'loss', endReason: 'no_moves' };
  return next;
}

export const tsoroYematatuRules: GameRules<TsoroConfig, TsoroState, TsoroAction, TsoroResult> = {
  gameId: TSORO_YEMATATU_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('jumping', 'Jump over a piece')],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), jumping: readBool(config, 'jumping', true) };
  },

  init(seed, config) {
    return {
      level: config.level,
      jumping: config.jumping,
      seed,
      board: Array(TSORO_POINTS).fill(0) as TsoroCell[],
      placed: [0, 0],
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
    if (path.length < 1 || path.length > 2 || !path.every((p) => isNonNegativeInt(p) && p < TSORO_POINTS)) return null;
    return { type: 'MOVE', payload: { path: path.slice() as number[] } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    if (state.over) return state;
    const path = action.payload.path;
    if (!tsoroMoves(state.board, state.placed, 1, state.jumping !== false).some((m) => samePath(m, path))) return state;
    let next = ply({ ...state, moves: state.moves + 1 }, 1, path);
    if (next.over) return next;
    // The computer answers straight away, inside the same deterministic step.
    next = ply(next, -1, chooseTsoroMove(next.board, next.placed, next.level, next.seed, next.plies, next.jumping !== false));
    if (next.over) return next;
    if (next.placed[0] === TSORO_PIECES && next.placed[1] === TSORO_PIECES) {
      const key = positionKey(next.board);
      const repeats = next.seen.filter((k) => k === key).length;
      next = { ...next, seen: [...next.seen, key] };
      if (repeats >= 2) return { ...next, over: true, outcome: 'draw', endReason: 'repetition' };
    }
    if (next.moves >= TSORO_MAX_MOVES) return { ...next, over: true, outcome: 'draw', endReason: 'move_limit' };
    return next;
  },

  isOver: (state) => state.over,

  score: (state) => {
    if (!state.over) return 0;
    const points =
      state.outcome === 'win' ? WIN_POINTS + Math.max(0, SPEED_BONUS - 20 * state.moves) : state.outcome === 'draw' ? DRAW_POINTS : 0;
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.moves / 20)),

  achievements: [
    { id: 'tsoro_yematatu_first_win', name: 'First win', description: 'Win a game', earned: (r) => r.outcome === 'win' },
    { id: 'tsoro_yematatu_hard_win', name: 'Master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'tsoro_yematatu_quick', name: 'Quick three', description: 'Win in 6 moves or fewer', earned: (r) => r.outcome === 'win' && r.moves <= 6 },
  ],

  result: (state) => ({ outcome: state.outcome ?? 'draw', moves: state.moves, level: state.level }),

  limits: {
    maxActions: 150,
    maxDurationMs: () => 20 * 60 * 1000,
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
      if (!tsoroMoves(state.board, state.placed, 1, state.jumping !== false).some((m) => samePath(m, path))) return null;
      let next = ply({ ...state, moves: state.moves + 1 }, 1, path);
      if (next.over) return { state: next, turnOver: true };
      if (next.placed[0] === TSORO_PIECES && next.placed[1] === TSORO_PIECES) {
        // Positions are kept with whose turn it is: O when the opponent is to move.
        const key = `O${positionKey(next.board)}`;
        const repeats = next.seen.filter((k) => k === key).length;
        next = { ...next, seen: [...next.seen, key] };
        if (repeats >= 2) return { state: { ...next, over: true, outcome: 'draw', endReason: 'repetition' }, turnOver: true };
      }
      if (next.plies >= TSORO_MAX_MOVES * 2) next = { ...next, over: true, outcome: 'draw', endReason: 'move_limit' };
      return { state: next, turnOver: true };
    },
    flip: (state) => ({
      ...state,
      board: state.board.map((c) => (c === 0 ? 0 : -c)) as TsoroCell[],
      placed: [state.placed[1], state.placed[0]],
      seen: state.seen.map((k) => k.replace(/[02OY]/g, (ch) => ({ '0': '2', '2': '0', O: 'Y', Y: 'O' })[ch] as string)),
      lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by) })),
      outcome: flipOutcome(state.outcome),
    }),
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** The player's legal moves now (empty when the game is over); the views use them to highlight points. */
export function tsoroPlayerMoves(state: TsoroState): TsoroPath[] {
  return state.over ? [] : tsoroMoves(state.board, state.placed, 1, state.jumping !== false);
}
