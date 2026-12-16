import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  chooseTsoroMove,
  TSORO_LINES,
  TSORO_MAX_MOVES,
  tsoroLine,
  tsoroMoves,
  tsoroPlayerMoves,
  TsoroCell,
  TsoroState,
  tsoroYematatuRules as rules,
} from '@sagegames/game-tsoro-yematatu';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const move = (s: TsoroState, path: number[]) => rules.reduce(s, { type: 'MOVE', payload: { path } }, 0);
const at = (board: string): TsoroCell[] => board.split('').map((ch) => (ch === 'x' ? 1 : ch === 'o' ? -1 : 0)) as TsoroCell[];
const midGame = (board: string, extra: Partial<TsoroState> = {}): TsoroState => ({ ...rules.init('mid', rules.parseConfig({})), board: at(board), placed: [3, 3], moves: 3, plies: 6, ...extra });

describe('tsoro yematatu: setup', () => {
  it('defaults to medium and rejects other levels', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', jumping: true });
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
  });

  it('starts empty, with every point open to place on', () => {
    const s = rules.init('a', rules.parseConfig({}));
    expect(s.board).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(tsoroPlayerMoves(s)).toHaveLength(7);
  });

  it('parses moves', () => {
    expect(rules.parseAction('MOVE', { path: [3] })).toEqual({ type: 'MOVE', payload: { path: [3] } });
    expect(rules.parseAction('MOVE', { path: [3, 6] })).toEqual({ type: 'MOVE', payload: { path: [3, 6] } });
    expect(rules.parseAction('MOVE', { path: [7] })).toBeNull();
    expect(rules.parseAction('MOVE', { path: [] })).toBeNull();
    expect(rules.parseAction('MOVE', { path: [1, 2, 3] })).toBeNull();
    expect(rules.parseAction('SOW', { path: [1] })).toBeNull();
  });

  it('has the five lines of the triangle', () => {
    expect(TSORO_LINES).toHaveLength(5);
    expect(tsoroLine(at('x.x..x.'), 1)).toEqual([0, 2, 5]);
    expect(tsoroLine(at('....ooo'), -1)).toEqual([4, 5, 6]);
    expect(tsoroLine(at('xx.x...'), 1)).toBeUndefined();
  });
});

describe('tsoro yematatu: play', () => {
  it('places a piece and the computer places one in reply', () => {
    const s = move(rules.init('p', rules.parseConfig({})), [2]);
    expect(s.board[2]).toBe(1);
    expect(s.placed).toEqual([1, 1]);
    expect(s.board.filter((c) => c === -1)).toHaveLength(1);
    expect(s.moves).toBe(1);
  });

  it('ignores a placement on a taken point and a move while still placing', () => {
    const s = move(rules.init('p', rules.parseConfig({})), [2]);
    const taken = s.board.findIndex((c) => c === -1);
    expect(move(s, [taken])).toBe(s);
    expect(move(s, [2, 0])).toBe(s);
  });

  it('moves along a line to the next point, or jumps one piece of either side to the point beyond', () => {
    const moves = tsoroMoves(at('.xo.xxo'), [3, 3], 1).map((m) => m.join('-')).sort();
    expect(moves).toEqual(['1-0', '1-3', '4-0', '5-0']);
  });

  it('three in a line wins', () => {
    const s = midGame('xoxox.o', { level: 'hard' });
    const next = move(s, [4, 5]);
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('win');
    expect(next.endReason).toBe('three_in_line');
    expect(next.line).toEqual([0, 2, 5]);
    expect(next.board.filter((c) => c === -1)).toHaveLength(3); // the computer did not move after
    expect(rules.score(next)).toBe((700 + 300 - 20 * 4) * 2);
    expect(rules.result(next)).toEqual({ outcome: 'win', moves: 4, level: 'hard' });
  });

  it('the computer always takes a win it can see, even on easy', () => {
    expect(chooseTsoroMove(at('xxxooo.'), [3, 3], 'easy', 'w', 7)).toEqual([3, 6]);
  });

  it('a position seen a third time is a draw, and so is a very long game', () => {
    const s = midGame('xoo.xox');
    const key = (b: TsoroCell[]) => b.map((c) => c + 1).join('');
    const quiet = tsoroPlayerMoves(s).find((m) => !move(s, m).over);
    expect(quiet).toBeDefined();
    const probe = move(s, quiet!);
    const again = move({ ...s, seen: [key(probe.board), key(probe.board)] }, quiet!);
    expect(again.over).toBe(true);
    expect(again.endReason).toBe('repetition');
    expect(again.outcome).toBe('draw');
    expect(rules.score(again)).toBe(Math.round(250 * 1.5));
    const long = move({ ...s, moves: TSORO_MAX_MOVES - 1 }, quiet!);
    expect(long.over).toBe(true);
    expect(long.endReason).toBe('move_limit');
  });

  it('hard never loses to a random player', () => {
    for (let g = 0; g < 10; g++) {
      let s = rules.init(`h${g}`, rules.parseConfig({ level: 'hard' }));
      for (let k = 0; k < 80 && !s.over; k++) {
        const ms = tsoroPlayerMoves(s);
        s = move(s, ms[(g * 5 + k * 3) % ms.length]);
      }
      expect(s.outcome).not.toBe('win');
    }
  });

  it('is deterministic and replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'full', { level: 'easy' });
    let guard = 0;
    while (!runtime.getSnapshot().over && guard++ < 100) {
      clock.wait(400);
      runtime.dispatch('MOVE', { path: tsoroPlayerMoves(runtime.getSnapshot().state)[0] });
    }
    expect(runtime.getSnapshot().over).toBe(true);
    expectReplayMatches(runtime, 'full', config);
  });

  it('property: any play keeps three pieces a side at most and replays identically', () => {
    fc.assert(
      fc.property(fc.constantFrom('easy', 'medium', 'hard'), fc.array(fc.tuple(fc.integer({ min: 0, max: 1500 }), fc.nat(12)), { maxLength: 30 }), (level, steps) => {
        const { runtime, clock, config } = startGame(rules, 'prop', { level });
        for (const [wait, pick] of steps) {
          clock.wait(wait);
          const ms = tsoroPlayerMoves(runtime.getSnapshot().state);
          runtime.dispatch('MOVE', { path: ms.length ? ms[pick % ms.length] : [0] });
          const b = runtime.getSnapshot().state.board;
          expect(b.filter((c) => c === 1).length).toBeLessThanOrEqual(3);
          expect(b.filter((c) => c === -1).length).toBeLessThanOrEqual(3);
        }
        expectReplayMatches(runtime, 'prop', config);
      }),
      { numRuns: 40 }
    );
  });

  it('battle view hides only the seed and clock', () => {
    const s = move(rules.init('v', rules.parseConfig({})), [0]);
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });
});
