import { GameRules, RulesAction, RulesOption } from '@sagegames/types';
import { asConfigRecord, createRng, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, Rng, ruleSwitch } from '@sagegames/engine';

export const DOMINOES_GAME_ID = 'game_dominoes_001';

/**
 * Dominoes with a double-six set, you against the computer (or a friend).
 *
 * Each player is dealt seven tiles. Tiles are played in one line, each one matching the number at
 * the end it joins. In the draw game a player who can't play draws from the boneyard until they
 * can; in the block game they pass. A hand ends when someone plays their last tile, or when
 * neither side can play (the line is blocked): the winner scores the pips left in the other
 * hand (after a block, the lighter hand wins). With "All fives" scoring, a play that makes the
 * open ends add up to a multiple of five scores that sum at once, and a hand's winner scores the
 * other hand rounded to the nearest five. A game is one hand, or hands until someone reaches the
 * target.
 *
 * The computer always replies inside the same deterministic step as your move.
 */

export type DominoesLevel = 'easy' | 'medium' | 'hard';
export type DominoEnd = 'left' | 'right';
export type DominoSeat = 0 | 1;

/** The 28 tiles of a double-six set, as [low, high]. A tile is its index in this list. */
export const DOMINO_TILES: ReadonlyArray<readonly [number, number]> = (() => {
  const out: Array<readonly [number, number]> = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) out.push([a, b] as const);
  return out;
})();
export const DOMINO_COUNT = DOMINO_TILES.length;
export const DOMINO_HAND = 7;

export const isDouble = (t: number) => DOMINO_TILES[t][0] === DOMINO_TILES[t][1];
export const tilePips = (t: number) => DOMINO_TILES[t][0] + DOMINO_TILES[t][1];
export const handPips = (hand: readonly number[]) => hand.reduce((n, t) => n + (t >= 0 ? tilePips(t) : 0), 0);

/** One tile on the table: `a` faces the left end of the line and `b` the right. */
export interface PlacedDomino {
  t: number;
  a: number;
  b: number;
}

export interface DominoesConfig {
  level: DominoesLevel;
  /** Draw from the boneyard when you can't play (the draw game); off is the block game. */
  draw: boolean;
  /** "All fives" scoring: open ends adding up to a multiple of five score at once. */
  allFives: boolean;
  /** Points to win the game; 0 plays one hand. */
  target: number;
  /** You lead the first hand with any tile (Play a friend); otherwise the highest double leads. */
  youLead: boolean;
}

export type DominoLogKind = 'play' | 'draw' | 'pass' | 'score' | 'domino' | 'block' | 'deal';

/** One thing that happened, for the views. Player 0 is you. */
export interface DominoLogEntry {
  /** Running number, so views can tell which entries are new. */
  n: number;
  by: DominoSeat;
  kind: DominoLogKind;
  /** The tile played or drawn (-1 when the other player drew it and the view hides it). */
  tile?: number;
  end?: DominoEnd;
  points?: number;
}

/** How the last hand ended, kept until the next hand is dealt. */
export interface DominoHandResult {
  /** 0 you, 1 the computer, null for a tied block. */
  winner: DominoSeat | null;
  points: number;
  reason: 'domino' | 'block' | 'target';
  /** Both hands as they ended, shown face up. */
  hands: [number[], number[]];
  line: PlacedDomino[];
}

export interface DominoesState {
  level: DominoesLevel;
  draw: boolean;
  allFives: boolean;
  target: number;
  seed: string;
  /** Hand number, from 1. */
  hand: number;
  /** hands[0] is yours (sorted), hands[1] the computer's (hidden in views). */
  hands: [number[], number[]];
  /** Tiles left to draw, taken from the end (hidden in views). */
  boneyard: number[];
  line: PlacedDomino[];
  /** A tile that must open the hand (the highest double, first hand only). */
  opening: number | null;
  /** Whose turn: 0 between your moves unless the game is over. */
  turn: DominoSeat;
  /** 'play' during a hand; 'handOver' until the next hand is dealt (NEXT). */
  phase: 'play' | 'handOver';
  /** Points in the game: [you, computer]. */
  scores: [number, number];
  /** Consecutive passes; two end the hand as blocked. */
  passes: number;
  /** Numbers each player is known to lack (they passed or drew on them). Public. */
  lacks: [number[], number[]];
  /** Who led the current hand. */
  leader: DominoSeat;
  /** Who leads the next hand (the last hand's winner). */
  nextLeader: DominoSeat;
  lastHand: DominoHandResult | null;
  /** Hands won: [you, computer]. */
  handsWon: [number, number];
  /** Best single "All fives" score: [you, computer]. */
  best: [number, number];
  /** Your actions. */
  moves: number;
  /** Plays, draws and passes by either player. */
  plies: number;
  log: DominoLogEntry[];
  logCount: number;
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  elapsedMs: number;
}

export interface DominoesResult {
  outcome: 'win' | 'loss' | 'draw';
  points: number;
  opponentPoints: number;
  handsWon: number;
  hands: number;
  bestPlay: number;
  allFives: boolean;
  level: DominoesLevel;
}

export type DominoesAction =
  | RulesAction<'PLAY', { tile: number; end: DominoEnd }>
  | RulesAction<'DRAW', Record<string, never>>
  | RulesAction<'PASS', Record<string, never>>
  | RulesAction<'NEXT', Record<string, never>>;

export const DOMINO_TARGETS = [0, 50, 100, 150] as const;
const TARGET_OPTION: RulesOption = {
  key: 'target',
  label: 'Play to',
  choices: [
    { value: 100, label: '100 points' },
    { value: 0, label: 'One hand' },
    { value: 50, label: '50 points' },
    { value: 150, label: '150 points' },
  ],
};
const LOG_SIZE = 24;
/** Hands before a long game is settled on points. */
export const DOMINO_MAX_HANDS = 25;
const LEVEL_MULTIPLIER: Record<DominoesLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const WIN_BONUS = 500;
const DRAW_BONUS = 150;
/** Imagined deals of the hidden tiles the hard computer tries each play in. */
const HARD_WORLDS = 120;

// ---------------------------------------------------------------- Lines and plays

/** The open numbers at the left and right of the line (null when it is empty). */
export function lineEnds(line: readonly PlacedDomino[]): [number, number] | null {
  if (!line.length) return null;
  return [line[0].a, line[line.length - 1].b];
}

/** The ends a tile can join: both when the line is empty or both ends match. */
export function fitsEnds(line: readonly PlacedDomino[], t: number): DominoEnd[] {
  const ends = lineEnds(line);
  const [x, y] = DOMINO_TILES[t];
  if (!ends) return ['left', 'right'];
  const out: DominoEnd[] = [];
  if (x === ends[0] || y === ends[0]) out.push('left');
  if (x === ends[1] || y === ends[1]) out.push('right');
  return out;
}

export function placeTile(line: readonly PlacedDomino[], t: number, end: DominoEnd): PlacedDomino[] {
  const [x, y] = DOMINO_TILES[t];
  if (!line.length) return [{ t, a: x, b: y }];
  if (end === 'left') {
    const open = line[0].a;
    return [{ t, a: x === open ? y : x, b: open }, ...line];
  }
  const open = line[line.length - 1].b;
  return [...line, { t, a: open, b: x === open ? y : x }];
}

/** The "All fives" count of the open ends: a double at an end counts both halves. */
export function endCount(line: readonly PlacedDomino[]): number {
  if (!line.length) return 0;
  if (line.length === 1) return line[0].a + line[0].b;
  const first = line[0];
  const last = line[line.length - 1];
  return (first.a === first.b ? 2 * first.a : first.a) + (last.a === last.b ? 2 * last.b : last.b);
}

/** Points a play scores in "All fives": the end count when it is a multiple of five. */
export function fivesPoints(line: readonly PlacedDomino[]): number {
  const n = endCount(line);
  return n > 0 && n % 5 === 0 ? n : 0;
}

export interface DominoPlay {
  tile: number;
  end: DominoEnd;
}

/** Every play from a hand on this line; a tile that fits both ends the same way is listed once. */
export function playsFor(hand: readonly number[], line: readonly PlacedDomino[], opening: number | null = null): DominoPlay[] {
  if (!line.length) {
    if (opening !== null) return hand.includes(opening) ? [{ tile: opening, end: 'right' }] : [];
    return hand.filter((t) => t >= 0).map((tile) => ({ tile, end: 'right' as const }));
  }
  const ends = lineEnds(line)!;
  const out: DominoPlay[] = [];
  for (const tile of hand) {
    if (tile < 0) continue;
    const fit = fitsEnds(line, tile);
    if (fit.length === 2 && ends[0] === ends[1]) out.push({ tile, end: 'left' });
    else for (const end of fit) out.push({ tile, end });
  }
  return out;
}

const roundToFive = (n: number) => Math.round(n / 5) * 5;
const sortHand = (hand: number[]) => hand.sort((p, q) => p - q);
const other = (p: DominoSeat): DominoSeat => (p === 0 ? 1 : 0);

// ---------------------------------------------------------------- Dealing

function deal(seed: string, hand: number): { hands: [number[], number[]]; boneyard: number[] } {
  const tiles = createRng(seed).fork(`dominoes-deal-${hand}`).shuffle(DOMINO_TILES.map((_, i) => i));
  return { hands: [sortHand(tiles.slice(0, DOMINO_HAND)), sortHand(tiles.slice(DOMINO_HAND, DOMINO_HAND * 2))], boneyard: tiles.slice(DOMINO_HAND * 2) };
}

/** The first hand's opener: whoever holds the highest double leads it, else the heaviest tile. */
export function dominoOpener(hands: readonly [readonly number[], readonly number[]]): { player: DominoSeat; tile: number } {
  let best: { player: DominoSeat; tile: number; rank: number } | null = null;
  for (const player of [0, 1] as const) {
    for (const t of hands[player]) {
      const rank = isDouble(t) ? 1000 + DOMINO_TILES[t][0] : tilePips(t) * 10 + DOMINO_TILES[t][1];
      if (!best || rank > best.rank) best = { player, tile: t, rank };
    }
  }
  return { player: best!.player, tile: best!.tile };
}

// ---------------------------------------------------------------- Moving

function pushLog(state: DominoesState, entry: Omit<DominoLogEntry, 'n'>): DominoesState {
  const n = state.logCount + 1;
  return { ...state, log: [...state.log, { ...entry, n }].slice(-LOG_SIZE), logCount: n };
}

function addPoints(state: DominoesState, p: DominoSeat, points: number): DominoesState {
  if (points <= 0) return state;
  const scores: [number, number] = [state.scores[0], state.scores[1]];
  scores[p] += points;
  return { ...state, scores };
}

const leaderOutcome = (scores: readonly number[]): 'win' | 'loss' | 'draw' => (scores[0] > scores[1] ? 'win' : scores[0] < scores[1] ? 'loss' : 'draw');

function endHand(state: DominoesState, winner: DominoSeat | null, reason: 'domino' | 'block'): DominoesState {
  let points = 0;
  if (winner !== null) {
    const pips = handPips(state.hands[other(winner)]);
    points = state.allFives ? roundToFive(pips) : pips;
  }
  let next: DominoesState = pushLog(state, { by: winner ?? state.turn, kind: reason, points });
  if (winner !== null) {
    next = addPoints(next, winner, points);
    const handsWon: [number, number] = [next.handsWon[0], next.handsWon[1]];
    handsWon[winner] += 1;
    next = { ...next, handsWon };
  }
  next = {
    ...next,
    phase: 'handOver',
    passes: 0,
    lastHand: { winner, points, reason, hands: [state.hands[0].slice(), state.hands[1].slice()], line: state.line.slice() },
    // The hand's winner leads the next one; after a tied block the other player leads.
    nextLeader: winner ?? other(state.leader),
    turn: winner ?? other(state.leader),
  };
  if (state.target <= 0) return { ...next, over: true, outcome: winner === 0 ? 'win' : winner === 1 ? 'loss' : 'draw' };
  const reached = next.scores[0] >= state.target || next.scores[1] >= state.target;
  if (reached || next.hand >= DOMINO_MAX_HANDS) return { ...next, over: true, outcome: leaderOutcome(next.scores) };
  return next;
}

function play(state: DominoesState, p: DominoSeat, tile: number, end: DominoEnd): DominoesState {
  const hands: [number[], number[]] = [state.hands[0].slice(), state.hands[1].slice()];
  hands[p].splice(hands[p].indexOf(tile), 1);
  const line = placeTile(state.line, tile, end);
  let next: DominoesState = pushLog({ ...state, hands, line, opening: null, passes: 0, plies: state.plies + 1 }, { by: p, kind: 'play', tile, end });
  if (state.allFives) {
    const points = fivesPoints(line);
    if (points > 0) {
      next = pushLog(addPoints(next, p, points), { by: p, kind: 'score', points });
      if (points > next.best[p]) next = { ...next, best: p === 0 ? [points, next.best[1]] : [next.best[0], points] };
      // In a game to a target, reaching it ends the game at once.
      if (state.target > 0 && next.scores[p] >= state.target) {
        return { ...next, over: true, phase: 'handOver', outcome: leaderOutcome(next.scores), lastHand: { winner: p, points: 0, reason: 'target', hands: [hands[0].slice(), hands[1].slice()], line } };
      }
    }
  }
  if (hands[p].length === 0) return endHand(next, p, 'domino');
  return { ...next, turn: other(p) };
}

function learnLacks(state: DominoesState, p: DominoSeat): [number[], number[]] {
  const ends = lineEnds(state.line);
  if (!ends) return state.lacks;
  const lacks: [number[], number[]] = [state.lacks[0].slice(), state.lacks[1].slice()];
  for (const e of ends) if (!lacks[p].includes(e)) lacks[p].push(e);
  lacks[p].sort((x, y) => x - y);
  return lacks;
}

function drawTile(state: DominoesState, p: DominoSeat): DominoesState {
  const boneyard = state.boneyard.slice();
  const tile = boneyard.pop()!;
  const hands: [number[], number[]] = [state.hands[0].slice(), state.hands[1].slice()];
  hands[p] = sortHand([...hands[p], tile]);
  return pushLog({ ...state, hands, boneyard, lacks: learnLacks(state, p), plies: state.plies + 1 }, { by: p, kind: 'draw', tile });
}

function pass(state: DominoesState, p: DominoSeat): DominoesState {
  const next = pushLog({ ...state, passes: state.passes + 1, lacks: learnLacks(state, p), plies: state.plies + 1 }, { by: p, kind: 'pass' });
  if (next.passes >= 2) {
    const a = handPips(next.hands[0]);
    const b = handPips(next.hands[1]);
    return endHand(next, a < b ? 0 : b < a ? 1 : null, 'block');
  }
  return { ...next, turn: other(p) };
}

function dealHand(state: DominoesState, leader: DominoSeat): DominoesState {
  const hand = state.hand + 1;
  const { hands, boneyard } = deal(state.seed, hand);
  return pushLog({ ...state, hand, hands, boneyard, line: [], opening: null, phase: 'play', passes: 0, lacks: [[], []], leader, turn: leader, lastHand: null }, { by: leader, kind: 'deal' });
}

const canDraw = (state: DominoesState) => state.draw && state.boneyard.length > 0;

/** What player `p` may do now: plays, or a draw, or a pass (and NEXT between hands). */
export function dominoOptions(state: DominoesState, p: DominoSeat): { plays: DominoPlay[]; draw: boolean; pass: boolean; next: boolean } {
  if (state.over || state.turn !== p) return { plays: [], draw: false, pass: false, next: false };
  if (state.phase === 'handOver') return { plays: [], draw: false, pass: false, next: true };
  const plays = playsFor(state.hands[p], state.line, state.opening);
  return { plays, draw: !plays.length && canDraw(state), pass: !plays.length && !canDraw(state), next: false };
}

/** Your possible plays now (empty when it isn't your turn). */
export const dominoPlayerPlays = (state: DominoesState): DominoPlay[] => dominoOptions(state, 0).plays;

/** The ends your tile may go on now (empty when it can't be played). */
export function dominoEndsFor(state: DominoesState, tile: number): DominoEnd[] {
  if (!dominoOptions(state, 0).plays.some((m) => m.tile === tile)) return [];
  if (!state.line.length) return ['right'];
  const ends = lineEnds(state.line)!;
  const fit = fitsEnds(state.line, tile);
  return fit.length === 2 && ends[0] === ends[1] ? ['left'] : fit;
}

/** Apply one action for player `p`; null when it isn't legal. */
function act(state: DominoesState, p: DominoSeat, action: DominoesAction): DominoesState | null {
  const opts = dominoOptions(state, p);
  if (action.type === 'NEXT') return opts.next ? dealHand(state, state.nextLeader) : null;
  if (action.type === 'DRAW') return opts.draw ? drawTile(state, p) : null;
  if (action.type === 'PASS') return opts.pass ? pass(state, p) : null;
  const { tile, end } = action.payload as { tile: number; end: DominoEnd };
  if (!opts.plays.some((m) => m.tile === tile)) return null;
  if (state.line.length && !fitsEnds(state.line, tile).includes(end)) return null;
  return play(state, p, tile, end);
}

// ---------------------------------------------------------------- Computer player

interface Sim {
  hands: [number[], number[]];
  boneyard: number[];
  line: PlacedDomino[];
  turn: DominoSeat;
  passes: number;
  /** Points scored in the hand so far: [you, computer]. */
  points: [number, number];
}

/** A play's heuristic value for the player making it (medium, and both sides in play-outs). */
function greedyValue(hand: readonly number[], lineNow: readonly PlacedDomino[], m: DominoPlay, allFives: boolean): number {
  const line = placeTile(lineNow, m.tile, m.end);
  let v = tilePips(m.tile) * 2 + (isDouble(m.tile) ? 6 : 0);
  if (allFives) v += fivesPoints(line) * 4;
  // Keep numbers you still hold open at the ends, so you can follow on.
  const ends = lineEnds(line)!;
  for (const e of ends) if (hand.some((t) => t !== m.tile && (DOMINO_TILES[t][0] === e || DOMINO_TILES[t][1] === e))) v += 3;
  return v;
}

function greedyPlay(hand: readonly number[], line: readonly PlacedDomino[], plays: DominoPlay[], allFives: boolean): DominoPlay {
  let best = plays[0];
  let bestV = -Infinity;
  for (const m of plays) {
    const v = greedyValue(hand, line, m, allFives);
    if (v > bestV) {
      bestV = v;
      best = m;
    }
  }
  return best;
}

/** Play a hand out with the greedy player on both sides; returns seat 1's net points. */
function playOut(sim: Sim, draw: boolean, allFives: boolean): number {
  for (let guard = 0; guard < 80; guard++) {
    const p = sim.turn;
    const plays = playsFor(sim.hands[p], sim.line);
    if (!plays.length) {
      if (draw && sim.boneyard.length) {
        sim.hands[p].push(sim.boneyard.pop()!);
        continue;
      }
      sim.passes += 1;
      if (sim.passes >= 2) {
        const a = handPips(sim.hands[0]);
        const b = handPips(sim.hands[1]);
        if (a < b) sim.points[0] += allFives ? roundToFive(b) : b;
        else if (b < a) sim.points[1] += allFives ? roundToFive(a) : a;
        break;
      }
      sim.turn = other(p);
      continue;
    }
    const m = greedyPlay(sim.hands[p], sim.line, plays, allFives);
    sim.hands[p].splice(sim.hands[p].indexOf(m.tile), 1);
    sim.line = placeTile(sim.line, m.tile, m.end);
    sim.passes = 0;
    if (allFives) sim.points[p] += fivesPoints(sim.line);
    if (!sim.hands[p].length) {
      const pips = handPips(sim.hands[other(p)]);
      sim.points[p] += allFives ? roundToFive(pips) : pips;
      break;
    }
    sim.turn = other(p);
  }
  return sim.points[1] - sim.points[0];
}

/** A guess at the other player's hand and the boneyard, consistent with what is known. */
function imagine(state: DominoesState, me: DominoSeat, rng: Rng): { theirs: number[]; boneyard: number[] } {
  const them = other(me);
  const seen = new Set<number>([...state.hands[me], ...state.line.map((d) => d.t)]);
  const unknown = rng.shuffle(DOMINO_TILES.map((_, i) => i).filter((t) => !seen.has(t)));
  const need = state.hands[them].length;
  const lacks = state.lacks[them];
  const fits = (t: number) => !lacks.includes(DOMINO_TILES[t][0]) && !lacks.includes(DOMINO_TILES[t][1]);
  const theirs: number[] = [];
  const rest: number[] = [];
  for (const t of unknown) (theirs.length < need && fits(t) ? theirs : rest).push(t);
  while (theirs.length < need && rest.length) theirs.push(rest.shift()!);
  return { theirs, boneyard: rest };
}

/** The computer's choice among player `p`'s plays. Deterministic for a seed and ply. */
export function chooseDominoPlay(state: DominoesState, p: DominoSeat = 1): DominoPlay {
  const plays = playsFor(state.hands[p], state.line, state.opening);
  if (plays.length <= 1) return plays[0];
  const rng = createRng(`${state.seed}|${state.plies}`).fork('dominoes-cpu');
  const hand = state.hands[p];
  if (state.level === 'easy') return rng.int(10) < 7 ? rng.pick(plays) : greedyPlay(hand, state.line, plays, state.allFives);
  if (state.level === 'medium') return rng.int(10) < 1 ? rng.pick(plays) : greedyPlay(hand, state.line, plays, state.allFives);
  // Hard: try each play in imagined deals of the hidden tiles and keep the best on average.
  const totals = plays.map(() => 0);
  for (let w = 0; w < HARD_WORLDS; w++) {
    const { theirs, boneyard } = imagine(state, p, rng);
    plays.forEach((m, i) => {
      const hands: [number[], number[]] = p === 1 ? [theirs.slice(), hand.slice()] : [hand.slice(), theirs.slice()];
      hands[p].splice(hands[p].indexOf(m.tile), 1);
      const line = placeTile(state.line, m.tile, m.end);
      const points: [number, number] = [0, 0];
      if (state.allFives) points[p] += fivesPoints(line);
      let net: number;
      if (!hands[p].length) {
        const pips = handPips(hands[other(p)]);
        points[p] += state.allFives ? roundToFive(pips) : pips;
        net = points[1] - points[0];
      } else {
        net = playOut({ hands, boneyard: boneyard.slice(), line, turn: other(p), passes: 0, points }, state.draw, state.allFives);
      }
      totals[i] += p === 1 ? net : -net;
    });
  }
  let best = 0;
  for (let i = 1; i < plays.length; i++) if (totals[i] > totals[best]) best = i;
  return plays[best];
}

/** The computer's turns until it is your turn again (or the game ends). */
function cpuTurns(state: DominoesState): DominoesState {
  let s = state;
  for (let guard = 0; guard < 60 && !s.over && s.turn === 1; guard++) {
    const opts = dominoOptions(s, 1);
    // Between hands you look at the result and deal the next hand in, whoever leads it.
    if (opts.next) s = { ...s, turn: 0 };
    else if (opts.plays.length) {
      const m = chooseDominoPlay(s, 1);
      s = play(s, 1, m.tile, m.end);
    } else if (opts.draw) s = drawTile(s, 1);
    else s = pass(s, 1);
  }
  return s;
}

// ---------------------------------------------------------------- Game

function parseTarget(config: Record<string, unknown>): number {
  const v = config.target;
  if (v === undefined) return 100;
  if (typeof v !== 'number' || !(DOMINO_TARGETS as readonly number[]).includes(v)) throw new Error('target must be 0, 50, 100 or 150');
  return v;
}

export const dominoesRules: GameRules<DominoesConfig, DominoesState, DominoesAction, DominoesResult> = {
  gameId: DOMINOES_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, TARGET_OPTION, ruleSwitch('draw', 'Draw from the boneyard'), ruleSwitch('allFives', 'All fives scoring', false)],
  // The device holds the computer's tiles and the boneyard in solo play.
  soloRanked: false,

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      draw: readBool(config, 'draw', true),
      allFives: readBool(config, 'allFives', false),
      target: parseTarget(config),
      youLead: readBool(config, 'youLead', false),
    };
  },

  init(seed, config) {
    const { hands, boneyard } = deal(seed, 1);
    const first = config.youLead ? { player: 0 as DominoSeat, tile: null } : dominoOpener(hands);
    const state: DominoesState = {
      level: config.level,
      draw: config.draw,
      allFives: config.allFives,
      target: config.target,
      seed,
      hand: 1,
      hands,
      boneyard,
      line: [],
      opening: first.tile,
      turn: first.player,
      phase: 'play',
      scores: [0, 0],
      passes: 0,
      lacks: [[], []],
      leader: first.player,
      nextLeader: first.player,
      lastHand: null,
      handsWon: [0, 0],
      best: [0, 0],
      moves: 0,
      plies: 0,
      log: [],
      logCount: 0,
      over: false,
      elapsedMs: 0,
    };
    // When the computer holds the highest double it opens before your first move.
    return cpuTurns(state);
  },

  parseAction(type, payload): DominoesAction | null {
    if (type === 'DRAW' || type === 'PASS' || type === 'NEXT') return { type, payload: {} as Record<string, never> };
    if (type !== 'PLAY' || !isRecord(payload) || !isNonNegativeInt(payload.tile) || payload.tile >= DOMINO_COUNT) return null;
    if (payload.end !== 'left' && payload.end !== 'right') return null;
    return { type: 'PLAY', payload: { tile: payload.tile, end: payload.end } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    const next = act(state, 0, action);
    if (!next) return state;
    return cpuTurns({ ...next, moves: state.moves + 1 });
  },

  isOver: (state) => state.over,

  score: (state) => {
    if (!state.over) return 0;
    const bonus = state.outcome === 'win' ? WIN_BONUS : state.outcome === 'draw' ? DRAW_BONUS : 0;
    return Math.round((bonus + state.scores[0] * 3) * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => {
    if (state.over) return 1;
    if (state.target <= 0) return Math.min(0.95, state.line.length / 20);
    return Math.min(0.95, Math.max(state.scores[0], state.scores[1]) / state.target);
  },

  achievements: [
    { id: 'dominoes_first_win', name: 'Bones rattled', description: 'Win a game of dominoes', earned: (r) => r.outcome === 'win' },
    { id: 'dominoes_hard_win', name: 'Table master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'dominoes_big_count', name: 'High five', description: 'Score 20 or more with one tile in All fives', earned: (r) => r.allFives && r.bestPlay >= 20 },
    { id: 'dominoes_shutout', name: 'Clean sheet', description: 'Win a game of several hands without the other side scoring', earned: (r) => r.outcome === 'win' && r.hands > 1 && r.opponentPoints === 0 },
  ],

  result: (state) => ({
    outcome: state.outcome ?? 'draw',
    points: state.scores[0],
    opponentPoints: state.scores[1],
    handsWon: state.handsWon[0],
    hands: state.hand,
    bestPlay: state.best[0],
    allFives: state.allFives,
    level: state.level,
  }),

  limits: {
    maxActions: 800,
    maxDurationMs: () => 60 * 60 * 1000,
    minActionIntervalMs: 200,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  view: hideDominoes,

  versus: {
    config: { youLead: true },
    ply(state, action) {
      const next = act(state, 0, action);
      if (!next) return null;
      const moved = { ...next, moves: state.moves + 1 };
      return { state: moved, turnOver: moved.over || moved.turn !== 0 };
    },
    flip: flipDominoes,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** What you may see: the other hand and the boneyard face down, and no seed or clock. */
export function hideDominoes(state: DominoesState): DominoesState {
  return {
    ...state,
    seed: '',
    elapsedMs: 0,
    hands: [state.hands[0].slice(), state.hands[1].map(() => -1)],
    boneyard: state.boneyard.map(() => -1),
    log: state.log.map((e) => (e.kind === 'draw' && e.by === 1 ? { ...e, tile: -1 } : e)),
  };
}

/** The game from the other player's side. */
export function flipDominoes(state: DominoesState): DominoesState {
  const swap = <T>(pair: readonly [T, T]): [T, T] => [pair[1], pair[0]];
  return {
    ...state,
    hands: swap(state.hands),
    scores: swap(state.scores),
    lacks: swap(state.lacks),
    handsWon: swap(state.handsWon),
    best: swap(state.best),
    turn: other(state.turn),
    leader: other(state.leader),
    nextLeader: other(state.nextLeader),
    log: state.log.map((e) => ({ ...e, by: other(e.by) })),
    lastHand: state.lastHand ? { ...state.lastHand, winner: state.lastHand.winner === null ? null : other(state.lastHand.winner), hands: swap(state.lastHand.hands) } : null,
    outcome: flipOutcome(state.outcome),
  };
}
