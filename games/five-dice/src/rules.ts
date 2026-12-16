import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const FIVE_DICE_GAME_ID = 'game_five_dice_001';

/**
 * Five Dice: roll five dice up to three times a turn, holding any between rolls, then write the
 * result in one of thirteen boxes. Each box is used once, so the game lasts thirteen turns.
 *
 * The top half (Ones to Sixes) scores the dice showing that number; 63 or more there earns a
 * bonus of 35. The bottom half: Trio and Quartet (three or four alike) score all five dice, Pair
 * and trio 25, Short run (four in a row) 30, Long run (five in a row) 40, Five alike 50, and Free
 * pick the total of the dice. With the extra-bonus switch on, each further five alike after a
 * scored Five alike earns 100 more, and may stand in for a pair and trio or either run.
 *
 * Play alone against a target score set by the level, or against the computer, whose level sets
 * how well it chooses which dice to hold and where to score.
 */

export type FiveDiceLevel = 'easy' | 'medium' | 'hard';
export type FiveDiceOpponent = 'computer' | 'none';

/** The thirteen boxes, in score-card order. */
export const FIVE_DICE_BOXES = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes', 'trio', 'quartet', 'pairTrio', 'shortRun', 'longRun', 'fiveAlike', 'freePick'] as const;
export type FiveDiceBox = (typeof FIVE_DICE_BOXES)[number];
const TRIO = 6;
const QUARTET = 7;
const PAIR_TRIO = 8;
const SHORT_RUN = 9;
const LONG_RUN = 10;
const FIVE_ALIKE = 11;
const FREE_PICK = 12;

export const FIVE_DICE_UPPER_TARGET = 63;
export const FIVE_DICE_UPPER_BONUS = 35;
export const FIVE_DICE_EXTRA_BONUS = 100;
export const FIVE_DICE_ROLLS = 3;
/** The score to reach when playing alone, by level. */
export const FIVE_DICE_TARGETS: Record<FiveDiceLevel, number> = { easy: 150, medium: 200, hard: 240 };

export interface FiveDiceConfig {
  level: FiveDiceLevel;
  opponent: FiveDiceOpponent;
  /** Each further five alike after a scored Five alike earns 100 and may stand in for a run or a pair and trio. */
  fiveBonus: boolean;
  /** Fill the boxes strictly from top to bottom. */
  inOrder: boolean;
}

export interface FiveDiceCard {
  /** Points written in each box, or null while it is open. */
  boxes: Array<number | null>;
  /** Extra five-alike bonus points. */
  extra: number;
}

/** One roll in a turn: the dice after it and which were held for it. */
export interface FiveDiceRoll {
  dice: number[];
  held: boolean[];
}

/** A finished turn. */
export interface FiveDiceTurn {
  by: 0 | 1;
  rolls: FiveDiceRoll[];
  box: number;
  points: number;
  /** Extra five-alike bonus earned with it. */
  extra: number;
}

export interface FiveDiceState {
  level: FiveDiceLevel;
  opponent: FiveDiceOpponent;
  fiveBonus: boolean;
  inOrder: boolean;
  seed: string;
  /** Score cards: yours, then the opponent's when there is one. */
  cards: FiveDiceCard[];
  turn: 0 | 1;
  /** The five dice (0 before the turn's first roll). */
  dice: number[];
  held: boolean[];
  rollsLeft: number;
  /** This turn's rolls so far. */
  turnRolls: FiveDiceRoll[];
  /** 1 to 13. */
  round: number;
  /** Dice rolls so far, both players. */
  rolls: number;
  /** Turns finished (entries ever added to the log). */
  plies: number;
  /** Your actions. */
  moves: number;
  log: FiveDiceTurn[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  elapsedMs: number;
}

export interface FiveDiceResult {
  outcome: 'win' | 'loss' | 'draw';
  level: FiveDiceLevel;
  opponent: FiveDiceOpponent;
  total: number;
  rival: number;
  fiveAlikes: number;
  upperBonus: boolean;
}

export type FiveDiceAction = RulesAction<'ROLL', Record<string, never>> | RulesAction<'HOLD', { die: number }> | RulesAction<'SCORE', { box: number }>;

const LOG_SIZE = 30;
const LEVEL_MULTIPLIER: Record<FiveDiceLevel, number> = { easy: 1, medium: 1.5, hard: 2 };

// ---------------------------------------------------------------- Scoring

const countsOf = (dice: readonly number[]) => {
  const c = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dice) c[d]++;
  return c;
};
const runOf = (c: readonly number[]) => {
  let best = 0;
  let run = 0;
  for (let f = 1; f <= 6; f++) {
    run = c[f] ? run + 1 : 0;
    if (run > best) best = run;
  }
  return best;
};
const isFiveAlike = (dice: readonly number[]) => dice.length === 5 && dice[0] > 0 && dice.every((d) => d === dice[0]);

/** True when an extra five alike counts as a joker on this card. */
function joker(card: FiveDiceCard, dice: readonly number[], fiveBonus: boolean): boolean {
  return fiveBonus && isFiveAlike(dice) && card.boxes[FIVE_ALIKE] !== null;
}

/** What `dice` would score in `box` on `card`. */
export function fiveDiceBoxScore(box: number, dice: readonly number[], card: FiveDiceCard, fiveBonus: boolean): number {
  if (dice.some((d) => d < 1)) return 0;
  const c = countsOf(dice);
  const sum = dice.reduce((a, b) => a + b, 0);
  const wild = joker(card, dice, fiveBonus);
  if (box < 6) return c[box + 1] * (box + 1);
  const most = Math.max(...c);
  switch (box) {
    case TRIO:
      return most >= 3 ? sum : 0;
    case QUARTET:
      return most >= 4 ? sum : 0;
    case PAIR_TRIO:
      return wild || (c.includes(3) && c.includes(2)) ? 25 : 0;
    case SHORT_RUN:
      return wild || runOf(c) >= 4 ? 30 : 0;
    case LONG_RUN:
      return wild || runOf(c) === 5 ? 40 : 0;
    case FIVE_ALIKE:
      return most === 5 ? 50 : 0;
    default:
      return sum;
  }
}

/** The boxes `dice` may go in: any open box, except that a joker must use its own top box if open, then the bottom half. */
export function fiveDiceLegalBoxes(card: FiveDiceCard, dice: readonly number[], fiveBonus: boolean, inOrder: boolean): number[] {
  const open = card.boxes.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  if (inOrder) return open.slice(0, 1);
  if (joker(card, dice, fiveBonus)) {
    const own = dice[0] - 1;
    if (card.boxes[own] === null) return [own];
    const lower = open.filter((i) => i >= 6);
    if (lower.length) return lower;
  }
  return open;
}

/** The extra bonus scoring these dice would earn. */
const extraFor = (card: FiveDiceCard, dice: readonly number[], fiveBonus: boolean) => (fiveBonus && isFiveAlike(dice) && card.boxes[FIVE_ALIKE] === 50 ? FIVE_DICE_EXTRA_BONUS : 0);

export const fiveDiceUpper = (card: FiveDiceCard) => card.boxes.slice(0, 6).reduce<number>((a, b) => a + (b ?? 0), 0);
export const fiveDiceUpperBonus = (card: FiveDiceCard) => (fiveDiceUpper(card) >= FIVE_DICE_UPPER_TARGET ? FIVE_DICE_UPPER_BONUS : 0);
export const fiveDiceLower = (card: FiveDiceCard) => card.boxes.slice(6).reduce<number>((a, b) => a + (b ?? 0), 0);
export const fiveDiceTotal = (card: FiveDiceCard) => fiveDiceUpper(card) + fiveDiceUpperBonus(card) + fiveDiceLower(card) + card.extra;

const emptyCard = (): FiveDiceCard => ({ boxes: Array(13).fill(null), extra: 0 });

// ---------------------------------------------------------------- Computer player

/** Dice as counts of each face, packed in base 6: c1 + 6·c2 + 36·c3… */
const pack = (c: readonly number[]) => c[1] + 6 * c[2] + 36 * c[3] + 216 * c[4] + 1296 * c[5] + 7776 * c[6];
const unpack = (k: number) => {
  const c = [0, 0, 0, 0, 0, 0, 0];
  for (let f = 1; f <= 6; f++) {
    c[f] = k % 6;
    k = Math.floor(k / 6);
  }
  return c;
};
const diceOf = (c: readonly number[]) => {
  const out: number[] = [];
  for (let f = 1; f <= 6; f++) for (let i = 0; i < c[f]; i++) out.push(f);
  return out;
};

/** For k rerolled dice: each possible result as packed counts with its chance. */
const OUTCOMES: Array<Array<[number, number]>> = (() => {
  const fact = [1, 1, 2, 6, 24, 120];
  const out: Array<Array<[number, number]>> = [];
  for (let k = 0; k <= 5; k++) {
    const list: Array<[number, number]> = [];
    const c = [0, 0, 0, 0, 0, 0, 0];
    const rec = (face: number, left: number) => {
      if (face === 6) {
        c[6] = left;
        let ways = fact[k];
        for (let f = 1; f <= 6; f++) ways /= fact[c[f]];
        list.push([pack(c), ways / 6 ** k]);
        return;
      }
      for (let n = 0; n <= left; n++) {
        c[face] = n;
        rec(face + 1, left - n);
      }
    };
    rec(1, k);
    out.push(list);
  }
  return out;
})();

/** Rough worth of keeping each box open for later turns (what it tends to score). */
const BOX_COST = [2, 5, 8, 11, 14, 17, 16, 9, 17, 20, 16, 10, 22];

/** How good writing `dice` in `box` is now: its points, help towards the top bonus, less what the box is usually worth. */
function boxValue(box: number, dice: readonly number[], card: FiveDiceCard, s: Pick<FiveDiceState, 'fiveBonus'>): number {
  const points = fiveDiceBoxScore(box, dice, card, s.fiveBonus);
  let v = points - BOX_COST[box] + extraFor(card, dice, s.fiveBonus);
  if (box < 6) {
    const upper = fiveDiceUpper(card);
    if (upper < FIVE_DICE_UPPER_TARGET) {
      // Three of a face is par for the bonus: more helps, less hurts.
      v += (points - 3 * (box + 1)) * 0.9;
      if (upper + points >= FIVE_DICE_UPPER_TARGET) v += 20;
    }
  }
  return v;
}

/**
 * The computer's best hold and box by expected value, `depth` rolls ahead (2 for hard, 1 for
 * medium). Returns which dice to keep (counts) and the value of stopping.
 */
function planner(card: FiveDiceCard, s: Pick<FiveDiceState, 'fiveBonus' | 'inOrder'>) {
  const stop = new Map<number, { v: number; box: number }>();
  const stopOf = (k: number) => {
    let hit = stop.get(k);
    if (!hit) {
      const dice = diceOf(unpack(k));
      let best = { v: -Infinity, box: -1 };
      for (const b of fiveDiceLegalBoxes(card, dice, s.fiveBonus, s.inOrder)) {
        const v = boxValue(b, dice, card, s);
        if (v > best.v) best = { v, box: b };
      }
      hit = best;
      stop.set(k, hit);
    }
    return hit;
  };
  const value = new Map<string, number>();
  const expect = new Map<string, number>();
  // Best value of a full hand `k` with `left` rolls to go.
  const valueOf = (k: number, left: number): number => {
    if (left === 0) return stopOf(k).v;
    const key = `${k}|${left}`;
    let v = value.get(key);
    if (v === undefined) {
      v = Math.max(stopOf(k).v, bestHold(k, left).v);
      value.set(key, v);
    }
    return v;
  };
  // Expected value of keeping `kept` (packed counts) and rolling the rest.
  const expectOf = (kept: number, left: number): number => {
    const key = `${kept}|${left}`;
    let v = expect.get(key);
    if (v === undefined) {
      const c = unpack(kept);
      const n = c.reduce((a, b) => a + b, 0);
      v = 0;
      for (const [o, p] of OUTCOMES[5 - n]) v += p * valueOf(kept + o, left - 1);
      expect.set(key, v);
    }
    return v;
  };
  const bestHold = (k: number, left: number): { v: number; kept: number } => {
    const c = unpack(k);
    let best = { v: -Infinity, kept: 0 };
    const sub = [0, 0, 0, 0, 0, 0, 0];
    const rec = (face: number) => {
      if (face > 6) {
        const kept = pack(sub);
        if (kept === k) return; // keeping everything is stopping
        const v = expectOf(kept, left);
        if (v > best.v) best = { v, kept };
        return;
      }
      for (let n = 0; n <= c[face]; n++) {
        sub[face] = n;
        rec(face + 1);
      }
      sub[face] = 0;
    };
    rec(1);
    return best;
  };
  return { stopOf, bestHold };
}

const SLIP: Record<FiveDiceLevel, number> = { easy: 3, medium: 1, hard: 0 };

/**
 * The computer's choice with `dice` and `rollsLeft`: which dice to hold for the next roll, or the
 * box to score in (when `box` is set). Deterministic for a seed and roll count.
 */
export function chooseFiveDice(state: FiveDiceState, player: 0 | 1, level: FiveDiceLevel = state.level): { box: number } | { held: boolean[] } {
  const card = state.cards[player];
  const dice = state.dice;
  const rng = createRng(`${state.seed}|${state.rolls}|${player}`).fork('five-dice-cpu');
  const legal = fiveDiceLegalBoxes(card, dice, state.fiveBonus, state.inOrder);
  const slip = rng.int(10) < SLIP[level];
  if (level === 'easy') {
    // Keep the most common face; score the box with the most points.
    const c = countsOf(dice);
    let face = 6;
    for (let f = 6; f >= 1; f--) if (c[f] > c[face]) face = f;
    if (state.rollsLeft > 0 && c[face] < 5 && !slip) return { held: dice.map((d) => d === face) };
    if (state.rollsLeft > 0 && slip && c[face] < 4) return { held: dice.map(() => rng.int(3) === 0) };
    let best = legal[0];
    for (const b of legal) if (fiveDiceBoxScore(b, dice, card, state.fiveBonus) > fiveDiceBoxScore(best, dice, card, state.fiveBonus)) best = b;
    return { box: slip ? legal[rng.int(legal.length)] : best };
  }
  const plan = planner(card, state);
  const k = pack(countsOf(dice));
  const stopNow = plan.stopOf(k);
  if (state.rollsLeft > 0) {
    // Medium looks one roll ahead; hard plays the rest of the turn out exactly.
    const hold = plan.bestHold(k, level === 'hard' ? state.rollsLeft : 1);
    if (hold.v > stopNow.v && !(slip && state.rollsLeft === 1)) {
      const keep = unpack(hold.kept);
      return { held: dice.map((d) => (keep[d]-- > 0 ? true : false)) };
    }
  }
  return { box: stopNow.box };
}

// ---------------------------------------------------------------- Game

function rollDice(state: FiveDiceState): FiveDiceState {
  const rng = createRng(`${state.seed}|${state.rolls}`).fork('five-dice');
  const first = state.rollsLeft === FIVE_DICE_ROLLS;
  const held = first ? [false, false, false, false, false] : state.held;
  const dice = state.dice.map((d, i) => (held[i] ? d : rng.int(6) + 1));
  return { ...state, dice, held, rollsLeft: state.rollsLeft - 1, rolls: state.rolls + 1, turnRolls: [...state.turnRolls, { dice, held }] };
}

/** Write the dice in `box` for the player whose turn it is, and pass the turn on. */
function scoreBox(state: FiveDiceState, box: number): FiveDiceState {
  const p = state.turn;
  const card = state.cards[p];
  const points = fiveDiceBoxScore(box, state.dice, card, state.fiveBonus);
  const extra = extraFor(card, state.dice, state.fiveBonus);
  const boxes = card.boxes.slice();
  boxes[box] = points;
  const cards = state.cards.slice();
  cards[p] = { boxes, extra: card.extra + extra };
  const entry: FiveDiceTurn = { by: p, rolls: state.turnRolls, box, points, extra };
  const players = cards.length;
  const turn = ((p + 1) % players) as 0 | 1;
  // The round is the next box number for whoever has filled fewest (the same from either seat).
  const filled = Math.min(...cards.map((cd) => cd.boxes.filter((b) => b !== null).length));
  const round = filled + 1;
  let next: FiveDiceState = {
    ...state,
    cards,
    turn,
    round,
    dice: [0, 0, 0, 0, 0],
    held: [false, false, false, false, false],
    rollsLeft: FIVE_DICE_ROLLS,
    turnRolls: [],
    plies: state.plies + 1,
    log: [...state.log, entry].slice(-LOG_SIZE),
  };
  if (round > 13) {
    const mine = fiveDiceTotal(cards[0]);
    const theirs = players > 1 ? fiveDiceTotal(cards[1]) : FIVE_DICE_TARGETS[state.level];
    const outcome = players > 1 ? (mine > theirs ? 'win' : mine < theirs ? 'loss' : 'draw') : mine >= theirs ? 'win' : 'loss';
    next = { ...next, round: 13, turn: 0, over: true, outcome };
  }
  return next;
}

/** The action of the player the state is oriented to (always seat 0 here). Null when not allowed. */
function play(state: FiveDiceState, action: FiveDiceAction): FiveDiceState | null {
  if (state.over || state.turn !== 0) return null;
  const moved = { ...state, moves: state.moves + 1 };
  if (action.type === 'ROLL') return state.rollsLeft > 0 ? rollDice(moved) : null;
  if (state.rollsLeft === FIVE_DICE_ROLLS) return null;
  if (action.type === 'HOLD') {
    if (state.rollsLeft === 0 || action.payload.die > 4) return null;
    const held = state.held.slice();
    held[action.payload.die] = !held[action.payload.die];
    return { ...moved, held };
  }
  const legal = fiveDiceLegalBoxes(state.cards[0], state.dice, state.fiveBonus, state.inOrder);
  if (!legal.includes(action.payload.box)) return null;
  return scoreBox(moved, action.payload.box);
}

/** The computer (player 1) plays its whole turn. */
function computerTurn(state: FiveDiceState): FiveDiceState {
  let s = rollDice(state);
  for (let i = 0; i < 4 && !s.over && s.turn === 1; i++) {
    const choice = chooseFiveDice(s, 1);
    if ('box' in choice || s.rollsLeft === 0) {
      s = scoreBox(s, 'box' in choice ? choice.box : fiveDiceLegalBoxes(s.cards[1], s.dice, s.fiveBonus, s.inOrder)[0]);
      break;
    }
    s = rollDice({ ...s, held: choice.held });
  }
  return s;
}

/** The game seen from the other seat: the score cards swap. */
export function flipFiveDice(state: FiveDiceState): FiveDiceState {
  if (state.cards.length < 2) return state;
  return {
    ...state,
    cards: [state.cards[1], state.cards[0]],
    turn: state.turn === 0 ? 1 : 0,
    log: state.log.map((t) => ({ ...t, by: t.by === 0 ? 1 : 0 })),
    outcome: flipOutcome(state.outcome),
  };
}

export const fiveDiceRules: GameRules<FiveDiceConfig, FiveDiceState, FiveDiceAction, FiveDiceResult> = {
  gameId: FIVE_DICE_GAME_ID,
  rulesVersion: 1,
  options: [
    {
      key: 'opponent',
      label: 'Play',
      choices: [
        { value: 'computer', label: 'Against the computer' },
        { value: 'none', label: 'Alone, to a target' },
      ],
    },
    LEVEL_RULES_OPTION,
    ruleSwitch('fiveBonus', 'Extra five-alike bonus'),
    ruleSwitch('inOrder', 'Fill boxes in order', false),
  ],
  // The device holds the seed, so it could see the dice to come.
  soloRanked: false,

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      opponent: readEnum(config, 'opponent', ['computer', 'none'] as const, 'computer'),
      fiveBonus: readBool(config, 'fiveBonus', true),
      inOrder: readBool(config, 'inOrder', false),
    };
  },

  init(seed, config) {
    return {
      level: config.level,
      opponent: config.opponent,
      fiveBonus: config.fiveBonus,
      inOrder: config.inOrder,
      seed,
      cards: config.opponent === 'computer' ? [emptyCard(), emptyCard()] : [emptyCard()],
      turn: 0,
      dice: [0, 0, 0, 0, 0],
      held: [false, false, false, false, false],
      rollsLeft: FIVE_DICE_ROLLS,
      turnRolls: [],
      round: 1,
      rolls: 0,
      plies: 0,
      moves: 0,
      log: [],
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if (type === 'ROLL') return { type, payload: {} as Record<string, never> };
    if (!isRecord(payload)) return null;
    if (type === 'HOLD') return isNonNegativeInt(payload.die) && payload.die < 5 ? { type, payload: { die: payload.die } } : null;
    if (type === 'SCORE') return isNonNegativeInt(payload.box) && payload.box < 13 ? { type, payload: { box: payload.box } } : null;
    return null;
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    const next = play(state, action);
    if (!next) return state;
    if (next.over || next.turn === 0) return next;
    // The computer takes its turn straight away, inside the same deterministic step.
    return computerTurn(next);
  },

  isOver: (state) => state.over,

  score(state) {
    const total = fiveDiceTotal(state.cards[0]);
    const win = state.outcome === 'win' ? 150 : state.outcome === 'draw' ? 50 : 0;
    return Math.round((total + win) * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.cards[0].boxes.filter((b) => b !== null).length / 13)),

  achievements: [
    { id: 'five_dice_alike', name: 'All alike', description: 'Score 50 in Five alike', earned: (r) => r.fiveAlikes > 0 },
    { id: 'five_dice_top_bonus', name: 'Top half full', description: 'Earn the bonus for 63 in the top half', earned: (r) => r.upperBonus },
    { id: 'five_dice_300', name: 'Three hundred', description: 'Finish a game with 300 points or more', earned: (r) => r.total >= 300 },
    { id: 'five_dice_hard', name: 'Dice master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && r.opponent === 'computer' && !('vs' in (r as object)) },
  ],

  result: (state) => ({
    outcome: state.outcome ?? 'loss',
    level: state.level,
    opponent: state.opponent,
    total: fiveDiceTotal(state.cards[0]),
    rival: state.cards[1] ? fiveDiceTotal(state.cards[1]) : FIVE_DICE_TARGETS[state.level],
    fiveAlikes: state.cards[0].boxes[FIVE_ALIKE] === 50 ? 1 + state.cards[0].extra / FIVE_DICE_EXTRA_BONUS : 0,
    upperBonus: fiveDiceUpperBonus(state.cards[0]) > 0,
  }),

  limits: { maxActions: 13 * 20, maxDurationMs: () => 60 * 60 * 1000, minActionIntervalMs: 100, allowPause: true },
  race: { ranking: 'score_then_time' },

  // The seed would show the dice to come; the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      const next = play(state, action);
      if (!next) return null;
      return { state: next, turnOver: next.over || next.turn !== 0 };
    },
    flip: flipFiveDice,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
    config: { opponent: 'computer' },
  },
};

/** Your open boxes and what the dice on show would score in each (empty before your first roll). */
export function fiveDiceOptions(state: FiveDiceState): Array<{ box: number; points: number }> {
  if (state.over || state.turn !== 0 || state.rollsLeft === FIVE_DICE_ROLLS) return [];
  const card = state.cards[0];
  return fiveDiceLegalBoxes(card, state.dice, state.fiveBonus, state.inOrder).map((box) => ({ box, points: fiveDiceBoxScore(box, state.dice, card, state.fiveBonus) + extraFor(card, state.dice, state.fiveBonus) }));
}
