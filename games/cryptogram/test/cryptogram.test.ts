import { describe, expect, it } from 'vitest';
import { isDictionaryWord, preloadDictionary } from '@sagegames/game-word-rush';
import { createRng } from '@sagegames/engine';
import {
  CRYPTOGRAM_LEVELS,
  CRYPTOGRAM_PROVERBS,
  cryptogramAlphabet,
  cryptogramCodeLetters,
  cryptogramCounts,
  cryptogramOpen,
  cryptogramPool,
  cryptogramRules as rules,
  CryptogramState,
  encodeQuote,
} from '@sagegames/game-cryptogram';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const start = (seed = 'c1', config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
const act = (s: CryptogramState, type: string, payload: unknown = {}, t = 0) => {
  const a = rules.parseAction(type, payload);
  return a ? rules.reduce(s, a, t) : s;
};
const codeOf = (s: CryptogramState, plain: string) => s.key.indexOf(plain);
const letters = (text: string) => text.toLowerCase().replace(/[^a-z]/g, '');
/** Solve by setting every open code letter to its key letter. */
const solve = (s: CryptogramState, t = 1000) => {
  for (const c of cryptogramCodeLetters(s.code)) if (!s.locked[c]) s = act(s, 'SET', { code: c, letter: s.key[c] }, t);
  return s;
};

describe('cryptogram: proverbs and the code', () => {
  it('has well over a hundred clean proverbs made of dictionary words', () => {
    preloadDictionary();
    // The dictionary holds words of 3 to 8 letters and no place names.
    const names = new Set(['rome', 'april']);
    expect(CRYPTOGRAM_PROVERBS.length).toBeGreaterThan(100);
    expect(new Set(CRYPTOGRAM_PROVERBS).size).toBe(CRYPTOGRAM_PROVERBS.length);
    for (const p of CRYPTOGRAM_PROVERBS) {
      expect(p, p).toMatch(/^[A-Za-z][A-Za-z ,.;:!?'’-]*$/);
      for (const word of p.toLowerCase().split(/[^a-z']+/).filter(Boolean)) {
        const bare = word.replace(/'s$|’s$/, '').replace(/'/g, '');
        if (bare.length >= 3 && bare.length <= 8 && !names.has(bare)) expect(isDictionaryWord(bare), `${bare} in “${p}”`).toBe(true);
      }
    }
  });

  it('gives every level a good choice of proverbs', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const pool = cryptogramPool(level);
      expect(pool.length, level).toBeGreaterThan(25);
      for (const p of pool) expect(letters(p).length).toBeGreaterThanOrEqual(CRYPTOGRAM_LEVELS[level].minLetters);
    }
    for (const p of cryptogramPool('hard')) expect(letters(p).length).toBeLessThanOrEqual(42);
  });

  it('makes a secret alphabet where no letter stands for itself', () => {
    for (let i = 0; i < 200; i++) {
      const alphabet = cryptogramAlphabet(createRng(`a${i}`));
      expect(new Set(alphabet).size).toBe(26);
      alphabet.forEach((c, plain) => expect(c).not.toBe(plain));
    }
  });

  it('writes the proverb in code, keeping breaks or in blocks of five', () => {
    const shift = Array.from({ length: 26 }, (_, i) => (i + 1) % 26);
    expect(encodeQuote('Look before you leap.', shift, false)).toBe('MPPL CFGPSF ZPV MFBQ.');
    expect(encodeQuote('Look before you leap.', shift, true)).toBe('MPPLC FGPSF ZPVMF BQ');
    expect(cryptogramCounts('MPPL CFGPSF')[15]).toBe(3);
    expect(cryptogramCodeLetters('MPPL CF')).toEqual([12, 15, 11, 2, 5]);
  });
});

describe('cryptogram: puzzles', () => {
  it('reads its config, with both switches off by default', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', showCounts: false, hideSpaces: false });
    expect(rules.parseConfig({ level: 'hard', showCounts: true, hideSpaces: false })).toEqual({ level: 'hard', showCounts: true, hideSpaces: false });
    expect(() => rules.parseConfig({ hideSpaces: 'yes' })).toThrow();
    expect(rules.options!.map((o) => o.key)).toEqual(['level', 'showCounts', 'hideSpaces']);
    expect(rules.soloRanked).toBe(false);
  });

  it('decodes back to the proverb and gives the level’s letters', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (let i = 0; i < 30; i++) {
        const s = start(`${level}${i}`, { level });
        expect(CRYPTOGRAM_PROVERBS).toContain(s.quote);
        const decoded = s.code.replace(/[A-Z]/g, (ch) => s.key[ch.charCodeAt(0) - 65].toUpperCase());
        expect(decoded).toBe(s.quote.toUpperCase());
        const given = s.locked.filter(Boolean).length;
        expect(given).toBe(Math.min(CRYPTOGRAM_LEVELS[level].given, cryptogramCodeLetters(s.code).length));
        s.locked.forEach((l, c) => l && expect(s.guesses[c]).toBe(s.key[c]));
        expect(s.guesses.filter(Boolean).length).toBe(given);
      }
    }
  });

  it('is the same puzzle for the same seed, and quick to make', () => {
    expect(start('same', { level: 'hard' })).toEqual(start('same', { level: 'hard' }));
    expect(start('one').quote === start('two').quote && start('one').code === start('two').code).toBe(false);
    const t0 = performance.now();
    for (let i = 0; i < 300; i++) start(`speed${i}`, { level: 'easy' });
    expect((performance.now() - t0) / 300).toBeLessThan(5);
  });

  it('hides the word breaks with the switch', () => {
    const s = start('blind', { hideSpaces: true });
    expect(s.code).toMatch(/^[A-Z]{1,5}( [A-Z]{1,5})*$/);
    expect(s.code.split(' ').slice(0, -1).every((b) => b.length === 5)).toBe(true);
    expect(s.code.replace(/ /g, '').length).toBe(letters(s.quote).length);
  });
});

describe('cryptogram: playing', () => {
  it('sets, moves and clears letters, and won’t touch given ones', () => {
    let s = start('play', { level: 'hard' });
    const [a, b] = cryptogramCodeLetters(s.code);
    s = act(s, 'SET', { code: a, letter: 'Q' });
    expect(s.guesses[a]).toBe('q');
    expect(s.last).toEqual({ kind: 'set', code: a, letter: 'q', moved: null });
    s = act(s, 'SET', { code: b, letter: 'q' });
    expect(s.guesses[a]).toBe('');
    expect(s.guesses[b]).toBe('q');
    expect(s.last).toMatchObject({ moved: a });
    const before = s;
    expect(act(s, 'SET', { code: b, letter: 'q' })).toBe(before);
    s = act(s, 'CLEAR', { code: b });
    expect(s.guesses[b]).toBe('');
    expect(s.moves).toBe(3);
    expect(act(s, 'CLEAR', { code: b })).toBe(s);

    let e = start('play', { level: 'easy' });
    const given = e.locked.findIndex(Boolean);
    const open = cryptogramCodeLetters(e.code).find((c) => !e.locked[c])!;
    expect(act(e, 'SET', { code: given, letter: 'z' })).toBe(e);
    expect(act(e, 'CLEAR', { code: given })).toBe(e);
    // A given letter can't be moved away by typing it elsewhere.
    expect(act(e, 'SET', { code: open, letter: e.guesses[given] })).toBe(e);
    // Code letters not in the puzzle can't be set.
    const absent = Array.from({ length: 26 }, (_, i) => i).find((i) => !e.code.includes(String.fromCharCode(65 + i)));
    if (absent !== undefined) expect(act(e, 'SET', { code: absent, letter: 'z' })).toBe(e);
    e = act(e, 'SET', { code: open, letter: 'z' });
    expect(e.guesses[open]).toBe('z');
  });

  it('refuses bad actions', () => {
    expect(rules.parseAction('SET', { code: 26, letter: 'a' })).toBeNull();
    expect(rules.parseAction('SET', { code: 1.5, letter: 'a' })).toBeNull();
    expect(rules.parseAction('SET', { code: 3, letter: 'ab' })).toBeNull();
    expect(rules.parseAction('SET', { code: 3, letter: '1' })).toBeNull();
    expect(rules.parseAction('CLEAR', { code: -1 })).toBeNull();
    expect(rules.parseAction('HINT', { code: 'x' })).toBeNull();
    expect(rules.parseAction('HINT', {})).toEqual({ type: 'HINT', payload: {} });
    expect(rules.parseAction('NOPE', {})).toBeNull();
    expect(rules.parseAction('SET', null)).toBeNull();
  });

  it('hints the letter you picked, or the commonest one still wrong', () => {
    let s = start('hints', { level: 'hard' });
    const counts = cryptogramCounts(s.code);
    const present = cryptogramCodeLetters(s.code);
    const top = Math.max(...present.map((c) => counts[c]));
    s = act(s, 'HINT');
    expect(s.last?.kind).toBe('hint');
    const first = (s.last as { code: number }).code;
    expect(counts[first]).toBe(top);
    expect(s.guesses[first]).toBe(s.key[first]);
    expect(s.locked[first]).toBe(true);
    const pick = present.find((c) => c !== first)!;
    // A hint takes its letter from wherever you had put it.
    const wrongHome = present.find((c) => c !== first && c !== pick)!;
    s = act(s, 'SET', { code: wrongHome, letter: s.key[pick] });
    s = act(s, 'HINT', { code: pick });
    expect(s.guesses[pick]).toBe(s.key[pick]);
    expect(s.guesses[wrongHome]).toBe('');
    expect(s.hints).toBe(2);
  });

  it('is solved when every code letter is right, and scores by level, hints and the switch', () => {
    const s = start('win', { level: 'medium' });
    expect(rules.score(s)).toBe(0);
    expect(rules.isOver(s)).toBe(false);
    const won = solve(s, 61_000);
    expect(won.over).toBe(true);
    expect(cryptogramOpen(won)).toBe(0);
    expect(rules.progress!(won)).toBe(1);
    expect(rules.score(won)).toBe(550);
    expect(rules.result(won)).toMatchObject({ solved: true, level: 'medium', hints: 0, given: 2, completedInSeconds: 61 });
    expect(act(won, 'HINT')).toBe(won);

    const hinted = solve(act(act(start('win2', { level: 'hard' }), 'HINT'), 'HINT'));
    expect(rules.score(hinted)).toBe(900 - 160);
    const blind = solve(start('win3', { level: 'easy', hideSpaces: true }));
    expect(rules.score(blind)).toBe(375);
    const ids = (st: CryptogramState) => rules.achievements!.filter((a) => a.earned(rules.result(st))).map((a) => a.id);
    expect(ids(won)).toEqual(['cryptogram_unaided']);
    expect(ids(hinted)).toEqual([]);
    expect(ids(blind)).toEqual(['cryptogram_unaided', 'cryptogram_blind']);
    expect(ids(solve(start('win4', { level: 'hard' })))).toEqual(['cryptogram_unaided', 'cryptogram_cold']);
  });

  it('a full but wrong grid is not solved', () => {
    let s = start('wrong', { level: 'hard' });
    const present = cryptogramCodeLetters(s.code);
    // Set every code letter to a key letter shifted along the puzzle's own letters.
    const plains = present.map((c) => s.key[c]);
    present.forEach((c, i) => (s = act(s, 'SET', { code: c, letter: plains[(i + 1) % plains.length] })));
    expect(cryptogramOpen(s)).toBe(0);
    expect(s.over).toBe(false);
    expect(rules.progress!(s)).toBeLessThan(1);
  });

  it('keeps the proverb, key and seed out of view until it is solved', () => {
    const s = start('view');
    const v = rules.view!(s) as CryptogramState;
    expect(v.quote).toBe('');
    expect(v.seed).toBe('');
    expect(v.key.every((k) => k === '')).toBe(true);
    expect(v.code).toBe(s.code);
    expect(v.guesses).toEqual(s.guesses);
    const won = rules.view!(solve(s)) as CryptogramState;
    expect(won.quote).toBe(s.quote);
  });

  it('has daily puzzles that parse, and replays the same', () => {
    expect(rules.dailyConfigs!.length).toBeGreaterThanOrEqual(3);
    for (const d of rules.dailyConfigs!) expect(rules.parseConfig(d)).toMatchObject(d);
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'easy', showCounts: true });
    const s = runtime.getSnapshot().state;
    const open = cryptogramCodeLetters(s.code).filter((c) => !s.locked[c]);
    for (const [type, payload] of [['SET', { code: open[0], letter: 'x' }], ['HINT', {}], ['CLEAR', { code: open[0] }]] as const) {
      clock.wait(500);
      runtime.dispatch(type, payload);
    }
    const mid = runtime.getSnapshot().state;
    expect(mid.hints).toBe(1);
    for (const c of cryptogramCodeLetters(mid.code).filter((c) => !mid.locked[c])) {
      clock.wait(500);
      runtime.dispatch('SET', { code: c, letter: mid.key[c] });
    }
    expect(runtime.getSnapshot().over).toBe(true);
    expect(runtime.getSnapshot().score).toBe(300 - 80);
    expectReplayMatches(runtime, 'replay', config);
  });
});
