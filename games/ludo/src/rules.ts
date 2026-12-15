import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const LUDO_GAME_ID = 'game_ludo_001';

/**
 * Ludo, the cross-and-circle race game: you against one to three computer players.
 *
 * Each player has four tokens that start in their yard. A roll of six (or any roll, with that
 * switch off) brings a token out onto the player's start square. Tokens race clockwise round the
 * 52-square track, then up their own home column to the centre. Landing on another player's token
 * sends it back to its yard, except on a safe square. The first player to bring all four tokens
 * home wins. Dice come from the seed, so a game replays exactly.
 *
 * A token's place is kept as its progress from its own start square: -1 in the yard, 0 to 50 on
 * the track, 51 to 55 in the home column and 56 home.
 */

export type LudoLevel = 'easy' | 'medium' | 'hard';

export const LUDO_TOKENS = 4;
export const LUDO_TRACK = 52;
/** Progress of the last track square before the home column. */
export const LUDO_LAST_TRACK = 50;
/** Progress of the centre (a token there is home). */
export const LUDO_HOME = 56;
export const LUDO_YARD = -1;

export interface LudoConfig {
  level: LudoLevel;
  /** Computer players, 1 to 3. */
  opponents: number;
  /** A token leaves the yard only on a six (off: on any roll). */
  sixToLeave: boolean;
  /** A six earns another roll; three sixes in a row lose the turn. */
  sixAgain: boolean;
  /** The start squares and star squares are safe from capture. */
  safeSquares: boolean;
  /** A token must reach the centre with an exact roll. */
  exactFinish: boolean;
  /** Capturing a token earns another roll. */
  captureBonus: boolean;
}

/** One roll and what came of it. `token` is -1 when the roll moved nothing. */
export interface LudoPlayed {
  /** Player index: 0 is you. */
  by: number;
  roll: number;
  token: number;
  from: number;
  to: number;
  /** Tokens sent home by this move: [player, token, progress they were at]. */
  captured: Array<[number, number, number]>;
  /** Why nothing moved: no legal move, or a third six in a row. */
  note?: 'none' | 'threeSixes';
}

export interface LudoState {
  level: LudoLevel;
  opponents: number;
  sixToLeave: boolean;
  sixAgain: boolean;
  safeSquares: boolean;
  exactFinish: boolean;
  captureBonus: boolean;
  seed: string;
  /** Board colour (0 bottom-left, then clockwise) of each player; you are player 0. */
  colours: number[];
  /** Progress of each player's four tokens. */
  tokens: number[][];
  /** Whose turn it is. */
  turn: number;
  /** Waiting for a roll, or for the player to pick a token for `die`. */
  phase: 'roll' | 'move';
  /** The latest roll. */
  die: number | null;
  /** Sixes rolled in a row this turn. */
  sixes: number;
  /** Dice rolled so far (every player). */
  rolls: number;
  /** Rolls resolved (moves made or passed), every player: entries ever added to the log. */
  plies: number;
  /** Your actions (rolls and moves). */
  moves: number;
  /** Your turns. */
  turns: number;
  /** The latest rolls and moves, oldest first. */
  log: LudoPlayed[];
  /** Tokens you sent home, and of yours sent home. */
  captured: [number, number];
  over: boolean;
  outcome?: 'win' | 'loss';
  winner?: number;
  elapsedMs: number;
}

export interface LudoResult {
  outcome: 'win' | 'loss';
  level: LudoLevel;
  opponents: number;
  home: number;
  captured: number;
  lost: number;
  turns: number;
}

export type LudoAction = RulesAction<'ROLL', Record<string, never>> | RulesAction<'MOVE', { token: number }>;

const LOG_SIZE = 80;
const LEVEL_MULTIPLIER: Record<LudoLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
/** Chance in ten that the computer plays any legal move instead of its choice. */
const SLIP: Record<LudoLevel, number> = { easy: 10, medium: 1, hard: 0 };
/** Your turns before the game stops (a safety net; real games end long before). */
export const LUDO_MAX_TURNS = 400;
const MAX_CPU_ROLLS = 400;

// ---------------------------------------------------------------- Board

/** Track square (0 to 51) where each colour's start square is. */
export const ludoStartSquare = (colour: number) => (40 + 13 * colour) % LUDO_TRACK;
/** The track square a token of `colour` stands on, or -1 off the track. */
export const ludoSquare = (colour: number, progress: number) => (progress < 0 || progress > LUDO_LAST_TRACK ? -1 : (ludoStartSquare(colour) + progress) % LUDO_TRACK);
/** Safe squares: each start square and the star eight squares after it. */
export const LUDO_SAFE: ReadonlySet<number> = new Set([0, 1, 2, 3].flatMap((c) => [ludoStartSquare(c), (ludoStartSquare(c) + 8) % LUDO_TRACK]));

/** The 52 track squares as [row, column] on the 15 by 15 board, clockwise. */
export const LUDO_TRACK_CELLS: ReadonlyArray<readonly [number, number]> = (() => {
  const out: Array<[number, number]> = [];
  for (let c = 0; c <= 5; c++) out.push([6, c]);
  for (let r = 5; r >= 0; r--) out.push([r, 6]);
  out.push([0, 7]);
  for (let r = 0; r <= 5; r++) out.push([r, 8]);
  for (let c = 9; c <= 14; c++) out.push([6, c]);
  out.push([7, 14]);
  for (let c = 14; c >= 9; c--) out.push([8, c]);
  for (let r = 9; r <= 14; r++) out.push([r, 8]);
  out.push([14, 7]);
  for (let r = 14; r >= 9; r--) out.push([r, 6]);
  for (let c = 5; c >= 0; c--) out.push([8, c]);
  out.push([7, 0]);
  return out;
})();

/** Each colour's five home-column squares as [row, column], outermost first. */
export const LUDO_HOME_CELLS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [13, 12, 11, 10, 9].map((r) => [r, 7] as const),
  [1, 2, 3, 4, 5].map((c) => [7, c] as const),
  [1, 2, 3, 4, 5].map((r) => [r, 7] as const),
  [13, 12, 11, 10, 9].map((c) => [7, c] as const),
];

/** The top-left [row, column] of each colour's 6 by 6 yard. */
export const LUDO_YARD_CORNER: ReadonlyArray<readonly [number, number]> = [
  [9, 0],
  [0, 0],
  [0, 9],
  [9, 9],
];

/**
 * Where a token is drawn, in board squares from the top left (the centre of the square it stands
 * on); tokens in the yard sit on their own spot, tokens home gather in the centre by their colour.
 */
export function ludoCellOf(colour: number, token: number, progress: number): readonly [number, number] {
  if (progress < 0) {
    const [r, c] = LUDO_YARD_CORNER[colour];
    return [r + 2 + Math.floor(token / 2) * 2, c + 2 + (token % 2) * 2];
  }
  if (progress <= LUDO_LAST_TRACK) {
    const [r, c] = LUDO_TRACK_CELLS[ludoSquare(colour, progress)];
    return [r + 0.5, c + 0.5];
  }
  if (progress < LUDO_HOME) {
    const [r, c] = LUDO_HOME_CELLS[colour][progress - 51];
    return [r + 0.5, c + 0.5];
  }
  const centre: Array<readonly [number, number]> = [
    [8.1, 7.5],
    [7.5, 6.9],
    [6.9, 7.5],
    [7.5, 8.1],
  ];
  const [r, c] = centre[colour];
  const spread = (token - 1.5) * 0.28;
  return colour % 2 === 0 ? [r, c + spread] : [r + spread, c];
}

/** Board colours for a game with `opponents` computer players: opposite each other with one. */
export const ludoColours = (opponents: number): number[] => (opponents === 1 ? [0, 2] : opponents === 2 ? [0, 1, 2] : [0, 1, 2, 3]);

// ---------------------------------------------------------------- Moves

export interface LudoMove {
  token: number;
  from: number;
  to: number;
}

type Switches = Pick<LudoState, 'sixToLeave' | 'safeSquares' | 'exactFinish'>;

/** The moves `player` may make with `roll`, one for each token that can move. */
export function ludoMoves(state: Pick<LudoState, 'tokens' | 'sixToLeave' | 'exactFinish'>, player: number, roll: number): LudoMove[] {
  const out: LudoMove[] = [];
  const mine = state.tokens[player];
  for (let t = 0; t < mine.length; t++) {
    const from = mine[t];
    if (from === LUDO_HOME) continue;
    if (from === LUDO_YARD) {
      if (!state.sixToLeave || roll === 6) out.push({ token: t, from, to: 0 });
      continue;
    }
    let to = from + roll;
    if (to > LUDO_HOME) {
      if (state.exactFinish) continue;
      to = LUDO_HOME;
    }
    out.push({ token: t, from, to });
  }
  return out;
}

/** Tokens a move would send home: [player, token, progress]. */
export function ludoCaptures(state: Pick<LudoState, 'tokens' | 'colours' | 'safeSquares'>, player: number, to: number): Array<[number, number, number]> {
  const square = ludoSquare(state.colours[player], to);
  if (square < 0 || (state.safeSquares && LUDO_SAFE.has(square))) return [];
  const out: Array<[number, number, number]> = [];
  state.tokens.forEach((tokens, p) => {
    if (p === player) return;
    tokens.forEach((q, t) => {
      if (ludoSquare(state.colours[p], q) === square) out.push([p, t, q]);
    });
  });
  return out;
}

/** The tokens after `player` moves `token` to `to`, with captured tokens back in their yards. */
export function applyLudoMove(state: Pick<LudoState, 'tokens' | 'colours' | 'safeSquares'>, player: number, token: number, to: number): { tokens: number[][]; captured: Array<[number, number, number]> } {
  const captured = ludoCaptures(state, player, to);
  const tokens = state.tokens.map((ts) => ts.slice());
  tokens[player][token] = to;
  for (const [p, t] of captured) tokens[p][t] = LUDO_YARD;
  return { tokens, captured };
}

const allHome = (tokens: readonly number[]) => tokens.every((p) => p === LUDO_HOME);

// ---------------------------------------------------------------- Computer player

/** How far behind `square` (on the track) each token of another player is that could hit it with one roll. */
function threatsTo(state: Pick<LudoState, 'tokens' | 'colours'>, player: number, square: number): number[] {
  const out: number[] = [];
  state.tokens.forEach((tokens, p) => {
    if (p === player) return;
    for (const q of tokens) {
      const s = ludoSquare(state.colours[p], q);
      if (s < 0) continue;
      const gap = (square - s + LUDO_TRACK) % LUDO_TRACK;
      // The other token must not have turned off into its home column first.
      if (gap >= 1 && gap <= 6 && q + gap <= LUDO_LAST_TRACK) out.push(gap);
    }
  });
  return out;
}

/** Value of one token's place for its owner. */
function tokenValue(state: Pick<LudoState, 'tokens' | 'colours'> & Switches, player: number, progress: number): number {
  if (progress === LUDO_YARD) return 0;
  if (progress === LUDO_HOME) return 100;
  if (progress > LUDO_LAST_TRACK) return 70 + (progress - LUDO_LAST_TRACK) * 2;
  let v = 12 + progress;
  const square = ludoSquare(state.colours[player], progress);
  if (!(state.safeSquares && LUDO_SAFE.has(square))) {
    const hits = threatsTo(state, player, square).length;
    // Each token that could land here hits with a chance of about one in six.
    v -= Math.min(1, hits / 6 + (hits > 1 ? 0.1 : 0)) * (v + 8);
  }
  return v;
}

/** How good the position is for `player`: their tokens against the best of the others. */
export function ludoEvaluate(state: Pick<LudoState, 'tokens' | 'colours'> & Switches, player: number): number {
  let mine = 0;
  for (const p of state.tokens[player]) mine += tokenValue(state, player, p);
  let rivals = 0;
  state.tokens.forEach((tokens, p) => {
    if (p === player) return;
    let v = 0;
    for (const q of tokens) v += tokenValue(state, p, q);
    rivals = Math.max(rivals, v);
  });
  return mine - 0.6 * rivals;
}

/** A quick score for one move (medium): captures, leaving the yard, getting home and staying safe. */
function moveHeuristic(state: LudoState, player: number, m: LudoMove): number {
  const { tokens, captured } = applyLudoMove(state, player, m.token, m.to);
  const after = { ...state, tokens };
  let v = 0;
  for (const [, , q] of captured) v += 45 + q;
  if (m.from === LUDO_YARD) v += 30;
  if (m.to === LUDO_HOME) v += 38;
  if (m.from <= LUDO_LAST_TRACK && m.to > LUDO_LAST_TRACK) v += 22;
  const colour = state.colours[player];
  const danger = (s: LudoState, progress: number) => {
    const square = ludoSquare(colour, progress);
    if (square < 0 || (s.safeSquares && LUDO_SAFE.has(square))) return 0;
    return threatsTo(s, player, square).length;
  };
  if (m.from >= 0) v += danger(state, m.from) * (12 + m.from / 3);
  v -= danger(after, m.to) * (14 + m.to / 3);
  const toSquare = ludoSquare(colour, m.to);
  if (toSquare >= 0 && state.safeSquares && LUDO_SAFE.has(toSquare)) v += 8;
  v += (m.to - Math.max(0, m.from)) * 0.3;
  return v;
}

const nextPlayer = (state: Pick<LudoState, 'colours'>, p: number) => (p + 1) % state.colours.length;

/** Hard: the position after the move, averaged over the next player's six rolls and their best reply. */
function lookahead(state: LudoState, player: number, m: LudoMove, roll: number): number {
  const { tokens, captured } = applyLudoMove(state, player, m.token, m.to);
  const after: LudoState = { ...state, tokens };
  if (allHome(tokens[player])) return 1e6;
  const again = (state.sixAgain && roll === 6) || (state.captureBonus && captured.length > 0);
  if (again) return ludoEvaluate(after, player) + 15;
  const rival = nextPlayer(state, player);
  let total = 0;
  for (let d = 1; d <= 6; d++) {
    const replies = ludoMoves(after, rival, d);
    if (!replies.length) {
      total += ludoEvaluate(after, player);
      continue;
    }
    let best = replies[0];
    let bestV = -Infinity;
    for (const r of replies) {
      const v = moveHeuristic(after, rival, r);
      if (v > bestV) {
        bestV = v;
        best = r;
      }
    }
    total += ludoEvaluate({ ...after, tokens: applyLudoMove(after, rival, best.token, best.to).tokens }, player);
  }
  return total / 6;
}

/** The computer's choice of token for `roll`. Deterministic for a seed and ply. */
export function chooseLudoMove(state: LudoState, player: number, roll: number, level: LudoLevel = state.level): LudoMove {
  const rng = createRng(`${state.seed}|${state.plies}`).fork('ludo-cpu');
  const moves = rng.shuffle(ludoMoves(state, player, roll));
  if (moves.length <= 1 || rng.int(10) < SLIP[level]) return moves[0];
  let best = moves[0];
  let bestV = -Infinity;
  for (const m of moves) {
    const v = level === 'hard' ? lookahead(state, player, m, roll) + moveHeuristic(state, player, m) * 0.25 : moveHeuristic(state, player, m);
    if (v > bestV) {
      bestV = v;
      best = m;
    }
  }
  return best;
}

// ---------------------------------------------------------------- Game

const rollDie = (state: LudoState) => createRng(`${state.seed}|${state.rolls}`).fork('ludo-dice').int(6) + 1;

function logged(state: LudoState, entry: LudoPlayed): LudoState {
  return { ...state, log: [...state.log, entry].slice(-LOG_SIZE), plies: state.plies + 1 };
}

/** The turn passes on (or stays, for another roll). */
function endRoll(state: LudoState, again: boolean): LudoState {
  if (again) return { ...state, phase: 'roll' };
  const turn = nextPlayer(state, state.turn);
  return { ...state, phase: 'roll', turn, sixes: 0, turns: turn === 0 ? state.turns + 1 : state.turns };
}

/** Roll the die for the player whose turn it is. */
function roll(state: LudoState): LudoState {
  const die = rollDie(state);
  const sixes = die === 6 ? state.sixes + 1 : 0;
  let next: LudoState = { ...state, die, sixes, rolls: state.rolls + 1 };
  if (state.sixAgain && sixes === 3) {
    next = logged(next, { by: state.turn, roll: die, token: -1, from: -1, to: -1, captured: [], note: 'threeSixes' });
    return endRoll(next, false);
  }
  if (ludoMoves(next, state.turn, die).length === 0) {
    next = logged(next, { by: state.turn, roll: die, token: -1, from: -1, to: -1, captured: [], note: 'none' });
    return endRoll(next, state.sixAgain && die === 6);
  }
  return { ...next, phase: 'move' };
}

function move(state: LudoState, m: LudoMove): LudoState {
  const player = state.turn;
  const die = state.die ?? 0;
  const { tokens, captured } = applyLudoMove(state, player, m.token, m.to);
  let next: LudoState = logged({ ...state, tokens }, { by: player, roll: die, token: m.token, from: m.from, to: m.to, captured });
  if (captured.length) {
    const lostByYou = captured.filter(([p]) => p === 0).length;
    next = { ...next, captured: player === 0 ? [next.captured[0] + captured.length, next.captured[1]] : [next.captured[0], next.captured[1] + lostByYou] };
  }
  if (allHome(tokens[player])) return { ...next, phase: 'roll', over: true, winner: player, outcome: player === 0 ? 'win' : 'loss' };
  return endRoll(next, (state.sixAgain && die === 6) || (state.captureBonus && captured.length > 0));
}

/** The computers play until it is your turn to roll again (or the game ends). */
function computersPlay(state: LudoState): LudoState {
  let s = state;
  for (let i = 0; i < MAX_CPU_ROLLS && !s.over && s.turn !== 0; i++) {
    s = roll(s);
    if (s.phase === 'move') s = move(s, chooseLudoMove(s, s.turn, s.die ?? 1));
  }
  if (!s.over && s.turns >= LUDO_MAX_TURNS) return { ...s, over: true, outcome: 'loss' };
  return s;
}

/** Your legal moves now (empty unless you have rolled and must pick a token). */
export function ludoPlayerMoves(state: LudoState): LudoMove[] {
  if (state.over || state.turn !== 0 || state.phase !== 'move' || !state.die) return [];
  return ludoMoves(state, 0, state.die);
}

/** Tokens a player has home. */
export const ludoHomeCount = (tokens: readonly number[]) => tokens.filter((p) => p === LUDO_HOME).length;

export const ludoRules: GameRules<LudoConfig, LudoState, LudoAction, LudoResult> = {
  gameId: LUDO_GAME_ID,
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
    ruleSwitch('sixToLeave', 'Six to leave the yard'),
    ruleSwitch('sixAgain', 'Another roll on a six'),
    ruleSwitch('safeSquares', 'Safe squares'),
    ruleSwitch('exactFinish', 'Exact roll to finish'),
    ruleSwitch('captureBonus', 'Another roll after a capture'),
  ],
  // The device holds the seed, so it could see the dice to come: solo results stay off public boards.
  soloRanked: false,

  parseConfig(input) {
    const config = asConfigRecord(input);
    const opponents = config.opponents ?? 1;
    if (opponents !== 1 && opponents !== 2 && opponents !== 3) throw new Error('opponents must be 1, 2 or 3');
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      opponents,
      sixToLeave: readBool(config, 'sixToLeave', true),
      sixAgain: readBool(config, 'sixAgain', true),
      safeSquares: readBool(config, 'safeSquares', true),
      exactFinish: readBool(config, 'exactFinish', true),
      captureBonus: readBool(config, 'captureBonus', true),
    };
  },

  init(seed, config) {
    const colours = ludoColours(config.opponents);
    return {
      level: config.level,
      opponents: config.opponents,
      sixToLeave: config.sixToLeave,
      sixAgain: config.sixAgain,
      safeSquares: config.safeSquares,
      exactFinish: config.exactFinish,
      captureBonus: config.captureBonus,
      seed,
      colours,
      tokens: colours.map(() => Array(LUDO_TOKENS).fill(LUDO_YARD)),
      turn: 0,
      phase: 'roll',
      die: null,
      sixes: 0,
      rolls: 0,
      plies: 0,
      moves: 0,
      turns: 1,
      log: [],
      captured: [0, 0],
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if (type === 'ROLL') return { type: 'ROLL', payload: {} as Record<string, never> };
    if (type !== 'MOVE' || !isRecord(payload) || !isNonNegativeInt(payload.token) || payload.token >= LUDO_TOKENS) return null;
    return { type: 'MOVE', payload: { token: payload.token } };
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    if (state.over || state.turn !== 0) return state;
    if (action.type === 'ROLL') {
      if (state.phase !== 'roll') return state;
      const next = roll({ ...state, moves: state.moves + 1 });
      return next.turn === 0 ? next : computersPlay(next);
    }
    if (state.phase !== 'move') return state;
    const m = ludoPlayerMoves(state).find((x) => x.token === action.payload.token);
    if (!m) return state;
    const next = move({ ...state, moves: state.moves + 1 }, m);
    return next.over || next.turn === 0 ? next : computersPlay(next);
  },

  isOver: (state) => state.over,

  score(state) {
    const mine = ludoHomeCount(state.tokens[0]);
    const win = state.outcome === 'win' ? 600 + 150 * state.opponents + Math.max(0, 300 - 3 * state.turns) : 0;
    return Math.round((win + 60 * mine + 15 * state.captured[0]) * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.tokens[0].reduce((n, p) => n + p + 1, 0) / (LUDO_TOKENS * (LUDO_HOME + 1)))),

  achievements: [
    { id: 'ludo_first_win', name: 'Home first', description: 'Win a game of Ludo', earned: (r) => r.outcome === 'win' },
    { id: 'ludo_full_table', name: 'Full table', description: 'Beat three computer players on Hard', earned: (r) => r.outcome === 'win' && r.opponents === 3 && r.level === 'hard' },
    { id: 'ludo_untouched', name: 'Untouchable', description: 'Win without a token of yours sent back', earned: (r) => r.outcome === 'win' && r.lost === 0 },
    { id: 'ludo_hunter', name: 'Hunter', description: 'Send five tokens back in one game', earned: (r) => r.captured >= 5 },
  ],

  result: (state) => ({
    outcome: state.outcome ?? 'loss',
    level: state.level,
    opponents: state.opponents,
    home: ludoHomeCount(state.tokens[0]),
    captured: state.captured[0],
    lost: state.captured[1],
    turns: state.turns,
  }),

  limits: { maxActions: 2 * LUDO_MAX_TURNS + 200, maxDurationMs: () => 90 * 60 * 1000, minActionIntervalMs: 150, allowPause: true },
  race: { ranking: 'score_then_time' },

  // The seed would show the dice to come; the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),
};
