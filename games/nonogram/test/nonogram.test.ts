import { describe, expect, it } from 'vitest';
import { createRng } from '@sagegames/engine';
import {
  choosePicture,
  CROSS,
  FILL,
  generatePicture,
  isLineSolvable,
  lineClue,
  lineSolve,
  NONOGRAM_SIZES,
  nonogramClues,
  nonogramRules,
  NonogramState,
  PATTERN_NAME,
  PICTURES_10,
  PICTURES_15,
  PICTURES_8,
  solveLine,
} from '@sagegames/game-nonogram';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const rules = nonogramRules;
const start = (seed: string, config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
const mark = (s: NonogramState, cells: number[], m: 0 | 1 | 2, t = 0) => rules.reduce(s, { type: 'MARK', payload: { cells, mark: m } }, t);
const filledCells = (s: NonogramState) => s.solution.flatMap((f, i) => (f ? [i] : []));
const emptyCells = (s: NonogramState) => s.solution.flatMap((f, i) => (f ? [] : [i]));
const solveAll = (s: NonogramState) => filledCells(s).reduce((acc, c) => mark(acc, [c], FILL, 1000), s);

describe('nonogram pictures', () => {
  it('every drawn picture has the right size and is solvable line by line', () => {
    for (const [set, size] of [[PICTURES_8, 8], [PICTURES_10, 10], [PICTURES_15, 15]] as const) {
      expect(set.length).toBeGreaterThanOrEqual(4);
      for (const pic of set) {
        expect(pic.rows).toHaveLength(size);
        for (const line of pic.rows) expect(line).toMatch(new RegExp(`^[#.]{${size}}$`));
        const filled = pic.rows.join('').split('').map((ch) => ch === '#');
        expect(isLineSolvable(size, size, filled), pic.name).toBe(true);
        // Mirrored too.
        const mirrored = pic.rows.flatMap((line) => line.split('').reverse().map((ch) => ch === '#'));
        expect(isLineSolvable(size, size, mirrored), `${pic.name} mirrored`).toBe(true);
      }
    }
  });

  it('every dealt puzzle, drawn or generated, is solvable line by line to its picture', () => {
    let generated = 0;
    let drawn = 0;
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (let i = 0; i < 15; i++) {
        const s = start(`deal-${level}-${i}`, { level });
        const n = NONOGRAM_SIZES[level];
        expect([s.rows, s.cols]).toEqual([n, n]);
        const solved = lineSolve(s.rowClues, s.colClues);
        expect(solved.solved, `${level} ${i}`).toBe(true);
        expect(solved.grid.map((v) => v === 1)).toEqual(s.solution);
        if (s.picture === PATTERN_NAME) generated++;
        else drawn++;
      }
    }
    expect(generated).toBeGreaterThan(0);
    expect(drawn).toBeGreaterThan(generated);
  });

  it('generates blobby pictures quickly', () => {
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) {
      const p = generatePicture(15, 15, 0.55, createRng(`gen-${i}`));
      expect(isLineSolvable(15, 15, p)).toBe(true);
    }
    expect((performance.now() - t0) / 10).toBeLessThan(100);
  });

  it('works out clues and single lines', () => {
    expect(lineClue([true, true, false, true, false, false, true, true, true])).toEqual([2, 1, 3]);
    expect(lineClue([false, false])).toEqual([]);
    // A 3 in 5 cells: the middle cell is filled for sure.
    expect(solveLine([3], [-1, -1, -1, -1, -1])).toEqual([-1, -1, 1, -1, -1]);
    // 2 2 in 5 cells fits one way.
    expect(solveLine([2, 2], [-1, -1, -1, -1, -1])).toEqual([1, 1, 0, 1, 1]);
    expect(solveLine([], [-1, -1])).toEqual([0, 0]);
    expect(solveLine([3], [-1, 0, -1, 0, -1])).toBeNull();
    // A checkerboard can't be worked out line by line.
    expect(isLineSolvable(2, 2, [true, false, false, true])).toBe(false);
    const { rowClues, colClues } = nonogramClues(2, 3, [true, true, false, false, true, true]);
    expect(rowClues).toEqual([[2], [2]]);
    expect(colClues).toEqual([[1], [2], [1]]);
  });
});

describe('nonogram play', () => {
  it('solves by filling the picture, scores, and replays', () => {
    const { runtime, clock, config } = startGame(rules, 'play', { level: 'easy' });
    const s0 = runtime.getSnapshot().state;
    // Fill row by row in strokes, as a drag would.
    for (let r = 0; r < s0.rows; r++) {
      for (const c of filledCells(s0).filter((x) => Math.floor(x / s0.cols) === r)) {
        clock.wait(300);
        runtime.dispatch('MARK', { cells: [c], mark: FILL });
      }
    }
    const end = runtime.getSnapshot();
    expect(end.over).toBe(true);
    expect(end.score).toBe(filledCells(s0).length * 5 + 200);
    expect(end.state.marks.every((m, i) => m === (s0.solution[i] ? FILL : CROSS))).toBe(true);
    expect(rules.result(end.state)).toMatchObject({ solved: true, mistakes: 0, picture: s0.picture });
    expectReplayMatches(runtime, 'play', config);
  });

  it('with mistakes shown, catches a wrong mark, sets it right, locks it and stops the stroke', () => {
    let s = start('mist', { level: 'easy' });
    const empty = emptyCells(s)[0];
    const row = Math.floor(empty / s.cols);
    const line = Array.from({ length: s.cols }, (_, c) => row * s.cols + c);
    const from = line.indexOf(empty);
    s = mark(s, line.slice(from), FILL);
    expect(s.mistakes).toBe(1);
    expect(s.marks[empty]).toBe(CROSS);
    expect(s.wrong[empty]).toBe(true);
    expect(s.lastCells).toEqual([empty]);
    expect(rules.score(s)).toBe(0);
    expect(s.penalty).toBe(25);
    expect(mark(s, [empty], 0)).toBe(s); // locked
    // Crossing a cell of the picture is a mistake too.
    const full = filledCells(s)[0];
    const s2 = mark(s, [full], CROSS);
    expect(s2.marks[full]).toBe(FILL);
    expect(s2.mistakes).toBe(2);
  });

  it('with mistakes hidden, takes any mark and only checks the finished picture', () => {
    let s = start('free', { level: 'easy', showMistakes: false });
    const empty = emptyCells(s)[0];
    s = mark(s, [empty], FILL);
    expect(s.marks[empty]).toBe(FILL);
    expect(s.mistakes).toBe(0);
    s = solveAll(s);
    expect(s.completed).toBe(false); // one extra cell filled
    s = mark(s, [empty], 0);
    expect(s.completed).toBe(true);
    const checked = solveAll(start('free', { level: 'easy' }));
    expect(rules.score(s)).toBe(Math.round(rules.score(checked) * 1.25));
  });

  it('strokes fill or clear a line, and blank cells can be crossed', () => {
    let s = start('stroke', { level: 'medium' });
    s = mark(s, [0, 1, 2], CROSS, 0);
    s = mark(s, [0, 1, 2], 0, 0);
    expect(s.marks.slice(0, 3)).toEqual([0, 0, 0]);
    const free = start('stroke', { level: 'medium', showMistakes: false });
    const filled = mark(free, [0, 10, 20], FILL);
    expect([filled.marks[0], filled.marks[10], filled.marks[20]]).toEqual([FILL, FILL, FILL]);
    expect(filled.lastCells).toEqual([0, 10, 20]);
  });

  it('hints settle a cell for a cost and can finish the picture', () => {
    let s = start('hint', { level: 'easy' });
    s = rules.reduce(s, { type: 'HINT', payload: {} }, 0);
    const first = filledCells(s)[0];
    expect(s.marks[first]).toBe(FILL);
    expect(s.locked[first]).toBe(true);
    expect(s.penalty).toBe(50);
    for (let i = 0; i < 200 && !s.completed; i++) s = rules.reduce(s, { type: 'HINT', payload: {} }, 0);
    expect(s.completed).toBe(true);
    expect(s.hintsUsed).toBe(filledCells(s).length);
  });

  it('rejects malformed strokes and configs', () => {
    const s = start('bad', { level: 'easy' });
    expect(rules.parseAction('MARK', { cells: [1], mark: 3 })).toBeNull();
    expect(rules.parseAction('MARK', { cells: [], mark: 1 })).toBeNull();
    expect(rules.parseAction('MARK', { cells: [-1], mark: 1 })).toBeNull();
    expect(rules.parseAction('PAINT', { cells: [1], mark: 1 })).toBeNull();
    expect(rules.parseAction('HINT', {})).toEqual({ type: 'HINT', payload: {} });
    expect(mark(s, [0, 9], CROSS)).toBe(s); // not one line
    expect(mark(s, [1, 1], CROSS)).toBe(s);
    expect(mark(s, [999], CROSS)).toBe(s);
    expect(() => rules.parseConfig({ showMistakes: 'on' })).toThrow();
    expect(rules.parseConfig({})).toEqual({ level: 'medium', showMistakes: true });
  });

  it('is deterministic for a seed', () => {
    expect(start('same')).toEqual(start('same'));
    expect(choosePicture('hard', 'x')).toEqual(choosePicture('hard', 'x'));
    const pics = new Set(Array.from({ length: 12 }, (_, i) => start(`v-${i}`).solution.join('')));
    expect(pics.size).toBeGreaterThan(4);
  });
});

describe('nonogram view and results', () => {
  it('hides the picture and its name until it is solved', () => {
    const s = rules.advance(start('view'), 3000);
    const v = rules.view!(s);
    expect(v.solution.some(Boolean)).toBe(false);
    expect(v.picture).toBe('');
    expect(v.elapsedMs).toBe(0);
    expect(v.rowClues).toEqual(s.rowClues);
    const done = solveAll(s);
    expect(rules.view!(done).solution).toEqual(done.solution);
    expect(rules.view!(done).picture).toBe(done.picture);
    expect(rules.soloRanked).toBe(false);
    for (const c of rules.dailyConfigs!) expect(() => rules.parseConfig(c)).not.toThrow();
  });

  it('awards its achievements', () => {
    const done = solveAll(start('ach', { level: 'hard', showMistakes: false }));
    const r = rules.result(done);
    const earned = rules.achievements!.filter((a) => a.earned(r, rules.score(done))).map((a) => a.id);
    expect(earned.sort()).toEqual(['nonogram_clean', 'nonogram_large', 'nonogram_solved', 'nonogram_unchecked']);
    expect(rules.progress(done)).toBe(1);
  });
});
