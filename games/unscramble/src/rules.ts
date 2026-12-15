import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import { isDictionaryWord } from '@sagegames/game-word-rush';
import { UNSCRAMBLE_WORDS } from './words';

export { UNSCRAMBLE_WORDS } from './words';

export const UNSCRAMBLE_GAME_ID = 'game_unscramble_001';

/**
 * Unscramble: a game of timed rounds. Each round shows the letters of a word in a jumbled order;
 * type the word before the round's time runs out. A solved word scores 10 points a letter plus 2
 * for every whole second left. A hint puts the next letter of the word in place but costs a quarter
 * of the word's letter points. Skipping, or running out of time, scores nothing for the round. The
 * level sets the word lengths and the time for each round. With "any valid word counts" switched
 * on, any real word that uses exactly the same letters solves the round.
 */

export type UnscrambleLevel = 'easy' | 'medium' | 'hard';

export const UNSCRAMBLE_ROUNDS = 8;
export const UNSCRAMBLE_LETTER_POINTS = 10;
export const UNSCRAMBLE_SECOND_POINTS = 2;

/** Word lengths and seconds per round, by level. */
export const UNSCRAMBLE_LEVELS: Record<UnscrambleLevel, { lengths: readonly (4 | 5 | 6 | 7 | 8)[]; seconds: number }> = {
  easy: { lengths: [4, 5], seconds: 45 },
  medium: { lengths: [5, 6], seconds: 40 },
  hard: { lengths: [7, 8], seconds: 35 },
};

export interface UnscrambleConfig {
  level: UnscrambleLevel;
  /** Any real word with the same letters solves a round. Off by default. */
  anyWord: boolean;
  /** Hints may be bought. On by default. */
  hints: boolean;
}

export interface UnscrambleRound {
  /** The hidden word, or the other real word that solved it. */
  word: string;
  solved: boolean;
  /** How the round ended. */
  end: 'solved' | 'skipped' | 'time';
  points: number;
  hints: number;
  ms: number;
}

export type UnscrambleRejection = 'letters' | 'not_a_word' | 'other_word';

export type UnscrambleLast = { kind: 'solved'; word: string; points: number } | { kind: 'rejected'; word: string; why: UnscrambleRejection } | { kind: 'hint'; letter: string; cost: number } | { kind: 'skipped' } | { kind: 'time' };

export interface UnscrambleState {
  level: UnscrambleLevel;
  anyWord: boolean;
  hints: boolean;
  seed: string;
  /** Each round's hidden word; in the view, '' for this round and those to come. */
  words: string[];
  /** Each round's jumbled letters. */
  scrambles: string[];
  /** The round being played (equal to the number of rounds once over). */
  round: number;
  /** Game time this round started, and how long it lasts. */
  roundStartMs: number;
  roundMs: number;
  /** Letters given away in this round, from the start of the word. */
  revealed: string;
  results: UnscrambleRound[];
  points: number;
  last: UnscrambleLast | null;
  moves: number;
  over: boolean;
  elapsedMs: number;
}

export interface UnscrambleResult {
  solved: number;
  rounds: number;
  points: number;
  hints: number;
  fastestMs: number;
  level: UnscrambleLevel;
}

export type UnscrambleAction = RulesAction<'GUESS', { word: string }> | RulesAction<'HINT', Record<string, never>> | RulesAction<'SKIP', Record<string, never>>;

const LEVEL_MULTIPLIER: Record<UnscrambleLevel, number> = { easy: 1, medium: 1.25, hard: 1.5 };

const sorted = (w: string) => w.split('').sort().join('');

/** The words a level deals from. */
export const unscramblePool = (level: UnscrambleLevel): string[] => UNSCRAMBLE_LEVELS[level].lengths.flatMap((n) => UNSCRAMBLE_WORDS[n]);

/** The letters of `word` jumbled, never in the word's own order. */
export function unscrambleJumble(word: string, rng: ReturnType<typeof createRng>): string {
  for (let i = 0; i < 20; i++) {
    const out = rng.shuffle(word.split('')).join('');
    if (out !== word) return out;
  }
  // A last resort that always differs: turn the word round by one letter.
  return word.slice(1) + word[0];
}

/** What a hint costs for a word of this length. */
export const unscrambleHintCost = (length: number) => Math.round((length * UNSCRAMBLE_LETTER_POINTS) / 4);

/** Hints left in the current round: every letter but the last may be given. */
export const unscrambleHintsLeft = (state: Pick<UnscrambleState, 'hints' | 'over' | 'scrambles' | 'round' | 'revealed'>) =>
  !state.hints || state.over ? 0 : Math.max(0, (state.scrambles[state.round]?.length ?? 0) - 1 - state.revealed.length);

/** Points for solving a word with `hints` used and `msLeft` on the clock. */
export function unscramblePoints(length: number, hints: number, msLeft: number): number {
  return Math.max(0, length * UNSCRAMBLE_LETTER_POINTS - hints * unscrambleHintCost(length)) + Math.floor(Math.max(0, msLeft) / 1000) * UNSCRAMBLE_SECOND_POINTS;
}

/** Time left in the current round at game time `tMs`. */
export const unscrambleTimeLeft = (state: Pick<UnscrambleState, 'roundStartMs' | 'roundMs' | 'over'>, tMs: number) => (state.over ? 0 : Math.max(0, state.roundStartMs + state.roundMs - tMs));

/** End the current round at game time `atMs` and move to the next. */
function endRound(state: UnscrambleState, round: Omit<UnscrambleRound, 'ms' | 'hints'>, atMs: number, last: UnscrambleLast): UnscrambleState {
  const results = [...state.results, { ...round, hints: state.revealed.length, ms: atMs - state.roundStartMs }];
  const next = state.round + 1;
  return {
    ...state,
    results,
    points: state.points + round.points,
    round: next,
    roundStartMs: atMs,
    revealed: '',
    last,
    over: next >= state.words.length,
  };
}

/** Let rounds run out up to game time `tMs`. */
function runClock(state: UnscrambleState, tMs: number): UnscrambleState {
  let s = state;
  while (!s.over && tMs >= s.roundStartMs + s.roundMs) {
    const end = s.roundStartMs + s.roundMs;
    s = endRound(s, { word: s.words[s.round], solved: false, end: 'time', points: 0 }, end, { kind: 'time' });
  }
  return tMs > s.elapsedMs ? { ...s, elapsedMs: tMs } : s;
}

export const unscrambleRules: GameRules<UnscrambleConfig, UnscrambleState, UnscrambleAction, UnscrambleResult> = {
  gameId: UNSCRAMBLE_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('anyWord', 'Any valid word counts', false), ruleSwitch('hints', 'Hints')],
  // The words are on the device, so solo games stay off the public boards.
  soloRanked: false,
  dailyConfigs: [
    { level: 'easy', anyWord: false, hints: true },
    { level: 'medium', anyWord: false, hints: true },
    { level: 'medium', anyWord: true, hints: false },
    { level: 'hard', anyWord: true, hints: true },
  ],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      anyWord: readBool(config, 'anyWord', false),
      hints: readBool(config, 'hints', true),
    };
  },

  init(seed, config) {
    const rng = createRng(seed).fork('unscramble');
    const words = rng.shuffle(unscramblePool(config.level)).slice(0, UNSCRAMBLE_ROUNDS);
    const scrambles = words.map((w) => unscrambleJumble(w, rng));
    return {
      level: config.level,
      anyWord: config.anyWord,
      hints: config.hints,
      seed,
      words,
      scrambles,
      round: 0,
      roundStartMs: 0,
      roundMs: UNSCRAMBLE_LEVELS[config.level].seconds * 1000,
      revealed: '',
      results: [],
      points: 0,
      last: null,
      moves: 0,
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload): UnscrambleAction | null {
    if (type === 'HINT') return { type: 'HINT', payload: {} };
    if (type === 'SKIP') return { type: 'SKIP', payload: {} };
    if (type !== 'GUESS' || !isRecord(payload) || typeof payload.word !== 'string') return null;
    const word = payload.word.trim().toLowerCase();
    if (!/^[a-z]{1,12}$/.test(word)) return null;
    return { type: 'GUESS', payload: { word } };
  },

  advance(state, tMs) {
    return runClock(state, tMs);
  },

  reduce(prev, action, tMs) {
    const state = runClock(prev, tMs);
    if (state.over) return state;
    const now = Math.max(tMs, state.roundStartMs);
    const answer = state.words[state.round];
    const moved = { ...state, moves: state.moves + 1 };
    if (action.type === 'SKIP') return endRound(moved, { word: answer, solved: false, end: 'skipped', points: 0 }, now, { kind: 'skipped' });
    if (action.type === 'HINT') {
      if (unscrambleHintsLeft(state) <= 0) return state;
      const letter = answer[state.revealed.length];
      return { ...moved, revealed: state.revealed + letter, last: { kind: 'hint', letter, cost: unscrambleHintCost(answer.length) } };
    }
    const word = action.payload.word;
    const reject = (why: UnscrambleRejection): UnscrambleState => ({ ...moved, last: { kind: 'rejected', word, why } });
    if (sorted(word) !== sorted(answer)) return reject('letters');
    if (word !== answer) {
      if (!isDictionaryWord(word)) return reject('not_a_word');
      // A hint fixes the start of the word, so another word must keep it.
      if (!state.anyWord || !word.startsWith(state.revealed)) return reject('other_word');
    }
    const points = unscramblePoints(answer.length, state.revealed.length, unscrambleTimeLeft(state, now));
    return endRound(moved, { word, solved: true, end: 'solved', points }, now, { kind: 'solved', word, points });
  },

  isOver: (state) => state.over,

  score: (state) => Math.round(state.points * LEVEL_MULTIPLIER[state.level]),

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.round / state.words.length)),

  result: (state) => {
    const solved = state.results.filter((r) => r.solved);
    return {
      solved: solved.length,
      rounds: state.results.length,
      points: state.points,
      hints: state.results.reduce((n, r) => n + r.hints, 0),
      fastestMs: solved.length ? Math.min(...solved.map((r) => r.ms)) : 0,
      level: state.level,
    };
  },

  achievements: [
    { id: 'unscramble_sweep', name: 'Clean sweep', description: 'Solve every word in a game', earned: (r) => r.rounds > 0 && r.solved === r.rounds },
    { id: 'unscramble_no_hints', name: 'No peeking', description: 'Solve every word without a hint', earned: (r) => r.rounds > 0 && r.solved === r.rounds && r.hints === 0 },
    { id: 'unscramble_quick', name: 'Quick fingers', description: 'Solve a word in under five seconds', earned: (r) => r.solved > 0 && r.fastestMs < 5000 },
    { id: 'unscramble_hard', name: 'Untangler', description: 'Solve six words or more on Hard', earned: (r) => r.level === 'hard' && r.solved >= 6 },
  ],

  limits: {
    maxActions: 400,
    maxDurationMs: (config) => UNSCRAMBLE_ROUNDS * UNSCRAMBLE_LEVELS[config.level].seconds * 1000 + 60 * 1000,
    minActionIntervalMs: 150,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  // The words still to solve (and the seed that picks them) stay hidden; the jumbles are on show.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0, words: state.words.map((w, i) => (state.over || i < state.round ? w : '')) }),
};
