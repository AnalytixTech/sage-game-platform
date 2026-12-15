import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const NUMBER_MERGE_GAME_ID = 'game_number_merge_001';

/**
 * Number Merge: a sliding-tile puzzle for one player.
 *
 * Tiles sit on a square grid. A move slides every tile as far as it goes in one direction (up,
 * down, left or right). Two tiles with the same number that run into each other merge into one
 * tile with double the number, and the merged number is added to the score; a tile merges at
 * most once per move. A move that changes nothing is not allowed. After every move a new tile (a
 * 2, sometimes a 4) appears on a random empty cell, drawn from the seed. You win when a tile
 * reaches the level's target, and the game ends when no move is left.
 */

export type NumberMergeLevel = 'easy' | 'medium' | 'hard';
export type NumberMergeDir = 'up' | 'down' | 'left' | 'right';
export const NUMBER_MERGE_DIRS: readonly NumberMergeDir[] = ['up', 'down', 'left', 'right'];

export interface NumberMergeConfig {
  level: NumberMergeLevel;
  /** The last move may be taken back (once per move). Off by default. */
  undo: boolean;
  /** New tiles are sometimes a 4 (one in ten). On by default; off, every new tile is a 2. */
  fours: boolean;
}

/** One tile. `from` is the cell it slid from in the latest move; `born` says how it appeared then. */
export interface NumberMergeTile {
  id: number;
  value: number;
  cell: number;
  from?: number;
  born?: 'spawn' | 'merge';
}

/** A tile used up by a merge in the latest move: it slid from `from` into `to` and vanished. */
export interface NumberMergeGhost {
  id: number;
  value: number;
  from: number;
  to: number;
}

export interface NumberMergeSnapshot {
  tiles: NumberMergeTile[];
  score: number;
  moves: number;
  nextId: number;
}

export interface NumberMergeState {
  level: NumberMergeLevel;
  size: number;
  target: number;
  undo: boolean;
  fours: boolean;
  seed: string;
  tiles: NumberMergeTile[];
  ghosts: NumberMergeGhost[];
  nextId: number;
  /** Merge points so far. */
  score: number;
  /** Points from the latest move. */
  gain: number;
  moves: number;
  /** The largest tile made so far. */
  best: number;
  lastDir?: NumberMergeDir;
  /** The position before the latest move, while it may still be taken back (undo switch). */
  previous: NumberMergeSnapshot | null;
  undos: number;
  over: boolean;
  outcome?: 'won' | 'stuck';
  wonAtMs: number | null;
  elapsedMs: number;
}

export type NumberMergeAction = RulesAction<'MOVE', { dir: NumberMergeDir }> | RulesAction<'UNDO', Record<string, never>>;

export interface NumberMergeResult {
  moves: number;
  best: number;
  target: number;
  won: boolean;
  undos: number;
  level: NumberMergeLevel;
  completedInSeconds: number;
}

/** Grid side and winning tile for each level. */
export const NUMBER_MERGE_LEVELS: Record<NumberMergeLevel, { size: number; target: number }> = {
  easy: { size: 5, target: 512 },
  medium: { size: 4, target: 1024 },
  hard: { size: 4, target: 2048 },
};
const WIN_BONUS: Record<NumberMergeLevel, number> = { easy: 500, medium: 1500, hard: 4000 };

// ---------------------------------------------------------------- Sliding

/** The cells of each line in the order tiles slide along it: the first cell is the edge they slide to. */
export function numberMergeLines(size: number, dir: NumberMergeDir): number[][] {
  const lines: number[][] = [];
  for (let a = 0; a < size; a++) {
    const line: number[] = [];
    for (let b = 0; b < size; b++) {
      if (dir === 'left') line.push(a * size + b);
      else if (dir === 'right') line.push(a * size + (size - 1 - b));
      else if (dir === 'up') line.push(b * size + a);
      else line.push((size - 1 - b) * size + a);
    }
    lines.push(line);
  }
  return lines;
}

export interface SlideOutcome {
  tiles: NumberMergeTile[];
  ghosts: NumberMergeGhost[];
  gain: number;
  moved: boolean;
  nextId: number;
}

/** Slide every tile one way and merge equal pairs. Pure: tiles are copied. */
export function slideTiles(tiles: readonly NumberMergeTile[], size: number, dir: NumberMergeDir, nextId: number): SlideOutcome {
  const at = new Map<number, NumberMergeTile>();
  for (const t of tiles) at.set(t.cell, t);
  const out: NumberMergeTile[] = [];
  const ghosts: NumberMergeGhost[] = [];
  let gain = 0;
  let moved = false;
  let id = nextId;
  for (const line of numberMergeLines(size, dir)) {
    const row = line.map((cell) => at.get(cell)).filter((t): t is NumberMergeTile => !!t);
    let slot = 0;
    for (let i = 0; i < row.length; i++) {
      const t = row[i];
      const next = row[i + 1];
      const to = line[slot];
      if (next && next.value === t.value) {
        const value = t.value * 2;
        ghosts.push({ id: t.id, value: t.value, from: t.cell, to }, { id: next.id, value: next.value, from: next.cell, to });
        out.push({ id: id++, value, cell: to, born: 'merge' });
        gain += value;
        moved = true;
        i++;
      } else {
        if (t.cell !== to) moved = true;
        out.push({ id: t.id, value: t.value, cell: to, from: t.cell });
      }
      slot++;
    }
  }
  out.sort((a, b) => a.cell - b.cell);
  return { tiles: out, ghosts, gain, moved, nextId: id };
}

/** True when some move would change the board. */
export function numberMergeCanMove(tiles: readonly NumberMergeTile[], size: number): boolean {
  if (tiles.length < size * size) return true;
  const grid: number[] = Array(size * size).fill(0);
  for (const t of tiles) grid[t.cell] = t.value;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const v = grid[r * size + c];
      if (c + 1 < size && grid[r * size + c + 1] === v) return true;
      if (r + 1 < size && grid[(r + 1) * size + c] === v) return true;
    }
  }
  return false;
}

/** The directions that change the board now. */
export function numberMergeMoves(state: Pick<NumberMergeState, 'tiles' | 'size' | 'over'>): NumberMergeDir[] {
  if (state.over) return [];
  return NUMBER_MERGE_DIRS.filter((d) => slideTiles(state.tiles, state.size, d, 0).moved);
}

/** The number in each cell (0 for empty), row by row. */
export function numberMergeGrid(state: Pick<NumberMergeState, 'tiles' | 'size'>): number[] {
  const grid: number[] = Array(state.size * state.size).fill(0);
  for (const t of state.tiles) grid[t.cell] = t.value;
  return grid;
}

function spawn(tiles: NumberMergeTile[], size: number, fours: boolean, seed: string, key: string, nextId: number): { tiles: NumberMergeTile[]; nextId: number } {
  const used = new Set(tiles.map((t) => t.cell));
  const empty: number[] = [];
  for (let c = 0; c < size * size; c++) if (!used.has(c)) empty.push(c);
  if (!empty.length) return { tiles, nextId };
  const rng = createRng(`${seed}|${key}`).fork('number-merge');
  const cell = empty[rng.int(empty.length)];
  const value = fours && rng.int(10) === 0 ? 4 : 2;
  const out = [...tiles, { id: nextId, value, cell, born: 'spawn' as const }].sort((a, b) => a.cell - b.cell);
  return { tiles: out, nextId: nextId + 1 };
}

const strip = (tiles: readonly NumberMergeTile[]): NumberMergeTile[] => tiles.map((t) => ({ id: t.id, value: t.value, cell: t.cell }));

// ---------------------------------------------------------------- Rules

export const numberMergeRules: GameRules<NumberMergeConfig, NumberMergeState, NumberMergeAction, NumberMergeResult> = {
  gameId: NUMBER_MERGE_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('undo', 'Undo one move', false), ruleSwitch('fours', 'Fours appear')],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      undo: readBool(config, 'undo', false),
      fours: readBool(config, 'fours', true),
    };
  },

  init(seed, config) {
    const { size, target } = NUMBER_MERGE_LEVELS[config.level];
    let placed = spawn([], size, config.fours, seed, 'start-a', 1);
    placed = spawn(placed.tiles, size, config.fours, seed, 'start-b', placed.nextId);
    return {
      level: config.level,
      size,
      target,
      undo: config.undo,
      fours: config.fours,
      seed,
      tiles: placed.tiles,
      ghosts: [],
      nextId: placed.nextId,
      score: 0,
      gain: 0,
      moves: 0,
      best: Math.max(...placed.tiles.map((t) => t.value)),
      previous: null,
      undos: 0,
      over: false,
      wonAtMs: null,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload): NumberMergeAction | null {
    if (type === 'UNDO') return { type: 'UNDO', payload: {} };
    if (type !== 'MOVE' || !isRecord(payload)) return null;
    const dir = payload.dir;
    if (typeof dir !== 'string' || !(NUMBER_MERGE_DIRS as readonly string[]).includes(dir)) return null;
    return { type: 'MOVE', payload: { dir: dir as NumberMergeDir } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action, tMs) {
    if (state.over) return state;
    if (action.type === 'UNDO') {
      if (!state.undo || !state.previous) return state;
      const p = state.previous;
      return {
        ...state,
        tiles: strip(p.tiles),
        ghosts: [],
        score: p.score,
        moves: p.moves,
        nextId: Math.max(state.nextId, p.nextId),
        gain: 0,
        lastDir: undefined,
        previous: null,
        undos: state.undos + 1,
      };
    }
    const dir = action.payload.dir;
    const slid = slideTiles(state.tiles, state.size, dir, state.nextId);
    if (!slid.moved) return state;
    const moves = state.moves + 1;
    // Keyed on the move number, so a move taken back and played again brings the same new tile.
    const placed = spawn(slid.tiles, state.size, state.fours, state.seed, `move-${moves}`, slid.nextId);
    const best = Math.max(state.best, ...placed.tiles.map((t) => t.value));
    const next: NumberMergeState = {
      ...state,
      tiles: placed.tiles,
      ghosts: slid.ghosts,
      nextId: placed.nextId,
      score: state.score + slid.gain,
      gain: slid.gain,
      moves,
      best,
      lastDir: dir,
      previous: state.undo ? { tiles: strip(state.tiles), score: state.score, moves: state.moves, nextId: state.nextId } : null,
    };
    if (best >= state.target) return { ...next, over: true, outcome: 'won', wonAtMs: tMs, previous: null };
    if (!numberMergeCanMove(next.tiles, next.size)) return { ...next, over: true, outcome: 'stuck', previous: null };
    return next;
  },

  isOver: (state) => state.over,
  score: (state) => state.score + (state.outcome === 'won' ? WIN_BONUS[state.level] : 0),
  progress: (state) => (state.outcome === 'won' ? 1 : Math.min(0.99, Math.log2(state.best) / Math.log2(state.target))),

  result: (state) => ({
    moves: state.moves,
    best: state.best,
    target: state.target,
    won: state.outcome === 'won',
    undos: state.undos,
    level: state.level,
    completedInSeconds: Math.floor((state.wonAtMs ?? state.elapsedMs) / 1000),
  }),

  achievements: [
    { id: 'number_merge_target', name: 'Target hit', description: 'Make the target tile', earned: (r) => r.won },
    { id: 'number_merge_steady', name: 'No take-backs', description: 'Make the target tile without undoing a move', earned: (r) => r.won && r.undos === 0 },
    { id: 'number_merge_summit', name: 'Summit', description: 'Make the target tile on Hard', earned: (r) => r.won && r.level === 'hard' },
    { id: 'number_merge_256', name: 'Quarter way', description: 'Make a tile of 256 or more', earned: (r) => r.best >= 256 },
  ],

  limits: {
    maxActions: 6000,
    maxDurationMs: () => 3 * 3600 * 1000,
    minActionIntervalMs: 40,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  // The seed would tell where every new tile is going to appear, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  soloRanked: false,

  dailyConfigs: [
    { level: 'easy', undo: false, fours: true },
    { level: 'medium', undo: false, fours: true },
    { level: 'medium', undo: true, fours: true },
    { level: 'hard', undo: true, fours: false },
  ],
};
