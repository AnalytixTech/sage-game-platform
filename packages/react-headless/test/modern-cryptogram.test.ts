import { describe, expect, it } from 'vitest';
import { cryptogramCodeLetters, cryptogramRules, CryptogramState } from '@sagegames/game-cryptogram';
import {
  CRYPTOGRAM_TEXT,
  cryptogramCellName,
  cryptogramEvents,
  cryptogramFrames,
  cryptogramGuide,
  cryptogramReading,
  cryptogramStatus,
  cryptogramStep,
  cryptogramText,
  cryptogramUsed,
  cryptogramWords,
  defaultLabels,
  guideFor,
} from '@sagegames/react-headless';

const ID = 'game_cryptogram_001';
/** "LOOK BEFORE YOU LEAP." with each letter written as the next one along. */
const fixed = (config: Record<string, unknown> = {}): CryptogramState => {
  const base = cryptogramRules.init('h', cryptogramRules.parseConfig({ level: 'hard', ...config }));
  const key = Array.from({ length: 26 }, (_, c) => String.fromCharCode(97 + ((c + 25) % 26)));
  return { ...base, quote: 'Look before you leap.', code: 'MPPL CFGPSF ZPV MFBQ.', key, guesses: new Array(26).fill(''), locked: new Array(26).fill(false) };
};
const act = (s: CryptogramState, type: string, payload: unknown = {}) => cryptogramRules.reduce(s, cryptogramRules.parseAction(type, payload)!, 0);
const C = (ch: string) => ch.charCodeAt(0) - 65;

describe('cryptogram headless', () => {
  it('reads the puzzle, splits it into words and steps between open letters', () => {
    let s = fixed();
    expect(cryptogramReading(s)).toBe('____ ______ ___ ____.');
    s = act(s, 'SET', { code: C('P'), letter: 'o' });
    expect(cryptogramReading(s)).toBe('_OO_ ___O__ _O_ ____.');
    expect(cryptogramWords(s).map((w) => w.join(''))).toEqual(['MPPL', 'CFGPSF', 'ZPV', 'MFBQ.']);
    expect(cryptogramStep(s, null, 1)).toBe(C('M'));
    expect(cryptogramStep(s, C('M'), 1)).toBe(C('P'));
    expect(cryptogramStep(s, C('M'), -1)).toBe(C('Q'));
    expect(cryptogramStep({ ...s, locked: s.locked.map((_, i) => i === C('P')) }, C('M'), 1)).toBe(C('L'));
    expect([...cryptogramUsed(s)]).toEqual(['o']);
    expect(cryptogramCellName(s, C('P'), defaultLabels)).toBe('Code letter P, set to O');
    expect(cryptogramCellName(s, C('M'), defaultLabels)).toBe('Code letter M, not set');
  });

  it('reports letters set, hints, a full wrong grid and the solve', () => {
    const s = fixed();
    expect(cryptogramEvents(s, s)).toEqual([]);
    const a = act(s, 'SET', { code: C('M'), letter: 'l' });
    expect(cryptogramEvents(s, a)).toEqual([{ kind: 'placed', cell: C('M') }]);
    const h = act(a, 'HINT', { code: C('P') });
    expect(cryptogramEvents(a, h)).toEqual([{ kind: 'hint', cell: C('P') }]);
    // Fill all but one letter correctly, then the last one wrongly.
    let near = h;
    const open = cryptogramCodeLetters(near.code).filter((c) => !near.guesses[c]);
    for (const c of open.slice(0, -1)) near = act(near, 'SET', { code: c, letter: near.key[c] });
    const last = open[open.length - 1];
    const wrong = act(near, 'SET', { code: last, letter: 'z' });
    expect(cryptogramEvents(near, wrong)).toEqual([{ kind: 'placed', cell: last }, { kind: 'badGuess' }]);
    const won = act(wrong, 'SET', { code: last, letter: near.key[last] });
    expect(cryptogramEvents(wrong, won)).toEqual([{ kind: 'placed', cell: last }, { kind: 'solved' }, { kind: 'complete' }]);
    expect(cryptogramStatus(wrong, defaultLabels)).toBe(CRYPTOGRAM_TEXT.full);
    expect(cryptogramStatus(won, defaultLabels)).toBe('Solved! The proverb reads: Look before you leap.');
  });

  it('says what each move did', () => {
    const s = fixed();
    expect(cryptogramStatus(s, defaultLabels)).toBe(CRYPTOGRAM_TEXT.start);
    const a = act(s, 'SET', { code: C('M'), letter: 'l' });
    expect(cryptogramStatus(a, defaultLabels)).toBe('M is now L.');
    const b = act(a, 'SET', { code: C('P'), letter: 'l' });
    expect(cryptogramStatus(b, defaultLabels)).toBe('P is now L (moved from M).');
    expect(cryptogramStatus(act(b, 'CLEAR', { code: C('P') }), defaultLabels)).toBe('Cleared P.');
    expect(cryptogramStatus(act(b, 'HINT', { code: C('F') }), defaultLabels)).toBe('Hint: F stands for E.');
    expect(cryptogramText({ ...defaultLabels, gameText: { [ID]: { hint: 'Indice' } } }).hint).toBe('Indice');
  });

  it('plays a moved letter leaving before it lands', () => {
    const a = act(fixed(), 'SET', { code: C('M'), letter: 'l' });
    const b = act(a, 'SET', { code: C('P'), letter: 'l' });
    const frames = cryptogramFrames(a, b)!;
    expect(frames).toHaveLength(2);
    expect(frames[0].state.guesses[C('M')]).toBe('');
    expect(frames[0].state.guesses[C('P')]).toBe('');
    expect(frames[1].state).toBe(b);
    // A hint that takes the letter from elsewhere plays the same way.
    const h = act(a, 'HINT', { code: C('Q') });
    expect(cryptogramFrames(a, h)).toBeNull();
    const wrongL = act(fixed(), 'SET', { code: C('P'), letter: 'l' });
    const hinted = act(wrongL, 'HINT', { code: C('M') });
    expect(cryptogramFrames(wrongL, hinted)![0].state.guesses[C('P')]).toBe('');
    expect(cryptogramFrames(fixed(), a)).toBeNull();
  });

  it('has a guide note for every switch', () => {
    for (const option of cryptogramRules.options!.filter((o) => o.kind === 'switch')) {
      const other = !option.choices[0].value;
      expect(cryptogramGuide.switches![`${option.key}=${other}`], option.key).toBeDefined();
      const base = guideFor(defaultLabels, ID, {})!;
      expect(guideFor(defaultLabels, ID, { [option.key]: other })!.steps.length).toBe(base.steps.length + 1);
    }
  });
});
