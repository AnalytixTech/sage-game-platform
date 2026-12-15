import { describe, expect, it } from 'vitest';
import {
  MAHJONG_CLEAR_BONUS,
  MAHJONG_LAYOUTS,
  MAHJONG_MAX_SHUFFLES,
  MAHJONG_PAIR_POINTS,
  mahjongFacesMatch,
  mahjongIsFree,
  mahjongLinks,
  mahjongOpenPairs,
  mahjongSolitaireRules as rules,
  MahjongSolitaireState,
  mahjongSolve,
} from '@sagegames/game-mahjong-solitaire';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const init = (seed: string, config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
const act = (s: MahjongSolitaireState, type: string, payload: unknown = {}, t = 1000) => {
  const a = rules.parseAction(type, payload);
  return a ? rules.reduce(s, a, t) : s;
};

/** Play the deal's own solution pair by pair; every pair must be legal when played. */
function playSolution(s: MahjongSolitaireState): MahjongSolitaireState {
  for (const [a, b] of s.solution) {
    expect(mahjongIsFree(s, a)).toBe(true);
    expect(mahjongIsFree(s, b)).toBe(true);
    const next = act(s, 'MATCH', { a, b });
    expect(next).not.toBe(s);
    s = next;
  }
  return s;
}

describe('mahjong solitaire layouts', () => {
  it.each(MAHJONG_LAYOUTS.map((l) => [l.id, l] as const))('%s has an even number of tiles that never overlap in a layer', (_id, layout) => {
    expect(layout.slots.length % 2).toBe(0);
    expect(layout.slots.length).toBeLessThanOrEqual(144);
    for (let i = 0; i < layout.slots.length; i++)
      for (let j = i + 1; j < layout.slots.length; j++) {
        const a = layout.slots[i];
        const b = layout.slots[j];
        if (a.z === b.z) expect(Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2).toBe(false);
      }
  });

  it('has two layouts for each level, and hard ones use the full 144 tiles', () => {
    for (const level of ['easy', 'medium', 'hard']) expect(MAHJONG_LAYOUTS.filter((l) => l.level === level)).toHaveLength(2);
    MAHJONG_LAYOUTS.filter((l) => l.level === 'hard').forEach((l) => expect(l.slots.length).toBe(144));
  });
});

describe('mahjong solitaire deals', () => {
  it('every deal on every level can be cleared (its own solution plays to the end)', () => {
    for (const level of ['easy', 'medium', 'hard'] as const)
      for (let i = 0; i < 12; i++) {
        const s = init(`solve-${level}-${i}`, { level });
        expect(s.solution).toHaveLength(s.pairsTotal);
        const end = playSolution(s);
        expect(end.completed).toBe(true);
        expect(end.faces.every((f) => f < 0)).toBe(true);
        expect(end.score).toBe(s.pairsTotal * MAHJONG_PAIR_POINTS + MAHJONG_CLEAR_BONUS);
      }
  });

  it('the search solver also clears small deals on its own', () => {
    for (let i = 0; i < 8; i++) {
      const s = init(`search-${i}`, { level: 'easy' });
      const path = mahjongSolve(s, 50000);
      expect(path).not.toBeNull();
      let t = s;
      for (const [a, b] of path!) t = act(t, 'MATCH', { a, b });
      expect(t.completed).toBe(true);
    }
  });

  it('uses each face as a full set would (pairs match, four of a kind at most)', () => {
    const s = init('faces', { level: 'hard' });
    const counts = new Map<number, number>();
    s.faces.forEach((f) => counts.set(f, (counts.get(f) ?? 0) + 1));
    for (const [face, n] of counts) expect(n).toBeLessThanOrEqual(face >= 34 ? 1 : 4);
    for (const [a, b] of s.solution) expect(mahjongFacesMatch(s.faces[a], s.faces[b])).toBe(true);
  });

  it('is deterministic per seed, and level picks the layout size', () => {
    expect(init('same')).toEqual(init('same'));
    expect(init('same').faces).not.toEqual(init('other').faces);
    expect(init('lv', { level: 'easy' }).slots.length).toBeLessThan(60);
    expect(init('lv', { level: 'medium' }).slots.length).toBeGreaterThan(80);
    expect(init('lv', { level: 'hard' }).slots.length).toBe(144);
  });
});

describe('mahjong solitaire moves', () => {
  it('rejects blocked tiles, tiles that do not match, removed tiles and bad payloads', () => {
    const s = init('moves', { level: 'easy' });
    const links = mahjongLinks(s.layout, s.slots);
    const covered = s.slots.findIndex((_, i) => links.above[i].length > 0);
    const other = s.faces.findIndex((f, i) => i !== covered && mahjongFacesMatch(f, s.faces[covered]));
    expect(act(s, 'MATCH', { a: covered, b: other })).toBe(s);
    const free = s.faces.map((_, i) => i).filter((i) => mahjongIsFree(s, i));
    const x = free[0];
    const y = free.find((i) => !mahjongFacesMatch(s.faces[i], s.faces[x]))!;
    expect(act(s, 'MATCH', { a: x, b: y })).toBe(s);
    expect(rules.parseAction('MATCH', { a: 1, b: 1 })).toBeNull();
    expect(rules.parseAction('MATCH', { a: -1, b: 2 })).toBeNull();
    expect(rules.parseAction('MATCH', { a: 'x', b: 2 })).toBeNull();
    expect(rules.parseAction('JUMP', {})).toBeNull();
    expect(act(s, 'MATCH', { a: 9999, b: 0 })).toBe(s);
    const [a, b] = s.solution[0];
    const after = act(s, 'MATCH', { a, b });
    expect(act(after, 'MATCH', { a, b })).toBe(after);
  });

  it('undo puts the last pair back and costs a little', () => {
    const s = init('undo', { level: 'easy' });
    expect(act(s, 'UNDO')).toBe(s);
    const [a, b] = s.solution[0];
    const one = act(s, 'MATCH', { a, b });
    const back = act(one, 'UNDO');
    expect(back.faces).toEqual(s.faces);
    expect(back.undos).toBe(1);
    expect(back.score).toBeLessThan(s.score);
    expect(back.history).toHaveLength(0);
  });

  it('a hint points at a pair that can be taken, and is cleared by the next move', () => {
    const s = init('hint', { level: 'medium' });
    const h = act(s, 'HINT');
    expect(h.hintsUsed).toBe(1);
    expect(h.hint).not.toBeNull();
    const [a, b] = h.hint!;
    expect(mahjongOpenPairs(h).some(([x, y]) => (x === a && y === b) || (x === b && y === a))).toBe(true);
    const next = act(h, 'MATCH', { a, b });
    expect(next.hint).toBeNull();
  });

  it('a shuffle mixes the tiles left, keeps them clearable, and is limited', () => {
    let s = init('shuffle', { level: 'easy' });
    for (const [a, b] of s.solution.slice(0, 6)) s = act(s, 'MATCH', { a, b });
    const sorted = (f: number[]) => f.filter((x) => x >= 0).sort((x, y) => x - y);
    for (let i = 0; i < MAHJONG_MAX_SHUFFLES; i++) {
      const next = act(s, 'SHUFFLE');
      expect(next.shufflesUsed).toBe(i + 1);
      expect(sorted(next.faces)).toEqual(sorted(s.faces));
      expect(next.faces.map((f) => f >= 0)).toEqual(s.faces.map((f) => f >= 0));
      expect(next.solution.length).toBe(next.pairsTotal - next.history.length);
      s = next;
    }
    expect(act(s, 'SHUFFLE')).toBe(s);
    expect(playSolution(s).completed).toBe(true);
  });

  it('switch: with shuffles off, Shuffle does nothing', () => {
    const s = init('noshuffle', { level: 'easy', shuffles: false });
    expect(s.shufflesAllowed).toBe(false);
    expect(act(s, 'SHUFFLE')).toBe(s);
    expect(act(init('noshuffle', { level: 'easy' }), 'SHUFFLE').shufflesUsed).toBe(1);
  });
});

describe('mahjong solitaire end of game', () => {
  /** Four tiles left in the corners of the bottom layer: one pair (faces 0) and two odd tiles. */
  function nearlyStuck(shuffles: boolean): { s: MahjongSolitaireState; a: number; b: number } {
    const base = init('corners', { level: 'easy', shuffles });
    const bottom = base.slots.map((slot, i) => ({ ...slot, i })).filter((slot) => slot.z === 0);
    const minX = Math.min(...bottom.map((t) => t.x));
    const maxX = Math.max(...bottom.map((t) => t.x));
    const minY = Math.min(...bottom.map((t) => t.y));
    const maxY = Math.max(...bottom.map((t) => t.y));
    const at = (x: number, y: number) => bottom.find((t) => t.x === x && t.y === y)!.i;
    const [a, b, x, y] = [at(minX, minY), at(maxX, maxY), at(maxX, minY), at(minX, maxY)];
    const faces = base.faces.map(() => -1);
    faces[a] = 0;
    faces[b] = 0;
    faces[x] = 1;
    faces[y] = 2;
    return { s: { ...base, faces }, a, b };
  }

  it('a stuck table ends the game without shuffles, and offers a shuffle with them', () => {
    for (const shuffles of [false, true]) {
      const { s, a, b } = nearlyStuck(shuffles);
      expect(act(s, 'HINT').hint).toEqual([a, b]);
      const after = act(s, 'MATCH', { a, b });
      expect(after.stuck).toBe(true);
      expect(after.lost).toBe(!shuffles);
      expect(rules.isOver(after)).toBe(!shuffles);
      expect(act(after, 'HINT')).toBe(after); // nothing to hint
      if (shuffles) {
        // Two odd tiles can never be cleared: the shuffle still mixes them, and the game is lost once shuffles run out.
        let t = after;
        for (let i = 0; i < MAHJONG_MAX_SHUFFLES; i++) t = act(t, 'SHUFFLE');
        expect(t.lost).toBe(true);
      }
    }
  });

  it('clearing the table ends the game and replays identically', () => {
    const seed = 'replay';
    const { runtime, clock, config } = startGame(rules, seed, { level: 'easy' });
    const s = runtime.getSnapshot().state;
    runtime.dispatch('HINT', {});
    for (const [a, b] of s.solution) {
      clock.wait(800);
      runtime.dispatch('MATCH', { a, b });
    }
    const snap = runtime.getSnapshot();
    expect(snap.over).toBe(true);
    expect(snap.state.completed).toBe(true);
    const out = expectReplayMatches(runtime, seed, config);
    expect(out.result.cleared).toBe(true);
    expect(rules.achievements!.find((x) => x.id === 'mahjong_cleared')!.earned(out.result, out.score)).toBe(true);
    expect(rules.achievements!.find((x) => x.id === 'mahjong_unaided')!.earned(out.result, out.score)).toBe(false);
  });

  it('view hides the solution and the seed; solo play is unranked', () => {
    const s = init('view');
    const v = rules.view!(s);
    expect(v.solution).toEqual([]);
    expect(v.seed).toBe('');
    expect(v.faces).toEqual(s.faces);
    expect(rules.soloRanked).toBe(false);
  });

  it('options: level and a shuffle switch', () => {
    expect(rules.options!.map((o) => o.key)).toEqual(['level', 'shuffles']);
    expect(rules.parseConfig({})).toEqual({ level: 'medium', shuffles: true });
    expect(() => rules.parseConfig({ shuffles: 'yes' })).toThrow();
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
  });
});

describe('mahjong solitaire random play', () => {
  it('random legal play with hints, undos and shuffles stays consistent and replays identically', () => {
    for (const level of ['easy', 'hard'] as const) {
      const seed = `random-${level}`;
      const { runtime, clock, config } = startGame(rules, seed, { level });
      let k = 0;
      while (!runtime.getSnapshot().over && k++ < 400) {
        const s = runtime.getSnapshot().state;
        clock.wait(300);
        const open = mahjongOpenPairs(s);
        if (k % 17 === 0) runtime.dispatch('UNDO', {});
        else if (k % 23 === 0) runtime.dispatch('HINT', {});
        else if (!open.length) runtime.dispatch('SHUFFLE', {});
        else {
          const [a, b] = open[k % open.length];
          runtime.dispatch('MATCH', { a, b });
        }
      }
      const out = expectReplayMatches(runtime, seed, config);
      expect(out.score).toBeGreaterThanOrEqual(0);
      expect(out.result.pairsRemoved).toBeLessThanOrEqual(out.result.pairsTotal);
    }
  });

  it('a hint on the biggest table takes well under 100 ms', () => {
    let slowest = 0;
    for (let i = 0; i < 6; i++) {
      const s = init(`fast-${i}`, { level: 'hard' });
      const t = performance.now();
      act(s, 'HINT');
      slowest = Math.max(slowest, performance.now() - t);
    }
    expect(slowest).toBeLessThan(100);
  });
});
