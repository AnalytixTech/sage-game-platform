import { describe, expect, it } from 'vitest';
import { versusInit, versusMove } from '@sagegames/engine';
import {
  chooseReversiMove,
  flipReversi,
  REVERSI_CELLS,
  ReversiCell,
  reversiCount,
  reversiFlips,
  ReversiLevel,
  reversiMoves,
  reversiPlayerMoves,
  reversiRules as rules,
  reversiStart,
  ReversiState,
} from '@sagegames/game-reversi';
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

const P = (r: number, c: number) => r * 8 + c;
const move = (s: ReversiState, cell: number) => rules.reduce(s, { type: 'MOVE', payload: { cell } }, 0);
const empty = () => Array(REVERSI_CELLS).fill(0) as ReversiCell[];
const at = (board: ReversiCell[], extra: Partial<ReversiState> = {}): ReversiState => ({ ...rules.init('pos', rules.parseConfig({})), board, ...extra });

/** You play with the computer's own reading at `you`, as if from the other side. */
function playMatch(seed: string, you: ReversiLevel, cpu: ReversiLevel, anti = false) {
  let s = rules.init(seed, rules.parseConfig({ level: cpu, anti }));
  let slowest = 0;
  let youPassed = 0;
  while (!s.over) {
    const mine = chooseReversiMove(s.board.map((v) => -v) as ReversiCell[], you, `you-${seed}`, s.plies, anti);
    const before = s.turns;
    const from = s;
    const [next, took] = timed(() => move(from, mine));
    s = next;
    slowest = Math.max(slowest, took);
    youPassed += s.lastMoves.slice(-(s.turns - before)).filter((m) => m.by === 'you' && m.cell < 0).length;
    // Whenever the game goes on, you have a move.
    if (!s.over) expect(reversiPlayerMoves(s).length).toBeGreaterThan(0);
  }
  return { s, slowest, youPassed };
}

describe('reversi: setup', () => {
  it('starts with two discs each crossed in the middle and four moves for you', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', anti: false });
    expect(() => rules.parseConfig({ level: 'master' })).toThrow();
    const s = rules.init('a', rules.parseConfig({}));
    expect(s.board).toEqual(reversiStart());
    expect(reversiCount(s.board)).toEqual([2, 2]);
    expect(reversiPlayerMoves(s)).toEqual([P(2, 3), P(3, 2), P(4, 5), P(5, 4)]);
    expect(reversiFlips(s.board, P(2, 3), 1)).toEqual([P(3, 3)]);
  });

  it('parses moves', () => {
    expect(rules.parseAction('MOVE', { cell: 19 })).toEqual({ type: 'MOVE', payload: { cell: 19 } });
    expect(rules.parseAction('MOVE', { cell: 64 })).toBeNull();
    expect(rules.parseAction('MOVE', { cell: 1.5 })).toBeNull();
    expect(rules.parseAction('PASS', {})).toBeNull();
  });
});

describe('reversi: play', () => {
  it('turns over the trapped discs and the computer answers', () => {
    const s = move(rules.init('a', rules.parseConfig({})), P(2, 3));
    expect(s.lastMoves[0]).toEqual({ cell: P(2, 3), flipped: [P(3, 3)], by: 'you' });
    expect(s.lastMoves[1].by).toBe('cpu');
    expect(s.plies).toBe(2);
    expect(reversiCount(s.board)[0] + reversiCount(s.board)[1]).toBe(6);
  });

  it('turns over lines in several directions at once', () => {
    const b = empty();
    b[P(4, 4)] = 0;
    [P(3, 4), P(4, 3), P(3, 3)].forEach((p) => (b[p] = -1));
    [P(2, 4), P(4, 2), P(2, 2)].forEach((p) => (b[p] = 1));
    expect(reversiFlips(b, P(4, 4), 1).sort((x, y) => x - y)).toEqual([P(3, 3), P(3, 4), P(4, 3)]);
    // A gap breaks a line.
    b[P(3, 3)] = 0;
    expect(reversiFlips(b, P(4, 4), 1).sort((x, y) => x - y)).toEqual([P(3, 4), P(4, 3)]);
  });

  it('ignores occupied squares, squares that turn nothing, and moves after the end', () => {
    const s = rules.init('a', rules.parseConfig({}));
    expect(move(s, P(3, 3))).toBe(s);
    expect(move(s, 0)).toBe(s);
    const done = { ...s, over: true };
    expect(move(done, P(2, 3))).toBe(done);
  });

  it('the computer passes when it has no move, and you go again', () => {
    const b = empty();
    b[0] = 1;
    b[1] = -1;
    b[56] = 1;
    b[57] = -1;
    const s = move(at(b, { level: 'easy' }), 2);
    expect(s.over).toBe(false);
    expect(s.lastMoves.slice(-2)).toEqual([
      { cell: 2, flipped: [1], by: 'you' },
      { cell: -1, flipped: [], by: 'cpu' },
    ]);
    expect(reversiPlayerMoves(s)).toEqual([58]);
    const won = move(s, 58);
    expect(won.over).toBe(true);
    expect(won.outcome).toBe('win');
    expect(reversiCount(won.board)).toEqual([6, 0]);
    // 500 + 8 × 6 on easy
    expect(rules.score(won)).toBe(548);
    expect(rules.result(won)).toEqual({ outcome: 'win', discs: 6, cpuDiscs: 0, corners: 2, moves: 2, level: 'easy', anti: false });
  });

  it('you pass when you have no move and the computer plays on, and the game always leaves you a move', () => {
    let passes = 0;
    for (let g = 0; g < 6; g++) passes += playMatch(`pass${g}`, 'easy', 'hard').youPassed;
    expect(passes).toBeGreaterThan(0);
  });

  it('a full board ends the game, and the bigger side wins', () => {
    const b = Array.from({ length: REVERSI_CELLS }, (_, p) => (p < 34 ? 1 : -1)) as ReversiCell[];
    b[63] = 0;
    b[62] = 1;
    // Playing h8 turns g8's neighbours… whichever way, the board fills and the game ends.
    expect(reversiMoves(b, 1)).toContain(63);
    const end = move(at(b), 63);
    expect(end.over).toBe(true);
    const [mine, theirs] = reversiCount(end.board);
    expect(mine + theirs).toBe(64);
    expect(end.outcome).toBe(mine > theirs ? 'win' : 'loss');
  });
});

describe('reversi: anti', () => {
  it('fewer discs wins with the switch on', () => {
    const b = empty();
    b[0] = 1;
    b[1] = -1;
    b[56] = 1;
    b[57] = -1;
    const s = move(move(at(b, { anti: true }), 2), 58);
    expect(s.over).toBe(true);
    expect(s.outcome).toBe('loss');
    expect(rules.result(s).anti).toBe(true);
    const plain = move(move(at(b), 2), 58);
    expect(plain.outcome).toBe('win');
  });

  it('the anti computer plays differently from the plain one', () => {
    const s = rules.init('d', rules.parseConfig({ level: 'hard' }));
    const plain = move(s, P(2, 3));
    const anti = move({ ...s, anti: true }, P(2, 3));
    let differ = plain.lastMoves[1].cell !== anti.lastMoves[1].cell;
    let a = plain;
    let b = anti;
    for (let k = 0; k < 6 && !differ; k++) {
      const m = reversiPlayerMoves(a)[0];
      if (!reversiPlayerMoves(b).includes(m)) break;
      a = move(a, m);
      b = move(b, m);
      differ = JSON.stringify(a.board) !== JSON.stringify(b.board);
    }
    expect(differ).toBe(true);
  });
});

describe('reversi: computer strength and speed', () => {
  it('hard beats easy and medium, and every reply stays fast', () => {
    let slowest = 0;
    for (let g = 0; g < 3; g++) {
      for (const anti of [false, true]) {
        const vsEasy = playMatch(`e${g}${anti}`, 'easy', 'hard', anti);
        expect(vsEasy.s.outcome).toBe('loss');
        const easyCpu = playMatch(`h${g}${anti}`, 'hard', 'easy', anti);
        expect(easyCpu.s.outcome).toBe('win');
        slowest = Math.max(slowest, vsEasy.slowest, easyCpu.slowest);
      }
      expect(playMatch(`m${g}`, 'medium', 'hard').s.outcome).toBe('loss');
    }
    // A reply can hold two computer moves when you have to pass.
    expect(slowest).toBeLessThan(250);
    // Fifteen full games: about 80 s in all on a busy laptop. The limit above is the one that matters.
  }, 180_000);

  it('a single hard move is quick, plain or anti', () => {
    for (const anti of [false, true]) {
      let s = rules.init('speed', rules.parseConfig({ level: 'medium', anti }));
      let slowest = 0;
      while (!s.over) {
        const board = s;
        slowest = Math.max(slowest, timed(() => chooseReversiMove(board.board.map((v) => -v) as ReversiCell[], 'hard', 'speed', board.plies, anti))[1]);
        s = move(s, reversiPlayerMoves(s)[0]);
      }
      expect(slowest).toBeLessThan(120);
    }
  });
});

describe('reversi: replay, view and two players', () => {
  it('is deterministic and replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard' });
    for (let k = 0; k < 20 && !runtime.getSnapshot().state.over; k++) {
      clock.wait(500);
      const open = reversiPlayerMoves(runtime.getSnapshot().state);
      runtime.dispatch('MOVE', { cell: open[(k * 7) % open.length] });
    }
    expectReplayMatches(runtime, 'replay', config);
  });

  it('battle view hides only the seed and clock', () => {
    const s = move(rules.init('v', rules.parseConfig({})), P(2, 3));
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });

  it('two people take turns, each seeing their own colour as dark', () => {
    let m = versusInit(rules, 'vs', {});
    m = versusMove(rules, m, { seat: 0, action: ['MOVE', { cell: P(2, 3) }] })!;
    expect(versusMove(rules, m, { seat: 0, action: ['MOVE', { cell: P(2, 2) }] })).toBeNull();
    // Seat 1 sees the board with colours swapped: their discs are 1.
    m = versusMove(rules, m, { seat: 1, action: ['MOVE', { cell: P(2, 2) }] })!;
    const s = m.s as ReversiState;
    expect(s.board[P(2, 2)]).toBe(-1);
    expect(s.board[P(2, 3)]).toBe(1);
    expect(flipReversi(flipReversi(s))).toEqual(s);
    expect(m.turn).toBe(0);
  });

  it('when the other player has no move, you play again', () => {
    const b = empty();
    b[0] = 1;
    b[1] = -1;
    b[56] = 1;
    b[57] = -1;
    let m = { s: at(b), turn: 0 as const, plies: 0, winner: null };
    m = versusMove(rules, m, { seat: 0, action: ['MOVE', { cell: 2 }] }) as typeof m;
    expect(m.turn).toBe(0);
    const end = versusMove(rules, m, { seat: 0, action: ['MOVE', { cell: 58 }] })!;
    expect(end.winner).toBe(0);
  });
});
