import { beforeAll, describe, expect, it } from 'vitest';
import { preloadDictionary } from '@sagegames/game-word-rush';
import { unscrambleRules as rules, UnscrambleState } from '@sagegames/game-unscramble';
import {
  defaultLabels,
  guideFor,
  UNSCRAMBLE_TEXT,
  unscrambleEvents,
  unscrambleFrames,
  unscrambleGuide,
  unscrambleHintLabel,
  unscrambleStatus,
  unscrambleText,
  unscrambleTilesFor,
} from '@sagegames/react-headless';

beforeAll(() => preloadDictionary());

const ID = 'game_unscramble_001';
const text = UNSCRAMBLE_TEXT;
const withWord = (word: string, jumble: string, config: Record<string, unknown> = {}): UnscrambleState => {
  const s = rules.init('fixed', rules.parseConfig(config));
  return { ...s, words: [word, ...s.words.slice(1)], scrambles: [jumble, ...s.scrambles.slice(1)] };
};
const act = (s: UnscrambleState, type: string, payload: unknown = {}, t = 0) => rules.reduce(s, rules.parseAction(type, payload)!, t);

describe('unscramble headless', () => {
  it('reports solved words, misses, wrong words, hints and the end', () => {
    const s = withWord('stone', 'otsen');
    const solved = act(s, 'GUESS', { word: 'stone' }, 10_000);
    expect(unscrambleEvents(s, solved)).toEqual([{ kind: 'scored', points: 110 }]);
    expect(unscrambleEvents(s, act(s, 'GUESS', { word: 'notes' }))).toEqual([{ kind: 'badGuess' }]);
    expect(unscrambleEvents(s, act(s, 'HINT'))).toEqual([{ kind: 'pointsLost', points: 13 }]);
    expect(unscrambleEvents(s, act(s, 'SKIP'))).toEqual([{ kind: 'passed', by: 'you' }]);
    expect(unscrambleEvents(s, rules.advance(s, s.roundMs))).toEqual([{ kind: 'passed', by: 'you' }]);
    expect(unscrambleEvents(s, s)).toEqual([]);
    let end = s;
    for (let i = 0; i < 8; i++) end = act(end, 'SKIP', {}, i);
    expect(unscrambleEvents(s, end)).toContainEqual({ kind: 'complete' });
  });

  it('says what happened and what to do', () => {
    const s = withWord('stone', 'otsen');
    expect(unscrambleStatus(s, text, defaultLabels)).toBe(text.start);
    expect(unscrambleStatus(act(s, 'GUESS', { word: 'stone' }, 10_000), text, defaultLabels)).toBe('STONE! +110');
    expect(unscrambleStatus(act(s, 'GUESS', { word: 'stern' }), text, defaultLabels)).toBe(text.letters);
    expect(unscrambleStatus(act(s, 'GUESS', { word: 'notes' }), text, defaultLabels)).toBe('NOTES is a word, but not the hidden one');
    expect(unscrambleStatus(act(s, 'HINT'), text, defaultLabels)).toBe('Hint: the next letter is S (−13 points)');
    expect(unscrambleStatus(act(s, 'SKIP'), text, defaultLabels)).toBe('Skipped. The word was STONE.');
    expect(unscrambleStatus(rules.advance(s, s.roundMs), text, defaultLabels)).toBe('Time’s up! The word was STONE.');
    expect(unscrambleHintLabel(s, text, defaultLabels)).toBe('Hint −13');
    expect(unscrambleText({ ...defaultLabels, gameText: { [ID]: { skip: 'Passer' } } }).skip).toBe('Passer');
  });

  it('finds the tiles that the given letters use', () => {
    expect(unscrambleTilesFor('otsen', 'st')).toEqual([2, 1]);
    expect(unscrambleTilesFor('aab', 'aa')).toEqual([0, 1]);
    expect(unscrambleTilesFor('otsen', '')).toEqual([]);
  });

  it('shows the finished word for a moment before the next jumble', () => {
    const s = withWord('stone', 'otsen');
    const next = act(s, 'GUESS', { word: 'stone' }, 5000);
    const frames = unscrambleFrames(s, next)!;
    expect(frames).toHaveLength(2);
    expect(frames[0].state.round).toBe(0);
    expect(frames[0].state.results[0].word).toBe('stone');
    expect(frames[1].state).toBe(next);
    expect(unscrambleFrames(s, act(s, 'HINT'))).toBeNull();
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(unscrambleGuide.switches ?? {}).sort()).toEqual(keys.sort());
    const base = guideFor(defaultLabels, ID, {})!;
    expect(guideFor(defaultLabels, ID, { anyWord: true, hints: false })!.steps.length).toBe(base.steps.length + 2);
  });
});
