import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import { Cage, generateMathCage } from './puzzle';

export const MATH_CAGE_GAME_ID = 'game_math_cage_001';

/**
 * Math Cage: fill a square grid so every row and every column holds each number once. The grid
 * is split into cages; the numbers in a cage must reach the cage's target with its operation
 * (add, take away, multiply or divide; a one-cell cage simply gives its number). Numbers may
 * repeat inside a cage when they sit in different rows and columns. Every puzzle has exactly one
 * solution, also with "Show operations" off, when only the targets are shown.
 */

export type MathCageLevel = 'easy' | 'medium' | 'hard';

export interface MathCageConfig {
  level: MathCageLevel;
  /** Each cage shows its operation as well as its target. On by default. */
  showOps: boolean;
}

/** A cage as the player sees it: op '?' when operations are hidden. */
export interface MathCageCage {
  cells: number[];
  op: Cage['op'] | '?';
  target: number;
}

/** Per-cell arrays are row-major (index = row * size + col). */
export interface MathCageState {
  level: MathCageLevel;
  size: number;
  showOps: boolean;
  cages: MathCageCage[];
  /** Which cage each cell belongs to. */
  cageOf: number[];
  /** The answer (all zeros in view() until the puzzle is solved). */
  solution: number[];
  values: number[];
  /** Pencil marks as bitmasks (bit d set = note d). */
  notes: number[];
  /** Entries that are not the answer (shown as mistakes). */
  wrong: boolean[];
  /** Cells that already earned their points or were filled by a hint. */
  credited: boolean[];
  /** The cell changed by the latest action, or -1. */
  lastCell: number;
  moves: number;
  mistakes: number;
  hintsUsed: number;
  score: number;
  completed: boolean;
  completedAtMs: number | null;
  elapsedMs: number;
}

export type MathCageAction =
  | RulesAction<'ENTER', { cell: number; value: number }>
  | RulesAction<'NOTE', { cell: number; value: number }>
  | RulesAction<'ERASE', { cell: number }>
  | RulesAction<'HINT', { cell?: number }>;

export interface MathCageResult {
  solved: boolean;
  level: MathCageLevel;
  size: number;
  showOps: boolean;
  mistakes: number;
  hintsUsed: number;
  moves: number;
  completedInSeconds: number;
}

/** Grid side for each level. */
export const MATH_CAGE_SIZES: Record<MathCageLevel, number> = { easy: 4, medium: 5, hard: 6 };
const CELL_POINTS = 20;
const MISTAKE_PENALTY = 40;
const HINT_PENALTY = 80;
const COMPLETION_BONUS: Record<MathCageLevel, number> = { easy: 300, medium: 600, hard: 1000 };
/** Hidden operations make a puzzle harder: the bonus grows by half. */
const HIDDEN_OPS_FACTOR = 1.5;

const isSolved = (s: Pick<MathCageState, 'values' | 'solution'>) => s.values.every((v, i) => v === s.solution[i]);

function withCompletion(state: MathCageState, tMs: number): MathCageState {
  if (state.completed || !isSolved(state)) return state;
  const bonus = Math.round(COMPLETION_BONUS[state.level] * (state.showOps ? 1 : HIDDEN_OPS_FACTOR));
  return { ...state, completed: true, completedAtMs: tMs, score: state.score + bonus };
}

export const mathCageRules: GameRules<MathCageConfig, MathCageState, MathCageAction, MathCageResult> = {
  gameId: MATH_CAGE_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('showOps', 'Show operations', true)],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), showOps: readBool(config, 'showOps', true) };
  },

  init(seed, config) {
    const size = MATH_CAGE_SIZES[config.level];
    const { cages, solution } = generateMathCage(size, createRng(seed).fork('math-cage'), !config.showOps);
    const cells = size * size;
    const cageOf = Array<number>(cells).fill(0);
    cages.forEach((cage, k) => cage.cells.forEach((cell) => (cageOf[cell] = k)));
    return {
      level: config.level,
      size,
      showOps: config.showOps,
      cages: cages.map((cage) => ({ cells: cage.cells.slice(), op: config.showOps || cage.op === '=' ? cage.op : '?', target: cage.target })),
      cageOf,
      solution,
      values: Array<number>(cells).fill(0),
      notes: Array<number>(cells).fill(0),
      wrong: Array<boolean>(cells).fill(false),
      credited: Array<boolean>(cells).fill(false),
      lastCell: -1,
      moves: 0,
      mistakes: 0,
      hintsUsed: 0,
      score: 0,
      completed: false,
      completedAtMs: null,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if (!isRecord(payload)) return null;
    const { cell, value } = payload;
    switch (type) {
      case 'ENTER':
      case 'NOTE':
        if (!isNonNegativeInt(cell) || !isNonNegativeInt(value)) return null;
        return { type, payload: { cell, value } };
      case 'ERASE':
        if (!isNonNegativeInt(cell)) return null;
        return { type, payload: { cell } };
      case 'HINT':
        if (cell !== undefined && !isNonNegativeInt(cell)) return null;
        return { type, payload: cell === undefined ? {} : { cell } };
      default:
        return null;
    }
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action, tMs) {
    if (state.completed) return state;
    const cells = state.values.length;
    switch (action.type) {
      case 'ENTER': {
        const { cell, value } = action.payload;
        if (cell >= cells || value > state.size || value === state.values[cell]) return state;
        const values = state.values.slice();
        const notes = state.notes.slice();
        const wrong = state.wrong.slice();
        values[cell] = value;
        notes[cell] = 0;
        wrong[cell] = false;
        // Entering 0 clears the cell; it is neither a move nor a mistake.
        if (value === 0) return { ...state, values, notes, wrong, lastCell: cell };
        const next: MathCageState = { ...state, values, notes, wrong, lastCell: cell, moves: state.moves + 1 };
        if (value === state.solution[cell]) {
          // A right number clears that pencil mark from the rest of its row and column.
          const n = state.size;
          const r = Math.floor(cell / n);
          const c = cell % n;
          for (let k = 0; k < n; k++) {
            notes[r * n + k] &= ~(1 << value);
            notes[k * n + c] &= ~(1 << value);
          }
          if (!state.credited[cell]) {
            const credited = state.credited.slice();
            credited[cell] = true;
            next.credited = credited;
            next.score = state.score + CELL_POINTS;
          }
        } else {
          wrong[cell] = true;
          next.mistakes = state.mistakes + 1;
          next.score = state.score - MISTAKE_PENALTY;
        }
        return withCompletion(next, tMs);
      }

      case 'NOTE': {
        const { cell, value } = action.payload;
        if (cell >= cells || value < 1 || value > state.size || state.values[cell] !== 0) return state;
        const notes = state.notes.slice();
        notes[cell] ^= 1 << value;
        return { ...state, notes, lastCell: cell };
      }

      case 'ERASE': {
        const { cell } = action.payload;
        if (cell >= cells || (state.values[cell] === 0 && state.notes[cell] === 0)) return state;
        const values = state.values.slice();
        const notes = state.notes.slice();
        const wrong = state.wrong.slice();
        values[cell] = 0;
        notes[cell] = 0;
        wrong[cell] = false;
        return { ...state, values, notes, wrong, lastCell: cell };
      }

      case 'HINT': {
        const needsHint = (i: number) => state.values[i] !== state.solution[i];
        const asked = action.payload.cell;
        let target = asked !== undefined && asked < cells && needsHint(asked) ? asked : -1;
        if (target === -1) target = state.values.findIndex((_, i) => needsHint(i));
        if (target === -1) return state;
        const values = state.values.slice();
        const notes = state.notes.slice();
        const wrong = state.wrong.slice();
        const credited = state.credited.slice();
        values[target] = state.solution[target];
        notes[target] = 0;
        wrong[target] = false;
        credited[target] = true;
        return withCompletion(
          { ...state, values, notes, wrong, credited, lastCell: target, hintsUsed: state.hintsUsed + 1, score: state.score - HINT_PENALTY },
          tMs
        );
      }
    }
  },

  isOver: (state) => state.completed,
  // The running total may dip below zero; only the final score is floored.
  score: (state) => Math.max(0, state.score),
  progress: (state) => (state.completed ? 1 : state.values.filter((v, i) => v && v === state.solution[i]).length / state.values.length),

  result: (state) => ({
    solved: state.completed,
    level: state.level,
    size: state.size,
    showOps: state.showOps,
    mistakes: state.mistakes,
    hintsUsed: state.hintsUsed,
    moves: state.moves,
    completedInSeconds: Math.floor((state.completedAtMs ?? state.elapsedMs) / 1000),
  }),

  achievements: [
    { id: 'math_cage_solved', name: 'Caged', description: 'Solve a Math Cage puzzle', earned: (r) => r.solved },
    { id: 'math_cage_clean', name: 'Sharp sums', description: 'Solve a puzzle with no mistakes and no hints', earned: (r) => r.solved && r.mistakes === 0 && r.hintsUsed === 0 },
    { id: 'math_cage_blind', name: 'Reading between the lines', description: 'Solve a puzzle with the operations hidden', earned: (r) => r.solved && !r.showOps },
    { id: 'math_cage_quick', name: 'Quick reckoner', description: 'Solve a Hard puzzle in under five minutes', earned: (r) => r.solved && r.level === 'hard' && r.completedInSeconds < 300 },
  ],

  limits: {
    maxActions: 2000,
    maxDurationMs: () => 2 * 3600 * 1000,
    minActionIntervalMs: 80,
    allowPause: true,
  },

  race: { ranking: 'time_then_score' },

  // The answer stays on the server until the puzzle is solved.
  view: (state) => ({ ...state, elapsedMs: 0, solution: state.completed ? state.solution : state.solution.map(() => 0) }),

  soloRanked: false,

  dailyConfigs: [
    { level: 'easy', showOps: true },
    { level: 'medium', showOps: true },
    { level: 'hard', showOps: true },
    { level: 'medium', showOps: false },
  ],
};
