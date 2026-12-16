import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import { isDictionaryWord } from '@sagegames/game-word-rush';
import { GUESS_FIVE_EASY_WORDS, GUESS_FIVE_HARD_WORDS } from './words';

export { GUESS_FIVE_EASY_WORDS, GUESS_FIVE_HARD_WORDS } from './words';

export const GUESS_FIVE_GAME_ID = 'game_guess_five_001';

/**
 * Guess Five: find a hidden five-letter word in six guesses.
 *
 * Each guess must be a real five-letter word. Every letter of it gets a mark: "in place" when the
 * hidden word has that letter in that very spot, "elsewhere" when the hidden word has the letter
 * in another spot, and "not in word" otherwise. A letter guessed twice is marked once for each
 * time the hidden word holds it, places first, left to right. The level picks the hidden word from
 * everyday words (Easy), trickier ones (Hard) or both (Medium). With "revealed hints must be used"
 * switched on, every later guess must keep each in-place letter in its spot and include every
 * letter found elsewhere.
 */

export type GuessFiveLevel = 'easy' | 'medium' | 'hard';
/** A letter's mark: in place, elsewhere in the word, or not in the word. */
export type GuessFiveMark = 'place' | 'elsewhere' | 'absent';

export const GUESS_FIVE_LENGTH = 5;
export const GUESS_FIVE_TRIES = 6;

export interface GuessFiveConfig {
  level: GuessFiveLevel;
  /** Every guess must use the hints already revealed. Off by default. */
  useHints: boolean;
}

export interface GuessFiveState {
  level: GuessFiveLevel;
  useHints: boolean;
  seed: string;
  /** The hidden word; '' in the view until the game is over. */
  answer: string;
  /** Guesses so far, lowercase. */
  guesses: string[];
  /** Marks for each guess, letter by letter (during playback the newest row may be only partly marked). */
  marks: GuessFiveMark[][];
  moves: number;
  over: boolean;
  outcome?: 'win' | 'loss';
  elapsedMs: number;
}

export interface GuessFiveResult {
  outcome: 'win' | 'loss';
  guesses: number;
  level: GuessFiveLevel;
  useHints: boolean;
}

export type GuessFiveAction = RulesAction<'GUESS', { word: string }>;

/** Why a guess can't be made. */
export type GuessFiveProblem =
  | { kind: 'length' }
  | { kind: 'not_a_word' }
  | { kind: 'repeat' }
  | { kind: 'keep_place'; letter: string; position: number }
  | { kind: 'use_letter'; letter: string };

const LEVEL_MULTIPLIER: Record<GuessFiveLevel, number> = { easy: 1, medium: 1.25, hard: 1.5 };
const HINTS_MULTIPLIER = 1.2;

const ANSWERS: Record<GuessFiveLevel, readonly string[]> = {
  easy: GUESS_FIVE_EASY_WORDS,
  medium: [...GUESS_FIVE_EASY_WORDS, ...GUESS_FIVE_HARD_WORDS],
  hard: GUESS_FIVE_HARD_WORDS,
};
const ANSWER_SET = new Set(ANSWERS.medium);

/** The hidden words a level draws from. */
export const guessFivePool = (level: GuessFiveLevel): readonly string[] => ANSWERS[level];

/** True when `word` may be guessed: five letters and a real word. */
export function guessFiveWordOk(word: string): boolean {
  return /^[a-z]{5}$/.test(word) && (ANSWER_SET.has(word) || isDictionaryWord(word));
}

/** The marks for `guess` against `answer`. */
export function guessFiveMarks(answer: string, guess: string): GuessFiveMark[] {
  const marks: GuessFiveMark[] = Array(guess.length).fill('absent');
  const left = new Map<string, number>();
  for (let i = 0; i < guess.length; i++) {
    if (guess[i] === answer[i]) marks[i] = 'place';
    else left.set(answer[i], (left.get(answer[i]) ?? 0) + 1);
  }
  for (let i = 0; i < guess.length; i++) {
    if (marks[i] === 'place') continue;
    const n = left.get(guess[i]) ?? 0;
    if (n > 0) {
      marks[i] = 'elsewhere';
      left.set(guess[i], n - 1);
    }
  }
  return marks;
}

/** The hidden word for a seed and level. */
export function guessFiveAnswer(seed: string, level: GuessFiveLevel): string {
  const pool = ANSWERS[level];
  return pool[createRng(seed).fork('guess-five-answer').int(pool.length)];
}

/** With the hints switch on: the first revealed hint `word` ignores, or null. */
export function guessFiveHintProblem(guesses: readonly string[], marks: readonly (readonly GuessFiveMark[])[], word: string): GuessFiveProblem | null {
  for (let g = 0; g < guesses.length; g++) {
    const row = marks[g];
    const guess = guesses[g];
    for (let i = 0; i < guess.length; i++) if (row[i] === 'place' && word[i] !== guess[i]) return { kind: 'keep_place', letter: guess[i], position: i + 1 };
    // Each letter needs at least as many copies as this guess showed the hidden word to have.
    const need = new Map<string, number>();
    for (let i = 0; i < guess.length; i++) if (row[i] === 'place' || row[i] === 'elsewhere') need.set(guess[i], (need.get(guess[i]) ?? 0) + 1);
    for (const [letter, n] of need) if (word.split('').filter((ch) => ch === letter).length < n) return { kind: 'use_letter', letter };
  }
  return null;
}

/** Why `word` can't be guessed now, or null when it can. */
export function guessFiveCheck(state: Pick<GuessFiveState, 'guesses' | 'marks' | 'useHints'>, word: string): GuessFiveProblem | null {
  if (!/^[a-z]{5}$/.test(word)) return { kind: 'length' };
  if (!guessFiveWordOk(word)) return { kind: 'not_a_word' };
  if (state.guesses.includes(word)) return { kind: 'repeat' };
  if (state.useHints) return guessFiveHintProblem(state.guesses, state.marks, word);
  return null;
}

const MARK_RANK: Record<GuessFiveMark, number> = { absent: 0, elsewhere: 1, place: 2 };

/** The best mark each letter has had so far (for the keyboard). Letters not marked yet are missing. */
export function guessFiveLetterMarks(state: Pick<GuessFiveState, 'guesses' | 'marks'>): Partial<Record<string, GuessFiveMark>> {
  const out: Partial<Record<string, GuessFiveMark>> = {};
  state.guesses.forEach((guess, g) => {
    const row = state.marks[g] ?? [];
    for (let i = 0; i < row.length; i++) {
      const was = out[guess[i]];
      if (!was || MARK_RANK[row[i]] > MARK_RANK[was]) out[guess[i]] = row[i];
    }
  });
  return out;
}

/** How close the best guess of a lost game came: 2 for each in-place letter, 1 for each elsewhere. */
const closeness = (marks: readonly GuessFiveMark[][]) => Math.max(0, ...marks.map((row) => row.reduce((n, m) => n + (m === 'place' ? 2 : m === 'elsewhere' ? 1 : 0), 0)));

export const guessFiveRules: GameRules<GuessFiveConfig, GuessFiveState, GuessFiveAction, GuessFiveResult> = {
  gameId: GUESS_FIVE_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('useHints', 'Hard mode: revealed hints must be used', false)],
  // The hidden word is on the device, so solo games stay off the public boards.
  soloRanked: false,
  dailyConfigs: [
    { level: 'easy', useHints: false },
    { level: 'medium', useHints: false },
    { level: 'medium', useHints: true },
    { level: 'hard', useHints: false },
  ],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), useHints: readBool(config, 'useHints', false) };
  },

  init(seed, config) {
    return {
      level: config.level,
      useHints: config.useHints,
      seed,
      answer: guessFiveAnswer(seed, config.level),
      guesses: [],
      marks: [],
      moves: 0,
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if (type !== 'GUESS' || !isRecord(payload) || typeof payload.word !== 'string') return null;
    const word = payload.word.trim().toLowerCase();
    if (!/^[a-z]{5}$/.test(word)) return null;
    return { type: 'GUESS', payload: { word } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    if (state.over || action.type !== 'GUESS') return state;
    const word = action.payload.word;
    if (guessFiveCheck(state, word)) return state;
    const marks = guessFiveMarks(state.answer, word);
    const guesses = [...state.guesses, word];
    const won = word === state.answer;
    const over = won || guesses.length >= GUESS_FIVE_TRIES;
    return { ...state, guesses, marks: [...state.marks, marks], moves: state.moves + 1, over, outcome: over ? (won ? 'win' : 'loss') : undefined };
  },

  isOver: (state) => state.over,

  score: (state) => {
    if (!state.over) return 0;
    const mult = LEVEL_MULTIPLIER[state.level] * (state.useHints ? HINTS_MULTIPLIER : 1);
    if (state.outcome !== 'win') return Math.round(closeness(state.marks) * 10 * mult);
    const left = GUESS_FIVE_TRIES - state.guesses.length;
    return Math.round((400 + 100 * left) * mult);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.guesses.length / GUESS_FIVE_TRIES)),

  result: (state) => ({ outcome: state.outcome ?? 'loss', guesses: state.guesses.length, level: state.level, useHints: state.useHints }),

  achievements: [
    { id: 'guess_five_found', name: 'Word found', description: 'Find the hidden word', earned: (r) => r.outcome === 'win' },
    { id: 'guess_five_sharp', name: 'Sharp eye', description: 'Find the word in three guesses or fewer', earned: (r) => r.outcome === 'win' && r.guesses <= 3 },
    { id: 'guess_five_by_the_rules', name: 'By the rules', description: 'Win with revealed hints that must be used', earned: (r) => r.outcome === 'win' && r.useHints },
    { id: 'guess_five_close_call', name: 'Close call', description: 'Find the word with your sixth guess', earned: (r) => r.outcome === 'win' && r.guesses === GUESS_FIVE_TRIES },
  ],

  limits: {
    // Refused guesses leave the state as it was but still count as actions, so allow some slack.
    maxActions: 40,
    maxDurationMs: () => 30 * 60 * 1000,
    minActionIntervalMs: 300,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  // The hidden word (and the seed that picks it) stay hidden until the game ends.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0, answer: state.over ? state.answer : '' }),
};
