import { describe, expect, it } from 'vitest';
import { versusInit, versusMove } from '@sagegames/engine';
import {
  applyDropFour,
  chooseDropFourMove,
  DROP_CELLS,
  DROP_COLS,
  DROP_MAX_MOVES,
  dropFourLine,
  DropFourCell,
  DropFourLevel,
  DropFourMove,
  dropFourPlayerMoves,
  dropFourRules as rules,
  DropFourState,
  dropRow,
  flipDropFour,
} from '@sagegames/game-drop-four';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

/** Runs a pure step and times it; a slow reading is taken again (up to twice), so a busy test machine doesn't count. */
function timed<T>(step: () => T): [T, number] {
  let t0 = performance.now();
  const out = step();
  let best = performance.now() - t0;
  for (let k = 0; k < 2 && best > 40; k++) {
    t0 = performance.now();
    step();
    best = Math.min(best, performance.now() - t0);
  }
  return [out, best];
}

const P = (r: number, c: number) => r * DROP_COLS + c;
const move = (s: DropFourState, m: DropFourMove) => rules.reduce(s, { type: 'MOVE', payload: m }, 0);
const empty = () => Array(DROP_CELLS).fill(0) as DropFourCell[];
/** A board from a picture, top row first: x yours, o the computer's, . empty. */
const parse = (rows: string) => rows.replace(/\s+/g, '').split('').map((ch) => (ch === 'x' ? 1 : ch === 'o' ? -1 : 0)) as DropFourCell[];
const at = (board: DropFourCell[], extra: Partial<DropFourState> = {}): DropFourState => {
  const stones = board.filter((c) => c !== 0).length;
  return { ...rules.init('pos', rules.parseConfig({})), board, plies: stones, moves: board.filter((c) => c === 1).length, ...extra };
};
const key = (board: readonly DropFourCell[]) => board.map((c) => c + 1).join('');

/** You play with the computer's own reading at `you`, as if from the other side. */
function playMatch(seed: string, you: DropFourLevel, cpu: DropFourLevel, popOut = false) {
  let s = rules.init(seed, rules.parseConfig({ level: cpu, popOut }));
  let slowest = 0;
  while (!s.over) {
    const mine = chooseDropFourMove(s.board.map((v) => -v) as DropFourCell[], you, `you-${seed}`, s.plies, popOut);
    const before = s;
    const [next, took] = timed(() => move(before, mine));
    s = next;
    slowest = Math.max(slowest, took);
  }
  return { s, slowest };
}

describe('drop four: setup', () => {
  it('defaults to medium without pop out', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', popOut: false });
    expect(rules.parseConfig({ level: 'hard', popOut: true })).toEqual({ level: 'hard', popOut: true });
    expect(() => rules.parseConfig({ level: 'master' })).toThrow();
    const s = rules.init('a', rules.parseConfig({}));
    expect(s.board).toHaveLength(42);
    expect(dropFourPlayerMoves(s).map((m) => m.col).sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('parses moves', () => {
    expect(rules.parseAction('MOVE', { col: 3 })).toEqual({ type: 'MOVE', payload: { col: 3 } });
    expect(rules.parseAction('MOVE', { col: 0, pop: true })).toEqual({ type: 'MOVE', payload: { col: 0, pop: true } });
    expect(rules.parseAction('MOVE', { col: 2, pop: false })).toEqual({ type: 'MOVE', payload: { col: 2 } });
    expect(rules.parseAction('MOVE', { col: 7 })).toBeNull();
    expect(rules.parseAction('MOVE', { col: -1 })).toBeNull();
    expect(rules.parseAction('MOVE', { col: 1, pop: 'yes' })).toBeNull();
    expect(rules.parseAction('DROP', { col: 1 })).toBeNull();
  });
});

describe('drop four: play', () => {
  it('a disc falls to the lowest free cell and the computer answers', () => {
    const s = move(rules.init('a', rules.parseConfig({})), { col: 3 });
    expect(s.board[P(5, 3)]).toBe(1);
    expect(s.plies).toBe(2);
    expect(s.lastMoves[0]).toEqual({ col: 3, row: 5, pop: false, by: 'you' });
    const reply = s.lastMoves[1];
    expect(reply.by).toBe('cpu');
    expect(s.board[P(reply.row, reply.col)]).toBe(-1);
    expect(dropRow(s.board, 3)).toBe(reply.col === 3 ? 3 : 4);
  });

  it('ignores a full column, pops when pop out is off, and moves after the end', () => {
    const board = parse(`
      x......
      o......
      x......
      o......
      x......
      o......`);
    const s = at(board);
    expect(move(s, { col: 0 })).toBe(s);
    expect(move(s, { col: 1, pop: true })).toBe(s);
    const done = { ...s, over: true };
    expect(move(done, { col: 3 })).toBe(done);
  });

  it('finds lines of four in every direction', () => {
    const across = parse('.......' + '.......' + '.......' + '.......' + '.......' + '.xxxx..');
    expect(dropFourLine(across, 1)).toEqual([P(5, 1), P(5, 2), P(5, 3), P(5, 4)]);
    const down = empty();
    for (let r = 2; r < 6; r++) down[P(r, 6)] = -1;
    expect(dropFourLine(down, -1)).toHaveLength(4);
    expect(dropFourLine(down, 1)).toBeUndefined();
    const diag = empty();
    for (let k = 0; k < 4; k++) diag[P(5 - k, k)] = 1;
    expect(dropFourLine(diag, 1)).toEqual([P(2, 3), P(3, 2), P(4, 1), P(5, 0)]);
  });

  it('four in a row wins, with the line and score', () => {
    const s = at(
      parse(`
      .......
      .......
      .......
      .......
      ooo....
      xxx....`),
      { level: 'easy' }
    );
    const won = move(s, { col: 3 });
    expect(won.over).toBe(true);
    expect(won.outcome).toBe('win');
    expect(won.endReason).toBe('four');
    expect(won.line).toEqual([P(5, 0), P(5, 1), P(5, 2), P(5, 3)]);
    // 600 + (300 − 12 × 4) on easy
    expect(rules.score(won)).toBe(852);
    expect(rules.result(won)).toEqual({ outcome: 'win', moves: 4, level: 'easy', popOut: false });
  });

  it('a full frame with no line is a draw', () => {
    const board = parse('ooxoxo.ooxooxxxxoxoxooxoxooxooxxxoxxoxoxxx');
    const drawn = move(at(board), { col: 6 });
    expect(drawn.over).toBe(true);
    expect(drawn.outcome).toBe('draw');
    expect(drawn.endReason).toBe('full');
    expect(rules.score(drawn)).toBe(Math.round(250 * 1.5));
  });

  it('the computer completes its four at every level, and blocks yours on medium and hard', () => {
    const win = parse(`
      .......
      .......
      .......
      .......
      .x.x...
      ox.ooox`);
    for (const level of ['easy', 'medium', 'hard'] as const) expect(chooseDropFourMove(win, level, 'w', 6)).toEqual({ col: 2 });
    const block = parse(`
      .......
      .......
      .......
      .......
      o......
      oxxx...`);
    for (const level of ['medium', 'hard'] as const) expect(chooseDropFourMove(block, level, 'b', 5)).toEqual({ col: 4 });
  });

  it('hard stops an open three on the bottom row', () => {
    const b = parse(`
      .......
      .......
      .......
      .......
      .......
      ..xx.o.`);
    const m = chooseDropFourMove(b, 'hard', 'three', 3);
    expect([1, 4]).toContain(m.col);
  });
});

describe('drop four: pop out', () => {
  it('pops your own bottom disc and lets the column fall', () => {
    const board = parse(`
      .......
      .......
      .......
      o......
      x......
      x.o....`);
    const s = at(board, { popOut: true });
    expect(dropFourPlayerMoves(s).filter((m) => m.pop)).toEqual([{ col: 0, pop: true }]);
    expect(applyDropFour(board, { col: 0, pop: true }, 1).filter((_, p) => p % DROP_COLS === 0)).toEqual([0, 0, 0, 0, -1, 1]);
    // The computer's disc can't be popped by you.
    expect(move(s, { col: 2, pop: true })).toBe(s);
    const next = move(s, { col: 0, pop: true });
    expect(next.lastMoves[0]).toEqual({ col: 0, row: -1, pop: true, by: 'you' });
    expect(next.plies).toBe(s.plies + 2);
  });

  it('a pop that lines up four for both sides wins for the one who popped', () => {
    const board = parse(`
      .......
      .......
      o......
      xooo...
      oxxx...
      xoxo...`);
    const s = at(board, { popOut: true });
    expect(dropFourLine(board, 1)).toBeUndefined();
    expect(dropFourLine(board, -1)).toBeUndefined();
    const won = move(s, { col: 0, pop: true });
    expect(dropFourLine(won.board, 1)).toBeDefined();
    expect(dropFourLine(won.board, -1)).toBeDefined();
    expect(won.outcome).toBe('win');
    expect(won.line).toEqual([P(4, 0), P(4, 1), P(4, 2), P(4, 3)]);
    expect(rules.result(won).popOut).toBe(true);
  });

  it('a full frame is not a draw while a pop is possible', () => {
    const board = parse('ooxoxo.ooxooxxxxoxoxooxoxooxooxxxoxxoxoxxx');
    const s = move(at(board, { popOut: true }), { col: 6 });
    expect(s.endReason).not.toBe('full');
    expect(s.board.filter((c) => c === 0).length).toBeGreaterThan(0);
  });

  it('a position seen for the third time is a draw, and so is a very long game', () => {
    const s0 = at(empty(), { popOut: true });
    const once = move(s0, { col: 3 });
    const k = key(once.board);
    const thrice = move({ ...s0, seen: [k, k] }, { col: 3 });
    expect(thrice.board).toEqual(once.board);
    expect(thrice.outcome).toBe('draw');
    expect(thrice.endReason).toBe('repetition');
    const long = move({ ...s0, moves: DROP_MAX_MOVES - 1 }, { col: 3 });
    expect(long.endReason).toBe('move_limit');
    // Without pop out the count doesn't matter.
    const plain = move({ ...s0, popOut: false, seen: [k, k], moves: DROP_MAX_MOVES - 1 }, { col: 3 });
    expect(plain.over).toBe(false);
  });
});

describe('drop four: computer strength and speed', () => {
  it('hard beats easy and medium, and every move stays fast', () => {
    let slowest = 0;
    for (let g = 0; g < 3; g++) {
      const vsEasy = playMatch(`e${g}`, 'easy', 'hard');
      expect(vsEasy.s.outcome).toBe('loss');
      const easyCpu = playMatch(`h${g}`, 'hard', 'easy');
      expect(easyCpu.s.outcome).toBe('win');
      const popEasy = playMatch(`p${g}`, 'easy', 'hard', true);
      expect(popEasy.s.outcome).toBe('loss');
      slowest = Math.max(slowest, vsEasy.slowest, easyCpu.slowest, popEasy.slowest);
    }
    // Each step is the computer's reply inside reduce.
    expect(slowest).toBeLessThan(150);
  });

  it('medium loses to hard more often than not', () => {
    let losses = 0;
    for (let g = 0; g < 4; g++) if (playMatch(`m${g}`, 'medium', 'hard').s.outcome === 'loss') losses++;
    expect(losses).toBeGreaterThanOrEqual(3);
  });
});

describe('drop four: replay, view and two players', () => {
  it('is deterministic and replays identically on the server', () => {
    for (const popOut of [false, true]) {
      const { runtime, clock, config } = startGame(rules, `replay${popOut}`, { level: 'hard', popOut });
      for (let k = 0; k < 15 && !runtime.getSnapshot().state.over; k++) {
        clock.wait(500);
        const open = dropFourPlayerMoves(runtime.getSnapshot().state);
        runtime.dispatch('MOVE', open[(k * 5) % open.length]);
      }
      expectReplayMatches(runtime, `replay${popOut}`, config);
    }
    const a = move(rules.init('same', rules.parseConfig({ level: 'medium' })), { col: 2 });
    const b = move(rules.init('same', rules.parseConfig({ level: 'medium' })), { col: 2 });
    expect(a).toEqual(b);
  });

  it('battle view hides only the seed and clock', () => {
    const s = move(rules.init('v', rules.parseConfig({})), { col: 1 });
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });

  it('two people take turns until one makes four', () => {
    let m = versusInit(rules, 'vs', {});
    for (let k = 0; k < 3; k++) {
      m = versusMove(rules, m, { seat: 0, action: ['MOVE', { col: k }] })!;
      expect(versusMove(rules, m, { seat: 0, action: ['MOVE', { col: 6 }] })).toBeNull();
      m = versusMove(rules, m, { seat: 1, action: ['MOVE', { col: k }] })!;
    }
    m = versusMove(rules, m, { seat: 0, action: ['MOVE', { col: 3 }] })!;
    expect(m.winner).toBe(0);
    const s = m.s as DropFourState;
    expect(flipDropFour(flipDropFour(s))).toEqual(s);
  });

  it('two people can pop out, and repeats count from each side', () => {
    let m = versusInit(rules, 'vp', { popOut: true });
    m = versusMove(rules, m, { seat: 0, action: ['MOVE', { col: 0 }] })!;
    m = versusMove(rules, m, { seat: 1, action: ['MOVE', { col: 6 }] })!;
    // Pop and drop again: the position after the first two drops comes back a second time…
    for (const [seat, action] of [
      [0, { col: 0, pop: true }],
      [1, { col: 6, pop: true }],
      [0, { col: 0 }],
      [1, { col: 6 }],
      [0, { col: 0, pop: true }],
      [1, { col: 6, pop: true }],
    ] as const) {
      m = versusMove(rules, m, { seat, action: ['MOVE', action] })!;
      expect(m.winner).toBeNull();
    }
    // …and a third time: a draw.
    m = versusMove(rules, m, { seat: 0, action: ['MOVE', { col: 0 }] })!;
    expect(m.winner).toBe('draw');
    const s = m.s as DropFourState;
    expect(s.over).toBe(true);
    expect(s.endReason).toBe('repetition');
  });
});
