import { describe, expect, it } from 'vitest';
import { versusInit, versusMove } from '@sagegames/engine';
import { chooseHexMove, flipHex, hexCanSwap, HexCell, hexGrid, HexLevel, hexMirror, hexPlayerMoves, hexRules as rules, HexState, hexWinningPath } from '@sagegames/game-hex';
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

const move = (s: HexState, cell: number) => rules.reduce(s, { type: 'MOVE', payload: { cell } }, 0);
const at = (size: number, stones: Array<[number, number, HexCell]>, extra: Partial<HexState> = {}): HexState => {
  const s = rules.init('pos', rules.parseConfig({ size, ...extra }));
  const board = s.board.slice() as HexCell[];
  for (const [r, c, v] of stones) board[r * size + c] = v;
  const plies = stones.length;
  return { ...s, board, plies, moves: stones.filter((x) => x[2] === 1).length, ...extra };
};

/** You play with the computer's own reading at `you`, from the other side of the mirrored board. */
function playMatch(seed: string, you: HexLevel, cpu: HexLevel, size = 11) {
  let s = rules.init(seed, rules.parseConfig({ level: cpu, size }));
  let slowest = 0;
  while (!s.over) {
    const mine = chooseHexMove({ ...flipHex(s), level: you, seed: `you-${seed}` });
    const before = s;
    const [next, took] = timed(() => move(before, hexMirror(size, mine)));
    s = next;
    slowest = Math.max(slowest, took);
  }
  return { s, slowest };
}

describe('hex: setup', () => {
  it('starts with an empty 11×11 board by default, and takes 9×9 and 7×7', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', size: 11, swapRule: false });
    expect(rules.parseConfig({ size: 9 }).size).toBe(9);
    expect(rules.parseConfig({ size: 8 }).size).toBe(7);
    expect(rules.parseConfig({ size: 30 }).size).toBe(11);
    expect(() => rules.parseConfig({ level: 'master' })).toThrow();
    expect(() => rules.parseConfig({ swapRule: 'yes' })).toThrow();
    const s = rules.init('a', rules.parseConfig({ size: 7 }));
    expect(s.board).toHaveLength(49);
    expect(hexPlayerMoves(s)).toHaveLength(49);
  });

  it('parses moves and swaps', () => {
    expect(rules.parseAction('MOVE', { cell: 60 })).toEqual({ type: 'MOVE', payload: { cell: 60 } });
    expect(rules.parseAction('MOVE', { cell: 121 })).toBeNull();
    expect(rules.parseAction('MOVE', { cell: -1 })).toBeNull();
    expect(rules.parseAction('SWAP', {})).toEqual({ type: 'SWAP', payload: {} });
    expect(rules.parseAction('PASS', {})).toBeNull();
  });

  it('each cell touches six others in the middle, fewer on the edges', () => {
    const g = hexGrid(5);
    expect(g.neighbours[12].sort((a, b) => a - b)).toEqual([7, 8, 11, 13, 16, 17]);
    expect(g.neighbours[0].sort((a, b) => a - b)).toEqual([1, 5]);
    expect(g.neighbours[4].sort((a, b) => a - b)).toEqual([3, 8, 9]);
  });
});

describe('hex: play', () => {
  it('places your stone and the computer answers on an empty cell', () => {
    const s = move(rules.init('a', rules.parseConfig({ size: 7 })), 24);
    expect(s.board[24]).toBe(1);
    expect(s.board.filter((v) => v === -1)).toHaveLength(1);
    expect(s.plies).toBe(2);
    expect(s.moves).toBe(1);
    expect(s.lastMoves.map((m) => m.by)).toEqual(['you', 'cpu']);
  });

  it('ignores taken cells, cells off a small board, a swap against the computer, and moves after the end', () => {
    const s = move(rules.init('a', rules.parseConfig({ size: 7, swapRule: true })), 0);
    const taken = s.lastMoves[1].cell;
    expect(move(s, taken)).toBe(s);
    expect(move(s, 0)).toBe(s);
    expect(move(s, 60)).toBe(s);
    expect(rules.reduce(s, { type: 'SWAP', payload: {} }, 0)).toBe(s);
    expect(move({ ...s, over: true }, 30)).toEqual({ ...s, over: true });
  });

  it('a chain from top to bottom wins for you, and left to right for the computer', () => {
    const col: Array<[number, number, HexCell]> = [0, 1, 2, 3, 4, 5].map((r) => [r, 3, 1]);
    const s = at(7, [...col, [0, 0, -1], [1, 0, -1], [2, 0, -1], [3, 0, -1], [4, 0, -1], [5, 0, -1]]);
    const won = move(s, 6 * 7 + 3);
    expect(won.over).toBe(true);
    expect(won.outcome).toBe('win');
    expect(won.line).toEqual([3, 10, 17, 24, 31, 38, 45]);
    expect(rules.score(won)).toBeGreaterThan(600);
    expect(rules.result(won)).toMatchObject({ outcome: 'win', size: 7 });
    // A bent chain counts: the cells on a slant are joined too.
    const slant = Int8Array.from(Array(25).fill(0));
    for (const p of [2, 7, 12, 11, 16, 21]) slant[p] = 1;
    expect(hexWinningPath(slant, 5, 1)).toEqual([2, 7, 11, 16, 21]);
    expect(hexWinningPath(slant, 5, -1)).toBeUndefined();
    const row = Int8Array.from(Array(25).fill(0));
    for (const p of [10, 11, 12, 13, 14]) row[p] = -1;
    expect(hexWinningPath(row, 5, -1)).toEqual([10, 11, 12, 13, 14]);
  });

  it('the computer takes a winning cell and blocks yours', () => {
    // It needs one more stone on the right edge of row 3.
    const cpu: Array<[number, number, HexCell]> = [0, 1, 2, 3, 4, 5].map((c) => [3, c, -1]);
    const s = at(7, [...cpu, [0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 4, 1], [0, 5, 1]], { level: 'easy' });
    const next = move(s, 6 * 7);
    expect(next.outcome).toBe('loss');
    expect([2 * 7 + 6, 3 * 7 + 6]).toContain(next.lastMoves[next.lastMoves.length - 1].cell);
    expect(rules.score(next)).toBeLessThan(150);
    // Your column needs one more stone at the bottom, and only one cell is left for it.
    const mine: Array<[number, number, HexCell]> = [0, 1, 2, 3, 4, 5].map((r) => [r, 2, 1]);
    const t = at(7, [...mine, [6, 1, -1], [5, 6, -1], [4, 6, -1], [3, 6, -1], [2, 6, -1], [1, 6, -1]], { level: 'easy' });
    const blocked = move(t, 6);
    expect(blocked.over).toBe(false);
    expect(blocked.board[6 * 7 + 2]).toBe(-1);
  });

  it('keeps a bridge when you push into it', () => {
    // Computer stones at d4 and f3 share the cells e3 and e4; you take one, it takes the other.
    const s = at(9, [[4, 4, -1], [3, 6, -1], [0, 4, 1], [8, 4, 1]], { level: 'medium' });
    const next = move(s, 3 * 9 + 5);
    expect(next.board[4 * 9 + 5]).toBe(-1);
  });
});

describe('hex: swap rule', () => {
  it('hard takes over a strong opening stone, mirrored, and you move again', () => {
    const s = move(rules.init('sw', rules.parseConfig({ size: 11, level: 'hard', swapRule: true })), 5 * 11 + 4);
    expect(s.swapped).toBe(true);
    expect(s.board.filter((v) => v !== 0)).toHaveLength(1);
    expect(s.board[4 * 11 + 5]).toBe(-1);
    expect(s.lastMoves[1]).toEqual({ cell: 4 * 11 + 5, by: 'cpu', swap: true });
    expect(s.plies).toBe(2);
    const next = move(s, 60);
    expect(next.board.filter((v) => v !== 0)).toHaveLength(3);
  });

  it('leaves a weak edge stone, never swaps on easy, and never swaps with the switch off', () => {
    const edge = move(rules.init('sw', rules.parseConfig({ level: 'hard', swapRule: true })), 2);
    expect(edge.swapped).toBe(false);
    const easy = move(rules.init('sw', rules.parseConfig({ level: 'easy', swapRule: true })), 60);
    expect(easy.swapped).toBe(false);
    const off = move(rules.init('sw', rules.parseConfig({ level: 'hard' })), 60);
    expect(off.swapped).toBe(false);
    expect(off.board[60]).toBe(1);
  });

  it('in a two-person game the second player may swap once, straight after the first stone', () => {
    let m = versusInit(rules, 'vs', { size: 7, swapRule: true });
    m = versusMove(rules, m, { seat: 0, action: ['MOVE', { cell: 2 * 7 + 4 }] })!;
    expect(versusMove(rules, m, { seat: 0, action: ['SWAP', {}] })).toBeNull();
    const seen = flipHex(m.s as HexState);
    expect(hexCanSwap(seen)).toBe(true);
    m = versusMove(rules, m, { seat: 1, action: ['SWAP', {}] })!;
    const s = m.s as HexState;
    // The stone now belongs to seat 1, mirrored across the long diagonal.
    expect(s.board[2 * 7 + 4]).toBe(0);
    expect(s.board[4 * 7 + 2]).toBe(-1);
    expect(s.swapped).toBe(true);
    expect(m.turn).toBe(0);
    expect(hexCanSwap(s)).toBe(false);
    m = versusMove(rules, m, { seat: 0, action: ['MOVE', { cell: 24 }] })!;
    expect(versusMove(rules, m, { seat: 1, action: ['SWAP', {}] })).toBeNull();
    // Without the switch there is no swap.
    let plain = versusInit(rules, 'vs', { size: 7 });
    plain = versusMove(rules, plain, { seat: 0, action: ['MOVE', { cell: 24 }] })!;
    expect(versusMove(rules, plain, { seat: 1, action: ['SWAP', {}] })).toBeNull();
  });
});

describe('hex: computer strength and speed', () => {
  it('hard beats easy and medium, even moving second', () => {
    let vsEasy = 0;
    let vsMedium = 0;
    for (let i = 0; i < 4; i++) {
      if (playMatch(`e${i}`, 'easy', 'hard').s.outcome === 'loss') vsEasy++;
      if (playMatch(`m${i}`, 'medium', 'hard').s.outcome === 'loss') vsMedium++;
    }
    expect(vsEasy).toBe(4);
    expect(vsMedium).toBeGreaterThanOrEqual(3);
  });

  it('medium beats easy', () => {
    let wins = 0;
    for (let i = 0; i < 4; i++) if (playMatch(`me${i}`, 'easy', 'medium', 9).s.outcome === 'loss') wins++;
    expect(wins).toBeGreaterThanOrEqual(3);
  });

  it('a hard reply on the full board stays quick', () => {
    let slowest = 0;
    for (let i = 0; i < 3; i++) slowest = Math.max(slowest, playMatch(`speed${i}`, 'medium', 'hard').slowest);
    expect(slowest).toBeLessThan(250);
  });
});

describe('hex: replay, view and two players', () => {
  it('is deterministic and replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard', size: 9, swapRule: true });
    for (let k = 0; k < 30 && !runtime.getSnapshot().state.over; k++) {
      clock.wait(500);
      const open = hexPlayerMoves(runtime.getSnapshot().state);
      runtime.dispatch('MOVE', { cell: open[(k * 13 + 40) % open.length] });
    }
    expectReplayMatches(runtime, 'replay', config);
    const a = move(rules.init('same', rules.parseConfig({ level: 'medium' })), 60);
    const b = move(rules.init('same', rules.parseConfig({ level: 'medium' })), 60);
    expect(a).toEqual(b);
  });

  it('battle view hides only the seed and clock', () => {
    const s = move(rules.init('v', rules.parseConfig({})), 60);
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });

  it('two people take turns, each joining top to bottom on their own board', () => {
    let m = versusInit(rules, 'vs', { size: 7 });
    m = versusMove(rules, m, { seat: 0, action: ['MOVE', { cell: 3 }] })!;
    expect(versusMove(rules, m, { seat: 0, action: ['MOVE', { cell: 4 }] })).toBeNull();
    // Seat 1 sees the board mirrored with colours swapped: their stones are 1.
    m = versusMove(rules, m, { seat: 1, action: ['MOVE', { cell: 3 }] })!;
    const s = m.s as HexState;
    expect(s.board[3]).toBe(1);
    expect(s.board[3 * 7]).toBe(-1);
    expect(flipHex(flipHex(s))).toEqual(s);
    // Seat 1 joins its edges (left to right in seat 0's view) and wins.
    for (let r = 1; r < 7; r++) {
      m = versusMove(rules, m, { seat: 0, action: ['MOVE', { cell: 6 * 7 + r - 1 }] })!;
      const next = versusMove(rules, m, { seat: 1, action: ['MOVE', { cell: r * 7 + 3 }] });
      if (r < 6) m = next!;
      else {
        expect(next!.winner).toBe(1);
        expect((next!.s as HexState).outcome).toBe('loss');
      }
    }
  });

  it('awards its achievements', () => {
    const ids = (r: object) => rules.achievements!.filter((a) => a.earned(r as never)).map((a) => a.id);
    expect(ids({ outcome: 'win', moves: 9, size: 7, level: 'hard', swapped: false })).toEqual(['hex_first_win', 'hex_quick']);
    expect(ids({ outcome: 'win', moves: 30, size: 11, level: 'hard', swapped: false })).toEqual(['hex_first_win', 'hex_hard_win']);
    expect(ids({ outcome: 'loss', moves: 9, size: 7, level: 'hard', swapped: false })).toEqual([]);
  });
});
