import { describe, expect, it } from 'vitest';
import { numberMergeMoves, numberMergeRules, NumberMergeState } from '@sagegames/game-number-merge';
import { arcadeTheme, defaultLabels, lightTheme, numberMergeEvents, numberMergeGuide, numberMergeStatus, numberMergeText, numberMergeTileColors, numberMergeWords, swipeDir, tileRank } from '@sagegames/react-headless';

const rules = numberMergeRules;
const start = (config: Record<string, unknown> = {}) => rules.init('headless', rules.parseConfig(config));
const play = (s: NumberMergeState) => rules.reduce(s, { type: 'MOVE', payload: { dir: numberMergeMoves(s)[0] } }, 100);

describe('number merge headless', () => {
  it('reports points scored, an undo, and the end', () => {
    const s = start({ undo: true });
    expect(numberMergeEvents(s, s)).toEqual([]);
    expect(numberMergeEvents(s, { ...s, moves: 1, gain: 8, score: 8 })).toEqual([{ kind: 'scored', points: 8 }]);
    expect(numberMergeEvents(s, { ...s, moves: 1, gain: 0 })).toEqual([]);
    expect(numberMergeEvents({ ...s, score: 12 }, { ...s, score: 4, undos: 1 })).toEqual([{ kind: 'pointsLost', points: 8 }]);
    expect(numberMergeEvents(s, { ...s, moves: 1, over: true, outcome: 'won' })).toEqual([{ kind: 'solved' }]);
    expect(numberMergeEvents(s, { ...s, moves: 1, over: true, outcome: 'stuck' })).toEqual([{ kind: 'complete' }]);
  });

  it('says what to do and how the last move went', () => {
    const s = start();
    expect(numberMergeStatus(s, defaultLabels)).toBe(numberMergeText.hint);
    const moved = play(s);
    expect(numberMergeStatus({ ...moved, gain: 0 }, defaultLabels)).toBe('Make a 1024 tile');
    expect(numberMergeStatus({ ...moved, gain: 16 }, defaultLabels)).toBe('Merged for 16 points');
    expect(numberMergeStatus({ ...moved, over: true, outcome: 'won' }, defaultLabels)).toBe('You made 1024!');
    expect(numberMergeStatus({ ...moved, over: true, outcome: 'stuck' }, defaultLabels)).toBe(numberMergeText.stuck);
    const local = { ...defaultLabels, gameText: { game_number_merge_001: { stuck: 'Babu motsi' } } };
    expect(numberMergeWords(local).stuck).toBe('Babu motsi');
    expect(numberMergeStatus({ ...moved, over: true, outcome: 'stuck' }, local)).toBe('Babu motsi');
  });

  it('reads swipes and colours tiles', () => {
    expect(swipeDir(40, 5)).toBe('right');
    expect(swipeDir(-40, 5)).toBe('left');
    expect(swipeDir(3, -50)).toBe('up');
    expect(swipeDir(3, 50)).toBe('down');
    expect(swipeDir(5, 5)).toBeNull();
    expect(tileRank(2)).toBe(0);
    expect(tileRank(2048)).toBe(10);
    for (const theme of [lightTheme, arcadeTheme]) {
      const small = numberMergeTileColors(theme, 2);
      const big = numberMergeTileColors(theme, 1024);
      expect(small.bg).not.toBe(big.bg);
      expect(small.glow).toBeNull();
      expect(big.glow).not.toBeNull();
    }
  });

  it('explains every switch', () => {
    const notes = Object.keys(numberMergeGuide.switches ?? {});
    for (const o of rules.options!.filter((o) => o.kind === 'switch')) {
      const usual = o.choices[0].value;
      expect(notes).toContain(`${o.key}=${!usual}`);
    }
    expect(numberMergeGuide.steps.length).toBeGreaterThanOrEqual(3);
    expect(numberMergeGuide.steps.at(-1)!.title).toBe('Your first game');
  });
});
