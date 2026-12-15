import { beforeAll, describe, expect, it } from 'vitest';
import { createRng, dailyConfigFor } from '@sagegames/engine';
import { isDictionaryWord, preloadDictionary } from '@sagegames/game-word-rush';
import {
  UNSCRAMBLE_LEVELS,
  UNSCRAMBLE_ROUNDS,
  UNSCRAMBLE_WORDS,
  unscrambleHintCost,
  unscrambleHintsLeft,
  unscrambleJumble,
  unscramblePoints,
  unscramblePool,
  unscrambleRules as rules,
  UnscrambleState,
} from '@sagegames/game-unscramble';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

beforeAll(() => preloadDictionary());

const start = (seed = 'u1', config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
/** A game whose first word is `word`, jumbled as `jumble`. */
const withWord = (word: string, jumble: string, config: Record<string, unknown> = {}): UnscrambleState => {
  const s = start('fixed', config);
  return { ...s, words: [word, ...s.words.slice(1)], scrambles: [jumble, ...s.scrambles.slice(1)] };
};
const act = (s: UnscrambleState, type: string, payload: unknown = {}, t = 0) => {
  const a = rules.parseAction(type, payload);
  return a ? rules.reduce(s, a, t) : s;
};

describe('unscramble: words and deals', () => {
  it('has hundreds of distinct real words of each length', () => {
    for (const [n, list] of Object.entries(UNSCRAMBLE_WORDS)) {
      expect(list.length, n).toBeGreaterThan(100);
      expect(new Set(list).size).toBe(list.length);
      for (const w of list) {
        expect(w.length).toBe(Number(n));
        expect(isDictionaryWord(w), w).toBe(true);
      }
    }
  });

  it('deals eight different words of the level’s lengths, each jumbled out of order', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (let i = 0; i < 10; i++) {
        const s = start(`d-${level}-${i}`, { level });
        expect(s.words).toHaveLength(UNSCRAMBLE_ROUNDS);
        expect(new Set(s.words).size).toBe(UNSCRAMBLE_ROUNDS);
        expect(s.roundMs).toBe(UNSCRAMBLE_LEVELS[level].seconds * 1000);
        s.words.forEach((w, k) => {
          expect(UNSCRAMBLE_LEVELS[level].lengths).toContain(w.length);
          expect(unscramblePool(level)).toContain(w);
          expect(s.scrambles[k]).not.toBe(w);
          expect(s.scrambles[k].split('').sort().join('')).toBe(w.split('').sort().join(''));
        });
      }
    }
    expect(start('same')).toEqual(start('same'));
    expect(unscrambleJumble('ab', createRng('x'))).toBe('ba');
  });
});

describe('unscramble: play', () => {
  it('parses guesses, hints and skips, and rejects anything else', () => {
    expect(rules.parseAction('GUESS', { word: ' Stone ' })).toEqual({ type: 'GUESS', payload: { word: 'stone' } });
    expect(rules.parseAction('GUESS', { word: 'st0ne' })).toBeNull();
    expect(rules.parseAction('HINT', {})).toEqual({ type: 'HINT', payload: {} });
    expect(rules.parseAction('SKIP', {})).toEqual({ type: 'SKIP', payload: {} });
    expect(rules.parseAction('PASS', {})).toBeNull();
    expect(rules.parseConfig({})).toEqual({ level: 'medium', anyWord: false, hints: true });
    expect(() => rules.parseConfig({ anyWord: 1 })).toThrow();
  });

  it('a solved word scores letters plus seconds left, and the next round starts', () => {
    const s = withWord('stone', 'otsen');
    const next = act(s, 'GUESS', { word: 'stone' }, 10_000);
    expect(next.round).toBe(1);
    expect(next.roundStartMs).toBe(10_000);
    expect(next.results[0]).toMatchObject({ word: 'stone', solved: true, end: 'solved', hints: 0, ms: 10_000 });
    expect(next.points).toBe(50 + 30 * 2);
    expect(next.points).toBe(unscramblePoints(5, 0, 30_000));
    expect(next.last).toEqual({ kind: 'solved', word: 'stone', points: 110 });
  });

  it('turns away wrong letters, non-words and other words, with a reason', () => {
    const s = withWord('stone', 'otsen');
    expect(act(s, 'GUESS', { word: 'stern' }).last).toEqual({ kind: 'rejected', word: 'stern', why: 'letters' });
    expect(act(s, 'GUESS', { word: 'nesto' }).last).toEqual({ kind: 'rejected', word: 'nesto', why: 'not_a_word' });
    const other = act(s, 'GUESS', { word: 'notes' });
    expect(other.last).toEqual({ kind: 'rejected', word: 'notes', why: 'other_word' });
    expect(other.round).toBe(0);
    expect(other.moves).toBe(1);
  });

  it('a hint places the next letter and costs a quarter of the letter points', () => {
    const s = withWord('stone', 'otsen');
    const h1 = act(s, 'HINT');
    expect(h1.revealed).toBe('s');
    expect(h1.last).toEqual({ kind: 'hint', letter: 's', cost: unscrambleHintCost(5) });
    const h2 = act(h1, 'HINT');
    expect(h2.revealed).toBe('st');
    const solved = act(h2, 'GUESS', { word: 'stone' }, 5000);
    expect(solved.results[0].hints).toBe(2);
    expect(solved.points).toBe(50 - 2 * unscrambleHintCost(5) + 35 * 2);
    // Every letter but the last may be given.
    let all = s;
    for (let i = 0; i < 10; i++) all = act(all, 'HINT');
    expect(all.revealed).toBe('ston');
    expect(unscrambleHintsLeft(all)).toBe(0);
  });

  it('skipping or running out of time scores nothing; time can run out over several rounds', () => {
    const s = withWord('stone', 'otsen');
    const skipped = act(s, 'SKIP', {}, 3000);
    expect(skipped.results[0]).toMatchObject({ solved: false, end: 'skipped', points: 0 });
    expect(skipped.roundStartMs).toBe(3000);
    const late = rules.advance(s, s.roundMs * 2 + 500);
    expect(late.round).toBe(2);
    expect(late.results.map((r) => r.end)).toEqual(['time', 'time']);
    expect(late.roundStartMs).toBe(s.roundMs * 2);
    // Advancing in steps gives the same as one jump.
    expect(rules.advance(rules.advance(s, s.roundMs - 1), s.roundMs * 2 + 500)).toEqual(late);
    // A guess after time ran out lands in the next round.
    const tooLate = act(s, 'GUESS', { word: 'stone' }, s.roundMs + 10);
    expect(tooLate.results[0].end).toBe('time');
    expect(tooLate.round).toBe(1);
  });

  it('the game ends after eight rounds', () => {
    let s = start('end', { level: 'easy' });
    for (let i = 0; i < UNSCRAMBLE_ROUNDS; i++) s = act(s, 'GUESS', { word: s.words[s.round] }, (i + 1) * 1000);
    expect(s.over).toBe(true);
    expect(s.round).toBe(UNSCRAMBLE_ROUNDS);
    expect(rules.result(s)).toMatchObject({ solved: 8, rounds: 8, hints: 0, level: 'easy' });
    expect(rules.score(s)).toBe(s.points);
    expect(act(s, 'SKIP')).toBe(s);
    expect(rules.progress(s)).toBe(1);
    const hard = start('end', { level: 'hard' });
    expect(rules.score({ ...hard, points: 100 })).toBe(150);
  });

  it('replays identically on the server, timeouts included', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'medium' });
    const first = runtime.getSnapshot().state as UnscrambleState;
    clock.wait(3000);
    runtime.dispatch('HINT', {});
    clock.wait(2000);
    runtime.dispatch('GUESS', { word: first.words[0] });
    clock.wait(45_000);
    runtime.tick();
    clock.wait(1000);
    runtime.dispatch('SKIP', {});
    expectReplayMatches(runtime, 'replay', config);
  });
});

describe('unscramble: switches, daily and view', () => {
  it('with any valid word on, another real word from the same letters solves the round', () => {
    const on = act(withWord('stone', 'otsen', { anyWord: true }), 'GUESS', { word: 'notes' });
    expect(on.results[0]).toMatchObject({ word: 'notes', solved: true });
    const off = act(withWord('stone', 'otsen'), 'GUESS', { word: 'notes' });
    expect(off.results).toHaveLength(0);
    // A hint fixes the start: the other word must keep it.
    const hinted = act(withWord('stone', 'otsen', { anyWord: true }), 'HINT');
    expect(act(hinted, 'GUESS', { word: 'notes' }).last).toMatchObject({ why: 'other_word' });
  });

  it('with hints off, asking for one does nothing', () => {
    const s = withWord('stone', 'otsen', { hints: false });
    expect(unscrambleHintsLeft(s)).toBe(0);
    expect(act(s, 'HINT')).toBe(s);
  });

  it('has daily settings for every level', () => {
    expect(rules.dailyConfigs!.map((c) => c.level)).toEqual(expect.arrayContaining(['easy', 'medium', 'hard']));
    expect(rules.parseConfig(dailyConfigFor(rules, '2026-12-15'))).toBeTruthy();
  });

  it('hides this word and the ones to come, but not the jumbles or past words', () => {
    const s = act(start('v'), 'SKIP', {}, 1000);
    const v = rules.view!(s);
    expect(v.seed).toBe('');
    expect(v.words[0]).toBe(s.words[0]);
    expect(v.words.slice(1).every((w) => w === '')).toBe(true);
    expect(v.scrambles).toEqual(s.scrambles);
    expect(rules.soloRanked).toBe(false);
  });
});
