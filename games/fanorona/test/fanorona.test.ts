import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  chooseFanoronaTurn,
  FANO_LINES,
  FANO_MAX_MOVES,
  FANO_PIECES,
  FANO_POINTS,
  FANO_QUIET_MOVES,
  FanoronaCell,
  fanoronaPlayerMoves,
  fanoronaRules as rules,
  fanoronaStartBoard,
  fanoronaSteps,
  FanoronaState,
} from '@sagegames/game-fanorona';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const move = (s: FanoronaState, path: number[]) => rules.reduce(s, { type: 'MOVE', payload: { path } }, 0);
const stop = (s: FanoronaState) => rules.reduce(s, { type: 'STOP', payload: {} }, 0);
/** Five rows of nine points from the top: x is yours, o the computer's, . empty. Spaces are ignored. */
const at = (board: string): FanoronaCell[] => board.replace(/\s/g, '').split('').map((ch) => (ch === 'x' ? 1 : ch === 'o' ? -1 : 0)) as FanoronaCell[];
const midGame = (board: string, extra: Partial<FanoronaState> = {}): FanoronaState => ({
  ...rules.init('mid', rules.parseConfig({})),
  board: at(board),
  moves: 5,
  plies: 10,
  lastCapture: 5,
  ...extra,
});
const count = (b: readonly FanoronaCell[], side: number) => b.filter((c) => c === side).length;
const keys = (paths: number[][]) => paths.map((p) => p.join('-')).sort();

describe('fanorona: setup', () => {
  it('defaults to medium and rejects unknown levels', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', mustCapture: true, captureRuns: true, firstTurnSingle: true });
    expect(rules.parseConfig({ level: 'hard' })).toMatchObject({ level: 'hard' });
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
  });

  it('starts with 22 pieces each, the centre empty and the middle row alternating', () => {
    const b = fanoronaStartBoard();
    expect(b).toHaveLength(FANO_POINTS);
    expect(count(b, 1)).toBe(FANO_PIECES);
    expect(count(b, -1)).toBe(FANO_PIECES);
    expect(b[22]).toBe(0);
    expect(b.slice(18, 27)).toEqual([-1, 1, -1, 1, 0, -1, 1, -1, 1]);
    // Diagonals only run through points whose column and row add up to an even number.
    const key = (a: number, c: number) => FANO_LINES.some(([p, q]) => (p === a && q === c) || (p === c && q === a));
    expect(key(0, 10)).toBe(true);
    expect(key(1, 11)).toBe(false);
    expect(key(2, 10)).toBe(true);
  });

  it('parses moves', () => {
    expect(rules.parseAction('MOVE', { path: [31, 22] })).toEqual({ type: 'MOVE', payload: { path: [31, 22] } });
    expect(rules.parseAction('MOVE', { path: [31, 22, 13] })).not.toBeNull();
    expect(rules.parseAction('STOP', {})).toEqual({ type: 'STOP', payload: {} });
    expect(rules.parseAction('MOVE', { path: [31] })).toBeNull();
    expect(rules.parseAction('MOVE', { path: [31, 45] })).toBeNull();
    expect(rules.parseAction('MOVE', { path: [1, 2, 3, 4] })).toBeNull();
    expect(rules.parseAction('MOVE', {})).toBeNull();
    expect(rules.parseAction('SOW', { path: [1, 2] })).toBeNull();
  });
});

describe('fanorona: moves', () => {
  it('the opening move into the centre takes by approach, and the first turn takes only once', () => {
    const s = rules.init('open', rules.parseConfig({}));
    const opening = keys(fanoronaPlayerMoves(s));
    expect(opening).toContain('31-22');
    // Every opening move captures, since capturing is compulsory.
    for (const st of fanoronaSteps(s.board, 1)) expect(st.taken.length).toBeGreaterThan(0);
    const next = move(s, [31, 22]);
    expect(next.captured[0]).toBe(2);
    const mine = next.lastMoves.find((m) => m.by === 'you')!;
    expect(mine.taken).toEqual([13, 4]);
    expect(next.chain).toBeNull();
    expect(next.moves).toBe(1);
    expect(next.lastMoves.some((m) => m.by === 'cpu')).toBe(true);
  });

  it('asks which line to take when a step could approach or withdraw', () => {
    const s = midGame(`
      ........o
      .........
      ox.oo....
      .........
      .........`);
    const steps = keys(fanoronaPlayerMoves(s));
    expect(steps).toEqual(['19-20-18', '19-20-21']);
    const approach = move(s, [19, 20, 21]);
    expect(approach.captured[0]).toBe(2);
    expect(approach.lastMoves.find((m) => m.by === 'you')!.taken).toEqual([21, 22]);
    const withdraw = move(s, [19, 20, 18]);
    expect(withdraw.captured[0]).toBe(1);
    expect(withdraw.lastMoves.find((m) => m.by === 'you')!.taken).toEqual([18]);
    expect(move(s, [19, 20])).toBe(s);
  });

  it('capturing is compulsory', () => {
    const s = midGame(`
      ........o
      .........
      ..o......
      .........
      x.....x..`);
    for (const st of fanoronaSteps(s.board, 1)) expect(st.taken.length).toBeGreaterThan(0);
    expect(move(s, [42, 33])).toBe(s);
  });

  it('a capturing piece may go on capturing in a new direction, or stop', () => {
    const s = midGame(`
      ........o
      .o.......
      .o.......
      .........
      x.o......`);
    expect(keys(fanoronaPlayerMoves(s))).toEqual(['36-37']);
    const mid = move(s, [36, 37]);
    expect(mid.chain).not.toBeNull();
    expect(mid.plies).toBe(s.plies + 1);
    expect(mid.captured[0]).toBe(1);
    // Not the same direction again, and not back to where it started.
    expect(keys(fanoronaPlayerMoves(mid))).toEqual(['37-28']);
    const done = move(mid, [37, 28]);
    expect(done.captured[0]).toBe(3);
    expect(done.chain).toBeNull();
    expect(done.lastMoves[done.lastMoves.length - 1].by).toBe('cpu');
    const stopped = stop(mid);
    expect(stopped.chain).toBeNull();
    expect(stopped.captured[0]).toBe(1);
    expect(stopped.lastMoves[stopped.lastMoves.length - 1].by).toBe('cpu');
    expect(stop(s)).toBe(s);
  });

  it('taking the last computer piece wins', () => {
    const s = midGame(`
      .........
      .........
      .........
      .........
      x.o......`);
    const won = move(s, [36, 37]);
    expect(won.over).toBe(true);
    expect(won.outcome).toBe('win');
    expect(won.endReason).toBe('no_pieces');
    expect(rules.score(won)).toBe(Math.round((800 + 400 - 5 * 6 + 10) * 1.5));
    expect(rules.result(won)).toEqual({ outcome: 'win', moves: 6, captured: 1, lost: 0, level: 'medium' });
  });

  it('the computer must capture too', () => {
    const b = at(`
      ........o
      .........
      ........x
      .........
      x........`);
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const turn = chooseFanoronaTurn(b, level, 'cpu', 3);
      expect(turn[0].taken).toEqual([26]);
    }
  });

  it('a long game, or one with nothing taken for a while, is a draw', () => {
    const quiet = `
      ........o
      .........
      .........
      .........
      x........`;
    const long = move(midGame(quiet, { moves: FANO_MAX_MOVES - 1, lastCapture: FANO_MAX_MOVES - 2 }), [36, 27]);
    expect(long.outcome).toBe('draw');
    expect(long.endReason).toBe('move_limit');
    expect(rules.score(long)).toBe(Math.round(250 * 1.5));
    const still = move(midGame(quiet, { moves: 50, lastCapture: 51 - FANO_QUIET_MOVES }), [36, 27]);
    expect(still.outcome).toBe('draw');
    expect(still.endReason).toBe('no_captures');
    const fine = move(midGame(quiet, { moves: 50, lastCapture: 52 - FANO_QUIET_MOVES }), [36, 27]);
    expect(fine.over).toBe(false);
  });

  it('hard beats a random player', () => {
    let wins = 0;
    for (let g = 0; g < 4; g++) {
      let s = rules.init(`h${g}`, rules.parseConfig({ level: 'hard' }));
      for (let k = 0; k < 400 && !s.over; k++) {
        const ms = fanoronaPlayerMoves(s);
        s = move(s, ms[(g * 7 + k * 13) % ms.length]);
      }
      if (s.outcome === 'loss') wins++;
    }
    expect(wins).toBe(4);
  });
});

describe('fanorona: replay and view', () => {
  it('is deterministic and replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard' });
    for (let k = 0; k < 80 && !runtime.getSnapshot().state.over; k++) {
      const state = runtime.getSnapshot().state;
      clock.wait(400);
      if (state.chain && k % 3 === 0) runtime.dispatch('STOP', {});
      else {
        const ms = fanoronaPlayerMoves(state);
        runtime.dispatch('MOVE', { path: ms[(k * 11) % ms.length] });
      }
    }
    expectReplayMatches(runtime, 'replay', config);
  });

  it('property: any play keeps the pieces accounted for and replays identically', () => {
    fc.assert(
      fc.property(fc.constantFrom('easy', 'medium', 'hard'), fc.array(fc.tuple(fc.integer({ min: 0, max: 1500 }), fc.nat(60)), { maxLength: 24 }), (level, steps) => {
        const { runtime, clock, config } = startGame(rules, 'prop', { level });
        for (const [wait, pick] of steps) {
          clock.wait(wait);
          const ms = fanoronaPlayerMoves(runtime.getSnapshot().state);
          if (pick % 7 === 0) runtime.dispatch('STOP', {});
          else runtime.dispatch('MOVE', { path: ms.length ? ms[pick % ms.length] : [0, 1] });
          const s = runtime.getSnapshot().state;
          expect(count(s.board, 1) + s.captured[1]).toBe(FANO_PIECES);
          expect(count(s.board, -1) + s.captured[0]).toBe(FANO_PIECES);
        }
        expectReplayMatches(runtime, 'prop', config);
      }),
      { numRuns: 20 }
    );
  });

  it('battle view hides only the seed and clock', () => {
    const s = move(rules.init('v', rules.parseConfig({})), [31, 22]);
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });
});
