import { describe, expect, it } from 'vitest';
import { mathCageRules, MathCageState } from '@sagegames/game-math-cage';
import {
  defaultLabels,
  guideFor,
  lightTheme,
  mathCageAnchor,
  mathCageCellName,
  mathCageColors,
  mathCageEvents,
  mathCageGuide,
  mathCageLabel,
  mathCageNotes,
  mathCageRemaining,
  mathCageStatus,
  mathCageStep,
  mathCageText,
  mathCageTint,
  mathCageWalls,
} from '@sagegames/react-headless';

const rules = mathCageRules;
const start = (config: Record<string, unknown> = { level: 'easy' }) => rules.init('headless', rules.parseConfig(config));
const enter = (s: MathCageState, cell: number, value: number) => rules.reduce(s, { type: 'ENTER', payload: { cell, value } }, 100);

describe('math cage headless', () => {
  it('reports placed numbers, mistakes, hints, finished groups and the solve, from the view alone', () => {
    const s = start();
    expect(mathCageEvents(s, s)).toEqual([]);
    const wrongValue = (s.solution[0] % s.size) + 1;
    const bad = enter(s, 0, wrongValue);
    expect(mathCageEvents(rules.view!(s), rules.view!(bad))).toEqual([{ kind: 'mistake', cell: 0 }]);
    const good = enter(s, 0, s.solution[0]);
    expect(mathCageEvents(s, good)[0]).toEqual({ kind: 'placed', cell: 0 });
    const hinted = rules.reduce(s, { type: 'HINT', payload: { cell: 3 } }, 0);
    expect(mathCageEvents(s, hinted)[0]).toEqual({ kind: 'hint', cell: 3 });
    expect(mathCageEvents(s, rules.reduce(s, { type: 'NOTE', payload: { cell: 2, value: 1 } }, 0))).toEqual([]);
    // Fill the first row: its last number finishes the row.
    let row = s;
    for (let c = 0; c < 3; c++) row = enter(row, c, s.solution[c]);
    const done = enter(row, 3, s.solution[3]);
    expect(mathCageEvents(row, done)).toContainEqual({ kind: 'unitComplete', cells: [0, 1, 2, 3] });
    // The last cell solves the puzzle.
    let all = s;
    for (let i = 0; i < 15; i++) all = enter(all, i, s.solution[i]);
    expect(mathCageEvents(all, enter(all, 15, s.solution[15])).at(-1)).toEqual({ kind: 'solved' });
  });

  it('says what is left, flags a wrong number, and names cells and cages', () => {
    const s = start();
    expect(mathCageStatus(s, defaultLabels)).toBe('16 cells to fill');
    const bad = enter(s, 0, (s.solution[0] % s.size) + 1);
    expect(mathCageStatus(bad, defaultLabels)).toBe(mathCageText.wrongHere);
    expect(mathCageCellName(bad, 0, defaultLabels)).toMatch(/^Row 1, column 1, \d, wrong, cage of/);
    expect(mathCageCellName(s, 5, defaultLabels)).toMatch(/^Row 2, column 2, empty, cage of/);
    const noted = rules.reduce(s, { type: 'NOTE', payload: { cell: 5, value: 2 } }, 0);
    expect(mathCageCellName(noted, 5, defaultLabels)).toContain('notes 2');
    expect(mathCageLabel({ op: '*', target: 12 })).toBe('12×');
    expect(mathCageLabel({ op: '?', target: 7 })).toBe('7');
    expect(mathCageLabel({ op: '=', target: 3 })).toBe('3');
    expect(mathCageNotes((1 << 1) | (1 << 4), 4)).toEqual([1, 4]);
    expect(mathCageRemaining(enter(s, 0, s.solution[0]))[s.solution[0]]).toBe(3);
    expect(mathCageRemaining(bad).slice(1)).toEqual([4, 4, 4, 4]);
    const hidden = start({ level: 'easy', showOps: false });
    const multi = hidden.cages.find((c) => c.cells.length > 1)!;
    expect(mathCageCellName(hidden, multi.cells[0], defaultLabels)).not.toMatch(/by (adding|taking|multiplying|dividing)/);
  });

  it('draws cage walls, anchors tags, and colours touching cages apart', () => {
    const s = start({ level: 'hard' });
    const colors = mathCageColors(s);
    for (let cell = 0; cell < 36; cell++) {
      const w = mathCageWalls(s, cell);
      if (cell % 6 < 5) {
        expect(w.right).toBe(s.cageOf[cell] !== s.cageOf[cell + 1]);
        if (w.right) expect(colors[s.cageOf[cell]]).not.toBe(colors[s.cageOf[cell + 1]]);
      } else expect(w.right).toBe(true);
    }
    expect(mathCageWalls(s, 0).top && mathCageWalls(s, 0).left).toBe(true);
    for (const cage of s.cages) expect(cage.cells).toContain(mathCageAnchor(cage));
    expect(mathCageTint(lightTheme, '#123456', 0)).toBe('#123456');
    expect(mathCageStep(6, 0, -1, -1)).toBe(0);
    expect(mathCageStep(6, 0, 1, 1)).toBe(7);
  });

  it('explains every switch', () => {
    for (const o of rules.options!.filter((o) => o.kind === 'switch')) expect(Object.keys(mathCageGuide.switches ?? {})).toContain(`${o.key}=${!o.choices[0].value}`);
    expect(mathCageGuide.steps.at(-1)!.title).toBe('Your first game');
    const guide = guideFor(defaultLabels, rules.gameId, { level: 'easy', showOps: false })!;
    expect(guide.steps.map((s) => s.title)).toContain('Hidden signs');
  });
});
