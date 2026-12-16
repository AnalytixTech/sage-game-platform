import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, Rng, ruleSwitch } from '@sagegames/engine';
import { MahjongSlot, mahjongLayoutById, mahjongLayoutsFor, mahjongLinks } from './layouts';
import { mahjongAllPairs, mahjongFacesMatch, mahjongMatchKey } from './tiles';

export const MAHJONG_SOLITAIRE_GAME_ID = 'game_mahjong_solitaire_001';

export type MahjongSolitaireLevel = 'easy' | 'medium' | 'hard';

export interface MahjongSolitaireConfig {
  level: MahjongSolitaireLevel;
  /** Reshuffle the tiles left on the board (up to MAHJONG_MAX_SHUFFLES times). */
  shuffles: boolean;
}

export interface MahjongRemoval {
  a: number;
  b: number;
  fa: number;
  fb: number;
}

export interface MahjongSolitaireState {
  level: MahjongSolitaireLevel;
  layout: string;
  layoutName: string;
  shufflesAllowed: boolean;
  slots: MahjongSlot[];
  /** Face on each slot, -1 once removed. */
  faces: number[];
  /** Pairs removed, latest last (for undo). */
  history: MahjongRemoval[];
  /** A pair the hint pointed at, until the next move. */
  hint: [number, number] | null;
  /** One way to clear the deal, pair by pair (hidden by view). */
  solution: Array<[number, number]>;
  pairsTotal: number;
  moves: number;
  hintsUsed: number;
  shufflesUsed: number;
  undos: number;
  score: number;
  /** No free matching pair is left on the board. */
  stuck: boolean;
  completed: boolean;
  /** Stuck with no shuffle left. */
  lost: boolean;
  completedAtMs: number | null;
  elapsedMs: number;
  seed: string;
}

export type MahjongSolitaireAction =
  | RulesAction<'MATCH', { a: number; b: number }>
  | RulesAction<'HINT', Record<string, never>>
  | RulesAction<'SHUFFLE', Record<string, never>>
  | RulesAction<'UNDO', Record<string, never>>;

export interface MahjongSolitaireResult {
  layout: string;
  level: MahjongSolitaireLevel;
  pairsRemoved: number;
  pairsTotal: number;
  hintsUsed: number;
  shufflesUsed: number;
  undos: number;
  cleared: boolean;
  completedInSeconds: number;
}

export const MAHJONG_MAX_SHUFFLES = 3;
export const MAHJONG_PAIR_POINTS = 10;
const HINT_PENALTY = 20;
const SHUFFLE_PENALTY = 30;
const UNDO_PENALTY = 5;
export const MAHJONG_CLEAR_BONUS = 500;

type Board = Pick<MahjongSolitaireState, 'layout' | 'slots' | 'faces'>;

// ---------------------------------------------------------------- board logic

function freeIn(links: ReturnType<typeof mahjongLinks>, present: (j: number) => boolean, i: number): boolean {
  if (links.above[i].some(present)) return false;
  return !links.left[i].some(present) || !links.right[i].some(present);
}

/** True when the tile on slot i can be taken: nothing on top, and its left or right side open. */
export function mahjongIsFree(state: Board, i: number): boolean {
  if (!(state.faces[i] >= 0)) return false;
  const links = mahjongLinks(state.layout, state.slots);
  return freeIn(links, (j) => state.faces[j] >= 0, i);
}

/** Slots whose tile is free now. */
export function mahjongFreeSlots(state: Board): number[] {
  const out: number[] = [];
  for (let i = 0; i < state.faces.length; i++) if (mahjongIsFree(state, i)) out.push(i);
  return out;
}

/** Every pair of free tiles that match, as slot pairs. */
export function mahjongOpenPairs(state: Board): Array<[number, number]> {
  const free = mahjongFreeSlots(state);
  const pairs: Array<[number, number]> = [];
  for (let x = 0; x < free.length; x++)
    for (let y = x + 1; y < free.length; y++) if (mahjongFacesMatch(state.faces[free[x]], state.faces[free[y]])) pairs.push([free[x], free[y]]);
  return pairs;
}

/**
 * Deal faces onto the present slots so the deal can be cleared: take two free tiles at a time
 * from the full stack, at random, and give each such pair matching faces. The order they were
 * taken in is a solution. Null when this run left a tile stuck (try again).
 */
function dealOnce(
  layout: string,
  slots: readonly MahjongSlot[],
  present: readonly boolean[],
  pairs: ReadonlyArray<[number, number]>,
  rng: Rng
): { faces: number[]; solution: Array<[number, number]> } | null {
  const links = mahjongLinks(layout, slots);
  const left = present.slice();
  let count = left.filter(Boolean).length;
  const faces = new Array<number>(slots.length).fill(-1);
  const solution: Array<[number, number]> = [];
  const order = rng.shuffle(pairs);
  let k = 0;
  while (count > 0) {
    const free: number[] = [];
    for (let i = 0; i < slots.length; i++) if (left[i] && freeIn(links, (j) => left[j], i)) free.push(i);
    if (free.length < 2) return null;
    const a = free[rng.int(free.length)];
    const rest = free.filter((i) => i !== a);
    const b = rest[rng.int(rest.length)];
    const pair = order[k++];
    const flip = rng.int(2) === 1;
    faces[a] = flip ? pair[1] : pair[0];
    faces[b] = flip ? pair[0] : pair[1];
    left[a] = false;
    left[b] = false;
    count -= 2;
    solution.push([a, b]);
  }
  return { faces, solution };
}

function deal(layout: string, slots: readonly MahjongSlot[], present: readonly boolean[], pairs: ReadonlyArray<[number, number]>, rng: Rng, tries: number) {
  for (let t = 0; t < tries; t++) {
    const out = dealOnce(layout, slots, present, pairs, rng.fork(`deal-${t}`));
    if (out) return out;
  }
  return null;
}

/** Faces left on the board, paired up by match key (for a reshuffle). */
function pairsLeft(faces: readonly number[]): Array<[number, number]> {
  const byKey = new Map<number, number[]>();
  for (const f of faces) {
    if (f < 0) continue;
    const key = mahjongMatchKey(f);
    byKey.set(key, [...(byKey.get(key) ?? []), f]);
  }
  const pairs: Array<[number, number]> = [];
  for (const list of byKey.values()) for (let i = 0; i + 1 < list.length; i += 2) pairs.push([list[i], list[i + 1]]);
  return pairs;
}

/**
 * Search for a way to clear the board (depth first, at most `budget` positions). Returns the pairs
 * in order, an empty list when the board is already clear, or null when none was found.
 */
export function mahjongSolve(state: Board, budget = 20000): Array<[number, number]> | null {
  const faces = state.faces.slice();
  const seen = new Set<string>();
  let nodes = 0;
  const path: Array<[number, number]> = [];
  const board = { layout: state.layout, slots: state.slots, faces };
  const go = (): boolean => {
    if (faces.every((f) => f < 0)) return true;
    if (++nodes > budget) return false;
    const key = faces.map((f) => (f < 0 ? '0' : '1')).join('');
    if (seen.has(key)) return false;
    seen.add(key);
    let moves = mahjongOpenPairs(board);
    // When all four tiles of a kind are free, taking them two by two can't hurt: try only that.
    const byKey = new Map<number, number>();
    for (const m of moves) byKey.set(mahjongMatchKey(faces[m[0]]), (byKey.get(mahjongMatchKey(faces[m[0]])) ?? 0) + 1);
    const full = moves.find((m) => byKey.get(mahjongMatchKey(faces[m[0]])) === 6);
    if (full) moves = [full];
    for (const [a, b] of moves) {
      const fa = faces[a];
      const fb = faces[b];
      faces[a] = -1;
      faces[b] = -1;
      path.push([a, b]);
      if (go()) return true;
      path.pop();
      faces[a] = fa;
      faces[b] = fb;
      if (nodes > budget) return false;
    }
    return false;
  };
  return go() ? path : null;
}

export const mahjongCanShuffle = (state: Pick<MahjongSolitaireState, 'shufflesAllowed' | 'shufflesUsed' | 'completed'>) =>
  state.shufflesAllowed && !state.completed && state.shufflesUsed < MAHJONG_MAX_SHUFFLES;

function settle(state: MahjongSolitaireState, tMs: number): MahjongSolitaireState {
  if (!state.faces.some((f) => f >= 0)) {
    if (state.completed) return state;
    return { ...state, stuck: false, lost: false, completed: true, completedAtMs: tMs, score: state.score + MAHJONG_CLEAR_BONUS };
  }
  const stuck = mahjongOpenPairs(state).length === 0;
  const lost = stuck && !mahjongCanShuffle(state);
  return stuck === state.stuck && lost === state.lost ? state : { ...state, stuck, lost };
}

// ---------------------------------------------------------------- rules

export const mahjongSolitaireRules: GameRules<MahjongSolitaireConfig, MahjongSolitaireState, MahjongSolitaireAction, MahjongSolitaireResult> = {
  gameId: MAHJONG_SOLITAIRE_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('shuffles', 'Shuffles allowed')],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      shuffles: readBool(config, 'shuffles', true),
    };
  },

  init(seed, config) {
    const rng = createRng(seed).fork('mahjong-solitaire');
    const choices = mahjongLayoutsFor(config.level);
    const layout = choices[rng.int(choices.length)];
    const slots = layout.slots.map((s) => ({ ...s }));
    const pairs = rng.shuffle(mahjongAllPairs()).slice(0, slots.length / 2);
    // Every layout empties this way within a few tries (tested for many seeds).
    const dealt = deal(layout.id, slots, slots.map(() => true), pairs, rng.fork('deal'), 500)!;
    return {
      level: config.level,
      layout: layout.id,
      layoutName: layout.name,
      shufflesAllowed: config.shuffles,
      slots,
      faces: dealt.faces,
      history: [],
      hint: null,
      solution: dealt.solution,
      pairsTotal: slots.length / 2,
      moves: 0,
      hintsUsed: 0,
      shufflesUsed: 0,
      undos: 0,
      score: 0,
      stuck: false,
      completed: false,
      lost: false,
      completedAtMs: null,
      elapsedMs: 0,
      seed,
    };
  },

  parseAction(type, payload) {
    switch (type) {
      case 'MATCH': {
        if (!isRecord(payload)) return null;
        const { a, b } = payload;
        if (!isNonNegativeInt(a) || !isNonNegativeInt(b) || a === b) return null;
        return { type, payload: { a, b } };
      }
      case 'HINT':
      case 'SHUFFLE':
      case 'UNDO':
        return { type, payload: {} } as MahjongSolitaireAction;
      default:
        return null;
    }
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action, tMs) {
    if (state.completed || state.lost) return state;
    switch (action.type) {
      case 'MATCH': {
        const { a, b } = action.payload;
        const n = state.faces.length;
        if (a >= n || b >= n) return state;
        if (!mahjongIsFree(state, a) || !mahjongIsFree(state, b)) return state;
        if (!mahjongFacesMatch(state.faces[a], state.faces[b])) return state;
        const faces = state.faces.slice();
        faces[a] = -1;
        faces[b] = -1;
        return settle(
          {
            ...state,
            faces,
            history: [...state.history, { a, b, fa: state.faces[a], fb: state.faces[b] }],
            hint: null,
            moves: state.moves + 1,
            score: state.score + MAHJONG_PAIR_POINTS,
          },
          tMs
        );
      }

      case 'HINT': {
        const open = mahjongOpenPairs(state);
        if (!open.length) return state;
        const path = mahjongSolve(state, 3000);
        const hint = path && path.length ? path[0] : open[0];
        return { ...state, hint: [hint[0], hint[1]], hintsUsed: state.hintsUsed + 1, score: state.score - HINT_PENALTY };
      }

      case 'SHUFFLE': {
        if (!mahjongCanShuffle(state)) return state;
        const present = state.faces.map((f) => f >= 0);
        const rng = createRng(`${state.seed}|shuffle|${state.shufflesUsed}|${state.moves}`).fork('mahjong-shuffle');
        const pairs = pairsLeft(state.faces);
        const dealt = pairs.length * 2 === present.filter(Boolean).length ? deal(state.layout, state.slots, present, pairs, rng, 60) : null;
        let faces: number[];
        if (dealt) faces = dealt.faces;
        else {
          // This shape can't be emptied whatever the faces (two tiles left stacked): mix them anyway.
          const mixed = rng.shuffle(state.faces.filter((f) => f >= 0));
          let k = 0;
          faces = state.faces.map((f) => (f >= 0 ? mixed[k++] : -1));
        }
        return settle(
          {
            ...state,
            faces,
            hint: null,
            solution: dealt ? dealt.solution : [],
            shufflesUsed: state.shufflesUsed + 1,
            score: state.score - SHUFFLE_PENALTY,
          },
          tMs
        );
      }

      case 'UNDO': {
        const last = state.history[state.history.length - 1];
        if (!last) return state;
        const faces = state.faces.slice();
        faces[last.a] = last.fa;
        faces[last.b] = last.fb;
        return settle(
          {
            ...state,
            faces,
            history: state.history.slice(0, -1),
            hint: null,
            undos: state.undos + 1,
            score: state.score - MAHJONG_PAIR_POINTS - UNDO_PENALTY,
          },
          tMs
        );
      }
    }
  },

  isOver: (state) => state.completed || state.lost,
  score: (state) => Math.max(0, state.score),
  progress: (state) => state.history.length / state.pairsTotal,

  result: (state) => ({
    layout: state.layout,
    level: state.level,
    pairsRemoved: state.history.length,
    pairsTotal: state.pairsTotal,
    hintsUsed: state.hintsUsed,
    shufflesUsed: state.shufflesUsed,
    undos: state.undos,
    cleared: state.completed,
    completedInSeconds: Math.floor((state.completedAtMs ?? state.elapsedMs) / 1000),
  }),

  achievements: [
    { id: 'mahjong_cleared', name: 'Clean table', description: 'Clear every tile from a layout', earned: (r) => r.cleared },
    { id: 'mahjong_unaided', name: 'Unaided', description: 'Clear a layout with no hints, shuffles or undos', earned: (r) => r.cleared && r.hintsUsed === 0 && r.shufflesUsed === 0 && r.undos === 0 },
    { id: 'mahjong_tall_order', name: 'Tall order', description: 'Clear a 144-tile layout', earned: (r) => r.cleared && r.pairsTotal >= 72 },
    { id: 'mahjong_swift', name: 'Swift hands', description: 'Clear a layout in under four minutes', earned: (r) => r.cleared && r.completedInSeconds < 240 },
  ],

  view: (state) => ({ ...state, solution: [], seed: '', elapsedMs: 0 }),
  soloRanked: false,

  dailyConfigs: [{ level: 'easy' }, { level: 'medium' }, { level: 'hard' }, { level: 'medium', shuffles: false }],

  limits: {
    maxActions: 2000,
    maxDurationMs: () => 60 * 60 * 1000,
    minActionIntervalMs: 100,
    allowPause: true,
  },

  race: { ranking: 'time_then_score' },
};

/** The layout of a state (for the views). */
export const mahjongLayoutOf = (state: Pick<MahjongSolitaireState, 'layout'>) => mahjongLayoutById(state.layout);
