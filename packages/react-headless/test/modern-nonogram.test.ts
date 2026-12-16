import { describe, expect, it } from 'vitest';
import { BLANK, CROSS, FILL, nonogramRules, NonogramState, PATTERN_NAME } from '@sagegames/game-nonogram';
import {
  defaultLabels,
  guideFor,
  nonogramCellName,
  nonogramClueName,
  nonogramClueText,
  nonogramEvents,
  nonogramGuide,
  nonogramLine,
  nonogramLineDone,
  nonogramLinesDone,
  nonogramStatus,
  nonogramStep,
  nonogramStrokeCells,
  nonogramStrokeMark,
  nonogramText,
} from '@sagegames/react-headless';

const rules = nonogramRules;
const start = (config: Record<string, unknown> = { level: 'easy' }) => rules.init('headless', rules.parseConfig(config));
const mark = (s: NonogramState, cells: number[], m: 0 | 1 | 2) => rules.reduce(s, { type: 'MARK', payload: { cells, mark: m } }, 100);
const filled = (s: NonogramState) => s.solution.flatMap((f, i) => (f ? [i] : []));

describe('nonogram headless', () => {
  it('reports fills, caught mistakes, hints, finished lines and the solve, from the view alone', () => {
    const s = start();
    expect(nonogramEvents(s, s)).toEqual([]);
    const full = filled(s)[0];
    expect(nonogramEvents(s, mark(s, [full], FILL))[0]).toEqual({ kind: 'placed', cell: full });
    const empty = s.solution.indexOf(false);
    const bad = mark(s, [empty], FILL);
    expect(nonogramEvents(rules.view!(s), rules.view!(bad))[0]).toEqual({ kind: 'mistake', cell: empty });
    const hinted = rules.reduce(s, { type: 'HINT', payload: {} }, 0);
    expect(nonogramEvents(s, hinted)[0].kind).toBe('hint');
    // Fill a whole row of the picture: the last cell finishes it.
    const r = Math.floor(full / s.cols);
    const rowCells = filled(s).filter((c) => Math.floor(c / s.cols) === r);
    let part = s;
    for (const c of rowCells.slice(0, -1)) part = mark(part, [c], FILL);
    const done = mark(part, [rowCells[rowCells.length - 1]], FILL);
    expect(nonogramEvents(part, done)).toContainEqual({ kind: 'unitComplete', cells: nonogramLine(s, 'row', r) });
    let all = s;
    const cells = filled(s);
    for (const c of cells.slice(0, -1)) all = mark(all, [c], FILL);
    expect(nonogramEvents(all, mark(all, [cells[cells.length - 1]], FILL)).at(-1)).toEqual({ kind: 'solved' });
  });

  it('says how many lines are done and names the picture once solved', () => {
    const s = start();
    expect(nonogramStatus(s, defaultLabels)).toBe(nonogramText.start);
    const one = mark(s, [filled(s)[0]], FILL);
    expect(nonogramStatus(one, defaultLabels)).toMatch(/^\d+ of 16 lines done$/);
    expect(nonogramLinesDone(one)).toBeGreaterThanOrEqual(0);
    const bad = mark(s, [s.solution.indexOf(false)], FILL);
    expect(nonogramStatus(bad, defaultLabels)).toBe(nonogramText.wrongHere);
    const solved = filled(s).reduce((acc, c) => mark(acc, [c], FILL), s);
    const said = nonogramStatus(solved, defaultLabels);
    expect(said).toBe(solved.picture === PATTERN_NAME ? 'Solved!' : `Solved! It’s a ${solved.picture.toLowerCase()}.`);
    expect(nonogramStatus(rules.view!(s), defaultLabels)).toBe(nonogramText.start);
  });

  it('checks lines, names cells and clues, and plans strokes', () => {
    const s = start();
    const emptyRow = s.rowClues.findIndex((cl) => cl.length === 0);
    if (emptyRow >= 0) expect(nonogramLineDone(s, 'row', emptyRow)).toBe(true);
    const busy = s.rowClues.findIndex((cl) => cl.length > 0);
    expect(nonogramLineDone(s, 'row', busy)).toBe(false);
    expect(nonogramClueText([])).toBe('0');
    expect(nonogramClueText([3, 1])).toBe('3 1');
    expect(nonogramClueName(s, 'row', busy, defaultLabels)).toBe(`Row ${busy + 1} clue: ${s.rowClues[busy].join(', ')}`);
    expect(nonogramCellName(s, 0, defaultLabels)).toBe('Row 1, column 1, blank');
    expect(nonogramCellName(mark(s, [0], CROSS), 0, defaultLabels)).toMatch(/marked empty|set right after a mistake/);
    expect(nonogramStrokeCells(s, 0, 3)).toEqual([0, 1, 2, 3]);
    expect(nonogramStrokeCells(s, 3, 1)).toEqual([3, 2, 1]);
    expect(nonogramStrokeCells(s, 0, 2 * s.cols + 1)).toEqual([0, s.cols, 2 * s.cols]);
    expect(nonogramStrokeMark(BLANK, FILL)).toBe(FILL);
    expect(nonogramStrokeMark(FILL, FILL)).toBe(BLANK);
    expect(nonogramStrokeMark(FILL, CROSS)).toBe(CROSS);
    expect(nonogramStep(s, 0, -1, -1)).toBe(0);
    expect(nonogramStep(s, 0, 1, 1)).toBe(s.cols + 1);
  });

  it('explains every switch', () => {
    for (const o of rules.options!.filter((o) => o.kind === 'switch')) expect(Object.keys(nonogramGuide.switches ?? {})).toContain(`${o.key}=${!o.choices[0].value}`);
    expect(nonogramGuide.steps.at(-1)!.title).toBe('Your first game');
    expect(guideFor(defaultLabels, rules.gameId, { showMistakes: false })!.steps.map((s) => s.title)).toContain('Mistakes hidden');
  });
});
