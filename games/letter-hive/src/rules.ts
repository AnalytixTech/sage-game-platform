import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import { isDictionaryWord } from '@sagegames/game-word-rush';
import { LETTER_HIVE_WORDS } from './words';

export { LETTER_HIVE_WORDS } from './words';

export const LETTER_HIVE_GAME_ID = 'game_letter_hive_001';

/**
 * Letter Hive: seven letters sit in a honeycomb, one of them in the centre. Make words of four or
 * more letters from them; every word must use the centre letter, and letters may be used again.
 * A four-letter word scores 1 point, a longer word 1 point a letter, and a word that uses all seven
 * letters earns 7 more. Ranks go up as your points reach a share of what the hive's word list is
 * worth; each level sets the rank to reach. Finish whenever you like (or find every word).
 *
 * Every hive is built from a word on the list with exactly seven different letters, so each has at
 * least one seven-letter word, and the level decides how many words the hive must hold.
 */

export type LetterHiveLevel = 'easy' | 'medium' | 'hard';

export const LETTER_HIVE_MIN_WORD = 4;
export const LETTER_HIVE_ALL_LETTERS_BONUS = 7;

/** Ranks, by share of the hive's points. */
export const LETTER_HIVE_RANKS = [
  { id: 'starter', share: 0 },
  { id: 'forager', share: 0.05 },
  { id: 'combBuilder', share: 0.12 },
  { id: 'nectarKeeper', share: 0.22 },
  { id: 'honeyMaker', share: 0.35 },
  { id: 'hiveStar', share: 0.5 },
  { id: 'goldenComb', share: 0.7 },
  { id: 'fullHive', share: 1 },
] as const;
export type LetterHiveRank = (typeof LETTER_HIVE_RANKS)[number]['id'];

/** How many words a hive holds and which rank wins, by level. */
export const LETTER_HIVE_LEVELS: Record<LetterHiveLevel, { minWords: number; maxWords: number; goal: LetterHiveRank }> = {
  easy: { minWords: 20, maxWords: 60, goal: 'honeyMaker' },
  medium: { minWords: 14, maxWords: 45, goal: 'hiveStar' },
  hard: { minWords: 10, maxWords: 30, goal: 'goldenComb' },
};

export interface LetterHiveConfig {
  level: LetterHiveLevel;
  /** Real words that aren't on the hive's list score too. On by default. */
  rareWords: boolean;
}

export type LetterHiveRejection = 'too_short' | 'bad_letter' | 'no_centre' | 'not_a_word' | 'already_found';

export type LetterHiveLast = { word: string; points: number; allLetters: boolean; rare: boolean } | { word: string; rejected: LetterHiveRejection };

export interface LetterHiveState {
  level: LetterHiveLevel;
  rareWords: boolean;
  seed: string;
  /** The centre letter. */
  centre: string;
  /** The six letters around it. */
  outer: string[];
  /** The hive's word list; empty in the view until the game is over. */
  answers: string[];
  /** How many words are on the list, what they are worth, and how many use all seven letters. */
  answerCount: number;
  total: number;
  allLetterCount: number;
  /** Words found, in the order found (rare words too). */
  found: string[];
  points: number;
  /** Words found that use all seven letters. */
  allLetterWords: number;
  last: LetterHiveLast | null;
  /** Words tried. */
  moves: number;
  over: boolean;
  outcome?: 'win' | 'loss';
  elapsedMs: number;
}

export interface LetterHiveResult {
  outcome: 'win' | 'loss';
  points: number;
  total: number;
  words: number;
  allLetterWords: number;
  rank: LetterHiveRank;
  level: LetterHiveLevel;
}

export type LetterHiveAction = RulesAction<'WORD', { word: string }> | RulesAction<'FINISH', Record<string, never>>;

const LEVEL_MULTIPLIER: Record<LetterHiveLevel, number> = { easy: 1, medium: 1.25, hard: 1.5 };
const GOAL_BONUS = 100;

const letterSet = (word: string) => new Set(word);
const PANGRAM_SOURCES = LETTER_HIVE_WORDS.filter((w) => letterSet(w).size === 7);

/** True when `word` uses all seven of `letters`. */
export const letterHiveUsesAll = (word: string, letters: ReadonlySet<string>) => letters.size === 7 && [...letters].every((ch) => word.includes(ch));

/** Points for a word in a hive of `letters`. */
export function letterHiveWordPoints(word: string, letters: ReadonlySet<string>): number {
  if (word.length < LETTER_HIVE_MIN_WORD) return 0;
  const base = word.length === LETTER_HIVE_MIN_WORD ? 1 : word.length;
  return base + (letterHiveUsesAll(word, letters) ? LETTER_HIVE_ALL_LETTERS_BONUS : 0);
}

/** The list's words a hive can make. */
export function letterHiveAnswers(centre: string, outer: readonly string[]): string[] {
  const letters = new Set([centre, ...outer]);
  return LETTER_HIVE_WORDS.filter((w) => w.includes(centre) && [...w].every((ch) => letters.has(ch)));
}

/** A hive for a seed and level: seven letters from a list word, a centre that gives the level's number of words. */
export function letterHiveBuild(seed: string, level: LetterHiveLevel): { centre: string; outer: string[]; answers: string[] } {
  const rng = createRng(seed).fork('letter-hive');
  const { minWords, maxWords } = LETTER_HIVE_LEVELS[level];
  let best: { centre: string; outer: string[]; answers: string[] } | null = null;
  let bestGap = Infinity;
  for (let tries = 0; tries < 400; tries++) {
    const source = PANGRAM_SOURCES[rng.int(PANGRAM_SOURCES.length)];
    const letters = [...letterSet(source)].sort();
    const centre = letters[rng.int(letters.length)];
    const outer = rng.shuffle(letters.filter((ch) => ch !== centre));
    const answers = letterHiveAnswers(centre, outer);
    const gap = answers.length < minWords ? minWords - answers.length : answers.length > maxWords ? answers.length - maxWords : 0;
    if (gap < bestGap) {
      best = { centre, outer, answers };
      bestGap = gap;
    }
    if (gap === 0) break;
  }
  return best!;
}

/** The rank for `points` out of `total`. */
export function letterHiveRank(points: number, total: number): LetterHiveRank {
  let rank: LetterHiveRank = 'starter';
  for (const r of LETTER_HIVE_RANKS) if (total > 0 && points >= Math.ceil(r.share * total)) rank = r.id;
  return rank;
}

/** Points needed for a rank. */
export const letterHiveRankPoints = (rank: LetterHiveRank, total: number) => Math.ceil((LETTER_HIVE_RANKS.find((r) => r.id === rank)?.share ?? 0) * total);

/** True once the level's goal rank is reached. */
export const letterHiveGoalReached = (state: Pick<LetterHiveState, 'points' | 'total' | 'level'>) => state.points >= letterHiveRankPoints(LETTER_HIVE_LEVELS[state.level].goal, state.total);

/** Why a word can't be scored here, or null when its letters fit (whether it is a real word is checked apart). */
export function letterHiveShapeProblem(state: Pick<LetterHiveState, 'centre' | 'outer' | 'found'>, word: string): LetterHiveRejection | null {
  if (word.length < LETTER_HIVE_MIN_WORD) return 'too_short';
  const letters = new Set([state.centre, ...state.outer]);
  if ([...word].some((ch) => !letters.has(ch))) return 'bad_letter';
  if (!word.includes(state.centre)) return 'no_centre';
  if (state.found.includes(word)) return 'already_found';
  return null;
}

const finish = (state: LetterHiveState): LetterHiveState => ({ ...state, over: true, outcome: letterHiveGoalReached(state) ? 'win' : 'loss' });

export const letterHiveRules: GameRules<LetterHiveConfig, LetterHiveState, LetterHiveAction, LetterHiveResult> = {
  gameId: LETTER_HIVE_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('rareWords', 'Rare words count too')],
  // The word list is on the device, so solo games stay off the public boards.
  soloRanked: false,
  dailyConfigs: [
    { level: 'easy', rareWords: true },
    { level: 'medium', rareWords: true },
    { level: 'medium', rareWords: false },
    { level: 'hard', rareWords: true },
  ],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), rareWords: readBool(config, 'rareWords', true) };
  },

  init(seed, config) {
    const hive = letterHiveBuild(seed, config.level);
    const letters = new Set([hive.centre, ...hive.outer]);
    return {
      level: config.level,
      rareWords: config.rareWords,
      seed,
      centre: hive.centre,
      outer: hive.outer,
      answers: hive.answers,
      answerCount: hive.answers.length,
      total: hive.answers.reduce((n, w) => n + letterHiveWordPoints(w, letters), 0),
      allLetterCount: hive.answers.filter((w) => letterHiveUsesAll(w, letters)).length,
      found: [],
      points: 0,
      allLetterWords: 0,
      last: null,
      moves: 0,
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload): LetterHiveAction | null {
    if (type === 'FINISH') return { type: 'FINISH', payload: {} };
    if (type !== 'WORD' || !isRecord(payload) || typeof payload.word !== 'string') return null;
    const word = payload.word.trim().toLowerCase();
    if (!/^[a-z]{1,20}$/.test(word)) return null;
    return { type: 'WORD', payload: { word } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    if (state.over) return state;
    if (action.type === 'FINISH') return finish({ ...state, moves: state.moves + 1 });
    const word = action.payload.word;
    const reject = (rejected: LetterHiveRejection): LetterHiveState => ({ ...state, moves: state.moves + 1, last: { word, rejected } });
    const problem = letterHiveShapeProblem(state, word);
    if (problem) return reject(problem);
    const listed = state.answers.includes(word);
    if (!listed && !(state.rareWords && isDictionaryWord(word))) return reject('not_a_word');
    const letters = new Set([state.centre, ...state.outer]);
    const points = letterHiveWordPoints(word, letters);
    const allLetters = letterHiveUsesAll(word, letters);
    const found = [...state.found, word];
    const next: LetterHiveState = {
      ...state,
      found,
      points: state.points + points,
      allLetterWords: state.allLetterWords + (allLetters ? 1 : 0),
      moves: state.moves + 1,
      last: { word, points, allLetters, rare: !listed },
    };
    // Every word on the list found: nothing left to look for.
    return state.answers.every((w) => found.includes(w)) ? finish(next) : next;
  },

  isOver: (state) => state.over,

  score: (state) => {
    const mult = LEVEL_MULTIPLIER[state.level];
    return Math.round((state.points * 10 + (state.over && state.outcome === 'win' ? GOAL_BONUS : 0)) * mult);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.total ? state.points / state.total : 0)),

  result: (state) => ({
    outcome: state.outcome ?? 'loss',
    points: state.points,
    total: state.total,
    words: state.found.length,
    allLetterWords: state.allLetterWords,
    rank: letterHiveRank(state.points, state.total),
    level: state.level,
  }),

  achievements: [
    { id: 'letter_hive_all_seven', name: 'Seven up', description: 'Find a word that uses all seven letters', earned: (r) => r.allLetterWords > 0 },
    { id: 'letter_hive_goal', name: 'Busy day', description: 'Reach your level’s goal rank', earned: (r) => r.outcome === 'win' },
    { id: 'letter_hive_golden', name: 'Golden comb', description: 'Reach the Golden comb rank on Hard', earned: (r) => r.level === 'hard' && (r.rank === 'goldenComb' || r.rank === 'fullHive') },
    { id: 'letter_hive_full', name: 'Full hive', description: 'Score every point the hive’s list is worth', earned: (r) => r.rank === 'fullHive' },
  ],

  limits: {
    maxActions: 600,
    maxDurationMs: () => 3 * 60 * 60 * 1000,
    minActionIntervalMs: 200,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  // The word list (and the seed that builds it) stay hidden until the game ends.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0, answers: state.over ? state.answers : [] }),
};
