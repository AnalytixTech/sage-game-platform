import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const CODE_BREAKER_GAME_ID = 'game_code_breaker_001';

/**
 * Code Breaker: find a hidden code of coloured gems.
 *
 * The code is a row of gems (4 or 5), each one of 6 or 8 colours, drawn from the seed. Each guess
 * is a full row. After a guess you get two counts: "spot on" for gems of the right colour in the
 * right place, and "close" for gems of the right colour in the wrong place (each gem of the code
 * counted once). Break the code within the guesses the level allows. With "repeated colours"
 * switched off, no colour appears twice in the code.
 */

export type CodeBreakerLevel = 'easy' | 'medium' | 'hard';

/** The gem colours, in order: a guess or code is a list of indexes into this list. */
export const CODE_BREAKER_COLOURS = ['ruby', 'sun', 'leaf', 'sea', 'plum', 'coral', 'sand', 'night'] as const;
export type CodeBreakerColour = (typeof CODE_BREAKER_COLOURS)[number];

/** Code length, colours in play and guesses allowed for each level. */
export const CODE_BREAKER_LEVELS: Record<CodeBreakerLevel, { length: number; colours: number; guesses: number }> = {
  easy: { length: 4, colours: 6, guesses: 10 },
  medium: { length: 4, colours: 8, guesses: 10 },
  hard: { length: 5, colours: 8, guesses: 10 },
};

export interface CodeBreakerConfig {
  level: CodeBreakerLevel;
  /** A colour may appear more than once in the code (on by default). */
  repeats: boolean;
}

export interface CodeBreakerGuess {
  pegs: number[];
  /** Right colour, right place. */
  exact: number;
  /** Right colour, wrong place. */
  near: number;
}

export interface CodeBreakerState {
  level: CodeBreakerLevel;
  repeats: boolean;
  length: number;
  colours: number;
  maxGuesses: number;
  seed: string;
  /** The hidden code; empty in the view until the game is over. */
  code: number[];
  guesses: CodeBreakerGuess[];
  /** Guesses made (the action count). */
  moves: number;
  over: boolean;
  won: boolean;
  elapsedMs: number;
}

export interface CodeBreakerResult {
  won: boolean;
  guesses: number;
  level: CodeBreakerLevel;
  repeats: boolean;
}

export type CodeBreakerAction = RulesAction<'GUESS', { pegs: number[] }>;

const LEVEL_MULTIPLIER: Record<CodeBreakerLevel, number> = { easy: 1, medium: 1.5, hard: 2 };

/** Marks for a guess against a code: [spot on, close]. */
export function codeBreakerMarks(code: readonly number[], guess: readonly number[]): [number, number] {
  let exact = 0;
  const codeLeft = new Map<number, number>();
  const guessLeft = new Map<number, number>();
  for (let i = 0; i < code.length; i++) {
    if (code[i] === guess[i]) exact++;
    else {
      codeLeft.set(code[i], (codeLeft.get(code[i]) ?? 0) + 1);
      guessLeft.set(guess[i], (guessLeft.get(guess[i]) ?? 0) + 1);
    }
  }
  let near = 0;
  for (const [c, n] of guessLeft) near += Math.min(n, codeLeft.get(c) ?? 0);
  return [exact, near];
}

/** The hidden code for a seed and settings. */
export function codeBreakerCode(seed: string, length: number, colours: number, repeats: boolean): number[] {
  const rng = createRng(seed).fork('code-breaker-code');
  if (repeats) return Array.from({ length }, () => rng.int(colours));
  return rng.shuffle(Array.from({ length: colours }, (_, i) => i)).slice(0, length);
}

/** Every code the marks so far still allow (for hints and for checking that puzzles can be solved). */
export function codeBreakerCandidates(length: number, colours: number, repeats: boolean, guesses: readonly CodeBreakerGuess[]): number[][] {
  const out: number[][] = [];
  const total = colours ** length;
  const code = Array(length).fill(0) as number[];
  for (let n = 0; n < total; n++) {
    let x = n;
    for (let i = length - 1; i >= 0; i--) {
      code[i] = x % colours;
      x = Math.floor(x / colours);
    }
    if (!repeats && new Set(code).size < length) continue;
    if (guesses.every((g) => {
      const [e, c] = codeBreakerMarks(code, g.pegs);
      return e === g.exact && c === g.near;
    }))
      out.push(code.slice());
  }
  return out;
}

export const codeBreakerRules: GameRules<CodeBreakerConfig, CodeBreakerState, CodeBreakerAction, CodeBreakerResult> = {
  gameId: CODE_BREAKER_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('repeats', 'Repeated colours allowed')],
  // The code is on the device, so solo games stay off the public boards (battles hide it on the server).
  soloRanked: false,
  dailyConfigs: [
    { level: 'easy', repeats: true },
    { level: 'medium', repeats: false },
    { level: 'medium', repeats: true },
    { level: 'hard', repeats: false },
    { level: 'hard', repeats: true },
  ],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), repeats: readBool(config, 'repeats', true) };
  },

  init(seed, config) {
    const { length, colours, guesses } = CODE_BREAKER_LEVELS[config.level];
    return {
      level: config.level,
      repeats: config.repeats,
      length,
      colours,
      maxGuesses: guesses,
      seed,
      code: codeBreakerCode(seed, length, colours, config.repeats),
      guesses: [],
      moves: 0,
      over: false,
      won: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if (type !== 'GUESS' || !isRecord(payload) || !Array.isArray(payload.pegs)) return null;
    const pegs = payload.pegs;
    if (pegs.length < 1 || pegs.length > 5 || !pegs.every((p) => isNonNegativeInt(p) && p < CODE_BREAKER_COLOURS.length)) return null;
    return { type: 'GUESS', payload: { pegs: pegs.slice() as number[] } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    if (state.over) return state;
    const pegs = action.payload.pegs;
    if (pegs.length !== state.length || pegs.some((p) => p >= state.colours)) return state;
    const [exact, near] = codeBreakerMarks(state.code, pegs);
    const guesses = [...state.guesses, { pegs: pegs.slice(), exact, near }];
    const won = exact === state.length;
    return { ...state, guesses, moves: state.moves + 1, won, over: won || guesses.length >= state.maxGuesses };
  },

  isOver: (state) => state.over,

  score: (state) => {
    if (!state.over) return 0;
    if (!state.won) {
      // Some credit for how close the best guess came.
      const best = Math.max(0, ...state.guesses.map((g) => g.exact * 2 + g.near));
      return Math.round(best * 10 * LEVEL_MULTIPLIER[state.level]);
    }
    const left = state.maxGuesses - state.guesses.length;
    return Math.round((600 + 80 * left) * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.guesses.length / state.maxGuesses)),

  result: (state) => ({ won: state.won, guesses: state.guesses.length, level: state.level, repeats: state.repeats }),

  achievements: [
    { id: 'code_breaker_cracked', name: 'Cracked it', description: 'Break a code', earned: (r) => r.won },
    { id: 'code_breaker_quick', name: 'Mind reader', description: 'Break a code in four guesses or fewer', earned: (r) => r.won && r.guesses <= 4 },
    { id: 'code_breaker_hard', name: 'Safecracker', description: 'Break a five-gem code on Hard', earned: (r) => r.won && r.level === 'hard' },
    { id: 'code_breaker_last', name: 'Down to the wire', description: 'Break a code with your very last guess', earned: (r) => r.won && r.guesses === CODE_BREAKER_LEVELS[r.level].guesses },
  ],

  limits: {
    maxActions: 20,
    maxDurationMs: () => 30 * 60 * 1000,
    minActionIntervalMs: 400,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  // The code (and the seed that makes it) stay hidden until the game ends.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0, code: state.over ? state.code : [] }),
};
