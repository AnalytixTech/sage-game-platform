import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  applyDaraMove,
  chooseDaraMove,
  DARA_LINES,
  DARA_MAX_MOVES,
  DARA_PIECES,
  DaraCell,
  daraLineAt,
  daraMoves,
  daraPlayerMoves,
  daraRules as rules,
  DaraState,
} from '@sagegames/game-dara';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const move = (s: DaraState, path: number[]) => rules.reduce(s, { type: 'MOVE', payload: { path } }, 0);
/** Five rows of six, top first: x is yours, o the computer's, . empty. Spaces are ignored. */
const at = (board: string): DaraCell[] => board.replace(/\s/g, '').split('').map((ch) => (ch === 'x' ? 1 : ch === 'o' ? -1 : 0)) as DaraCell[];
const midGame = (board: string, extra: Partial<DaraState> = {}): DaraState => ({
  ...rules.init('mid', rules.parseConfig({})),
  board: at(board),
  placed: [DARA_PIECES, DARA_PIECES],
  moves: 12,
  plies: 24,
  ...extra,
});
const count = (b: readonly DaraCell[], side: number) => b.filter((c) => c === side).length;
const sorted = (paths: number[][]) => paths.map((p) => p.join('-')).sort();

describe('dara: setup', () => {
  it('defaults to medium and rejects other levels', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', placeRows: false, rowsOfFour: true });
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
  });

  it('starts on an empty 5 by 6 board with every point open', () => {
    const s = rules.init('a', rules.parseConfig({}));
    expect(s.board).toHaveLength(30);
    expect(daraPlayerMoves(s)).toHaveLength(30);
    expect(DARA_LINES).toHaveLength(11);
  });

  it('parses moves', () => {
    expect(rules.parseAction('MOVE', { path: [3] })).toEqual({ type: 'MOVE', payload: { path: [3] } });
    expect(rules.parseAction('MOVE', { path: [3, 9, 20] })).toEqual({ type: 'MOVE', payload: { path: [3, 9, 20] } });
    expect(rules.parseAction('MOVE', { path: [30] })).toBeNull();
    expect(rules.parseAction('MOVE', { path: [] })).toBeNull();
    expect(rules.parseAction('MOVE', { path: [1, 2, 3, 4] })).toBeNull();
    expect(rules.parseAction('SOW', { path: [1] })).toBeNull();
  });
});

describe('dara: rows of three', () => {
  it('counts exactly three across or down, not four, and not diagonally', () => {
    const b = at('xxx... ...... ...... ...... ......');
    expect(daraLineAt(b, 1, 1)).toEqual([0, 1, 2]);
    expect(daraLineAt(at('xxxx.. ...... ...... ...... ......'), 1, 1)).toBeUndefined();
    expect(daraLineAt(at('..x... ..x... ..x... ...... ......'), 8, 1)).toEqual([2, 8, 14]);
    expect(daraLineAt(at('x..... .x.... ..x... ...... ......'), 7, 1)).toBeUndefined();
  });

  it('does not let a piece be placed where it makes a row of three', () => {
    const b = at('xx.... ...... ...... ...... ......');
    const places = daraMoves(b, [2, 0], 1).map((m) => m[0]);
    expect(places).not.toContain(2);
    expect(places).toContain(3);
    // The computer is free to place next to your pair.
    expect(daraMoves(b, [2, 0], -1).map((m) => m[0])).toContain(2);
  });

  it('moves one step across or down, and a move that makes three takes any computer piece', () => {
    const b = at(`
      xx.x..
      ......
      ......
      ......
      o....o`);
    const moves = sorted(daraMoves(b, [12, 12], 1));
    // 3 → 2 makes three in a row, so it comes once for each computer piece it could take.
    expect(moves).toContain('3-2-24');
    expect(moves).toContain('3-2-29');
    expect(moves).not.toContain('3-2');
    expect(moves).toContain('1-7');
    expect(moves).not.toContain('1-8');
    expect(applyDaraMove(b, [3, 2, 24], 1)).toEqual(at('xxx... ...... ...... ...... .....o'));
  });
});

describe('dara: play', () => {
  it('places a piece and the computer places one in reply', () => {
    const s = move(rules.init('p', rules.parseConfig({})), [14]);
    expect(s.board[14]).toBe(1);
    expect(s.placed).toEqual([1, 1]);
    expect(count(s.board, -1)).toBe(1);
    expect(s.moves).toBe(1);
  });

  it('ignores a move that is not legal', () => {
    const s = move(rules.init('p', rules.parseConfig({})), [14]);
    expect(move(s, [14])).toBe(s);
    expect(move(s, [14, 15])).toBe(s);
  });

  it('a capture counts, shows the row and leaves the computer one piece fewer', () => {
    const s = midGame(`
      xx.x..
      o.....
      ......
      o.....
      oo....`);
    const next = move(s, [3, 2, 6]);
    expect(next.captured[0]).toBe(1);
    expect(next.lastMoves[0]).toEqual({ path: [3, 2, 6], by: 'you' });
    expect(next.board[6]).not.toBe(-1);
    expect(count(next.board, -1)).toBe(3);
  });

  it('a side left with two pieces loses', () => {
    const s = midGame(`
      xx.x..
      ......
      ......
      ......
      o....o`, { level: 'easy' });
    const next = move(s, [3, 2, 24]);
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('win');
    expect(next.endReason).toBe('too_few_pieces');
    expect(next.line).toEqual([0, 1, 2]);
    // 800 + (400 − 5×13) + 20×12, times 1 on easy
    expect(rules.score(next)).toBe(800 + 400 - 65 + 240);
    expect(rules.result(next)).toEqual({ outcome: 'win', moves: 13, captured: 1, lost: 0, level: 'easy' });
  });

  it('a side with no move loses', () => {
    // The computer's three pieces are boxed in by yours, and your move leaves them stuck.
    const s = midGame(`
      oox...
      ox....
      x.....
      x.....
      ......`);
    expect(daraMoves(s.board, s.placed, -1).length).toBe(0);
    const next = move(s, [18, 24]);
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('win');
    expect(next.endReason).toBe('no_moves');
  });

  it('the computer takes a piece when it can, on medium and hard', () => {
    const b = at(`
      oo.o..
      ......
      x.....
      ......
      x....x`);
    for (const level of ['medium', 'hard'] as const) {
      const m = chooseDaraMove(b, [12, 12], level, 'cap', 30);
      expect(m.length).toBe(3);
    }
  });

  it('a position seen a third time is a draw, and so is a very long game', () => {
    const board = `
      x....o
      ......
      x....o
      ......
      x....o`;
    let s = midGame(board, { level: 'hard' });
    const seen = s.seen.length;
    for (let i = 0; i < 12 && !s.over; i++) {
      const ms = daraPlayerMoves(s);
      s = move(s, ms[0]);
    }
    expect(s.seen.length).toBeGreaterThan(seen);
    const long = move(midGame(board, { moves: DARA_MAX_MOVES - 1 }), [0, 1]);
    expect(long.over).toBe(true);
    expect(long.outcome).toBe('draw');
    expect(long.endReason).toBe('move_limit');
    expect(rules.score(long)).toBe(Math.round(250 * 1.5));
  });

  it('hard beats a random player', () => {
    let wins = 0;
    for (let g = 0; g < 4; g++) {
      let s = rules.init(`h${g}`, rules.parseConfig({ level: 'hard' }));
      for (let k = 0; k < 200 && !s.over; k++) {
        const ms = daraPlayerMoves(s);
        s = move(s, ms[(g * 7 + k * 13) % ms.length]);
      }
      if (s.outcome === 'loss') wins++;
    }
    expect(wins).toBe(4);
  });
});

describe('dara: replay and view', () => {
  it('is deterministic and replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard' });
    for (let k = 0; k < 60 && !runtime.getSnapshot().state.over; k++) {
      const ms = daraPlayerMoves(runtime.getSnapshot().state);
      clock.wait(400);
      runtime.dispatch('MOVE', { path: ms[(k * 11) % ms.length] });
    }
    expectReplayMatches(runtime, 'replay', config);
  });

  it('property: any play keeps at most 12 pieces a side and replays identically', () => {
    fc.assert(
      fc.property(fc.constantFrom('easy', 'medium', 'hard'), fc.array(fc.tuple(fc.integer({ min: 0, max: 1500 }), fc.nat(40)), { maxLength: 24 }), (level, steps) => {
        const { runtime, clock, config } = startGame(rules, 'prop', { level });
        for (const [wait, pick] of steps) {
          clock.wait(wait);
          const ms = daraPlayerMoves(runtime.getSnapshot().state);
          runtime.dispatch('MOVE', { path: ms.length ? ms[pick % ms.length] : [0] });
          const s = runtime.getSnapshot().state;
          expect(count(s.board, 1) + DARA_PIECES - s.placed[0] + s.captured[1]).toBe(DARA_PIECES);
          expect(count(s.board, -1) + DARA_PIECES - s.placed[1] + s.captured[0]).toBe(DARA_PIECES);
        }
        expectReplayMatches(runtime, 'prop', config);
      }),
      { numRuns: 20 }
    );
  });

  it('battle view hides only the seed and clock', () => {
    const s = move(rules.init('v', rules.parseConfig({})), [0]);
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });
});
