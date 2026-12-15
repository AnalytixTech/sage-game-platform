import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, Rng, ruleSwitch } from '@sagegames/engine';
import { isLadderWord, isOneStep, joinsWithin, LADDER_MAX_LENGTH, ladderNeighbours, ladderPath } from './graph';
import { LADDER_WORDS } from './words';

export const WORD_LADDER_GAME_ID = 'game_word_ladder_001';

/**
 * Word Ladder: climb from a start word to a target word one rung at a time. Each rung changes one
 * letter of the word above it and must itself be a real word, never one already on the ladder.
 * Every puzzle is made by a breadth-first search over everyday words, so its fewest steps (par)
 * is known; no ladder through any dictionary words is shorter.
 *
 * With "Allow adding or removing a letter" on, a rung may also add a letter anywhere or take one
 * out (cold, cord, chord), and the target may be a letter longer or shorter than the start.
 */

export type WordLadderLevel = 'easy' | 'medium' | 'hard';

export interface WordLadderConfig {
  level: WordLadderLevel;
  /** A rung may add or remove a letter as well as change one. Off by default. */
  addRemove: boolean;
}

export type WordLadderLast =
  | { kind: 'step'; word: string }
  | { kind: 'hint'; word: string }
  | { kind: 'undo'; word: string }
  /** A hint from a dead end: the last rung was taken back. */
  | { kind: 'back'; word: string };

export interface WordLadderState {
  level: WordLadderLevel;
  addRemove: boolean;
  seed: string;
  start: string;
  target: string;
  /** The fewest steps from start to target. */
  par: number;
  /** One shortest ladder, start to target (empty in what a player may see, view()). */
  solution: string[];
  /** The ladder so far: the start word, then each rung; the last is the current word. */
  ladder: string[];
  /** Rungs climbed, rungs taken back, and hints. */
  moves: number;
  hints: number;
  undos: number;
  last: WordLadderLast | null;
  over: boolean;
  solvedAtMs: number | null;
  elapsedMs: number;
}

export type WordLadderAction = RulesAction<'STEP', { word: string }> | RulesAction<'UNDO', Record<string, never>> | RulesAction<'HINT', Record<string, never>>;

export interface WordLadderResult {
  solved: boolean;
  level: WordLadderLevel;
  steps: number;
  par: number;
  hints: number;
  undos: number;
  addRemove: boolean;
  completedInSeconds: number;
}

/** Word length of the start word and the fewest steps a puzzle may need, for each level. */
export const WORD_LADDER_LEVELS: Record<WordLadderLevel, { length: number; minPar: number; maxPar: number }> = {
  easy: { length: 3, minPar: 3, maxPar: 4 },
  medium: { length: 4, minPar: 4, maxPar: 5 },
  hard: { length: 5, minPar: 5, maxPar: 7 },
};

/** Longest ladder kept (start word included). */
export const WORD_LADDER_MAX_RUNGS = 40;
/** Words a hint looks at, through everyday words and then through the whole dictionary. */
const HINT_NODES = 4000;
/** Words the check that no shorter ladder exists may look at. */
const VERIFY_NODES = 30000;

const SOLVE_POINTS: Record<WordLadderLevel, number> = { easy: 300, medium: 500, hard: 800 };
const PAR_BONUS = 200;
const OVER_PAR_COST = 40;
const HINT_COST = 100;

const COMMON = new Set(LADDER_WORDS);
const isCommon = (w: string) => COMMON.has(w);

/** Why a word can't be the next rung, or null when it can. */
export type WordLadderProblem = 'length' | 'notOneStep' | 'notWord' | 'repeat' | 'full';

export function wordLadderProblem(state: Pick<WordLadderState, 'ladder' | 'addRemove'>, word: string): WordLadderProblem | null {
  if (state.ladder.length >= WORD_LADDER_MAX_RUNGS) return 'full';
  if (word.length < 3 || word.length > LADDER_MAX_LENGTH) return 'length';
  const current = state.ladder[state.ladder.length - 1];
  if (!isOneStep(current, word, state.addRemove)) return 'notOneStep';
  if (state.ladder.includes(word)) return 'repeat';
  if (!isLadderWord(word)) return 'notWord';
  return null;
}

/** Pick a start and a target with a known fewest-steps ladder between them. */
export function makeLadder(level: WordLadderLevel, addRemove: boolean, rng: Rng): { start: string; target: string; solution: string[] } {
  const { length, minPar, maxPar } = WORD_LADDER_LEVELS[level];
  // With adding and removing on, ladders may pass through everyday words a letter shorter or longer.
  const allowed = (w: string) => isCommon(w) && (addRemove ? Math.abs(w.length - length) <= 1 : w.length === length);
  const starts = LADDER_WORDS.filter((w) => w.length === length);
  for (let attempt = 0; attempt < 400; attempt++) {
    const start = rng.pick(starts);
    // Breadth-first over everyday words from the start.
    const parent = new Map<string, string>([[start, '']]);
    const depth = new Map<string, number>([[start, 0]]);
    let frontier = [start];
    for (let d = 1; d <= maxPar && frontier.length; d++) {
      const next: string[] = [];
      for (const word of frontier) {
        for (const n of ladderNeighbours(word, addRemove, allowed)) {
          if (parent.has(n)) continue;
          parent.set(n, word);
          depth.set(n, d);
          next.push(n);
        }
      }
      frontier = next;
    }
    // Targets an everyday-word ladder of par length reaches, in a random order; most share the start's length.
    const targets = rng.shuffle([...depth].filter(([w, d]) => d >= minPar && d <= maxPar && (w.length === length || rng.int(3) === 0)).map(([w]) => w));
    for (const target of targets.slice(0, 6)) {
      const par = depth.get(target)!;
      // No shorter ladder through any dictionary words.
      if (joinsWithin(start, target, par - 1, addRemove, VERIFY_NODES) !== false) continue;
      const solution = [target];
      let at = parent.get(target)!;
      while (at) {
        solution.push(at);
        at = parent.get(at)!;
      }
      return { start, target, solution: solution.reverse() };
    }
  }
  throw new Error('word ladder: no puzzle found');
}

/**
 * The next rung for a hint: on a shortest everyday-word ladder from the current word to the target
 * (or, failing that, through any dictionary words), never a word already on the ladder. Null at a
 * dead end.
 */
export function wordLadderHint(state: Pick<WordLadderState, 'ladder' | 'target' | 'addRemove'>): string | null {
  const current = state.ladder[state.ladder.length - 1];
  if (current === state.target) return null;
  const avoid = new Set(state.ladder);
  avoid.delete(current);
  const near = (w: string) => w.length >= 3 && Math.abs(w.length - state.target.length) <= 2;
  const common = ladderPath(current, state.target, state.addRemove, (w) => (isCommon(w) || w === state.target) && near(w), HINT_NODES, avoid);
  const path = common ?? ladderPath(current, state.target, state.addRemove, (w) => near(w) && isLadderWord(w), HINT_NODES, avoid);
  return path && path.length > 1 ? path[1] : null;
}

const currentWord = (state: Pick<WordLadderState, 'ladder'>) => state.ladder[state.ladder.length - 1];
const stepsOf = (state: Pick<WordLadderState, 'ladder'>) => state.ladder.length - 1;

function climb(state: WordLadderState, word: string, kind: 'step' | 'hint', tMs: number): WordLadderState {
  const ladder = [...state.ladder, word];
  const next: WordLadderState = { ...state, ladder, moves: state.moves + 1, hints: state.hints + (kind === 'hint' ? 1 : 0), last: { kind, word } };
  return word === state.target ? { ...next, over: true, solvedAtMs: tMs } : next;
}

export const wordLadderRules: GameRules<WordLadderConfig, WordLadderState, WordLadderAction, WordLadderResult> = {
  gameId: WORD_LADDER_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('addRemove', 'Allow adding or removing a letter', false)],
  // The shortest ladder is on the device in solo play.
  soloRanked: false,
  dailyConfigs: [{ level: 'easy' }, { level: 'medium' }, { level: 'medium', addRemove: true }, { level: 'hard' }],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      addRemove: readBool(config, 'addRemove', false),
    };
  },

  init(seed, config) {
    const { start, target, solution } = makeLadder(config.level, config.addRemove, createRng(seed).fork('word-ladder'));
    return {
      level: config.level,
      addRemove: config.addRemove,
      seed,
      start,
      target,
      par: solution.length - 1,
      solution,
      ladder: [start],
      moves: 0,
      hints: 0,
      undos: 0,
      last: null,
      over: false,
      solvedAtMs: null,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload): WordLadderAction | null {
    if (type === 'UNDO' || type === 'HINT') {
      if (payload !== undefined && !isRecord(payload)) return null;
      return { type, payload: {} };
    }
    if (type !== 'STEP' || !isRecord(payload) || typeof payload.word !== 'string') return null;
    const word = payload.word.trim().toLowerCase();
    return /^[a-z]{1,16}$/.test(word) ? { type, payload: { word } } : null;
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action, tMs) {
    if (state.over) return state;
    switch (action.type) {
      case 'STEP':
        return wordLadderProblem(state, action.payload.word) ? state : climb(state, action.payload.word, 'step', tMs);
      case 'UNDO': {
        if (state.ladder.length < 2) return state;
        return { ...state, ladder: state.ladder.slice(0, -1), moves: state.moves + 1, undos: state.undos + 1, last: { kind: 'undo', word: currentWord(state) } };
      }
      case 'HINT': {
        if (state.ladder.length >= WORD_LADDER_MAX_RUNGS) return state;
        const word = wordLadderHint(state);
        if (word) return climb(state, word, 'hint', tMs);
        // A dead end: the hint takes the last rung back.
        if (state.ladder.length < 2) return state;
        return { ...state, ladder: state.ladder.slice(0, -1), moves: state.moves + 1, hints: state.hints + 1, last: { kind: 'back', word: currentWord(state) } };
      }
    }
    return state;
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    const steps = stepsOf(state);
    let points = SOLVE_POINTS[state.level] - HINT_COST * state.hints;
    points += steps <= state.par ? PAR_BONUS : -OVER_PAR_COST * (steps - state.par);
    return Math.max(50, points);
  },

  progress(state) {
    if (state.over) return 1;
    // Letters of the current word already in place, as a rough guide.
    const word = currentWord(state);
    let same = 0;
    for (let i = 0; i < Math.min(word.length, state.target.length); i++) if (word[i] === state.target[i]) same++;
    return Math.min(0.95, same / state.target.length);
  },

  achievements: [
    { id: 'word_ladder_par', name: 'On par', description: 'Climb a ladder in its fewest steps without a hint', earned: (r) => r.solved && r.steps <= r.par && r.hints === 0 },
    { id: 'word_ladder_high', name: 'High climber', description: 'Climb a Hard ladder without a hint', earned: (r) => r.solved && r.level === 'hard' && r.hints === 0 },
    { id: 'word_ladder_steady', name: 'Steady feet', description: 'Climb a ladder of 5 steps or more without taking a rung back or using a hint', earned: (r) => r.solved && r.par >= 5 && r.undos === 0 && r.hints === 0 },
  ],

  result: (state) => ({
    solved: state.over,
    level: state.level,
    steps: stepsOf(state),
    par: state.par,
    hints: state.hints,
    undos: state.undos,
    addRemove: state.addRemove,
    completedInSeconds: Math.floor((state.solvedAtMs ?? state.elapsedMs) / 1000),
  }),

  limits: {
    maxActions: 400,
    maxDurationMs: () => 60 * 60 * 1000,
    minActionIntervalMs: 150,
    allowPause: true,
  },

  race: { ranking: 'time_then_score' },

  // The shortest ladder is the answer; the seed would give it away too.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0, solution: [] }),
};
