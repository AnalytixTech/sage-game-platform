import { describe, expect, it } from 'vitest';
import { makeCard, standardDeck } from '@sagegames/engine';
import { crazyEightsRules, CrazyEightsState } from '@sagegames/game-crazy-eights';
import {
  crazyEightsCardName,
  crazyEightsEntryText,
  crazyEightsEvents,
  crazyEightsFrames,
  crazyEightsGuide,
  crazyEightsStatus,
  crazyEightsText,
  defaultLabels,
  guideFor,
  sortCrazyEightsHand,
} from '@sagegames/react-headless';

const C = makeCard;
function deal(hands: number[][], top: number, config: Record<string, unknown> = {}): CrazyEightsState {
  const base = crazyEightsRules.init('set', crazyEightsRules.parseConfig({ opponents: hands.length - 1, ...config }));
  const used = new Set([...hands.flat(), top]);
  return { ...base, hands, pile: [top], stock: standardDeck().filter((c) => !used.has(c)), drewOn: hands.map(() => null), eights: hands.map(() => 0) };
}
const play = (s: CrazyEightsState, card: number, suit?: string) => crazyEightsRules.reduce(s, { type: 'PLAY', payload: suit ? { card, suit } : { card } } as never, 0);

describe('crazy eights headless', () => {
  it('names cards and what players did', () => {
    expect(crazyEightsCardName(C('H', 12), crazyEightsText)).toBe('Queen of hearts');
    expect(crazyEightsCardName(C('C', 7), crazyEightsText)).toBe('7 of clubs');
    const s = deal([[C('S', 6)], [C('D', 4)], [C('D', 9)]], C('H', 5));
    expect(crazyEightsEntryText(s, { n: 1, by: 2, kind: 'play', card: C('C', 8), suit: 'D' }, defaultLabels)).toBe('Computer 2 played 8 of clubs and wants Diamonds');
    expect(crazyEightsEntryText(s, { n: 2, by: 1, kind: 'draw', count: 3 }, defaultLabels)).toBe('Computer 1 drew 3');
  });

  it('reports picked-up cards, a pass, a last card and the end', () => {
    const s = deal([[C('H', 2), C('H', 3), C('S', 9)], [C('D', 4), C('D', 9)]], C('H', 5), { twosDrawTwo: true });
    const next = play(s, C('H', 2));
    const kinds = crazyEightsEvents(s, next).map((e) => e.kind);
    expect(kinds).not.toContain('complete');
    expect(crazyEightsEvents(s, s)).toEqual([]);
    const win = deal([[C('H', 9)], [C('D', 4), C('D', 9)]], C('H', 5));
    const end = play(win, C('H', 9));
    expect(crazyEightsEvents(win, end).map((e) => e.kind)).toEqual(['scored', 'complete']);
    const last = deal([[C('H', 9), C('S', 3)], [C('H', 4), C('D', 9)]], C('H', 5));
    expect(crazyEightsEvents(last, play(last, C('H', 9))).some((e) => e.kind === 'lastCard')).toBe(true);
  });

  it('says what to do now', () => {
    const s = deal([[C('H', 9), C('S', 3)], [C('H', 4)]], C('H', 5));
    expect(crazyEightsStatus(s, false, defaultLabels)).toBe(crazyEightsText.yourTurn);
    expect(crazyEightsStatus(s, true, defaultLabels)).toBe(crazyEightsText.chooseSuit);
    expect(crazyEightsStatus(deal([[C('S', 3)], [C('H', 4)]], C('H', 5)), false, defaultLabels)).toBe(crazyEightsText.noMatch);
    expect(crazyEightsStatus({ ...s, suit: 'S' }, false, defaultLabels)).toContain('Follow Spades');
    expect(crazyEightsStatus({ ...s, over: true }, false, defaultLabels)).toBeNull();
  });

  it('sorts a hand by suit then rank with eights last', () => {
    expect(sortCrazyEightsHand([C('H', 8), C('D', 2), C('S', 13), C('S', 2)])).toEqual([C('S', 2), C('S', 13), C('D', 2), C('H', 8)]);
  });

  it('plays your card and each computer turn back, ending on the real state', () => {
    const s = deal([[C('H', 9), C('S', 3)], [C('H', 4), C('D', 9)], [C('C', 1), C('H', 6)]], C('H', 5));
    const next = play(s, C('H', 9));
    const frames = crazyEightsFrames(s, next)!;
    expect(frames.length).toBe(next.logCount - s.logCount);
    expect(frames[0].by).toBe('you');
    expect(frames[0].state.pile.at(-1)).toBe(C('H', 9));
    expect(frames.at(-1)!.state).toBe(next);
    // In another player's view the computers' cards are hidden, and the frames still match.
    const v = crazyEightsRules.view!;
    expect(crazyEightsFrames(v(s), v(next))!.at(-1)!.state).toEqual(v(next));
    expect(crazyEightsFrames(s, s)).toBeNull();
  });

  it('has a guide note for every switch', () => {
    const switches = crazyEightsRules.options!.filter((o) => o.kind === 'switch');
    for (const o of switches) {
      const flipped = `${o.key}=${String(o.choices[1].value)}`;
      expect(crazyEightsGuide.switches![flipped], flipped).toBeDefined();
      const base = guideFor(defaultLabels, crazyEightsRules.gameId, {})!;
      expect(guideFor(defaultLabels, crazyEightsRules.gameId, { [o.key]: o.choices[1].value })!.steps.length).toBe(base.steps.length + 1);
    }
  });
});
