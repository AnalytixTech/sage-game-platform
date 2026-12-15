import { describe, expect, it } from 'vitest';
import {
  NUMBER_MERGE_DIRS,
  numberMergeCanMove,
  numberMergeGrid,
  numberMergeMoves,
  numberMergeRules,
  NumberMergeDir,
  NumberMergeState,
  NumberMergeTile,
  slideTiles,
} from '@sagegames/game-number-merge';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const rules = numberMergeRules;
const tilesOf = (grid: number[]): NumberMergeTile[] => grid.flatMap((value, cell) => (value ? [{ id: cell + 1, value, cell }] : []));
const gridAfter = (grid: number[], size: number, dir: NumberMergeDir) => numberMergeGrid({ tiles: slideTiles(tilesOf(grid), size, dir, 100).tiles, size });
const move = (s: NumberMergeState, dir: NumberMergeDir, t = 0) => rules.reduce(s, { type: 'MOVE', payload: { dir } }, t);

/** A simple corner player: the move that merges most, preferring down, left, right, then up. */
function cornerMove(s: NumberMergeState): NumberMergeDir | null {
  const order: NumberMergeDir[] = ['down', 'left', 'right', 'up'];
  let best: NumberMergeDir | null = null;
  let bestScore = -Infinity;
  for (const dir of order) {
    const out = slideTiles(s.tiles, s.size, dir, 0);
    if (!out.moved) continue;
    const score = out.gain * 2 + (s.size * s.size - out.tiles.length) - (dir === 'up' ? 1000 : dir === 'right' ? 5 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = dir;
    }
  }
  return best;
}

function playOut(seed: string, config: Record<string, unknown>, limit = 5000) {
  let s = rules.init(seed, rules.parseConfig(config));
  let t = 0;
  for (let i = 0; i < limit && !s.over; i++) {
    const dir = cornerMove(s);
    if (!dir) break;
    const next = move(s, dir, (t += 300));
    expect(next).not.toBe(s);
    s = next;
  }
  return s;
}

describe('number merge sliding', () => {
  it('slides and merges each pair once, from the edge it slides to', () => {
    expect(gridAfter([2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4, 'left').slice(0, 4)).toEqual([4, 4, 0, 0]);
    expect(gridAfter([2, 2, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4, 'left').slice(0, 4)).toEqual([4, 4, 0, 0]);
    expect(gridAfter([4, 4, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4, 'right').slice(0, 4)).toEqual([0, 0, 8, 8]);
    expect(gridAfter([2, 0, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4, 'right').slice(0, 4)).toEqual([0, 0, 2, 4]);
    const down = gridAfter([2, 0, 0, 0, 2, 0, 0, 0, 4, 0, 0, 0, 4, 0, 0, 0], 4, 'down');
    expect([down[0], down[4], down[8], down[12]]).toEqual([0, 0, 4, 8]);
  });

  it('scores the merged numbers and keeps used-up tiles as ghosts', () => {
    const out = slideTiles(tilesOf([2, 2, 4, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 4, 'left', 50);
    expect(out.gain).toBe(12);
    expect(out.ghosts.map((g) => g.to)).toEqual([0, 0, 1, 1]);
    expect(out.tiles.every((t) => t.born === 'merge')).toBe(true);
    expect(out.nextId).toBe(52);
  });

  it('knows when no move is left', () => {
    const stuck = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
    expect(numberMergeCanMove(tilesOf(stuck), 4)).toBe(false);
    expect(numberMergeCanMove(tilesOf([...stuck.slice(0, 15), 4]), 4)).toBe(true);
    for (const dir of NUMBER_MERGE_DIRS) expect(slideTiles(tilesOf(stuck), 4, dir, 0).moved).toBe(false);
  });
});

describe('number merge play', () => {
  it('starts with two tiles and the level’s grid and target', () => {
    for (const [level, size, target] of [['easy', 5, 512], ['medium', 4, 1024], ['hard', 4, 2048]] as const) {
      const s = rules.init('start', rules.parseConfig({ level }));
      expect(s.size).toBe(size);
      expect(s.target).toBe(target);
      expect(s.tiles).toHaveLength(2);
    }
  });

  it('adds exactly one tile after a move, and refuses moves that change nothing', () => {
    let s = rules.init('spawn', rules.parseConfig({}));
    for (let i = 0; i < 30 && !s.over; i++) {
      const legal = numberMergeMoves(s);
      for (const dir of NUMBER_MERGE_DIRS) if (!legal.includes(dir)) expect(move(s, dir)).toBe(s);
      const next = move(s, legal[0]);
      const slid = slideTiles(s.tiles, s.size, legal[0], s.nextId);
      expect(next.tiles).toHaveLength(slid.tiles.length + 1);
      expect(next.score).toBe(s.score + slid.gain);
      expect(next.moves).toBe(s.moves + 1);
      s = next;
    }
  });

  it('rejects malformed actions', () => {
    expect(rules.parseAction('MOVE', { dir: 'north' })).toBeNull();
    expect(rules.parseAction('MOVE', {})).toBeNull();
    expect(rules.parseAction('JUMP', { dir: 'up' })).toBeNull();
    expect(rules.parseAction('MOVE', { dir: 'up' })).toEqual({ type: 'MOVE', payload: { dir: 'up' } });
    expect(rules.parseAction('UNDO', undefined)).toEqual({ type: 'UNDO', payload: {} });
    expect(() => rules.parseConfig({ level: 'insane' })).toThrow();
  });

  it('is deterministic for a seed', () => {
    const a = playOut('same', {}, 60);
    const b = playOut('same', {}, 60);
    expect(a).toEqual(b);
    expect(rules.init('same', rules.parseConfig({})).tiles).not.toEqual(rules.init('other', rules.parseConfig({})).tiles);
  });

  it('plays full games at every level to the end', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (const seed of ['g1', 'g2']) {
        const s = playOut(`${seed}-${level}`, { level });
        expect(s.over).toBe(true);
        expect(s.outcome === 'won' ? s.best >= s.target : !numberMergeCanMove(s.tiles, s.size)).toBe(true);
        expect(rules.isOver(s)).toBe(true);
        expect(rules.progress(s)).toBeGreaterThan(0);
      }
    }
  });

  it('wins on reaching the target, with a bonus, and the game can be replayed', () => {
    let won: NumberMergeState | null = null;
    for (let i = 0; i < 10 && !won; i++) {
      const s = playOut(`win-${i}`, { level: 'easy' });
      if (s.outcome === 'won') won = s;
    }
    expect(won).not.toBeNull();
    expect(won!.best).toBe(512);
    expect(rules.score(won!)).toBe(won!.score + 500);
    expect(rules.result(won!).won).toBe(true);
    expect(rules.achievements!.find((a) => a.id === 'number_merge_target')!.earned(rules.result(won!), 0)).toBe(true);

    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'medium' });
    for (let i = 0; i < 200 && !runtime.getSnapshot().over; i++) {
      const dir = cornerMove(runtime.getSnapshot().state);
      if (!dir) break;
      clock.wait(200);
      runtime.dispatch('MOVE', { dir });
    }
    expectReplayMatches(runtime, 'replay', config);
  });
});

describe('number merge switches', () => {
  it('undo takes back the last move only, and only with the switch on', () => {
    const on = rules.init('undo', rules.parseConfig({ undo: true }));
    const dir = numberMergeMoves(on)[0];
    const moved = move(on, dir);
    const back = rules.reduce(moved, { type: 'UNDO', payload: {} }, 0);
    expect(numberMergeGrid(back)).toEqual(numberMergeGrid(on));
    expect(back.score).toBe(on.score);
    expect(back.moves).toBe(0);
    expect(back.undos).toBe(1);
    expect(rules.reduce(back, { type: 'UNDO', payload: {} }, 0)).toBe(back);
    // The same move again brings the same new tile.
    expect(numberMergeGrid(move(back, dir))).toEqual(numberMergeGrid(moved));

    const off = rules.init('undo', rules.parseConfig({}));
    const offMoved = move(off, numberMergeMoves(off)[0]);
    expect(offMoved.previous).toBeNull();
    expect(rules.reduce(offMoved, { type: 'UNDO', payload: {} }, 0)).toBe(offMoved);
  });

  it('with fours off every new tile is a 2', () => {
    const seen = (config: Record<string, unknown>) => {
      const values = new Set<number>();
      for (let g = 0; g < 4; g++) {
        let s = rules.init(`fours-${g}`, rules.parseConfig(config));
        s.tiles.forEach((t) => values.add(t.value));
        for (let i = 0; i < 80 && !s.over; i++) {
          s = move(s, cornerMove(s)!);
          s.tiles.filter((t) => t.born === 'spawn').forEach((t) => values.add(t.value));
        }
      }
      return values;
    };
    expect([...seen({ fours: false })]).toEqual([2]);
    expect(seen({ fours: true }).has(4)).toBe(true);
  });
});

describe('number merge view', () => {
  it('hides the seed and the clock', () => {
    const s = rules.advance(rules.init('secret', rules.parseConfig({})), 5000);
    const v = rules.view!(s);
    expect(v.seed).toBe('');
    expect(v.elapsedMs).toBe(0);
    expect(v.tiles).toEqual(s.tiles);
    expect(rules.soloRanked).toBe(false);
  });

  it('offers daily settings the rules accept', () => {
    for (const c of rules.dailyConfigs!) expect(() => rules.parseConfig(c)).not.toThrow();
  });
});
