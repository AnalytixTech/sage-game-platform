import { describe, expect, it } from 'vitest';
import { cageHolds, cageTuples, countMathCage, MATH_CAGE_SIZES, mathCageRules, MathCageState } from '@sagegames/game-math-cage';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const rules = mathCageRules;
const start = (seed: string, config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
const enter = (s: MathCageState, cell: number, value: number, t = 0) => rules.reduce(s, { type: 'ENTER', payload: { cell, value } }, t);
const note = (s: MathCageState, cell: number, value: number) => rules.reduce(s, { type: 'NOTE', payload: { cell, value } }, 0);
const erase = (s: MathCageState, cell: number) => rules.reduce(s, { type: 'ERASE', payload: { cell } }, 0);
const hint = (s: MathCageState, cell?: number) => rules.reduce(s, { type: 'HINT', payload: cell === undefined ? {} : { cell } }, 0);
const solveAll = (s: MathCageState) => s.solution.reduce((acc, v, i) => enter(acc, i, v, 1000 + i), s);
const wrongValue = (s: MathCageState, cell: number) => (s.solution[cell] % s.size) + 1;

describe('math cage puzzles', () => {
  it('every generated puzzle is a Latin square whose cages hold, with exactly one solution', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (const showOps of [true, false]) {
        for (let i = 0; i < 10; i++) {
          const s = start(`u-${level}-${showOps}-${i}`, { level, showOps });
          const n = MATH_CAGE_SIZES[level];
          expect(s.size).toBe(n);
          for (let r = 0; r < n; r++) {
            expect(new Set(s.solution.slice(r * n, r * n + n)).size).toBe(n);
            expect(new Set(Array.from({ length: n }, (_, k) => s.solution[k * n + r])).size).toBe(n);
          }
          const covered = s.cages.flatMap((c) => c.cells).sort((a, b) => a - b);
          expect(covered).toEqual(Array.from({ length: n * n }, (_, k) => k));
          for (const cage of s.cages) {
            if (cage.op !== '?') expect(cageHolds(cage.op, cage.target, cage.cells.map((c) => s.solution[c]))).toBe(true);
          }
          // With operations hidden the solver tries every operation for each cage.
          const cages = s.cages.map((c) => ({ cells: c.cells, op: c.op === '?' ? ('+' as const) : c.op, target: c.target }));
          const solved = countMathCage(n, cages, !showOps, 2);
          expect(solved.count, `${level} ${showOps} ${i}`).toBe(1);
          expect(solved.solution).toEqual(s.solution);
        }
      }
    }
  });

  it('hiding the operations shows only targets', () => {
    const shown = start('ops', { level: 'hard' });
    const hidden = start('ops', { level: 'hard', showOps: false });
    expect(shown.cages.some((c) => c.op === '?')).toBe(false);
    expect(hidden.cages.filter((c) => c.cells.length > 1).every((c) => c.op === '?')).toBe(true);
    expect(hidden.cages.filter((c) => c.cells.length === 1).every((c) => c.op === '=')).toBe(true);
  });

  it('the solver reads cage arithmetic and counts several solutions', () => {
    expect(cageHolds('-', 2, [1, 3])).toBe(true);
    expect(cageHolds('/', 3, [6, 2])).toBe(true);
    expect(cageHolds('/', 2, [3, 2])).toBe(false);
    expect(cageHolds('*', 12, [2, 3, 2])).toBe(true);
    // An L-shaped cage may repeat a number in different rows and columns.
    expect(cageTuples({ cells: [0, 1, 4], op: '+', target: 4 }, 3, false)).toContainEqual([1, 2, 1]);
    // A 2x2 grid of two "3 by adding" cages has two solutions.
    const two = countMathCage(2, [{ cells: [0, 1], op: '+', target: 3 }, { cells: [2, 3], op: '+', target: 3 }], false, 5);
    expect(two.count).toBe(2);
  });
});

describe('math cage play', () => {
  it('solves with the right numbers, scores, and replays', () => {
    const { runtime, clock, config } = startGame(rules, 'play', { level: 'easy' });
    const s0 = runtime.getSnapshot().state;
    s0.solution.forEach((value, cell) => {
      clock.wait(500);
      runtime.dispatch('ENTER', { cell, value });
    });
    const end = runtime.getSnapshot();
    expect(end.over).toBe(true);
    expect(end.state.completed).toBe(true);
    expect(end.score).toBe(16 * 20 + 300);
    expect(rules.progress(end.state)).toBe(1);
    expect(rules.result(end.state)).toMatchObject({ solved: true, mistakes: 0, hintsUsed: 0, level: 'easy' });
    expectReplayMatches(runtime, 'play', config);
  });

  it('marks and counts wrong numbers, and earns each cell once', () => {
    let s = start('wrong', { level: 'easy' });
    s = enter(s, 0, wrongValue(s, 0));
    expect(s.wrong[0]).toBe(true);
    expect(s.mistakes).toBe(1);
    expect(s.score).toBe(-40);
    expect(rules.score(s)).toBe(0);
    s = enter(s, 0, s.solution[0]);
    expect(s.wrong[0]).toBe(false);
    expect(s.score).toBe(-20);
    s = enter(s, 0, wrongValue(s, 0));
    s = enter(s, 0, s.solution[0]);
    expect(s.score).toBe(-60);
    expect(s.moves).toBe(4);
    // Entering 0 clears without a move.
    const cleared = enter(s, 0, 0);
    expect(cleared.values[0]).toBe(0);
    expect(cleared.moves).toBe(4);
  });

  it('keeps pencil marks, clears them with a right number in the row and column, and erases', () => {
    let s = start('notes', { level: 'medium' });
    const n = s.size;
    const v = s.solution[0];
    s = note(s, 1, v);
    s = note(s, n, v);
    s = note(s, n + 1, v);
    expect(s.notes[1]).toBe(1 << v);
    expect(note(note(s, 1, 2), 1, 2).notes[1]).toBe(s.notes[1]);
    s = enter(s, 0, v);
    expect(s.notes[1]).toBe(0);
    expect(s.notes[n]).toBe(0);
    expect(s.notes[n + 1]).toBe(1 << v);
    expect(note(s, 0, 1)).toBe(s); // filled cells take no notes
    expect(erase(s, 0).values[0]).toBe(0);
    expect(erase(s, 2)).toBe(s);
  });

  it('hints fill a cell for a cost and can finish the puzzle', () => {
    let s = start('hint', { level: 'easy' });
    s = hint(s, 5);
    expect(s.values[5]).toBe(s.solution[5]);
    expect(s.hintsUsed).toBe(1);
    expect(s.score).toBe(-80);
    expect(enter(s, 5, s.solution[5])).toBe(s);
    for (let i = 0; i < 15; i++) s = hint(s);
    expect(s.completed).toBe(true);
    expect(hint(s)).toBe(s);
    expect(rules.result(s).hintsUsed).toBe(16);
  });

  it('rejects malformed and out-of-range actions and configs', () => {
    const s = start('bad', { level: 'easy' });
    expect(rules.parseAction('ENTER', { cell: -1, value: 1 })).toBeNull();
    expect(rules.parseAction('ENTER', { cell: 1, value: 1.5 })).toBeNull();
    expect(rules.parseAction('MOVE', { cell: 1 })).toBeNull();
    expect(rules.parseAction('HINT', {})).toEqual({ type: 'HINT', payload: {} });
    expect(rules.parseAction('HINT', { cell: 'x' })).toBeNull();
    expect(enter(s, 99, 1)).toBe(s);
    expect(enter(s, 0, 5)).toBe(s); // 4x4 holds 1..4
    expect(note(s, 0, 0)).toBe(s);
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
    expect(() => rules.parseConfig({ showOps: 'no' })).toThrow();
    expect(rules.parseConfig({})).toEqual({ level: 'medium', showOps: true });
  });

  it('is deterministic for a seed', () => {
    expect(start('same')).toEqual(start('same'));
    expect(start('same').solution).not.toEqual(start('other').solution);
    expect(start('same', { showOps: false })).toEqual(start('same', { showOps: false }));
  });

  it('builds puzzles quickly', () => {
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) start(`fast-${i}`, { level: 'hard', showOps: false });
    expect((performance.now() - t0) / 20).toBeLessThan(100);
  });
});

describe('math cage view and results', () => {
  it('hides the answer until the puzzle is solved', () => {
    const s = rules.advance(enter(start('view'), 0, 1), 2000);
    const v = rules.view!(s);
    expect(v.solution.every((x) => x === 0)).toBe(true);
    expect(v.elapsedMs).toBe(0);
    expect(v.values).toEqual(s.values);
    expect(v.wrong).toEqual(s.wrong);
    const done = solveAll(start('view'));
    expect(rules.view!(done).solution).toEqual(done.solution);
    expect(rules.soloRanked).toBe(false);
    for (const c of rules.dailyConfigs!) expect(() => rules.parseConfig(c)).not.toThrow();
  });

  it('awards its achievements', () => {
    const done = solveAll(start('ach', { level: 'hard', showOps: false }));
    const r = rules.result(done);
    expect(r.completedInSeconds).toBeLessThan(300);
    const earned = rules.achievements!.filter((a) => a.earned(r, rules.score(done))).map((a) => a.id);
    expect(earned.sort()).toEqual(['math_cage_blind', 'math_cage_clean', 'math_cage_quick', 'math_cage_solved']);
    expect(rules.score(done)).toBe(36 * 20 + 1500);
  });
});
