import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  applyMoraMove,
  chooseMoraMove,
  MORA_LINES,
  MORA_MAX_MOVES,
  MORA_MILLS,
  MORA_PIECES,
  MORA_THREE_EACH_MOVES,
  MoraCell,
  moraMillAt,
  moraMoves,
  moraPlayerMoves,
  moraTargets,
  morabarabaRules as rules,
  MoraState,
} from '@sagegames/game-morabaraba';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const move = (s: MoraState, path: number[]) => rules.reduce(s, { type: 'MOVE', payload: { path } }, 0);
/**
 * Three squares of eight points, outer first, each clockwise from the top left corner:
 * x is yours, o the computer's, . empty. Spaces are ignored.
 */
const at = (board: string): MoraCell[] => board.replace(/\s/g, '').split('').map((ch) => (ch === 'x' ? 1 : ch === 'o' ? -1 : 0)) as MoraCell[];
const midGame = (board: string, extra: Partial<MoraState> = {}): MoraState => ({
  ...rules.init('mid', rules.parseConfig({})),
  board: at(board),
  placed: [MORA_PIECES, MORA_PIECES],
  moves: 12,
  plies: 24,
  ...extra,
});
const count = (b: readonly MoraCell[], side: number) => b.filter((c) => c === side).length;
const keys = (paths: number[][]) => paths.map((p) => p.join('-'));

describe('morabaraba: setup', () => {
  it('defaults to medium and rejects other levels', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', flying: true, millsSafe: true });
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
  });

  it('has 24 points, 20 mills (diagonals included) and every point open to place on', () => {
    const s = rules.init('a', rules.parseConfig({}));
    expect(s.board).toHaveLength(24);
    expect(MORA_MILLS).toHaveLength(20);
    expect(MORA_LINES).toHaveLength(20);
    expect(MORA_MILLS).toContainEqual([0, 8, 16]);
    expect(MORA_MILLS).toContainEqual([6, 7, 0]);
    expect(moraPlayerMoves(s)).toHaveLength(24);
  });

  it('parses moves', () => {
    expect(rules.parseAction('MOVE', { path: [3] })).toEqual({ type: 'MOVE', payload: { path: [3] } });
    expect(rules.parseAction('MOVE', { path: [3, 11, 20] })).toEqual({ type: 'MOVE', payload: { path: [3, 11, 20] } });
    expect(rules.parseAction('MOVE', { path: [24] })).toBeNull();
    expect(rules.parseAction('MOVE', { path: [] })).toBeNull();
    expect(rules.parseAction('MOVE', { path: [1, 2, 3, 4] })).toBeNull();
  });
});

describe('morabaraba: mills and shooting', () => {
  it('finds mills along a side, across the squares and along a diagonal', () => {
    expect(moraMillAt(at('xxx..... ........ ........'), 1, 1)).toEqual([0, 1, 2]);
    expect(moraMillAt(at('.x...... .x...... .x......'), 9, 1)).toEqual([1, 9, 17]);
    expect(moraMillAt(at('x....... x....... x.......'), 8, 1)).toEqual([0, 8, 16]);
    expect(moraMillAt(at('xx...... .x...... ........'), 1, 1)).toBeUndefined();
  });

  it('placing a third piece in a line shoots a computer piece, but not one in a mill', () => {
    const b = at('xx...... ooo..... ......o.');
    expect(moraTargets(b, 1)).toEqual([22]);
    const places = keys(moraMoves(b, [2, 4], 1));
    expect(places).toContain('2-22');
    expect(places).not.toContain('2');
    expect(places).not.toContain('2-8');
    expect(places).toContain('3');
    expect(applyMoraMove(b, [2, 22], 1, true)).toEqual(at('xxx..... ooo..... ........'));
  });

  it('may shoot a piece in a mill when every one of them is in a mill', () => {
    expect(moraTargets(at('xx...... ooo..... ........'), 1).sort((a, b) => a - b)).toEqual([8, 9, 10]);
  });

  it('steps along lines, diagonals included, and flies with three pieces', () => {
    const b = at('x.....xx o....... .....ooo');
    const steps = keys(moraMoves(b, [12, 12], -1));
    expect(steps).toContain('8-9');
    // 8 → 16 crosses to the inner square and makes the mill 22-23-16, so it shoots. Your three
    // pieces are all in the mill 6-7-0, so any of them may go.
    expect(steps).toContain('8-16-0');
    expect(steps).not.toContain('8-0');
    expect(steps).not.toContain('8-10');
    // You have three pieces left, so you fly anywhere.
    const flies = moraMoves(b, [12, 12], 1);
    expect(keys(flies)).toContain('0-20');
    expect(flies.length).toBeGreaterThan(30);
  });
});

describe('morabaraba: play', () => {
  it('places a piece and the computer places one in reply', () => {
    const s = move(rules.init('p', rules.parseConfig({})), [16]);
    expect(s.board[16]).toBe(1);
    expect(s.placed).toEqual([1, 1]);
    expect(count(s.board, -1)).toBe(1);
  });

  it('ignores a move that is not legal', () => {
    const s = move(rules.init('p', rules.parseConfig({})), [16]);
    expect(move(s, [16])).toBe(s);
    expect(move(s, [16, 17])).toBe(s);
  });

  it('leaving the computer with two pieces wins', () => {
    const s = midGame('xx.x.... o....... o.....o.', { level: 'easy' });
    const next = move(s, [3, 2, 8]);
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('win');
    expect(next.endReason).toBe('too_few_pieces');
    expect(next.line).toEqual([0, 1, 2]);
    expect(rules.score(next)).toBe(800 + 400 - 65 + 240);
    expect(rules.result(next)).toEqual({ outcome: 'win', moves: 13, captured: 1, lost: 0, level: 'easy' });
  });

  it('a side with no move loses', () => {
    // The computer's four pieces have nowhere to step once you close the last gap.
    const s = midGame('oox....x oox....x x.x.....');
    expect(keys(moraMoves(s.board, s.placed, -1))).toEqual(['9-17']);
    const next = move(s, [18, 17]);
    expect(moraMoves(next.board, next.placed, -1)).toEqual([]);
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('win');
    expect(next.endReason).toBe('no_moves');
  });

  it('the computer shoots when it can, on medium and hard', () => {
    const b = at('oo.o.... x.x..... x.......');
    for (const level of ['medium', 'hard'] as const) expect(chooseMoraMove(b, [12, 12], level, 'shoot', 30)).toHaveLength(3);
  });

  it('three pieces each for ten moves with no shot is a draw, and so is a very long game', () => {
    const quiet = move(midGame('x.x.x... ........ .o.o.o..', { quiet: MORA_THREE_EACH_MOVES - 1 }), [0, 9]);
    expect(quiet.over).toBe(true);
    expect(quiet.outcome).toBe('draw');
    expect(quiet.endReason).toBe('three_each');
    const long = move(midGame('xx...... ..o..xo. ...o...o', { moves: MORA_MAX_MOVES - 1 }), [1, 9]);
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
        const ms = moraPlayerMoves(s);
        s = move(s, ms[(g * 7 + k * 13) % ms.length]);
      }
      if (s.outcome === 'loss') wins++;
    }
    expect(wins).toBe(4);
  });
});

describe('morabaraba: replay and view', () => {
  it('is deterministic and replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard' });
    for (let k = 0; k < 60 && !runtime.getSnapshot().state.over; k++) {
      const ms = moraPlayerMoves(runtime.getSnapshot().state);
      clock.wait(400);
      runtime.dispatch('MOVE', { path: ms[(k * 11) % ms.length] });
    }
    expectReplayMatches(runtime, 'replay', config);
  });

  it('property: any play keeps the pieces accounted for and replays identically', () => {
    fc.assert(
      fc.property(fc.constantFrom('easy', 'medium', 'hard'), fc.array(fc.tuple(fc.integer({ min: 0, max: 1500 }), fc.nat(60)), { maxLength: 24 }), (level, steps) => {
        const { runtime, clock, config } = startGame(rules, 'prop', { level });
        for (const [wait, pick] of steps) {
          clock.wait(wait);
          const ms = moraPlayerMoves(runtime.getSnapshot().state);
          runtime.dispatch('MOVE', { path: ms.length ? ms[pick % ms.length] : [0] });
          const s = runtime.getSnapshot().state;
          expect(count(s.board, 1) + MORA_PIECES - s.placed[0] + s.captured[1]).toBe(MORA_PIECES);
          expect(count(s.board, -1) + MORA_PIECES - s.placed[1] + s.captured[0]).toBe(MORA_PIECES);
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
