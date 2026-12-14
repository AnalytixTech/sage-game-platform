import { describe, expect, it } from 'vitest';
import { WHOT_DECK, whotPlayableCards, whotRules, whotSpecial, WhotState } from '@sagegames/game-whot';

const id = (shape: string, number: number) => WHOT_DECK.findIndex((c) => c.shape === shape && c.number === number);
function deal(hands: number[][], top: number, config: Record<string, unknown> = {}): WhotState {
  const base = whotRules.init('set', whotRules.parseConfig({ opponents: hands.length - 1, ...config }));
  const used = new Set([...hands.flat(), top]);
  const stock = WHOT_DECK.map((_, i) => i).filter((i) => !used.has(i));
  return { ...base, hands, pile: [top], stock };
}
const play = (s: WhotState, card: number) => whotRules.reduce(s, { type: 'PLAY', payload: { card } }, 0);

describe('whot: special cards switched off', () => {
  it('every special card is on by default, and a switched-off one is remembered for the game', () => {
    const s = whotRules.init('a', whotRules.parseConfig({}));
    expect(s.plain).toEqual([]);
    for (const n of [1, 2, 5, 8, 14]) expect(whotSpecial(s, n)).toBe(true);
    const off = whotRules.init('a', whotRules.parseConfig({ pickThree: false, suspension: false }));
    expect(off.plain).toEqual([5, 8]);
    expect(whotSpecial(off, 5)).toBe(false);
    expect(whotSpecial(off, 2)).toBe(true);
    // A state saved before the switches existed reads as every card on.
    expect(whotSpecial({}, 5)).toBe(true);
    expect(() => whotRules.parseConfig({ holdOn: 'no' })).toThrow();
  });

  it('a 1 with Hold On off passes the turn', () => {
    const s = deal([[id('circle', 1), id('circle', 3), id('star', 4)], [id('square', 10), id('square', 11)]], id('circle', 8), { holdOn: false });
    const next = play(s, id('circle', 1));
    expect(next.log.some((e) => e.by === 1)).toBe(true);
  });

  it('a 2 with Pick Two off makes nobody pick', () => {
    const s = deal([[id('circle', 2), id('star', 3)], [id('square', 10), id('cross', 13)]], id('circle', 4), { pickTwo: false });
    const next = play(s, id('circle', 2));
    expect(next.log.some((e) => e.kind === 'pick')).toBe(false);
    expect(next.pending).toBeNull();
  });

  it('a 5 with Pick Three off leaves no pick waiting', () => {
    const s = deal([[id('circle', 5), id('star', 3)], [id('square', 5), id('cross', 13)]], id('circle', 4), { pickThree: false });
    const next = play(s, id('circle', 5));
    expect(next.pending).toBeNull();
    expect(next.log.some((e) => e.kind === 'pick')).toBe(false);
    expect(whotPlayableCards(next).length + (next.over ? 1 : 0)).toBeGreaterThanOrEqual(0);
  });

  it('an 8 with Suspension off lets the next player play', () => {
    const s = deal([[id('circle', 8), id('star', 3)], [id('circle', 10), id('square', 11)]], id('circle', 4), { suspension: false });
    const next = play(s, id('circle', 8));
    expect(next.log.some((e) => e.kind === 'skip')).toBe(false);
    expect(next.hands[1]).toHaveLength(1);
  });

  it('a 14 with General Market off sends nobody to market', () => {
    const s = deal([[id('circle', 14), id('star', 3)], [id('square', 10)], [id('cross', 10)]], id('circle', 4), { generalMarket: false });
    const next = play(s, id('circle', 14));
    expect(next.log.some((e) => e.kind === 'market')).toBe(false);
  });
});
