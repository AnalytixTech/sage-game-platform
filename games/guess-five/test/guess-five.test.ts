import { beforeAll, describe, expect, it } from 'vitest';
import { dailyConfigFor } from '@sagegames/engine';
import { isDictionaryWord, preloadDictionary } from '@sagegames/game-word-rush';
import {
  GUESS_FIVE_EASY_WORDS,
  GUESS_FIVE_HARD_WORDS,
  guessFiveAnswer,
  guessFiveCheck,
  guessFiveLetterMarks,
  guessFiveMarks,
  guessFivePool,
  guessFiveRules as rules,
  GuessFiveState,
  guessFiveWordOk,
} from '@sagegames/game-guess-five';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

beforeAll(() => preloadDictionary());

const start = (seed = 'g1', config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
const withAnswer = (answer: string, config: Record<string, unknown> = {}): GuessFiveState => ({ ...start('fixed', config), answer });
const guess = (s: GuessFiveState, word: string) => {
  const a = rules.parseAction('GUESS', { word });
  return a ? rules.reduce(s, a, 0) : s;
};

/** A simple solver: always guess the first answer word that fits every mark so far. */
function solve(s: GuessFiveState): GuessFiveState {
  let candidates = [...guessFivePool('medium')];
  while (!s.over) {
    const pick = candidates.find((w) => !guessFiveCheck(s, w))!;
    s = guess(s, pick);
    const marks = s.marks[s.marks.length - 1].join();
    candidates = candidates.filter((w) => guessFiveMarks(w, pick).join() === marks);
  }
  return s;
}

describe('guess five: words', () => {
  it('has hundreds of distinct, real five-letter answers at every level', () => {
    const all = [...GUESS_FIVE_EASY_WORDS, ...GUESS_FIVE_HARD_WORDS];
    expect(new Set(all).size).toBe(all.length);
    expect(GUESS_FIVE_EASY_WORDS.length).toBeGreaterThan(400);
    expect(GUESS_FIVE_HARD_WORDS.length).toBeGreaterThan(200);
    for (const w of all) {
      expect(w).toMatch(/^[a-z]{5}$/);
      expect(isDictionaryWord(w), w).toBe(true);
      expect(guessFiveWordOk(w)).toBe(true);
    }
    expect(guessFivePool('medium').length).toBe(all.length);
  });

  it('picks the answer from the level’s list, the same way for the same seed', () => {
    for (let i = 0; i < 30; i++) {
      expect(GUESS_FIVE_EASY_WORDS).toContain(start(`e${i}`, { level: 'easy' }).answer);
      expect(GUESS_FIVE_HARD_WORDS).toContain(start(`h${i}`, { level: 'hard' }).answer);
    }
    expect(start('same')).toEqual(start('same'));
    expect(guessFiveAnswer('x', 'easy')).toBe(guessFiveAnswer('x', 'easy'));
    const seen = new Set(Array.from({ length: 40 }, (_, i) => start(`v${i}`).answer));
    expect(seen.size).toBeGreaterThan(30);
  });

  it('accepts real words as guesses and turns away the rest', () => {
    expect(guessFiveWordOk('crane')).toBe(true);
    expect(guessFiveWordOk('xqzvw')).toBe(false);
    expect(guessFiveWordOk('cat')).toBe(false);
  });
});

describe('guess five: marks', () => {
  it('marks letters in place, elsewhere and not in the word', () => {
    expect(guessFiveMarks('crane', 'crane')).toEqual(['place', 'place', 'place', 'place', 'place']);
    expect(guessFiveMarks('crane', 'nacre')).toEqual(['elsewhere', 'elsewhere', 'elsewhere', 'elsewhere', 'place']);
    expect(guessFiveMarks('crane', 'build')).toEqual(['absent', 'absent', 'absent', 'absent', 'absent']);
  });

  it('marks a doubled letter only as often as the word has it, places first', () => {
    // One E in "crane": the E in place is marked, the other is not.
    expect(guessFiveMarks('crane', 'geese')).toEqual(['absent', 'absent', 'absent', 'absent', 'place']);
    // One L in "plant": the second L of "llama" is in place, so the first is not marked; one A, so the last A is not either.
    expect(guessFiveMarks('plant', 'llama')).toEqual(['absent', 'place', 'place', 'absent', 'absent']);
    // One L in "plant", not in place: only the first L of "lolly" is marked elsewhere.
    expect(guessFiveMarks('plant', 'lolly')).toEqual(['elsewhere', 'absent', 'absent', 'absent', 'absent']);
    // Two Ps in "puppy".
    expect(guessFiveMarks('puppy', 'paper')).toEqual(['place', 'absent', 'place', 'absent', 'absent']);
  });

  it('gives the keyboard each letter’s best mark', () => {
    let s = withAnswer('crane');
    s = guess(s, 'nacre');
    s = guess(s, 'crown');
    expect(guessFiveLetterMarks(s)).toMatchObject({ c: 'place', r: 'place', n: 'elsewhere', o: 'absent', w: 'absent', e: 'place' });
  });
});

describe('guess five: play', () => {
  it('parses guesses and rejects anything else', () => {
    expect(rules.parseAction('GUESS', { word: ' Crane ' })).toEqual({ type: 'GUESS', payload: { word: 'crane' } });
    expect(rules.parseAction('GUESS', { word: 'cran' })).toBeNull();
    expect(rules.parseAction('GUESS', { word: 'cr4ne' })).toBeNull();
    expect(rules.parseAction('GUESS', { word: 5 })).toBeNull();
    expect(rules.parseAction('SOLVE', { word: 'crane' })).toBeNull();
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
    expect(rules.parseConfig({})).toEqual({ level: 'medium', useHints: false });
  });

  it('ignores non-words and repeats, and wins on the right word', () => {
    const s = withAnswer('crane');
    expect(guess(s, 'xqzvw')).toBe(s);
    const one = guess(s, 'stone');
    expect(one.guesses).toEqual(['stone']);
    expect(one.marks[0]).toEqual(['absent', 'absent', 'absent', 'place', 'place']);
    expect(guess(one, 'stone')).toBe(one);
    const won = guess(one, 'crane');
    expect(won.over).toBe(true);
    expect(won.outcome).toBe('win');
    expect(rules.result(won)).toMatchObject({ outcome: 'win', guesses: 2 });
    expect(rules.score(won)).toBeGreaterThan(0);
    expect(guess(won, 'plant')).toBe(won);
    expect(rules.progress(won)).toBe(1);
  });

  it('loses after six wrong guesses, still scoring a little for the closest one', () => {
    let s = withAnswer('crane');
    for (const w of ['stone', 'plant', 'brick', 'mouse', 'light', 'fudge']) s = guess(s, w);
    expect(s.over).toBe(true);
    expect(s.outcome).toBe('loss');
    expect(rules.score(s)).toBeGreaterThan(0);
    expect(rules.score(s)).toBeLessThan(rules.score(guess(withAnswer('crane'), 'crane')));
  });

  it('fewer guesses and harder settings score more', () => {
    const fast = guess(withAnswer('crane'), 'crane');
    const slow = guess(guess(withAnswer('crane'), 'stone'), 'crane');
    expect(rules.score(fast)).toBeGreaterThan(rules.score(slow));
    const hard = guess(withAnswer('crane', { level: 'hard' }), 'crane');
    expect(rules.score(hard)).toBeGreaterThan(rules.score(fast));
    const hints = guess(withAnswer('crane', { useHints: true }), 'crane');
    expect(rules.score(hints)).toBeGreaterThan(rules.score(fast));
  });

  it('every answer can be found: a simple solver finds most within six guesses', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      let wins = 0;
      for (let i = 0; i < 40; i++) if (solve(start(`solve-${level}-${i}`, { level })).outcome === 'win') wins++;
      expect(wins, level).toBeGreaterThanOrEqual(34);
    }
  });

  it('replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'easy' });
    for (const w of ['stone', 'plant', 'xqzvw', 'crane']) {
      clock.wait(2000);
      runtime.dispatch('GUESS', { word: w });
    }
    expectReplayMatches(runtime, 'replay', config);
  });
});

describe('guess five: switches, daily and view', () => {
  it('with revealed hints switched on, later guesses must keep places and use found letters', () => {
    let s = withAnswer('crane', { useHints: true });
    s = guess(s, 'cones'); // C in place; N and E elsewhere.
    expect(guessFiveCheck(s, 'plant')).toEqual({ kind: 'keep_place', letter: 'c', position: 1 });
    expect(guessFiveCheck(s, 'chalk')).toEqual({ kind: 'use_letter', letter: 'n' });
    expect(guess(s, 'chalk')).toBe(s);
    expect(guessFiveCheck(s, 'crane')).toBeNull();
    // Switched off, any real word goes.
    const free = guess(withAnswer('crane'), 'cones');
    expect(guessFiveCheck(free, 'plant')).toBeNull();
    expect(guess(free, 'plant').guesses).toHaveLength(2);
  });

  it('a found letter guessed twice must be used twice', () => {
    let s = withAnswer('puppy', { useHints: true });
    s = guess(s, 'paper'); // Two Ps in place.
    expect(guessFiveCheck(s, 'pulpy')).toEqual({ kind: 'keep_place', letter: 'p', position: 3 });
  });

  it('has daily settings for every level', () => {
    expect(rules.dailyConfigs!.map((c) => c.level)).toEqual(expect.arrayContaining(['easy', 'medium', 'hard']));
    const day = dailyConfigFor(rules, '2026-12-15');
    expect(rules.parseConfig(day)).toBeTruthy();
    expect(dailyConfigFor(rules, '2026-12-15')).toEqual(day);
  });

  it('hides the answer and seed until the game is over', () => {
    const s = start('v');
    const v = rules.view!(s);
    expect(v.answer).toBe('');
    expect(v.seed).toBe('');
    const won = guess(s, s.answer);
    expect(rules.view!(won).answer).toBe(s.answer);
    expect(rules.soloRanked).toBe(false);
  });
});
