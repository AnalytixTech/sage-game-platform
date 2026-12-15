import { describe, expect, it } from 'vitest';
import { versusInit, versusMove } from '@sagegames/engine';
import {
  chooseNmmMove,
  flipNineMensMorris,
  NMM_LINES,
  NMM_MILLS,
  NMM_NEIGHBOURS,
  NMM_PIECES,
  NMM_QUIET_MOVES,
  NmmCell,
  nmmMillAt,
  nmmMoves,
  nmmPlayerMoves,
  nmmSwitches,
  nmmTargets,
  nineMensMorrisRules as rules,
  NmmState,
} from '@sagegames/game-nine-mens-morris';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const move = (s: NmmState, path: number[]) => rules.reduce(s, { type: 'MOVE', payload: { path } }, 0);
const board = (mine: number[], theirs: number[]): NmmCell[] => {
  const b = Array(24).fill(0) as NmmCell[];
  mine.forEach((p) => (b[p] = 1));
  theirs.forEach((p) => (b[p] = -1));
  return b;
};
const midGame = (mine: number[], theirs: number[], extra: Partial<NmmState> = {}): NmmState => ({
  ...rules.init('mid', rules.parseConfig({})),
  board: board(mine, theirs),
  placed: [NMM_PIECES, NMM_PIECES],
  moves: 9,
  plies: 18,
  ...extra,
});
const keys = (paths: number[][]) => paths.map((p) => p.join('-')).sort();

/** Play a whole game: your side picks with the computer's own search at `you`, the computer replies at its level. */
function playOut(seed: string, you: 'easy' | 'medium' | 'hard', cpu: 'easy' | 'medium' | 'hard', config: Record<string, unknown> = {}) {
  let s = rules.init(seed, rules.parseConfig({ ...config, level: cpu }));
  let worst = 0;
  while (!s.over) {
    const m = chooseNmmMove(s.board, s.placed, you, `${seed}-you`, s.plies, nmmSwitches(s), 1);
    const t = performance.now();
    s = move(s, m);
    worst = Math.max(worst, performance.now() - t);
  }
  return { s, worst };
}

describe('nine men’s morris: board', () => {
  it('has 24 points, 16 mills and no diagonals', () => {
    expect(NMM_MILLS).toHaveLength(16);
    expect(NMM_LINES).toHaveLength(16);
    // Corners join two points, side middles of the outer and inner squares three, of the middle square four.
    expect(NMM_NEIGHBOURS[0].length).toBe(2);
    expect(NMM_NEIGHBOURS[1].length).toBe(3);
    expect(NMM_NEIGHBOURS[9].length).toBe(4);
    expect(NMM_NEIGHBOURS[8]).not.toContain(0);
    for (let p = 0; p < 24; p++) for (const q of NMM_NEIGHBOURS[p]) expect(NMM_NEIGHBOURS[q]).toContain(p);
  });

  it('parses config and actions', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', flying: true, millsSafe: true });
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
    expect(() => rules.parseConfig({ flying: 'yes' })).toThrow();
    expect(rules.parseAction('MOVE', { path: [3, 2, 9] })).toEqual({ type: 'MOVE', payload: { path: [3, 2, 9] } });
    expect(rules.parseAction('MOVE', { path: [24] })).toBeNull();
    expect(rules.parseAction('MOVE', { path: [] })).toBeNull();
    expect(rules.parseAction('MOVE', { path: [1, 2, 3, 4] })).toBeNull();
    expect(rules.parseAction('MOVE', { path: [1.5] })).toBeNull();
    expect(rules.parseAction('JUMP', { path: [1] })).toBeNull();
  });
});

describe('nine men’s morris: play', () => {
  it('places a piece and the computer places one in reply', () => {
    const s = move(rules.init('p', rules.parseConfig({})), [9]);
    expect(s.board[9]).toBe(1);
    expect(s.placed).toEqual([1, 1]);
    expect(s.board.filter((c) => c === -1)).toHaveLength(1);
    expect(move(s, [9])).toBe(s);
    expect(move(s, [9, 10])).toBe(s);
  });

  it('a mill while placing removes a piece, but not one in a mill unless all are', () => {
    const b = board([0, 1], [8, 16, 4, 5, 6]);
    const ms = keys(nmmMoves(b, [2, 5], 1));
    expect(ms).toContain('2-8');
    expect(ms).toContain('2-16');
    // 4, 5, 6 are a mill (bottom of the outer square), so they are safe.
    expect(ms).not.toContain('2-4');
    expect(ms).not.toContain('2');
    expect(nmmTargets(board([], [4, 5, 6]), 1)).toEqual([4, 5, 6]);
  });

  it('steps along lines only, and flies with three pieces', () => {
    const b = board([0, 9, 20, 22], [6, 13, 14]);
    const ms = keys(nmmMoves(b, [9, 9], 1));
    expect(ms).toContain('9-1');
    expect(ms).toContain('9-17');
    expect(ms).not.toContain('0-8');
    const fly = keys(nmmMoves(b, [9, 9], -1));
    const from6 = (ms: number[][]) => [...new Set(ms.filter((m) => m[0] === 6).map((m) => m[1]))].sort((x, y) => x - y);
    expect(fly.length).toBeGreaterThan(17);
    expect(from6(nmmMoves(b, [9, 9], -1))).toHaveLength(24 - 7);
    expect(from6(nmmMoves(b, [9, 9], -1, { flying: false }))).toEqual([5, 7]);
  });

  it('a side left with two pieces loses, and the score counts the win', () => {
    const s = midGame([0, 1, 3, 10], [12, 13, 20], { level: 'easy' });
    const next = move(s, [3, 2, 20]);
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('win');
    expect(next.endReason).toBe('too_few_pieces');
    expect(next.line).toEqual([0, 1, 2]);
    expect(rules.score(next)).toBe(800 + 400 - 50 + 25 * 9);
    expect(rules.result(next)).toEqual({ outcome: 'win', moves: 10, captured: 1, lost: 0, level: 'easy' });
    expect(rules.achievements!.filter((a) => a.earned(rules.result(next), rules.score(next))).map((a) => a.id)).toEqual(['nmm_first_win', 'nmm_untouched']);
  });

  it('a side with no move loses', () => {
    // The computer's four pieces are boxed in by yours; stepping 4 to 5 closes the last gap.
    const next = move(midGame([7, 3, 9, 4, 17, 18, 19, 23], [0, 1, 2, 6]), [4, 5]);
    expect(next.over).toBe(true);
    expect(next.endReason).toBe('no_moves');
    expect(next.outcome).toBe('win');
  });

  it('the computer completes a mill when it can on medium and hard', () => {
    // You are down to three, so the mill wins at once.
    const b = board([16, 17, 20], [0, 1, 3, 12, 13]);
    for (let seed = 0; seed < 5; seed++) {
      const m = chooseNmmMove(b, [9, 9], 'hard', `mill${seed}`, 30);
      expect(m.slice(0, 2)).toEqual([3, 2]);
      expect(m.length).toBe(3);
    }
    // Medium slips now and then (one move in ten), but mostly takes the mill too.
    const medium = Array.from({ length: 10 }, (_, seed) => chooseNmmMove(b, [9, 9], 'medium', `mill${seed}`, 30)).filter((m) => m[0] === 3 && m[1] === 2);
    expect(medium.length).toBeGreaterThanOrEqual(7);
  });

  it('fifty quiet moves after placing are a draw', () => {
    const s = midGame([0, 4, 10, 14], [16, 20, 2, 6], { quiet: NMM_QUIET_MOVES - 1, level: 'easy' });
    const ms = nmmPlayerMoves(s).filter((m) => m.length === 2);
    const next = move(s, ms[0]);
    expect(next.captured[1]).toBe(0);
    expect(next.over).toBe(true);
    expect(next.endReason).toBe('quiet');
    expect(rules.score(next)).toBe(250);
  });
});

describe('nine men’s morris: computer', () => {
  it('hard beats easy, every level finishes games, and a hard move stays fast', () => {
    let hardWins = 0;
    let worst = 0;
    for (let g = 0; g < 4; g++) {
      const { s, worst: w } = playOut(`duel${g}`, 'easy', 'hard');
      worst = Math.max(worst, w);
      if (s.outcome === 'loss') hardWins++;
    }
    expect(hardWins).toBeGreaterThanOrEqual(3);
    expect(worst).toBeLessThan(250);
    for (const level of ['easy', 'medium'] as const) expect(playOut(`any-${level}`, 'medium', level).s.over).toBe(true);
  });
});

describe('nine men’s morris: switches', () => {
  it('with mills not safe, a piece in a mill may be removed', () => {
    const b = board([0, 1], [4, 5, 6, 8]);
    expect(keys(nmmMoves(b, [2, 4], 1))).not.toContain('2-4');
    expect(keys(nmmMoves(b, [2, 4], 1, { millsSafe: false }))).toContain('2-4');
    const s = rules.init('sw', rules.parseConfig({ millsSafe: false, flying: false }));
    expect(nmmSwitches(s)).toEqual({ flying: false, millsSafe: false });
  });

  it('with flying off, three pieces still step', () => {
    const b = board([0, 9, 21], [3, 4, 12, 13]);
    expect(nmmMoves(b, [9, 9], 1).length).toBeGreaterThan(10);
    expect(nmmMoves(b, [9, 9], 1, { flying: false }).length).toBeLessThan(10);
  });
});

describe('nine men’s morris: replay, view and two players', () => {
  it('is deterministic and replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard' });
    for (let k = 0; k < 40 && !runtime.getSnapshot().state.over; k++) {
      const ms = nmmPlayerMoves(runtime.getSnapshot().state);
      clock.wait(400);
      runtime.dispatch('MOVE', { path: ms[(k * 7) % ms.length] });
    }
    expectReplayMatches(runtime, 'replay', config);
    const a = playOut('same', 'medium', 'medium').s;
    const b = playOut('same', 'medium', 'medium').s;
    expect(a).toEqual(b);
  });

  it('view hides only the seed and clock', () => {
    const s = move(rules.init('v', rules.parseConfig({})), [0]);
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });

  it('two people take turns, and flipping twice gives the same state', () => {
    let match = versusInit(rules, 'vs', rules.parseConfig({}));
    match = versusMove(rules, match, { seat: 0, action: ['MOVE', { path: [0] }] })!;
    expect(match.turn).toBe(1);
    expect(versusMove(rules, match, { seat: 0, action: ['MOVE', { path: [1] }] })).toBeNull();
    match = versusMove(rules, match, { seat: 1, action: ['MOVE', { path: [1] }] })!;
    const s = match.s as NmmState;
    expect(s.board[0]).toBe(1);
    expect(s.board[1]).toBe(-1);
    expect(s.placed).toEqual([1, 1]);
    expect(flipNineMensMorris(flipNineMensMorris(s))).toEqual(s);
    // Seat 1 wins by leaving seat 0 with two pieces.
    const end = midGame([0, 4, 6], [16, 17, 19, 12], {});
    const flipped = flipNineMensMorris(end);
    const played = rules.versus!.ply(flipped, { type: 'MOVE', payload: { path: [19, 18, 0] } });
    expect(played).not.toBeNull();
    expect(rules.versus!.outcome(flipNineMensMorris(played!.state))).toBe('loss');
  });

  it('mill lookup finds the line through a point', () => {
    expect(nmmMillAt(board([1, 9, 17], []), 9, 1)).toEqual([1, 9, 17]);
    expect(nmmMillAt(board([0, 8, 16], []), 8, 1)).toBeUndefined();
  });
});
