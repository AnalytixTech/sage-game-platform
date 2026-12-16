import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import { SLIDING_PICTURES } from './pictures';

export const SLIDING_PUZZLE_GAME_ID = 'game_sliding_puzzle_001';

export type SlidingPuzzleLevel = 'easy' | 'medium' | 'hard';
export type SlidingDirection = 'up' | 'down' | 'left' | 'right';

export interface SlidingPuzzleConfig {
  level: SlidingPuzzleLevel;
  /** Tiles show pieces of a drawing instead of numbers. */
  pictureTiles: boolean;
}

export interface SlidingPuzzleState {
  level: SlidingPuzzleLevel;
  size: number;
  /** Index into SLIDING_PICTURES when tiles show a picture, else null (numbers). */
  picture: number | null;
  /** Tile on each cell, row by row; 0 is the gap. Tile t belongs on cell t - 1. */
  tiles: number[];
  /** Tiles that moved in the last slide, nearest the gap first. */
  lastSlid: number[];
  /** Tiles moved (a slide of three tiles counts three). */
  moves: number;
  /** Taps or key presses that moved something. */
  slides: number;
  /** Fair number of moves for the size, for scoring. */
  par: number;
  score: number;
  completed: boolean;
  completedAtMs: number | null;
  elapsedMs: number;
  seed: string;
}

export type SlidingPuzzleAction =
  | RulesAction<'SLIDE', { cell: number }>
  | RulesAction<'MOVE', { dir: SlidingDirection }>;

export interface SlidingPuzzleResult {
  size: number;
  moves: number;
  par: number;
  picture: boolean;
  solved: boolean;
  completedInSeconds: number;
}

const SIZES: Record<SlidingPuzzleLevel, number> = { easy: 3, medium: 4, hard: 5 };
const PARS: Record<number, number> = { 3: 40, 4: 140, 5: 320 };
const SOLVE_BONUS = 500;

export const slidingSolved = (tiles: readonly number[]) => tiles.every((t, i) => (i === tiles.length - 1 ? t === 0 : t === i + 1));

/** Pairs of numbered tiles in the wrong order, reading row by row. */
function inversions(tiles: readonly number[]): number {
  const list = tiles.filter((t) => t !== 0);
  let n = 0;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (list[i] > list[j]) n++;
  return n;
}

/**
 * Whether the tiles can be slid back into order. Odd widths: an even number of inversions. Even
 * widths: inversions plus the gap's row counted from the bottom (1 for the bottom row) is odd.
 */
export function slidingSolvable(tiles: readonly number[], size: number): boolean {
  const inv = inversions(tiles);
  if (size % 2 === 1) return inv % 2 === 0;
  const gapRowFromBottom = size - Math.floor(tiles.indexOf(0) / size);
  return (inv + gapRowFromBottom) % 2 === 1;
}

/** Sum of each tile's distance from its own cell. */
export function slidingDistance(tiles: readonly number[], size: number): number {
  let d = 0;
  tiles.forEach((t, i) => {
    if (t === 0) return;
    d += Math.abs(Math.floor(i / size) - Math.floor((t - 1) / size)) + Math.abs((i % size) - ((t - 1) % size));
  });
  return d;
}

/** A random arrangement that can be solved and is well mixed. */
function shuffle(seed: string, size: number): number[] {
  const rng = createRng(seed).fork('sliding-puzzle');
  const cells = size * size;
  for (let attempt = 0; ; attempt++) {
    const tiles = rng.shuffle(Array.from({ length: cells }, (_, i) => i));
    if (!slidingSolvable(tiles, size)) {
      // Swapping two numbered tiles flips the parity.
      const [a, b] = tiles.map((t, i) => (t === 0 ? -1 : i)).filter((i) => i >= 0);
      [tiles[a], tiles[b]] = [tiles[b], tiles[a]];
    }
    const misplaced = tiles.filter((t, i) => t !== 0 && t !== i + 1).length;
    if (misplaced >= Math.ceil((cells - 1) * 0.6) || attempt > 50) return tiles;
  }
}

/** Cells that would move if `cell` were tapped, nearest the gap first (empty when it isn't in line with the gap). */
export function slidingLine(tiles: readonly number[], size: number, cell: number): number[] {
  const gap = tiles.indexOf(0);
  if (cell === gap || cell < 0 || cell >= tiles.length) return [];
  const [gr, gc] = [Math.floor(gap / size), gap % size];
  const [r, c] = [Math.floor(cell / size), cell % size];
  if (gr !== r && gc !== c) return [];
  const step = gr === r ? (c > gc ? 1 : -1) : c === gc && r > gr ? size : -size;
  const out: number[] = [];
  for (let i = gap + step; ; i += step) {
    out.push(i);
    if (i === cell) return out;
  }
}

/** The cell an arrow key moves: up slides the tile below the gap up, and so on. */
export function slidingCellFor(tiles: readonly number[], size: number, dir: SlidingDirection): number | null {
  const gap = tiles.indexOf(0);
  const [r, c] = [Math.floor(gap / size), gap % size];
  if (dir === 'up') return r + 1 < size ? gap + size : null;
  if (dir === 'down') return r > 0 ? gap - size : null;
  if (dir === 'left') return c + 1 < size ? gap + 1 : null;
  return c > 0 ? gap - 1 : null;
}

function slide(state: SlidingPuzzleState, cell: number, tMs: number): SlidingPuzzleState {
  const line = slidingLine(state.tiles, state.size, cell);
  if (!line.length) return state;
  const tiles = state.tiles.slice();
  let gap = tiles.indexOf(0);
  for (const i of line) {
    tiles[gap] = tiles[i];
    tiles[i] = 0;
    gap = i;
  }
  const moves = state.moves + line.length;
  const next: SlidingPuzzleState = { ...state, tiles, lastSlid: line.map((i) => state.tiles[i]), moves, slides: state.slides + 1 };
  if (!slidingSolved(tiles)) return next;
  const score = SOLVE_BONUS + Math.max(0, 3 * state.par - moves) * 3;
  return { ...next, completed: true, completedAtMs: tMs, score };
}

export const slidingPuzzleRules: GameRules<SlidingPuzzleConfig, SlidingPuzzleState, SlidingPuzzleAction, SlidingPuzzleResult> = {
  gameId: SLIDING_PUZZLE_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('pictureTiles', 'Picture tiles', false)],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      pictureTiles: readBool(config, 'pictureTiles', false),
    };
  },

  init(seed, config) {
    const size = SIZES[config.level];
    const picture = config.pictureTiles ? createRng(seed).fork('sliding-picture').int(SLIDING_PICTURES.length) : null;
    return {
      level: config.level,
      size,
      picture,
      tiles: shuffle(seed, size),
      lastSlid: [],
      moves: 0,
      slides: 0,
      par: PARS[size],
      score: 0,
      completed: false,
      completedAtMs: null,
      elapsedMs: 0,
      seed,
    };
  },

  parseAction(type, payload) {
    if (!isRecord(payload)) return null;
    if (type === 'SLIDE') return isNonNegativeInt(payload.cell) ? { type, payload: { cell: payload.cell } } : null;
    if (type === 'MOVE') {
      const dir = payload.dir;
      return dir === 'up' || dir === 'down' || dir === 'left' || dir === 'right' ? { type, payload: { dir } } : null;
    }
    return null;
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action, tMs) {
    if (state.completed) return state;
    if (action.type === 'SLIDE') return slide(state, action.payload.cell, tMs);
    const cell = slidingCellFor(state.tiles, state.size, action.payload.dir);
    return cell === null ? state : slide(state, cell, tMs);
  },

  isOver: (state) => state.completed,
  score: (state) => state.score,

  progress(state) {
    if (state.completed) return 1;
    const placed = state.tiles.filter((t, i) => t !== 0 && t === i + 1).length;
    return placed / (state.tiles.length - 1);
  },

  result: (state) => ({
    size: state.size,
    moves: state.moves,
    par: state.par,
    picture: state.picture !== null,
    solved: state.completed,
    completedInSeconds: Math.floor((state.completedAtMs ?? state.elapsedMs) / 1000),
  }),

  achievements: [
    { id: 'sliding_solved', name: 'In order', description: 'Slide a puzzle back into order', earned: (r) => r.solved },
    { id: 'sliding_par', name: 'Under par', description: 'Solve a puzzle in no more moves than its par', earned: (r) => r.solved && r.moves <= r.par },
    { id: 'sliding_grand', name: 'Grand grid', description: 'Solve the 5 × 5 puzzle', earned: (r) => r.solved && r.size === 5 },
    { id: 'sliding_painter', name: 'Picture perfect', description: 'Solve a picture puzzle', earned: (r) => r.solved && r.picture },
  ],

  // The order to restore is no secret, but the seed is; the device could also run a solver.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),
  soloRanked: false,

  dailyConfigs: [{ level: 'easy' }, { level: 'medium' }, { level: 'medium', pictureTiles: true }, { level: 'hard' }],

  limits: {
    maxActions: 5000,
    maxDurationMs: () => 60 * 60 * 1000,
    minActionIntervalMs: 60,
    allowPause: true,
  },

  race: { ranking: 'time_then_score' },
};
