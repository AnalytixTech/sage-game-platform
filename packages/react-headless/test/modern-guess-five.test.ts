import { beforeAll, describe, expect, it } from 'vitest';
import { preloadDictionary } from '@sagegames/game-word-rush';
import { guessFiveRules as rules, GuessFiveState } from '@sagegames/game-guess-five';
import {
  arcadeTheme,
  defaultLabels,
  GUESS_FIVE_COLORS,
  GUESS_FIVE_TEXT,
  guessFiveEvents,
  guessFiveFrames,
  guessFiveGuide,
  guessFiveProblemText,
  guessFiveRowLabel,
  guessFiveStatus,
  guessFiveText,
  guessFiveTileLook,
  guideFor,
} from '@sagegames/react-headless';

beforeAll(() => preloadDictionary());

const ID = 'game_guess_five_001';
const text = GUESS_FIVE_TEXT;
const withAnswer = (answer: string, config: Record<string, unknown> = {}): GuessFiveState => ({ ...rules.init('x', rules.parseConfig(config)), answer });
const guess = (s: GuessFiveState, word: string) => rules.reduce(s, { type: 'GUESS', payload: { word } }, 0);

describe('guess five headless', () => {
  it('reports a new letter in place, a guess with no marks, and the solved word', () => {
    const s = withAnswer('crane');
    const good = guess(s, 'stone');
    expect(guessFiveEvents(s, good)).toEqual([{ kind: 'goodGuess' }]);
    const blank = guess(good, 'buddy');
    expect(guessFiveEvents(good, blank)).toEqual([{ kind: 'badGuess' }]);
    const won = guess(blank, 'crane');
    expect(guessFiveEvents(blank, won)).toEqual([{ kind: 'solved' }, { kind: 'complete' }]);
    expect(guessFiveEvents(won, won)).toEqual([]);
  });

  it('says what to do, why a guess is refused and how the game ended', () => {
    const s = withAnswer('crane');
    expect(guessFiveStatus(s, text, defaultLabels)).toBe('Guess 1 of 6: type a five-letter word');
    expect(guessFiveStatus(s, text, defaultLabels, { problem: { kind: 'not_a_word' }, word: 'xqzvw' })).toBe('XQZVW is not in the word list');
    expect(guessFiveProblemText({ kind: 'keep_place', letter: 'c', position: 1 }, 'plant', text, defaultLabels)).toBe('Keep C in place 1');
    expect(guessFiveProblemText({ kind: 'use_letter', letter: 'n' }, 'chalk', text, defaultLabels)).toBe('Your guess must use N');
    let five = s;
    for (const w of ['stone', 'plant', 'brick', 'mouse', 'light']) five = guess(five, w);
    expect(guessFiveStatus(five, text, defaultLabels)).toBe(text.last);
    expect(guessFiveStatus(guess(five, 'fudge'), text, defaultLabels)).toBe('Out of guesses. The word was CRANE.');
    expect(guessFiveStatus(guess(s, 'crane'), text, defaultLabels)).toBe(text.wonFirst);
    expect(guessFiveStatus(guess(guess(s, 'stone'), 'crane'), text, defaultLabels)).toBe('Found it in 2 guesses!');
    expect(guessFiveText({ ...defaultLabels, gameText: { [ID]: { enter: 'OK' } } }).enter).toBe('OK');
  });

  it('reads rows out letter by letter with their marks', () => {
    expect(guessFiveRowLabel('', [], 3, text, defaultLabels)).toBe('Guess 3: empty');
    expect(guessFiveRowLabel('stone', ['absent', 'absent', 'absent', 'place', 'place'], 1, text, defaultLabels)).toBe('Guess 1: S not in word, T not in word, O not in word, N in place, E in place');
    expect(guessFiveRowLabel('cr', [], 2, text, defaultLabels)).toBe('Guess 2: C, R');
  });

  it('uses its own colours for the marks, not the theme’s success and warning colours', () => {
    expect(guessFiveTileLook('place', true, arcadeTheme, '#000').background).toBe(GUESS_FIVE_COLORS.place);
    expect(guessFiveTileLook('elsewhere', true, arcadeTheme, '#000').background).toBe(GUESS_FIVE_COLORS.elsewhere);
    expect(guessFiveTileLook('absent', true, arcadeTheme, '#000').dashed).toBe(true);
    expect(Object.values(GUESS_FIVE_COLORS)).not.toContain(arcadeTheme.colors.success);
  });

  it('turns the marks over one letter at a time, ending on the real state', () => {
    const s = withAnswer('crane');
    const next = guess(s, 'stone');
    const frames = guessFiveFrames(s, next)!;
    expect(frames).toHaveLength(6);
    expect(frames[0].state.marks[0]).toEqual([]);
    expect(frames[3].state.marks[0]).toHaveLength(3);
    expect(frames[5].state).toBe(next);
    // The last guess's frames do not give the end away early.
    const won = guess(next, 'crane');
    expect(guessFiveFrames(next, won)![0].state.over).toBe(false);
    expect(guessFiveFrames(rules.view!(next), rules.view!(won))![0].state.answer).toBe('');
    expect(guessFiveFrames(next, next)).toBeNull();
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(guessFiveGuide.switches ?? {}).sort()).toEqual(keys.sort());
    const base = guideFor(defaultLabels, ID, {})!;
    expect(guideFor(defaultLabels, ID, { useHints: true })!.steps.length).toBe(base.steps.length + 1);
  });
});
