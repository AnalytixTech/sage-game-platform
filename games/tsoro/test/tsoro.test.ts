import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  chooseTsoro4Hole,
  sowTsoro4,
  TSORO4_LOOP,
  TSORO4_MAX_MOVES,
  tsoro4Column,
  tsoro4Moves,
  tsoro4Opposite,
  tsoro4PlayableHoles,
  tsoro4Row,
  Tsoro4State,
  tsoroRules as rules,
} from '@sagegames/game-tsoro';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const sow = (s: Tsoro4State, hole: number) => rules.reduce(s, { type: 'SOW', payload: { hole } }, 0);
const empty = () => Array(TSORO4_LOOP).fill(0) as number[];
const total = (s: Tsoro4State) => s.holes[0].reduce((a, b) => a + b, 0) + s.holes[1].reduce((a, b) => a + b, 0) + s.captured[0] + s.captured[1];
const withHoles = (you: number[], cpu: number[], extra: Partial<Tsoro4State> = {}): Tsoro4State => ({ ...rules.init('mid', rules.parseConfig({})), holes: [you, cpu], ...extra });

describe('tsoro: setup', () => {
  it('defaults to medium and rejects other levels', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', relay: true, singlesLast: true });
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
  });

  it('starts with 2 seeds in each of the 32 holes, all of yours playable', () => {
    const s = rules.init('a', rules.parseConfig({}));
    expect(total(s)).toBe(64);
    expect(tsoro4PlayableHoles(s)).toHaveLength(16);
  });

  it('parses sowing', () => {
    expect(rules.parseAction('SOW', { hole: 15 })).toEqual({ type: 'SOW', payload: { hole: 15 } });
    expect(rules.parseAction('SOW', { hole: 16 })).toBeNull();
    expect(rules.parseAction('MOVE', { hole: 1 })).toBeNull();
  });

  it('maps loop holes to rows and columns, and finds the holes opposite', () => {
    // Your loop: outer (bottom) row left to right, then inner row right to left.
    expect([tsoro4Row(0, 0), tsoro4Column(0, 0)]).toEqual([3, 0]);
    expect([tsoro4Row(0, 8), tsoro4Column(0, 8)]).toEqual([2, 7]);
    expect([tsoro4Row(0, 15), tsoro4Column(0, 15)]).toEqual([2, 0]);
    // The computer's loop turns the same way seen from its side.
    expect([tsoro4Row(1, 0), tsoro4Column(1, 0)]).toEqual([0, 7]);
    expect([tsoro4Row(1, 8), tsoro4Column(1, 8)]).toEqual([1, 0]);
    // Your inner hole in column 0 faces the computer's inner and outer holes in column 0.
    expect(tsoro4Opposite(0, 15)).toEqual([8, 7]);
    expect(tsoro4Column(1, 8)).toBe(0);
    expect(tsoro4Column(1, 7)).toBe(0);
    expect(tsoro4Opposite(1, 8)).toEqual([15, 0]);
  });
});

describe('tsoro: sowing', () => {
  it('stops when the last seed lands in an empty hole', () => {
    const you = empty();
    you[0] = 2;
    const s = sowTsoro4([you, empty()], 0, 0);
    expect(s.holes[0].slice(0, 3)).toEqual([0, 1, 1]);
    expect(s.captured).toBe(0);
  });

  it('keeps sowing from an occupied hole where the last seed lands', () => {
    const you = empty();
    you[0] = 2;
    you[2] = 1; // the last seed lands here, making 2: pick them up and sow on
    const s = sowTsoro4([you, empty()], 0, 0);
    expect(s.holes[0].slice(0, 5)).toEqual([0, 1, 0, 1, 1]);
  });

  it('captures both opposite holes when the last seed lands in an occupied inner hole', () => {
    const you = empty();
    you[13] = 2; // sows into 14 and 15; 15 already holds a seed
    you[15] = 1;
    const cpu = empty();
    cpu[8] = 3; // inner, column 0
    cpu[7] = 4; // outer, column 0
    cpu[0] = 1;
    const s = sowTsoro4([you, cpu], 0, 13);
    expect(s.captured).toBe(7);
    expect(s.from).toEqual([8, 7]);
    expect(s.holes[1][8]).toBe(0);
    expect(s.holes[1][7]).toBe(0);
    expect(s.holes[0][15]).toBe(2);
  });

  it('only captures when both opposite holes hold seeds', () => {
    const you = empty();
    you[13] = 2;
    you[15] = 1;
    const cpu = empty();
    cpu[8] = 3;
    const s = sowTsoro4([you, cpu], 0, 13);
    expect(s.captured).toBe(0);
    expect(s.holes[1][8]).toBe(3);
  });

  it('plays single seeds only when no hole holds two', () => {
    const you = empty();
    you[3] = 1;
    you[9] = 1;
    expect(tsoro4Moves([you, empty()], 0)).toEqual([3, 9]);
    you[5] = 2;
    expect(tsoro4Moves([you, empty()], 0)).toEqual([5]);
  });
});

describe('tsoro: play', () => {
  it('sows and the computer sows in reply, keeping every seed accounted for', () => {
    const s = sow(rules.init('p', rules.parseConfig({})), 0);
    expect(s.moves).toBe(1);
    expect(s.plies).toBe(2);
    expect(s.lastMoves.map((m) => m.by)).toEqual(['you', 'cpu']);
    expect(total(s)).toBe(64);
  });

  it('ignores a hole you may not sow from', () => {
    const you = empty();
    you[0] = 2;
    you[1] = 1;
    const s = withHoles(you, Array(TSORO4_LOOP).fill(2));
    expect(sow(s, 1)).toBe(s);
    expect(sow(s, 20)).toBe(s);
  });

  it('wins when the computer has no seeds left', () => {
    const you = empty();
    you[13] = 2;
    you[15] = 1;
    const cpu = empty();
    cpu[8] = 3;
    cpu[7] = 4;
    const next = sow(withHoles(you, cpu, { level: 'easy', moves: 9 }), 13);
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('win');
    expect(next.endReason).toBe('no_seeds');
    expect(rules.score(next)).toBe(800 + (400 - 50) + 5 * 3);
    expect(rules.result(next)).toEqual({ outcome: 'win', moves: 10, captured: 7, lost: 0, level: 'easy' });
  });

  it('settles a long game by counting seeds', () => {
    const s = withHoles(Array(TSORO4_LOOP).fill(2), Array(TSORO4_LOOP).fill(2), { moves: TSORO4_MAX_MOVES - 1 });
    const next = sow(s, 0);
    expect(next.over).toBe(true);
    expect(next.endReason).toBe('move_limit');
    const mine = next.holes[0].reduce((a, b) => a + b, 0);
    const theirs = next.holes[1].reduce((a, b) => a + b, 0);
    expect(next.outcome).toBe(mine > theirs ? 'win' : mine < theirs ? 'loss' : 'draw');
  });

  it('the computer takes a capture it can see', () => {
    const cpu = empty();
    cpu[13] = 2;
    cpu[15] = 1;
    cpu[0] = 2;
    const you = empty();
    // Your holes facing the computer's inner hole 15 (column 7), plus a few seeds elsewhere.
    expect(tsoro4Opposite(1, 15)).toEqual([8, 7]);
    you[8] = 5;
    you[7] = 5;
    you[0] = 2;
    for (const level of ['medium', 'hard'] as const) expect(chooseTsoro4Hole([you, cpu], level, 'cap', 3)).toBe(13);
  });

  it('hard beats a random player', () => {
    let wins = 0;
    for (let g = 0; g < 4; g++) {
      let s = rules.init(`h${g}`, rules.parseConfig({ level: 'hard' }));
      for (let k = 0; k < 200 && !s.over; k++) {
        const ms = tsoro4PlayableHoles(s);
        s = sow(s, ms[(g * 7 + k * 13) % ms.length]);
      }
      if (s.outcome === 'loss') wins++;
    }
    expect(wins).toBe(4);
  });
});

describe('tsoro: replay and view', () => {
  it('is deterministic and replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard' });
    for (let k = 0; k < 60 && !runtime.getSnapshot().state.over; k++) {
      const ms = tsoro4PlayableHoles(runtime.getSnapshot().state);
      clock.wait(400);
      runtime.dispatch('SOW', { hole: ms[(k * 11) % ms.length] });
    }
    expectReplayMatches(runtime, 'replay', config);
  });

  it('property: any play keeps all 64 seeds accounted for and replays identically', () => {
    fc.assert(
      fc.property(fc.constantFrom('easy', 'medium', 'hard'), fc.array(fc.tuple(fc.integer({ min: 0, max: 1500 }), fc.nat(16)), { maxLength: 40 }), (level, steps) => {
        const { runtime, clock, config } = startGame(rules, 'prop', { level });
        for (const [wait, pick] of steps) {
          clock.wait(wait);
          const ms = tsoro4PlayableHoles(runtime.getSnapshot().state);
          runtime.dispatch('SOW', { hole: ms.length ? ms[pick % ms.length] : 0 });
          expect(total(runtime.getSnapshot().state)).toBe(64);
        }
        expectReplayMatches(runtime, 'prop', config);
      }),
      { numRuns: 20 }
    );
  });

  it('battle view hides only the seed and clock', () => {
    const s = sow(rules.init('v', rules.parseConfig({})), 0);
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });
});
