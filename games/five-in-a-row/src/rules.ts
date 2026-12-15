import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const FIVE_IN_A_ROW_GAME_ID = 'game_five_in_a_row_001';

/**
 * Five in a Row on a 15 by 15 board. Stones go on the points where the lines cross, numbered row by
 * row from the top left (point = row * 15 + col). You play dark stones and always move first; the
 * computer plays light ones. Stones never move or come off. The first to make an unbroken line of
 * five across, down or diagonally wins; a full board with no line is a draw.
 *
 * By default a line of six or more also wins. With the "exactly five" switch on, only a line of
 * exactly five counts, for both sides.
 */

export type FiveInARowLevel = 'easy' | 'medium' | 'hard';
export type FiveInARowCell = -1 | 0 | 1;

export const FIAR_SIZE = 15;
export const FIAR_POINTS = FIAR_SIZE * FIAR_SIZE;
const N = FIAR_SIZE;

export interface FiveInARowConfig {
  level: FiveInARowLevel;
  /** Only a line of exactly five wins; six or more doesn't count. Off by default. */
  exactFive: boolean;
}

export interface FiveInARowPlayed {
  point: number;
  by: 'you' | 'cpu';
}

export interface FiveInARowState {
  level: FiveInARowLevel;
  exactFive: boolean;
  seed: string;
  board: FiveInARowCell[];
  /** Your stones placed. */
  moves: number;
  /** Stones placed by both sides. */
  plies: number;
  lastMoves: FiveInARowPlayed[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  endReason?: 'five' | 'full';
  /** The line of five that ended the game. */
  line?: number[];
  elapsedMs: number;
}

export interface FiveInARowResult {
  outcome: 'win' | 'loss' | 'draw';
  moves: number;
  level: FiveInARowLevel;
}

export type FiveInARowAction = RulesAction<'MOVE', { point: number }>;

const LEVEL_MULTIPLIER: Record<FiveInARowLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const WIN_POINTS = 600;
const DRAW_POINTS = 250;
/** A quick win scores up to this much more: 8 less for each of your stones. */
const SPEED_BONUS = 400;

// ---------------------------------------------------------------- Lines

/** The four directions a line can run: across, down, and the two diagonals. */
const DIRS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

const inside = (r: number, c: number) => r >= 0 && r < N && c >= 0 && c < N;

/** The run of `side` through `p` along one direction, in order (the board already has `side` at p). */
function runThrough(board: ArrayLike<number>, p: number, side: number, [dr, dc]: readonly [number, number]): number[] {
  const r0 = Math.floor(p / N);
  const c0 = p % N;
  const out = [p];
  for (let r = r0 - dr, c = c0 - dc; inside(r, c) && board[r * N + c] === side; r -= dr, c -= dc) out.unshift(r * N + c);
  for (let r = r0 + dr, c = c0 + dc; inside(r, c) && board[r * N + c] === side; r += dr, c += dc) out.push(r * N + c);
  return out;
}

/** The winning line that a stone of `side` at `p` makes (the board already has it there), if any. */
export function fiarLineAt(board: ArrayLike<number>, p: number, side: number, exactFive = false): number[] | undefined {
  for (const dir of DIRS) {
    const run = runThrough(board, p, side, dir);
    if (exactFive ? run.length === 5 : run.length >= 5) return run.length === 5 ? run : run.slice(0, 5);
  }
  return undefined;
}

/** Every window of five points in a line; most of the computer's reading works on these. */
const WINDOWS: number[][] = [];
for (let r = 0; r < N; r++)
  for (let c = 0; c < N; c++)
    for (const [dr, dc] of DIRS) {
      const er = r + dr * 4;
      const ec = c + dc * 4;
      if (inside(er, ec)) WINDOWS.push([0, 1, 2, 3, 4].map((k) => (r + dr * k) * N + c + dc * k));
    }
/** The windows each point belongs to. */
const WINDOWS_AT: number[][] = Array.from({ length: FIAR_POINTS }, () => []);
WINDOWS.forEach((w, i) => w.forEach((p) => WINDOWS_AT[p].push(i)));

// ---------------------------------------------------------------- Computer player

type Board = Int8Array;

/** What a stone adds to a window that holds `k` stones of its side and none of the other: open lines grow fast. */
const GROW = [0, 2, 12, 90, 800, 200_000];

interface Ctx {
  exact: boolean;
  nodes: number;
  budget: number;
}

/** How much placing `side` at `p` builds toward its own lines. */
function attack(b: Board, p: number, side: number): number {
  let v = 0;
  for (const wi of WINDOWS_AT[p]) {
    let mine = 0;
    let blocked = false;
    for (const q of WINDOWS[wi]) {
      if (b[q] === side) mine++;
      else if (b[q] !== 0) {
        blocked = true;
        break;
      }
    }
    if (!blocked) v += GROW[mine + 1];
  }
  return v;
}

/** Points where `side` would complete a winning line now. */
function winningPoints(b: Board, side: number, exact: boolean): number[] {
  const out = new Set<number>();
  for (const w of WINDOWS) {
    let mine = 0;
    let gap = -1;
    for (const q of w) {
      if (b[q] === side) mine++;
      else if (b[q] === 0) gap = q;
      else {
        mine = -9;
        break;
      }
    }
    if (mine !== 4 || gap < 0 || out.has(gap)) continue;
    b[gap] = side;
    if (fiarLineAt(b, gap, side, exact)) out.add(gap);
    b[gap] = 0;
  }
  return [...out];
}

/** Empty points within two steps of a stone (the middle on an empty board). */
function candidates(b: Board): number[] {
  const near = new Uint8Array(FIAR_POINTS);
  let any = false;
  for (let p = 0; p < FIAR_POINTS; p++) {
    if (b[p] === 0) continue;
    any = true;
    const r = Math.floor(p / N);
    const c = p % N;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) if (inside(r + dr, c + dc)) near[(r + dr) * N + c + dc] = 1;
  }
  if (!any) return [Math.floor(FIAR_POINTS / 2)];
  const out: number[] = [];
  for (let p = 0; p < FIAR_POINTS; p++) if (near[p] && b[p] === 0) out.push(p);
  return out;
}

/** Candidate points for `side`, best first: building its own lines and breaking the other side's. */
function ranked(b: Board, side: number, defence = 0.9): Array<{ p: number; v: number }> {
  return candidates(b)
    .map((p) => ({ p, v: attack(b, p, side) + defence * attack(b, p, -side) }))
    .sort((x, y) => y.v - x.v || x.p - y.p);
}

/**
 * Victory by continuous fours: `side` keeps making lines of four, each of which must be blocked at
 * once, until it has two winning points (the other side can block only one). Returns the first
 * stone of such a sequence, or -1.
 */
function vcf(b: Board, side: number, depth: number, ctx: Ctx): number {
  if (depth <= 0 || ctx.nodes >= ctx.budget) return -1;
  for (const p of candidates(b)) {
    if (ctx.nodes >= ctx.budget) return -1;
    // Only points that sit in some window with three of ours can make a four.
    let hopeful = false;
    for (const wi of WINDOWS_AT[p]) {
      let mine = 0;
      for (const q of WINDOWS[wi]) if (b[q] === side) mine++;
      if (mine >= 3) {
        hopeful = true;
        break;
      }
    }
    if (!hopeful) continue;
    ctx.nodes++;
    b[p] = side;
    if (fiarLineAt(b, p, side, ctx.exact)) {
      b[p] = 0;
      return p;
    }
    const wins = winningPoints(b, side, ctx.exact);
    let found = false;
    if (wins.length >= 2) found = true;
    else if (wins.length === 1) {
      const block = wins[0];
      b[block] = -side;
      // A block that wins, or leaves the other side a four of its own, breaks the sequence.
      if (!fiarLineAt(b, block, -side, ctx.exact) && winningPoints(b, -side, ctx.exact).length === 0) found = vcf(b, side, depth - 1, ctx) >= 0;
      b[block] = 0;
    }
    b[p] = 0;
    if (found) return p;
  }
  return -1;
}

/** The position for `side` to move: lines each side can still make, weighted by how full they are. */
function evaluate(b: Board, side: number, exact: boolean): number {
  if (winningPoints(b, side, exact).length) return 900_000;
  const theirs = winningPoints(b, -side, exact);
  if (theirs.length >= 2) return -800_000;
  let mine = 0;
  let other = 0;
  for (const w of WINDOWS) {
    let a = 0;
    let o = 0;
    for (const q of w) {
      if (b[q] === side) a++;
      else if (b[q] !== 0) o++;
    }
    if (a && !o) mine += GROW[a];
    else if (o && !a) other += GROW[o];
  }
  return mine * 1.15 - other;
}

function negamax(b: Board, side: number, depth: number, alpha: number, beta: number, width: number, ctx: Ctx): number {
  ctx.nodes++;
  if (depth <= 0 || ctx.nodes >= ctx.budget) return evaluate(b, side, ctx.exact);
  const moves = ranked(b, side).slice(0, width);
  if (!moves.length) return 0;
  let best = -Infinity;
  for (const { p } of moves) {
    b[p] = side;
    const v = fiarLineAt(b, p, side, ctx.exact) ? 1_000_000 + depth : -negamax(b, -side, depth - 1, -beta, -alpha, width, ctx);
    b[p] = 0;
    if (v > best) best = v;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/** How the computer plays at each level. */
const PLAN: Record<FiveInARowLevel, { blockChance: number; slip: number; pool: number; search: boolean; defence: number }> = {
  // Easy misses some of your fours, cares little about defence and often plays a weaker point.
  easy: { blockChance: 6, slip: 6, pool: 6, search: false, defence: 0.35 },
  medium: { blockChance: 10, slip: 2, pool: 3, search: false, defence: 0.9 },
  hard: { blockChance: 10, slip: 0, pool: 1, search: true, defence: 0.9 },
};
const HARD_BUDGET = 9000;

/** The computer's stone (as side -1). Deterministic for a seed and ply, so the server's replay matches. */
export function chooseFiveInARowMove(board: readonly FiveInARowCell[], level: FiveInARowLevel, seed: string, plies: number, exactFive = false): number {
  const rng = createRng(`${seed}|${plies}`).fork('five-in-a-row-cpu');
  const b = Int8Array.from(board);
  const plan = PLAN[level];
  const me = -1;
  const mine = winningPoints(b, me, exactFive);
  if (mine.length) return mine[0];
  const theirs = winningPoints(b, -me, exactFive);
  if (theirs.length && rng.int(10) < plan.blockChance) return theirs[0];
  const moves = ranked(b, me, plan.defence);
  if (!moves.length) return board.indexOf(0);
  if (!plan.search) {
    if (rng.int(10) < plan.slip) return moves[rng.int(Math.min(plan.pool, moves.length))].p;
    // Among the best points, a little variety.
    const top = moves.filter((m) => m.v >= moves[0].v * 0.97).slice(0, plan.pool);
    return top[rng.int(top.length)].p;
  }
  const ctx: Ctx = { exact: exactFive, nodes: 0, budget: HARD_BUDGET };
  if (theirs.length) return theirs[0];
  // A forced win by fours.
  const attackWin = vcf(b, me, 8, ctx);
  if (attackWin >= 0) return attackWin;
  // Your forced win by fours: play the point that stops it.
  ctx.budget = ctx.nodes + 2500;
  const yours = vcf(b, -me, 6, ctx);
  const pool = moves.slice(0, 10);
  if (yours >= 0) {
    for (const { p } of pool) {
      b[p] = me;
      const probe: Ctx = { exact: exactFive, nodes: 0, budget: 600 };
      const still = vcf(b, -me, 6, probe) >= 0;
      b[p] = 0;
      if (!still) return p;
    }
  }
  ctx.budget = ctx.nodes + HARD_BUDGET;
  let best = pool[0].p;
  let bestValue = -Infinity;
  for (const { p } of pool) {
    b[p] = me;
    const v = -negamax(b, -me, 2, -Infinity, -bestValue, 7, ctx);
    b[p] = 0;
    if (v > bestValue) {
      bestValue = v;
      best = p;
    }
  }
  return best;
}

// ---------------------------------------------------------------- Game

function place(state: FiveInARowState, side: 1 | -1, point: number): FiveInARowState {
  const board = state.board.slice() as FiveInARowCell[];
  board[point] = side;
  const by = side === 1 ? ('you' as const) : ('cpu' as const);
  const next: FiveInARowState = { ...state, board, plies: state.plies + 1, moves: state.moves + (side === 1 ? 1 : 0), lastMoves: [...state.lastMoves, { point, by }].slice(-6) };
  const line = fiarLineAt(board, point, side, state.exactFive);
  if (line) return { ...next, over: true, outcome: side === 1 ? 'win' : 'loss', endReason: 'five', line };
  if (next.plies >= FIAR_POINTS) return { ...next, over: true, outcome: 'draw', endReason: 'full' };
  return next;
}

export const fiveInARowRules: GameRules<FiveInARowConfig, FiveInARowState, FiveInARowAction, FiveInARowResult> = {
  gameId: FIVE_IN_A_ROW_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('exactFive', 'Exactly five (six or more doesn’t count)', false)],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), exactFive: readBool(config, 'exactFive', false) };
  },

  init(seed, config) {
    return { level: config.level, exactFive: config.exactFive, seed, board: Array(FIAR_POINTS).fill(0) as FiveInARowCell[], moves: 0, plies: 0, lastMoves: [], over: false, elapsedMs: 0 };
  },

  parseAction(type, payload) {
    if (type !== 'MOVE' || !isRecord(payload) || !isNonNegativeInt(payload.point) || payload.point >= FIAR_POINTS) return null;
    return { type: 'MOVE', payload: { point: payload.point } };
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    if (state.over || state.board[action.payload.point] !== 0) return state;
    const next = place(state, 1, action.payload.point);
    if (next.over) return next;
    // The computer answers straight away, inside the same deterministic step.
    return place(next, -1, chooseFiveInARowMove(next.board, next.level, next.seed, next.plies, next.exactFive));
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    const points = state.outcome === 'win' ? WIN_POINTS + Math.max(0, SPEED_BONUS - 8 * state.moves) : state.outcome === 'draw' ? DRAW_POINTS : Math.min(150, 3 * state.moves);
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.plies / 60)),

  achievements: [
    { id: 'fiar_first_win', name: 'Five alive', description: 'Win a game', earned: (r) => r.outcome === 'win' },
    { id: 'fiar_hard_win', name: 'Line master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'fiar_quick', name: 'Straight to the point', description: 'Win with ten stones or fewer', earned: (r) => r.outcome === 'win' && r.moves <= 10 },
  ],

  result: (state) => ({ outcome: state.outcome ?? 'draw', moves: state.moves, level: state.level }),

  limits: { maxActions: 140, maxDurationMs: () => 40 * 60 * 1000, minActionIntervalMs: 200, allowPause: true },

  race: { ranking: 'score_then_time' },

  // Nothing is hidden, but the seed would let a battle opponent predict the computer, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      if (state.over || state.board[action.payload.point] !== 0) return null;
      return { state: place(state, 1, action.payload.point), turnOver: true };
    },
    flip: flipFiveInARow,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** The game from the other player's side: the colours swap. */
export function flipFiveInARow(state: FiveInARowState): FiveInARowState {
  return {
    ...state,
    board: state.board.map((c) => (c === 0 ? 0 : -c)) as FiveInARowCell[],
    lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by) })),
    outcome: flipOutcome(state.outcome),
  };
}

/** Points you may play now (empty once the game is over). */
export function fiveInARowPlayerMoves(state: FiveInARowState): number[] {
  if (state.over) return [];
  const out: number[] = [];
  state.board.forEach((c, p) => c === 0 && out.push(p));
  return out;
}
