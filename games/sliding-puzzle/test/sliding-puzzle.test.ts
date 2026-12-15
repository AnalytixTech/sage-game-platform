import { describe, expect, it } from 'vitest';
import {
  SLIDING_PICTURES,
  slidingCellFor,
  slidingDistance,
  slidingLine,
  slidingPuzzleRules as rules,
  SlidingPuzzleState,
  slidingSolvable,
  slidingSolved,
} from '@sagegames/game-sliding-puzzle';
import { expectReplayMatches, startGame } from '../../../test/support/harness';
import { solveSliding } from './solver';

const init = (seed: string, config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
const act = (s: SlidingPuzzleState, type: string, payload: unknown, t = 1000) => {
  const a = rules.parseAction(type, payload);
  return a ? rules.reduce(s, a, t) : s;
};

/** Every arrangement reachable from the solved 3 × 3 board, by breadth-first search over gap moves. */
function reachable3(): Set<string> {
  const start = [1, 2, 3, 4, 5, 6, 7, 8, 0];
  const seen = new Set<string>([start.join('')]);
  const queue = [start];
  for (let q = 0; q < queue.length; q++) {
    const tiles = queue[q];
    for (const dir of ['up', 'down', 'left', 'right'] as const) {
      const cell = slidingCellFor(tiles, 3, dir);
      if (cell === null) continue;
      const next = tiles.slice();
      const gap = next.indexOf(0);
      next[gap] = next[cell];
      next[cell] = 0;
      const k = next.join('');
      if (!seen.has(k)) {
        seen.add(k);
        queue.push(next);
      }
    }
  }
  return seen;
}

function permutations(items: number[]): number[][] {
  if (items.length <= 1) return [items];
  const out: number[][] = [];
  items.forEach((x, i) => {
    for (const rest of permutations([...items.slice(0, i), ...items.slice(i + 1)])) out.push([x, ...rest]);
  });
  return out;
}

describe('sliding puzzle solvability', () => {
  it('the parity test matches exactly the 3 × 3 arrangements that can be reached', () => {
    const reach = reachable3();
    expect(reach.size).toBe(181440);
    let agree = 0;
    for (const p of permutations([0, 1, 2, 3, 4, 5, 6, 7, 8])) {
      expect(slidingSolvable(p, 3)).toBe(reach.has(p.join('')));
      agree++;
    }
    expect(agree).toBe(362880);
  });

  it('the parity test holds for 4 × 4 and 5 × 5 boards after random play, and fails after one swap', () => {
    for (const size of [4, 5]) {
      let tiles = Array.from({ length: size * size }, (_, i) => (i + 1) % (size * size));
      let r = 7;
      for (let k = 0; k < 500; k++) {
        r = (r * 1103515245 + 12345) % 2147483648;
        const cell = slidingCellFor(tiles, size, (['up', 'down', 'left', 'right'] as const)[r % 4]);
        if (cell === null) continue;
        tiles = tiles.slice();
        const gap = tiles.indexOf(0);
        tiles[gap] = tiles[cell];
        tiles[cell] = 0;
        expect(slidingSolvable(tiles, size)).toBe(true);
      }
      const [a, b] = tiles.map((t, i) => (t ? i : -1)).filter((i) => i >= 0);
      const swapped = tiles.slice();
      [swapped[a], swapped[b]] = [swapped[b], swapped[a]];
      expect(slidingSolvable(swapped, size)).toBe(false);
    }
  });

  it('every generated shuffle on every level passes the parity test and is well mixed', () => {
    for (const level of ['easy', 'medium', 'hard'] as const)
      for (let i = 0; i < 40; i++) {
        const s = init(`gen-${level}-${i}`, { level });
        expect(slidingSolvable(s.tiles, s.size)).toBe(true);
        expect(slidingSolved(s.tiles)).toBe(false);
        expect([...s.tiles].sort((x, y) => x - y)).toEqual(Array.from({ length: s.size * s.size }, (_, k) => k));
        expect(slidingDistance(s.tiles, s.size)).toBeGreaterThan(s.size * 2);
      }
  });

  it('a solver finds a way back for generated 3 × 3 and 4 × 4 puzzles, and playing it solves the game', () => {
    for (const [level, weight, count] of [['easy', 1, 8], ['medium', 4, 4]] as const)
      for (let i = 0; i < count; i++) {
        let s = init(`solve-${level}-${i}`, { level });
        const path = solveSliding(s.tiles, s.size, weight);
        expect(path).not.toBeNull();
        for (const cell of path!) s = act(s, 'SLIDE', { cell });
        expect(s.completed).toBe(true);
        expect(s.moves).toBe(path!.length);
        expect(s.score).toBeGreaterThan(0);
      }
  });

  it('a solver also finds a way back for a 5 × 5 puzzle', () => {
    let s = init('solve-hard', { level: 'hard' });
    const path = solveSliding(s.tiles, s.size, 6, 600000);
    expect(path).not.toBeNull();
    for (const cell of path!) s = act(s, 'SLIDE', { cell });
    expect(s.completed).toBe(true);
  });
});

describe('sliding puzzle moves', () => {
  it('tapping a tile in line with the gap slides the whole line; others do nothing', () => {
    const s = { ...init('line', { level: 'medium' }), tiles: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0] };
    expect(slidingLine(s.tiles, 4, 12)).toEqual([14, 13, 12]);
    const next = act(s, 'SLIDE', { cell: 12 });
    expect(next.tiles.slice(12)).toEqual([0, 13, 14, 15]);
    expect(next.moves).toBe(3);
    expect(next.slides).toBe(1);
    expect(next.lastSlid).toEqual([15, 14, 13]);
    expect(act(next, 'SLIDE', { cell: 5 })).toBe(next); // not in line with the gap
    expect(act(next, 'SLIDE', { cell: 12 })).toBe(next); // the gap itself
    expect(act(next, 'SLIDE', { cell: 99 })).toBe(next);
    const up = act(next, 'SLIDE', { cell: 0 });
    expect(up.tiles.filter((_, i) => i % 4 === 0)).toEqual([0, 1, 5, 9]);
  });

  it('arrow keys move the tile next to the gap that way, and stop at the edge', () => {
    const solvedish = [1, 2, 3, 4, 5, 6, 7, 0, 8];
    const s = { ...init('keys', { level: 'easy' }), tiles: solvedish };
    expect(act(s, 'MOVE', { dir: 'up' })).toBe(s); // nothing below the gap
    const left = act(s, 'MOVE', { dir: 'left' });
    expect(left.tiles).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 0]);
    expect(left.completed).toBe(true);
    expect(rules.isOver(left)).toBe(true);
    expect(act(left, 'MOVE', { dir: 'right' })).toBe(left); // nothing moves after the end
    const down = act(s, 'MOVE', { dir: 'down' });
    expect(down.tiles).toEqual([1, 2, 3, 4, 0, 6, 7, 5, 8]);
  });

  it('rejects bad actions', () => {
    expect(rules.parseAction('SLIDE', { cell: -1 })).toBeNull();
    expect(rules.parseAction('SLIDE', { cell: 1.5 })).toBeNull();
    expect(rules.parseAction('SLIDE', 'x')).toBeNull();
    expect(rules.parseAction('MOVE', { dir: 'north' })).toBeNull();
    expect(rules.parseAction('JUMP', {})).toBeNull();
  });

  it('scores fewer moves higher, with progress counting tiles in place', () => {
    const base = { ...init('score', { level: 'easy' }), tiles: [1, 2, 3, 4, 5, 6, 7, 0, 8] };
    const quick = act(base, 'MOVE', { dir: 'left' });
    const slow = act({ ...base, moves: 100 }, 'MOVE', { dir: 'left' });
    expect(quick.score).toBeGreaterThan(slow.score);
    expect(rules.progress(base)).toBeCloseTo(7 / 8);
    expect(rules.progress(quick)).toBe(1);
  });
});

describe('sliding puzzle setup and switches', () => {
  it('level sets the size; same seed gives the same puzzle', () => {
    expect(init('a', { level: 'easy' }).size).toBe(3);
    expect(init('a', { level: 'medium' }).size).toBe(4);
    expect(init('a', { level: 'hard' }).size).toBe(5);
    expect(init('same')).toEqual(init('same'));
    expect(init('same').tiles).not.toEqual(init('other').tiles);
  });

  it('switch: picture tiles choose one of our drawings; off shows numbers', () => {
    expect(init('pic').picture).toBeNull();
    const seen = new Set<number>();
    for (let i = 0; i < 30; i++) {
      const p = init(`pic-${i}`, { pictureTiles: true }).picture;
      expect(p).not.toBeNull();
      seen.add(p!);
    }
    expect(seen.size).toBeGreaterThan(1);
    for (const pic of SLIDING_PICTURES) expect(pic.svg).not.toMatch(/script|href|url\(|on[a-z]+=/i);
  });

  it('options and config parsing', () => {
    expect(rules.options!.map((o) => o.key)).toEqual(['level', 'pictureTiles']);
    expect(rules.parseConfig({})).toEqual({ level: 'medium', pictureTiles: false });
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
    expect(() => rules.parseConfig({ pictureTiles: 'yes' })).toThrow();
  });

  it('view hides the seed; solo play is unranked', () => {
    const s = init('view');
    const v = rules.view!(s);
    expect(v.seed).toBe('');
    expect(v.tiles).toEqual(s.tiles);
    expect(rules.soloRanked).toBe(false);
  });

  it('a whole game replays identically and earns its badges', () => {
    const seed = 'replay';
    const { runtime, clock, config } = startGame(rules, seed, { level: 'easy', pictureTiles: true });
    const s = runtime.getSnapshot().state;
    for (const cell of solveSliding(s.tiles, s.size, 1)!) {
      clock.wait(400);
      runtime.dispatch('SLIDE', { cell });
    }
    expect(runtime.getSnapshot().over).toBe(true);
    const out = expectReplayMatches(runtime, seed, config);
    expect(out.result.solved).toBe(true);
    const earned = (id: string) => rules.achievements!.find((a) => a.id === id)!.earned(out.result, out.score);
    expect(earned('sliding_solved')).toBe(true);
    expect(earned('sliding_par')).toBe(true);
    expect(earned('sliding_painter')).toBe(true);
    expect(earned('sliding_grand')).toBe(false);
  });

  it('random taps and keys stay consistent and replay identically', () => {
    const seed = 'random';
    const { runtime, clock, config } = startGame(rules, seed, { level: 'hard' });
    for (let k = 0; k < 300; k++) {
      clock.wait(100);
      if (k % 3 === 0) runtime.dispatch('MOVE', { dir: (['up', 'down', 'left', 'right'] as const)[(k * 7) % 4] });
      else runtime.dispatch('SLIDE', { cell: (k * 13) % 25 });
    }
    const st = runtime.getSnapshot().state;
    expect([...st.tiles].sort((x, y) => x - y)).toEqual(Array.from({ length: 25 }, (_, i) => i));
    expect(slidingSolvable(st.tiles, 5)).toBe(true);
    expectReplayMatches(runtime, seed, config);
  });
});
