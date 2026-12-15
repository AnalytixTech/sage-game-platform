import { describe, expect, it } from 'vitest';
import { versusInit, versusMove } from '@sagegames/engine';
import {
  chooseFiveInARowMove,
  FIAR_POINTS,
  FIAR_SIZE,
  fiarLineAt,
  FiveInARowCell,
  FiveInARowLevel,
  fiveInARowPlayerMoves,
  fiveInARowRules as rules,
  FiveInARowState,
  flipFiveInARow,
} from '@sagegames/game-five-in-a-row';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const P = (r: number, c: number) => r * FIAR_SIZE + c;
const move = (s: FiveInARowState, point: number) => rules.reduce(s, { type: 'MOVE', payload: { point } }, 0);
const empty = () => Array(FIAR_POINTS).fill(0) as FiveInARowCell[];
const withStones = (stones: Array<[number, number, FiveInARowCell]>, extra: Partial<FiveInARowState> = {}): FiveInARowState => {
  const board = empty();
  for (const [r, c, v] of stones) board[P(r, c)] = v;
  const plies = stones.length;
  return { ...rules.init('pos', rules.parseConfig({})), board, plies, moves: stones.filter((s) => s[2] === 1).length, ...extra };
};

/** You play with the computer's own reading at `you`, as if from the other side of the board. */
function playMatch(seed: string, you: FiveInARowLevel, cpu: FiveInARowLevel) {
  let s = rules.init(seed, rules.parseConfig({ level: cpu }));
  let slowest = 0;
  while (!s.over) {
    const mirrored = s.board.map((v) => -v) as FiveInARowCell[];
    const t0 = performance.now();
    s = move(s, chooseFiveInARowMove(mirrored, you, `you-${seed}`, s.plies));
    slowest = Math.max(slowest, performance.now() - t0);
  }
  return { s, slowest };
}

describe('five in a row: setup', () => {
  it('defaults to medium with any line of five or more winning', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', exactFive: false });
    expect(() => rules.parseConfig({ level: 'master' })).toThrow();
    const s = rules.init('a', rules.parseConfig({}));
    expect(s.board).toHaveLength(225);
    expect(fiveInARowPlayerMoves(s)).toHaveLength(225);
  });

  it('parses moves', () => {
    expect(rules.parseAction('MOVE', { point: 112 })).toEqual({ type: 'MOVE', payload: { point: 112 } });
    expect(rules.parseAction('MOVE', { point: 225 })).toBeNull();
    expect(rules.parseAction('MOVE', { point: '3' })).toBeNull();
    expect(rules.parseAction('PASS', {})).toBeNull();
  });
});

describe('five in a row: play', () => {
  it('places your stone and the computer answers next to the action', () => {
    const s = move(rules.init('a', rules.parseConfig({})), P(7, 7));
    expect(s.board[P(7, 7)]).toBe(1);
    const reply = s.lastMoves[1].point;
    expect(Math.abs(Math.floor(reply / FIAR_SIZE) - 7)).toBeLessThanOrEqual(2);
    expect(Math.abs((reply % FIAR_SIZE) - 7)).toBeLessThanOrEqual(2);
  });

  it('ignores occupied points and moves after the end', () => {
    const s = move(rules.init('a', rules.parseConfig({})), P(7, 7));
    expect(move(s, P(7, 7))).toBe(s);
    expect(move(s, s.lastMoves[1].point)).toBe(s);
    const done = { ...s, over: true };
    expect(move(done, 0)).toBe(done);
  });

  it('finds lines of five in every direction', () => {
    const b = empty();
    for (let k = 0; k < 5; k++) b[P(2 + k, 3 + k)] = 1;
    expect(fiarLineAt(b, P(4, 5), 1)).toEqual([P(2, 3), P(3, 4), P(4, 5), P(5, 6), P(6, 7)]);
    const anti = empty();
    for (let k = 0; k < 5; k++) anti[P(10 - k, k)] = -1;
    expect(fiarLineAt(anti, P(8, 2), -1)).toHaveLength(5);
    const four = empty();
    for (let k = 0; k < 4; k++) four[P(0, k)] = 1;
    expect(fiarLineAt(four, P(0, 0), 1)).toBeUndefined();
  });

  it('five in a row wins, with the line and score', () => {
    const s = withStones(
      [
        [7, 3, 1], [7, 4, 1], [7, 5, 1], [7, 6, 1],
        [0, 0, -1], [0, 2, -1], [0, 4, -1], [14, 14, -1],
      ],
      { level: 'easy' }
    );
    const won = move(s, P(7, 7));
    expect(won.over).toBe(true);
    expect(won.outcome).toBe('win');
    expect(won.line).toEqual([P(7, 3), P(7, 4), P(7, 5), P(7, 6), P(7, 7)]);
    // 600 + (400 − 8 × 5) on easy
    expect(rules.score(won)).toBe(960);
    expect(rules.result(won)).toEqual({ outcome: 'win', moves: 5, level: 'easy' });
  });

  it('the computer completes its five, or blocks yours on medium and hard', () => {
    const b = empty();
    for (let k = 0; k < 4; k++) b[P(3, 3 + k)] = -1;
    for (let k = 0; k < 4; k++) b[P(9, 3 + k)] = 1;
    b[P(3, 2)] = 1;
    for (const level of ['easy', 'medium', 'hard'] as const) expect(chooseFiveInARowMove(b, level, 'w', 9)).toBe(P(3, 7));
    const block = empty();
    for (let k = 0; k < 4; k++) block[P(9, 3 + k)] = 1;
    block[P(9, 2)] = -1;
    block[P(0, 0)] = -1;
    block[P(0, 14)] = -1;
    for (const level of ['medium', 'hard'] as const) expect(chooseFiveInARowMove(block, level, 'b', 7)).toBe(P(9, 7));
  });

  it('hard stops an open three before it becomes an open four', () => {
    const b = empty();
    b[P(7, 5)] = 1;
    b[P(7, 6)] = 1;
    b[P(7, 7)] = 1;
    b[P(6, 6)] = -1;
    b[P(8, 8)] = -1;
    const m = chooseFiveInARowMove(b, 'hard', 'three', 5);
    expect([P(7, 4), P(7, 8), P(7, 3), P(7, 9)]).toContain(m);
  });
});

describe('five in a row: exactly five', () => {
  it('a line of six doesn’t win with the switch on, and does without it', () => {
    const stones: Array<[number, number, FiveInARowCell]> = [
      [7, 2, 1], [7, 3, 1], [7, 4, 1], [7, 6, 1], [7, 7, 1],
      [0, 0, -1], [0, 2, -1], [0, 4, -1], [14, 14, -1], [14, 0, -1],
    ];
    const free = move(withStones(stones), P(7, 5));
    expect(free.outcome).toBe('win');
    expect(free.line).toHaveLength(5);
    const exact = move(withStones(stones, { exactFive: true }), P(7, 5));
    expect(exact.board[P(7, 5)]).toBe(1);
    expect(exact.outcome).not.toBe('win');
    expect(fiarLineAt(exact.board, P(7, 5), 1, true)).toBeUndefined();
  });
});

describe('five in a row: computer strength and speed', () => {
  it('hard beats easy and medium, and every move stays fast', () => {
    let slowest = 0;
    for (let g = 0; g < 3; g++) {
      const vsEasy = playMatch(`e${g}`, 'easy', 'hard');
      expect(vsEasy.s.outcome).toBe('loss');
      const vsMedium = playMatch(`m${g}`, 'medium', 'hard');
      expect(vsMedium.s.outcome).toBe('loss');
      const easyCpu = playMatch(`h${g}`, 'hard', 'easy');
      expect(easyCpu.s.outcome).toBe('win');
      slowest = Math.max(slowest, vsEasy.slowest, vsMedium.slowest, easyCpu.slowest);
    }
    // Each step is your move (read by the computer's own code) and the computer's reply.
    expect(slowest).toBeLessThan(250);
  });
});

describe('five in a row: replay, view and two players', () => {
  it('is deterministic and replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard' });
    for (let k = 0; k < 12 && !runtime.getSnapshot().state.over; k++) {
      clock.wait(500);
      const open = fiveInARowPlayerMoves(runtime.getSnapshot().state);
      runtime.dispatch('MOVE', { point: open[(k * 37) % open.length] });
    }
    expectReplayMatches(runtime, 'replay', config);
  });

  it('battle view hides only the seed and clock', () => {
    const s = move(rules.init('v', rules.parseConfig({})), 100);
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });

  it('two people take turns until one makes five', () => {
    let m = versusInit(rules, 'vs', {});
    for (let k = 0; k < 4; k++) {
      m = versusMove(rules, m, { seat: 0, action: ['MOVE', { point: P(5, k) }] })!;
      expect(versusMove(rules, m, { seat: 0, action: ['MOVE', { point: P(6, 6) }] })).toBeNull();
      m = versusMove(rules, m, { seat: 1, action: ['MOVE', { point: P(9, k) }] })!;
    }
    m = versusMove(rules, m, { seat: 0, action: ['MOVE', { point: P(5, 4) }] })!;
    expect(m.winner).toBe(0);
    const s = m.s as FiveInARowState;
    expect(s.board[P(9, 0)]).toBe(-1);
    expect(flipFiveInARow(flipFiveInARow(s))).toEqual(s);
  });
});
