import { describe, expect, it } from 'vitest';
import { hideNumberTiles, numberTilesRules as rules, NumberTilesState, ntSuggest } from '@sagegames/game-number-tiles';
import {
  defaultGuides,
  defaultLabels,
  ntCanPick,
  ntDescribe,
  ntFeed,
  ntSetFaces,
  ntSetLabel,
  ntTileName,
  ntWorkCheck,
  ntWorkMove,
  ntWorkPick,
  ntWorkStart,
  numberTilesEvents,
  numberTilesFrames,
  numberTilesGuide,
  numberTilesStatus,
} from '@sagegames/react-headless';

const T = (c: number, n: number, copy = 0) => (c * 13 + n - 1) * 2 + copy;
const STAR = 104;
const at = (table: number[][], racks: number[][], extra: Partial<NumberTilesState> = {}): NumberTilesState => {
  const base = rules.init('h', rules.parseConfig({ opponents: racks.length - 1 }));
  const used = new Set([...table.flat(), ...racks.flat()]);
  return { ...base, table, racks, pool: [...base.pool, ...base.racks.flat()].filter((t) => !used.has(t)), opened: racks.map(() => true), ...extra };
};

describe('number tiles headless', () => {
  it('has a guide with a note for every switch', () => {
    expect(defaultGuides.game_number_tiles_001).toBe(numberTilesGuide);
    const switches = (rules.options ?? []).filter((o) => o.kind === 'switch');
    expect(switches.map((o) => o.key)).toEqual(['opening', 'stars']);
    for (const o of switches) expect(numberTilesGuide.switches?.[`${o.key}=${String(o.choices[1].value)}`]).toBeDefined();
  });

  it('names tiles and sets, stars by what they stand for', () => {
    expect(ntTileName(T(1, 7), defaultLabels)).toBe('Sea 7');
    expect(ntTileName(STAR, defaultLabels)).toBe('Star tile');
    expect(ntTileName(-1, defaultLabels)).toBe('Face-down tile');
    const run = [T(2, 4), STAR, T(2, 6)];
    expect(ntSetFaces(run)).toEqual([
      { n: 4, colour: 2 },
      { n: 5, colour: 2 },
      { n: 6, colour: 2 },
    ]);
    expect(ntSetLabel(run, defaultLabels)).toBe('Run: Leaf 4, Star tile, standing for Leaf 5, Leaf 6');
    expect(ntSetLabel([T(0, 9), T(3, 9), STAR], defaultLabels)).toBe('Group: Sun 9, Plum 9, Star tile, standing for 9');
    expect(ntSetLabel([T(0, 9), T(3, 8)], defaultLabels)).toBe('Not a set yet: Sun 9, Plum 8');
  });

  it('reports your points, your draw and the end', () => {
    const s = at([[T(1, 3), T(1, 4), T(1, 5)]], [[T(1, 6), T(0, 1)], [T(2, 9), T(2, 10)]]);
    const played = rules.reduce(s, { type: 'PLAY', payload: { table: [[T(1, 3), T(1, 4), T(1, 5), T(1, 6)]] } }, 0);
    expect(numberTilesEvents(s, played)[0]).toEqual({ kind: 'scored', points: 6 });
    const drawn = rules.reduce(s, { type: 'DRAW', payload: {} }, 0);
    expect(numberTilesEvents(s, drawn)[0]).toEqual({ kind: 'cardsPicked', cards: 1 });
    const won = rules.reduce(at([[T(1, 3), T(1, 4), T(1, 5)]], [[T(1, 6)], [T(2, 9)]]), { type: 'PLAY', payload: { table: [[T(1, 3), T(1, 4), T(1, 5), T(1, 6)]] } }, 0);
    expect(numberTilesEvents(s, won).map((e) => e.kind)).toContain('complete');
    expect(numberTilesEvents(s, s)).toEqual([]);
  });

  it('says what to do, and what your built-up table still needs', () => {
    const fresh = rules.init('st', rules.parseConfig({}));
    expect(numberTilesStatus(fresh, defaultLabels)).toBe('Your turn: lay sets from your rack worth at least 30, or draw a tile.');
    expect(numberTilesStatus({ ...fresh, opened: [true, true] }, defaultLabels)).toBe('Your turn: pick tiles to lay, or draw a tile.');
    expect(numberTilesStatus({ ...fresh, turn: 1 }, defaultLabels)).toBe('Computer 1 is playing…');
    expect(numberTilesStatus({ ...fresh, over: true }, defaultLabels)).toBeNull();

    const s = at([], [[T(1, 2), T(1, 3), T(1, 4), T(0, 13), T(1, 13), T(2, 13)], [T(2, 1)]], { opened: [false, true] });
    let work = ntWorkStart(s);
    for (const t of [T(1, 2), T(1, 3), T(1, 4)]) work = ntWorkPick(s, work, t);
    expect(work.picked).toHaveLength(3);
    expect(numberTilesStatus(s, defaultLabels, ntWorkCheck(s, work), work.picked.length)).toBe('Pick tiles from your rack, then New set or a set on the table.');
    work = ntWorkMove(s, work, 'new');
    expect(work.sets).toEqual([[T(1, 2), T(1, 3), T(1, 4)]]);
    expect(work.rack).toHaveLength(3);
    expect(numberTilesStatus(s, defaultLabels, ntWorkCheck(s, work))).toBe('Your first play must be worth at least 30; this is 9.');
    work = ntWorkMove(s, ntWorkPick(s, ntWorkPick(s, work, T(0, 13)), T(1, 13)), 'new');
    expect(numberTilesStatus(s, defaultLabels, ntWorkCheck(s, work))).toBe('Some sets aren’t whole yet.');
    work = ntWorkMove(s, ntWorkPick(s, work, T(2, 13)), 1);
    expect(work.sets[1]).toEqual([T(0, 13), T(1, 13), T(2, 13)]);
    const check = ntWorkCheck(s, work)!;
    expect(check.ok).toBe(true);
    expect(numberTilesStatus(s, defaultLabels, check)).toBe('Ready: your first play, worth 48. Press Play.');
    // Taking tiles back to the rack.
    const back = ntWorkMove(s, ntWorkPick(s, work, T(1, 2)), 'rack');
    expect(back.rack).toContain(T(1, 2));
    expect(ntWorkCheck(s, ntWorkStart(s))).toBeNull();
  });

  it('lets you pick table tiles only once you may rebuild the table', () => {
    const table = [[T(0, 1), T(0, 2), T(0, 3)]];
    const before = at(table, [[T(0, 4)], [T(2, 1)]], { opened: [false, true] });
    expect(ntCanPick(before, ntWorkStart(before), T(0, 2))).toBe(false);
    expect(ntCanPick(before, ntWorkStart(before), T(0, 4))).toBe(true);
    const after = { ...before, opened: [true, true] };
    expect(ntCanPick(after, ntWorkStart(after), T(0, 2))).toBe(true);
    expect(ntCanPick({ ...after, turn: 1 }, ntWorkStart(after), T(0, 4))).toBe(false);
    // Table tiles never go back to the rack.
    const work = ntWorkMove(after, ntWorkPick(after, ntWorkStart(after), T(0, 3)), 'rack');
    expect(work.sets).toEqual(table);
    const added = ntWorkMove(after, ntWorkPick(after, ntWorkStart(after), T(0, 4)), 0);
    expect(ntWorkCheck(after, added)).toMatchObject({ ok: true, laid: [T(0, 4)] });
    expect(numberTilesStatus(after, defaultLabels, ntWorkCheck(after, added))).toBe('Ready: you lay 1 tile. Press Play.');
  });

  it('describes what happened', () => {
    let s = rules.init('feed', rules.parseConfig({ opponents: 2 }));
    for (let i = 0; i < 30 && !s.over; i++) s = rules.reduce(s, ntSuggest(s, 'medium'), 0);
    const feed = ntFeed(s, defaultLabels, 6);
    expect(feed.length).toBeGreaterThan(0);
    for (const e of s.log) expect(ntDescribe(e, defaultLabels)).not.toMatch(/[{}]/);
    expect(ntDescribe({ n: 1, by: 0, kind: 'draw', tiles: [T(3, 12)], table: [], counts: [], pool: 0 }, defaultLabels)).toBe('You drew Plum 12');
    expect(ntDescribe({ n: 1, by: 2, kind: 'play', tiles: [1, 2], rearranged: true, table: [], counts: [], pool: 0 }, defaultLabels)).toBe('Computer 2 rebuilt the table and laid 2 tiles');
  });

  it('plays the computers’ turns back one at a time, ending on the real state', () => {
    let checked = 0;
    for (let g = 0; g < 3; g++) {
      let s = rules.init(`fr${g}`, rules.parseConfig({ opponents: 3, level: 'hard' }));
      for (let i = 0; i < 200 && !s.over; i++) {
        const next = rules.reduce(s, ntSuggest(s, 'medium'), 0);
        for (const [a, b] of [
          [s, next],
          [hideNumberTiles(s), hideNumberTiles(next)],
        ]) {
          const frames = numberTilesFrames(a, b);
          if (!frames) continue;
          checked++;
          expect(frames.at(-1)!.state).toBe(b);
          expect(frames.at(-1)!.ms).toBe(0);
          for (const f of frames.slice(0, -1)) {
            expect(f.state.over).toBe(false);
            expect(f.state.racks).toHaveLength(4);
            expect(f.ms).toBeGreaterThan(0);
          }
          expect(frames.map((f) => f.by)).toContain('cpu');
        }
        s = next;
      }
    }
    expect(checked).toBeGreaterThan(50);
  });
});
