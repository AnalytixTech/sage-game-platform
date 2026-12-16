import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, Rng, ruleSwitch } from '@sagegames/engine';
import { CRYPTOGRAM_PROVERBS } from './proverbs';

export const CRYPTOGRAM_GAME_ID = 'game_cryptogram_001';

/**
 * Cryptogram: an old proverb written in a secret alphabet, where each letter always stands for
 * one other letter (never itself). Work out what each code letter stands for; a letter you set
 * fills in everywhere that code letter appears. Each plain letter can stand behind only one code
 * letter, so setting it again moves it. The puzzle is solved when every code letter is right.
 *
 * Levels give away some letters: five on Easy (with longer proverbs), two on Medium and none on
 * Hard (with shorter ones). "Show letter counts" shows how often each code letter appears;
 * "Hide the word breaks" writes the letters in blocks of five, with no spaces or punctuation.
 */

export type CryptogramLevel = 'easy' | 'medium' | 'hard';

export interface CryptogramConfig {
  level: CryptogramLevel;
  /** Show how often each code letter appears. Off by default. */
  showCounts: boolean;
  /** Write the code in blocks of five letters, with no word breaks or punctuation. Off by default. */
  hideSpaces: boolean;
}

export type CryptogramLast =
  | { kind: 'set'; code: number; letter: string; moved: number | null }
  | { kind: 'clear'; code: number }
  | { kind: 'hint'; code: number; letter: string };

export interface CryptogramState {
  level: CryptogramLevel;
  showCounts: boolean;
  hideSpaces: boolean;
  seed: string;
  /** The proverb in plain letters (blank in what a player may see, view()). */
  quote: string;
  /** The puzzle as shown: code letters in capitals, and spaces and punctuation (or blocks of five). */
  code: string;
  /** For each code letter a to z (index 0 to 25), the plain letter it stands for (all blank in view()). */
  key: string[];
  /** For each code letter, the player's letter ('' for none). */
  guesses: string[];
  /** Code letters given at the start or by a hint: they can't be changed. */
  locked: boolean[];
  /** Letters set and cleared, and hints. */
  moves: number;
  hints: number;
  last: CryptogramLast | null;
  over: boolean;
  solvedAtMs: number | null;
  elapsedMs: number;
}

export type CryptogramAction = RulesAction<'SET', { code: number; letter: string }> | RulesAction<'CLEAR', { code: number }> | RulesAction<'HINT', { code?: number }>;

export interface CryptogramResult {
  solved: boolean;
  level: CryptogramLevel;
  hints: number;
  given: number;
  hideSpaces: boolean;
  letters: number;
  completedInSeconds: number;
}

/** Letters given at the start, and the proverb lengths (in letters) each level picks from. */
export const CRYPTOGRAM_LEVELS: Record<CryptogramLevel, { given: number; minLetters: number; maxLetters: number }> = {
  easy: { given: 5, minLetters: 28, maxLetters: 200 },
  medium: { given: 2, minLetters: 20, maxLetters: 200 },
  hard: { given: 0, minLetters: 18, maxLetters: 42 },
};

const SOLVE_POINTS: Record<CryptogramLevel, number> = { easy: 300, medium: 550, hard: 900 };
const HINT_COST = 80;
const BLIND_BONUS = 0.25;

const A = 97;
const letterIndex = (ch: string) => ch.charCodeAt(0) - A;
const lettersOf = (text: string) => text.toLowerCase().replace(/[^a-z]/g, '');

/** The proverbs a level draws from. */
export function cryptogramPool(level: CryptogramLevel): readonly string[] {
  const { minLetters, maxLetters } = CRYPTOGRAM_LEVELS[level];
  return CRYPTOGRAM_PROVERBS.filter((p) => {
    const n = lettersOf(p).length;
    return n >= minLetters && n <= maxLetters;
  });
}

/** A secret alphabet: plain letter i is written as code letter alphabet[i], never itself. */
export function cryptogramAlphabet(rng: Rng): number[] {
  for (;;) {
    const order = rng.shuffle(Array.from({ length: 26 }, (_, i) => i));
    if (order.every((c, i) => c !== i)) return order;
  }
}

/** The proverb written in code: capitals, with spaces and punctuation kept, or in blocks of five. */
export function encodeQuote(quote: string, alphabet: readonly number[], hideSpaces: boolean): string {
  const code = (ch: string) => String.fromCharCode(65 + alphabet[letterIndex(ch)]);
  if (hideSpaces) {
    const letters = lettersOf(quote).split('').map(code).join('');
    return letters.match(/.{1,5}/g)!.join(' ');
  }
  return quote
    .split('')
    .map((ch) => (/[a-z]/i.test(ch) ? code(ch.toLowerCase()) : ch))
    .join('');
}

/** How often each code letter (index 0 to 25) appears in the puzzle. */
export function cryptogramCounts(code: string): number[] {
  const counts = new Array<number>(26).fill(0);
  for (const ch of code) if (ch >= 'A' && ch <= 'Z') counts[ch.charCodeAt(0) - 65]++;
  return counts;
}

/** Code letters in the puzzle, in the order they first appear. */
export function cryptogramCodeLetters(code: string): number[] {
  const seen: number[] = [];
  for (const ch of code) {
    if (ch < 'A' || ch > 'Z') continue;
    const i = ch.charCodeAt(0) - 65;
    if (!seen.includes(i)) seen.push(i);
  }
  return seen;
}

const solvedNow = (state: CryptogramState) => cryptogramCodeLetters(state.code).every((i) => state.guesses[i] === state.key[i]);

/** Code letters still without a letter. */
export function cryptogramOpen(state: Pick<CryptogramState, 'code' | 'guesses'>): number {
  return cryptogramCodeLetters(state.code).filter((i) => !state.guesses[i]).length;
}

function finish(state: CryptogramState, tMs: number): CryptogramState {
  return solvedNow(state) ? { ...state, over: true, solvedAtMs: tMs } : state;
}

export const cryptogramRules: GameRules<CryptogramConfig, CryptogramState, CryptogramAction, CryptogramResult> = {
  gameId: CRYPTOGRAM_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('showCounts', 'Show letter counts', false), ruleSwitch('hideSpaces', 'Hide the word breaks', false)],
  // The proverb and the key are on the device in solo play.
  soloRanked: false,
  dailyConfigs: [{ level: 'easy' }, { level: 'medium' }, { level: 'medium', showCounts: true }, { level: 'hard' }, { level: 'medium', hideSpaces: true, showCounts: true }],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      showCounts: readBool(config, 'showCounts', false),
      hideSpaces: readBool(config, 'hideSpaces', false),
    };
  },

  init(seed, config) {
    const rng = createRng(seed).fork('cryptogram');
    const quote = rng.pick(cryptogramPool(config.level));
    const alphabet = cryptogramAlphabet(rng);
    const code = encodeQuote(quote, alphabet, config.hideSpaces);
    const key = new Array<string>(26).fill('');
    alphabet.forEach((c, plain) => (key[c] = String.fromCharCode(A + plain)));
    const guesses = new Array<string>(26).fill('');
    const locked = new Array<boolean>(26).fill(false);
    const present = cryptogramCodeLetters(code);
    for (const c of rng.shuffle(present).slice(0, CRYPTOGRAM_LEVELS[config.level].given)) {
      guesses[c] = key[c];
      locked[c] = true;
    }
    return {
      level: config.level,
      showCounts: config.showCounts,
      hideSpaces: config.hideSpaces,
      seed,
      quote,
      code,
      key,
      guesses,
      locked,
      moves: 0,
      hints: 0,
      last: null,
      over: false,
      solvedAtMs: null,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload): CryptogramAction | null {
    if (!isRecord(payload)) return null;
    const code = payload.code;
    const okCode = typeof code === 'number' && Number.isInteger(code) && code >= 0 && code < 26;
    if (type === 'SET') {
      const letter = typeof payload.letter === 'string' ? payload.letter.toLowerCase() : '';
      return okCode && /^[a-z]$/.test(letter) ? { type, payload: { code: code as number, letter } } : null;
    }
    if (type === 'CLEAR') return okCode ? { type, payload: { code: code as number } } : null;
    if (type === 'HINT') {
      if (code === undefined) return { type, payload: {} };
      return okCode ? { type, payload: { code: code as number } } : null;
    }
    return null;
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action, tMs) {
    if (state.over) return state;
    const present = cryptogramCodeLetters(state.code);
    switch (action.type) {
      case 'SET': {
        const { code, letter } = action.payload;
        if (!present.includes(code) || state.locked[code] || state.guesses[code] === letter) return state;
        const guesses = state.guesses.slice();
        // A plain letter stands behind one code letter only: setting it here moves it.
        const other = guesses.findIndex((g, i) => g === letter && i !== code);
        if (other >= 0 && state.locked[other]) return state;
        if (other >= 0) guesses[other] = '';
        guesses[code] = letter;
        return finish({ ...state, guesses, moves: state.moves + 1, last: { kind: 'set', code, letter, moved: other >= 0 ? other : null } }, tMs);
      }
      case 'CLEAR': {
        const { code } = action.payload;
        if (!present.includes(code) || state.locked[code] || !state.guesses[code]) return state;
        const guesses = state.guesses.slice();
        guesses[code] = '';
        return { ...state, guesses, moves: state.moves + 1, last: { kind: 'clear', code } };
      }
      case 'HINT': {
        // The asked-for code letter if it isn't right yet; otherwise the commonest one that isn't.
        const wanted = action.payload.code;
        const counts = cryptogramCounts(state.code);
        const open = present.filter((c) => state.guesses[c] !== state.key[c]);
        if (!open.length) return state;
        const code = wanted !== undefined && open.includes(wanted) ? wanted : open.reduce((best, c) => (counts[c] > counts[best] ? c : best), open[0]);
        const letter = state.key[code];
        const guesses = state.guesses.slice();
        const locked = state.locked.slice();
        const other = guesses.findIndex((g, i) => g === letter && i !== code);
        if (other >= 0) guesses[other] = '';
        guesses[code] = letter;
        locked[code] = true;
        return finish({ ...state, guesses, locked, moves: state.moves + 1, hints: state.hints + 1, last: { kind: 'hint', code, letter } }, tMs);
      }
    }
    return state;
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    let points = SOLVE_POINTS[state.level];
    if (state.hideSpaces) points += Math.round(points * BLIND_BONUS);
    return Math.max(50, points - HINT_COST * state.hints);
  },

  progress(state) {
    if (state.over) return 1;
    const present = cryptogramCodeLetters(state.code);
    const right = present.filter((c) => state.guesses[c] === state.key[c]).length;
    return present.length ? Math.min(0.95, right / present.length) : 0;
  },

  achievements: [
    { id: 'cryptogram_unaided', name: 'Code cracker', description: 'Solve a cryptogram without a hint', earned: (r) => r.solved && r.hints === 0 },
    { id: 'cryptogram_blind', name: 'No gaps', description: 'Solve a cryptogram with the word breaks hidden', earned: (r) => r.solved && r.hideSpaces },
    { id: 'cryptogram_cold', name: 'From nothing', description: 'Solve a Hard cryptogram, with no letters given, without a hint', earned: (r) => r.solved && r.level === 'hard' && r.hints === 0 },
  ],

  result: (state) => ({
    solved: state.over,
    level: state.level,
    hints: state.hints,
    given: CRYPTOGRAM_LEVELS[state.level].given,
    hideSpaces: state.hideSpaces,
    letters: lettersOf(state.code).length,
    completedInSeconds: Math.floor((state.solvedAtMs ?? state.elapsedMs) / 1000),
  }),

  limits: {
    maxActions: 1500,
    maxDurationMs: () => 2 * 3600 * 1000,
    minActionIntervalMs: 80,
    allowPause: true,
  },

  race: { ranking: 'time_then_score' },

  // The proverb and the key are the answer until it's solved; the seed would give them away too.
  view: (state) => (state.over ? { ...state, seed: '', elapsedMs: 0 } : { ...state, seed: '', elapsedMs: 0, quote: '', key: state.key.map(() => '') }),
};
