import { beforeAll, describe, expect, it } from 'vitest';
import { preloadDictionary } from '@sagegames/game-word-rush';
import { letterHiveAnswers, letterHiveRules as rules, LetterHiveState, letterHiveWordPoints } from '@sagegames/game-letter-hive';
import {
  defaultLabels,
  guideFor,
  LETTER_HIVE_CELLS,
  LETTER_HIVE_TEXT,
  letterHiveEvents,
  letterHiveFrames,
  letterHiveGuide,
  letterHiveNextRank,
  letterHiveStatus,
  letterHiveText,
} from '@sagegames/react-headless';

beforeAll(() => preloadDictionary());

const ID = 'game_letter_hive_001';
const text = LETTER_HIVE_TEXT;
const painter = (config: Record<string, unknown> = {}): LetterHiveState => {
  const s = rules.init('fixed', rules.parseConfig(config));
  const outer = ['p', 'a', 'i', 'n', 'e', 'r'];
  const answers = letterHiveAnswers('t', outer);
  const letters = new Set(['t', ...outer]);
  return { ...s, centre: 't', outer, answers, answerCount: answers.length, total: answers.reduce((n, w) => n + letterHiveWordPoints(w, letters), 0) };
};
const act = (s: LetterHiveState, type: string, payload: unknown = {}) => rules.reduce(s, rules.parseAction(type, payload)!, 0);

describe('letter hive headless', () => {
  it('reports points, a seven-letter word, a word turned away, the goal and the end', () => {
    const s = painter({ level: 'easy' });
    const paint = act(s, 'WORD', { word: 'paint' });
    expect(letterHiveEvents(s, paint)).toEqual([{ kind: 'scored', points: 5 }]);
    expect(letterHiveEvents(paint, act(paint, 'WORD', { word: 'pain' }))).toEqual([{ kind: 'badGuess' }]);
    const all = act(paint, 'WORD', { word: 'painter' });
    expect(letterHiveEvents(paint, all).slice(0, 2)).toEqual([{ kind: 'scored', points: 14 }, { kind: 'goodGuess' }]);
    const goal = { ...all, points: all.total };
    expect(letterHiveEvents(all, goal)).toEqual([]);
    expect(letterHiveEvents(all, { ...goal, moves: goal.moves + 1 })).toContainEqual({ kind: 'solved' });
    expect(letterHiveEvents(all, act(all, 'FINISH'))).toContainEqual({ kind: 'complete' });
  });

  it('says what to do, what the last word did and how the game ended', () => {
    const s = painter();
    expect(letterHiveStatus(s, text, defaultLabels)).toBe('Make words of four or more letters with the centre letter T');
    expect(letterHiveStatus(act(s, 'WORD', { word: 'paint' }), text, defaultLabels)).toBe('PAINT +5');
    expect(letterHiveStatus(act(s, 'WORD', { word: 'painter' }), text, defaultLabels)).toBe('All seven letters! PAINTER +14');
    expect(letterHiveStatus(act(s, 'WORD', { word: 'tarn' }), text, defaultLabels)).toBe('TARN +1: a rare one!');
    expect(letterHiveStatus(act(s, 'WORD', { word: 'pain' }), text, defaultLabels)).toBe('Every word needs the centre letter T');
    expect(letterHiveStatus(act(s, 'WORD', { word: 'tpaine' }), text, defaultLabels)).toBe('TPAINE is not in the word list');
    expect(letterHiveStatus(act(painter({ rareWords: false }), 'WORD', { word: 'tarn' }), text, defaultLabels)).toBe('TARN is not on this hive’s list');
    expect(letterHiveStatus(act(s, 'FINISH'), text, defaultLabels)).toBe('You reached Starter. The goal was Hive star.');
    expect(letterHiveText({ ...defaultLabels, gameText: { [ID]: { finish: 'Fin' } } }).finish).toBe('Fin');
  });

  it('tells how far the next rank is and lays out seven cells', () => {
    const s = painter();
    expect(letterHiveNextRank(s)).toEqual({ rank: 'forager', need: Math.ceil(0.05 * s.total) });
    expect(letterHiveNextRank({ points: s.total, total: s.total })).toBeNull();
    expect(LETTER_HIVE_CELLS).toHaveLength(7);
    for (const p of LETTER_HIVE_CELLS.slice(1)) expect(Math.hypot(p.x, p.y)).toBeCloseTo(1);
  });

  it('shows the missed words a few at a time at the end', () => {
    const s = act(painter(), 'WORD', { word: 'paint' });
    const over = act(s, 'FINISH');
    const frames = letterHiveFrames(s, over)!;
    expect(frames.length).toBe(5);
    expect(frames[0].state.answers.length).toBeLessThan(over.answers.length);
    expect(frames[0].state.answers).toContain('paint');
    expect(frames[frames.length - 1].state).toBe(over);
    expect(letterHiveFrames(painter(), act(painter(), 'WORD', { word: 'paint' }))).toBeNull();
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(letterHiveGuide.switches ?? {}).sort()).toEqual(keys.sort());
    const base = guideFor(defaultLabels, ID, {})!;
    expect(guideFor(defaultLabels, ID, { rareWords: false })!.steps.length).toBe(base.steps.length + 1);
  });
});
