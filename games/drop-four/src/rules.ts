import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const DROP_FOUR_GAME_ID = 'game_drop_four_001';

/**
 * Drop Four: an upright frame of 7 columns and 6 rows. Cells are numbered row by row from the top
 * left (cell = row * 7 + col). On your turn you drop a disc into a column that isn't full and it
 * falls to the lowest empty cell. Four of your discs in a line across, down or diagonally wins; a
 * full frame is a draw. You always go first.
 *
 * With the "pop out" switch on, a turn may instead take one of your own discs from the bottom row;
 * the discs above it in that column drop down one cell. A pop that lines up four for both sides
 * wins for the player who popped. A full frame is no longer a draw while a pop is possible; a
 * position seen for the third time, or a very long game, is.
 */

export type DropFourLevel = 'easy' | 'medium' | 'hard';
export type DropFourCell = -1 | 0 | 1;

export const DROP_COLS = 7;
export const DROP_ROWS = 6;
export const DROP_CELLS = DROP_COLS * DROP_ROWS;
const C = DROP_COLS;
const R = DROP_ROWS;

export interface DropFourConfig {
  level: DropFourLevel;
  /** You may take your own disc from the bottom row instead of dropping one. Off by default. */
  popOut: boolean;
}

export interface DropFourMove {
  col: number;
  /** True to pop your bottom disc out of the column (pop out games only). */
  pop?: boolean;
}

export interface DropFourPlayed {
  col: number;
  /** The row a dropped disc landed in; -1 for a pop. */
  row: number;
  pop: boolean;
  by: 'you' | 'cpu';
}

export interface DropFourState {
  level: DropFourLevel;
  popOut: boolean;
  seed: string;
  board: DropFourCell[];
  /** Your turns. */
  moves: number;
  /** Turns by both sides. */
  plies: number;
  lastMoves: DropFourPlayed[];
  /** Pop out games: positions seen with you to move (a third repeat is a draw). */
  seen: string[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  endReason?: 'four' | 'full' | 'repetition' | 'move_limit' | 'no_moves';
  /** The line of four that ended the game. */
  line?: number[];
  elapsedMs: number;
}

export interface DropFourResult {
  outcome: 'win' | 'loss' | 'draw';
  moves: number;
  level: DropFourLevel;
  popOut: boolean;
}

export type DropFourAction = RulesAction<'MOVE', DropFourMove>;

const LEVEL_MULTIPLIER: Record<DropFourLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const WIN_POINTS = 600;
const DRAW_POINTS = 250;
/** A quick win scores up to this much more: 12 less for each of your turns. */
const SPEED_BONUS = 300;
/** Your turns before a pop out game is called a draw. */
export const DROP_MAX_MOVES = 100;

// ---------------------------------------------------------------- Lines and moves

/** Every line of four cells: across, down and both diagonals (69 in all). */
export const DROP_WINDOWS: ReadonlyArray<readonly [number, number, number, number]> = (() => {
  const out: Array<[number, number, number, number]> = [];
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++)
      for (const [dr, dc] of dirs) {
        const er = r + dr * 3;
        const ec = c + dc * 3;
        if (er < 0 || er >= R || ec < 0 || ec >= C) continue;
        out.push([0, 1, 2, 3].map((k) => (r + dr * k) * C + c + dc * k) as [number, number, number, number]);
      }
  return out;
})();
const WINDOWS_AT: number[][] = Array.from({ length: DROP_CELLS }, () => []);
DROP_WINDOWS.forEach((w, i) => w.forEach((p) => WINDOWS_AT[p].push(i)));

/** The row a disc dropped in `col` lands in, or -1 when the column is full. */
export function dropRow(board: ArrayLike<number>, col: number): number {
  for (let r = R - 1; r >= 0; r--) if (board[r * C + col] === 0) return r;
  return -1;
}

/** A line of four of `side` through `cell`, if any. */
function lineThrough(board: ArrayLike<number>, cell: number, side: number): number[] | undefined {
  for (const wi of WINDOWS_AT[cell]) {
    const w = DROP_WINDOWS[wi];
    if (board[w[0]] === side && board[w[1]] === side && board[w[2]] === side && board[w[3]] === side) return [...w];
  }
  return undefined;
}

/** Any line of four of `side` on the board. */
export function dropFourLine(board: ArrayLike<number>, side: number): number[] | undefined {
  for (const w of DROP_WINDOWS) if (board[w[0]] === side && board[w[1]] === side && board[w[2]] === side && board[w[3]] === side) return [...w];
  return undefined;
}

/** Every legal move for `side`: drops first (middle columns first), then pops. */
export function dropFourMoves(board: ArrayLike<number>, side: number, popOut: boolean): DropFourMove[] {
  const out: DropFourMove[] = [];
  for (const col of [3, 2, 4, 1, 5, 0, 6]) if (board[col] === 0) out.push({ col });
  if (popOut) for (const col of [3, 2, 4, 1, 5, 0, 6]) if (board[(R - 1) * C + col] === side) out.push({ col, pop: true });
  return out;
}

/** The board after `side` plays `m` (a legal move). */
export function applyDropFour(board: readonly DropFourCell[], m: DropFourMove, side: 1 | -1): DropFourCell[] {
  const next = board.slice() as DropFourCell[];
  if (m.pop) {
    for (let r = R - 1; r > 0; r--) next[r * C + m.col] = next[(r - 1) * C + m.col];
    next[m.col] = 0;
  } else next[dropRow(board, m.col) * C + m.col] = side;
  return next;
}

/** Who has won after `side` played `m`: the mover first (a pop can line up four for both). */
function winner(board: ArrayLike<number>, m: DropFourMove, side: number, row: number): { side: number; line: number[] } | null {
  if (!m.pop) {
    const line = lineThrough(board, row * C + m.col, side);
    return line ? { side, line } : null;
  }
  const mine = dropFourLine(board, side);
  if (mine) return { side, line: mine };
  const theirs = dropFourLine(board, -side);
  return theirs ? { side: -side, line: theirs } : null;
}

// ---------------------------------------------------------------- Computer player

const WIN_VALUE = 1_000_000;
/** What a line of four is worth to a side holding 1, 2 or 3 of it and the other side none. */
const LINE_WORTH = [0, 1, 6, 40];
/** A three whose empty cell sits on the row that suits its owner (odd rows for the side that moved first). */
const PARITY_BONUS = 35;
const CENTRE = [0, 1, 2, 4, 2, 1, 0];
const ORDER = [3, 2, 4, 1, 5, 0, 6];

/** Fixed random numbers for hashing positions (a plain generator: the computer must stay deterministic). */
const ZOBRIST = (() => {
  let x = 0x9e3779b9;
  const next = () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return x >>> 0;
  };
  const table = Array.from({ length: 4 * DROP_CELLS + 2 }, next);
  return table;
})();
/** Hash parts for `side` at `cell`: two 32-bit numbers. */
const zA = (side: number, cell: number) => ZOBRIST[(side > 0 ? 0 : 2 * DROP_CELLS) + cell];
const zB = (side: number, cell: number) => ZOBRIST[(side > 0 ? DROP_CELLS : 3 * DROP_CELLS) + cell];

const enum Bound {
  Exact,
  Lower,
  Upper,
}
interface Entry {
  depth: number;
  value: number;
  bound: Bound;
  /** Index of the best move in the move list. */
  best: number;
}

interface Search {
  b: Int8Array;
  /** The row the next disc in each column lands in, or -1 when full. */
  top: Int8Array;
  hA: number;
  hB: number;
  popOut: boolean;
  /** The side that moved first (threats on odd rows suit it). */
  first: number;
  nodes: number;
  budget: number;
  aborted: boolean;
  tt: Map<number, Entry>;
}

const TT_LIMIT = 400_000;

function startSearch(board: ArrayLike<number>, popOut: boolean, first: number, budget: number): Search {
  const b = Int8Array.from(board as ArrayLike<number>);
  const top = new Int8Array(C);
  let hA = 0;
  let hB = 0;
  for (let p = 0; p < DROP_CELLS; p++)
    if (b[p] !== 0) {
      hA ^= zA(b[p], p);
      hB ^= zB(b[p], p);
    }
  for (let col = 0; col < C; col++) top[col] = dropRow(b, col);
  return { b, top, hA, hB, popOut, first, nodes: 0, budget, aborted: false, tt: new Map() };
}

function evaluate(s: Search, side: number): number {
  const b = s.b;
  let v = 0;
  for (const w of DROP_WINDOWS) {
    let a = 0;
    let o = 0;
    let gap = -1;
    for (let k = 0; k < 4; k++) {
      const x = b[w[k]];
      if (x === side) a++;
      else if (x !== 0) o++;
      else gap = w[k];
    }
    if (a && !o) v += LINE_WORTH[a];
    else if (o && !a) v -= LINE_WORTH[o];
    if (!s.popOut && (a === 3 || o === 3) && a + o === 3) {
      // Odd rows (counting 1 from the bottom) suit the side that moved first, even rows the other.
      const owner = a === 3 ? side : -side;
      const odd = (R - Math.floor(gap / C)) % 2 === 1;
      if (odd === (owner === s.first)) v += owner === side ? PARITY_BONUS : -PARITY_BONUS;
    }
  }
  for (let p = 0; p < DROP_CELLS; p++) if (b[p] !== 0) v += (b[p] === side ? 1 : -1) * CENTRE[p % C];
  return v;
}

/** Moves for `side` as numbers: 0–6 drop in that column, 7–13 pop that column. */
function moveList(s: Search, side: number): number[] {
  const out: number[] = [];
  for (const col of ORDER) if (s.top[col] >= 0) out.push(col);
  if (s.popOut) for (const col of ORDER) if (s.b[(R - 1) * C + col] === side) out.push(col + C);
  return out;
}

/** Does dropping `side` in `col` make four (the column has room)? */
function dropWins(s: Search, col: number, side: number): boolean {
  const cell = s.top[col] * C + col;
  for (const wi of WINDOWS_AT[cell]) {
    const w = DROP_WINDOWS[wi];
    let n = 0;
    for (let k = 0; k < 4; k++) if (w[k] === cell || s.b[w[k]] === side) n++;
    if (n === 4) return true;
  }
  return false;
}

/** Plays a move; returns what undo needs (the column as it was, for a pop). */
function make(s: Search, m: number, side: number): Int8Array | null {
  if (m < C) {
    const cell = s.top[m] * C + m;
    s.b[cell] = side;
    s.hA ^= zA(side, cell);
    s.hB ^= zB(side, cell);
    s.top[m]--;
    return null;
  }
  const col = m - C;
  const saved = new Int8Array(R);
  for (let r = 0; r < R; r++) {
    const cell = r * C + col;
    saved[r] = s.b[cell];
    if (saved[r] !== 0) {
      s.hA ^= zA(saved[r], cell);
      s.hB ^= zB(saved[r], cell);
    }
  }
  for (let r = R - 1; r > 0; r--) s.b[r * C + col] = s.b[(r - 1) * C + col];
  s.b[col] = 0;
  for (let r = 0; r < R; r++) {
    const cell = r * C + col;
    if (s.b[cell] !== 0) {
      s.hA ^= zA(s.b[cell], cell);
      s.hB ^= zB(s.b[cell], cell);
    }
  }
  s.top[col]++;
  return saved;
}

function undo(s: Search, m: number, saved: Int8Array | null) {
  if (m < C) {
    s.top[m]++;
    const cell = s.top[m] * C + m;
    s.hA ^= zA(s.b[cell], cell);
    s.hB ^= zB(s.b[cell], cell);
    s.b[cell] = 0;
    return;
  }
  const col = m - C;
  for (let r = 0; r < R; r++) {
    const cell = r * C + col;
    if (s.b[cell] !== 0) {
      s.hA ^= zA(s.b[cell], cell);
      s.hB ^= zB(s.b[cell], cell);
    }
    s.b[cell] = saved![r];
    if (saved![r] !== 0) {
      s.hA ^= zA(saved![r], cell);
      s.hB ^= zB(saved![r], cell);
    }
  }
  s.top[col]--;
}

/** After a pop by `side`: who has four (the popper wins when both do), or 0. */
function popWinner(s: Search, side: number): number {
  if (dropFourLine(s.b, side)) return side;
  return dropFourLine(s.b, -side) ? -side : 0;
}

const hashKey = (s: Search, side: number) => ((s.hA ^ (side > 0 ? 0 : 0x5bd1e995)) >>> 0) * 0x200000 + (s.hB & 0x1fffff);

function negamax(s: Search, side: number, depth: number, alpha: number, beta: number, ply: number): number {
  if (++s.nodes > s.budget) {
    s.aborted = true;
    return 0;
  }
  const moves = moveList(s, side);
  if (!moves.length) return 0;
  // A drop that makes four ends it now.
  for (const m of moves) if (m < C && dropWins(s, m, side)) return WIN_VALUE - ply;
  if (depth <= 0) return evaluate(s, side);
  const key = hashKey(s, side);
  const entry = s.tt.get(key);
  const alpha0 = alpha;
  if (entry && entry.depth >= depth) {
    if (entry.bound === Bound.Exact) return entry.value;
    if (entry.bound === Bound.Lower && entry.value >= beta) return entry.value;
    if (entry.bound === Bound.Upper && entry.value <= alpha) return entry.value;
  }
  if (entry && entry.best > 0 && entry.best < moves.length) {
    const first = moves[entry.best];
    moves.splice(entry.best, 1);
    moves.unshift(first);
  }
  let best = -Infinity;
  let bestMove = moves[0];
  for (const m of moves) {
    const saved = make(s, m, side);
    let v: number;
    const popped = m >= C ? popWinner(s, side) : 0;
    if (popped) v = popped === side ? WIN_VALUE - ply : -(WIN_VALUE - ply);
    else v = -negamax(s, -side, depth - 1, -beta, -alpha, ply + 1);
    undo(s, m, saved);
    if (s.aborted) return 0;
    if (v > best) {
      best = v;
      bestMove = m;
    }
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  if (s.tt.size < TT_LIMIT) {
    const bound = best <= alpha0 ? Bound.Upper : best >= beta ? Bound.Lower : Bound.Exact;
    s.tt.set(key, { depth, value: best, bound, best: moveList(s, side).indexOf(bestMove) });
  }
  return best;
}

/** Search depth (plies) by level; hard deepens until its node budget runs out. */
const DEPTH: Record<DropFourLevel, number> = { easy: 2, medium: 4, hard: 42 };
const NODE_BUDGET: Record<DropFourLevel, number> = { easy: 2_000, medium: 12_000, hard: 45_000 };
/** Chance in ten that the computer plays any move at all instead of its best one. */
const SLIP: Record<DropFourLevel, number> = { easy: 3, medium: 1, hard: 0 };

const toMove = (m: number): DropFourMove => (m < C ? { col: m } : { col: m - C, pop: true });

/** The computer's move (as side -1). Deterministic for a seed and ply, so the server's replay matches. */
export function chooseDropFourMove(board: readonly DropFourCell[], level: DropFourLevel, seed: string, plies: number, popOut = false): DropFourMove {
  const rng = createRng(`${seed}|${plies}`).fork('drop-four-cpu');
  const discs = board.filter((c) => c !== 0).length;
  // Without pops, the side to move goes first when the disc count is even.
  const s = startSearch(board, popOut, discs % 2 === 0 ? -1 : 1, NODE_BUDGET[level]);
  let moves = moveList(s, -1);
  if (moves.length <= 1) return toMove(moves[0]);
  // Always take a four that's there.
  for (const m of moves) if (m < C && dropWins(s, m, -1)) return toMove(m);
  if (rng.int(10) < SLIP[level]) return toMove(rng.pick(moves));
  // Break ties between equal moves differently from game to game, keeping the middle-first order.
  moves = moves.map((m, i) => ({ m, k: i * 4 + rng.int(3) })).sort((x, y) => x.k - y.k).map((x) => x.m);
  let best = moves[0];
  const empty = board.filter((c) => c === 0).length;
  for (let depth = 1; depth <= DEPTH[level]; depth++) {
    let bestHere = moves[0];
    let bestValue = -Infinity;
    for (const m of moves) {
      const saved = make(s, m, -1);
      const popped = m >= C ? popWinner(s, -1) : 0;
      const v = popped ? popped * -WIN_VALUE : -negamax(s, 1, depth - 1, -Infinity, -bestValue, 1);
      undo(s, m, saved);
      if (s.aborted) break;
      if (v > bestValue) {
        bestValue = v;
        bestHere = m;
      }
    }
    if (s.aborted) break;
    best = bestHere;
    // Search the best move first next time round.
    moves = [best, ...moves.filter((m) => m !== best)];
    if (Math.abs(bestValue) > WIN_VALUE / 2) break;
    if (!popOut && depth >= empty) break;
  }
  return toMove(best);
}

// ---------------------------------------------------------------- Game

const positionKey = (board: readonly DropFourCell[]) => board.map((c) => c + 1).join('');
const sameMove = (a: DropFourMove, b: DropFourMove) => a.col === b.col && !!a.pop === !!b.pop;

function turn(state: DropFourState, side: 1 | -1, m: DropFourMove): DropFourState {
  const row = m.pop ? -1 : dropRow(state.board, m.col);
  const board = applyDropFour(state.board, m, side);
  const by = side === 1 ? ('you' as const) : ('cpu' as const);
  const next: DropFourState = {
    ...state,
    board,
    plies: state.plies + 1,
    moves: state.moves + (side === 1 ? 1 : 0),
    lastMoves: [...state.lastMoves, { col: m.col, row, pop: !!m.pop, by }].slice(-6),
    line: undefined,
  };
  const won = winner(board, m, side, row);
  if (won) return { ...next, over: true, outcome: won.side === 1 ? 'win' : 'loss', endReason: 'four', line: won.line };
  if (dropFourMoves(board, -side, state.popOut).length === 0) return { ...next, over: true, outcome: 'draw', endReason: state.popOut ? 'no_moves' : 'full' };
  return next;
}

const legal = (state: DropFourState, m: DropFourMove) => !state.over && dropFourMoves(state.board, 1, state.popOut).some((x) => sameMove(x, m));

export const dropFourRules: GameRules<DropFourConfig, DropFourState, DropFourAction, DropFourResult> = {
  gameId: DROP_FOUR_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('popOut', 'Pop out: you may remove your own bottom disc', false)],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), popOut: readBool(config, 'popOut', false) };
  },

  init(seed, config) {
    return { level: config.level, popOut: config.popOut, seed, board: Array(DROP_CELLS).fill(0) as DropFourCell[], moves: 0, plies: 0, lastMoves: [], seen: [], over: false, elapsedMs: 0 };
  },

  parseAction(type, payload) {
    if (type !== 'MOVE' || !isRecord(payload) || !isNonNegativeInt(payload.col) || payload.col >= DROP_COLS) return null;
    if (payload.pop !== undefined && typeof payload.pop !== 'boolean') return null;
    return { type: 'MOVE', payload: payload.pop ? { col: payload.col, pop: true } : { col: payload.col } };
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    if (!legal(state, action.payload)) return state;
    let next = turn(state, 1, action.payload);
    if (next.over) return next;
    // The computer answers straight away, inside the same deterministic step.
    next = turn(next, -1, chooseDropFourMove(next.board, next.level, next.seed, next.plies, next.popOut));
    if (next.over || !next.popOut) return next;
    const key = positionKey(next.board);
    const repeats = next.seen.filter((k) => k === key).length;
    next = { ...next, seen: [...next.seen, key] };
    if (repeats >= 2) return { ...next, over: true, outcome: 'draw', endReason: 'repetition' };
    if (next.moves >= DROP_MAX_MOVES) return { ...next, over: true, outcome: 'draw', endReason: 'move_limit' };
    return next;
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    const points = state.outcome === 'win' ? WIN_POINTS + Math.max(0, SPEED_BONUS - 12 * state.moves) : state.outcome === 'draw' ? DRAW_POINTS : Math.min(120, 5 * state.moves);
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.plies / DROP_CELLS)),

  achievements: [
    { id: 'drop4_first_win', name: 'Four down', description: 'Win a game', earned: (r) => r.outcome === 'win' },
    { id: 'drop4_hard_win', name: 'Gravity master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'drop4_pop_win', name: 'Pop star', description: 'Win a pop out game', earned: (r) => r.outcome === 'win' && r.popOut },
  ],

  result: (state) => ({ outcome: state.outcome ?? 'draw', moves: state.moves, level: state.level, popOut: state.popOut }),

  limits: { maxActions: 250, maxDurationMs: () => 30 * 60 * 1000, minActionIntervalMs: 200, allowPause: true },

  race: { ranking: 'score_then_time' },

  // Nothing is hidden, but the seed would let a battle opponent predict the computer, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      if (!legal(state, action.payload)) return null;
      let next = turn(state, 1, action.payload);
      if (!next.over && next.popOut) {
        // Positions are kept with whose turn it is: O when the opponent is to move.
        const key = `O${positionKey(next.board)}`;
        const repeats = next.seen.filter((k) => k === key).length;
        next = { ...next, seen: [...next.seen, key] };
        if (repeats >= 2) next = { ...next, over: true, outcome: 'draw', endReason: 'repetition' };
        else if (next.plies >= DROP_MAX_MOVES * 2) next = { ...next, over: true, outcome: 'draw', endReason: 'move_limit' };
      }
      return { state: next, turnOver: true };
    },
    flip: flipDropFour,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** The game from the other player's side: the colours swap. */
export function flipDropFour(state: DropFourState): DropFourState {
  const flipKey = (k: string) => k.replace(/[02OY]/g, (ch) => ({ '0': '2', '2': '0', O: 'Y', Y: 'O' })[ch] as string);
  return {
    ...state,
    board: state.board.map((c) => (c === 0 ? 0 : -c)) as DropFourCell[],
    seen: state.seen.map(flipKey),
    lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by) })),
    outcome: flipOutcome(state.outcome),
  };
}

/** Your legal moves now (empty once the game is over). */
export function dropFourPlayerMoves(state: DropFourState): DropFourMove[] {
  return state.over ? [] : dropFourMoves(state.board, 1, state.popOut);
}
