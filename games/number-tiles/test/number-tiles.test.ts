import { describe, expect, it } from 'vitest';
import {
  hideNumberTiles,
  NT_OPEN_MIN,
  NT_RACK,
  NT_STAR,
  NT_TILES,
  ntArrange,
  ntArrangeKinds,
  ntCheckTable,
  ntColour,
  ntCpuPlay,
  ntIsRun,
  ntKind,
  ntNumber,
  ntRackTotal,
  ntSetPoints,
  ntSetValues,
  ntSuggest,
  numberTilesRules as rules,
  NumberTilesLevel,
  NumberTilesState,
} from '../src';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const SUN = 0;
const SEA = 1;
const LEAF = 2;
const PLUM = 3;
/** A number tile: colour, number, copy. */
const T = (c: number, n: number, copy = 0) => (c * 13 + n - 1) * 2 + copy;
const STAR = 104;
const STAR2 = 105;

/** A position: the table and racks given, everyone opened unless said, your turn. */
function at(table: number[][], racks: number[][], extra: Partial<NumberTilesState> = {}): NumberTilesState {
  const base = rules.init('pos', rules.parseConfig({ opponents: racks.length - 1 }));
  const used = new Set([...table.flat(), ...racks.flat()]);
  return { ...base, table, racks, pool: base.pool.concat(base.racks.flat()).filter((t) => !used.has(t)), opened: racks.map(() => true), ...extra };
}
const playAction = (table: number[][]) => rules.parseAction('PLAY', { table })!;
const drawAction = rules.parseAction('DRAW', {})!;

function finishGame(seed: string, config: Record<string, unknown>, me: NumberTilesLevel) {
  let s = rules.init(seed, rules.parseConfig(config));
  let worst = 0;
  for (let i = 0; i < 400 && !s.over; i++) {
    const t0 = performance.now();
    const next = rules.reduce(s, ntSuggest(s, me), 0);
    worst = Math.max(worst, performance.now() - t0);
    expect(next).not.toBe(s);
    s = next;
  }
  return { s, worst };
}

describe('number tiles: the tiles and the deal', () => {
  it('deals 14 tiles to each player from 106, numbers 1 to 13 in four colours twice and two stars', () => {
    const kinds = new Map<number, number>();
    for (let t = 0; t < NT_TILES; t++) kinds.set(ntKind(t), (kinds.get(ntKind(t)) ?? 0) + 1);
    expect(kinds.size).toBe(53);
    expect(kinds.get(NT_STAR)).toBe(2);
    for (let k = 0; k < 52; k++) expect(kinds.get(k)).toBe(2);
    expect([ntColour(T(PLUM, 13, 1)), ntNumber(T(PLUM, 13, 1))]).toEqual([3, 13]);
    for (const opponents of [1, 2, 3]) {
      const s = rules.init('deal', rules.parseConfig({ opponents }));
      expect(s.racks).toHaveLength(opponents + 1);
      for (const r of s.racks) expect(r).toHaveLength(NT_RACK);
      const all = [...s.racks.flat(), ...s.pool];
      expect(new Set(all).size).toBe(NT_TILES);
      expect(s.pool).toHaveLength(NT_TILES - NT_RACK * (opponents + 1));
      expect(s.opened.every((o) => !o)).toBe(true);
      expect(s.turn).toBe(0);
    }
  });

  it('reads its config and switches', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', opponents: 1, opening: true, stars: true });
    expect(() => rules.parseConfig({ opponents: 4 })).toThrow();
    expect(() => rules.parseConfig({ opponents: 0 })).toThrow();
    const keys = (rules.options ?? []).map((o) => o.key);
    expect(keys).toEqual(['level', 'opponents', 'opening', 'stars']);
    const noStars = rules.init('x', rules.parseConfig({ stars: false, opponents: 3 }));
    expect([...noStars.racks.flat(), ...noStars.pool].every((t) => t < 104)).toBe(true);
    expect(noStars.pool).toHaveLength(104 - 56);
    expect(rules.init('x', rules.parseConfig({ opening: false })).opened).toEqual([true, true]);
  });

  it('turns away actions it cannot read', () => {
    expect(rules.parseAction('PLAY', {})).toBeNull();
    expect(rules.parseAction('PLAY', { table: [[1, 2, 106]] })).toBeNull();
    expect(rules.parseAction('PLAY', { table: [[1.5]] })).toBeNull();
    expect(rules.parseAction('PLAY', { table: [[]] })).toBeNull();
    expect(rules.parseAction('PLAY', { table: 'x' })).toBeNull();
    expect(rules.parseAction('SHUFFLE', {})).toBeNull();
    expect(rules.parseAction('PLAY', { table: [[1, 2, 3]] })).toEqual({ type: 'PLAY', payload: { table: [[1, 2, 3]] } });
  });
});

describe('number tiles: sets', () => {
  it('knows runs and groups, and lays them out', () => {
    expect(ntArrange([T(SEA, 6), T(SEA, 4), T(SEA, 5)])).toEqual([T(SEA, 4), T(SEA, 5), T(SEA, 6)]);
    expect(ntIsRun([T(SEA, 4), T(SEA, 5), T(SEA, 6)])).toBe(true);
    expect(ntArrange([T(PLUM, 7), T(SUN, 7), T(LEAF, 7)])).toEqual([T(SUN, 7), T(LEAF, 7), T(PLUM, 7)]);
    expect(ntArrange([T(PLUM, 7), T(SUN, 7), T(LEAF, 7), T(SEA, 7)])).not.toBeNull();
    // Not sets: too short, two of a colour in a group, mixed colours in a run, a gap, a repeat.
    expect(ntArrange([T(SEA, 4), T(SEA, 5)])).toBeNull();
    expect(ntArrange([T(SUN, 7), T(SUN, 7, 1), T(LEAF, 7)])).toBeNull();
    expect(ntArrange([T(SEA, 4), T(SUN, 5), T(SEA, 6)])).toBeNull();
    expect(ntArrange([T(SEA, 4), T(SEA, 5), T(SEA, 7)])).toBeNull();
    expect(ntArrange([T(SEA, 4), T(SEA, 5), T(SEA, 5, 1), T(SEA, 6)])).toBeNull();
    // A long run, all thirteen.
    expect(ntArrange(Array.from({ length: 13 }, (_, i) => T(LEAF, i + 1)))).not.toBeNull();
    expect(ntSetPoints([T(SEA, 4), T(SEA, 5), T(SEA, 6)])).toBe(15);
  });

  it('lets a star stand in for a gap or an end', () => {
    expect(ntArrange([T(SEA, 4), STAR, T(SEA, 6)])).toEqual([T(SEA, 4), STAR, T(SEA, 6)]);
    expect(ntSetValues([T(SEA, 4), STAR, T(SEA, 6)])).toEqual([4, 5, 6]);
    // A spare star goes on the high end, or below at 13.
    expect(ntSetValues(ntArrange([T(SEA, 4), T(SEA, 5), STAR])!)).toEqual([4, 5, 6]);
    expect(ntSetValues(ntArrange([T(SEA, 12), T(SEA, 13), STAR])!)).toEqual([11, 12, 13]);
    expect(ntArrange([T(SUN, 9), T(PLUM, 9), STAR])).toEqual([T(SUN, 9), T(PLUM, 9), STAR]);
    expect(ntSetPoints([T(SUN, 9), T(PLUM, 9), STAR])).toBe(27);
    // One tile and two stars: the run is worth more than the group.
    expect(ntArrangeKinds([ntKind(T(SEA, 5)), NT_STAR, NT_STAR])!.values).toEqual([5, 6, 7]);
    expect(ntArrange([STAR, STAR2, T(SEA, 1), T(SEA, 2), T(SEA, 3), T(SEA, 5)])).not.toBeNull();
    expect(ntArrange([STAR, T(SEA, 1), T(SEA, 5)])).toBeNull();
    // A group holds four at most.
    expect(ntArrange([T(SUN, 9), T(SEA, 9), T(LEAF, 9), T(PLUM, 9), STAR])).toBeNull();
  });
});

describe('number tiles: playing', () => {
  const opening = () => at([], [[T(SEA, 9), T(SEA, 10), T(SEA, 11), T(SUN, 2), T(LEAF, 2), T(PLUM, 2), T(SUN, 13)], [T(LEAF, 5), T(LEAF, 6)]], { opened: [false, false] });

  it('wants a first play worth at least 30 from your own rack', () => {
    const s = opening();
    const low = rules.reduce(s, playAction([[T(SUN, 2), T(LEAF, 2), T(PLUM, 2)]]), 0);
    expect(low).toBe(s);
    expect(ntCheckTable(s, 0, [[T(SUN, 2), T(LEAF, 2), T(PLUM, 2)]])).toMatchObject({ ok: false, reason: 'openingLow', points: 6 });
    const play = [[T(SEA, 9), T(SEA, 10), T(SEA, 11)], [T(SUN, 2), T(LEAF, 2), T(PLUM, 2)]];
    expect(ntCheckTable(s, 0, play)).toMatchObject({ ok: true, points: 36 });
    const next = rules.reduce(s, playAction(play), 0);
    expect(next.opened[0]).toBe(true);
    expect(next.racks[0]).toEqual([T(SUN, 13)]);
    expect(next.stats).toMatchObject({ laid: 6, points: 36 });
    expect(next.log.find((e) => e.by === 0)).toMatchObject({ kind: 'play', opened: true, points: 36 });
    expect(NT_OPEN_MIN).toBe(30);
  });

  it('keeps the table’s sets as they were until your first play is made', () => {
    const s = at([[T(SUN, 10), T(SUN, 11), T(SUN, 12)]], [[T(SUN, 13), T(SEA, 10), T(SEA, 11), T(SEA, 12)], [T(LEAF, 1)]], { opened: [false, true] });
    expect(ntCheckTable(s, 0, [[T(SUN, 10), T(SUN, 11), T(SUN, 12), T(SUN, 13)], [T(SEA, 10), T(SEA, 11), T(SEA, 12)]]).reason).toBe('opening');
    expect(ntCheckTable(s, 0, [[T(SUN, 10), T(SUN, 11), T(SUN, 12)], [T(SEA, 10), T(SEA, 11), T(SEA, 12)]])).toMatchObject({ ok: true, points: 33 });
    expect(ntCheckTable(s, 0, [[T(SUN, 10), T(SUN, 11), T(SUN, 12)], [T(SEA, 10), T(SEA, 11), T(SEA, 12), T(SUN, 13)]]).reason).toBe('badSet');
    // Without the opening rule anything goes from the start.
    const free = { ...s, opening: false };
    expect(ntCheckTable(free, 0, [[T(SUN, 10), T(SUN, 11), T(SUN, 12), T(SUN, 13)]]).ok).toBe(true);
  });

  it('lets you add to sets and rebuild the table once you have played', () => {
    const run = [T(SEA, 3), T(SEA, 4), T(SEA, 5), T(SEA, 6)];
    const s = at([run, [T(SUN, 8), T(LEAF, 8), T(PLUM, 8)]], [[T(SEA, 4, 1), T(SEA, 5, 1), T(SEA, 8), T(SUN, 1)], [T(LEAF, 1), T(LEAF, 2)]]);
    // Add a tile to a group.
    const added = ntCheckTable(s, 0, [run, [T(SUN, 8), T(SEA, 8), T(LEAF, 8), T(PLUM, 8)]]);
    expect(added).toMatchObject({ ok: true, laid: [T(SEA, 8)], points: 8, rearranged: false });
    // Split the run in two around your 4 and 5.
    const split = [[T(SEA, 3), T(SEA, 4, 1), T(SEA, 5, 1)], [T(SEA, 4), T(SEA, 5), T(SEA, 6)], [T(SUN, 8), T(LEAF, 8), T(PLUM, 8)]];
    const c = ntCheckTable(s, 0, split);
    expect(c).toMatchObject({ ok: true, rearranged: true });
    expect(c.laid!.sort()).toEqual([T(SEA, 4, 1), T(SEA, 5, 1)].sort());
    const next = rules.reduce(s, playAction(split), 0);
    expect(next.stats.rearranged).toBe(1);
    expect(next.table.slice(0, 3)).toEqual(split);
  });

  it('refuses a table that loses a tile, takes someone else’s, lays nothing or leaves a broken set', () => {
    const run = [T(SEA, 3), T(SEA, 4), T(SEA, 5)];
    const s = at([run], [[T(SEA, 6), T(SUN, 1), T(SUN, 2)], [T(LEAF, 9), T(SEA, 2)]]);
    const cases: Array<[number[][], string]> = [
      [[[T(SEA, 3), T(SEA, 4), T(SEA, 6)]], 'missing'],
      [[[T(SEA, 2), T(SEA, 3), T(SEA, 4), T(SEA, 5)]], 'notYours'],
      [[run], 'noTiles'],
      [[run, [T(SUN, 1), T(SUN, 2)]], 'badSet'],
      [[run, run], 'badSet'],
    ];
    for (const [table, reason] of cases) {
      expect(ntCheckTable(s, 0, table).reason, reason).toBe(reason);
      expect(rules.reduce(s, playAction(table), 0)).toBe(s);
    }
    // And nothing while it is not your turn, or after the end.
    expect(rules.reduce({ ...s, turn: 1 }, playAction([[...run, T(SEA, 6)]]), 0).turn).toBe(1);
    const over = { ...s, over: true };
    expect(rules.reduce(over, drawAction, 0)).toBe(over);
  });

  it('draws one tile from the pool and passes the turn', () => {
    const s = rules.init('draw', rules.parseConfig({ level: 'easy' }));
    const top = s.pool[s.pool.length - 1];
    const next = rules.reduce(s, drawAction, 0);
    expect(next.racks[0]).toContain(top);
    expect(next.log[0]).toMatchObject({ by: 0, kind: 'draw', tiles: [top] });
    expect(next.turn).toBe(0);
    expect(next.plies).toBeGreaterThanOrEqual(2);
    expect(next.stats.draws).toBe(1);
  });

  it('wins when you lay your last tile', () => {
    const s = at([[T(SEA, 3), T(SEA, 4), T(SEA, 5)]], [[T(SEA, 6)], [T(LEAF, 9), T(SUN, 13), STAR]]);
    const next = rules.reduce(s, playAction([[T(SEA, 3), T(SEA, 4), T(SEA, 5), T(SEA, 6)]]), 0);
    expect(next).toMatchObject({ over: true, outcome: 'win', winner: 0, place: 1 });
    expect(next.finalRacks).toEqual([0, 9 + 13 + 30]);
    expect(next.log.at(-1)).toMatchObject({ kind: 'out', winner: 0, points: 52 });
    expect(rules.score(next)).toBe(Math.round((300 + 6 + 52) * 1.5));
    expect(rules.result(next)).toMatchObject({ outcome: 'win', rackLeft: 0, laid: 1 });
    expect(rules.isOver(next)).toBe(true);
    expect(rules.progress(next)).toBe(1);
  });

  it('ends when the pool is empty and everyone passes: the lightest rack wins', () => {
    const s = { ...at([], [[T(SUN, 1), T(SEA, 3)], [T(LEAF, 9), T(PLUM, 12)], [T(SUN, 10)]]), pool: [] };
    const next = rules.reduce(s, drawAction, 0);
    expect(next.over).toBe(true);
    expect(next.log.filter((e) => e.kind === 'pass')).toHaveLength(3);
    expect(next).toMatchObject({ outcome: 'win', winner: 0, place: 1 });
    expect(next.log.at(-1)).toMatchObject({ kind: 'blocked', points: 21 + 10 });
    const lose = { ...at([], [[T(SUN, 13), STAR], [T(LEAF, 1), T(PLUM, 2)]]), pool: [] };
    const lost = rules.reduce(lose, drawAction, 0);
    expect(lost).toMatchObject({ over: true, outcome: 'loss', winner: 1, place: 2 });
    expect(ntRackTotal([T(SUN, 13), STAR])).toBe(43);
    expect(rules.score(lost)).toBe(0);
    const tie = { ...at([], [[T(SUN, 5)], [T(LEAF, 5)]]), pool: [] };
    expect(rules.reduce(tie, drawAction, 0)).toMatchObject({ over: true, outcome: 'draw' });
  });
});

describe('number tiles: the computer', () => {
  it('only rebuilds the table on hard', () => {
    // Your sea 5 fits only by splitting the long run: 3 4 5 | 5 6 7.
    const run = [3, 4, 5, 6, 7].map((n) => T(SEA, n));
    const s = at([run], [[T(LEAF, 1)], [T(SEA, 5, 1), T(SUN, 1), T(PLUM, 12)]], { turn: 1 });
    const hard = ntCpuPlay(s, 1, 'hard');
    expect(hard).not.toBeNull();
    const c = ntCheckTable(s, 1, hard!);
    expect(c).toMatchObject({ ok: true, laid: [T(SEA, 5, 1)], rearranged: true });
    expect(ntCpuPlay(s, 1, 'medium')).toBeNull();
    // Medium still adds a tile to the end of a set.
    const end = at([run], [[T(LEAF, 1)], [T(SEA, 8), T(SUN, 1)]], { turn: 1 });
    expect(ntCheckTable(end, 1, ntCpuPlay(end, 1, 'medium')!)).toMatchObject({ ok: true, laid: [T(SEA, 8)], rearranged: false });
  });

  it('opens with 30 or more from its own rack', () => {
    const s = at([[T(SUN, 1), T(SUN, 2), T(SUN, 3)]], [[T(LEAF, 1)], [T(SEA, 10), T(SEA, 11), T(SEA, 12), T(PLUM, 3), T(SUN, 4)]], { turn: 1, opened: [true, false] });
    for (const level of ['medium', 'hard'] as const) {
      const t = ntCpuPlay(s, 1, level)!;
      const c = ntCheckTable(s, 1, t);
      expect(c.ok, level).toBe(true);
      expect(c.points).toBe(33);
      expect(t[0]).toEqual([T(SUN, 1), T(SUN, 2), T(SUN, 3)]);
    }
    const short = at([], [[T(LEAF, 1)], [T(SEA, 1), T(SEA, 2), T(SEA, 3), T(PLUM, 3)]], { turn: 1, opened: [true, false] });
    expect(ntCpuPlay(short, 1, 'hard')).toBeNull();
  });

  it('plays only legal tables, for any seat and level, through whole games', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      let s = rules.init(`legal-${level}`, rules.parseConfig({ level, opponents: 3 }));
      for (let i = 0; i < 120 && !s.over; i++) {
        for (let p = 0; p < 4; p++) {
          const t = ntCpuPlay(s, p, level);
          if (t) expect(ntCheckTable(s, p, t).ok).toBe(true);
        }
        s = rules.reduce(s, ntSuggest(s, level), 0);
        const all = [...s.racks.flat(), ...s.table.flat(), ...s.pool];
        expect(new Set(all).size).toBe(NT_TILES);
        expect(all).toHaveLength(NT_TILES);
        for (const set of s.table) expect(ntArrange(set)).toEqual(set);
      }
    }
  });

  it('finishes games at every level, hard beats easy, and a move with three hard computers stays fast', () => {
    let hardWins = 0;
    let easyWins = 0;
    let worst = 0;
    const games = 10;
    for (let g = 0; g < games; g++) {
      const a = finishGame(`hve${g}`, { level: 'easy', opponents: 1 }, 'hard');
      expect(a.s.over).toBe(true);
      if (a.s.outcome === 'win') hardWins++;
      const b = finishGame(`evh${g}`, { level: 'hard', opponents: 1 }, 'easy');
      expect(b.s.over).toBe(true);
      if (b.s.outcome === 'win') easyWins++;
    }
    for (let g = 0; g < 4; g++) {
      const c = finishGame(`fast${g}`, { level: 'hard', opponents: 3 }, 'hard');
      expect(c.s.over).toBe(true);
      worst = Math.max(worst, c.worst);
    }
    console.info(`number-tiles: hard (you) beat easy ${hardWins}/${games}, easy (you) beat hard ${easyWins}/${games}; slowest action with three hard computers ${worst.toFixed(1)} ms`);
    expect(hardWins).toBeGreaterThan(easyWins + 3);
    expect(worst).toBeLessThan(100);
  });

  it('rebuilds the table now and then when it plays hard', () => {
    let rebuilt = 0;
    for (let g = 0; g < 3; g++) {
      const { s } = finishGame(`rb${g}`, { level: 'hard', opponents: 2 }, 'medium');
      rebuilt += s.log.filter((e) => e.by > 0 && e.rearranged).length;
    }
    expect(rebuilt).toBeGreaterThan(0);
  });
});

describe('number tiles: replay, view and score', () => {
  it('replays the same game from the same seed', () => {
    const seed = 'replay-nt';
    const { runtime, clock, config } = startGame(rules, seed, { level: 'hard', opponents: 2 });
    for (let i = 0; i < 300 && !runtime.getSnapshot().over; i++) {
      clock.wait(400);
      const a = ntSuggest(runtime.getSnapshot().state as NumberTilesState, 'medium');
      runtime.dispatch(a.type, a.payload);
    }
    expect(runtime.getSnapshot().over).toBe(true);
    expectReplayMatches(runtime, seed, config);
    const one = finishGame('same', { opponents: 2 }, 'medium').s;
    const two = finishGame('same', { opponents: 2 }, 'medium').s;
    expect(two).toEqual(one);
  });

  it('hides the pool, the computers’ racks and the seed', () => {
    const s = rules.init('hide', rules.parseConfig({ opponents: 3 }));
    const v = hideNumberTiles(s);
    expect(v.seed).toBe('');
    expect(v.racks[0]).toEqual(s.racks[0]);
    for (let p = 1; p < 4; p++) expect(v.racks[p]).toEqual(Array(NT_RACK).fill(-1));
    expect(v.pool.every((t) => t === -1)).toBe(true);
    expect(v.pool).toHaveLength(s.pool.length);
    expect(JSON.stringify(v.log)).toBe(JSON.stringify(s.log));
    expect(rules.view).toBe(hideNumberTiles);
    expect(rules.soloRanked).toBe(false);
    // What the computers drew stays hidden in the log too.
    const after = rules.reduce(s, drawAction, 0);
    for (const e of after.log) if (e.by > 0 && e.kind === 'draw') expect(e.tiles).toBeUndefined();
  });

  it('scores by level and table size, with achievements', () => {
    const win = { ...at([[T(SEA, 3), T(SEA, 4), T(SEA, 5)]], [[T(SEA, 6)], [T(LEAF, 9)], [T(LEAF, 8)], [T(LEAF, 7)]]), level: 'hard' as const, opponents: 3 };
    const won = rules.reduce(win, playAction([[T(SEA, 3), T(SEA, 4), T(SEA, 5), T(SEA, 6)]]), 0);
    expect(rules.score(won)).toBe(Math.round((300 + 6 + 24) * 2 * 1.4));
    const result = rules.result(won);
    const names = (rules.achievements ?? []).filter((a) => a.earned(result, rules.score(won))).map((a) => a.id);
    expect(names).toEqual(['number_tiles_first_win', 'number_tiles_hard_table']);
    expect((rules.achievements ?? []).map((a) => a.id)).toHaveLength(4);
    expect(rules.score(rules.init('x', rules.parseConfig({})))).toBe(0);
    expect(rules.rulesVersion).toBe(1);
    expect(rules.race.ranking).toBe('score_then_time');
  });

  it('counts progress as the pool empties or your rack does', () => {
    let s = rules.init('prog', rules.parseConfig({ level: 'easy' }));
    expect(rules.progress(s)).toBe(0);
    let last = 0;
    for (let i = 0; i < 10 && !s.over; i++) {
      s = rules.reduce(s, drawAction, 0);
      const p = rules.progress(s);
      expect(p).toBeGreaterThanOrEqual(last);
      expect(p).toBeLessThanOrEqual(0.95);
      last = p;
    }
    expect(last).toBeGreaterThan(0);
  });
});
