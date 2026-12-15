import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipOutcome, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import { isDictionaryWord } from '@sagegames/game-word-rush';
import { HANGMAN_CATEGORIES, HANGMAN_WORDS, HangmanCategory } from './words';

export const HANGMAN_GAME_ID = 'game_hangman_001';

/**
 * Hangman: a hidden word is shown as a row of blanks. Guess one letter at a time; every blank with
 * that letter fills in, and a letter that isn't in the word costs a miss. Fill every blank before
 * the misses run out (here a lantern dims with each miss, rather than anything grim). You may also
 * guess the whole word at once; a wrong guess costs a miss.
 *
 * Two people: each types a secret word (a real word of 3 to 8 letters) for the other to guess.
 * Whoever solves theirs with fewer misses wins.
 */

export type HangmanLevel = 'easy' | 'medium' | 'hard';

export interface HangmanConfig {
  level: HangmanLevel;
  /** Show the word's category as a clue. On by default. */
  showCategory: boolean;
  /** Show the first and last letters from the start. Off by default. */
  revealEnds: boolean;
  /** Two people: each sets a word for the other (Play a friend sets it). */
  twoPlayer: boolean;
}

/** One player's go as the guesser, in two-person play. */
export interface HangmanRoundResult {
  solved: boolean;
  misses: number;
  /** Letters of the word on show at the end, and its length. */
  found: number;
  length: number;
}

export interface HangmanVersus {
  round: 1 | 2;
  /** 'set': the setter types a word; 'guess': the other player guesses it. */
  phase: 'set' | 'guess';
  /** Who sets this round's word, from the side the state is turned to. */
  setter: 'you' | 'opp';
  /** How each player did as the guesser. */
  results: { you?: HangmanRoundResult; opp?: HangmanRoundResult };
}

export type HangmanLast =
  | { kind: 'hit'; letter: string; count: number }
  | { kind: 'miss'; letter: string }
  | { kind: 'word'; word: string }
  | { kind: 'wrongWord'; word: string }
  | { kind: 'set' };

export interface HangmanState {
  level: HangmanLevel;
  showCategory: boolean;
  revealEnds: boolean;
  seed: string;
  /**
   * The hidden word. In what a player may see (view, hide) letters still hidden read '?', so the
   * length shows but the word doesn't. Empty while a two-person game waits for its first word.
   */
  answer: string;
  category: HangmanCategory | 'custom';
  /** Letters tried, in order. */
  guessed: string[];
  /** Whole-word guesses that were wrong. */
  wrongWords: string[];
  misses: number;
  maxMisses: number;
  /** Letters and words tried. */
  moves: number;
  last: HangmanLast | null;
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  /** Solved by guessing the whole word while at least three letters were still hidden. */
  bigGuess: boolean;
  versus?: HangmanVersus;
  elapsedMs: number;
}

export type HangmanAction =
  | RulesAction<'GUESS', { letter: string }>
  | RulesAction<'SOLVE', { word: string }>
  | RulesAction<'SET_WORD', { word: string }>;

export interface HangmanResult {
  outcome: 'win' | 'loss' | 'draw';
  level: HangmanLevel;
  misses: number;
  maxMisses: number;
  length: number;
  bigGuess: boolean;
  moves: number;
}

/** Word lengths and misses allowed at each level. Hard has short words, which give away the least. */
export const HANGMAN_LEVELS: Record<HangmanLevel, { min: number; max: number; misses: number }> = {
  easy: { min: 5, max: 7, misses: 8 },
  medium: { min: 6, max: 9, misses: 6 },
  hard: { min: 4, max: 6, misses: 5 },
};
/** Secret words in two-person play: real words of this many letters. */
export const HANGMAN_SECRET_MIN = 3;
export const HANGMAN_SECRET_MAX = 8;
const LEVEL_MULTIPLIER: Record<HangmanLevel, number> = { easy: 1, medium: 1.5, hard: 2 };

export const HANGMAN_CATEGORY_NAMES: Record<HangmanCategory | 'custom', string> = {
  ...(Object.fromEntries(Object.entries(HANGMAN_CATEGORIES).map(([id, c]) => [id, c.name])) as Record<HangmanCategory, string>),
  custom: 'Your friend’s word',
};

const isLetter = (s: unknown): s is string => typeof s === 'string' && /^[a-z]$/.test(s);
const cleanWord = (s: unknown): string | null => {
  if (typeof s !== 'string') return null;
  const word = s.trim().toLowerCase();
  return /^[a-z]{1,16}$/.test(word) ? word : null;
};

/** True when position `i` of the answer is on show (guessed, or an end letter with the switch on). */
function revealed(state: Pick<HangmanState, 'answer' | 'guessed' | 'revealEnds'>, i: number): boolean {
  if (state.revealEnds && (i === 0 || i === state.answer.length - 1)) return true;
  return state.guessed.includes(state.answer[i]);
}

/**
 * The word as the player sees it: each letter, or null for a blank. Works on the full state and
 * on the masked one; once the game is over every letter shows.
 */
export function hangmanShown(state: Pick<HangmanState, 'answer' | 'guessed' | 'revealEnds' | 'over'>): (string | null)[] {
  return state.answer.split('').map((ch, i) => (ch === '?' ? null : state.over || revealed(state, i) ? ch : null));
}

/** Letters of the word on show (before any end-of-game reveal). */
function foundCount(state: Pick<HangmanState, 'answer' | 'guessed' | 'revealEnds'>): number {
  let n = 0;
  for (let i = 0; i < state.answer.length; i++) if (state.answer[i] !== '?' && revealed(state, i)) n++;
  return n;
}

const solvedNow = (state: HangmanState) => state.answer.length > 0 && foundCount(state) === state.answer.length;

/** True while the player the state is turned to is the one guessing. */
export function hangmanGuessing(state: HangmanState): boolean {
  if (state.over || !state.answer) return false;
  return !state.versus || (state.versus.phase === 'guess' && state.versus.setter === 'opp');
}

/** True when the player the state is turned to should type a secret word now. */
export function hangmanSetting(state: HangmanState): boolean {
  return !state.over && !!state.versus && state.versus.phase === 'set' && state.versus.setter === 'you';
}

/** A secret word the other player may be given: a real word of 3 to 8 letters. */
export function hangmanSecretOk(word: string): boolean {
  return word.length >= HANGMAN_SECRET_MIN && word.length <= HANGMAN_SECRET_MAX && /^[a-z]+$/.test(word) && isDictionaryWord(word);
}

/** The words a level draws from. */
export function hangmanPool(level: HangmanLevel): ReadonlyArray<readonly [string, HangmanCategory]> {
  const { min, max } = HANGMAN_LEVELS[level];
  return HANGMAN_WORDS.filter(([w]) => w.length >= min && w.length <= max);
}

/** A letter or a word guessed by the player the state is turned to; null when it can't be played. */
function guess(state: HangmanState, action: HangmanAction): HangmanState | null {
  if (!hangmanGuessing(state)) return null;
  if (action.type === 'GUESS') {
    const letter = action.payload.letter;
    if (state.guessed.includes(letter)) return null;
    const guessed = [...state.guessed, letter];
    const count = state.answer.split('').filter((ch) => ch === letter).length;
    if (count > 0) {
      const next: HangmanState = { ...state, guessed, moves: state.moves + 1, last: { kind: 'hit', letter, count } };
      return solvedNow(next) ? { ...next, over: true, outcome: 'win' } : next;
    }
    const misses = state.misses + 1;
    const next: HangmanState = { ...state, guessed, misses, moves: state.moves + 1, last: { kind: 'miss', letter } };
    return misses >= state.maxMisses ? { ...next, over: true, outcome: 'loss' } : next;
  }
  if (action.type === 'SOLVE') {
    const word = action.payload.word;
    if (word.length !== state.answer.length || state.wrongWords.includes(word)) return null;
    if (word === state.answer) {
      const hidden = state.answer.length - foundCount(state);
      return { ...state, moves: state.moves + 1, last: { kind: 'word', word }, over: true, outcome: 'win', bigGuess: hidden >= 3 };
    }
    const misses = state.misses + 1;
    const next: HangmanState = { ...state, misses, wrongWords: [...state.wrongWords, word], moves: state.moves + 1, last: { kind: 'wrongWord', word } };
    return misses >= state.maxMisses ? { ...next, over: true, outcome: 'loss' } : next;
  }
  return null;
}

function roundResult(state: HangmanState): HangmanRoundResult {
  return { solved: state.outcome === 'win', misses: state.misses, found: state.outcome === 'win' ? state.answer.length : foundCount(state), length: state.answer.length };
}

/** Who did better as the guesser: a solved word beats an unsolved one, then fewer misses, then more of the word found. */
export function compareHangmanRounds(a: HangmanRoundResult, b: HangmanRoundResult): 'win' | 'loss' | 'draw' {
  if (a.solved !== b.solved) return a.solved ? 'win' : 'loss';
  if (a.solved) return a.misses < b.misses ? 'win' : a.misses > b.misses ? 'loss' : 'draw';
  const fa = a.found / Math.max(1, a.length);
  const fb = b.found / Math.max(1, b.length);
  return fa > fb ? 'win' : fa < fb ? 'loss' : 'draw';
}

/** One move of two-person play, by the player the state is turned to. */
function versusPly(state: HangmanState, action: HangmanAction): { state: HangmanState; turnOver: boolean } | null {
  const vs = state.versus;
  if (!vs || state.over) return null;
  if (action.type === 'SET_WORD') {
    if (!hangmanSetting(state) || !hangmanSecretOk(action.payload.word)) return null;
    return {
      state: { ...state, answer: action.payload.word, category: 'custom', guessed: [], wrongWords: [], misses: 0, last: { kind: 'set' }, bigGuess: false, versus: { ...vs, phase: 'guess' } },
      turnOver: true,
    };
  }
  const played = guess(state, action);
  if (!played) return null;
  if (!played.over) return { state: played, turnOver: false };
  // The round is over: note how the guesser (you) did.
  const results = { ...vs.results, you: roundResult(played) };
  if (vs.round === 1) {
    // Now you set a word for the other player; it's still your turn.
    return { state: { ...played, over: false, outcome: undefined, versus: { round: 2, phase: 'set', setter: 'you', results } }, turnOver: false };
  }
  const outcome = compareHangmanRounds(results.you, results.opp ?? results.you);
  return { state: { ...played, over: true, outcome, versus: { ...vs, results } }, turnOver: true };
}

/** The game from the other player's side: setter and results swap. */
export function flipHangman(state: HangmanState): HangmanState {
  if (!state.versus) return state;
  const { you, opp } = state.versus.results;
  const results: HangmanVersus['results'] = {};
  if (opp) results.you = opp;
  if (you) results.opp = you;
  const next: HangmanState = { ...state, versus: { ...state.versus, setter: state.versus.setter === 'you' ? 'opp' : 'you', results } };
  if (state.outcome !== undefined) next.outcome = flipOutcome(state.outcome);
  return next;
}

/** The answer with every hidden letter as '?', unless the game is over. */
function masked(state: HangmanState): HangmanState {
  if (state.over) return state;
  const answer = state.answer
    .split('')
    .map((ch, i) => (revealed(state, i) ? ch : '?'))
    .join('');
  return { ...state, answer };
}

export const hangmanRules: GameRules<HangmanConfig, HangmanState, HangmanAction, HangmanResult> = {
  gameId: HANGMAN_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('showCategory', 'Show the category'), ruleSwitch('revealEnds', 'Show the first and last letters', false)],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      showCategory: readBool(config, 'showCategory', true),
      revealEnds: readBool(config, 'revealEnds', false),
      twoPlayer: readBool(config, 'twoPlayer', false),
    };
  },

  init(seed, config) {
    const base: HangmanState = {
      level: config.level,
      showCategory: config.showCategory,
      revealEnds: config.revealEnds,
      seed,
      answer: '',
      category: 'custom',
      guessed: [],
      wrongWords: [],
      misses: 0,
      maxMisses: HANGMAN_LEVELS[config.level].misses,
      moves: 0,
      last: null,
      over: false,
      bigGuess: false,
      elapsedMs: 0,
    };
    if (config.twoPlayer) return { ...base, versus: { round: 1, phase: 'set', setter: 'you', results: {} } };
    const [answer, category] = createRng(seed).fork('hangman').pick(hangmanPool(config.level));
    return { ...base, answer, category };
  },

  parseAction(type, payload) {
    if (!isRecord(payload)) return null;
    if (type === 'GUESS') {
      const letter = typeof payload.letter === 'string' ? payload.letter.toLowerCase() : null;
      return isLetter(letter) ? { type, payload: { letter } } : null;
    }
    if (type === 'SOLVE' || type === 'SET_WORD') {
      const word = cleanWord(payload.word);
      return word ? { type, payload: { word } } : null;
    }
    return null;
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    if (state.versus) return versusPly(state, action)?.state ?? state;
    return guess(state, action) ?? state;
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    if (state.versus) return state.outcome === 'win' ? 500 : state.outcome === 'draw' ? 200 : 0;
    const distinct = new Set(state.answer).size;
    const points = state.outcome === 'win' ? 300 + 100 * (state.maxMisses - state.misses) + 25 * distinct : 10 * foundCount(state);
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress(state) {
    if (state.over) return 1;
    if (!state.answer) return state.versus?.round === 2 ? 0.5 : 0;
    const part = foundCount(state) / state.answer.length;
    return state.versus ? (state.versus.round - 1 + part) / 2 : Math.min(0.95, part);
  },

  achievements: [
    { id: 'hangman_bright', name: 'Bright as day', description: 'Solve a word without a single miss', earned: (r) => r.outcome === 'win' && r.misses === 0 },
    { id: 'hangman_last_light', name: 'Last flicker', description: 'Solve a word with only one miss to spare', earned: (r) => r.outcome === 'win' && r.maxMisses - r.misses === 1 },
    { id: 'hangman_bold', name: 'Bold guess', description: 'Guess the whole word while three or more letters are still hidden', earned: (r) => r.outcome === 'win' && r.bigGuess },
    { id: 'hangman_hard', name: 'Sharp eyes', description: 'Solve a word on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
  ],

  result: (state) => ({
    outcome: state.outcome ?? 'loss',
    level: state.level,
    misses: state.misses,
    maxMisses: state.maxMisses,
    length: state.answer.length,
    bigGuess: state.bigGuess,
    moves: state.moves,
  }),

  limits: {
    maxActions: 120,
    maxDurationMs: () => 30 * 60 * 1000,
    minActionIntervalMs: 150,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  // The word is the secret: letters not yet found read '?'. The seed would give it away too.
  view: (state) => ({ ...masked(state), seed: '', elapsedMs: 0 }),
  // The answer is on the device in solo play.
  soloRanked: false,

  versus: {
    config: { twoPlayer: true },
    ply: versusPly,
    flip: flipHangman,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
    // You may see your own word while your friend guesses it, but not the one you are guessing.
    hide: (state) => ({ ...(hangmanGuessing(state) ? masked(state) : state), seed: '', elapsedMs: 0 }),
  },
};
