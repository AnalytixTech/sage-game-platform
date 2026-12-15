import { GameRules, RulesAction, RulesOption } from '@sagegames/types';
import { asConfigRecord, createRng, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const NUMBER_TILES_GAME_ID = 'game_number_tiles_001';

/**
 * Number Tiles: a tile-rummy game for you against one to three computer players.
 *
 * 106 tiles: the numbers 1 to 13 in four colours (sun, sea, leaf and plum), two of each, and two
 * star tiles that stand in for any tile. Everyone starts with 14 tiles on a rack. On your turn you
 * lay sets on the table (a run of three or more numbers in a row in one colour, or a group of
 * three or four of one number in different colours), add tiles to sets already there, or take the
 * table apart and rebuild it, as long as every set on it is whole when you finish and at least one
 * tile came from your rack. If you can't or won't play, draw a tile. Your first play must come
 * from your rack alone and be worth at least 30 (a switch). Empty your rack to win; if the pool
 * runs dry and every player passes in turn, the lightest rack wins (a star tile counts 30).
 *
 * The computers play their turns inside the same deterministic step as your action.
 */

export type NumberTilesLevel = 'easy' | 'medium' | 'hard';
export type NtColour = 'sun' | 'sea' | 'leaf' | 'plum';
export const NT_COLOURS: readonly NtColour[] = ['sun', 'sea', 'leaf', 'plum'];
/** Tiles 0 to 103 are numbers (two copies of each colour and number), 104 and 105 the star tiles. */
export const NT_TILES = 106;
/** The kind of a star tile (number tiles are kinds 0 to 51). */
export const NT_STAR = 52;
export const NT_RACK = 14;
export const NT_OPEN_MIN = 30;
export const NT_STAR_PENALTY = 30;
const MAX_SETS = 40;

export interface NumberTilesConfig {
  level: NumberTilesLevel;
  /** Computer players, 1 to 3. */
  opponents: number;
  /** The first play must come from your own rack and be worth at least 30. */
  opening: boolean;
  /** Play with the two star tiles (off: 104 tiles). */
  stars: boolean;
}

export interface NtLogEntry {
  /** Running number, from 1. */
  n: number;
  by: number;
  kind: 'play' | 'draw' | 'pass' | 'out' | 'blocked';
  /** Tiles laid from the rack (play), or the tile drawn when it was yours. */
  tiles?: number[];
  /** Points laid (play), or the winner's take (out, blocked). */
  points?: number;
  /** A play that split up a set already on the table. */
  rearranged?: boolean;
  /** That player's first play. */
  opened?: boolean;
  /** The table after this entry. */
  table: number[][];
  /** Rack sizes after this entry. */
  counts: number[];
  /** Tiles left in the pool after this entry. */
  pool: number;
  /** Winner, for out and blocked. */
  winner?: number;
}

export interface NumberTilesState extends NumberTilesConfig {
  seed: string;
  /** racks[0] is yours. In view() the computers' racks are all -1 until the game is over. */
  racks: number[][];
  /** Sets on the table, each laid out (a run low to high, a group by colour). */
  table: number[][];
  /** Face-down pool; drawn from the end. In view() all -1. */
  pool: number[];
  /** Whether each player has made their first play. */
  opened: boolean[];
  turn: number;
  /** Turns in a row with no play while the pool was empty. */
  passes: number;
  plies: number;
  moves: number;
  log: NtLogEntry[];
  logCount: number;
  stats: { laid: number; points: number; rearranged: number; stars: number; draws: number };
  over: boolean;
  outcome?: 'win' | 'draw' | 'loss';
  winner?: number;
  place?: number;
  /** Rack totals at the end (stars count 30). */
  finalRacks?: number[];
  elapsedMs: number;
}

export type NumberTilesAction = RulesAction<'PLAY', { table: number[][] }> | RulesAction<'DRAW', Record<string, never>>;

export interface NumberTilesResult {
  outcome: 'win' | 'draw' | 'loss';
  place: number;
  /** Tiles you laid. */
  laid: number;
  /** Points you laid. */
  points: number;
  /** Your rack total at the end. */
  rackLeft: number;
  rearranged: number;
  stars: number;
  opponents: number;
  level: NumberTilesLevel;
}

const OPPONENT_OPTION: RulesOption = {
  key: 'opponents',
  label: 'Computer players',
  choices: [
    { value: 1, label: '1' },
    { value: 2, label: '2' },
    { value: 3, label: '3' },
  ],
};
const LOG_SIZE = 40;
const LEVEL_MULTIPLIER: Record<NumberTilesLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const NONE = {} as Record<string, never>;
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- Tiles

/** A tile's kind: colour × 13 + number − 1 (0 to 51), or NT_STAR. */
export const ntKind = (t: number): number => (t >= 104 ? NT_STAR : t >> 1);
export const ntIsStar = (t: number): boolean => t >= 104;
/** A number tile's colour index (0 to 3), -1 for a star. */
export const ntColour = (t: number): number => (t >= 104 ? -1 : Math.floor((t >> 1) / 13));
/** A number tile's number (1 to 13), 0 for a star. */
export const ntNumber = (t: number): number => (t >= 104 ? 0 : ((t >> 1) % 13) + 1);
/** What a tile left on a rack counts at the end. */
export const ntRackValue = (t: number): number => (t >= 104 ? NT_STAR_PENALTY : ntNumber(t));
export const ntRackTotal = (rack: readonly number[]): number => rack.reduce((a, t) => a + ntRackValue(t), 0);

/** Rack order: by colour then number, stars last. */
export const ntSortRack = (rack: readonly number[]): number[] => rack.slice().sort((a, b) => a - b);
/** Rack order: by number then colour, stars last. */
export const ntSortByNumber = (rack: readonly number[]): number[] =>
  rack.slice().sort((a, b) => (ntIsStar(a) || ntIsStar(b) ? a - b : ntNumber(a) - ntNumber(b) || a - b));

// ---------------------------------------------------------------- Sets

export interface NtArranged {
  /** Kinds in order. */
  kinds: number[];
  /** The number each position stands for. */
  values: number[];
  run: boolean;
}

/**
 * Lays kinds out as a set, stars filling the gaps (a run's spare stars go on the high end, or the
 * low end at 13); null when they make no set. When both a run and a group fit, the one worth more.
 */
export function ntArrangeKinds(ks: readonly number[]): NtArranged | null {
  const n = ks.length;
  if (n < 3 || n > 13) return null;
  const reals = ks.filter((k) => k !== NT_STAR);
  const stars = n - reals.length;
  if (!reals.length) return null;
  let group: NtArranged | null = null;
  const v = (reals[0] % 13) + 1;
  if (n <= 4 && reals.every((k) => (k % 13) + 1 === v) && new Set(reals.map((k) => Math.floor(k / 13))).size === reals.length) {
    const sorted = reals.slice().sort((a, b) => a - b);
    group = { kinds: [...sorted, ...Array<number>(stars).fill(NT_STAR)], values: Array<number>(n).fill(v), run: false };
  }
  let run: NtArranged | null = null;
  const c = Math.floor(reals[0] / 13);
  if (reals.every((k) => Math.floor(k / 13) === c)) {
    const nums = reals.map((k) => (k % 13) + 1).sort((a, b) => a - b);
    if (nums.every((x, i) => i === 0 || x !== nums[i - 1])) {
      const gaps = nums[nums.length - 1] - nums[0] + 1 - nums.length;
      if (gaps <= stars) {
        let hi = nums[nums.length - 1] + (stars - gaps);
        let lo = nums[0];
        if (hi > 13) {
          lo -= hi - 13;
          hi = 13;
        }
        if (lo >= 1) {
          const kinds: number[] = [];
          const values: number[] = [];
          for (let x = lo; x <= hi; x++) {
            kinds.push(nums.includes(x) ? c * 13 + x - 1 : NT_STAR);
            values.push(x);
          }
          run = { kinds, values, run: true };
        }
      }
    }
  }
  if (group && run) return sum(run.values) > sum(group.values) ? run : group;
  return run ?? group;
}

/** Tiles laid out as a set (a run low to high, a group by colour); null when they make no set. */
export function ntArrange(tiles: readonly number[]): number[] | null {
  const a = ntArrangeKinds(tiles.map(ntKind));
  if (!a) return null;
  const left = tiles.slice();
  return a.kinds.map((k) => left.splice(left.findIndex((t) => ntKind(t) === k), 1)[0]);
}

/** The number each tile of a laid-out set stands for (a star takes the number of its place). */
export function ntSetValues(set: readonly number[]): number[] {
  return ntArrangeKinds(set.map(ntKind))?.values ?? set.map(ntNumber);
}

export const ntSetPoints = (set: readonly number[]): number => sum(ntSetValues(set));
export const ntIsRun = (set: readonly number[]): boolean => ntArrangeKinds(set.map(ntKind))?.run ?? false;

const key = (set: readonly number[]) => set.slice().sort((a, b) => a - b).join(',');

export type NtProblem = 'noTiles' | 'notYours' | 'missing' | 'badSet' | 'opening' | 'openingLow';

export interface NtCheck {
  ok: boolean;
  reason?: NtProblem;
  /** Sets laid out, when ok. */
  table?: number[][];
  /** Tiles that came from the rack. */
  laid?: number[];
  /** Points laid (on a first play, the opening total). */
  points?: number;
  rearranged?: boolean;
  /** Indexes of the sets that aren't whole (badSet). */
  bad?: number[];
}

/** Whether player p may leave the table as `table` this turn, and what that would lay. */
export function ntCheckTable(s: NumberTilesState, p: number, table: readonly (readonly number[])[]): NtCheck {
  const rack = new Set(s.racks[p]);
  const before = new Set(s.table.flat());
  const seen = new Set<number>();
  const laid: number[] = [];
  for (const set of table)
    for (const t of set) {
      if (seen.has(t)) return { ok: false, reason: 'badSet' };
      seen.add(t);
      if (!before.has(t)) {
        if (!rack.has(t)) return { ok: false, reason: 'notYours' };
        laid.push(t);
      }
    }
  for (const t of before) if (!seen.has(t)) return { ok: false, reason: 'missing' };
  if (!laid.length) return { ok: false, reason: 'noTiles' };
  const arranged: number[][] = [];
  const bad: number[] = [];
  table.forEach((set, i) => {
    const a = ntArrange(set);
    if (a) arranged.push(a);
    else bad.push(i);
  });
  if (bad.length) return { ok: false, reason: 'badSet', bad };
  const left = new Map<string, number>();
  for (const set of s.table) left.set(key(set), (left.get(key(set)) ?? 0) + 1);
  const fresh: number[][] = [];
  for (const set of arranged) {
    const k = key(set);
    const n = left.get(k) ?? 0;
    if (n > 0) left.set(k, n - 1);
    else fresh.push(set);
  }
  const changed = [...left.values()].some((n) => n > 0);
  // Rebuilt: an old set no longer lies whole inside one set (adding to a set doesn't count).
  const home = new Map<number, number>();
  arranged.forEach((set, i) => set.forEach((t) => home.set(t, i)));
  const rearranged = s.table.some((set) => set.some((t) => home.get(t) !== home.get(set[0])));
  const laidSet = new Set(laid);
  if (!s.opened[p] && s.opening) {
    if (changed || fresh.some((set) => set.some((t) => !laidSet.has(t)))) return { ok: false, reason: 'opening' };
    const points = sum(fresh.map(ntSetPoints));
    if (points < NT_OPEN_MIN) return { ok: false, reason: 'openingLow', points };
    return { ok: true, table: arranged, laid, points, rearranged: false };
  }
  let points = 0;
  for (const set of arranged) {
    const vals = ntSetValues(set);
    set.forEach((t, i) => {
      if (laidSet.has(t)) points += vals[i];
    });
  }
  return { ok: true, table: arranged, laid, points, rearranged };
}

// ---------------------------------------------------------------- Playing

function pushLog(s: NumberTilesState, e: Omit<NtLogEntry, 'n' | 'table' | 'counts' | 'pool'>): NumberTilesState {
  const n = s.logCount + 1;
  const entry: NtLogEntry = { ...e, n, table: s.table, counts: s.racks.map((r) => r.length), pool: s.pool.length };
  return { ...s, log: [...s.log, entry].slice(-LOG_SIZE), logCount: n };
}

const nextTurn = (s: NumberTilesState): NumberTilesState => ({ ...s, turn: (s.turn + 1) % s.racks.length, plies: s.plies + 1 });

function play(s: NumberTilesState, p: number, table: readonly (readonly number[])[]): NumberTilesState | null {
  const check = ntCheckTable(s, p, table);
  if (!check.ok) return null;
  const laid = new Set(check.laid);
  const racks = s.racks.map((r, i) => (i === p ? r.filter((t) => !laid.has(t)) : r));
  const opened = s.opened.map((o, i) => o || i === p);
  let next: NumberTilesState = { ...s, racks, table: check.table!, opened, passes: 0 };
  if (p === 0) {
    next = {
      ...next,
      stats: {
        ...s.stats,
        laid: s.stats.laid + check.laid!.length,
        points: s.stats.points + check.points!,
        rearranged: s.stats.rearranged + (check.rearranged ? 1 : 0),
        stars: s.stats.stars + check.laid!.filter(ntIsStar).length,
      },
    };
  }
  next = pushLog(next, { by: p, kind: 'play', tiles: check.laid, points: check.points, rearranged: check.rearranged, opened: !s.opened[p] });
  if (!racks[p].length) return finish(next, p);
  return nextTurn(next);
}

function draw(s: NumberTilesState, p: number): NumberTilesState {
  if (!s.pool.length) {
    const passed = pushLog({ ...s, passes: s.passes + 1 }, { by: p, kind: 'pass' });
    if (passed.passes >= s.racks.length) return finish(passed, -1);
    return nextTurn(passed);
  }
  const pool = s.pool.slice();
  const t = pool.pop()!;
  const racks = s.racks.map((r, i) => (i === p ? [...r, t] : r));
  let next: NumberTilesState = { ...s, pool, racks, passes: 0 };
  if (p === 0) next = { ...next, stats: { ...s.stats, draws: s.stats.draws + 1 } };
  return nextTurn(pushLog(next, { by: p, kind: 'draw', tiles: p === 0 ? [t] : undefined }));
}

/** The end: `out` is the player who emptied their rack, or -1 when everyone passed. */
function finish(s: NumberTilesState, out: number): NumberTilesState {
  const totals = s.racks.map(ntRackTotal);
  const mine = totals[0];
  let winner: number;
  let outcome: 'win' | 'draw' | 'loss';
  let place: number;
  if (out >= 0) {
    winner = out;
    outcome = out === 0 ? 'win' : 'loss';
    place = out === 0 ? 1 : 1 + totals.filter((t, i) => i !== 0 && (i === out || t < mine)).length;
  } else {
    const low = Math.min(...totals);
    const best = totals.map((t, i) => (t === low ? i : -1)).filter((i) => i >= 0);
    winner = best[0];
    outcome = mine === low ? (best.length > 1 ? 'draw' : 'win') : 'loss';
    place = 1 + totals.filter((t, i) => i !== 0 && t < mine).length;
  }
  const take = sum(totals.filter((_, i) => i !== winner));
  const ended = pushLog({ ...s, finalRacks: totals }, { by: winner, kind: out >= 0 ? 'out' : 'blocked', winner, points: take });
  return { ...ended, over: true, outcome, winner, place };
}

// ---------------------------------------------------------------- Searching for plays

type Counts = Int8Array;

const kindColour = (k: number) => Math.floor(k / 13);
const kindNumber = (k: number) => (k % 13) + 1;
const kindOf = (c: number, v: number) => c * 13 + v - 1;
const meldValue = (meld: readonly number[]) => sum(ntArrangeKinds(meld)?.values ?? []);

interface Search {
  /** Table tiles still to place, by kind. */
  must: Counts;
  /** Rack tiles still free, by kind. */
  may: Counts;
  melds: number[][];
  nodes: number;
  budget: number;
  best: { melds: number[][]; used: number; value: number } | null;
  rackSize: number;
  /** The least the sets must be worth (a first play). */
  minValue: number;
}

/** Sets that hold kind k, from what is left. */
function candidates(S: Search, k: number, noStars = false): number[][] {
  const avail = (x: number) => S.must[x] + S.may[x];
  const out: number[][] = [];
  const c = kindColour(k);
  const v = kindNumber(k);
  const stars = noStars ? 0 : avail(NT_STAR);
  // Runs in colour c through v.
  for (let lo = v; lo >= 1; lo--) {
    let need = 0;
    for (let x = lo; x < v; x++) if (!avail(kindOf(c, x))) need++;
    if (need > stars) break;
    let needHi = 0;
    for (let hi = v; hi <= 13; hi++) {
      if (hi > v && !avail(kindOf(c, hi))) needHi++;
      if (need + needHi > stars) break;
      if (hi - lo + 1 < 3) continue;
      const run: number[] = [];
      for (let x = lo; x <= hi; x++) run.push(x === v || avail(kindOf(c, x)) ? kindOf(c, x) : NT_STAR);
      // A star at the end of a run that is long enough without it is kept back.
      if (hi - lo + 1 > 3 && (run[0] === NT_STAR || run[run.length - 1] === NT_STAR)) continue;
      out.push(run);
    }
  }
  // Groups of number v holding colour c.
  const others = [0, 1, 2, 3].filter((o) => o !== c && avail(kindOf(o, v)));
  for (let mask = 0; mask < 1 << others.length; mask++) {
    const picked = others.filter((_, i) => mask & (1 << i));
    const pad = Math.max(0, 2 - picked.length);
    if (pad > stars) continue;
    out.push([k, ...picked.map((o) => kindOf(o, v)), ...Array<number>(pad).fill(NT_STAR)]);
  }
  // Those covering the most table tiles first, then the longest.
  const mustIn = (m: number[]) => m.reduce((a, x) => a + (S.must[x] > 0 ? 1 : 0), 0);
  out.sort((a, b) => mustIn(b) - mustIn(a) || b.length - a.length);
  return out;
}

/** Takes a set's tiles from what is left (table tiles first); 1 marks a rack tile. Null when short. */
function take(S: Search, meld: readonly number[]): number[] | null {
  const from: number[] = [];
  for (const x of meld) {
    if (S.must[x] > 0) {
      S.must[x]--;
      from.push(0);
    } else if (S.may[x] > 0) {
      S.may[x]--;
      from.push(1);
    } else {
      giveBack(S, meld.slice(0, from.length), from);
      return null;
    }
  }
  return from;
}
const giveBack = (S: Search, meld: readonly number[], from: readonly number[]) => meld.forEach((y, i) => (from[i] ? S.may[y]++ : S.must[y]++));

/** Lays free rack tiles onto the sets, one at a time, wherever they keep a set whole. */
function layOff(may: Counts, melds: number[][], limit = Infinity): number {
  let used = 0;
  let again = true;
  while (again && used < limit) {
    again = false;
    for (let x = 0; x < 52 && used < limit; x++) {
      if (!may[x]) continue;
      for (const m of melds) {
        const a = ntArrangeKinds([...m, x]);
        if (!a) continue;
        m.splice(0, m.length, ...a.kinds);
        may[x]--;
        used++;
        again = true;
        break;
      }
    }
  }
  return used;
}

/** Covers every table tile, then starts sets from the rack; the best found is kept in S.best. */
function dfs(S: Search, used: number, mayFrom: number) {
  if (S.nodes++ > S.budget) return;
  let k = -1;
  for (let x = 0; x < 52; x++)
    if (S.must[x] > 0) {
      k = x;
      break;
    }
  if (k >= 0) {
    for (const m of candidates(S, k)) {
      const from = take(S, m);
      if (!from) continue;
      S.melds.push(m);
      dfs(S, used + sum(from), mayFrom);
      S.melds.pop();
      giveBack(S, m, from);
      if (S.nodes > S.budget) return;
    }
    return;
  }
  if (S.must[NT_STAR] > 0) {
    // A table star still has to lie in a set.
    for (const m of S.melds) {
      const a = ntArrangeKinds([...m, NT_STAR]);
      if (!a) continue;
      const before = m.slice();
      m.splice(0, m.length, ...a.kinds);
      S.must[NT_STAR]--;
      dfs(S, used, mayFrom);
      S.must[NT_STAR]++;
      m.splice(0, m.length, ...before);
      return;
    }
    return;
  }
  // The lowest rack tile left either starts a set or stays on the rack.
  let r = -1;
  for (let x = mayFrom; x < 52; x++)
    if (S.may[x] > 0) {
      r = x;
      break;
    }
  if (r < 0) {
    leaf(S, used);
    return;
  }
  for (const m of candidates(S, r)) {
    const from = take(S, m);
    if (!from) continue;
    S.melds.push(m);
    dfs(S, used + sum(from), r);
    S.melds.pop();
    giveBack(S, m, from);
    if (S.nodes > S.budget) return;
  }
  const kept = S.may[r];
  S.may[r] = 0;
  dfs(S, used, r + 1);
  S.may[r] = kept;
}

function leaf(S: Search, used: number) {
  const may = S.may.slice();
  const melds = S.melds.map((m) => m.slice());
  let total = used + layOff(may, melds);
  // Spare stars only when they empty the rack.
  let rest = 0;
  for (let x = 0; x < 52; x++) rest += may[x];
  if (rest === 0 && may[NT_STAR] > 0 && total + may[NT_STAR] === S.rackSize) {
    for (const m of melds) {
      while (may[NT_STAR] > 0) {
        const a = ntArrangeKinds([...m, NT_STAR]);
        if (!a) break;
        m.splice(0, m.length, ...a.kinds);
        may[NT_STAR]--;
        total++;
      }
    }
  }
  const value = sum(melds.map(meldValue));
  if (value < S.minValue || !total) return;
  if (!S.best || total > S.best.used || (total === S.best.used && value > S.best.value)) S.best = { melds, used: total, value };
}

function countsOf(tiles: readonly number[]): Counts {
  const c = new Int8Array(53);
  for (const t of tiles) c[ntKind(t)]++;
  return c;
}

/**
 * Sets of kinds back to tiles. `open` are the table sets the sets were built from (the rest of
 * the table is left alone); sets that came out the same keep their tiles and place, a rebuilt set
 * takes the place of the old set it shares most with, and new sets go at the end.
 */
function toTiles(s: NumberTilesState, open: readonly number[][], melds: readonly number[][], rack: readonly number[]): number[][] | null {
  const left = melds.map((m) => m.slice());
  const keptAt = new Map<number[], number[]>();
  const free: number[] = [];
  for (const set of open) {
    const kk = set.map(ntKind).sort((a, b) => a - b).join(',');
    const i = left.findIndex((m) => m.slice().sort((a, b) => a - b).join(',') === kk);
    if (i >= 0) {
      left.splice(i, 1);
      keptAt.set(set, set);
    } else free.push(...set);
  }
  // Each rebuilt set first takes back the tiles of the old set it shares most with (so a set that
  // only grew keeps its own tiles), then the other loose table tiles, then rack tiles.
  const loose = new Set(free);
  const unused = open.filter((set) => !keptAt.has(set));
  const slots = left.map((m) => m.map((): number | undefined => undefined));
  left.forEach((m, j) => {
    let prefer: number[] = [];
    let most = 0;
    for (const set of unused) {
      const share = set.filter((t) => loose.has(t) && m.includes(ntKind(t))).length;
      if (share > most) {
        most = share;
        prefer = set;
      }
    }
    m.forEach((k, i) => {
      const t = prefer.find((x) => loose.has(x) && ntKind(x) === k);
      if (t !== undefined) {
        loose.delete(t);
        slots[j][i] = t;
      }
    });
  });
  const spare = rack.slice();
  for (const from of [loose, null]) {
    left.forEach((m, j) =>
      m.forEach((k, i) => {
        if (slots[j][i] !== undefined) return;
        if (from) {
          const t = [...from].find((x) => ntKind(x) === k);
          if (t !== undefined) {
            from.delete(t);
            slots[j][i] = t;
          }
        } else {
          const at = spare.findIndex((x) => ntKind(x) === k);
          if (at >= 0) slots[j][i] = spare.splice(at, 1)[0];
        }
      })
    );
  }
  const fresh: number[][] = [];
  for (const tiles of slots) {
    if (tiles.some((t) => t === undefined)) return null;
    const a = ntArrange(tiles as number[]);
    if (!a) return null;
    fresh.push(a);
  }
  const out: number[][] = [];
  const placed = new Set<number[]>();
  for (const set of s.table) {
    if (!open.includes(set) || keptAt.has(set)) {
      out.push(set);
      continue;
    }
    const ids = new Set(set);
    let best: number[] | null = null;
    let most = 0;
    for (const f of fresh) {
      if (placed.has(f)) continue;
      const share = f.filter((t) => ids.has(t)).length;
      if (share > most) {
        most = share;
        best = f;
      }
    }
    if (best) {
      placed.add(best);
      out.push(best);
    }
  }
  return [...out, ...fresh.filter((f) => !placed.has(f))];
}

/** Easy: the first sets it sees in the rack, without stars or searching. */
function greedyRack(rack: readonly number[], minValue: number): number[][] | null {
  const S: Search = { must: new Int8Array(53), may: countsOf(rack), melds: [], nodes: 0, budget: 0, best: null, rackSize: rack.length, minValue: 0 };
  const melds: number[][] = [];
  for (let x = 0; x < 52; x++) {
    while (S.may[x] > 0) {
      const m = candidates(S, x, true)[0];
      if (!m || !take(S, m)) break;
      melds.push(m);
    }
  }
  if (!melds.length || sum(melds.map(meldValue)) < minValue) return null;
  return melds;
}

const SEARCH_BUDGET: Record<NumberTilesLevel, number> = { easy: 0, medium: 1500, hard: 3000 };
const REBUILD_BUDGET = 2500;
const REBUILD_TILES = 24;

/** The computer's play for player p at a level: the table it would leave, or null to draw. */
export function ntCpuPlay(s: NumberTilesState, p: number, level: NumberTilesLevel): number[][] | null {
  const rack = s.racks[p];
  const opening = s.opening && !s.opened[p];
  const rng = createRng(`${s.seed}|${s.plies}`).fork('number-tiles-cpu');
  // Easy sometimes misses a play and draws.
  if (level === 'easy' && rng.int(100) < 30) return null;
  const minValue = opening ? NT_OPEN_MIN : 0;
  let own: number[][] | null;
  if (level === 'easy') own = greedyRack(rack, minValue);
  else {
    const S: Search = { must: new Int8Array(53), may: countsOf(rack), melds: [], nodes: 0, budget: SEARCH_BUDGET[level], best: null, rackSize: rack.length, minValue };
    dfs(S, 0, 0);
    own = S.best?.melds ?? null;
  }
  let best: number[][] | null = null;
  if (opening) {
    if (own) best = toTiles(s, s.table, [...s.table.map((set) => set.map(ntKind)), ...own], rack);
  } else {
    // The table as it is, with the rack's sets and then single tiles laid onto it.
    const may = countsOf(rack);
    for (const m of own ?? []) for (const x of m) may[x]--;
    const grown = s.table.map((set) => set.map(ntKind));
    const laid = layOff(may, grown, level === 'easy' ? 1 : Infinity);
    if (own?.length || laid) best = toTiles(s, s.table, [...grown, ...(own ?? [])], rack);
    if (level === 'hard') {
      const rebuilt = rebuild(s, p);
      if (rebuilt && (!best || laidCount(s, rebuilt) > laidCount(s, best))) best = rebuilt;
    }
  }
  return best && ntCheckTable(s, p, best).ok ? best : null;
}

const laidCount = (s: NumberTilesState, table: readonly number[][]) => table.reduce((a, set) => a + set.length, 0) - s.table.reduce((a, set) => a + set.length, 0);

/** Hard: takes apart the table sets nearest its rack and rebuilds them with as many rack tiles as it can. */
function rebuild(s: NumberTilesState, p: number): number[][] | null {
  const rack = s.racks[p].filter((t) => !ntIsStar(t));
  const near = (set: number[]) => {
    let score = 0;
    for (const t of set) {
      if (ntIsStar(t)) continue;
      for (const r of rack) {
        if (ntNumber(r) === ntNumber(t) && ntColour(r) !== ntColour(t)) score += 2;
        else if (ntColour(r) === ntColour(t) && Math.abs(ntNumber(r) - ntNumber(t)) <= 2) score += 2;
      }
    }
    return score / set.length;
  };
  const ranked = s.table.map((set, i) => ({ set, i, score: near(set) })).filter((x) => x.score > 0);
  ranked.sort((a, b) => b.score - a.score || a.i - b.i);
  const open: number[][] = [];
  let size = 0;
  for (const r of ranked) {
    if (size + r.set.length > REBUILD_TILES) continue;
    open.push(r.set);
    size += r.set.length;
  }
  if (!open.length) return null;
  const S: Search = { must: countsOf(open.flat()), may: countsOf(s.racks[p]), melds: [], nodes: 0, budget: REBUILD_BUDGET, best: null, rackSize: s.racks[p].length, minValue: 0 };
  dfs(S, 0, 0);
  if (!S.best) return null;
  return toTiles(s, open, S.best.melds, s.racks[p]);
}

function cpuTurns(state: NumberTilesState): NumberTilesState {
  let s = state;
  while (!s.over && s.turn !== 0) {
    const p = s.turn;
    const table = ntCpuPlay(s, p, s.level);
    s = (table && play(s, p, table)) || draw(s, p);
  }
  return s;
}

/** What the computer would do in your seat at a level (tests and hints). */
export function ntSuggest(s: NumberTilesState, level: NumberTilesLevel = s.level): NumberTilesAction {
  const table = ntCpuPlay(s, 0, level);
  return table ? { type: 'PLAY', payload: { table } } : { type: 'DRAW', payload: NONE };
}

// ---------------------------------------------------------------- The rules

export const numberTilesRules: GameRules<NumberTilesConfig, NumberTilesState, NumberTilesAction, NumberTilesResult> = {
  gameId: NUMBER_TILES_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, OPPONENT_OPTION, ruleSwitch('opening', 'First play worth 30'), ruleSwitch('stars', 'Star tiles')],
  // The device holds the seed: the order of the pool and the computers' racks.
  soloRanked: false,

  parseConfig(input) {
    const config = asConfigRecord(input);
    const opponents = config.opponents ?? 1;
    if (opponents !== 1 && opponents !== 2 && opponents !== 3) throw new Error('opponents must be 1, 2 or 3');
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      opponents,
      opening: readBool(config, 'opening', true),
      stars: readBool(config, 'stars', true),
    };
  },

  init(seed, config) {
    const rng = createRng(seed).fork('number-tiles-deal');
    const tiles = rng.shuffle(Array.from({ length: config.stars ? NT_TILES : 104 }, (_, i) => i));
    const players = config.opponents + 1;
    const racks = Array.from({ length: players }, (_, i) => ntSortRack(tiles.slice(i * NT_RACK, (i + 1) * NT_RACK)));
    return {
      ...config,
      seed,
      racks,
      table: [],
      pool: tiles.slice(players * NT_RACK),
      opened: racks.map(() => !config.opening),
      turn: 0,
      passes: 0,
      plies: 0,
      moves: 0,
      log: [],
      logCount: 0,
      stats: { laid: 0, points: 0, rearranged: 0, stars: 0, draws: 0 },
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload): NumberTilesAction | null {
    if (type === 'DRAW') return { type, payload: NONE };
    if (type !== 'PLAY' || !isRecord(payload) || !Array.isArray(payload.table) || payload.table.length > MAX_SETS) return null;
    const table: number[][] = [];
    for (const set of payload.table as unknown[]) {
      if (!Array.isArray(set) || set.length < 1 || set.length > 13) return null;
      if (!set.every((t) => typeof t === 'number' && Number.isInteger(t) && t >= 0 && t < NT_TILES)) return null;
      table.push((set as number[]).slice());
    }
    return { type, payload: { table } };
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    if (state.over || state.turn !== 0) return state;
    const next = action.type === 'DRAW' ? draw(state, 0) : play(state, 0, action.payload.table);
    if (!next) return state;
    return cpuTurns({ ...next, moves: state.moves + 1 });
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    const bonus = state.outcome === 'win' ? 300 : state.outcome === 'draw' ? 100 : 0;
    const take = state.outcome === 'win' ? sum((state.finalRacks ?? []).slice(1)) : 0;
    return Math.round((bonus + state.stats.points + take) * LEVEL_MULTIPLIER[state.level] * (1 + 0.2 * (state.opponents - 1)));
  },

  progress(state) {
    if (state.over) return 1;
    const dealt = (state.opponents + 1) * NT_RACK;
    const total = (state.stars ? NT_TILES : 104) - dealt;
    const drawn = (total - state.pool.length) / Math.max(1, total);
    const laid = state.stats.laid / Math.max(NT_RACK, state.stats.laid + state.racks[0].length);
    return Math.min(0.95, Math.max(drawn, laid));
  },

  achievements: [
    { id: 'number_tiles_first_win', name: 'Bare rack', description: 'Win a game of Number Tiles', earned: (r) => r.outcome === 'win' },
    { id: 'number_tiles_rebuilder', name: 'Table builder', description: 'Win a game in which you rebuilt sets already on the table', earned: (r) => r.outcome === 'win' && r.rearranged > 0 },
    { id: 'number_tiles_stars', name: 'Two stars', description: 'Lay both star tiles in one game', earned: (r) => r.stars >= 2 },
    { id: 'number_tiles_hard_table', name: 'Head of the table', description: 'Beat three computer players on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && r.opponents === 3 },
  ],

  result: (state) => ({
    outcome: state.outcome ?? 'draw',
    place: state.place ?? 1,
    laid: state.stats.laid,
    points: state.stats.points,
    rackLeft: ntRackTotal(state.racks[0]),
    rearranged: state.stats.rearranged,
    stars: state.stats.stars,
    opponents: state.opponents,
    level: state.level,
  }),

  limits: {
    maxActions: 600,
    maxDurationMs: () => 3 * 60 * 60 * 1000,
    minActionIntervalMs: 150,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  view: hideNumberTiles,
};

/** What you may see: the pool and, until the end, the computers' racks are face down; the seed is hidden. */
export function hideNumberTiles(state: NumberTilesState): NumberTilesState {
  return {
    ...state,
    seed: '',
    elapsedMs: 0,
    racks: state.racks.map((r, i) => (i === 0 || state.over ? r : r.map(() => -1))),
    pool: state.pool.map(() => -1),
  };
}
