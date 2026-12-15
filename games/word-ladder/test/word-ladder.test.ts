import { describe, expect, it } from 'vitest';
import { isDictionaryWord } from '@sagegames/game-word-rush';
import {
  isOneStep,
  joinsWithin,
  LADDER_WORDS,
  ladderNeighbours,
  WORD_LADDER_LEVELS,
  wordLadderHint,
  wordLadderProblem,
  wordLadderRules as rules,
  WordLadderState,
} from '@sagegames/game-word-ladder';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const start = (seed = 'w1', config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
const act = (s: WordLadderState, type: string, payload: unknown = {}, t = 0) => {
  const a = rules.parseAction(type, payload);
  return a ? rules.reduce(s, a, t) : s;
};
const step = (s: WordLadderState, word: string, t = 0) => act(s, 'STEP', { word }, t);
/** A puzzle set up by the test. */
const fixed = (startWord: string, target: string, par: number, config: Record<string, unknown> = {}): WordLadderState => ({ ...start('fixed', { level: 'easy', ...config }), start: startWord, target, par, ladder: [startWord], solution: [] });

describe('word ladder: words and steps', () => {
  it('has hundreds of everyday dictionary words', () => {
    expect(LADDER_WORDS.length).toBeGreaterThan(1500);
    for (const w of LADDER_WORDS) {
      expect(w).toMatch(/^[a-z]{3,6}$/);
      expect(isDictionaryWord(w), w).toBe(true);
    }
    for (const length of [3, 4, 5]) expect(LADDER_WORDS.filter((w) => w.length === length).length).toBeGreaterThan(250);
  });

  it('knows one step: a letter changed, or with the switch a letter added or removed', () => {
    expect(isOneStep('cold', 'cord', false)).toBe(true);
    expect(isOneStep('cold', 'card', false)).toBe(false);
    expect(isOneStep('cold', 'cold', false)).toBe(false);
    expect(isOneStep('cord', 'chord', false)).toBe(false);
    expect(isOneStep('cord', 'chord', true)).toBe(true);
    expect(isOneStep('chord', 'cord', true)).toBe(true);
    expect(isOneStep('cord', 'cords', true)).toBe(true);
    expect(isOneStep('cord', 'acorns', true)).toBe(false);
    expect(ladderNeighbours('cat', false, (w) => ['cot', 'bat', 'cast'].includes(w)).sort()).toEqual(['bat', 'cot']);
    expect(ladderNeighbours('cat', true, (w) => ['cot', 'bat', 'cast', 'at'].includes(w)).sort()).toEqual(['bat', 'cast', 'cot']);
  });
});

describe('word ladder: puzzles', () => {
  it('makes puzzles of the level’s length with a known fewest-steps ladder', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const { length, minPar, maxPar } = WORD_LADDER_LEVELS[level];
      for (let i = 0; i < 12; i++) {
        const s = start(`p-${level}-${i}`, { level });
        expect(s.start.length).toBe(length);
        expect(s.target.length).toBe(length);
        expect(s.par).toBeGreaterThanOrEqual(minPar);
        expect(s.par).toBeLessThanOrEqual(maxPar);
        // The stored ladder is real and par long.
        expect(s.solution[0]).toBe(s.start);
        expect(s.solution[s.solution.length - 1]).toBe(s.target);
        expect(s.solution.length - 1).toBe(s.par);
        for (let k = 1; k < s.solution.length; k++) {
          expect(isOneStep(s.solution[k - 1], s.solution[k], false)).toBe(true);
          expect(isDictionaryWord(s.solution[k])).toBe(true);
        }
        // And nothing through the whole dictionary is shorter.
        expect(joinsWithin(s.start, s.target, s.par - 1, false, 200000)).toBe(false);
      }
      expect(start('same', { level })).toEqual(start('same', { level }));
    }
  });

  it('makes puzzles quickly', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (const addRemove of [false, true]) {
        // Warm up first (the word lists are built on first use); the bound leaves room for a busy test run.
        start('warm', { level, addRemove });
        const t0 = performance.now();
        for (let i = 0; i < 8; i++) start(`t-${i}`, { level, addRemove });
        expect((performance.now() - t0) / 8).toBeLessThan(400);
      }
    }
  });

  it('with adding and removing on, ladders may change length', () => {
    let lengthChange = false;
    for (let i = 0; i < 30; i++) {
      const s = start(`ar-${i}`, { level: 'medium', addRemove: true });
      for (let k = 1; k < s.solution.length; k++) expect(isOneStep(s.solution[k - 1], s.solution[k], true)).toBe(true);
      if (s.solution.some((w) => w.length !== s.start.length)) lengthChange = true;
      expect(joinsWithin(s.start, s.target, s.par - 1, true, 200000)).toBe(false);
    }
    expect(lengthChange).toBe(true);
  });
});

describe('word ladder: playing', () => {
  it('parses actions and rejects bad ones', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', addRemove: false });
    expect(() => rules.parseConfig({ addRemove: 'yes' })).toThrow();
    expect(rules.parseAction('STEP', { word: ' Cord ' })).toEqual({ type: 'STEP', payload: { word: 'cord' } });
    expect(rules.parseAction('STEP', { word: 'co rd' })).toBeNull();
    expect(rules.parseAction('STEP', 'cord')).toBeNull();
    expect(rules.parseAction('UNDO', undefined)).toEqual({ type: 'UNDO', payload: {} });
    expect(rules.parseAction('HINT', 3)).toBeNull();
    expect(rules.parseAction('JUMP', {})).toBeNull();
  });

  it('climbs one letter at a time through real words, never twice, and wins at the target', () => {
    const { runtime, clock, config } = startGame(rules, 'climb', { level: 'easy' });
    let s = runtime.getSnapshot().state;
    const real = { ...fixed('cat', 'dog', 3) };
    // Illegal steps change nothing.
    expect(step(real, 'cog')).toBe(real);
    expect(step(real, 'cxt')).toBe(real);
    expect(step(real, 'cat')).toBe(real);
    let t = step(real, 'cot');
    expect(t.ladder).toEqual(['cat', 'cot']);
    expect(wordLadderProblem(t, 'cat')).toBe('repeat');
    expect(wordLadderProblem(t, 'cab')).toBe('notOneStep');
    expect(wordLadderProblem(t, 'coat')).toBe('notOneStep');
    expect(wordLadderProblem(t, 'cqt')).toBe('notWord');
    expect(wordLadderProblem(t, 'qot')).toBe('notWord');
    t = step(t, 'dot');
    t = step(t, 'dog', 9000);
    expect(t.over).toBe(true);
    expect(t.solvedAtMs).toBe(9000);
    expect(rules.score(t)).toBe(300 + 200);
    const result = rules.result(t);
    expect(rules.achievements!.filter((a) => a.earned(result, 500)).map((a) => a.id)).toEqual(['word_ladder_par']);
    expect(step(t, 'dig')).toBe(t);
    // The real game through the runtime: follow the stored shortest ladder.
    for (const word of s.solution.slice(1)) {
      clock.wait(2000);
      runtime.dispatch('STEP', { word });
    }
    s = runtime.getSnapshot().state;
    expect(s.over).toBe(true);
    expect(runtime.getSnapshot().score).toBe(500);
    expectReplayMatches(runtime, 'climb', config);
  });

  it('costs points for steps over par and for hints; undo takes a rung back', () => {
    let s = fixed('cat', 'dog', 3);
    s = step(s, 'cot');
    s = step(s, 'cog');
    s = act(s, 'UNDO');
    expect(s.ladder).toEqual(['cat', 'cot']);
    expect(s.undos).toBe(1);
    expect(act(fixed('cat', 'dog', 3), 'UNDO').moves).toBe(0);
    s = step(s, 'cog');
    s = step(s, 'dog');
    expect(s.over).toBe(true);
    expect(s.ladder.length - 1).toBe(3);
    expect(rules.score(s)).toBe(500);
    let long = fixed('cat', 'dog', 3);
    for (const w of ['bat', 'bag', 'bog', 'dog']) long = step(long, w);
    expect(long.over).toBe(true);
    expect(rules.score(long)).toBe(300 - 40);
  });

  it('hints the next rung of a shortest ladder, and backs out of dead ends', () => {
    let s = start('hint', { level: 'medium' });
    const hinted = act(s, 'HINT');
    expect(hinted.hints).toBe(1);
    expect(hinted.ladder).toHaveLength(2);
    expect(isOneStep(s.start, hinted.ladder[1], false)).toBe(true);
    // Hints all the way reach the target in par steps.
    for (let i = 0; i < s.par; i++) s = act(s, 'HINT');
    expect(s.over).toBe(true);
    expect(s.ladder.length - 1).toBe(s.par);
    expect(rules.score(s)).toBe(Math.max(50, 500 + 200 - 100 * s.par));
    // From a word with no way on (every neighbour already used), the hint takes it back.
    const stuck: WordLadderState = { ...fixed('cat', 'dog', 3), ladder: ['cat', 'qxqx'] };
    expect(wordLadderHint(stuck)).toBeNull();
    const back = act(stuck, 'HINT');
    expect(back.ladder).toEqual(['cat']);
    expect(back.last).toEqual({ kind: 'back', word: 'qxqx' });
  });

  it('with the switch on, takes rungs that add or remove a letter', () => {
    const off = fixed('cord', 'chord', 1);
    expect(step(off, 'chord')).toBe(off);
    const on = fixed('cord', 'chord', 1, { addRemove: true });
    expect(step(on, 'chord').over).toBe(true);
    expect(step(fixed('cold', 'old', 1, { addRemove: true }), 'old').over).toBe(true);
  });

  it('hides the shortest ladder and the seed', () => {
    const s = start('view');
    const v = rules.view!(s);
    expect(v.solution).toEqual([]);
    expect(v.seed).toBe('');
    expect(v.start).toBe(s.start);
    expect(v.target).toBe(s.target);
    expect(v.par).toBe(s.par);
    expect(rules.soloRanked).toBe(false);
    expect(rules.dailyConfigs!.length).toBeGreaterThan(2);
  });
});
