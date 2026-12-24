import { describe, expect, it } from 'vitest';
import { CODE_BREAKER_COLOURS, codeBreakerRules as rules, CodeBreakerState } from '@sagegames/game-code-breaker';
import {
  CODE_BREAKER_HEX,
  CODE_BREAKER_SYMBOLS,
  codeBreakerColourName,
  codeBreakerEvents,
  codeBreakerGuide,
  codeBreakerPut,
  codeBreakerReady,
  codeBreakerStatus,
  codeBreakerTakeBack,
  codeBreakerText,
  defaultLabels,
  emptyCodeBreakerDraft,
} from '@sagegames/react-headless';

const guess = (s: CodeBreakerState, pegs: number[]) => rules.reduce(s, { type: 'GUESS', payload: { pegs } }, 0);

describe('code breaker (headless)', () => {
  it('reports a solved code, a blank guess, a better guess and the end', () => {
    const s = { ...rules.init('ev', rules.parseConfig({ level: 'easy' })), code: [0, 1, 2, 3] };
    expect(codeBreakerEvents(s, s)).toEqual([]);
    const blank = guess(s, [4, 4, 5, 5]);
    expect(codeBreakerEvents(s, blank)).toEqual([{ kind: 'badGuess' }]);
    const better = guess(blank, [0, 4, 4, 4]);
    expect(codeBreakerEvents(blank, better)).toEqual([{ kind: 'goodGuess' }]);
    const won = guess(better, [0, 1, 2, 3]);
    expect(codeBreakerEvents(better, won)).toEqual([{ kind: 'solved' }, { kind: 'complete' }]);
  });

  it('builds the draft row: put, take back, ready', () => {
    let d = emptyCodeBreakerDraft(4);
    let r = codeBreakerPut(d, 3);
    expect(r).toEqual({ draft: [3, null, null, null], at: 1 });
    r = codeBreakerPut(r.draft, 5, 3);
    expect(r).toEqual({ draft: [3, null, null, 5], at: 1 });
    r = codeBreakerPut(r.draft, 1, 1);
    r = codeBreakerPut(r.draft, 2, r.at);
    expect(r.draft).toEqual([3, 1, 2, 5]);
    expect(codeBreakerReady(r.draft)).toEqual([3, 1, 2, 5]);
    const back = codeBreakerTakeBack(r.draft);
    expect(back).toEqual({ draft: [3, 1, 2, null], at: 3 });
    expect(codeBreakerReady(back.draft)).toBeNull();
    expect(codeBreakerTakeBack(back.draft, 0).draft).toEqual([null, 1, 2, null]);
    d = emptyCodeBreakerDraft(4);
    expect(codeBreakerTakeBack(d).draft).toBe(d);
  });

  it('says what to do, and how it ended', () => {
    const s = rules.init('st', rules.parseConfig({ level: 'hard' }));
    expect(codeBreakerStatus(s, emptyCodeBreakerDraft(5), defaultLabels)).toBe(codeBreakerText.fill.replace('{n}', '5'));
    expect(codeBreakerStatus(s, [0, 1, 2, 3, 4], defaultLabels)).toBe(codeBreakerText.ready);
    const won = guess(s, s.code);
    expect(codeBreakerStatus(won, [], defaultLabels)).toBe('Code broken in 1 guess!');
    let lost = s;
    for (let i = 0; i < 10; i++) {
      if (i === 9) expect(codeBreakerStatus(lost, [null], defaultLabels)).toBe(codeBreakerText.last.replace('{n}', '5'));
      lost = guess(lost, s.code.map((p) => (p + 1) % 8));
    }
    expect(codeBreakerStatus(lost, [], defaultLabels)).toBe(codeBreakerText.lost);
  });

  it('names every colour and gives each its own look', () => {
    expect(CODE_BREAKER_COLOURS.map((_, i) => codeBreakerColourName(defaultLabels, i))).toEqual(['Ruby', 'Sun', 'Leaf', 'Sea', 'Plum', 'Coral', 'Sand', 'Night']);
    expect(new Set(CODE_BREAKER_HEX).size).toBe(8);
    expect(new Set(CODE_BREAKER_SYMBOLS).size).toBe(8);
  });

  it('has a guide note for every switch', () => {
    for (const o of rules.options!.filter((o) => o.kind === 'switch')) expect(codeBreakerGuide.switches![`${o.key}=${o.choices[1].value}`]).toBeTruthy();
  });
});
