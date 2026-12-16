import { describe, expect, it } from 'vitest';
import { versusInit, versusMove } from '@sagegames/engine';
import {
  chooseDotsBoxesLine,
  DotsBoxesCell,
  dotsBoxesCount,
  DotsBoxesLevel,
  dotsBoxesPlayerMoves,
  dotsBoxesRules as rules,
  DotsBoxesState,
  dotsClosed,
  dotsGeometry,
  flipDotsBoxes,
} from '@sagegames/game-dots-boxes';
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

const move = (s: DotsBoxesState, line: number) => rules.reduce(s, { type: 'MOVE', payload: { line } }, 0);
/** A position with the given lines drawn (alternating owners) and nothing claimed yet. */
function withLines(size: number, drawn: number[], extra: Partial<DotsBoxesState> = {}): DotsBoxesState {
  const s = rules.init('pos', rules.parseConfig({ size }));
  const lines = s.lines.slice() as DotsBoxesCell[];
  drawn.forEach((l, i) => (lines[l] = i % 2 ? -1 : 1));
  const lastMoves = drawn.map((line, i) => ({ line, by: i % 2 ? ('cpu' as const) : ('you' as const), boxes: [] }));
  return { ...s, lines, plies: drawn.length, moves: Math.ceil(drawn.length / 2), lastMoves, ...extra };
}
const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);

/** You play with the computer's own reading at `you`, as if from the other side. */
function playMatch(seed: string, you: DotsBoxesLevel, cpu: DotsBoxesLevel, size = 4) {
  let s = rules.init(seed, rules.parseConfig({ level: cpu, size }));
  let slowest = 0;
  while (!s.over) {
    const line = chooseDotsBoxesLine(s.lines.map((v) => -v) as DotsBoxesCell[], size, you, `you-${seed}`, s.plies);
    const before = s;
    const [next, took] = timed(() => move(before, line));
    s = next;
    slowest = Math.max(slowest, took);
  }
  return { s, slowest };
}

describe('dots and boxes: setup', () => {
  it('defaults to medium on four by four boxes', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', size: 4 });
    expect(rules.parseConfig({ size: 9 })).toEqual({ level: 'medium', size: 5 });
    expect(() => rules.parseConfig({ size: 'big' })).toThrow();
    const s = rules.init('a', rules.parseConfig({}));
    expect(s.lines).toHaveLength(40);
    expect(s.boxes).toHaveLength(16);
    expect(dotsBoxesPlayerMoves(s)).toHaveLength(40);
    expect(rules.init('b', rules.parseConfig({ size: 3 })).lines).toHaveLength(24);
  });

  it('numbers lines across first, then down', () => {
    const g = dotsGeometry(3);
    expect(g.boxLines[0]).toEqual([0, 3, 12, 13]);
    expect(g.boxLines[8]).toEqual([8, 11, 22, 23]);
    expect(g.lineBoxes[3]).toEqual([0, 3]);
    expect(g.lineBoxes[12]).toEqual([0]);
    expect(g.ends(1)).toEqual([
      [0, 1],
      [0, 2],
    ]);
    expect(g.ends(13)).toEqual([
      [0, 1],
      [1, 1],
    ]);
  });

  it('parses moves', () => {
    expect(rules.parseAction('MOVE', { line: 7 })).toEqual({ type: 'MOVE', payload: { line: 7 } });
    expect(rules.parseAction('MOVE', { line: 60 })).toBeNull();
    expect(rules.parseAction('MOVE', { line: -1 })).toBeNull();
    expect(rules.parseAction('DRAW', { line: 1 })).toBeNull();
  });
});

describe('dots and boxes: play', () => {
  it('draws your line and the computer answers', () => {
    const s = move(rules.init('a', rules.parseConfig({})), 0);
    expect(s.lines[0]).toBe(1);
    expect(s.plies).toBe(2);
    expect(s.lastMoves[1].by).toBe('cpu');
  });

  it('ignores drawn lines, lines off a small board, and moves after the end', () => {
    const s = move(rules.init('a', rules.parseConfig({ size: 3 })), 0);
    expect(move(s, 0)).toBe(s);
    expect(move(s, 30)).toBe(s);
    const done = { ...s, over: true };
    expect(move(done, 5)).toBe(done);
  });

  it('closing a box claims it and you draw again; one line can close two', () => {
    const s = withLines(3, [0, 3, 12]);
    expect(dotsClosed(s.lines, 3, 13)).toEqual([0]);
    const one = move(s, 13);
    expect(one.boxes[0]).toBe(1);
    expect(one.plies).toBe(s.plies + 1);
    expect(one.lastMoves.at(-1)).toEqual({ line: 13, by: 'you', boxes: [0] });
    const two = move(withLines(3, [0, 3, 12, 1, 4, 14]), 13);
    expect(two.boxes.slice(0, 2)).toEqual([1, 1]);
    expect(two.plies).toBe(7);
  });

  it('the computer takes what you hand it and then draws on', () => {
    // Three sides of box 0 drawn after your line: the computer closes it and keeps going.
    const s = withLines(3, [0, 3, 5, 7]);
    const next = move(s, 12);
    const cpu = next.lastMoves.slice(s.plies + 1);
    expect(cpu[0]).toEqual({ line: 13, by: 'cpu', boxes: [0] });
    expect(cpu.at(-1)!.boxes).toEqual([]);
    expect(next.boxes[0]).toBe(-1);
  });

  it('the game ends when every line is drawn, and more boxes wins', () => {
    const all = range(0, 24).filter((l) => l !== 13);
    const s = withLines(3, all, { level: 'easy' });
    const boxes = s.boxes.slice() as DotsBoxesCell[];
    // Boxes 2 to 8 are already claimed: four for you, three for the computer.
    [2, 3, 4, 5].forEach((b) => (boxes[b] = 1));
    [6, 7, 8].forEach((b) => (boxes[b] = -1));
    const end = move({ ...s, boxes }, 13);
    expect(end.over).toBe(true);
    expect(dotsBoxesCount(end.boxes)).toEqual([6, 3]);
    expect(end.outcome).toBe('win');
    // 500 + 20 × 3 on easy
    expect(rules.score(end)).toBe(560);
    expect(rules.result(end)).toEqual({ outcome: 'win', boxes: 6, cpuBoxes: 3, size: 3, level: 'easy' });
  });
});

describe('dots and boxes: chains', () => {
  // Four rows of four boxes, every line across drawn: four closed chains of four. You open the top one.
  const rows = () => withLines(4, range(0, 20));

  it('hard takes all but two of a long chain to keep control', () => {
    const next = move({ ...rows(), level: 'hard' }, 20);
    expect(dotsBoxesCount(next.boxes)).toEqual([0, 2]);
    // The last two boxes of the chain are left for you as a pair.
    expect(next.lines[24]).toBe(-1);
    expect(next.lines[23]).toBe(0);
    expect(dotsClosed(next.lines, 4, 23)).toEqual([2, 3]);
  });

  it('medium greedily takes the whole chain and then has to open another', () => {
    const next = move({ ...rows(), level: 'medium' }, 20);
    expect(dotsBoxesCount(next.boxes)[1]).toBe(4);
  });

  it('when every line gives something away, the computer opens a chain at its end', () => {
    const s = rows();
    const g = dotsGeometry(4);
    for (const level of ['medium', 'hard'] as const) {
      const line = chooseDotsBoxesLine(s.lines.map((v) => -v) as DotsBoxesCell[], 4, level, 'open', s.plies);
      // A line down at the left or right edge: it hands over the chain from one end.
      expect(g.isAcross(line)).toBe(false);
      expect([0, 4]).toContain(g.ends(line)[0][1]);
    }
  });

  it('near the end hard reads every line out exactly', () => {
    // A plain search, every order of the lines left, to check against.
    const memo = new Map<string, number>();
    const net = (lines: DotsBoxesCell[]): number => {
      const key = lines.join('');
      if (memo.has(key)) return memo.get(key)!;
      let best = lines.includes(0) ? -Infinity : 0;
      lines.forEach((v, l) => {
        if (v !== 0) return;
        best = Math.max(best, after(lines, l));
      });
      memo.set(key, best);
      return best;
    };
    const after = (lines: DotsBoxesCell[], l: number) => {
      const closed = dotsClosed(lines, 3, l).length;
      const next = lines.slice() as DotsBoxesCell[];
      next[l] = 1;
      return closed ? closed + net(next) : -net(next);
    };
    for (const seed of ['x1', 'x2', 'x3']) {
      let s = rules.init(seed, rules.parseConfig({ size: 3, level: 'medium' }));
      while (dotsBoxesPlayerMoves(s).length > 12) s = move(s, chooseDotsBoxesLine(s.lines.map((v) => -v) as DotsBoxesCell[], 3, 'medium', seed, s.plies));
      const line = chooseDotsBoxesLine(s.lines, 3, 'hard', seed, s.plies);
      expect(after(s.lines, line)).toBe(net(s.lines));
    }
  });
});

describe('dots and boxes: computer strength and speed', () => {
  it('hard beats easy and medium, and every reply stays fast', () => {
    let slowest = 0;
    for (let g = 0; g < 3; g++) {
      for (const size of [3, 4, 5]) {
        const vsEasy = playMatch(`e${g}${size}`, 'easy', 'hard', size);
        expect(vsEasy.s.outcome).toBe('loss');
        slowest = Math.max(slowest, vsEasy.slowest);
      }
    }
    let hardWins = 0;
    for (let g = 0; g < 6; g++) {
      const m = playMatch(`m${g}`, 'medium', 'hard');
      if (m.s.outcome === 'loss') hardWins++;
      slowest = Math.max(slowest, m.slowest);
    }
    expect(hardWins).toBeGreaterThanOrEqual(4);
    expect(slowest).toBeLessThan(200);
  });
});

describe('dots and boxes: replay, view and two players', () => {
  it('is deterministic and replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard', size: 3 });
    for (let k = 0; k < 30 && !runtime.getSnapshot().state.over; k++) {
      clock.wait(400);
      const open = dotsBoxesPlayerMoves(runtime.getSnapshot().state);
      runtime.dispatch('MOVE', { line: open[(k * 7) % open.length] });
    }
    expectReplayMatches(runtime, 'replay', config);
  });

  it('battle view hides only the seed and clock', () => {
    const s = move(rules.init('v', rules.parseConfig({})), 3);
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });

  it('two people take turns, and closing a box keeps the turn', () => {
    let m = versusInit(rules, 'vs', { size: 3 });
    m = versusMove(rules, m, { seat: 0, action: ['MOVE', { line: 0 }] })!;
    expect(m.turn).toBe(1);
    expect(versusMove(rules, m, { seat: 0, action: ['MOVE', { line: 3 }] })).toBeNull();
    m = versusMove(rules, m, { seat: 1, action: ['MOVE', { line: 3 }] })!;
    m = versusMove(rules, m, { seat: 0, action: ['MOVE', { line: 12 }] })!;
    m = versusMove(rules, m, { seat: 1, action: ['MOVE', { line: 13 }] })!;
    // Seat 1 closed box 0 and draws again.
    expect(m.turn).toBe(1);
    const s = m.s as DotsBoxesState;
    expect(s.boxes[0]).toBe(-1);
    expect(flipDotsBoxes(flipDotsBoxes(s))).toEqual(s);
  });
});
