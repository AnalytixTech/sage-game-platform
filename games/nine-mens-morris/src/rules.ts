import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const NINE_MENS_MORRIS_GAME_ID = 'game_nine_mens_morris_001';

/**
 * Nine Men's Morris, the old European mill game.
 *
 * The board is three squares, one inside the other, with 24 points: the corners and the middle of
 * each side. Lines join each point to its neighbours on its square, and the middles of the sides
 * across the squares (there are no diagonals). Points are numbered square by square from the
 * outside (0 outer, 1 middle, 2 inner), each clockwise from the top left corner:
 * point = square * 8 + k, with k = 0 top left, 1 top middle, 2 top right, 3 right middle,
 * 4 bottom right, 5 bottom middle, 6 bottom left, 7 left middle.
 *
 * Each side has nine pieces. First they are placed one at a time on empty points; then a turn moves
 * a piece along a line to the next empty point. A side down to three pieces may fly to any empty
 * point (switch "flying"). Three of your pieces along a line make a mill, and the move that makes
 * one removes an opponent piece: not one standing in a mill while they have others (switch
 * "millsSafe"). A side left with two pieces, or with no move, loses. A position seen three times,
 * or 50 of your moves in a row with nothing removed after placing, is a draw. You always go first.
 */

export type NmmLevel = 'easy' | 'medium' | 'hard';
export type NmmSide = 1 | -1;
export type NmmCell = -1 | 0 | 1;

export const NMM_POINTS = 24;
export const NMM_PIECES = 9;
/** Your moves in a row with nothing removed, once every piece is placed, before the game is drawn. */
export const NMM_QUIET_MOVES = 50;
/** Your moves (placements included) before a game is called a draw. */
export const NMM_MAX_MOVES = 150;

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
export const NMM_LAYOUT: ReadonlyArray<readonly [number, number]> = Array.from({ length: NMM_POINTS }, (_, p) => {
  const off = Math.floor(p / 8) / 6;
  const [x, y] = K_XY[p % 8];
  return [off + x * (1 - 2 * off), off + y * (1 - 2 * off)] as const;
});

/** The 16 mills: four sides of each square, and the four lines across the middles. */
export const NMM_MILLS: ReadonlyArray<readonly [number, number, number]> = [
  ...[0, 1, 2].flatMap((s) => [0, 2, 4, 6].map((k) => [s * 8 + k, s * 8 + k + 1, s * 8 + ((k + 2) % 8)] as const)),
  ...[1, 3, 5, 7].map((k) => [k, 8 + k, 16 + k] as const),
];

/** The lines drawn on the board. */
export const NMM_LINES: ReadonlyArray<readonly [number, number]> = NMM_MILLS.map(([a, , c]) => [a, c] as const);

export const NMM_NEIGHBOURS: ReadonlyArray<readonly number[]> = Array.from({ length: NMM_POINTS }, (_, p) => {
  const s = Math.floor(p / 8);
  const k = p % 8;
  const out = [s * 8 + ((k + 1) % 8), s * 8 + ((k + 7) % 8)];
  if (k % 2 === 1) {
    if (s > 0) out.push(p - 8);
    if (s < 2) out.push(p + 8);
  }
  return out;
});

const MILLS_AT: number[][][] = Array.from({ length: NMM_POINTS }, (_, p) => NMM_MILLS.filter((m) => m.includes(p)).map((m) => m.slice()));

export interface NmmConfig {
  level: NmmLevel;
  /** A side down to three pieces may fly to any empty point (on by default). */
  flying: boolean;
  /** Pieces standing in a mill can't be removed while the side has others (on by default). */
  millsSafe: boolean;
}

/** The rules switched on or off before the game; a missing one is on. */
export interface NmmRules {
  flying?: boolean;
  millsSafe?: boolean;
}

/** A move as tapped: [to] to place, [from, to] to move, with the removed piece added at the end when it makes a mill. */
export type NmmPath = number[];

export interface NmmPlayed {
  path: NmmPath;
  by: 'you' | 'cpu';
  /** True when the move made a mill and removed a piece. */
  took: boolean;
}

export interface NmmState {
  level: NmmLevel;
  flying: boolean;
  millsSafe: boolean;
  seed: string;
  board: NmmCell[];
  /** Pieces each side has placed so far: [you, computer]. */
  placed: [number, number];
  /** Pieces each side has removed: [you, computer]. */
  captured: [number, number];
  /** Your moves (placements included). */
  moves: number;
  plies: number;
  /** Moves in a row (rounds solo, each player's move in two-player games) with nothing removed after placing. */
  quiet: number;
  /** Positions seen after placing finished, marked with who is to move: a third repeat is a draw. */
  seen: string[];
  lastMoves: NmmPlayed[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  endReason?: 'too_few_pieces' | 'no_moves' | 'repetition' | 'quiet' | 'move_limit';
  /** The mill made by the latest move that removed a piece. */
  line?: number[];
  elapsedMs: number;
}

export interface NmmResult {
  outcome: 'win' | 'loss' | 'draw';
  moves: number;
  captured: number;
  lost: number;
  level: NmmLevel;
}

export type NmmAction = RulesAction<'MOVE', { path: NmmPath }>;

const LOG_SIZE = 6;
const LEVEL_MULTIPLIER: Record<NmmLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
/** Deepest search, and the most positions looked at for one move. */
const DEPTH: Record<NmmLevel, number> = { easy: 1, medium: 3, hard: 8 };
const NODE_BUDGET: Record<NmmLevel, number> = { easy: 300, medium: 3000, hard: 14000 };
/** Chance in ten that the computer plays any move at all instead of its best one. */
const SLIP: Record<NmmLevel, number> = { easy: 4, medium: 1, hard: 0 };
const WIN_POINTS = 800;
const DRAW_POINTS = 250;
const SPEED_BONUS = 400;

// ---------------------------------------------------------------- Mills and moves

/** The mill of `side` through `p`, if any (the board already has the piece there). */
export function nmmMillAt(board: readonly NmmCell[], p: number, side: NmmSide): number[] | undefined {
  return MILLS_AT[p].find((m) => m.every((q) => board[q] === side));
}

const count = (board: readonly NmmCell[], side: NmmSide) => board.reduce<number>((n, c) => n + (c === side ? 1 : 0), 0);
const placingFor = (placed: readonly number[], side: NmmSide) => placed[side === 1 ? 0 : 1] < NMM_PIECES;

/** The rules of a game in progress. */
export const nmmSwitches = (state: Partial<Pick<NmmState, 'flying' | 'millsSafe'>>): NmmRules => ({ flying: state.flying !== false, millsSafe: state.millsSafe !== false });

/** The opponent pieces `side` may remove: any not in a mill, or any at all when every one is (or when mills aren't safe). */
export function nmmTargets(board: readonly NmmCell[], side: NmmSide, millsSafe = true): number[] {
  const all: number[] = [];
  const free: number[] = [];
  for (let p = 0; p < NMM_POINTS; p++) {
    if (board[p] !== -side) continue;
    all.push(p);
    if (!nmmMillAt(board, p, -side as NmmSide)) free.push(p);
  }
  return free.length && millsSafe ? free : all;
}

/** Every legal move for `side`, as tap paths. */
export function nmmMoves(board: readonly NmmCell[], placed: readonly number[], side: NmmSide, rules: NmmRules = {}): NmmPath[] {
  const out: NmmPath[] = [];
  const work = board.slice() as NmmCell[];
  const targets = nmmTargets(board, side, rules.millsSafe !== false);
  const add = (head: number[], to: number) => {
    work[to] = side;
    if (targets.length && nmmMillAt(work, to, side)) for (const v of targets) out.push([...head, v]);
    else out.push(head);
    work[to] = 0;
  };
  if (placingFor(placed, side)) {
    for (let p = 0; p < NMM_POINTS; p++) if (board[p] === 0) add([p], p);
    return out;
  }
  const flying = rules.flying !== false && count(board, side) === 3;
  for (let from = 0; from < NMM_POINTS; from++) {
    if (board[from] !== side) continue;
    work[from] = 0;
    if (flying) {
      for (let to = 0; to < NMM_POINTS; to++) if (board[to] === 0) add([from, to], to);
    } else for (const to of NMM_NEIGHBOURS[from]) if (board[to] === 0) add([from, to], to);
    work[from] = side;
  }
  return out;
}

/** True when a path ends with a removed piece. */
export const nmmTakes = (path: readonly number[], wasPlacing: boolean) => path.length === (wasPlacing ? 2 : 3);

export function applyNmmMove(board: readonly NmmCell[], path: NmmPath, side: NmmSide, wasPlacing: boolean): NmmCell[] {
  const next = board.slice() as NmmCell[];
  if (wasPlacing) next[path[0]] = side;
  else {
    next[path[0]] = 0;
    next[path[1]] = side;
  }
  if (nmmTakes(path, wasPlacing)) next[path[path.length - 1]] = 0;
  return next;
}

/** Pieces a side has, on the board and still to place. */
const strength = (board: readonly NmmCell[], placed: readonly number[], side: NmmSide) => count(board, side) + NMM_PIECES - placed[side === 1 ? 0 : 1];

const samePath = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((p, i) => p === b[i]);
const nextPlaced = (placed: readonly number[], side: NmmSide, wasPlacing: boolean): [number, number] =>
  wasPlacing ? (side === 1 ? [placed[0] + 1, placed[1]] : [placed[0], placed[1] + 1]) : [placed[0], placed[1]];

// ---------------------------------------------------------------- Computer player

const WIN_VALUE = 100_000;

interface SearchCtx {
  nodes: number;
  budget: number;
  rules: NmmRules;
  stopped: boolean;
}

/** Mills `side` has, lines with two and an empty third, and open lines with one. */
function lineValue(board: readonly NmmCell[], side: NmmSide): number {
  let v = 0;
  for (const m of NMM_MILLS) {
    let mine = 0;
    let empty = 0;
    for (const p of m) {
      if (board[p] === side) mine++;
      else if (board[p] === 0) empty++;
    }
    if (mine === 3) v += 8;
    else if (mine === 2 && empty === 1) v += 12;
    else if (mine === 1 && empty === 2) v += 1;
  }
  return v;
}

function mobility(board: readonly NmmCell[], side: NmmSide): number {
  let n = 0;
  for (let p = 0; p < NMM_POINTS; p++) if (board[p] === side) for (const q of NMM_NEIGHBOURS[p]) if (board[q] === 0) n++;
  return n;
}

function evaluate(board: readonly NmmCell[], placed: readonly number[], side: NmmSide, rules: NmmRules): number {
  const other = -side as NmmSide;
  const material = strength(board, placed, side) - strength(board, placed, other);
  let v = material * 120 + lineValue(board, side) - lineValue(board, other);
  // Mobility matters only for sides that step (not for one that flies).
  const flies = (s: NmmSide) => rules.flying !== false && !placingFor(placed, s) && count(board, s) === 3;
  if (!flies(side) && !flies(other)) v += (mobility(board, side) - mobility(board, other)) * 4;
  return v;
}

/** Moves that remove a piece first, so the search cuts off sooner; `first` goes ahead of all. */
function ordered(moves: NmmPath[], wasPlacing: boolean, first?: NmmPath): NmmPath[] {
  const out = [...moves.filter((m) => nmmTakes(m, wasPlacing)), ...moves.filter((m) => !nmmTakes(m, wasPlacing))];
  if (first) {
    const i = out.findIndex((m) => samePath(m, first));
    if (i > 0) out.unshift(out.splice(i, 1)[0]);
  }
  return out;
}

function negamax(board: NmmCell[], placed: [number, number], side: NmmSide, depth: number, alpha: number, beta: number, ply: number, ctx: SearchCtx): number {
  ctx.nodes++;
  if (strength(board, placed, side) < 3) return -WIN_VALUE + ply;
  const moves = nmmMoves(board, placed, side, ctx.rules);
  if (moves.length === 0) return -WIN_VALUE + ply;
  if (depth <= 0) return evaluate(board, placed, side, ctx.rules);
  if (ctx.nodes >= ctx.budget) {
    ctx.stopped = true;
    return 0;
  }
  const wasPlacing = placingFor(placed, side);
  let value = -Infinity;
  for (const m of ordered(moves, wasPlacing)) {
    const v = -negamax(applyNmmMove(board, m, side, wasPlacing), nextPlaced(placed, side, wasPlacing), -side as NmmSide, depth - 1, -beta, -alpha, ply + 1, ctx);
    if (ctx.stopped) return 0;
    if (v > value) value = v;
    if (value > alpha) alpha = value;
    if (alpha >= beta) break;
  }
  return value;
}

/**
 * The move of `side` (the computer is -1). Iterative deepening alpha-beta within a node budget:
 * when the budget runs out mid-search, the deepest finished search's move is played.
 * Deterministic for a seed and ply, so the server's replay matches.
 */
export function chooseNmmMove(board: NmmCell[], placed: [number, number], level: NmmLevel, seed: string, plies: number, rules: NmmRules = {}, side: NmmSide = -1): NmmPath {
  const rng = createRng(`${seed}|${plies}`).fork('nine-mens-morris-cpu');
  const moves = rng.shuffle(nmmMoves(board, placed, side, rules));
  if (moves.length <= 1) return moves[0];
  if (rng.int(10) < SLIP[level]) return moves[0];
  const wasPlacing = placingFor(placed, side);
  const ctx: SearchCtx = { nodes: 0, budget: NODE_BUDGET[level], rules, stopped: false };
  let best = ordered(moves, wasPlacing)[0];
  for (let depth = 1; depth <= DEPTH[level]; depth++) {
    let iterBest = best;
    let bestValue = -Infinity;
    for (const m of ordered(moves, wasPlacing, best)) {
      const value = -negamax(applyNmmMove(board, m, side, wasPlacing), nextPlaced(placed, side, wasPlacing), -side as NmmSide, depth - 1, -Infinity, -bestValue, 1, ctx);
      if (ctx.stopped) break;
      if (value > bestValue) {
        bestValue = value;
        iterBest = m;
      }
    }
    // A cut-short search still counts when the previous best was searched first and then beaten.
    if (!ctx.stopped || bestValue > -Infinity) best = iterBest;
    if (ctx.stopped || Math.abs(bestValue) >= WIN_VALUE - 100) break;
  }
  return best;
}

// ---------------------------------------------------------------- Game

const positionKey = (board: readonly NmmCell[]) => board.map((c) => c + 1).join('');

function ply(state: NmmState, side: NmmSide, path: NmmPath): NmmState {
  const wasPlacing = placingFor(state.placed, side);
  const board = applyNmmMove(state.board, path, side, wasPlacing);
  const placed = nextPlaced(state.placed, side, wasPlacing);
  const took = nmmTakes(path, wasPlacing);
  const captured: [number, number] = took ? (side === 1 ? [state.captured[0] + 1, state.captured[1]] : [state.captured[0], state.captured[1] + 1]) : state.captured;
  const to = wasPlacing ? path[0] : path[1];
  const next: NmmState = {
    ...state,
    board,
    placed,
    captured,
    plies: state.plies + 1,
    line: took ? nmmMillAt(board, to, side) : undefined,
    lastMoves: [...state.lastMoves, { path: path.slice(), by: side === 1 ? ('you' as const) : ('cpu' as const), took }].slice(-LOG_SIZE),
  };
  const other = -side as NmmSide;
  const outcome = side === 1 ? 'win' : 'loss';
  if (strength(board, placed, other) < 3) return { ...next, over: true, outcome, endReason: 'too_few_pieces' };
  if (nmmMoves(board, placed, other, nmmSwitches(state)).length === 0) return { ...next, over: true, outcome, endReason: 'no_moves' };
  return next;
}

/** After a move once placing is over: count quiet moves and repeats (`mark` says who is to move). */
function drawCheck(next: NmmState, tookBefore: number, mark: string, quietLimit: number): NmmState {
  if (next.over || next.placed[0] < NMM_PIECES || next.placed[1] < NMM_PIECES) return next;
  const key = `${mark}${positionKey(next.board)}`;
  const repeats = next.seen.filter((k) => k === key).length;
  const quiet = next.captured[0] + next.captured[1] === tookBefore ? next.quiet + 1 : 0;
  const out: NmmState = { ...next, seen: [...next.seen, key].slice(-120), quiet };
  if (repeats >= 2) return { ...out, over: true, outcome: 'draw', endReason: 'repetition' };
  if (quiet >= quietLimit) return { ...out, over: true, outcome: 'draw', endReason: 'quiet' };
  return out;
}

export const nineMensMorrisRules: GameRules<NmmConfig, NmmState, NmmAction, NmmResult> = {
  gameId: NINE_MENS_MORRIS_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('flying', 'Flying with three pieces'), ruleSwitch('millsSafe', 'Pieces in a mill are safe')],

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
      board: Array(NMM_POINTS).fill(0) as NmmCell[],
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
    if (path.length < 1 || path.length > 3 || !path.every((p) => isNonNegativeInt(p) && p < NMM_POINTS)) return null;
    return { type: 'MOVE', payload: { path: path.slice() as number[] } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    if (state.over) return state;
    const path = action.payload.path;
    if (!nmmMoves(state.board, state.placed, 1, nmmSwitches(state)).some((m) => samePath(m, path))) return state;
    const before = state.captured[0] + state.captured[1];
    let next = ply({ ...state, moves: state.moves + 1 }, 1, path);
    if (next.over) return next;
    // The computer answers straight away, inside the same deterministic step.
    const yourLine = next.line;
    next = ply(next, -1, chooseNmmMove(next.board, next.placed, next.level, next.seed, next.plies, nmmSwitches(next)));
    if (!next.line && yourLine && yourLine.every((p) => next.board[p] === 1)) next = { ...next, line: yourLine };
    next = drawCheck(next, before, '', NMM_QUIET_MOVES);
    if (!next.over && next.moves >= NMM_MAX_MOVES) return { ...next, over: true, outcome: 'draw', endReason: 'move_limit' };
    return next;
  },

  isOver: (state) => state.over,

  score: (state) => {
    if (!state.over) return 0;
    const taken = state.captured[0];
    const left = NMM_PIECES - state.captured[1];
    const points =
      state.outcome === 'win'
        ? WIN_POINTS + Math.max(0, SPEED_BONUS - 5 * state.moves) + 25 * left
        : state.outcome === 'draw'
          ? DRAW_POINTS + 10 * taken
          : 10 * taken;
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, (state.captured[0] + state.captured[1]) / 14 + state.placed[0] / 40)),

  achievements: [
    { id: 'nmm_first_win', name: 'Miller', description: 'Win a game of Nine Men’s Morris', earned: (r) => r.outcome === 'win' },
    { id: 'nmm_hard_win', name: 'Master of the mill', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'nmm_untouched', name: 'Untouched', description: 'Win without losing a piece', earned: (r) => r.outcome === 'win' && r.lost === 0 },
    { id: 'nmm_grinder', name: 'Grinder', description: 'Remove seven pieces in one game', earned: (r) => r.captured >= 7 },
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
      if (!nmmMoves(state.board, state.placed, 1, nmmSwitches(state)).some((m) => samePath(m, path))) return null;
      const before = state.captured[0] + state.captured[1];
      let next = ply({ ...state, moves: state.moves + 1 }, 1, path);
      // Each player's move counts here, so the quiet limit is doubled. O marks the opponent to move.
      next = drawCheck(next, before, 'O', NMM_QUIET_MOVES * 2);
      if (!next.over && next.plies >= NMM_MAX_MOVES * 2) next = { ...next, over: true, outcome: 'draw', endReason: 'move_limit' };
      return { state: next, turnOver: true };
    },
    flip: flipNineMensMorris,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** The player's legal moves now (empty when the game is over). */
export function nmmPlayerMoves(state: NmmState): NmmPath[] {
  return state.over ? [] : nmmMoves(state.board, state.placed, 1, nmmSwitches(state));
}

/** True while the player is still placing pieces. */
export const nmmPlacing = (state: Pick<NmmState, 'placed'>) => placingFor(state.placed, 1);

/** True when the player is down to three pieces and may fly. */
export const nmmFlying = (state: Pick<NmmState, 'placed' | 'board' | 'flying'>) => state.flying !== false && !placingFor(state.placed, 1) && count(state.board, 1) === 3;

/** A seen-position key from the other seat: the colours swap, and so does whose turn it marks. */
const flipKey = (k: string) => {
  const marked = k.startsWith('O');
  const digits = (marked ? k.slice(1) : k).replace(/[02]/g, (ch) => (ch === '0' ? '2' : '0'));
  return marked ? digits : `O${digits}`;
};

/** The game from the other player's side: the colours swap. */
export function flipNineMensMorris(state: NmmState): NmmState {
  return {
    ...state,
    board: state.board.map((c) => (c === 0 ? 0 : -c)) as NmmCell[],
    placed: [state.placed[1], state.placed[0]],
    captured: [state.captured[1], state.captured[0]],
    seen: state.seen.map(flipKey),
    lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by) })),
    outcome: flipOutcome(state.outcome),
  };
}
