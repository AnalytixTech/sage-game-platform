import { describe, expect, it } from 'vitest';
import { createRng } from '@sagegames/engine';
import { isDictionaryWord } from '@sagegames/game-word-rush';
import {
  CROSSWORD_LEVELS,
  CROSSWORD_WORDS,
  crosswordClueAt,
  crosswordRules as rules,
  crosswordScopeCells,
  CrosswordState,
  fillPattern,
  gridRuns,
  makeGrid,
  patternOk,
} from '@sagegames/game-crossword';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const start = (seed = 'c1', config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
const act = (s: CrosswordState, type: string, payload: unknown, t = 0) => {
  const a = rules.parseAction(type, payload);
  return a ? rules.reduce(s, a, t) : s;
};
const white = (s: CrosswordState) => s.black.map((b, i) => (b ? -1 : i)).filter((i) => i >= 0);
const wrongLetter = (right: string) => (right === 'z' ? 'y' : 'z');
const CLUE_OF = new Map(CROSSWORD_WORDS.map((w) => [w.word, w.clue]));

/** Every run of 2 or more white squares is a listed answer, the grid is symmetric, and the clues match. */
function expectValidGrid(s: CrosswordState) {
  const n = s.size;
  for (let i = 0; i < n * n; i++) expect(s.black[i], `symmetry ${i}`).toBe(s.black[n * n - 1 - i]);
  const runs = gridRuns(n, s.black).filter((r) => r.cells.length >= 2);
  expect(runs.length).toBe(s.clues.length);
  const seen = new Set<string>();
  for (const run of runs) {
    const word = run.cells.map((c) => s.solution[c]).join('');
    expect(word.length, word).toBeGreaterThanOrEqual(3);
    expect(CLUE_OF.has(word), word).toBe(true);
    expect(seen.has(word), `${word} twice`).toBe(false);
    seen.add(word);
    const clue = s.clues.find((c) => c.dir === run.dir && c.cells[0] === run.cells[0])!;
    expect(clue.answer).toBe(word);
    expect(clue.clue).toBe(CLUE_OF.get(word));
    expect(clue.number).toBe(s.numbers[run.cells[0]]);
  }
  // Every white square is in an answer and has its letter.
  for (const cell of white(s)) {
    expect(s.solution[cell]).toMatch(/^[a-z]$/);
    expect(s.clues.some((c) => c.cells.includes(cell))).toBe(true);
  }
}

describe('crossword: word list', () => {
  it('has hundreds of family-friendly dictionary answers, each with a clue', () => {
    expect(CROSSWORD_WORDS.length).toBeGreaterThan(1000);
    expect(new Set(CROSSWORD_WORDS.map((w) => w.word)).size).toBe(CROSSWORD_WORDS.length);
    for (const { word, clue } of CROSSWORD_WORDS) {
      expect(word).toMatch(/^[a-z]{3,8}$/);
      expect(clue.length).toBeGreaterThan(2);
      expect(clue.toLowerCase().split(/[^a-z]+/), `${word}: the clue gives the answer away`).not.toContain(word);
      expect(isDictionaryWord(word), word).toBe(true);
    }
  });
});

describe('crossword: grids', () => {
  it('fills every grid with listed answers, symmetric black squares and clues, at every level', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (let i = 0; i < 40; i++) {
        const s = start(`grid-${level}-${i}`, { level });
        expect(s.size).toBe(CROSSWORD_LEVELS[level].size);
        expectValidGrid(s);
      }
    }
  });

  it('makes grids quickly and the same way for the same seed', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const t0 = performance.now();
      for (let i = 0; i < 20; i++) start(`fast-${i}`, { level });
      expect((performance.now() - t0) / 20).toBeLessThan(150);
      expect(start('same', { level })).toEqual(start('same', { level }));
    }
    expect(start('one').solution).not.toEqual(start('two').solution);
  });

  it('checks patterns: runs of 2 and squares in no answer are refused', () => {
    const shape = { size: 5, maxRun: 5, maxUnchecked: 1, maxBlack: 1 };
    const open = new Array(25).fill(false);
    expect(patternOk(shape, open)).toBe(true);
    const two = open.slice();
    two[2] = two[22] = true; // row 0 splits into runs of 2
    expect(patternOk(shape, two)).toBe(false);
    // A fully open 5 by 5 is far too dense for the list: the fill gives up within its budget.
    expect(fillPattern(5, open, createRng('dense'), 200)).toBeNull();
    // makeGrid always comes back with a grid.
    const g = makeGrid(CROSSWORD_LEVELS.easy, createRng('mk'));
    expect(g.words.every((w) => CLUE_OF.has(w))).toBe(true);
  });
});

describe('crossword: playing', () => {
  it('parses actions and rejects bad ones', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', showMistakes: false });
    expect(() => rules.parseConfig({ level: 'giant' })).toThrow();
    expect(() => rules.parseConfig({ showMistakes: 1 })).toThrow();
    expect(rules.parseAction('ENTER', { cell: 3, letter: 'Q' })).toEqual({ type: 'ENTER', payload: { cell: 3, letter: 'q' } });
    expect(rules.parseAction('ENTER', { cell: 3, letter: 'qq' })).toBeNull();
    expect(rules.parseAction('ENTER', { cell: -1, letter: 'q' })).toBeNull();
    expect(rules.parseAction('ERASE', { cell: 2 })).toEqual({ type: 'ERASE', payload: { cell: 2 } });
    expect(rules.parseAction('CHECK', { scope: 'word', cell: 2 })).toEqual({ type: 'CHECK', payload: { scope: 'word', cell: 2, dir: 'across' } });
    expect(rules.parseAction('CHECK', { scope: 'page', cell: 2 })).toBeNull();
    expect(rules.parseAction('REVEAL', { scope: 'grid', cell: 0, dir: 'sideways' })).toBeNull();
    expect(rules.parseAction('JUMP', { cell: 0 })).toBeNull();
  });

  it('takes letters in white squares only, erases them, and leaves illegal moves unchanged', () => {
    const s = start('play', { level: 'easy' });
    const blackCell = s.black.indexOf(true);
    const cell = white(s)[0];
    if (blackCell >= 0) expect(act(s, 'ENTER', { cell: blackCell, letter: 'a' })).toBe(s);
    expect(act(s, 'ENTER', { cell: 99, letter: 'a' })).toBe(s);
    const typed = act(s, 'ENTER', { cell, letter: 'k' });
    expect(typed.entries[cell]).toBe('k');
    expect(typed.moves).toBe(1);
    expect(act(typed, 'ENTER', { cell, letter: 'k' })).toBe(typed);
    // Wrong letters aren't marked unless the switch is on.
    expect(typed.wrong.some(Boolean)).toBe(false);
    const erased = act(typed, 'ERASE', { cell });
    expect(erased.entries[cell]).toBe('');
    expect(act(erased, 'ERASE', { cell })).toBe(erased);
  });

  it('solves when every square is right, scores more without help, and replays', () => {
    const { runtime, clock, config } = startGame(rules, 'solve', { level: 'medium' });
    const s0 = runtime.getSnapshot().state;
    const cells = white(s0);
    for (const cell of cells) {
      clock.wait(300);
      runtime.dispatch('ENTER', { cell, letter: s0.solution[cell] });
    }
    const end = runtime.getSnapshot();
    expect(end.over).toBe(true);
    expect(end.state.solvedAtMs).toBeGreaterThan(0);
    expect(end.score).toBe(10 * cells.length + 450 + 225);
    const result = rules.result(end.state);
    expect(result.solved).toBe(true);
    const earned = rules.achievements!.filter((a) => a.earned(result, end.score)).map((a) => a.id);
    expect(earned).toContain('crossword_clean');
    expect(earned).toContain('crossword_quick');
    expect(rules.progress(end.state)).toBe(1);
    // Nothing changes after the end.
    expect(rules.reduce(end.state, { type: 'ENTER', payload: { cell: cells[0], letter: 'q' } }, 0)).toBe(end.state);
    expectReplayMatches(runtime, 'solve', config);
  });

  it('checks a square, a word or the grid, marking only wrong letters', () => {
    let s = start('check', { level: 'easy' });
    const clue = s.clues[0];
    const [a, b] = clue.cells;
    s = act(s, 'ENTER', { cell: a, letter: s.solution[a] });
    s = act(s, 'ENTER', { cell: b, letter: wrongLetter(s.solution[b]) });
    // Checking an empty square does nothing.
    expect(act(s, 'CHECK', { scope: 'square', cell: clue.cells[2] })).toBe(s);
    const sq = act(s, 'CHECK', { scope: 'square', cell: a });
    expect(sq.wrong[a]).toBe(false);
    expect(sq.checks).toBe(1);
    expect(sq.last).toMatchObject({ kind: 'check', wrong: 0 });
    const word = act(s, 'CHECK', { scope: 'word', cell: a, dir: clue.dir });
    expect(word.wrong[b]).toBe(true);
    expect(word.wrong[a]).toBe(false);
    expect(word.marked).toBe(1);
    expect(word.last).toMatchObject({ kind: 'check', wrong: 1 });
    // A new letter clears the mark.
    const fixed = act(word, 'ENTER', { cell: b, letter: word.solution[b] });
    expect(fixed.wrong[b]).toBe(false);
    const grid = act(s, 'CHECK', { scope: 'grid', cell: 0 });
    expect(grid.wrong.filter(Boolean)).toHaveLength(1);
    expect(rules.score(grid)).toBe(10 - 5);
  });

  it('reveals a square, a word or the grid; revealed letters earn nothing and stay put', () => {
    let s = start('reveal', { level: 'easy' });
    const clue = s.clues[0];
    const first = clue.cells[0];
    s = act(s, 'REVEAL', { scope: 'square', cell: first });
    expect(s.entries[first]).toBe(s.solution[first]);
    expect(s.revealed[first]).toBe(true);
    expect(s.revealedCount).toBe(1);
    expect(act(s, 'ENTER', { cell: first, letter: 'q' })).toBe(s);
    expect(act(s, 'ERASE', { cell: first })).toBe(s);
    expect(act(s, 'REVEAL', { scope: 'square', cell: first })).toBe(s);
    s = act(s, 'REVEAL', { scope: 'word', cell: first, dir: clue.dir });
    expect(clue.cells.every((c) => s.entries[c] === s.solution[c])).toBe(true);
    expect(s.revealedCount).toBe(clue.cells.length);
    expect(rules.score(s)).toBe(0);
    const done = act(s, 'REVEAL', { scope: 'grid', cell: 0 }, 5000);
    expect(done.over).toBe(true);
    expect(rules.score(done)).toBe(200);
    const result = rules.result(done);
    expect(rules.achievements!.filter((a) => a.earned(result, 200)).map((a) => a.id)).toEqual([]);
  });

  it('with Show mistakes on, marks a wrong letter as it goes in', () => {
    const on = start('marks', { level: 'easy', showMistakes: true });
    const off = start('marks', { level: 'easy' });
    expect(on.solution).toEqual(off.solution);
    const cell = white(on)[0];
    const bad = wrongLetter(on.solution[cell]);
    expect(act(on, 'ENTER', { cell, letter: bad }).wrong[cell]).toBe(true);
    expect(act(on, 'ENTER', { cell, letter: bad }).marked).toBe(1);
    expect(act(on, 'ENTER', { cell, letter: on.solution[cell] }).wrong[cell]).toBe(false);
    expect(act(off, 'ENTER', { cell, letter: bad }).wrong[cell]).toBe(false);
  });

  it('finds the clue and the squares of a word', () => {
    const s = start('find', { level: 'hard' });
    for (const [index, clue] of s.clues.entries()) {
      expect(crosswordClueAt(s, clue.cells[1], clue.dir)).toBe(index);
      expect(crosswordScopeCells(s, 'word', clue.cells[0], clue.dir)).toEqual(clue.cells);
    }
    expect(crosswordScopeCells(s, 'grid', 0, 'across')).toEqual(white(s));
  });

  it('hides the answers and the seed in what a player sees', () => {
    const s = act(start('hide'), 'ENTER', { cell: white(start('hide'))[0], letter: 'e' });
    const v = rules.view!(s);
    expect(v.seed).toBe('');
    expect(v.solution.every((ch) => ch === '')).toBe(true);
    expect(v.clues.every((c) => c.answer === '' && c.clue.length > 0)).toBe(true);
    expect(v.entries).toEqual(s.entries);
    expect(JSON.stringify(v)).not.toContain(s.clues[0].answer + '"');
    expect(rules.soloRanked).toBe(false);
    expect(rules.dailyConfigs!.length).toBeGreaterThan(2);
  });
});
