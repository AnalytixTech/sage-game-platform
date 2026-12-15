import { describe, expect, it } from 'vitest';
import { hangmanRules, HangmanState } from '@sagegames/game-hangman';
import { defaultLabels, guideFor, hangmanCategory, hangmanEvents, hangmanFrames, hangmanGuide, hangmanPattern, hangmanStatus, hangmanText, HANGMAN_TEXT } from '@sagegames/react-headless';

const ID = 'game_hangman_001';
const word = (answer: string, config: Record<string, unknown> = {}): HangmanState => ({ ...hangmanRules.init('x', hangmanRules.parseConfig(config)), answer, category: 'animals' });
const guess = (s: HangmanState, letter: string) => hangmanRules.reduce(s, { type: 'GUESS', payload: { letter } }, 0);

describe('hangman headless', () => {
  it('reports right and wrong guesses and the solved word', () => {
    const s = word('otter');
    expect(hangmanEvents(s, s)).toEqual([]);
    const hit = guess(s, 't');
    expect(hangmanEvents(s, hit)).toEqual([{ kind: 'goodGuess' }]);
    const miss = guess(hit, 'z');
    expect(hangmanEvents(hit, miss)).toEqual([{ kind: 'badGuess' }]);
    let done = miss;
    for (const l of 'oe') done = guess(done, l);
    const won = guess(done, 'r');
    expect(hangmanEvents(done, won)).toEqual([{ kind: 'goodGuess' }, { kind: 'solved' }, { kind: 'complete' }]);
  });

  it('says what happened and what to do', () => {
    const s = word('otter');
    expect(hangmanStatus(s, defaultLabels)).toBe('Pick a letter. 6 misses left.');
    expect(hangmanStatus(guess(s, 't'), defaultLabels)).toBe('Yes! T is in the word 2 times.');
    expect(hangmanStatus(guess(s, 'o'), defaultLabels)).toBe('Yes! O is in the word.');
    expect(hangmanStatus(guess(s, 'q'), defaultLabels)).toBe('No Q in this word.');
    let lost = s;
    for (const l of 'abcdfg') lost = guess(lost, l);
    expect(hangmanStatus(lost, defaultLabels)).toBe('The lantern went out. The word was OTTER.');
    const v = { ...hangmanRules.init('v', hangmanRules.parseConfig({ twoPlayer: true })) };
    expect(hangmanStatus(v, defaultLabels)).toBe(HANGMAN_TEXT.setWord);
    expect(hangmanText({ ...defaultLabels, gameText: { [ID]: { won: 'Ni!' } } }).won).toBe('Ni!');
  });

  it('spells the word for screen readers and shows the category only when switched on', () => {
    const s = guess(word('otter'), 't');
    expect(hangmanPattern(hangmanRules.view!(s), HANGMAN_TEXT)).toBe('blank, T, T, blank, blank');
    expect(hangmanCategory(s)).toBe('Animals');
    expect(hangmanCategory(word('otter', { showCategory: false }))).toBeNull();
  });

  it('plays several letters in one at a time, and the missing ones at the end', () => {
    const s = word('otter');
    const frames = hangmanFrames(s, guess(s, 't'))!;
    expect(frames).toHaveLength(3);
    expect(frames[0].state.answer).toBe('?t???');
    expect(frames[1].state.answer).toBe('?tt??');
    expect(hangmanFrames(s, guess(s, 'o'))).toBeNull();
    let lost = s;
    for (const l of 'abcdf') lost = guess(lost, l);
    const last = guess(lost, 'g');
    expect(hangmanFrames(lost, last)!.length).toBe(6);
    // Works on what a battle player sees too.
    expect(hangmanFrames(hangmanRules.view!(s), hangmanRules.view!(guess(s, 't')))!.length).toBe(3);
  });

  it('has a guide note for every switch', () => {
    for (const option of hangmanRules.options!.filter((o) => o.kind === 'switch')) {
      const other = !option.choices[0].value;
      expect(hangmanGuide.switches![`${option.key}=${other}`], option.key).toBeDefined();
      const base = guideFor(defaultLabels, ID, {})!;
      expect(guideFor(defaultLabels, ID, { [option.key]: other })!.steps.length).toBe(base.steps.length + 1);
    }
  });
});
