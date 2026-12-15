import { describe, expect, it } from 'vitest';
import { countKakuro, KAKURO_COMBOS, KAKURO_SHAPES, kakuroRules, kakuroRuns, KakuroState, maskDigits } from '@sagegames/game-kakuro';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const rules = kakuroRules;
const start = (seed: string, config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
const enter = (s: KakuroState, cell: number, value: number, t = 0) => rules.reduce(s, { type: 'ENTER', payload: { cell, value } }, t);
const note = (s: KakuroState, cell: number, value: number) => rules.reduce(s, { type: 'NOTE', payload: { cell, value } }, 0);
const erase = (s: KakuroState, cell: number) => rules.reduce(s, { type: 'ERASE', payload: { cell } }, 0);
const hint = (s: KakuroState, cell?: number) => rules.reduce(s, { type: 'HINT', payload: cell === undefined ? {} : { cell } }, 0);
const whites = (s: KakuroState) => s.white.flatMap((w, i) => (w ? [i] : []));
const solveAll = (s: KakuroState) => whites(s).reduce((acc, i) => enter(acc, i, s.solution[i], 1000 + i), s);
const wrongValue = (s: KakuroState, cell: number) => (s.solution[cell] % 9) + 1;

describe('kakuro puzzles', () => {
  it('every generated puzzle is sound and has exactly one answer', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (let i = 0; i < 12; i++) {
        const s = start(`u-${level}-${i}`, { level });
        const { rows, cols } = KAKURO_SHAPES[level];
        expect([s.rows, s.cols]).toEqual([rows, cols]);
        // The top row and left column are clue squares.
        for (let k = 0; k < cols; k++) expect(s.white[k]).toBe(false);
        for (let k = 0; k < rows; k++) expect(s.white[k * cols]).toBe(false);
        // Every white cell sits in an across run and a down run of two or more cells.
        for (const c of whites(s)) {
          expect(s.acrossRun[c]).toBeGreaterThanOrEqual(0);
          expect(s.downRun[c]).toBeGreaterThanOrEqual(0);
        }
        for (const run of s.runs) {
          expect(run.cells.length).toBeGreaterThanOrEqual(2);
          expect(run.cells.length).toBeLessThanOrEqual(KAKURO_SHAPES[level].maxRun);
          const digits = run.cells.map((c) => s.solution[c]);
          expect(new Set(digits).size).toBe(digits.length);
          expect(digits.reduce((a, b) => a + b, 0)).toBe(run.sum);
          expect(s.white[run.clueCell]).toBe(false);
        }
        expect(kakuroRuns(rows, cols, s.white, s.solution)).toEqual(s.runs);
        const check = countKakuro(rows * cols, s.white, s.runs, 2);
        expect(check.count, `${level} ${i}`).toBe(1);
        expect(check.solutions[0]).toEqual(s.solution);
      }
    }
  });

  it('knows the digit sets that make each sum', () => {
    expect(KAKURO_COMBOS[2][3].map(maskDigits)).toEqual([[1, 2]]);
    expect(KAKURO_COMBOS[2][10].map(maskDigits).sort()).toEqual([[1, 9], [2, 8], [3, 7], [4, 6]]);
    expect(KAKURO_COMBOS[9][45].map(maskDigits)).toEqual([[1, 2, 3, 4, 5, 6, 7, 8, 9]]);
    expect(KAKURO_COMBOS[3][5]).toEqual([]);
  });

  it('the solver finds more than one answer when the clues allow it', () => {
    // A 3x3 grid with a 2x2 block of white cells: across 3 and 7, down 4 and 6 fit two ways.
    const white = [false, false, false, false, true, true, false, true, true];
    const runs = kakuroRuns(3, 3, white, [0, 0, 0, 0, 1, 2, 0, 3, 4]);
    expect(runs.map((r) => r.sum)).toEqual([3, 7, 4, 6]);
    const check = countKakuro(9, white, runs, 5);
    expect(check.count).toBe(1);
    const loose = kakuroRuns(3, 3, white, [0, 0, 0, 0, 1, 5, 0, 5, 1]);
    expect(countKakuro(9, white, loose, 5).count).toBeGreaterThan(1);
  });
});

describe('kakuro play', () => {
  it('solves with the right digits, scores, and replays', () => {
    const { runtime, clock, config } = startGame(rules, 'play', { level: 'easy' });
    const s0 = runtime.getSnapshot().state;
    for (const cell of whites(s0)) {
      clock.wait(400);
      runtime.dispatch('ENTER', { cell, value: s0.solution[cell] });
    }
    const end = runtime.getSnapshot();
    expect(end.over).toBe(true);
    expect(end.score).toBe(whites(s0).length * 15 + 300);
    expect(rules.progress(end.state)).toBe(1);
    expect(rules.result(end.state)).toMatchObject({ solved: true, mistakes: 0, cells: whites(s0).length });
    expectReplayMatches(runtime, 'play', config);
  });

  it('marks wrong digits, ignores clue squares, and earns each cell once', () => {
    let s = start('wrong', { level: 'easy' });
    const cell = whites(s)[0];
    expect(enter(s, 0, 3)).toBe(s);
    expect(note(s, 0, 3)).toBe(s);
    s = enter(s, cell, wrongValue(s, cell));
    expect(s.wrong[cell]).toBe(true);
    expect(s.mistakes).toBe(1);
    expect(s.score).toBe(-30);
    s = enter(s, cell, s.solution[cell]);
    expect(s.score).toBe(-15);
    s = enter(s, cell, wrongValue(s, cell));
    s = enter(s, cell, s.solution[cell]);
    expect(s.score).toBe(-45);
    expect(enter(s, cell, 0).values[cell]).toBe(0);
  });

  it('pencil marks toggle, a right digit clears them along its runs, and erase empties a cell', () => {
    let s = start('notes', { level: 'medium' });
    const cell = whites(s)[0];
    const v = s.solution[cell];
    const mate = s.runs[s.acrossRun[cell]].cells.find((c) => c !== cell)!;
    s = note(s, mate, v);
    s = note(s, mate, v === 9 ? 8 : 9);
    expect(s.notes[mate]).toBe((1 << v) | (1 << (v === 9 ? 8 : 9)));
    s = enter(s, cell, v);
    expect(s.notes[mate]).toBe(1 << (v === 9 ? 8 : 9));
    expect(note(s, cell, 1)).toBe(s);
    expect(erase(s, cell).values[cell]).toBe(0);
    expect(erase(s, 0)).toBe(s);
  });

  it('hints fill cells for a cost and can finish the puzzle', () => {
    let s = start('hint', { level: 'easy' });
    const cells = whites(s);
    s = hint(s, cells[2]);
    expect(s.values[cells[2]]).toBe(s.solution[cells[2]]);
    expect(s.score).toBe(-60);
    for (let i = 1; i < cells.length; i++) s = hint(s);
    expect(s.completed).toBe(true);
    expect(hint(s)).toBe(s);
  });

  it('rejects malformed actions and configs', () => {
    const s = start('bad', { level: 'easy' });
    expect(rules.parseAction('ENTER', { cell: 2, value: -1 })).toBeNull();
    expect(rules.parseAction('ERASE', {})).toBeNull();
    expect(rules.parseAction('JUMP', { cell: 1 })).toBeNull();
    expect(enter(s, 999, 1)).toBe(s);
    expect(enter(s, whites(s)[0], 10)).toBe(s);
    expect(() => rules.parseConfig({ showCombos: 1 })).toThrow();
    expect(rules.parseConfig({})).toEqual({ level: 'medium', showCombos: true });
  });

  it('is deterministic, quick to build, and the switch changes the bonus', () => {
    expect(start('same')).toEqual(start('same'));
    expect(start('same').white).not.toEqual(start('other').white);
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) start(`fast-${i}`, { level: 'hard' });
    expect((performance.now() - t0) / 10).toBeLessThan(150);
    const aided = solveAll(start('bonus', { level: 'medium' }));
    const unaided = solveAll(start('bonus', { level: 'medium', showCombos: false }));
    expect(unaided.showCombos).toBe(false);
    expect(rules.score(unaided) - rules.score(aided)).toBe(175);
  });
});

describe('kakuro view and results', () => {
  it('hides the answer until the puzzle is solved', () => {
    const s = rules.advance(start('view', { level: 'easy' }), 4000);
    const v = rules.view!(s);
    expect(v.solution.every((x) => x === 0)).toBe(true);
    expect(v.elapsedMs).toBe(0);
    expect(v.runs).toEqual(s.runs);
    const done = solveAll(s);
    expect(rules.view!(done).solution).toEqual(done.solution);
    expect(rules.soloRanked).toBe(false);
    for (const c of rules.dailyConfigs!) expect(() => rules.parseConfig(c)).not.toThrow();
  });

  it('awards its achievements', () => {
    const done = solveAll(start('ach', { level: 'hard', showCombos: false }));
    const r = rules.result(done);
    const earned = rules.achievements!.filter((a) => a.earned(r, rules.score(done))).map((a) => a.id);
    expect(earned.sort()).toEqual(['kakuro_clean', 'kakuro_quick', 'kakuro_solved', 'kakuro_unaided']);
  });
});
