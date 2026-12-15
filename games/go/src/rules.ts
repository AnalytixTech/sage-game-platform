import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, ConfigError, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import { FastRng, GoBoard, goGeom, goPlayout } from './board';

export const GO_GAME_ID = 'game_go_001';

/**
 * Go, the old game of surrounding territory.
 *
 * Black and White take turns placing a stone on an empty point where the lines cross, or passing.
 * Stones of one colour joined along the lines form a chain; the empty points next to a chain are its
 * liberties. A move that takes a chain's last liberty captures it (the stones come off the board).
 * A stone may not be placed where it would have no liberty unless it captures (no suicide), and a
 * single stone may not be retaken straight back in a ko: the point just captured can't be played
 * at once. Two passes in a row end the game.
 *
 * Counting is by area: each side scores its stones on the board plus the empty points surrounded
 * only by its stones. White gets komi, 7.5 points, for moving second (switch "komi"; off, there is
 * no komi and an equal count is a draw). With the switch "superko" a move may not bring back any
 * earlier whole-board position.
 *
 * Dead stones: once both pass, the final position is played out at random many times (160 on
 * 9 by 9, 100 on 13 by 13, 64 on 19 by 19); a chain whose points end up in the other side's area
 * in at least 60% of those playouts counts as dead and is taken off before counting. Capturing
 * stones yourself before passing settles any doubt.
 *
 * You play Black and go first; the computer plays White. With two people the first player is
 * Black. Points are numbered row by row from the top left (point = row * size + col).
 */

export type GoLevel = 'easy' | 'medium' | 'hard';
export type GoCell = -1 | 0 | 1;
export const GO_SIZES = [9, 13, 19] as const;
export type GoSize = (typeof GO_SIZES)[number];
export const GO_KOMI = 7.5;
/** Share of the final playouts a chain must lose to count as dead. */
export const GO_DEAD_SHARE = 0.6;

export interface GoConfig {
  level: GoLevel;
  size: GoSize;
  /** White gets 7.5 points for moving second (on by default). */
  komi: boolean;
  /** No move may repeat an earlier whole-board position (off by default: only the simple ko). */
  superko: boolean;
}

export interface GoPlayed {
  /** The point played, or -1 for a pass. */
  point: number;
  by: 'you' | 'cpu';
  /** Stones taken by the move. */
  taken: number[];
}

/** The count once the game is over. */
export interface GoCount {
  /** Area for you and for the other side (komi not included). */
  you: number;
  cpu: number;
  /** Komi added to your count (negative when the other side gets it). */
  komi: number;
  /** Stones judged dead and taken off before counting. */
  dead: number[];
  /** Who each point belongs to: 1 you, -1 the other side, 0 neither. */
  owners: GoCell[];
}

export interface GoState {
  level: GoLevel;
  size: GoSize;
  komi: boolean;
  superko: boolean;
  seed: string;
  /** 1 your stones, -1 the other side's. */
  board: GoCell[];
  /** True when you play Black (always in solo games; the second player in two-person games is White). */
  black: boolean;
  /** The point the side to move may not play because of the ko, or -1. */
  koPoint: number;
  /** Stones taken: [by you, by the other side]. */
  captured: [number, number];
  /** Passes in a row. */
  passes: number;
  /** Earlier positions (hashes), kept only with superko on. */
  history: number[];
  /** Your moves (passes included). */
  moves: number;
  plies: number;
  lastMoves: GoPlayed[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  endReason?: 'passes' | 'move_limit';
  count?: GoCount;
  elapsedMs: number;
}

export interface GoResult {
  outcome: 'win' | 'loss' | 'draw';
  /** Your margin after komi (negative when you lost). */
  margin: number;
  size: GoSize;
  captured: number;
  moves: number;
  level: GoLevel;
}

export type GoAction = RulesAction<'MOVE', { point: number }> | RulesAction<'PASS', Record<string, never>>;

const LOG_SIZE = 6;
const LEVEL_MULTIPLIER: Record<GoLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const SIZE_MULTIPLIER: Record<GoSize, number> = { 9: 1, 13: 1.5, 19: 2 };
/** Playout moves the computer may spend on one move, by level (the same on every board, so bigger boards get fewer playouts). */
const STEP_BUDGET: Record<GoLevel, number> = { easy: 2000, medium: 18000, hard: 50000 };
/** Chance in ten that the computer plays any reasonable move instead of its best one. */
const SLIP: Record<GoLevel, number> = { easy: 3, medium: 1, hard: 0 };
/** Playouts used to judge dead stones at the end. */
const FINAL_PLAYOUTS: Record<GoSize, number> = { 9: 160, 13: 100, 19: 64 };
/** Plies (both sides, passes included) before the game is stopped and counted. */
export const goMaxPlies = (size: number) => size * size * 2;

// ---------------------------------------------------------------- Position hashes (superko)

const ZOBRIST = (() => {
  const rng = createRng('go-zobrist');
  const n = 19 * 19 * 2;
  const hi = new Int32Array(n);
  const lo = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    hi[i] = rng.nextU32() & 0x3ffffff;
    lo[i] = rng.nextU32() & 0x3ffffff;
  }
  return { hi, lo };
})();

/** A position's hash by colour (Black and White, not you and the other side), so both seats agree. */
export function goHash(board: ArrayLike<number>, black: boolean): number {
  let hi = 0;
  let lo = 0;
  for (let p = 0; p < board.length; p++) {
    const v = board[p];
    if (!v) continue;
    const k = 2 * p + ((v === 1) === black ? 0 : 1);
    hi ^= ZOBRIST.hi[k];
    lo ^= ZOBRIST.lo[k];
  }
  return hi * 0x4000000 + lo;
}

// ---------------------------------------------------------------- Moves

/** Komi added to side 1's count (you): White gets it. */
const komiFor = (state: Pick<GoState, 'komi' | 'black'>) => (state.komi ? (state.black ? -GO_KOMI : GO_KOMI) : 0);

/** The board after `colour` plays `point`; null when the move isn't allowed. */
function tryMove(state: GoState, point: number, colour: 1 | -1): GoBoard | null {
  const g = goGeom(state.size);
  if (point < 0 || point >= g.n) return null;
  const board = new GoBoard(g, state.board, state.koPoint);
  if (!board.play(point, colour)) return null;
  if (state.superko && state.history.includes(goHash(board.b, state.black))) return null;
  return board;
}

/** Points the player to move (side 1) may play now. */
export function goLegalPoints(state: GoState): number[] {
  if (state.over) return [];
  const out: number[] = [];
  for (let p = 0; p < state.board.length; p++) if (state.board[p] === 0 && tryMove(state, p, 1)) out.push(p);
  return out;
}

/** The star points drawn on the board (and tried first by the computer on big boards). */
export function goStarPoints(size: number): number[] {
  const edge = size < 13 ? 2 : 3;
  const mid = (size - 1) / 2;
  const lines = size >= 13 ? [edge, mid, size - 1 - edge] : [edge, size - 1 - edge];
  const out = lines.flatMap((r) => lines.map((c) => r * size + c));
  if (size < 13) out.push(mid * size + mid);
  return out.sort((a, b) => a - b);
}

// ---------------------------------------------------------------- Counting

/**
 * The count at the end: dead chains are judged by playouts from the final position (a chain whose
 * points land in the other side's area in at least 60% of them is dead), then area is counted.
 * `toMove` is the side that would move next.
 */
export function goCount(state: Pick<GoState, 'board' | 'size' | 'komi' | 'black' | 'seed' | 'plies'>, toMove: 1 | -1 = 1): GoCount {
  const g = goGeom(state.size);
  const base = new GoBoard(g, state.board);
  const work = new GoBoard(g);
  const mine = new Int32Array(g.n);
  const theirs = new Int32Array(g.n);
  const runs = FINAL_PLAYOUTS[state.size];
  const rng = new FastRng(createRng(`${state.seed}|count|${state.plies}`).fork('go-count').nextU32());
  for (let i = 0; i < runs; i++) {
    work.load(base);
    goPlayout(work, i % 2 === 0 ? toMove : -toMove, -1, rng, g.n * 3);
    const o = work.owners();
    for (let p = 0; p < g.n; p++) {
      if (o[p] === 1) mine[p]++;
      else if (o[p] === -1) theirs[p]++;
    }
  }
  const cleared = base.clone();
  const dead: number[] = [];
  const seen = new Uint8Array(g.n);
  for (let p = 0; p < g.n; p++) {
    if (!base.b[p] || seen[p]) continue;
    const chain = base.chain(p);
    let lost = 0;
    for (const q of chain) {
      seen[q] = 1;
      lost += base.b[p] === 1 ? theirs[q] : mine[q];
    }
    if (lost >= GO_DEAD_SHARE * runs * chain.length) {
      for (const q of chain) {
        cleared.b[q] = 0;
        dead.push(q);
      }
    }
  }
  const owners = cleared.owners();
  let you = 0;
  let cpu = 0;
  for (let p = 0; p < g.n; p++) {
    if (owners[p] === 1) you++;
    else if (owners[p] === -1) cpu++;
  }
  return { you, cpu, komi: komiFor(state), dead: dead.sort((a, b) => a - b), owners: Array.from(owners) as GoCell[] };
}

/** Your margin in a count, komi included. */
export const goMargin = (count: GoCount) => count.you + count.komi - count.cpu;

// ---------------------------------------------------------------- Computer player

/** Moves worth trying: legal and not into one's own eye; on bigger boards only near stones (and the star points). */
function candidates(state: GoState, colour: 1 | -1): number[] {
  const g = goGeom(state.size);
  const s = state.size;
  const board = new GoBoard(g, state.board, state.koPoint);
  const empty = state.board.every((v) => v === 0);
  let near: Uint8Array | null = null;
  if (s > 9) {
    near = new Uint8Array(g.n);
    for (let p = 0; p < g.n; p++) {
      if (!state.board[p]) continue;
      const r0 = Math.floor(p / s);
      const c0 = p % s;
      for (let dr = -2; dr <= 2; dr++)
        for (let dc = -2; dc <= 2; dc++) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r >= 0 && r < s && c >= 0 && c < s && Math.abs(dr) + Math.abs(dc) <= 3) near[r * s + c] = 1;
        }
    }
    for (const p of goStarPoints(s)) near[p] = 1;
  }
  const out: number[] = [];
  for (let p = 0; p < g.n; p++) {
    if (state.board[p] !== 0 || (near && !near[p]) || board.isEye(p, colour)) continue;
    // On an empty board, nothing on the first two lines.
    if (empty && Math.min(Math.floor(p / s), p % s, s - 1 - Math.floor(p / s), s - 1 - (p % s)) < 2) continue;
    if (tryMove(state, p, colour)) out.push(p);
  }
  return out;
}

/** A head start for a candidate (wins, visits): captures and escapes up, self-atari and the edge down, replies near the last move up. */
function prior(state: GoState, board: GoBoard, p: number, colour: 1 | -1): [number, number] {
  const g = board.g;
  const s = state.size;
  const work = board.clone();
  work.play(p, colour);
  let wins = 1;
  let visits = 2;
  const took = Math.min(4, work.taken.length);
  if (took) {
    wins += 3 + took;
    visits += 3 + took;
  }
  const libs = work.libs(p, 3);
  if (libs === 1 && !took) visits += work.chain(p).length > 1 ? 8 : 3;
  for (let k = 4 * p; k < 4 * p + 4; k++) {
    const r = g.nb[k];
    if (r >= 0 && board.b[r] === colour && board.libs(r, 2) === 1 && libs >= 2) {
      wins += 4;
      visits += 4;
    }
  }
  const r = Math.floor(p / s);
  const c = p % s;
  if (Math.min(r, c, s - 1 - r, s - 1 - c) === 0) visits += 2;
  const last = state.lastMoves[state.lastMoves.length - 1]?.point ?? -1;
  if (last >= 0 && Math.abs(Math.floor(last / s) - r) <= 1 && Math.abs((last % s) - c) <= 1) {
    wins += 1;
    visits += 1;
  }
  return [wins, visits];
}

/**
 * A move that can't wait, or -1: the biggest capture of two stones or more, else saving a chain of
 * ours of two stones or more from atari (to three liberties or more, or by taking stones).
 */
function tactics(base: GoBoard, cands: readonly number[], colour: 1 | -1): number {
  const work = base.clone();
  let best = -1;
  let most = 1;
  for (const p of cands) {
    work.load(base);
    if (work.play(p, colour) && work.taken.length > most) {
      most = work.taken.length;
      best = p;
    }
  }
  if (best >= 0) return best;
  const g = base.g;
  const seen = new Uint8Array(g.n);
  let saveSize = 1;
  for (let p = 0; p < g.n; p++) {
    if (base.b[p] !== colour || seen[p]) continue;
    const chain = base.chain(p);
    for (const q of chain) seen[q] = 1;
    if (chain.length <= saveSize || base.libs(p, 2) !== 1) continue;
    // Take a neighbouring stone, or run out to three liberties.
    for (const m of cands) {
      work.load(base);
      if (!work.play(m, colour) || work.b[p] !== colour) continue;
      if (work.libs(p, 3) >= 3 || (work.taken.length && work.libs(p, 2) >= 2)) {
        saveSize = chain.length;
        best = m;
        break;
      }
    }
  }
  return best;
}

/**
 * The move for side `colour` (the computer is -1): a point, or -1 to pass. Flat Monte Carlo with
 * light heuristics: each candidate is tried in random playouts, chosen by UCB1 so the promising ones
 * get more of them (a playout scores mostly by win or loss, a little by the margin), within a fixed budget of playout moves per level (so it is deterministic for a
 * seed and ply). On Medium and Hard a big capture or a rescue from atari comes first. It passes when nothing is worth playing, or after the other side passed when the
 * count already favours it or it can't catch up.
 */
export function chooseGoMove(state: GoState, colour: 1 | -1 = -1): number {
  const g = goGeom(state.size);
  const seedRng = createRng(`${state.seed}|${state.plies}`).fork('go-cpu');
  const cands = candidates(state, colour);
  if (!cands.length) return -1;
  const theyPassed = state.passes > 0;
  if (theyPassed && goMargin(goCount(state, colour)) * colour > 0) return -1;
  if (seedRng.int(10) < SLIP[state.level]) return seedRng.pick(cands);
  const base = new GoBoard(g, state.board, state.koPoint);
  if (state.level !== 'easy') {
    const urgent = tactics(base, cands, colour);
    if (urgent >= 0) return urgent;
  }
  const work = new GoBoard(g);
  const rng = new FastRng(seedRng.nextU32());
  const wins = new Float64Array(cands.length);
  const visits = new Float64Array(cands.length);
  let total = 0;
  cands.forEach((p, i) => {
    [wins[i], visits[i]] = prior(state, base, p, colour);
    total += visits[i];
  });
  // Chains in atari now (a stone of each, and its last liberty): ours first, then theirs.
  const atari: Array<[number, number]> = [];
  const seen = new Uint8Array(g.n);
  for (const side of [colour, -colour])
    for (let p = 0; p < g.n; p++) {
      if (base.b[p] !== side || seen[p]) continue;
      for (const q of base.chain(p)) seen[q] = 1;
      if (base.libs(p, 2) === 1) atari.push([p, base.lastLib]);
    }
  const komi = komiFor(state);
  const maxSteps = g.n * 3;
  let budget = STEP_BUDGET[state.level];
  const minRuns = state.level === 'easy' ? 0 : Math.min(cands.length, 200);
  for (let runs = 0; budget > 0 || runs < minRuns; runs++) {
    let best = 0;
    let bestUcb = -Infinity;
    const logT = Math.log(total + 1);
    for (let i = 0; i < cands.length; i++) {
      const ucb = wins[i] / visits[i] + 0.9 * Math.sqrt(logT / visits[i]);
      if (ucb > bestUcb) {
        bestUcb = ucb;
        best = i;
      }
    }
    work.load(base);
    work.play(cands[best], colour);
    // The reply first: take a chain of ours left in atari, or else save one of theirs.
    let reply = -1;
    for (const [stone] of atari) {
      if (work.b[stone] === 0 || work.libs(stone, 2) !== 1) continue;
      const at = work.lastLib;
      if (work.play(at, -colour)) {
        reply = at;
        break;
      }
    }
    budget -= (reply >= 0 ? goPlayout(work, colour, reply, rng, maxSteps) : goPlayout(work, -colour, cands[best], rng, maxSteps)) + 1;
    // Mostly win or lose, with a little for the margin, so a won game still goes for the bigger win.
    const margin = (work.areaDiff() + komi) * colour;
    wins[best] += (margin > 0 ? 0.85 : margin === 0 ? 0.425 : 0) + 0.075 * (1 + Math.tanh(margin / state.size));
    visits[best] += 1;
    total += 1;
  }
  let pick = 0;
  for (let i = 1; i < cands.length; i++) if (visits[i] > visits[pick] || (visits[i] === visits[pick] && wins[i] > wins[pick])) pick = i;
  // Hopeless after the other side's pass: pass too and let the count stand.
  if (theyPassed && wins[pick] / visits[pick] < 0.08) return -1;
  return cands[pick];
}

// ---------------------------------------------------------------- Game

/** One move (or a pass, point -1) by side `colour` (1 you, -1 the other side); null when it isn't allowed. */
function ply(state: GoState, point: number, colour: 1 | -1): GoState | null {
  const by = colour === 1 ? ('you' as const) : ('cpu' as const);
  let next: GoState;
  if (point < 0) {
    next = { ...state, koPoint: -1, passes: state.passes + 1, plies: state.plies + 1, lastMoves: [...state.lastMoves, { point: -1, by, taken: [] }].slice(-LOG_SIZE) };
  } else {
    const board = tryMove(state, point, colour);
    if (!board) return null;
    const taken = board.taken.slice().sort((a, b) => a - b);
    next = {
      ...state,
      board: Array.from(board.b) as GoCell[],
      koPoint: board.ko,
      captured: colour === 1 ? [state.captured[0] + taken.length, state.captured[1]] : [state.captured[0], state.captured[1] + taken.length],
      passes: 0,
      plies: state.plies + 1,
      history: state.superko ? [...state.history, goHash(board.b, state.black)] : state.history,
      lastMoves: [...state.lastMoves, { point, by, taken }].slice(-LOG_SIZE),
    };
  }
  if (next.passes >= 2) return finish(next, 'passes', -colour as 1 | -1);
  if (next.plies >= goMaxPlies(state.size)) return finish(next, 'move_limit', -colour as 1 | -1);
  return next;
}

function finish(state: GoState, endReason: GoState['endReason'], toMove: 1 | -1): GoState {
  const count = goCount(state, toMove);
  const margin = goMargin(count);
  return { ...state, over: true, endReason, count, outcome: margin > 0 ? 'win' : margin < 0 ? 'loss' : 'draw' };
}

function readSize(config: Record<string, unknown>): GoSize {
  const v = config.size;
  if (v === undefined || v === null) return 9;
  if (!(GO_SIZES as readonly unknown[]).includes(v)) throw new ConfigError(`config.size must be one of: ${GO_SIZES.join(', ')}`);
  return v as GoSize;
}

export const goRules: GameRules<GoConfig, GoState, GoAction, GoResult> = {
  gameId: GO_GAME_ID,
  rulesVersion: 1,
  options: [
    LEVEL_RULES_OPTION,
    {
      key: 'size',
      label: 'Board',
      choices: [
        { value: 9, label: '9×9' },
        { value: 13, label: '13×13' },
        { value: 19, label: '19×19' },
      ],
    },
    ruleSwitch('komi', 'Komi: 7.5 points for White'),
    ruleSwitch('superko', 'Superko: no repeated positions', false),
  ],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      size: readSize(config),
      komi: readBool(config, 'komi', true),
      superko: readBool(config, 'superko', false),
    };
  },

  init(seed, config) {
    return {
      level: config.level,
      size: config.size,
      komi: config.komi,
      superko: config.superko,
      seed,
      board: Array(config.size * config.size).fill(0) as GoCell[],
      black: true,
      koPoint: -1,
      captured: [0, 0],
      passes: 0,
      history: config.superko ? [goHash([], true)] : [],
      moves: 0,
      plies: 0,
      lastMoves: [],
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload): GoAction | null {
    if (type === 'PASS') return { type: 'PASS', payload: {} };
    if (type !== 'MOVE' || !isRecord(payload) || !isNonNegativeInt(payload.point) || payload.point >= 19 * 19) return null;
    return { type: 'MOVE', payload: { point: payload.point } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    if (state.over) return state;
    const mine = ply({ ...state, moves: state.moves + 1 }, action.type === 'PASS' ? -1 : action.payload.point, 1);
    if (!mine) return state;
    if (mine.over) return mine;
    // The computer answers straight away, inside the same deterministic step.
    return ply(mine, chooseGoMove(mine, -1), -1) ?? ply(mine, -1, -1)!;
  },

  isOver: (state) => state.over,

  score: (state) => {
    if (!state.over || !state.count) return 0;
    const margin = goMargin(state.count);
    const base = state.outcome === 'win' ? 600 + Math.min(400, Math.round(margin * 10)) : state.outcome === 'draw' ? 300 : Math.min(200, state.captured[0] * 5);
    return Math.round(base * LEVEL_MULTIPLIER[state.level] * SIZE_MULTIPLIER[state.size]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.board.filter((v) => v !== 0).length / (state.board.length * 0.7))),

  result: (state) => ({
    outcome: state.outcome ?? 'draw',
    margin: state.count ? goMargin(state.count) : 0,
    size: state.size,
    captured: state.captured[0],
    moves: state.moves,
    level: state.level,
  }),

  achievements: [
    { id: 'go_first_win', name: 'First territory', description: 'Win a game of Go', earned: (r) => r.outcome === 'win' },
    { id: 'go_hard_win', name: 'Strong shape', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'go_full_board', name: 'Full board', description: 'Win on the 19 by 19 board', earned: (r) => r.outcome === 'win' && r.size === 19 },
    { id: 'go_big_margin', name: 'Landslide', description: 'Win by 20 points or more', earned: (r) => r.outcome === 'win' && r.margin >= 20 },
  ],

  limits: {
    maxActions: 19 * 19 * 2,
    maxDurationMs: (config) => (config.size === 19 ? 120 : config.size === 13 ? 75 : 45) * 60 * 1000,
    minActionIntervalMs: 150,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  // Nothing is hidden, but the seed would let a battle opponent predict the computer, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      if (state.over) return null;
      const next = ply({ ...state, moves: state.moves + 1 }, action.type === 'PASS' ? -1 : action.payload.point, 1);
      return next ? { state: next, turnOver: true } : null;
    },
    flip: flipGo,
    outcome: (state) => (state.over ? (state.outcome ?? 'draw') : null),
  },
};

const negate = (v: GoCell): GoCell => (v === 0 ? 0 : (-v as GoCell));

const flipCount = (count: GoCount): GoCount => ({ you: count.cpu, cpu: count.you, komi: -count.komi, dead: count.dead, owners: count.owners.map(negate) });

/** The game from the other player's side: the colours swap. */
export function flipGo(state: GoState): GoState {
  return {
    ...state,
    board: state.board.map(negate),
    black: !state.black,
    captured: [state.captured[1], state.captured[0]],
    lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by) })),
    outcome: flipOutcome(state.outcome),
    count: state.count ? flipCount(state.count) : undefined,
  };
}
