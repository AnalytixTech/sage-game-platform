import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const SNAKES_LADDERS_GAME_ID = 'game_snakes_ladders_001';

/**
 * Snakes and Ladders: you against one to three computer players on a 10 by 10 board of squares
 * numbered 1 to 100, back and forth from the bottom left. Everyone starts off the board. Roll and
 * move that many squares; land at the foot of a ladder to climb it, on a snake's head to slide down
 * to its tail. The first to reach square 100 wins. There are no choices to make, so the level picks
 * the board: Easy has many ladders and a few short snakes, Hard few ladders and many long snakes.
 * Every layout here is this game's own.
 */

export type SnakesLaddersLevel = 'easy' | 'medium' | 'hard';

export const SNAKES_LADDERS_SQUARES = 100;

export interface SnakesLaddersBoard {
  /** [foot, top] of each ladder. */
  ladders: ReadonlyArray<readonly [number, number]>;
  /** [head, tail] of each snake. */
  snakes: ReadonlyArray<readonly [number, number]>;
}

export const SNAKES_LADDERS_BOARDS: Record<SnakesLaddersLevel, SnakesLaddersBoard> = {
  easy: {
    ladders: [
      [3, 22],
      [8, 30],
      [20, 41],
      [27, 56],
      [35, 54],
      [50, 69],
      [63, 81],
      [72, 93],
      [77, 96],
    ],
    snakes: [
      [33, 18],
      [45, 29],
      [61, 43],
      [74, 58],
      [88, 67],
      [99, 85],
    ],
  },
  medium: {
    ladders: [
      [6, 25],
      [13, 34],
      [29, 52],
      [39, 60],
      [57, 78],
      [65, 86],
      [73, 92],
    ],
    snakes: [
      [19, 4],
      [37, 17],
      [48, 28],
      [54, 33],
      [69, 47],
      [83, 62],
      [91, 70],
      [96, 76],
      [99, 80],
    ],
  },
  hard: {
    ladders: [
      [7, 29],
      [15, 36],
      [31, 51],
      [42, 63],
      [58, 77],
      [71, 89],
    ],
    snakes: [
      [17, 3],
      [25, 5],
      [38, 14],
      [46, 22],
      [53, 30],
      [62, 35],
      [68, 44],
      [79, 52],
      [85, 57],
      [92, 61],
      [95, 66],
      [98, 72],
      [99, 64],
    ],
  },
};

/** Where each square leads: the top of a ladder or the tail of a snake (squares without either are left out). */
export function snakesLaddersJumps(level: SnakesLaddersLevel): ReadonlyMap<number, number> {
  const board = SNAKES_LADDERS_BOARDS[level];
  return new Map([...board.ladders, ...board.snakes].map(([a, b]) => [a, b] as [number, number]));
}

/** A square's centre in board squares from the top left: [row, column], square 1 bottom left. */
export function snakesLaddersCell(square: number): readonly [number, number] {
  const i = square - 1;
  const row = Math.floor(i / 10);
  const col = row % 2 === 0 ? i % 10 : 9 - (i % 10);
  return [9 - row + 0.5, col + 0.5];
}

export interface SnakesLaddersConfig {
  level: SnakesLaddersLevel;
  /** Computer players, 1 to 3. */
  opponents: number;
  /** Square 100 must be reached exactly; a roll that goes past it leaves the token where it is. */
  exactFinish: boolean;
  /** A six earns another roll. */
  sixAgain: boolean;
}

/** One roll: the token walks from `from` to `to`, then climbs or slides to `end`. */
export interface SnakesLaddersPlayed {
  by: number;
  roll: number;
  from: number;
  to: number;
  end: number;
}

export interface SnakesLaddersState {
  level: SnakesLaddersLevel;
  opponents: number;
  exactFinish: boolean;
  sixAgain: boolean;
  seed: string;
  /** Each player's square: 0 before the board, then 1 to 100. You are player 0. */
  positions: number[];
  turn: number;
  /** The latest roll. */
  die: number | null;
  /** Dice rolled so far, every player (also the log's length). */
  rolls: number;
  plies: number;
  /** Your rolls. */
  moves: number;
  log: SnakesLaddersPlayed[];
  /** Ladders you climbed and snakes you slid down. */
  climbs: number;
  slides: number;
  over: boolean;
  outcome?: 'win' | 'loss';
  winner?: number;
  elapsedMs: number;
}

export interface SnakesLaddersResult {
  outcome: 'win' | 'loss';
  level: SnakesLaddersLevel;
  opponents: number;
  rolls: number;
  climbs: number;
  slides: number;
  square: number;
}

export type SnakesLaddersAction = RulesAction<'ROLL', Record<string, never>>;

const LOG_SIZE = 60;
const LEVEL_MULTIPLIER: Record<SnakesLaddersLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
/** Your rolls before the game is called off (a safety net). */
export const SNAKES_LADDERS_MAX_ROLLS = 500;

/** Where a token on `from` ends after rolling `roll`: [square walked to, square after any ladder or snake]. */
export function snakesLaddersStep(state: Pick<SnakesLaddersState, 'level' | 'exactFinish'>, from: number, roll: number): [number, number] {
  let to = from + roll;
  if (to > SNAKES_LADDERS_SQUARES) to = state.exactFinish ? from : SNAKES_LADDERS_SQUARES;
  const end = to === from ? from : snakesLaddersJumps(state.level).get(to) ?? to;
  return [to, end];
}

function rollFor(state: SnakesLaddersState): SnakesLaddersState {
  const p = state.turn;
  const roll = createRng(`${state.seed}|${state.rolls}`).fork('snakes-ladders-dice').int(6) + 1;
  const from = state.positions[p];
  const [to, end] = snakesLaddersStep(state, from, roll);
  const positions = state.positions.slice();
  positions[p] = end;
  const mine = p === 0;
  let next: SnakesLaddersState = {
    ...state,
    positions,
    die: roll,
    rolls: state.rolls + 1,
    plies: state.plies + 1,
    log: [...state.log, { by: p, roll, from, to, end }].slice(-LOG_SIZE),
    climbs: state.climbs + (mine && end > to ? 1 : 0),
    slides: state.slides + (mine && end < to ? 1 : 0),
  };
  if (end === SNAKES_LADDERS_SQUARES) return { ...next, over: true, winner: p, outcome: mine ? 'win' : 'loss' };
  if (!(state.sixAgain && roll === 6)) next = { ...next, turn: (p + 1) % state.positions.length };
  return next;
}

export const snakesLaddersRules: GameRules<SnakesLaddersConfig, SnakesLaddersState, SnakesLaddersAction, SnakesLaddersResult> = {
  gameId: SNAKES_LADDERS_GAME_ID,
  rulesVersion: 1,
  options: [
    {
      key: 'opponents',
      label: 'Computer players',
      choices: [
        { value: 1, label: '1' },
        { value: 2, label: '2' },
        { value: 3, label: '3' },
      ],
    },
    LEVEL_RULES_OPTION,
    ruleSwitch('exactFinish', 'Exact roll to finish'),
    ruleSwitch('sixAgain', 'Roll a six for another turn'),
  ],
  // The device holds the seed, so it could see the dice to come.
  soloRanked: false,

  parseConfig(input) {
    const config = asConfigRecord(input);
    const opponents = config.opponents ?? 1;
    if (opponents !== 1 && opponents !== 2 && opponents !== 3) throw new Error('opponents must be 1, 2 or 3');
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      opponents,
      exactFinish: readBool(config, 'exactFinish', true),
      sixAgain: readBool(config, 'sixAgain', true),
    };
  },

  init(seed, config) {
    return {
      level: config.level,
      opponents: config.opponents,
      exactFinish: config.exactFinish,
      sixAgain: config.sixAgain,
      seed,
      positions: Array(config.opponents + 1).fill(0),
      turn: 0,
      die: null,
      rolls: 0,
      plies: 0,
      moves: 0,
      log: [],
      climbs: 0,
      slides: 0,
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction: (type) => (type === 'ROLL' ? { type: 'ROLL', payload: {} as Record<string, never> } : null),

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state) {
    if (state.over || state.turn !== 0) return state;
    let s = rollFor({ ...state, moves: state.moves + 1 });
    // The computers roll in turn until it is yours again.
    for (let i = 0; i < 200 && !s.over && s.turn !== 0; i++) s = rollFor(s);
    if (!s.over && s.moves >= SNAKES_LADDERS_MAX_ROLLS) return { ...s, over: true, outcome: 'loss' };
    return s;
  },

  isOver: (state) => state.over,

  score(state) {
    const win = state.outcome === 'win' ? 500 + 100 * state.opponents + Math.max(0, 300 - 6 * state.moves) : 0;
    return Math.round((win + 2 * state.positions[0]) * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.positions[0] / SNAKES_LADDERS_SQUARES)),

  achievements: [
    { id: 'snakes_ladders_first_win', name: 'Top square', description: 'Win a game of Snakes and Ladders', earned: (r) => r.outcome === 'win' },
    { id: 'snakes_ladders_charmed', name: 'Snake charmer', description: 'Win without sliding down a single snake', earned: (r) => r.outcome === 'win' && r.slides === 0 },
    { id: 'snakes_ladders_hard', name: 'Pit of snakes', description: 'Win on the Hard board', earned: (r) => r.outcome === 'win' && r.level === 'hard' },
    { id: 'snakes_ladders_quick', name: 'Quick climb', description: 'Win in 12 rolls or fewer', earned: (r) => r.outcome === 'win' && r.rolls <= 12 },
  ],

  result: (state) => ({
    outcome: state.outcome ?? 'loss',
    level: state.level,
    opponents: state.opponents,
    rolls: state.moves,
    climbs: state.climbs,
    slides: state.slides,
    square: state.positions[0],
  }),

  limits: { maxActions: SNAKES_LADDERS_MAX_ROLLS + 10, maxDurationMs: () => 60 * 60 * 1000, minActionIntervalMs: 150, allowPause: true },
  race: { ranking: 'score_then_time' },

  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),
};
