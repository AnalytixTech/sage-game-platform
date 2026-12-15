import { beforeAll, describe, expect, it } from 'vitest';
import { dailyConfigFor } from '@sagegames/engine';
import { isDictionaryWord, preloadDictionary } from '@sagegames/game-word-rush';
import {
  LETTER_HIVE_LEVELS,
  LETTER_HIVE_WORDS,
  letterHiveAnswers,
  letterHiveBuild,
  letterHiveGoalReached,
  letterHiveRank,
  letterHiveRules as rules,
  LetterHiveState,
  letterHiveUsesAll,
  letterHiveWordPoints,
} from '@sagegames/game-letter-hive';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

beforeAll(() => preloadDictionary());

const start = (seed = 'h1', config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
const act = (s: LetterHiveState, type: string, payload: unknown = {}) => {
  const a = rules.parseAction(type, payload);
  return a ? rules.reduce(s, a, 0) : s;
};
const word = (s: LetterHiveState, w: string) => act(s, 'WORD', { word: w });

/** A hive with the letters of "painter" and T in the centre. */
const painter = (config: Record<string, unknown> = {}): LetterHiveState => {
  const s = start('fixed', config);
  const outer = ['p', 'a', 'i', 'n', 'e', 'r'];
  const answers = letterHiveAnswers('t', outer);
  const letters = new Set(['t', ...outer]);
  return { ...s, centre: 't', outer, answers, answerCount: answers.length, total: answers.reduce((n, w) => n + letterHiveWordPoints(w, letters), 0) };
};

describe('letter hive: words and hives', () => {
  it('has a long list of distinct real words of four to eight letters', () => {
    expect(LETTER_HIVE_WORDS.length).toBeGreaterThan(2000);
    expect(new Set(LETTER_HIVE_WORDS).size).toBe(LETTER_HIVE_WORDS.length);
    for (const w of LETTER_HIVE_WORDS) {
      expect(w).toMatch(/^[a-z]{4,8}$/);
      expect(isDictionaryWord(w), w).toBe(true);
    }
  });

  it('builds hives with seven different letters, a seven-letter word and the level’s number of words', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const { minWords, maxWords } = LETTER_HIVE_LEVELS[level];
      for (let i = 0; i < 25; i++) {
        const s = start(`b-${level}-${i}`, { level });
        const letters = new Set([s.centre, ...s.outer]);
        expect(letters.size).toBe(7);
        expect(s.allLetterCount).toBeGreaterThan(0);
        expect(s.answerCount).toBeGreaterThanOrEqual(minWords);
        expect(s.answerCount).toBeLessThanOrEqual(maxWords);
        for (const w of s.answers) {
          expect(w.includes(s.centre)).toBe(true);
          expect([...w].every((ch) => letters.has(ch))).toBe(true);
        }
      }
    }
    expect(start('same')).toEqual(start('same'));
    expect(letterHiveBuild('x', 'hard')).toEqual(letterHiveBuild('x', 'hard'));
  });

  it('scores 1 for four letters, a point a letter after that, and 7 more for all seven letters', () => {
    const letters = new Set('painter');
    expect(letterHiveWordPoints('pain', letters)).toBe(1);
    expect(letterHiveWordPoints('paint', letters)).toBe(5);
    expect(letterHiveUsesAll('painter', letters)).toBe(true);
    expect(letterHiveWordPoints('painter', letters)).toBe(14);
    expect(letterHiveWordPoints('pie', letters)).toBe(0);
  });

  it('climbs the ranks by share of the hive’s points', () => {
    expect(letterHiveRank(0, 100)).toBe('starter');
    expect(letterHiveRank(5, 100)).toBe('forager');
    expect(letterHiveRank(50, 100)).toBe('hiveStar');
    expect(letterHiveRank(100, 100)).toBe('fullHive');
  });
});

describe('letter hive: play', () => {
  it('parses words and Finish, and rejects anything else', () => {
    expect(rules.parseAction('WORD', { word: ' Paint ' })).toEqual({ type: 'WORD', payload: { word: 'paint' } });
    expect(rules.parseAction('WORD', { word: 'pa1nt' })).toBeNull();
    expect(rules.parseAction('WORD', {})).toBeNull();
    expect(rules.parseAction('FINISH', {})).toEqual({ type: 'FINISH', payload: {} });
    expect(rules.parseAction('SHUFFLE', {})).toBeNull();
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
    expect(rules.parseConfig({})).toEqual({ level: 'medium', rareWords: true });
  });

  it('scores words that fit and turns the rest away with a reason', () => {
    let s = painter();
    s = word(s, 'paint');
    expect(s.points).toBe(5);
    expect(s.found).toEqual(['paint']);
    expect(s.last).toEqual({ word: 'paint', points: 5, allLetters: false, rare: false });
    const reasons: [string, string][] = [
      ['pat', 'too_short'],
      ['plant', 'bad_letter'],
      ['pain', 'no_centre'],
      ['paint', 'already_found'],
      ['tpaine', 'not_a_word'],
    ];
    for (const [w, why] of reasons) {
      const next = word(s, w);
      expect(next.last, w).toEqual({ word: w, rejected: why });
      expect(next.points).toBe(s.points);
      expect(next.moves).toBe(s.moves + 1);
    }
    const all = word(s, 'painter');
    expect(all.points).toBe(5 + 14);
    expect(all.allLetterWords).toBe(1);
  });

  it('finishing ends the game: a win only once the level’s goal rank is reached', () => {
    const s = painter({ level: 'easy' });
    const quit = act(word(s, 'paint'), 'FINISH');
    expect(quit.over).toBe(true);
    expect(quit.outcome).toBe('loss');
    let good = s;
    for (const w of s.answers) {
      if (letterHiveGoalReached(good)) break;
      good = word(good, w);
    }
    const won = act(good, 'FINISH');
    expect(won.outcome).toBe('win');
    expect(rules.score(won)).toBeGreaterThan(rules.score(quit));
    expect(word(won, 'paint')).toBe(won);
    expect(rules.result(won)).toMatchObject({ outcome: 'win', level: 'easy' });
    expect(rules.progress(won)).toBe(1);
  });

  it('finding every listed word ends the game in the top rank', () => {
    let s = painter();
    for (const w of s.answers) s = word(s, w);
    expect(s.over).toBe(true);
    expect(s.outcome).toBe('win');
    expect(rules.result(s).rank).toBe('fullHive');
  });

  it('replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard' });
    const s0 = runtime.getSnapshot().state as LetterHiveState;
    for (const w of [...s0.answers.slice(0, 4), 'zzzz']) {
      clock.wait(1500);
      runtime.dispatch('WORD', { word: w });
    }
    clock.wait(1500);
    runtime.dispatch('FINISH', {});
    expectReplayMatches(runtime, 'replay', config);
  });
});

describe('letter hive: switches, daily and view', () => {
  it('rare words score only with the switch on', () => {
    // "tarn" is a real word that is not on the hive's list.
    expect(LETTER_HIVE_WORDS).not.toContain('tarn');
    expect(isDictionaryWord('tarn')).toBe(true);
    const on = word(painter(), 'tarn');
    expect(on.last).toEqual({ word: 'tarn', points: 1, allLetters: false, rare: true });
    const off = word(painter({ rareWords: false }), 'tarn');
    expect(off.last).toEqual({ word: 'tarn', rejected: 'not_a_word' });
    expect(off.points).toBe(0);
  });

  it('has daily settings for every level', () => {
    expect(rules.dailyConfigs!.map((c) => c.level)).toEqual(expect.arrayContaining(['easy', 'medium', 'hard']));
    expect(rules.parseConfig(dailyConfigFor(rules, '2026-12-15'))).toBeTruthy();
  });

  it('hides the word list and seed until the game is over, but not its size', () => {
    const s = start('v');
    const v = rules.view!(s);
    expect(v.answers).toEqual([]);
    expect(v.seed).toBe('');
    expect(v.answerCount).toBe(s.answers.length);
    expect(v.total).toBe(s.total);
    expect(rules.view!(act(s, 'FINISH')).answers).toEqual(s.answers);
    expect(rules.soloRanked).toBe(false);
  });
});
