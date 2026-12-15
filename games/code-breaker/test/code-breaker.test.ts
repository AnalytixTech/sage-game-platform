import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createRng } from '@sagegames/engine';
import {
  CODE_BREAKER_LEVELS,
  codeBreakerCandidates,
  codeBreakerCode,
  codeBreakerMarks,
  codeBreakerRules as rules,
  CodeBreakerState,
} from '@sagegames/game-code-breaker';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const guess = (s: CodeBreakerState, pegs: number[]) => rules.reduce(s, { type: 'GUESS', payload: { pegs } }, 0);

/** A plain solver: always guess one of the codes the marks still allow, picked at random. */
function solve(s: CodeBreakerState, seed = 'solver'): CodeBreakerState {
  const rng = createRng(seed);
  while (!s.over) {
    const options = codeBreakerCandidates(s.length, s.colours, s.repeats, s.guesses);
    expect(options).toContainEqual(s.code);
    s = guess(s, options[rng.int(options.length)]);
  }
  return s;
}

describe('code breaker: marks', () => {
  it('counts spot-on and close gems, each code gem once', () => {
    expect(codeBreakerMarks([0, 1, 2, 3], [0, 1, 2, 3])).toEqual([4, 0]);
    expect(codeBreakerMarks([0, 1, 2, 3], [3, 2, 1, 0])).toEqual([0, 4]);
    expect(codeBreakerMarks([0, 0, 1, 1], [0, 1, 0, 2])).toEqual([1, 2]);
    expect(codeBreakerMarks([0, 1, 2, 3], [0, 0, 0, 0])).toEqual([1, 0]);
    expect(codeBreakerMarks([5, 5, 5, 4], [4, 4, 5, 5])).toEqual([1, 2]);
  });

  it('property: marks never exceed the code length and are symmetric', () => {
    fc.assert(
      fc.property(fc.array(fc.nat(7), { minLength: 5, maxLength: 5 }), fc.array(fc.nat(7), { minLength: 5, maxLength: 5 }), (a, b) => {
        const [e, n] = codeBreakerMarks(a, b);
        expect(e + n).toBeLessThanOrEqual(5);
        expect(codeBreakerMarks(b, a)).toEqual([e, n]);
      })
    );
  });
});

describe('code breaker: game', () => {
  it('sets up each level and parses input', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', repeats: true });
    expect(() => rules.parseConfig({ level: 'x' })).toThrow();
    const hard = rules.init('h', rules.parseConfig({ level: 'hard' }));
    expect([hard.length, hard.colours, hard.maxGuesses]).toEqual([5, 8, 10]);
    expect(hard.code).toHaveLength(5);
    const easy = rules.init('e', rules.parseConfig({ level: 'easy' }));
    expect(easy.code.every((p) => p < 6)).toBe(true);
    expect(rules.parseAction('GUESS', { pegs: [0, 1, 2, 3] })).toEqual({ type: 'GUESS', payload: { pegs: [0, 1, 2, 3] } });
    expect(rules.parseAction('GUESS', { pegs: [0, 9] })).toBeNull();
    expect(rules.parseAction('GUESS', { pegs: [] })).toBeNull();
    expect(rules.parseAction('MOVE', { pegs: [0] })).toBeNull();
  });

  it('ignores a guess of the wrong length or with colours out of play', () => {
    const s = rules.init('w', rules.parseConfig({ level: 'easy' }));
    expect(guess(s, [0, 1, 2])).toBe(s);
    expect(guess(s, [0, 1, 2, 7])).toBe(s);
  });

  it('marks a guess, wins on the code and scores the guesses left', () => {
    const s = rules.init('win', rules.parseConfig({ level: 'medium' }));
    const wrong = s.code.map((p) => (p + 1) % 8);
    const one = guess(s, wrong);
    expect(one.guesses[0].exact).toBe(0);
    expect(one.over).toBe(false);
    expect(rules.score(one)).toBe(0);
    const won = guess(one, s.code);
    expect(won.won).toBe(true);
    expect(won.over).toBe(true);
    expect(rules.score(won)).toBe(Math.round((600 + 80 * 8) * 1.5));
    expect(guess(won, s.code)).toBe(won);
    expect(rules.result(won)).toEqual({ won: true, guesses: 2, level: 'medium', repeats: true });
    expect(rules.achievements!.filter((a) => a.earned(rules.result(won), rules.score(won))).map((a) => a.id)).toEqual(['code_breaker_cracked', 'code_breaker_quick']);
  });

  it('ends after the last guess with some credit for the best one', () => {
    let s = rules.init('lose', rules.parseConfig({ level: 'easy' }));
    const near = [...s.code.slice(1), s.code[0]];
    const miss = near.join() === s.code.join() ? s.code.map((p) => (p + 1) % 6) : near;
    for (let i = 0; i < 10; i++) s = guess(s, miss);
    expect(s.over).toBe(true);
    expect(s.won).toBe(false);
    const best = s.guesses[0].exact * 2 + s.guesses[0].near;
    expect(rules.score(s)).toBe(best * 10);
  });

  it('every level’s codes can be broken within its guesses', () => {
    for (const level of ['easy', 'medium', 'hard'] as const)
      for (const repeats of [true, false])
        for (let seed = 0; seed < 8; seed++) {
          const s = solve(rules.init(`solve-${seed}`, rules.parseConfig({ level, repeats })), `solver-${seed}`);
          expect(s.won).toBe(true);
          expect(s.guesses.length).toBeLessThanOrEqual(CODE_BREAKER_LEVELS[level].guesses);
        }
  });

  it('with repeated colours off, the code has no colour twice', () => {
    for (let seed = 0; seed < 30; seed++) {
      const code = codeBreakerCode(`r${seed}`, 5, 8, false);
      expect(new Set(code).size).toBe(5);
    }
    // With repeats on, some code of four from six repeats a colour.
    expect(Array.from({ length: 30 }, (_, seed) => codeBreakerCode(`r${seed}`, 4, 6, true)).some((c) => new Set(c).size < 4)).toBe(true);
    expect(codeBreakerCandidates(4, 6, false, []).length).toBe(6 * 5 * 4 * 3);
    expect(codeBreakerCandidates(4, 6, true, []).length).toBe(6 ** 4);
  });

  it('hides the code and seed until the game is over', () => {
    const s = rules.init('view', rules.parseConfig({}));
    const v = rules.view!(s);
    expect(v.code).toEqual([]);
    expect(v.seed).toBe('');
    expect(JSON.stringify(v)).not.toContain(JSON.stringify(s.code));
    expect(rules.soloRanked).toBe(false);
    const done = solve(s);
    expect(rules.view!(done).code).toEqual(done.code);
  });

  it('is deterministic and replays identically', () => {
    expect(rules.init('same', rules.parseConfig({}))).toEqual(rules.init('same', rules.parseConfig({})));
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard' });
    for (let k = 0; k < 6; k++) {
      clock.wait(2000);
      runtime.dispatch('GUESS', { pegs: [k % 8, (k + 1) % 8, (k + 2) % 8, (k + 3) % 8, k % 8] });
    }
    expectReplayMatches(runtime, 'replay', config);
  });
});
