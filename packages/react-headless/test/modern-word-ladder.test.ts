import { describe, expect, it } from 'vitest';
import { wordLadderRules, WordLadderState } from '@sagegames/game-word-ladder';
import {
  defaultLabels,
  guideFor,
  WORD_LADDER_TEXT,
  wordLadderChanged,
  wordLadderEvents,
  wordLadderFrames,
  wordLadderGap,
  wordLadderGuide,
  wordLadderProblemText,
  wordLadderStatus,
  wordLadderText,
  wordLadderVisible,
} from '@sagegames/react-headless';

const ID = 'game_word_ladder_001';
const fixed = (config: Record<string, unknown> = {}): WordLadderState => ({
  ...wordLadderRules.init('h', wordLadderRules.parseConfig({ level: 'easy', ...config })),
  start: 'cat',
  target: 'dog',
  par: 3,
  ladder: ['cat'],
});
const act = (s: WordLadderState, type: string, payload: unknown = {}) => wordLadderRules.reduce(s, wordLadderRules.parseAction(type, payload)!, 0);

describe('word ladder headless', () => {
  it('reports rungs, hints, dead ends and the target reached', () => {
    const s = fixed();
    expect(wordLadderEvents(s, s)).toEqual([]);
    const a = act(s, 'STEP', { word: 'cot' });
    expect(wordLadderEvents(s, a)).toEqual([{ kind: 'goodGuess' }]);
    const h = act(a, 'HINT');
    expect(wordLadderEvents(a, h)).toEqual([{ kind: 'hint', cell: 2 }]);
    const b = act(a, 'STEP', { word: 'dot' });
    const won = act(b, 'STEP', { word: 'dog' });
    expect(wordLadderEvents(b, won)).toEqual([{ kind: 'goodGuess' }, { kind: 'solved' }, { kind: 'complete' }]);
    const stuck = { ...s, ladder: ['cat', 'qxqx'] };
    expect(wordLadderEvents(stuck, act(stuck, 'HINT'))).toEqual([{ kind: 'badGuess' }]);
  });

  it('says what happened and why a word won’t do', () => {
    const s = fixed();
    expect(wordLadderStatus(s, defaultLabels)).toBe('Change one letter of CAT to start climbing.');
    expect(wordLadderStatus(fixed({ addRemove: true }), defaultLabels)).toBe('Change, add or remove one letter of CAT to start climbing.');
    const a = act(s, 'STEP', { word: 'cot' });
    expect(wordLadderStatus(a, defaultLabels)).toBe('COT: good. 1 steps so far.');
    expect(wordLadderStatus(act(a, 'UNDO'), defaultLabels)).toBe('Took COT back.');
    const won = act(act(a, 'STEP', { word: 'dot' }), 'STEP', { word: 'dog' });
    expect(wordLadderStatus(won, defaultLabels)).toBe('You reached DOG in 3 steps, on par!');
    expect(wordLadderProblemText(s, 'notWord', 'cqt', defaultLabels)).toBe('“CQT” isn’t in the dictionary.');
    expect(wordLadderProblemText(s, 'notOneStep', 'dog', defaultLabels)).toBe('Change just one letter of CAT.');
    expect(wordLadderText({ ...defaultLabels, gameText: { [ID]: { go: 'Monter' } } }).go).toBe('Monter');
  });

  it('marks changed letters, folds long ladders and leaves room for par', () => {
    expect(wordLadderChanged('cat', 'cot')).toEqual([1]);
    expect(wordLadderChanged('cord', 'chord')).toEqual([1]);
    expect(wordLadderChanged('chord', 'cord')).toEqual([]);
    const long = { ladder: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'] };
    const v = wordLadderVisible(long, 4);
    expect(v.rungs.map(([i]) => i)).toEqual([0, 5, 6, 7, 8]);
    expect(v.hidden).toBe(4);
    expect(wordLadderGap(fixed())).toBe(2);
  });

  it('lights up the climb rung by rung on reaching the target', () => {
    const b = act(act(fixed(), 'STEP', { word: 'cot' }), 'STEP', { word: 'dot' });
    const won = act(b, 'STEP', { word: 'dog' });
    const frames = wordLadderFrames(b, won)!;
    expect(frames.map((f) => f.state.ladder.length)).toEqual([1, 2, 3, 4]);
    expect(frames[frames.length - 1].state).toBe(won);
    expect(wordLadderFrames(fixed(), act(fixed(), 'STEP', { word: 'cot' }))).toBeNull();
  });

  it('has a guide note for every switch', () => {
    for (const option of wordLadderRules.options!.filter((o) => o.kind === 'switch')) {
      const other = !option.choices[0].value;
      expect(wordLadderGuide.switches![`${option.key}=${other}`], option.key).toBeDefined();
      const base = guideFor(defaultLabels, ID, {})!;
      expect(guideFor(defaultLabels, ID, { [option.key]: other })!.steps.length).toBe(base.steps.length + 1);
    }
    expect(WORD_LADDER_TEXT.par).toBe('Par');
  });
});
