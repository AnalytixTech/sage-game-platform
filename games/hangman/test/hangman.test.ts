import { describe, expect, it } from 'vitest';
import { versusInit, versusMove, versusView, versusWatchView, VersusMatch } from '@sagegames/engine';
import { isDictionaryWord } from '@sagegames/game-word-rush';
import {
  compareHangmanRounds,
  flipHangman,
  HANGMAN_LEVELS,
  HANGMAN_WORDS,
  hangmanPool,
  hangmanRules as rules,
  hangmanShown,
  HangmanState,
} from '@sagegames/game-hangman';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const start = (seed = 'h1', config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
const act = (s: HangmanState, type: string, payload: unknown) => {
  const a = rules.parseAction(type, payload);
  return a ? rules.reduce(s, a, 0) : s;
};
const guess = (s: HangmanState, letter: string) => act(s, 'GUESS', { letter });
/** A state with a word chosen by the test. */
const withWord = (answer: string, config: Record<string, unknown> = {}): HangmanState => ({ ...start('fixed', config), answer, category: 'animals' });
const wrongLetters = (word: string) => 'abcdefghijklmnopqrstuvwxyz'.split('').filter((l) => !word.includes(l));

describe('hangman: setup', () => {
  it('defaults to medium with the category shown and the ends hidden', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', showCategory: true, revealEnds: false, twoPlayer: false });
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
    expect(() => rules.parseConfig({ showCategory: 'yes' })).toThrow();
  });

  it('picks a word of the level’s length, with the level’s misses, the same way for the same seed', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (let i = 0; i < 40; i++) {
        const s = start(`seed-${i}`, { level });
        expect(s.answer.length).toBeGreaterThanOrEqual(HANGMAN_LEVELS[level].min);
        expect(s.answer.length).toBeLessThanOrEqual(HANGMAN_LEVELS[level].max);
        expect(s.maxMisses).toBe(HANGMAN_LEVELS[level].misses);
        expect(HANGMAN_WORDS.find(([w]) => w === s.answer)?.[1]).toBe(s.category);
      }
      expect(start('same', { level })).toEqual(start('same', { level }));
    }
    expect(HANGMAN_LEVELS.easy.misses).toBeGreaterThan(HANGMAN_LEVELS.medium.misses);
    expect(HANGMAN_LEVELS.medium.misses).toBeGreaterThan(HANGMAN_LEVELS.hard.misses);
  });

  it('has hundreds of family-friendly real words, enough at every level', () => {
    expect(HANGMAN_WORDS.length).toBeGreaterThan(300);
    expect(new Set(HANGMAN_WORDS.map(([w]) => w)).size).toBe(HANGMAN_WORDS.length);
    for (const [w] of HANGMAN_WORDS) {
      expect(w).toMatch(/^[a-z]+$/);
      if (w.length <= 8) expect(isDictionaryWord(w), w).toBe(true);
    }
    for (const level of ['easy', 'medium', 'hard'] as const) expect(hangmanPool(level).length).toBeGreaterThan(100);
  });

  it('parses guesses and rejects anything else', () => {
    expect(rules.parseAction('GUESS', { letter: 'E' })).toEqual({ type: 'GUESS', payload: { letter: 'e' } });
    expect(rules.parseAction('GUESS', { letter: 'ab' })).toBeNull();
    expect(rules.parseAction('GUESS', { letter: '1' })).toBeNull();
    expect(rules.parseAction('GUESS', 'e')).toBeNull();
    expect(rules.parseAction('SOLVE', { word: ' Otter ' })).toEqual({ type: 'SOLVE', payload: { word: 'otter' } });
    expect(rules.parseAction('SOLVE', { word: 'ot ter' })).toBeNull();
    expect(rules.parseAction('JUMP', {})).toBeNull();
  });
});

describe('hangman: playing', () => {
  it('fills every blank with a right letter and counts a wrong one as a miss', () => {
    let s = withWord('otter');
    s = guess(s, 't');
    expect(hangmanShown(s)).toEqual([null, 't', 't', null, null]);
    expect(s.last).toEqual({ kind: 'hit', letter: 't', count: 2 });
    expect(s.misses).toBe(0);
    s = guess(s, 'z');
    expect(s.misses).toBe(1);
    expect(s.last).toEqual({ kind: 'miss', letter: 'z' });
    expect(s.moves).toBe(2);
  });

  it('ignores a letter already tried, and any move once the word is over', () => {
    let s = guess(withWord('otter'), 'z');
    expect(guess(s, 'z')).toBe(s);
    for (const l of 'oter') s = guess(s, l);
    expect(s.over).toBe(true);
    expect(s.outcome).toBe('win');
    expect(guess(s, 'q')).toBe(s);
  });

  it('is lost when the misses run out, and the whole word then shows', () => {
    let s = withWord('otter', { level: 'hard' });
    for (const l of wrongLetters('otter').slice(0, 5)) s = guess(s, l);
    expect(s.over).toBe(true);
    expect(s.outcome).toBe('loss');
    expect(hangmanShown(s).join('')).toBe('otter');
    expect(rules.score(s)).toBe(0);
  });

  it('guesses the whole word: right wins at once, wrong costs a miss, a wrong length is refused', () => {
    const s = withWord('otter');
    expect(act(s, 'SOLVE', { word: 'ottter' })).toBe(s);
    const wrong = act(s, 'SOLVE', { word: 'other' });
    expect(wrong.misses).toBe(1);
    expect(act(wrong, 'SOLVE', { word: 'other' })).toBe(wrong);
    const right = act(wrong, 'SOLVE', { word: 'otter' });
    expect(right.outcome).toBe('win');
    expect(right.bigGuess).toBe(true);
    expect(rules.achievements!.find((a) => a.id === 'hangman_bold')!.earned(rules.result(right), rules.score(right))).toBe(true);
  });

  it('scores more for fewer misses and on harder levels', () => {
    const solve = (level: string, misses: number) => {
      let s = withWord('otter', { level });
      for (const l of wrongLetters('otter').slice(0, misses)) s = guess(s, l);
      for (const l of 'oter') s = guess(s, l);
      return rules.score(s);
    };
    expect(solve('easy', 0)).toBeGreaterThan(solve('easy', 2));
    expect(solve('hard', 0)).toBeGreaterThan(solve('easy', 0));
    let s = withWord('otter');
    for (const l of 'oter') s = guess(s, l);
    const r = rules.result(s);
    expect(rules.achievements!.filter((a) => a.earned(r, rules.score(s))).map((a) => a.id)).toEqual(['hangman_bright']);
  });

  it('switch: the first and last letters can show from the start', () => {
    const plain = withWord('rabbit');
    const ends = withWord('rabbit', { revealEnds: true });
    expect(hangmanShown(plain)).toEqual([null, null, null, null, null, null]);
    expect(hangmanShown(ends)).toEqual(['r', null, null, null, null, 't']);
    // The other B's and the middle still need guessing.
    let s = ends;
    for (const l of 'abi') s = guess(s, l);
    expect(s.outcome).toBe('win');
  });

  it('switch: the category can be hidden', () => {
    expect(start('c', { showCategory: false }).showCategory).toBe(false);
    expect(start('c').showCategory).toBe(true);
  });

  it('hides the word and seed from what a player sees, until the word is over', () => {
    let s = withWord('otter');
    s = guess(s, 't');
    const v = rules.view!(s);
    expect(v.answer).toBe('?tt??');
    expect(v.seed).toBe('');
    expect(hangmanShown(v)).toEqual(hangmanShown(s));
    for (const l of 'oer') s = guess(s, l);
    expect(rules.view!(s).answer).toBe('otter');
    expect(rules.soloRanked).toBe(false);
  });

  it('replays to the same state on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'easy' });
    for (const l of 'etaoinsrhl') {
      clock.wait(800);
      runtime.dispatch('GUESS', { letter: l });
    }
    expectReplayMatches(runtime, 'replay', config);
  });
});

describe('hangman: two people', () => {
  const move = (m: VersusMatch, seat: 0 | 1, type: string, payload: unknown) => versusMove(rules, m, { seat, action: [type, payload] });
  const begin = () => versusInit(rules, 'vs', { ...rules.parseConfig({ level: 'medium' }), ...rules.versus!.config });

  it('each sets a real word for the other; fewer misses wins', () => {
    let m = begin();
    expect(m.turn).toBe(0);
    expect(move(m, 0, 'SET_WORD', { word: 'zzzq' })).toBeNull(); // not a word
    expect(move(m, 0, 'SET_WORD', { word: 'to' })).toBeNull(); // too short
    expect(move(m, 1, 'SET_WORD', { word: 'otter' })).toBeNull(); // not their turn
    expect(move(m, 0, 'GUESS', { letter: 'e' })).toBeNull(); // nothing to guess yet
    m = move(m, 0, 'SET_WORD', { word: 'otter' })!;
    expect(m.turn).toBe(1);
    // Seat 1 sees blanks; seat 0 sees its own word.
    expect((versusView(rules, m, 1) as HangmanState).answer).toBe('?????');
    expect((versusView(rules, m, 0) as HangmanState).answer).toBe('otter');
    expect((versusWatchView(rules, m) as HangmanState).answer).toBe('?????');
    // Seat 1 guesses with one miss; the turn stays with them, then they set a word.
    for (const l of 'zoter') {
      m = move(m, 1, 'GUESS', { letter: l })!;
      expect(m.turn).toBe(1);
    }
    expect(move(m, 0, 'SET_WORD', { word: 'cat' })).toBeNull();
    m = move(m, 1, 'SET_WORD', { word: 'rabbit' })!;
    expect(m.turn).toBe(0);
    expect((versusView(rules, m, 0) as HangmanState).answer).toBe('??????');
    // Seat 0 guesses with two misses: seat 1 wins.
    for (const l of 'qzrabit') m = move(m, 0, 'GUESS', { letter: l })!;
    expect(m.winner).toBe(1);
    expect((versusView(rules, m, 1) as HangmanState).outcome).toBe('win');
    expect(rules.score(versusView(rules, m, 1) as HangmanState)).toBeGreaterThan(rules.score(versusView(rules, m, 0) as HangmanState));
  });

  it('compares rounds: solved beats unsolved, then misses, then how much was found', () => {
    const r = (solved: boolean, misses: number, found = 5, length = 5) => ({ solved, misses, found, length });
    expect(compareHangmanRounds(r(true, 5), r(false, 0, 4))).toBe('win');
    expect(compareHangmanRounds(r(true, 2), r(true, 1))).toBe('loss');
    expect(compareHangmanRounds(r(true, 2), r(true, 2))).toBe('draw');
    expect(compareHangmanRounds(r(false, 6, 3), r(false, 6, 2))).toBe('win');
  });

  it('turning the game round twice gives it back unchanged', () => {
    let m = begin();
    m = move(m, 0, 'SET_WORD', { word: 'otter' })!;
    m = move(m, 1, 'GUESS', { letter: 't' })!;
    const s = m.s as HangmanState;
    expect(flipHangman(flipHangman(s))).toEqual(s);
    expect(flipHangman(s).versus!.setter).toBe('opp');
  });
});
