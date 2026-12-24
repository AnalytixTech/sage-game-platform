import { describe, expect, it } from 'vitest';
import { mineFieldRules, MineFieldState } from '@sagegames/game-mine-field';
import { defaultLabels, lightTheme, mineFieldCellName, mineFieldEvents, mineFieldGuide, mineFieldMinesLeft, mineFieldNumberColor, mineFieldRipple, mineFieldStatus, mineFieldStep, mineFieldText } from '@sagegames/react-headless';

const rules = mineFieldRules;
const start = () => rules.init('headless', rules.parseConfig({ level: 'easy' }));
const act = (s: MineFieldState, type: 'REVEAL' | 'FLAG', cell: number) => rules.reduce(s, { type, payload: { cell } }, 100);

describe('mine field headless', () => {
  it('reports openings, flags, a mine going off, and the end', () => {
    const s = start();
    expect(mineFieldEvents(s, s)).toEqual([]);
    const opened = act(s, 'REVEAL', 0);
    const [ev] = mineFieldEvents(s, opened);
    expect(ev.kind).toBe('cleared');
    const closed = opened.open.findIndex((o) => !o);
    const flagged = act(opened, 'FLAG', closed);
    expect(mineFieldEvents(opened, flagged)).toEqual([{ kind: 'placed', cell: closed }]);
    expect(mineFieldEvents(flagged, act(flagged, 'FLAG', closed))).toEqual([]);
    const bomb = opened.mine.findIndex(Boolean);
    const lost = act(opened, 'REVEAL', bomb);
    expect(mineFieldEvents(opened, lost)).toEqual([{ kind: 'mistake', cell: bomb }, { kind: 'complete' }]);
    expect(mineFieldEvents(opened, { ...opened, moves: opened.moves + 1, lastOpened: [5], over: true, outcome: 'won' }).at(-1)).toEqual({ kind: 'solved' });
  });

  it('says what to do, counts mines left, and names cells', () => {
    const s = start();
    expect(mineFieldStatus(s, defaultLabels)).toBe(mineFieldText.start);
    const opened = act(s, 'REVEAL', 0);
    expect(mineFieldStatus(opened, defaultLabels)).toBe('10 mines left to find');
    const closed = opened.open.findIndex((o) => !o);
    expect(mineFieldMinesLeft(act(opened, 'FLAG', closed))).toBe(9);
    expect(mineFieldCellName(opened, 0, defaultLabels)).toBe('Row 1, column 1: open, no mines next to it');
    expect(mineFieldCellName(act(opened, 'FLAG', closed), closed, defaultLabels)).toMatch(/flagged$/);
    const number = opened.open.findIndex((o, i) => o && opened.counts[i] > 0);
    expect(mineFieldCellName(opened, number, defaultLabels)).toMatch(/mines? next to it$/);
    expect(mineFieldStatus({ ...opened, over: true, outcome: 'lost' }, defaultLabels)).toBe(mineFieldText.lost);
    expect(mineFieldRipple(opened).get(0)).toBe(0);
  });

  it('moves a cursor within the field and colours numbers', () => {
    const s = start();
    expect(mineFieldStep(s, 0, -1, -1)).toBe(0);
    expect(mineFieldStep(s, 0, 1, 1)).toBe(s.cols + 1);
    expect(mineFieldStep(s, s.rows * s.cols - 1, 1, 1)).toBe(s.rows * s.cols - 1);
    expect(mineFieldNumberColor(lightTheme, 1)).not.toBe(mineFieldNumberColor(lightTheme, 2));
  });

  it('explains every switch', () => {
    for (const o of rules.options!.filter((o) => o.kind === 'switch')) expect(Object.keys(mineFieldGuide.switches ?? {})).toContain(`${o.key}=${!o.choices[0].value}`);
    expect(mineFieldGuide.steps.at(-1)!.title).toBe('Your first game');
  });
});
