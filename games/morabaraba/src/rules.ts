import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const MORABARABA_GAME_ID = 'game_morabaraba_001';

/**
 * Morabaraba, the South African mill game, as played under the Mind Sports South Africa rules.
 *
 * The board is three squares, one inside the other, with 24 points: the corners and the middle of
 * each side. Lines join each point to its neighbours on its square, the middles of the sides
 * across the squares, and the corners across the squares (the diagonals). Points are numbered
 * square by square from the outside (0 outer, 1 middle, 2 inner), each clockwise from the top
 * left corner: point = square * 8 + k, with k = 0 top left, 1 top middle, 2 top right,
 * 3 right middle, 4 bottom right, 5 bottom middle, 6 bottom left, 7 left middle.
 *
 * Each side has 12 pieces ("cows"). First the pieces are placed one at a time; then a turn moves
 * a piece along a line to the next empty point. A side down to three pieces may fly: move a piece
 * to any empty point. Three of your pieces along a line make a mill, and a move that makes a mill
 * takes ("shoots") one of the opponent's pieces, but not one in a mill unless every one of them
 * is. A side left with two pieces, or with no move, loses. The player always goes first.
 */

export type MoraLevel = 'easy' | 'medium' | 'hard';
export type MoraSide = 1 | -1;
export type MoraCell = -1 | 0 | 1;

export const MORA_POINTS = 24;
export const MORA_PIECES = 12;

const K_XY: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0.5, 0],
  [1, 0],
  [1, 0.5],
  [1, 1],
  [0.5, 1],
  [0, 1],
  [0, 0.5],
];

/** Where each point sits on the board, from 0 to 1 across and down (for the views). */
export const MORA_LAYOUT: ReadonlyArray<readonly [number, number]> = Array.from({ length: MORA_POINTS }, (_, p) => {
  const off = Math.floor(p / 8) / 6;
  const [x, y] = K_XY[p % 8];
  return [off + x * (1 - 2 * off), off + y * (1 - 2 * off)] as const;
});

/** The 20 mills: four sides of each square, and the eight lines across the squares. */
export const MORA_MILLS: ReadonlyArray<readonly [number, number, number]> = [
  ...[0, 1, 2].flatMap((s) => [0, 2, 4, 6].map((k) => [s * 8 + k, s * 8 + k + 1, s * 8 + ((k + 2) % 8)] as const)),
  ...Array.from({ length: 8 }, (_, k) => [k, 8 + k, 16 + k] as const),
];

/** The lines drawn on the board: the three squares' sides and the eight lines across them. */
export const MORA_LINES: ReadonlyArray<readonly [number, number]> = MORA_MILLS.map(([a, , c]) => [a, c] as const);

const NEIGHBOURS: number[][] = Array.from({ length: MORA_POINTS }, (_, p) => {
  const s = Math.floor(p / 8);
  const k = p % 8;
  const out = [s * 8 + ((k + 1) % 8), s * 8 + ((k + 7) % 8)];
  if (s > 0) out.push(p - 8);
  if (s < 2) out.push(p + 8);
  return out;
});

const MILLS_AT: number[][][] = Array.from({ length: MORA_POINTS }, (_, p) => MORA_MILLS.filter((m) => m.includes(p)).map((m) => m.slice()));

export interface MoraConfig {
  level: MoraLevel;
  /** A side down to three pieces may fly to any empty point (on by default). */
  flying: boolean;
  /** Pieces standing in a mill can't be shot while the side has others (on by default). */
  millsSafe: boolean;
}

/** The rules switched on or off before the game; a missing one is on. */
export interface MoraRules {
  flying?: boolean;
  millsSafe?: boolean;
}

/**
 * A move as tapped: [to] to place, [from, to] to move, with the shot piece added at the end when
 * the move makes a mill ([to, shot] or [from, to, shot]).
 */
export type MoraPath = number[];

export interface MoraPlayed {
  path: MoraPath;
  by: 'you' | 'cpu';
  /** True when the move made a mill and shot a piece. */
  shot: boolean;
}

export interface MoraState {
  level: MoraLevel;
  /** The "flying" switch picked before the game; read as on when missing. */
  flying: boolean;
  /** The "pieces in a mill are safe" switch; read as on when missing. */
  millsSafe?: boolean;
  seed: string;
  board: MoraCell[];
  /** Pieces each side has placed so far: [you, computer]. */
  placed: [number, number];
  /** Pieces each side has shot: [you, computer]. */
  captured: [number, number];
  /** Your moves (placements included). */
  moves: number;
  plies: number;
  /** Your moves in a row with both sides on three pieces and nothing shot: ten of them is a draw. */
  quiet: number;
  /** Positions seen since placing finished, with you to move: a third repeat is a draw. */
  seen: string[];
  lastMoves: MoraPlayed[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  endReason?: 'too_few_pieces' | 'no_moves' | 'board_full' | 'repetition' | 'three_each' | 'move_limit';
  /** The mill made by the latest move that shot a piece. */
  line?: number[];
  elapsedMs: number;
}

export interface MoraResult {
  outcome: 'win' | 'loss' | 'draw';
  moves: number;
  captured: number;
  lost: number;
  level: MoraLevel;
}

export type MoraAction = RulesAction<'MOVE', { path: MoraPath }>;

const LOG_SIZE = 6;
/** Your moves (placements included) before a game is called a draw. */
export const MORA_MAX_MOVES = 150;
/** With both sides on three pieces, this many of your moves without a shot is a draw. */
export const MORA_THREE_EACH_MOVES = 10;
const LEVEL_MULTIPLIER: Record<MoraLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
/** Plies the computer looks ahead, and the most positions it looks at for one move. */
const DEPTH: Record<MoraLevel, number> = { easy: 1, medium: 2, hard: 4 };
const NODE_BUDGET: Record<MoraLevel, number> = { easy: 400, medium: 2500, hard: 8000 };
/** Chance in ten that the computer plays any move at all instead of its best one. */
const SLIP: Record<MoraLevel, number> = { easy: 4, medium: 1, hard: 0 };
const WIN_POINTS = 800;
const DRAW_POINTS = 250;
/** A quick win scores up to this much more: 5 less for each of your moves. */
const SPEED_BONUS = 400;

// ---------------------------------------------------------------- Mills and moves

/** The mill of `side` through `p`, if any (the board already has the piece there). */
export function moraMillAt(board: readonly MoraCell[], p: number, side: MoraSide): number[] | undefined {
  return MILLS_AT[p].find((m) => m.every((q) => board[q] === side));
}

const count = (board: readonly MoraCell[], side: MoraSide) => board.reduce<number>((n, c) => n + (c === side ? 1 : 0), 0);
const placing = (placed: readonly number[], side: MoraSide) => placed[side === 1 ? 0 : 1] < MORA_PIECES;

/** The rules of a game in progress. */
export const moraSwitches = (state: Pick<MoraState, 'flying' | 'millsSafe'>): MoraRules => ({ flying: state.flying !== false, millsSafe: state.millsSafe !== false });

/**
 * The opponent pieces `side` may shoot: any not in a mill, or any at all when every one is.
 * With `millsSafe` false, any piece at all.
 */
export function moraTargets(board: readonly MoraCell[], side: MoraSide, millsSafe = true): number[] {
  const all: number[] = [];
  const free: number[] = [];
  for (let p = 0; p < MORA_POINTS; p++) {
    if (board[p] !== -side) continue;
    all.push(p);
    if (!moraMillAt(board, p, -side as MoraSide)) free.push(p);
  }
  return free.length && millsSafe ? free : all;
}

/** Every legal move for `side`, as tap paths, under the rules switched on or off before the game. */
export function moraMoves(board: readonly MoraCell[], placed: readonly number[], side: MoraSide, rules: MoraRules = {}): MoraPath[] {
  const out: MoraPath[] = [];
  const work = board.slice() as MoraCell[];
  const targets = moraTargets(board, side, rules.millsSafe !== false);
  const add = (head: number[], to: number) => {
    work[to] = side;
    if (moraMillAt(work, to, side) && targets.length) for (const v of targets) out.push([...head, v]);
    else out.push(head);
    work[to] = 0;
  };
  if (placing(placed, side)) {
    for (let p = 0; p < MORA_POINTS; p++) if (board[p] === 0) add([p], p);
    return out;
  }
  const flying = rules.flying !== false && count(board, side) === 3;
  for (let from = 0; from < MORA_POINTS; from++) {
    if (board[from] !== side) continue;
    work[from] = 0;
    if (flying) {
      for (let to = 0; to < MORA_POINTS; to++) if (board[to] === 0) add([from, to], to);
    } else for (const to of NEIGHBOURS[from]) if (board[to] === 0) add([from, to], to);
    work[from] = side;
  }
  return out;
}

/** True when a path ends with a shot piece (it lists one point more than a plain move). */
const shoots = (path: readonly number[], wasPlacing: boolean) => path.length === (wasPlacing ? 2 : 3);

export function applyMoraMove(board: readonly MoraCell[], path: MoraPath, side: MoraSide, wasPlacing: boolean): MoraCell[] {
  const next = board.slice() as MoraCell[];
  if (wasPlacing) next[path[0]] = side;
  else {
    next[path[0]] = 0;
    next[path[1]] = side;
  }
  if (shoots(path, wasPlacing)) next[path[path.length - 1]] = 0;
  return next;
}

/** Pieces a side has, on the board and still to place. */
const strength = (board: readonly MoraCell[], placed: readonly number[], side: MoraSide) => count(board, side) + MORA_PIECES - placed[side === 1 ? 0 : 1];

const samePath = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((p, i) => p === b[i]);
const nextPlaced = (placed: [number, number], side: MoraSide, wasPlacing: boolean): [number, number] =>
  wasPlacing ? (side === 1 ? [placed[0] + 1, placed[1]] : [placed[0], placed[1] + 1]) : placed;

// ---------------------------------------------------------------- Computer player

const WIN_VALUE = 100_000;

interface SearchCtx {
  nodes: number;
  budget: number;
  rules: MoraRules;
}

/** Mills `side` has, and lines where it has two and the third point is empty. */
function lineValue(board: readonly MoraCell[], side: MoraSide): number {
  let v = 0;
  for (const m of MORA_MILLS) {
    let mine = 0;
    let empty = 0;
    for (const p of m) {
      if (board[p] === side) mine++;
      else if (board[p] === 0) empty++;
    }
    if (mine === 3) v += 6;
    else if (mine === 2 && empty === 1) v += 10;
  }
  return v;
}

/** Steps open to `side` (not counting flying). */
function mobility(board: readonly MoraCell[], side: MoraSide): number {
  let n = 0;
  for (let p = 0; p < MORA_POINTS; p++) if (board[p] === side) for (const q of NEIGHBOURS[p]) if (board[q] === 0) n++;
  return n;
}

function evaluate(board: readonly MoraCell[], placed: readonly number[], side: MoraSide): number {
  const other = -side as MoraSide;
  const material = strength(board, placed, side) - strength(board, placed, other);
  return material * 100 + lineValue(board, side) - lineValue(board, other) + (mobility(board, side) - mobility(board, other)) * 2;
}

/** Moves that shoot a piece first, so the search cuts off sooner. */
const ordered = (moves: MoraPath[], wasPlacing: boolean) => [...moves.filter((m) => shoots(m, wasPlacing)), ...moves.filter((m) => !shoots(m, wasPlacing))];

function negamax(board: MoraCell[], placed: [number, number], side: MoraSide, depth: number, alpha: number, beta: number, ply: number, ctx: SearchCtx): number {
  ctx.nodes++;
  if (strength(board, placed, side) < 3) return -WIN_VALUE + ply;
  const moves = moraMoves(board, placed, side, ctx.rules);
  if (moves.length === 0) return board.includes(0) ? -WIN_VALUE + ply : 0;
  if (depth <= 0 || ctx.nodes >= ctx.budget) return evaluate(board, placed, side);
  const wasPlacing = placing(placed, side);
  let value = -Infinity;
  for (const m of ordered(moves, wasPlacing)) {
    const v = -negamax(applyMoraMove(board, m, side, wasPlacing), nextPlaced(placed, side, wasPlacing), -side as MoraSide, depth - 1, -beta, -alpha, ply + 1, ctx);
    if (v > value) value = v;
    if (value > alpha) alpha = value;
    if (alpha >= beta) break;
  }
  return value;
}

/** The computer's move. Deterministic for a seed and ply, so the server's replay matches. */
export function chooseMoraMove(board: MoraCell[], placed: [number, number], level: MoraLevel, seed: string, plies: number, rules: MoraRules = {}): MoraPath {
  const rng = createRng(`${seed}|${plies}`).fork('mora-cpu');
  const moves = rng.shuffle(moraMoves(board, placed, -1, rules));
  if (moves.length <= 1) return moves[0];
  if (rng.int(10) < SLIP[level]) return moves[0];
  const wasPlacing = placing(placed, -1);
  const ctx: SearchCtx = { nodes: 0, budget: NODE_BUDGET[level], rules };
  let best = moves[0];
  let bestValue = -Infinity;
  for (const m of ordered(moves, wasPlacing)) {
    const value = -negamax(applyMoraMove(board, m, -1, wasPlacing), nextPlaced(placed, -1, wasPlacing), 1, DEPTH[level] - 1, -Infinity, -bestValue, 1, ctx);
    if (value > bestValue) {
      bestValue = value;
      best = m;
    }
  }
  return best;
}

// ---------------------------------------------------------------- Game

const positionKey = (board: readonly MoraCell[]) => board.map((c) => c + 1).join('');

function ply(state: MoraState, side: MoraSide, path: MoraPath): MoraState {
  const wasPlacing = placing(state.placed, side);
  const board = applyMoraMove(state.board, path, side, wasPlacing);
  const placed = nextPlaced(state.placed, side, wasPlacing);
  const shot = shoots(path, wasPlacing);
  const captured: [number, number] = shot ? (side === 1 ? [state.captured[0] + 1, state.captured[1]] : [state.captured[0], state.captured[1] + 1]) : state.captured;
  const to = wasPlacing ? path[0] : path[1];
  const next: MoraState = {
    ...state,
    board,
    placed,
    captured,
    plies: state.plies + 1,
    line: shot ? moraMillAt(board, to, side) : undefined,
    lastMoves: [...state.lastMoves, { path: path.slice(), by: side === 1 ? ('you' as const) : ('cpu' as const), shot }].slice(-LOG_SIZE),
  };
  const other = -side as MoraSide;
  const outcome = side === 1 ? 'win' : 'loss';
  if (strength(board, placed, other) < 3) return { ...next, over: true, outcome, endReason: 'too_few_pieces' };
  if (moraMoves(board, placed, other, moraSwitches(state)).length === 0) {
    // All 24 points filled with nothing shot: nobody can move, and the game is drawn.
    if (!board.includes(0)) return { ...next, over: true, outcome: 'draw', endReason: 'board_full' };
    return { ...next, over: true, outcome, endReason: 'no_moves' };
  }
  return next;
}

export const morabarabaRules: GameRules<MoraConfig, MoraState, MoraAction, MoraResult> = {
  gameId: MORABARABA_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('flying', 'Fly with three pieces left'), ruleSwitch('millsSafe', 'Pieces in a mill are safe')],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), flying: readBool(config, 'flying', true), millsSafe: readBool(config, 'millsSafe', true) };
  },

  init(seed, config) {
    return {
      level: config.level,
      flying: config.flying,
      millsSafe: config.millsSafe,
      seed,
      board: Array(MORA_POINTS).fill(0) as MoraCell[],
      placed: [0, 0],
      captured: [0, 0],
      moves: 0,
      plies: 0,
      quiet: 0,
      seen: [],
      lastMoves: [],
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if (type !== 'MOVE' || !isRecord(payload) || !Array.isArray(payload.path)) return null;
    const path = payload.path;
    if (path.length < 1 || path.length > 3 || !path.every((p) => isNonNegativeInt(p) && p < MORA_POINTS)) return null;
    return { type: 'MOVE', payload: { path: path.slice() as number[] } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    if (state.over) return state;
    const path = action.payload.path;
    if (!moraMoves(state.board, state.placed, 1, moraSwitches(state)).some((m) => samePath(m, path))) return state;
    const before = state.captured[0] + state.captured[1];
    let next = ply({ ...state, moves: state.moves + 1 }, 1, path);
    if (next.over) return next;
    // The computer answers straight away, inside the same deterministic step.
    const yourLine = next.line;
    next = ply(next, -1, chooseMoraMove(next.board, next.placed, next.level, next.seed, next.plies, moraSwitches(next)));
    // Keep your mill on show unless the computer's move made one of its own.
    if (!next.line && yourLine && yourLine.every((p) => next.board[p] === 1)) next = { ...next, line: yourLine };
    if (next.over) return next;
    if (next.placed[0] === MORA_PIECES && next.placed[1] === MORA_PIECES) {
      const key = positionKey(next.board);
      const repeats = next.seen.filter((k) => k === key).length;
      next = { ...next, seen: [...next.seen, key] };
      if (repeats >= 2) return { ...next, over: true, outcome: 'draw', endReason: 'repetition' };
      const threeEach = count(next.board, 1) === 3 && count(next.board, -1) === 3;
      const quiet = threeEach && next.captured[0] + next.captured[1] === before ? next.quiet + 1 : 0;
      next = { ...next, quiet };
      if (quiet >= MORA_THREE_EACH_MOVES) return { ...next, over: true, outcome: 'draw', endReason: 'three_each' };
    }
    if (next.moves >= MORA_MAX_MOVES) return { ...next, over: true, outcome: 'draw', endReason: 'move_limit' };
    return next;
  },

  isOver: (state) => state.over,

  score: (state) => {
    if (!state.over) return 0;
    const taken = state.captured[0];
    const left = MORA_PIECES - state.captured[1];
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
    { id: 'morabaraba_first_win', name: 'First win', description: 'Win a game', earned: (r) => r.outcome === 'win' },
    { id: 'morabaraba_hard_win', name: 'Master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'morabaraba_flawless', name: 'Flawless', description: 'Win without losing a piece', earned: (r) => r.outcome === 'win' && r.lost === 0 },
  ],

  result: (state) => ({ outcome: state.outcome ?? 'draw', moves: state.moves, captured: state.captured[0], lost: state.captured[1], level: state.level }),

  limits: {
    maxActions: 300,
    maxDurationMs: () => 45 * 60 * 1000,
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
      if (!moraMoves(state.board, state.placed, 1, moraSwitches(state)).some((m) => samePath(m, path))) return null;
      const before = state.captured[0] + state.captured[1];
      let next = ply({ ...state, moves: state.moves + 1 }, 1, path);
      if (next.over) return { state: next, turnOver: true };
      if (next.placed[0] === MORA_PIECES && next.placed[1] === MORA_PIECES) {
        // Positions are kept with whose turn it is: O when the opponent is to move.
        const key = `O${positionKey(next.board)}`;
        const repeats = next.seen.filter((k) => k === key).length;
        next = { ...next, seen: [...next.seen, key] };
        if (repeats >= 2) return { state: { ...next, over: true, outcome: 'draw', endReason: 'repetition' }, turnOver: true };
        const threeEach = count(next.board, 1) === 3 && count(next.board, -1) === 3;
        const quiet = threeEach && next.captured[0] + next.captured[1] === before ? next.quiet + 1 : 0;
        next = { ...next, quiet };
        // Solo counts rounds; here each player's move counts, so the limit is doubled.
        if (quiet >= MORA_THREE_EACH_MOVES * 2) return { state: { ...next, over: true, outcome: 'draw', endReason: 'three_each' }, turnOver: true };
      }
      if (next.plies >= MORA_MAX_MOVES * 2) next = { ...next, over: true, outcome: 'draw', endReason: 'move_limit' };
      return { state: next, turnOver: true };
    },
    flip: flipMorabaraba,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** The player's legal moves now (empty when the game is over); the views use them to highlight points. */
export function moraPlayerMoves(state: MoraState): MoraPath[] {
  return state.over ? [] : moraMoves(state.board, state.placed, 1, moraSwitches(state));
}

/** True while the player is still placing pieces. */
export const moraPlacing = (state: MoraState) => placing(state.placed, 1);

/** The game from the other player's side: the colours swap. */
export function flipMorabaraba(state: MoraState): MoraState {
  const flipKey = (k: string) => k.replace(/[02OY]/g, (ch) => ({ '0': '2', '2': '0', O: 'Y', Y: 'O' })[ch] as string);
  return {
    ...state,
    board: state.board.map((c) => (c === 0 ? 0 : -c)) as MoraCell[],
    placed: [state.placed[1], state.placed[0]],
    captured: [state.captured[1], state.captured[0]],
    seen: state.seen.map(flipKey),
    lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by) })),
    outcome: flipOutcome(state.outcome),
  };
}
