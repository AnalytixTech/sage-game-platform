import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipOutcome, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const BACKGAMMON_GAME_ID = 'game_backgammon_001';

/**
 * Backgammon, the classic race-and-block game, you against the computer or a friend.
 *
 * The board is kept from your side: `board[i]` is point i + 1 (your 1-point is index 0, your
 * 24-point index 23). Positive counts are your checkers, negative the opponent's. You move from
 * high points to low and bear off from your home board (points 1 to 6); the opponent moves the
 * other way. In moves, 24 stands for the bar (where the mover's hit checkers wait) and -1 for off.
 *
 * Full rules: an opening roll of one die each decides who starts with those two numbers; doubles
 * play four times; a checker on the bar must enter before anything else moves; a lone checker
 * (a blot) is hit and sent to the bar; a point held by two or more is closed; you may bear off only
 * once all fifteen are home, with a higher die taking the highest checker when none is further
 * out; you must use both dice if you can, and the larger one if only one can be used. A win is a
 * single game, a gammon (the loser has borne off none) or a backgammon (and still has a checker on
 * the bar or in the winner's home board). There is no doubling cube in this version.
 */

export type BackgammonLevel = 'easy' | 'medium' | 'hard';

export const BACKGAMMON_CHECKERS = 15;
/** The bar, as a move's `from`. */
export const BACKGAMMON_BAR = 24;
/** Off the board, as a move's `to`. */
export const BACKGAMMON_OFF = -1;

export interface BackgammonConfig {
  level: BackgammonLevel;
  /** A gammon counts two games (and a backgammon three, with that switch on). */
  gammons: boolean;
  /** A backgammon counts three games. */
  backgammons: boolean;
  /** The Nackgammon start: two more back checkers on each side, taken from the midpoint and the 6-point. */
  nackgammon: boolean;
}

/** One checker moved with one die. `from` 24 is the bar, `to` -1 is off; `hit` when it sent a blot to the bar. */
export interface BackgammonStep {
  from: number;
  to: number;
  die: number;
  hit: boolean;
}

/** A finished turn: who, the dice and the checkers moved (empty when nothing could move). */
export interface BackgammonTurn {
  by: 0 | 1;
  dice: number[];
  steps: BackgammonStep[];
}

export interface BackgammonState {
  level: BackgammonLevel;
  gammons: boolean;
  backgammons: boolean;
  nackgammon: boolean;
  seed: string;
  /** 24 points from your side: positive yours, negative the opponent's. */
  board: number[];
  /** Checkers on the bar: [yours, theirs]. */
  bar: [number, number];
  /** Checkers borne off: [yours, theirs]. */
  off: [number, number];
  /** 0 you, 1 the opponent. */
  turn: 0 | 1;
  /** Before the opening roll, waiting for the roll, or moving checkers with `dice`. */
  phase: 'opening' | 'roll' | 'move';
  /** Dice still to play this turn. */
  dice: number[];
  /** The dice rolled this turn (both, or four for doubles), for show. */
  rolled: number[];
  /** The opening roll: [your die, theirs]. */
  opening: [number, number] | null;
  /** Steps played so far this turn. */
  steps: BackgammonStep[];
  /** The position when this turn's dice were rolled, so the turn can be taken back. */
  turnStart: { board: number[]; bar: [number, number]; off: [number, number]; hits: [number, number] } | null;
  /** Dice rolls so far, both players. */
  rolls: number;
  /** Turns finished (entries ever added to the log). */
  plies: number;
  /** Your actions. */
  moves: number;
  /** Your turns. */
  turns: number;
  /** The latest finished turns, oldest first. */
  log: BackgammonTurn[];
  /** Blots hit: [by you, by the opponent]. */
  hits: [number, number];
  over: boolean;
  outcome?: 'win' | 'loss';
  /** Games the win is worth: 1 single, 2 gammon, 3 backgammon. */
  stake?: number;
  elapsedMs: number;
}

export interface BackgammonResult {
  outcome: 'win' | 'loss';
  level: BackgammonLevel;
  stake: number;
  off: number;
  hits: number;
  turns: number;
}

export type BackgammonAction =
  | RulesAction<'ROLL', Record<string, never>>
  | RulesAction<'MOVE', { from: number; to: number; die?: number }>
  | RulesAction<'UNDO', Record<string, never>>;

const LOG_SIZE = 40;
const LEVEL_MULTIPLIER: Record<BackgammonLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
/** Your turns before the game is called off (a safety net; real games end long before). */
export const BACKGAMMON_MAX_TURNS = 300;
/** Candidate plays the hard computer looks ahead from. */
const HARD_CANDIDATES = 6;

// ---------------------------------------------------------------- Positions

/**
 * A position from the mover's side, as a flat array: 0-23 the points (mover positive), 24 the
 * mover's bar, 25 the other side's bar, 26 the mover's checkers off, 27 the other side's.
 */
export type BackgammonPosition = number[];
type Pos = BackgammonPosition;

const posKey = (p: Pos) => String.fromCharCode(...p.map((v) => v + 64));

function startBoard(nack: boolean): number[] {
  const mine: Array<[number, number]> = nack
    ? [
        [23, 2],
        [22, 2],
        [12, 4],
        [7, 3],
        [5, 4],
      ]
    : [
        [23, 2],
        [12, 5],
        [7, 3],
        [5, 5],
      ];
  const board = Array(24).fill(0);
  for (const [i, n] of mine) {
    board[i] += n;
    board[23 - i] -= n;
  }
  return board;
}

/** The state's position seen by `player` (0 you, 1 the opponent). */
function toPos(s: Pick<BackgammonState, 'board' | 'bar' | 'off'>, player: 0 | 1): Pos {
  if (player === 0) return [...s.board, s.bar[0], s.bar[1], s.off[0], s.off[1]];
  return [...s.board.map((_, i) => -s.board[23 - i]), s.bar[1], s.bar[0], s.off[1], s.off[0]];
}

function fromPos(p: Pos, player: 0 | 1): Pick<BackgammonState, 'board' | 'bar' | 'off'> {
  if (player === 0) return { board: p.slice(0, 24), bar: [p[24], p[25]], off: [p[26], p[27]] };
  return { board: p.slice(0, 24).map((_, i) => -p[23 - i]), bar: [p[25], p[24]], off: [p[27], p[26]] };
}

const flipPos = (p: Pos): Pos => [...p.slice(0, 24).map((_, i) => -p[23 - i]), p[25], p[24], p[27], p[26]];

/** A point index seen from the other side (the bar and off stay as they are). */
export const backgammonFlipPoint = (i: number) => (i === BACKGAMMON_BAR || i === BACKGAMMON_OFF ? i : 23 - i);

interface Mv {
  from: number;
  to: number;
}

/** The mover's single-checker moves with one die. */
function singleMoves(p: Pos, die: number): Mv[] {
  if (p[24] > 0) {
    const t = 24 - die;
    return p[t] >= -1 ? [{ from: 24, to: t }] : [];
  }
  let home = true;
  let highest = -1;
  for (let i = 23; i >= 0; i--) {
    if (p[i] > 0) {
      if (i >= 6) home = false;
      if (highest < 0) highest = i;
    }
  }
  const out: Mv[] = [];
  for (let i = 0; i < 24; i++) {
    if (p[i] <= 0) continue;
    const t = i - die;
    if (t >= 0) {
      if (p[t] >= -1) out.push({ from: i, to: t });
    } else if (home && (t === -1 || i === highest)) out.push({ from: i, to: -1 });
  }
  return out;
}

function applyMv(p: Pos, m: Mv): [Pos, boolean] {
  const q = p.slice();
  if (m.from === 24) q[24]--;
  else q[m.from]--;
  let hit = false;
  if (m.to < 0) q[26]++;
  else {
    if (q[m.to] === -1) {
      q[m.to] = 0;
      q[25]++;
      hit = true;
    }
    q[m.to]++;
  }
  return [q, hit];
}

const without = (dice: readonly number[], d: number) => {
  const i = dice.indexOf(d);
  return [...dice.slice(0, i), ...dice.slice(i + 1)];
};

/** Most dice the mover can use from here. */
function maxUse(p: Pos, dice: readonly number[], memo: Map<string, number>): number {
  if (!dice.length) return 0;
  const key = posKey(p) + dice.join('');
  const known = memo.get(key);
  if (known !== undefined) return known;
  let best = 0;
  const tried = new Set<number>();
  for (const d of dice) {
    if (tried.has(d)) continue;
    tried.add(d);
    const rest = without(dice, d);
    for (const m of singleMoves(p, d)) {
      const v = 1 + maxUse(applyMv(p, m)[0], rest, memo);
      if (v > best) best = v;
      if (best === dice.length) break;
    }
    if (best === dice.length) break;
  }
  memo.set(key, best);
  return best;
}

/** The single steps the mover may take now: each keeps the most dice playable, and the larger die if only one can be. */
function legalSteps(p: Pos, dice: readonly number[], memo = new Map<string, number>()): BackgammonStep[] {
  const m = maxUse(p, dice, memo);
  if (!m) return [];
  const out: BackgammonStep[] = [];
  const tried = new Set<number>();
  for (const d of dice) {
    if (tried.has(d)) continue;
    tried.add(d);
    const rest = without(dice, d);
    for (const mv of singleMoves(p, d)) {
      const [q, hit] = applyMv(p, mv);
      if (1 + maxUse(q, rest, memo) === m) out.push({ ...mv, die: d, hit });
    }
  }
  if (m === 1 && dice.length === 2 && dice[0] !== dice[1]) {
    const big = Math.max(dice[0], dice[1]);
    if (out.some((s) => s.die === big)) return out.filter((s) => s.die === big);
  }
  return out;
}

interface Play {
  pos: Pos;
  steps: BackgammonStep[];
}

/** Every distinct way to play the whole roll (one entry per resulting position). */
function allPlays(p: Pos, dice: readonly number[]): Play[] {
  const memo = new Map<string, number>();
  const m = maxUse(p, dice, memo);
  if (!m) return [{ pos: p, steps: [] }];
  const out = new Map<string, Play>();
  const seen = new Set<string>();
  const walk = (q: Pos, left: readonly number[], steps: BackgammonStep[]) => {
    if (steps.length === m) {
      const k = posKey(q);
      if (!out.has(k)) out.set(k, { pos: q, steps });
      return;
    }
    const k = posKey(q) + left.join('');
    if (seen.has(k)) return;
    seen.add(k);
    for (const s of legalSteps(q, left, memo)) walk(applyMv(q, s)[0], without(left, s.die), [...steps, s]);
  };
  walk(p, dice, []);
  return [...out.values()];
}

// ---------------------------------------------------------------- Evaluation

/** The 21 rolls: [weight out of 36, bitmask of distances a checker can travel with them]. */
const ROLLS: ReadonlyArray<readonly [number, number, number, number]> = (() => {
  const out: Array<[number, number, number, number]> = [];
  for (let a = 1; a <= 6; a++)
    for (let b = a; b <= 6; b++) {
      const dists = a === b ? [a, 2 * a, 3 * a, 4 * a] : [a, b, a + b];
      out.push([a === b ? 1 : 2, dists.reduce((mask, d) => mask | (1 << d), 0), a, b]);
    }
  return out;
})();

/** Rolls out of 36 that let the other side hit the mover's blot on index `i`. */
function shots(p: Pos, i: number): number {
  let mask = p[25] > 0 ? 1 << (i + 1) : 0;
  for (let q = 0; q < i; q++) if (p[q] < 0 && i - q <= 24) mask |= 1 << (i - q);
  if (!mask) return 0;
  let n = 0;
  for (const [w, m] of ROLLS) if (m & mask) n += w;
  return n;
}

/** Worth of holding each point, from the holder's side (home board points and the bar point most). */
const POINT_VALUE = [3, 5, 8, 10, 12, 10, 11, 6, 4, 3, 2, 2, 2, 2, 2, 2, 2, 3, 4, 6, 7, 6, 4, 3];

/**
 * How good a position is for the side that just moved (the other side rolls next), in pips:
 * the race, points held, primes, blots open to a hit and checkers on the bar.
 */
export function backgammonEvaluate(p: Pos): number {
  if (p[26] === BACKGAMMON_CHECKERS) return 10000;
  let myPip = p[24] * 25;
  let oppPip = p[25] * 25;
  let myBack = p[24] > 0 ? 24 : -1;
  let oppBack = p[25] > 0 ? -1 : 24;
  for (let i = 0; i < 24; i++) {
    const v = p[i];
    if (v > 0) {
      myPip += v * (i + 1);
      if (i > myBack) myBack = i;
    } else if (v < 0) {
      oppPip -= v * (24 - i);
      if (i < oppBack) oppBack = i;
    }
  }
  let score = oppPip - myPip;
  if (myBack < oppBack) {
    // A pure race: pips, and a little for spreading checkers over the home board.
    for (let i = 0; i < 6; i++) if (p[i] > 3) score -= (p[i] - 3) * 0.6;
    return score + (p[26] - p[27]) * 0.4;
  }
  let myHome = 0;
  let oppHome = 0;
  let run = 0;
  let oppRun = 0;
  let prime = 0;
  let oppPrime = 0;
  for (let i = 0; i < 24; i++) {
    const v = p[i];
    if (v >= 2) {
      score += POINT_VALUE[i];
      if (i < 6) myHome++;
      run++;
      if (run > prime) prime = run;
    } else run = 0;
    if (v <= -2) {
      score -= POINT_VALUE[23 - i];
      if (i > 17) oppHome++;
      oppRun++;
      if (oppRun > oppPrime) oppPrime = oppRun;
    } else oppRun = 0;
    if (v > 4) score -= (v - 4) * 0.8;
  }
  if (prime >= 3) score += (prime - 2) * (prime - 2) * 2.5;
  if (oppPrime >= 3) score -= (oppPrime - 2) * (oppPrime - 2) * 2.5;
  score += p[25] * (4 + myHome * 2.5) - p[24] * (4 + oppHome * 2.5);
  for (let i = 0; i < 24; i++) {
    if (p[i] === 1) {
      const n = shots(p, i);
      if (n) score -= (n / 36) * (24 - i + 10 + myHome);
    } else if (p[i] === -1 && i < 6) score += 1.5;
  }
  return score;
}

// ---------------------------------------------------------------- Computer player

const SLIP: Record<BackgammonLevel, number> = { easy: 10, medium: 1, hard: 0 };

/** The computer's play for `dice` from the mover's position `p`. Deterministic for a seed and ply. */
function choosePlay(p: Pos, dice: readonly number[], level: BackgammonLevel, seed: string, plies: number): Play {
  const rng = createRng(`${seed}|${plies}`).fork('backgammon-cpu');
  const plays = allPlays(p, dice);
  if (plays.length === 1) return plays[0];
  if (rng.int(10) < SLIP[level]) return plays[rng.int(plays.length)];
  const scored = plays.map((pl) => ({ pl, v: backgammonEvaluate(pl.pos) })).sort((a, b) => b.v - a.v);
  if (level !== 'hard' || scored[0].v >= 10000) return scored[0].pl;
  // Hard: for the best few plays, average the other side's best reply over all 21 rolls.
  let best = scored[0];
  let bestV = -Infinity;
  for (const c of scored.slice(0, HARD_CANDIDATES)) {
    const theirs = flipPos(c.pl.pos);
    let total = 0;
    for (const [w, , a, b] of ROLLS) {
      const replies = allPlays(theirs, a === b ? [a, a, a, a] : [b, a]);
      let top = -Infinity;
      for (const r of replies) {
        const v = backgammonEvaluate(r.pos);
        if (v > top) top = v;
      }
      total -= w * top;
    }
    const v = total / 36;
    if (v > bestV) {
      bestV = v;
      best = c;
    }
  }
  return best.pl;
}

// ---------------------------------------------------------------- Game

const rollDice = (seed: string, rolls: number): [number, number] => {
  const rng = createRng(`${seed}|${rolls}`).fork('backgammon-dice');
  return [rng.int(6) + 1, rng.int(6) + 1];
};

const diceFor = (a: number, b: number) => (a === b ? [a, a, a, a] : [Math.max(a, b), Math.min(a, b)]);

/** Flip every field that depends on whose side the state is seen from. */
export function flipBackgammon(state: BackgammonState): BackgammonState {
  const step = (s: BackgammonStep): BackgammonStep => ({ ...s, from: backgammonFlipPoint(s.from), to: backgammonFlipPoint(s.to) });
  const flipped = fromPos(toPos(state, 1), 0);
  return {
    ...state,
    ...flipped,
    turn: state.turn === 0 ? 1 : 0,
    opening: state.opening ? [state.opening[1], state.opening[0]] : null,
    steps: state.steps.map(step),
    turnStart: state.turnStart ? { ...fromPos(toPos(state.turnStart, 1), 0), hits: [state.turnStart.hits[1], state.turnStart.hits[0]] } : null,
    log: state.log.map((t) => ({ ...t, by: t.by === 0 ? 1 : 0, steps: t.steps.map(step) })),
    hits: [state.hits[1], state.hits[0]],
    outcome: flipOutcome(state.outcome),
  };
}

/** The turn passes to the opponent (from the mover's side: the mover is always 0 here). */
function endTurn(state: BackgammonState): BackgammonState {
  const entry: BackgammonTurn = { by: 0, dice: state.rolled, steps: state.steps };
  return { ...state, turn: 1, phase: 'roll', dice: [], steps: [], turnStart: null, log: [...state.log, entry].slice(-LOG_SIZE), plies: state.plies + 1 };
}

/** Roll for the mover (always side 0 here): the opening roll or a turn's dice. */
function roll(state: BackgammonState): BackgammonState {
  let rolls = state.rolls;
  if (state.phase === 'opening') {
    let [a, b] = rollDice(state.seed, rolls++);
    for (let i = 0; i < 50 && a === b; i++) [a, b] = rollDice(state.seed, rolls++);
    if (a === b) [a, b] = [a, a === 6 ? 1 : a + 1];
    const dice = diceFor(a, b);
    const next: BackgammonState = { ...state, rolls, opening: [a, b], rolled: dice, dice, phase: 'move', steps: [] };
    // The higher die starts, playing both numbers.
    if (a > b) return { ...next, turnStart: { board: state.board, bar: state.bar, off: state.off, hits: state.hits } };
    const theirs = flipBackgammon({ ...next, turn: 1 });
    return flipBackgammon({ ...theirs, turnStart: { board: theirs.board, bar: theirs.bar, off: theirs.off, hits: theirs.hits } });
  }
  const [a, b] = rollDice(state.seed, rolls++);
  const dice = diceFor(a, b);
  const next: BackgammonState = { ...state, rolls, rolled: dice, dice, phase: 'move', steps: [], turnStart: { board: state.board, bar: state.bar, off: state.off, hits: state.hits } };
  if (!legalSteps(toPos(next, 0), dice).length) return endTurn(next);
  return next;
}

/** Apply one step for the mover (side 0 here); ends the turn when nothing more can be played. */
function step(state: BackgammonState, s: BackgammonStep): BackgammonState {
  const [q] = applyMv(toPos(state, 0), s);
  const dice = without(state.dice, s.die);
  let next: BackgammonState = { ...state, ...fromPos(q, 0), dice, steps: [...state.steps, s], hits: s.hit ? [state.hits[0] + 1, state.hits[1]] : state.hits };
  if (q[26] === BACKGAMMON_CHECKERS) {
    let stake = 1;
    if (state.gammons && q[27] === 0) {
      stake = 2;
      let trapped = q[25] > 0;
      for (let i = 0; i < 6; i++) if (q[i] < 0) trapped = true;
      if (state.backgammons && trapped) stake = 3;
    }
    next = endTurn(next);
    return { ...next, turn: 0, phase: 'roll', over: true, outcome: 'win', stake };
  }
  if (!dice.length || !legalSteps(q, dice).length) next = endTurn(next);
  return next;
}

/** Your legal steps now (empty unless you are moving). */
export function backgammonLegalSteps(state: BackgammonState): BackgammonStep[] {
  if (state.over || state.turn !== 0 || state.phase !== 'move') return [];
  return legalSteps(toPos(state, 0), state.dice);
}

/** Every way to play the roll on show, for side 0 (tests and hints). */
export function backgammonPlays(state: BackgammonState): BackgammonStep[][] {
  if (state.phase !== 'move' || state.turn !== 0) return [];
  return allPlays(toPos(state, 0), state.dice).map((p) => p.steps);
}

/** The play the computer would choose for you at `level` (side 0, while moving): for hints and tests. */
export function backgammonSuggest(state: BackgammonState, level: BackgammonLevel = state.level): BackgammonStep[] {
  if (state.phase !== 'move' || state.turn !== 0 || state.over) return [];
  return choosePlay(toPos(state, 0), state.dice, level, `${state.seed}~you`, state.plies).steps;
}

/** Pip counts: [yours, theirs]. */
export function backgammonPips(state: Pick<BackgammonState, 'board' | 'bar'>): [number, number] {
  let mine = state.bar[0] * 25;
  let theirs = state.bar[1] * 25;
  state.board.forEach((v, i) => {
    if (v > 0) mine += v * (i + 1);
    else if (v < 0) theirs -= v * (24 - i);
  });
  return [mine, theirs];
}

/**
 * One step applied to a board seen from your side, by either player (`by` 1 moves the other way;
 * its `from` 24 is its own bar and `to` -1 its own tray). Used to replay logged turns.
 */
export function applyBackgammonStep(s: Pick<BackgammonState, 'board' | 'bar' | 'off'>, by: 0 | 1, st: BackgammonStep): Pick<BackgammonState, 'board' | 'bar' | 'off'> {
  const [q] = applyMv(by === 0 ? toPos(s, 0) : toPos(s, 1), by === 0 ? st : { from: backgammonFlipPoint(st.from), to: backgammonFlipPoint(st.to) });
  return fromPos(q, by);
}

/** The human's action for side 0 (the state is oriented to the player to move). Null when illegal. */
function play(state: BackgammonState, action: BackgammonAction): BackgammonState | null {
  if (state.over || state.turn !== 0) return null;
  const moved = { ...state, moves: state.moves + 1 };
  if (action.type === 'ROLL') {
    if (state.phase === 'move') return null;
    return roll(moved);
  }
  if (action.type === 'UNDO') {
    if (state.phase !== 'move' || !state.steps.length || !state.turnStart) return null;
    const t = state.turnStart;
    return { ...moved, board: t.board, bar: t.bar, off: t.off, hits: t.hits, dice: state.rolled.slice(), steps: [] };
  }
  if (state.phase !== 'move') return null;
  const { from, to, die } = action.payload;
  const options = legalSteps(toPos(state, 0), state.dice).filter((s) => s.from === from && s.to === to && (die === undefined || s.die === die));
  if (!options.length) return null;
  // With two dice that both bear the same checker off, the smaller one is used.
  const chosen = options.reduce((a, b) => (b.die < a.die ? b : a));
  return step(moved, chosen);
}

/** The computer (side 1) plays its whole turn; the state comes back from your side. */
function computerTurn(state: BackgammonState): BackgammonState {
  let s = flipBackgammon(state);
  if (s.phase !== 'move') s = roll(s);
  if (s.turn === 0 && s.phase === 'move') {
    const chosen = choosePlay(toPos(s, 0), s.dice, s.level, s.seed, s.plies);
    for (const st of chosen.steps) {
      s = step(s, st);
      if (s.over || s.turn !== 0) break;
    }
  }
  s = flipBackgammon(s);
  if (s.over) return { ...s, turn: 0 };
  const turns = s.turns + 1;
  if (turns > BACKGAMMON_MAX_TURNS) return { ...s, turns, over: true, outcome: 'loss', stake: 1 };
  return { ...s, turns };
}

const intIn = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null);

export const backgammonRules: GameRules<BackgammonConfig, BackgammonState, BackgammonAction, BackgammonResult> = {
  gameId: BACKGAMMON_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('gammons', 'Gammons count double'), ruleSwitch('backgammons', 'Backgammons count triple'), ruleSwitch('nackgammon', 'Nackgammon start', false)],
  // The device holds the seed, so it could see the dice to come.
  soloRanked: false,

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      gammons: readBool(config, 'gammons', true),
      backgammons: readBool(config, 'backgammons', true),
      nackgammon: readBool(config, 'nackgammon', false),
    };
  },

  init(seed, config) {
    return {
      level: config.level,
      gammons: config.gammons,
      backgammons: config.backgammons,
      nackgammon: config.nackgammon,
      seed,
      board: startBoard(config.nackgammon),
      bar: [0, 0],
      off: [0, 0],
      turn: 0,
      phase: 'opening',
      dice: [],
      rolled: [],
      opening: null,
      steps: [],
      turnStart: null,
      rolls: 0,
      plies: 0,
      moves: 0,
      turns: 1,
      log: [],
      hits: [0, 0],
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if (type === 'ROLL' || type === 'UNDO') return { type, payload: {} as Record<string, never> };
    if (type !== 'MOVE' || !isRecord(payload)) return null;
    const from = intIn(payload.from, 0, 24);
    const to = intIn(payload.to, -1, 23);
    if (from === null || to === null) return null;
    if (payload.die === undefined) return { type: 'MOVE', payload: { from, to } };
    const die = intIn(payload.die, 1, 6);
    return die === null ? null : { type: 'MOVE', payload: { from, to, die } };
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    const next = play(state, action);
    if (!next) return state;
    if (next.over || next.turn === 0) return next;
    // The computer answers straight away, inside the same deterministic step.
    return computerTurn(next);
  },

  isOver: (state) => state.over,

  score(state) {
    const stake = state.stake ?? 1;
    const base = state.outcome === 'win' ? 500 * stake + Math.max(0, 300 - 6 * state.turns) : 20 * state.off[0];
    return Math.round((base + 10 * state.hits[0]) * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, Math.max(0, (167 - backgammonPips(state)[0]) / 167))),

  achievements: [
    { id: 'backgammon_first_win', name: 'All borne off', description: 'Win a game of Backgammon', earned: (r) => r.outcome === 'win' },
    { id: 'backgammon_gammon', name: 'Double game', description: 'Win a gammon or better', earned: (r) => r.outcome === 'win' && r.stake >= 2 },
    { id: 'backgammon_hard', name: 'Board master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'backgammon_hitter', name: 'Blot hunter', description: 'Hit six blots in one game', earned: (r) => r.hits >= 6 },
  ],

  result: (state) => ({ outcome: state.outcome ?? 'loss', level: state.level, stake: state.stake ?? 1, off: state.off[0], hits: state.hits[0], turns: state.turns }),

  limits: { maxActions: 8 * BACKGAMMON_MAX_TURNS, maxDurationMs: () => 90 * 60 * 1000, minActionIntervalMs: 120, allowPause: true },
  race: { ranking: 'score_then_time' },

  // The seed would show the dice to come; the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      const next = play(state, action);
      if (!next) return null;
      return { state: next, turnOver: next.over || next.turn !== 0 };
    },
    flip: flipBackgammon,
    outcome: (state) => (state.over ? state.outcome ?? 'loss' : null),
  },
};
