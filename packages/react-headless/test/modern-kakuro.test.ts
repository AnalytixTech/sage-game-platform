import { describe, expect, it } from 'vitest';
import { kakuroRules, KakuroState } from '@sagegames/game-kakuro';
import {
  defaultLabels,
  guideFor,
  kakuroCandidates,
  kakuroCellName,
  kakuroClues,
  kakuroEvents,
  kakuroFirstCell,
  kakuroGuide,
  kakuroNotes,
  kakuroRunCombos,
  kakuroStatus,
  kakuroStep,
  kakuroText,
} from '@sagegames/react-headless';

const rules = kakuroRules;
const start = (config: Record<string, unknown> = { level: 'easy' }) => rules.init('headless', rules.parseConfig(config));
const enter = (s: KakuroState, cell: number, value: number) => rules.reduce(s, { type: 'ENTER', payload: { cell, value } }, 100);
const whites = (s: KakuroState) => s.white.flatMap((w, i) => (w ? [i] : []));

describe('kakuro headless', () => {
  it('reports digits, mistakes, hints, finished runs and the solve, from the view alone', () => {
    const s = start();
    const first = kakuroFirstCell(s);
    expect(s.white[first]).toBe(true);
    expect(kakuroEvents(s, s)).toEqual([]);
    const bad = enter(s, first, (s.solution[first] % 9) + 1);
    expect(kakuroEvents(rules.view!(s), rules.view!(bad))).toEqual([{ kind: 'mistake', cell: first }]);
    expect(kakuroEvents(s, enter(s, first, s.solution[first]))[0]).toEqual({ kind: 'placed', cell: first });
    expect(kakuroEvents(s, rules.reduce(s, { type: 'HINT', payload: { cell: first } }, 0))[0]).toEqual({ kind: 'hint', cell: first });
    const run = s.runs[s.acrossRun[first]].cells;
    let part = s;
    for (const c of run.slice(0, -1)) part = enter(part, c, s.solution[c]);
    const last = run[run.length - 1];
    expect(kakuroEvents(part, enter(part, last, s.solution[last]))).toContainEqual({ kind: 'unitComplete', cells: run });
    let all = s;
    const cells = whites(s);
    for (const c of cells.slice(0, -1)) all = enter(all, c, s.solution[c]);
    const end = cells[cells.length - 1];
    expect(kakuroEvents(all, enter(all, end, s.solution[end])).at(-1)).toEqual({ kind: 'solved' });
  });

  it('lists digit sets and candidates that respect what is entered', () => {
    const s = start();
    const cell = kakuroFirstCell(s);
    const k = s.acrossRun[cell];
    const run = s.runs[k];
    for (const set of kakuroRunCombos(s, k)) {
      expect(set.reduce((a, b) => a + b, 0)).toBe(run.sum);
      expect(set).toHaveLength(run.cells.length);
    }
    const cands = kakuroCandidates(s, cell);
    expect(cands).toContain(s.solution[cell]);
    // Once a right digit sits in the run, the sets keep it and other cells can't take it.
    const mate = run.cells.find((c) => c !== cell)!;
    const placed = enter(s, mate, s.solution[mate]);
    for (const set of kakuroRunCombos(placed, k)) expect(set).toContain(s.solution[mate]);
    expect(kakuroCandidates(placed, cell)).not.toContain(s.solution[mate]);
    expect(kakuroCandidates(s, 0)).toEqual([]);
  });

  it('shows clues, names cells, says what is left, and moves over white cells', () => {
    const s = start();
    const clues = kakuroClues(s);
    for (const run of s.runs) expect(clues[run.clueCell][run.dir]).toBe(run.sum);
    const clueCell = s.runs[0].clueCell;
    expect(kakuroCellName(s, clueCell, defaultLabels)).toContain('Clue square');
    expect(kakuroCellName(s, 0, defaultLabels)).toBe('Row 1, column 1, Dark square');
    const cell = kakuroFirstCell(s);
    expect(kakuroCellName(s, cell, defaultLabels)).toMatch(/empty, across \d+ in \d, down \d+ in \d$/);
    const noted = rules.reduce(s, { type: 'NOTE', payload: { cell, value: 4 } }, 0);
    expect(kakuroCellName(noted, cell, defaultLabels)).toContain('notes 4');
    expect(kakuroNotes((1 << 2) | (1 << 9))).toEqual([2, 9]);
    expect(kakuroStatus(s, defaultLabels)).toBe(`${whites(s).length} cells to fill`);
    expect(kakuroStatus(enter(s, cell, (s.solution[cell] % 9) + 1), defaultLabels)).toBe(kakuroText.wrongHere);
    expect(kakuroStep(s, cell, -1, 0)).toBe(cell); // the top row is all clues
    const right = kakuroStep(s, cell, 0, 1);
    expect(s.white[right]).toBe(true);
  });

  it('explains every switch', () => {
    for (const o of rules.options!.filter((o) => o.kind === 'switch')) expect(Object.keys(kakuroGuide.switches ?? {})).toContain(`${o.key}=${!o.choices[0].value}`);
    expect(kakuroGuide.steps.at(-1)!.title).toBe('Your first game');
    expect(guideFor(defaultLabels, rules.gameId, { showCombos: false })!.steps.map((s) => s.title)).toContain('No combination lists');
  });
});
