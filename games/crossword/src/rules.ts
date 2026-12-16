import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import { CROSSWORD_WORDS } from './clues';
import { GridShape, makeGrid } from './generate';

export const CROSSWORD_GAME_ID = 'game_crossword_001';

/**
 * Crossword: a small square grid of white and black squares. Each run of white squares across or
 * down is the answer to a numbered clue; answers cross, so a letter found for one helps with the
 * other. Type a letter into each white square. The grid is solved when every square holds the
 * right letter.
 *
 * Help: Check marks the wrong letters in a square, a word or the whole grid; Reveal fills in the
 * right letters (they count for nothing). With "Show mistakes as you type" on, a wrong letter is
 * marked as soon as it goes in.
 */

export type CrosswordLevel = 'easy' | 'medium' | 'hard';
export type CrosswordDir = 'across' | 'down';
export type CrosswordScope = 'square' | 'word' | 'grid';

export interface CrosswordConfig {
  level: CrosswordLevel;
  /** Mark a wrong letter as soon as it is typed. Off by default. */
  showMistakes: boolean;
}

export interface CrosswordClue {
  number: number;
  dir: CrosswordDir;
  /** Squares of the answer, in reading order. */
  cells: number[];
  clue: string;
  /** The answer (blank in what a player may see, view()). */
  answer: string;
}

export type CrosswordLast =
  | { kind: 'enter'; cell: number }
  | { kind: 'erase'; cell: number }
  | { kind: 'check'; scope: CrosswordScope; cells: number[]; wrong: number }
  | { kind: 'reveal'; scope: CrosswordScope; cells: number[] };

export interface CrosswordState {
  level: CrosswordLevel;
  showMistakes: boolean;
  seed: string;
  size: number;
  black: boolean[];
  /** The clue number shown in each square (0 for none). */
  numbers: number[];
  /** The right letter of each white square ('' for black squares; all blank in view()). */
  solution: string[];
  /** The player's letters ('' for empty). */
  entries: string[];
  /** Squares marked wrong, by Check or as you type. A new letter clears the mark. */
  wrong: boolean[];
  /** Squares filled in by Reveal: they stay right and can't be changed. */
  revealed: boolean[];
  /** Across clues in number order, then down clues. */
  clues: CrosswordClue[];
  /** Letters typed and erased, checks and reveals. */
  moves: number;
  checks: number;
  /** Squares Reveal put right. */
  revealedCount: number;
  /** Wrong letters ever marked, by Check or as you type. */
  marked: number;
  last: CrosswordLast | null;
  over: boolean;
  solvedAtMs: number | null;
  elapsedMs: number;
}

export type CrosswordAction =
  | RulesAction<'ENTER', { cell: number; letter: string }>
  | RulesAction<'ERASE', { cell: number }>
  | RulesAction<'CHECK', { scope: CrosswordScope; cell: number; dir: CrosswordDir }>
  | RulesAction<'REVEAL', { scope: CrosswordScope; cell: number; dir: CrosswordDir }>;

export interface CrosswordResult {
  solved: boolean;
  level: CrosswordLevel;
  size: number;
  squares: number;
  revealed: number;
  checks: number;
  marked: number;
  showMistakes: boolean;
  completedInSeconds: number;
}

/** Grid size and pattern limits for each level. */
export const CROSSWORD_LEVELS: Record<CrosswordLevel, GridShape> = {
  easy: { size: 5, maxRun: 5, maxUnchecked: 0.3, maxBlack: 0.3 },
  medium: { size: 7, maxRun: 6, maxUnchecked: 0.35, maxBlack: 0.35 },
  hard: { size: 9, maxRun: 6, maxUnchecked: 0.35, maxBlack: 0.35 },
};

const SQUARE_POINTS = 10;
const SOLVE_BONUS: Record<CrosswordLevel, number> = { easy: 200, medium: 450, hard: 800 };
const CHECK_COST = 5;

const CLUE_OF = new Map(CROSSWORD_WORDS.map((w) => [w.word, w.clue]));

/** Number the grid and list its clues: across first, each in number order. */
function numberGrid(size: number, black: readonly boolean[], letters: readonly string[], slots: { dir: CrosswordDir; cells: number[] }[]) {
  const numbers = new Array<number>(size * size).fill(0);
  const starts = new Set(slots.map((s) => s.cells[0]));
  let n = 0;
  for (let cell = 0; cell < size * size; cell++) if (!black[cell] && starts.has(cell)) numbers[cell] = ++n;
  const clues: CrosswordClue[] = slots
    .map((s) => {
      const answer = s.cells.map((c) => letters[c]).join('');
      return { number: numbers[s.cells[0]], dir: s.dir, cells: s.cells.slice(), clue: CLUE_OF.get(answer) ?? '', answer };
    })
    .sort((a, b) => (a.dir === b.dir ? a.number - b.number : a.dir === 'across' ? -1 : 1));
  return { numbers, clues };
}

/** The clue in direction `dir` through `cell` (or, if none, the one the other way); -1 for a black square. */
export function crosswordClueAt(state: Pick<CrosswordState, 'clues'>, cell: number, dir: CrosswordDir): number {
  const same = state.clues.findIndex((c) => c.dir === dir && c.cells.includes(cell));
  return same >= 0 ? same : state.clues.findIndex((c) => c.cells.includes(cell));
}

/** The squares an action's scope covers: the square, its word in `dir`, or the whole grid. */
export function crosswordScopeCells(state: Pick<CrosswordState, 'clues' | 'black'>, scope: CrosswordScope, cell: number, dir: CrosswordDir): number[] {
  if (scope === 'grid') return state.black.map((b, i) => (b ? -1 : i)).filter((i) => i >= 0);
  if (cell >= state.black.length || state.black[cell]) return [];
  if (scope === 'square') return [cell];
  const clue = crosswordClueAt(state, cell, dir);
  return clue >= 0 ? state.clues[clue].cells.slice() : [];
}

/** Squares the player has filled in right, not counting revealed ones. */
function ownRight(state: CrosswordState): number {
  let n = 0;
  state.entries.forEach((e, i) => {
    if (e && !state.revealed[i] && e === state.solution[i]) n++;
  });
  return n;
}

const whiteCount = (state: Pick<CrosswordState, 'black'>) => state.black.filter((b) => !b).length;

function withSolved(state: CrosswordState, tMs: number): CrosswordState {
  if (state.over) return state;
  const solved = state.solution.every((ch, i) => state.black[i] || state.entries[i] === ch);
  return solved ? { ...state, over: true, solvedAtMs: tMs } : state;
}

/** The grid as a player may see it: no answers, no seed. */
function hidden(state: CrosswordState): CrosswordState {
  return {
    ...state,
    seed: '',
    elapsedMs: 0,
    solution: state.solution.map(() => ''),
    clues: state.clues.map((c) => ({ ...c, answer: '' })),
  };
}

export const crosswordRules: GameRules<CrosswordConfig, CrosswordState, CrosswordAction, CrosswordResult> = {
  gameId: CROSSWORD_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('showMistakes', 'Show mistakes as you type', false)],
  // The answers are on the device in solo play.
  soloRanked: false,
  dailyConfigs: [{ level: 'easy' }, { level: 'medium' }, { level: 'medium' }, { level: 'hard' }, { level: 'hard', showMistakes: true }],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      showMistakes: readBool(config, 'showMistakes', false),
    };
  },

  init(seed, config) {
    const grid = makeGrid(CROSSWORD_LEVELS[config.level], createRng(seed).fork('crossword'));
    const { numbers, clues } = numberGrid(grid.size, grid.black, grid.letters, grid.slots);
    const cells = grid.size * grid.size;
    return {
      level: config.level,
      showMistakes: config.showMistakes,
      seed,
      size: grid.size,
      black: grid.black,
      numbers,
      solution: grid.letters,
      entries: new Array<string>(cells).fill(''),
      wrong: new Array<boolean>(cells).fill(false),
      revealed: new Array<boolean>(cells).fill(false),
      clues,
      moves: 0,
      checks: 0,
      revealedCount: 0,
      marked: 0,
      last: null,
      over: false,
      solvedAtMs: null,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if (!isRecord(payload)) return null;
    const { cell } = payload;
    if (!isNonNegativeInt(cell)) return null;
    if (type === 'ENTER') {
      const letter = typeof payload.letter === 'string' ? payload.letter.toLowerCase() : '';
      return /^[a-z]$/.test(letter) ? { type, payload: { cell, letter } } : null;
    }
    if (type === 'ERASE') return { type, payload: { cell } };
    if (type === 'CHECK' || type === 'REVEAL') {
      const { scope } = payload;
      const dir = payload.dir ?? 'across';
      if (scope !== 'square' && scope !== 'word' && scope !== 'grid') return null;
      if (dir !== 'across' && dir !== 'down') return null;
      return { type, payload: { scope, cell, dir } };
    }
    return null;
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action, tMs) {
    if (state.over) return state;
    const { cell } = action.payload;
    const cells = state.size * state.size;
    switch (action.type) {
      case 'ENTER': {
        const { letter } = action.payload;
        if (cell >= cells || state.black[cell] || state.revealed[cell] || state.entries[cell] === letter) return state;
        const entries = state.entries.slice();
        const wrong = state.wrong.slice();
        entries[cell] = letter;
        wrong[cell] = state.showMistakes && letter !== state.solution[cell];
        const next: CrosswordState = { ...state, entries, wrong, moves: state.moves + 1, marked: state.marked + (wrong[cell] ? 1 : 0), last: { kind: 'enter', cell } };
        return withSolved(next, tMs);
      }
      case 'ERASE': {
        if (cell >= cells || state.black[cell] || state.revealed[cell] || !state.entries[cell]) return state;
        const entries = state.entries.slice();
        const wrong = state.wrong.slice();
        entries[cell] = '';
        wrong[cell] = false;
        return { ...state, entries, wrong, moves: state.moves + 1, last: { kind: 'erase', cell } };
      }
      case 'CHECK': {
        const scoped = crosswordScopeCells(state, action.payload.scope, cell, action.payload.dir);
        // Only letters typed by the player can be wrong; empty squares are left alone.
        const filled = scoped.filter((c) => state.entries[c] && !state.revealed[c]);
        if (!filled.length) return state;
        const wrong = state.wrong.slice();
        let fresh = 0;
        let bad = 0;
        for (const c of filled) {
          const isWrong = state.entries[c] !== state.solution[c];
          if (isWrong) {
            bad++;
            if (!wrong[c]) fresh++;
          }
          wrong[c] = isWrong;
        }
        return {
          ...state,
          wrong,
          moves: state.moves + 1,
          checks: state.checks + 1,
          marked: state.marked + fresh,
          last: { kind: 'check', scope: action.payload.scope, cells: filled, wrong: bad },
        };
      }
      case 'REVEAL': {
        const scoped = crosswordScopeCells(state, action.payload.scope, cell, action.payload.dir);
        const todo = scoped.filter((c) => !state.revealed[c] && state.entries[c] !== state.solution[c]);
        if (!todo.length) return state;
        const entries = state.entries.slice();
        const wrong = state.wrong.slice();
        const revealed = state.revealed.slice();
        for (const c of todo) {
          entries[c] = state.solution[c];
          wrong[c] = false;
          revealed[c] = true;
        }
        const next: CrosswordState = {
          ...state,
          entries,
          wrong,
          revealed,
          moves: state.moves + 1,
          revealedCount: state.revealedCount + todo.length,
          last: { kind: 'reveal', scope: action.payload.scope, cells: todo },
        };
        return withSolved(next, tMs);
      }
    }
    return state;
  },

  isOver: (state) => state.over,

  score(state) {
    let points = SQUARE_POINTS * ownRight(state) - CHECK_COST * state.checks;
    if (state.over) {
      points += SOLVE_BONUS[state.level];
      if (state.checks === 0 && state.revealedCount === 0) points += SOLVE_BONUS[state.level] / 2;
    }
    return Math.max(0, points);
  },

  progress(state) {
    if (state.over) return 1;
    const white = whiteCount(state);
    return white ? Math.min(0.95, ownRight(state) / white) : 0;
  },

  achievements: [
    { id: 'crossword_clean', name: 'Clean sheet', description: 'Solve a crossword without checking or revealing anything', earned: (r) => r.solved && r.checks === 0 && r.revealed === 0 },
    { id: 'crossword_big', name: 'Big grid', description: 'Solve a Hard crossword (9 by 9) with nothing revealed', earned: (r) => r.solved && r.level === 'hard' && r.revealed === 0 },
    { id: 'crossword_quick', name: 'Quick pencil', description: 'Solve a Medium or Hard crossword in under four minutes', earned: (r) => r.solved && r.level !== 'easy' && r.completedInSeconds < 240 },
  ],

  result: (state) => ({
    solved: state.over,
    level: state.level,
    size: state.size,
    squares: whiteCount(state),
    revealed: state.revealedCount,
    checks: state.checks,
    marked: state.marked,
    showMistakes: state.showMistakes,
    completedInSeconds: Math.floor((state.solvedAtMs ?? state.elapsedMs) / 1000),
  }),

  limits: {
    maxActions: 3000,
    maxDurationMs: () => 2 * 3600 * 1000,
    minActionIntervalMs: 60,
    allowPause: true,
  },

  race: { ranking: 'time_then_score' },

  // The answers are the secret (and the seed would give them away).
  view: hidden,
};
