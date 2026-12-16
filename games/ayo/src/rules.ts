import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const AYO_GAME_ID = 'game_ayo_001';

/**
 * Ayo Olopon (Yoruba) and Oware (Akan): two-row mancala, 12 pits, 4 seeds each. The "store"
 * rule set is the six-pit game with a store at each end: seeds are sown into your own store as
 * they pass it (the opponent's store is skipped), a last seed in your store earns another turn,
 * a last seed in an empty pit of yours takes the seeds opposite, and the game ends once a row is
 * empty.
 *
 * Pits 0..5 are the player's row (drawn bottom, left to right) and 6..11 the computer's row
 * (drawn top, right to left). Seeds are sown counter-clockwise: pit i, then i + 1 (mod 12). In
 * the store rule set the player's store sits after pit 5 and the computer's after pit 11.
 */
export type AyoVariant = 'ayo' | 'oware' | 'store';
export const AYO_VARIANTS: readonly AyoVariant[] = ['ayo', 'oware', 'store'];
export type AyoLevel = 'easy' | 'medium' | 'hard';
export type AyoSide = 0 | 1;

export interface AyoConfig {
  variant: AyoVariant;
  level: AyoLevel;
  /** A side must sow seeds into an empty opposing row when it can (on by default). */
  mustFeed: boolean;
  /** A sowing of 12 or more seeds skips the pit it started from (on by default). */
  skipStart: boolean;
  /** Captures run back along the opponent's row through pits holding 2 or 3 (on by default). */
  chainCapture: boolean;
}

export interface AyoMove {
  by: 'you' | 'cpu';
  /** Board index 0..11 that was sown. */
  pit: number;
  captured: number;
  /** Store rules: the last seed fell in the mover's own store, so the same side moves again. */
  extra?: boolean;
}

export interface AyoState {
  variant: AyoVariant;
  level: AyoLevel;
  /** False when the player switched off "must feed" before the game; read as on when missing. */
  mustFeed: boolean;
  /** False when a big sowing drops seeds into its own starting pit too; read as on when missing. */
  skipStart?: boolean;
  /** False when only the pit the last seed lands in is taken; read as on when missing. */
  chainCapture?: boolean;
  seed: string;
  pits: number[];
  /** Captured seeds: [you, computer]. */
  stores: [number, number];
  /** Moves the player has made. */
  moves: number;
  /** Plies played by both sides. */
  plies: number;
  pliesSinceCapture: number;
  /** The most recent moves, newest last (at most LOG_SIZE). */
  lastMoves: AyoMove[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  /** Why the game ended, for the result screen. */
  /** row_empty: store rules, a row ran out and each side banked the seeds left on its own row. */
  endReason?: 'majority' | 'no_moves' | 'cannot_feed' | 'no_captures' | 'row_empty';
  elapsedMs: number;
}

export interface AyoResult {
  outcome: 'win' | 'loss' | 'draw';
  seedsCaptured: number;
  opponentSeeds: number;
  moves: number;
  variant: AyoVariant;
  level: AyoLevel;
}

export type AyoAction = RulesAction<'SOW', { pit: number }>;

export const AYO_PITS = 12;
export const AYO_SEEDS_PER_PIT = 4;
const TOTAL = AYO_PITS * AYO_SEEDS_PER_PIT;
const MAJORITY = TOTAL / 2; // more than this wins outright
const NO_CAPTURE_PLIES = 100;
const LOG_SIZE = 12;
const DEPTH: Record<AyoLevel, number> = { easy: 1, medium: 3, hard: 6 };
const LEVEL_MULTIPLIER: Record<AyoLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const WIN_BONUS = 500;
const DRAW_BONUS = 200;

/** Pure board position used by the move generator and the computer player. */
export interface AyoPosition {
  pits: number[];
  stores: [number, number];
  toMove: AyoSide;
  /** False when a side may leave the opposing row empty (the "must feed" rule switched off). */
  mustFeed?: boolean;
  /** False when a sowing of 12 or more seeds drops into its starting pit too. */
  skipStart?: boolean;
  /** False when only the pit the last seed lands in can be captured. */
  chainCapture?: boolean;
}

const rowStart = (side: AyoSide) => (side === 0 ? 0 : 6);
/** Store rules: the pit facing `pit` across the board. */
export const oppositePit = (pit: number) => AYO_PITS - 1 - pit;
const ownsPit = (side: AyoSide, pit: number) => pit >= rowStart(side) && pit < rowStart(side) + 6;
const rowSum = (pits: number[], side: AyoSide) => {
  let sum = 0;
  for (let i = rowStart(side); i < rowStart(side) + 6; i++) sum += pits[i];
  return sum;
};
const other = (side: AyoSide): AyoSide => (side === 0 ? 1 : 0);

/** Sow from `pit`; a lap of 12 or more seeds skips the pit it started from (unless `skipStart` is false). */
export function sow(pits: number[], pit: number, skipStart = true): { pits: number[]; last: number } {
  const next = pits.slice();
  let seeds = next[pit];
  next[pit] = 0;
  let i = pit;
  while (seeds > 0) {
    i = (i + 1) % AYO_PITS;
    if (i === pit && skipStart) continue;
    next[i] += 1;
    seeds -= 1;
  }
  return { pits: next, last: i };
}

/**
 * Store rules: sow from `pit` round the mover's loop of 13 places (its six pits, its store, the
 * opponent's six pits). `last` is the pit the last seed fell in, or -1 for the mover's store.
 * `steps` lists every place a seed fell, in order (-1 for the store), for the views.
 */
export function sowStore(pits: number[], pit: number, mover: AyoSide): { pits: number[]; banked: number; last: number; steps: number[] } {
  const next = pits.slice();
  let seeds = next[pit];
  next[pit] = 0;
  const lastOwn = rowStart(mover) + 5;
  let at = pit;
  let banked = 0;
  const steps: number[] = [];
  while (seeds > 0) {
    if (at === lastOwn) at = -1;
    else if (at === -1) at = (lastOwn + 1) % AYO_PITS;
    else at = (at + 1) % AYO_PITS;
    if (at === -1) banked += 1;
    else next[at] += 1;
    steps.push(at);
    seeds -= 1;
  }
  return { pits: next, banked, last: at, steps };
}

function applyStoreMove(pos: AyoPosition, pit: number): { pos: AyoPosition; captured: number; extra: boolean } {
  const mover = pos.toMove;
  const sown = sowStore(pos.pits, pit, mover);
  const pits = sown.pits;
  const stores: [number, number] = [pos.stores[0], pos.stores[1]];
  stores[mover] += sown.banked;
  let captured = 0;
  if (sown.last >= 0 && ownsPit(mover, sown.last) && pits[sown.last] === 1 && pits[oppositePit(sown.last)] > 0) {
    captured = 1 + pits[oppositePit(sown.last)];
    pits[sown.last] = 0;
    pits[oppositePit(sown.last)] = 0;
    stores[mover] += captured;
  }
  const extra = sown.last === -1;
  return { pos: { ...pos, pits, stores, toMove: extra ? mover : other(mover) }, captured, extra };
}

/**
 * Apply a sowing move with its captures. Assumes the move is legal. Under store rules `extra` is
 * true when the last seed fell in the mover's store: `pos.toMove` is then still the mover.
 */
export function applyMove(pos: AyoPosition, pit: number, variant: AyoVariant): { pos: AyoPosition; captured: number; extra?: boolean } {
  if (variant === 'store') return applyStoreMove(pos, pit);
  const mover = pos.toMove;
  const sown = sow(pos.pits, pit, pos.skipStart !== false);
  let pits = sown.pits;
  let captured = 0;
  if (!ownsPit(mover, sown.last)) {
    const after = pits.slice();
    let i = sown.last;
    while (!ownsPit(mover, i) && (after[i] === 2 || after[i] === 3)) {
      captured += after[i];
      after[i] = 0;
      if (pos.chainCapture === false) break;
      i = (i + AYO_PITS - 1) % AYO_PITS;
    }
    // Oware: a move that would take every seed from the opponent captures nothing (no grand slam).
    if (captured > 0 && variant === 'oware' && rowSum(after, other(mover)) === 0) {
      captured = 0;
    } else {
      pits = after;
    }
  }
  const stores: [number, number] = [pos.stores[0], pos.stores[1]];
  stores[mover] += captured;
  return { pos: { ...pos, pits, stores, toMove: other(mover) }, captured };
}

/** Pits the side to move may sow. When the opponent's row is empty, only moves that feed it (unless "must feed" is off). */
export function legalMoves(pos: AyoPosition): number[] {
  const side = pos.toMove;
  const start = rowStart(side);
  const moves: number[] = [];
  for (let i = start; i < start + 6; i++) if (pos.pits[i] > 0) moves.push(i);
  if (pos.mustFeed === false || rowSum(pos.pits, other(side)) > 0) return moves;
  return moves.filter((pit) => rowSum(sow(pos.pits, pit).pits, other(side)) > 0);
}

type EndReason = NonNullable<AyoState['endReason']>;

/**
 * If the side to move cannot play, settle the board: with no seeds of its own the opponent takes
 * what is left; with seeds but no way to feed an empty opponent, the mover takes what is left.
 */
function settle(pos: AyoPosition, variant: AyoVariant): { pos: AyoPosition; reason: EndReason } | null {
  if (variant === 'store') {
    // The game ends as soon as either row is empty: each side banks what is left on its own row.
    const mine = rowSum(pos.pits, 0);
    const theirs = rowSum(pos.pits, 1);
    if (mine > 0 && theirs > 0) return null;
    return { pos: { ...pos, pits: new Array(AYO_PITS).fill(0), stores: [pos.stores[0] + mine, pos.stores[1] + theirs] }, reason: 'row_empty' };
  }
  if (pos.stores[0] > MAJORITY || pos.stores[1] > MAJORITY) return { pos, reason: 'majority' };
  const side = pos.toMove;
  if (legalMoves(pos).length > 0) return null;
  const left = rowSum(pos.pits, 0) + rowSum(pos.pits, 1);
  const stores: [number, number] = [pos.stores[0], pos.stores[1]];
  const own = rowSum(pos.pits, side);
  const taker = own === 0 ? other(side) : side;
  stores[taker] += left;
  return { pos: { ...pos, pits: new Array(AYO_PITS).fill(0), stores, toMove: side }, reason: own === 0 ? 'no_moves' : 'cannot_feed' };
}

const WIN_VALUE = 10_000;

/** Store rules: moves whose last seed reaches the store (another turn) first, so the search cuts off sooner. */
function ordered(pos: AyoPosition, moves: number[], variant: AyoVariant): number[] {
  if (variant !== 'store') return moves;
  const toStore = (pit: number) => rowStart(pos.toMove) + 6 - pit;
  return [...moves.filter((p) => pos.pits[p] === toStore(p)), ...moves.filter((p) => pos.pits[p] !== toStore(p))];
}

/** The value of a child position from the mover's side: the same side moves again after an extra turn. */
function childValue(pos: AyoPosition, pit: number, depth: number, alpha: number, beta: number, variant: AyoVariant): number {
  const child = applyMove(pos, pit, variant).pos;
  return child.toMove === pos.toMove ? search(child, depth, alpha, beta, variant) : -search(child, depth, -beta, -alpha, variant);
}

/** Negamax with alpha-beta; the value is from the point of view of the side to move. */
function search(pos: AyoPosition, depth: number, alpha: number, beta: number, variant: AyoVariant): number {
  const me = pos.toMove;
  const end = settle(pos, variant);
  if (end) {
    const diff = end.pos.stores[me] - end.pos.stores[other(me)];
    return diff === 0 ? 0 : Math.sign(diff) * WIN_VALUE + diff;
  }
  if (depth === 0) return pos.stores[me] - pos.stores[other(me)];
  let best = -Infinity;
  for (const pit of ordered(pos, legalMoves(pos), variant)) {
    const value = childValue(pos, pit, depth - 1, alpha, beta, variant);
    if (value > best) best = value;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/**
 * The computer's choice for `pos`. Deterministic for a given seed and ply, so the server's replay
 * reproduces it. Ties are broken by a seeded shuffle; on easy it sometimes plays a random move.
 */
export function chooseComputerMove(pos: AyoPosition, variant: AyoVariant, level: AyoLevel, seed: string, plies: number): number {
  const rng = createRng(`${seed}|${plies}`).fork('ayo-cpu');
  const moves = rng.shuffle(legalMoves(pos));
  if (moves.length === 1) return moves[0];
  if (level === 'easy' && rng.int(10) < 3) return moves[0];
  const depth = DEPTH[level];
  let best = moves[0];
  let bestValue = -Infinity;
  let alpha = -Infinity;
  for (const pit of ordered(pos, moves, variant)) {
    const value = childValue(pos, pit, depth - 1, alpha, Infinity, variant);
    if (value > bestValue) {
      bestValue = value;
      best = pit;
    }
    if (value > alpha) alpha = value;
  }
  return best;
}

/** The state's board as a position for `side` to move, with the game's rules. */
/** The position for `side` to move in this game, with the rules switched on or off before it started. */
export function positionOf(state: AyoState, side: AyoSide): AyoPosition {
  return {
    pits: state.pits,
    stores: state.stores,
    toMove: side,
    // Store rules have no feeding: a side with an empty row ends the game instead.
    mustFeed: state.variant !== 'store' && state.mustFeed !== false,
    skipStart: state.skipStart !== false,
    chainCapture: state.chainCapture !== false,
  };
}

function finish(state: AyoState, stores: [number, number], pits: number[], reason: EndReason): AyoState {
  const outcome = stores[0] > stores[1] ? 'win' : stores[0] < stores[1] ? 'loss' : 'draw';
  return { ...state, pits, stores, over: true, outcome, endReason: reason };
}

/** Play one ply for `side`, then end the game if the next side cannot move or nobody has captured for too long. */
function ply(state: AyoState, side: AyoSide, pit: number): AyoState {
  const { pos, captured, extra } = applyMove(positionOf(state, side), pit, state.variant);
  const by = side === 0 ? ('you' as const) : ('cpu' as const);
  const lastMoves = [...state.lastMoves, extra ? { by, pit, captured, extra: true } : { by, pit, captured }].slice(-LOG_SIZE);
  // Under store rules any seed banked counts as progress.
  const progressed = captured > 0 || pos.stores[side] > state.stores[side];
  let next: AyoState = {
    ...state,
    pits: pos.pits,
    stores: pos.stores,
    plies: state.plies + 1,
    pliesSinceCapture: progressed ? 0 : state.pliesSinceCapture + 1,
    lastMoves,
  };
  const end = settle(pos, state.variant);
  if (end) return finish(next, end.pos.stores, end.pos.pits, end.reason);
  if (next.pliesSinceCapture >= NO_CAPTURE_PLIES) {
    // Endless cycling: each side keeps the seeds on its own row.
    const stores: [number, number] = [pos.stores[0] + rowSum(pos.pits, 0), pos.stores[1] + rowSum(pos.pits, 1)];
    next = finish(next, stores, new Array(AYO_PITS).fill(0), 'no_captures');
  }
  return next;
}

export const ayoRules: GameRules<AyoConfig, AyoState, AyoAction, AyoResult> = {
  gameId: AYO_GAME_ID,
  rulesVersion: 1,
  options: [
    {
      key: 'variant',
      label: 'Rules',
      choices: [
        { value: 'ayo', label: 'Ayo Olopon' },
        { value: 'oware', label: 'Oware (Abapa)' },
        { value: 'store', label: 'Six-pit store' },
      ],
    },
    LEVEL_RULES_OPTION,
    ruleSwitch('mustFeed', 'Must give seeds to an empty row'),
    ruleSwitch('skipStart', 'Skip the starting pit on a big sowing'),
    ruleSwitch('chainCapture', 'Capture along the row'),
  ],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      variant: readEnum(config, 'variant', AYO_VARIANTS, 'ayo'),
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      mustFeed: readBool(config, 'mustFeed', true),
      skipStart: readBool(config, 'skipStart', true),
      chainCapture: readBool(config, 'chainCapture', true),
    };
  },

  init(seed, config) {
    return {
      variant: config.variant,
      level: config.level,
      mustFeed: config.mustFeed,
      skipStart: config.skipStart,
      chainCapture: config.chainCapture,
      seed,
      pits: new Array(AYO_PITS).fill(AYO_SEEDS_PER_PIT),
      stores: [0, 0],
      moves: 0,
      plies: 0,
      pliesSinceCapture: 0,
      lastMoves: [],
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if (type !== 'SOW' || !isRecord(payload) || !isNonNegativeInt(payload.pit) || payload.pit > 5) return null;
    return { type: 'SOW', payload: { pit: payload.pit } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    if (state.over) return state;
    const { pit } = action.payload;
    if (!legalMoves(positionOf(state, 0)).includes(pit)) return state;
    let next = ply({ ...state, moves: state.moves + 1 }, 0, pit);
    // Store rules: a last seed in your store means you play again before the computer.
    if (next.over || lastExtra(next)) return next;
    // The computer answers straight away, inside the same deterministic step, taking every extra turn it earns.
    for (let guard = 0; guard < 60; guard++) {
      const cpuPit = chooseComputerMove(positionOf(next, 1), next.variant, next.level, next.seed, next.plies);
      next = ply(next, 1, cpuPit);
      if (next.over || !lastExtra(next)) break;
    }
    return next;
  },

  isOver: (state) => state.over,

  score: (state) => {
    const bonus = state.outcome === 'win' ? WIN_BONUS : state.outcome === 'draw' ? DRAW_BONUS : 0;
    return Math.round((state.stores[0] * 10 + bonus) * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(1, Math.max(state.stores[0], state.stores[1]) / (MAJORITY + 1))),

  achievements: [
    { id: 'ayo_first_win', name: 'First win', description: 'Win a game', earned: (r) => r.outcome === 'win' },
    { id: 'ayo_hard_win', name: 'Master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'ayo_big_harvest', name: 'Big harvest', description: 'Capture 30 seeds or more', earned: (r) => r.seedsCaptured >= 30 },
  ],

  result: (state) => ({
    outcome: state.outcome ?? (state.stores[0] > state.stores[1] ? 'win' : state.stores[0] < state.stores[1] ? 'loss' : 'draw'),
    seedsCaptured: state.stores[0],
    opponentSeeds: state.stores[1],
    moves: state.moves,
    variant: state.variant,
    level: state.level,
  }),

  limits: {
    maxActions: 200,
    maxDurationMs: () => 30 * 60 * 1000,
    minActionIntervalMs: 250,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  // Nothing is hidden, but the seed would let a battle opponent predict the computer, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      if (state.over) return null;
      const { pit } = action.payload;
      if (!legalMoves(positionOf(state, 0)).includes(pit)) return null;
      const next = ply({ ...state, moves: state.moves + 1 }, 0, pit);
      return { state: next, turnOver: next.over || !lastExtra(next) };
    },
    flip: flipAyo,
    outcome: (state) => (state.over ? state.outcome ?? null : null),
  },
};

/** True when the latest move earned its side another turn (store rules). */
export function lastExtra(state: Pick<AyoState, 'lastMoves'>): boolean {
  return state.lastMoves[state.lastMoves.length - 1]?.extra === true;
}

/** The board from the other row's side: rows swap, stores swap, "you" and the opponent swap. */
export function flipAyo(state: AyoState): AyoState {
  return {
    ...state,
    pits: state.pits.map((_, i) => state.pits[(i + 6) % AYO_PITS]),
    stores: [state.stores[1], state.stores[0]],
    lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by), pit: (m.pit + 6) % AYO_PITS })),
    outcome: flipOutcome(state.outcome),
  };
}

/** Which of the player's pits (0..5) can be sown now; the views use it to enable buttons. */
export function ayoPlayablePits(state: AyoState): number[] {
  if (state.over) return [];
  return legalMoves(positionOf(state, 0));
}

export const AYO_TOTAL_SEEDS = TOTAL;
