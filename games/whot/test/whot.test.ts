import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  canPlay,
  cardPoints,
  chooseComputerCard,
  handPoints,
  WHOT_DECK,
  WHOT_MAX_MOVES,
  whotPlayableCards,
  whotRules,
  WhotState,
  WhotSuit,
} from '@sagegames/game-whot';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const id = (shape: string, number: number) => WHOT_DECK.findIndex((c) => c.shape === shape && c.number === number);
const allCards = (s: WhotState) => s.hands.flat().length + s.stock.length + s.pile.length;
/** A position with the given hands and top card; every other card is in the market. */
function deal(hands: number[][], top: number, extra: Partial<WhotState> = {}): WhotState {
  const base = whotRules.init('set', whotRules.parseConfig({ opponents: hands.length - 1 }));
  const used = new Set([...hands.flat(), top]);
  const stock = WHOT_DECK.map((_, i) => i).filter((i) => !used.has(i));
  return { ...base, hands, pile: [top], stock, ...extra };
}
const play = (s: WhotState, card: number, call?: WhotSuit) => whotRules.reduce(s, { type: 'PLAY', payload: call ? { card, call } : { card } }, 0);
const goToMarket = (s: WhotState) => whotRules.reduce(s, { type: 'DRAW', payload: {} }, 0);

describe('whot: pack and config', () => {
  it('has the 54-card Nigerian pack', () => {
    expect(WHOT_DECK).toHaveLength(54);
    const count = (shape: string) => WHOT_DECK.filter((c) => c.shape === shape).length;
    expect(['circle', 'triangle', 'cross', 'square', 'star', 'whot'].map(count)).toEqual([12, 12, 9, 9, 7, 5]);
    expect(cardPoints(id('star', 7))).toBe(14);
    expect(cardPoints(id('whot', 20))).toBe(20);
    expect(handPoints([id('circle', 3), id('star', 2)])).toBe(7);
  });

  it('defaults to one computer, five cards each, medium, with picks adding up', () => {
    expect(whotRules.parseConfig({})).toEqual({ opponents: 1, handSize: 5, level: 'medium', stackPicks: true, holdOn: true, pickTwo: true, pickThree: true, suspension: true, generalMarket: true });
    expect(whotRules.parseConfig({ opponents: 3, handSize: 7, level: 'hard', stackPicks: false })).toEqual({ opponents: 3, handSize: 7, level: 'hard', stackPicks: false, holdOn: true, pickTwo: true, pickThree: true, suspension: true, generalMarket: true });
  });

  it('rejects bad config', () => {
    expect(() => whotRules.parseConfig({ opponents: 4 })).toThrow();
    expect(() => whotRules.parseConfig({ handSize: 3 })).toThrow();
    expect(() => whotRules.parseConfig({ level: 'expert' })).toThrow();
    expect(() => whotRules.parseConfig({ stackPicks: 'yes' })).toThrow();
  });

  it('deals every hand, never starts on a Whot card, and uses every card once', () => {
    for (let g = 0; g < 30; g++) {
      const s = whotRules.init(`deal${g}`, whotRules.parseConfig({ opponents: 3, handSize: 7 }));
      expect(s.hands.map((h) => h.length)).toEqual([7, 7, 7, 7]);
      expect(WHOT_DECK[s.pile[0]].shape).not.toBe('whot');
      expect(new Set([...s.hands.flat(), ...s.stock, ...s.pile]).size).toBe(54);
    }
  });

  it('parses PLAY and DRAW', () => {
    expect(whotRules.parseAction('PLAY', { card: 3 })).toEqual({ type: 'PLAY', payload: { card: 3 } });
    expect(whotRules.parseAction('PLAY', { card: 50, call: 'star' })).toEqual({ type: 'PLAY', payload: { card: 50, call: 'star' } });
    expect(whotRules.parseAction('PLAY', { card: 54 })).toBeNull();
    expect(whotRules.parseAction('PLAY', { card: 50, call: 'whot' })).toBeNull();
    expect(whotRules.parseAction('DRAW', null)).toEqual({ type: 'DRAW', payload: {} });
    expect(whotRules.parseAction('PASS', {})).toBeNull();
  });
});

describe('whot: playing cards', () => {
  it('matches the top card by shape or number, and a Whot card goes on anything', () => {
    const s = { pile: [id('circle', 7)], call: null, pending: null };
    expect(canPlay(s, id('circle', 3))).toBe(true);
    expect(canPlay(s, id('star', 7))).toBe(true);
    expect(canPlay(s, id('square', 3))).toBe(false);
    expect(canPlay(s, id('whot', 20))).toBe(true);
    expect(canPlay({ ...s, call: 'cross' }, id('circle', 3))).toBe(false);
    expect(canPlay({ ...s, call: 'cross' }, id('cross', 13))).toBe(true);
  });

  it('ignores cards you do not hold, cards that do not match, and a Whot card with no shape asked for', () => {
    const s = deal([[id('circle', 3), id('whot', 20)], [id('square', 10)]], id('triangle', 4));
    expect(play(s, id('circle', 4))).toBe(s);
    expect(play(s, id('circle', 3))).toBe(s);
    expect(play(s, id('whot', 20))).toBe(s);
  });

  it('a Whot card asks for a shape the next player must follow', () => {
    const s = deal([[id('whot', 20), id('circle', 3)], [id('square', 10), id('cross', 10)]], id('triangle', 4));
    const next = play(s, id('whot', 20), 'cross');
    expect(next.log.find((e) => e.kind === 'play' && e.by === 0)?.call).toBe('cross');
    expect(next.hands[1]).toEqual([id('square', 10)]); // the computer answered with its cross
    expect(next.turn).toBe(0);
  });

  it('Hold On lets you play again', () => {
    const s = deal([[id('circle', 1), id('circle', 3), id('star', 4)], [id('square', 10), id('square', 11)]], id('circle', 8));
    const next = play(s, id('circle', 1));
    expect(next.turn).toBe(0);
    expect(next.hands[1]).toHaveLength(2);
  });

  it('Suspension skips the next player', () => {
    const s = deal([[id('circle', 8), id('star', 3)], [id('circle', 10), id('square', 11)]], id('circle', 4));
    const next = play(s, id('circle', 8));
    expect(next.turn).toBe(0);
    expect(next.hands[1]).toHaveLength(2);
    expect(next.log.some((e) => e.kind === 'skip' && e.by === 1)).toBe(true);
  });

  it('General Market makes everyone else draw one, and you play again', () => {
    const s = deal([[id('circle', 14), id('star', 3)], [id('square', 10)], [id('cross', 10)]], id('circle', 4));
    const next = play(s, id('circle', 14));
    expect(next.turn).toBe(0);
    expect(next.hands[1]).toHaveLength(2);
    expect(next.hands[2]).toHaveLength(2);
  });

  it('Pick Two makes the next player draw two and miss the turn', () => {
    const s = deal([[id('circle', 2), id('star', 3)], [id('square', 10), id('cross', 13)]], id('circle', 4));
    const next = play(s, id('circle', 2));
    expect(next.hands[1]).toHaveLength(4);
    expect(next.log.some((e) => e.kind === 'pick' && e.by === 1 && e.count === 2)).toBe(true);
    expect(next.turn).toBe(0);
    expect(next.pending).toBeNull();
  });

  it('Pick Three answered with a 5 comes back as six to pick, or three when picks do not add up', () => {
    const hands = [[id('circle', 5), id('star', 3)], [id('square', 5), id('cross', 13)]];
    const stacked = play(deal(hands, id('circle', 4)), id('circle', 5));
    expect(stacked.pending).toEqual({ number: 5, count: 6 });
    expect(whotPlayableCards(stacked)).toEqual([]);
    const after = goToMarket(stacked);
    expect(after.log.some((e) => e.kind === 'pick' && e.by === 0 && e.count === 6)).toBe(true);
    const plain = play(deal(hands, id('circle', 4), { stackPicks: false }), id('circle', 5));
    expect(plain.pending).toEqual({ number: 5, count: 3 });
  });

  it('a Whot card cannot dodge a pick', () => {
    const s = deal([[id('whot', 20), id('star', 3)], [id('square', 10)]], id('circle', 2), { pending: { number: 2, count: 2 } });
    expect(whotPlayableCards(s)).toEqual([]);
    expect(play(s, id('whot', 20), 'star')).toBe(s);
  });

  it('going to market takes one card and passes the turn', () => {
    const s = deal([[id('star', 3)], [id('square', 10), id('square', 11)]], id('circle', 4));
    const next = goToMarket(s);
    expect(next.moves).toBe(1);
    expect(next.log.some((e) => e.kind === 'draw' && e.by === 0 && e.count === 1)).toBe(true);
    expect(next.turn).toBe(0);
  });

  it('playing your last card wins, and scores the points left in the other hands', () => {
    const s = deal([[id('circle', 3)], [id('star', 7), id('whot', 20)]], id('circle', 4), { level: 'hard' });
    const next = play(s, id('circle', 3));
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('win');
    expect(next.endReason).toBe('empty_hand');
    expect(next.opponentPoints).toBe(34);
    expect(whotRules.score(next)).toBe((500 + 34 + 290) * 2);
    expect(whotRules.result(next)).toEqual({ outcome: 'win', cardsPlayed: 1, cardsLeft: 0, opponentPoints: 34, moves: 1, opponents: 1, level: 'hard' });
    expect(whotRules.progress(next)).toBe(1);
  });

  it('a computer that empties its hand wins', () => {
    const s = deal([[id('star', 3), id('star', 4)], [id('circle', 10)]], id('circle', 4));
    const next = goToMarket(s);
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('loss');
    expect(next.winner).toBe(1);
    expect(whotRules.score(next)).toBe(Math.round(Math.max(0, 100 - handPoints(next.hands[0])) * 1.5));
  });

  it('when no card is left to draw, the lowest hand wins by counting', () => {
    const s = deal([[id('star', 3)], [id('square', 10)]], id('circle', 4), { stock: [] });
    const next = goToMarket(s);
    expect(next.over).toBe(true);
    expect(next.endReason).toBe('tender');
    expect(next.outcome).toBe('win');
    expect(next.opponentPoints).toBe(10);
  });

  it('the pile is shuffled back into the market when the market runs out', () => {
    const s = deal([[id('star', 3)], [id('square', 10), id('square', 11)]], id('circle', 4), {
      stock: [],
      pile: [id('cross', 1), id('cross', 2), id('circle', 4)],
    });
    const next = goToMarket(s);
    expect(next.reshuffles).toBe(1);
    expect(next.pile[0]).toBe(id('circle', 4));
  });

  it('a very long round is settled by counting before the action limit', () => {
    expect(WHOT_MAX_MOVES).toBeLessThan(whotRules.limits.maxActions);
    const s = deal([[id('star', 3), id('star', 4)], [id('square', 10), id('square', 11)]], id('circle', 4), { moves: WHOT_MAX_MOVES - 1 });
    const next = goToMarket(s);
    expect(next.over).toBe(true);
    expect(next.endReason).toBe('tender');
  });
});

describe('whot: computer players and replay', () => {
  it('computer players are deterministic', () => {
    const s = { ...whotRules.init('cpu', whotRules.parseConfig({ opponents: 3, level: 'hard' })), turn: 2 };
    expect(chooseComputerCard(s, 2)).toEqual(chooseComputerCard(s, 2));
  });

  it('a computer defends a pick when it can', () => {
    const s = deal([[id('star', 3)], [id('square', 2), id('cross', 13)]], id('circle', 2), { pending: { number: 2, count: 2 }, turn: 1 });
    expect(chooseComputerCard(s, 1).card).toBe(id('square', 2));
  });

  it('a hard computer keeps its Whot card when another card will do', () => {
    const s = deal([[id('star', 3), id('star', 4), id('cross', 7), id('square', 3)], [id('whot', 20), id('circle', 10), id('square', 13)]], id('circle', 4), {
      turn: 1,
      level: 'hard',
    });
    expect(chooseComputerCard(s, 1).card).toBe(id('circle', 10));
  });

  it('a full game replays identically on the server', () => {
    const { runtime, clock, config } = startGame(whotRules, 'full', { opponents: 2, level: 'medium' });
    let guard = 0;
    while (!runtime.getSnapshot().over && guard++ < 500) {
      const playable = whotPlayableCards(runtime.getSnapshot().state);
      clock.wait(400);
      if (playable.length) runtime.dispatch('PLAY', WHOT_DECK[playable[0]].shape === 'whot' ? { card: playable[0], call: 'circle' } : { card: playable[0] });
      else runtime.dispatch('DRAW', {});
    }
    expect(runtime.getSnapshot().over).toBe(true);
    expectReplayMatches(runtime, 'full', config);
  });

  it('property: any play keeps all 54 cards in the game and replays identically', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 3 }), fc.array(fc.tuple(fc.integer({ min: 0, max: 1500 }), fc.nat(8)), { maxLength: 40 }), (opponents, steps) => {
        const { runtime, clock, config } = startGame(whotRules, 'prop', { opponents, level: 'easy' });
        for (const [wait, pick] of steps) {
          clock.wait(wait);
          const playable = whotPlayableCards(runtime.getSnapshot().state);
          if (pick < playable.length) runtime.dispatch('PLAY', { card: playable[pick], call: 'star' });
          else runtime.dispatch('DRAW', {});
          expect(allCards(runtime.getSnapshot().state)).toBe(54);
          // The computer players answer inside the same move, so it is your turn again unless one of them won.
          const now = runtime.getSnapshot().state;
          if (!now.over) expect(now.turn).toBe(0);
        }
        const out = expectReplayMatches(runtime, 'prop', config);
        expect(out.score).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 40 }
    );
  });
});

describe('whot: battle view', () => {
  it('hides the other hands and the market but keeps their sizes and the score', () => {
    const s = goToMarket(whotRules.init('view', whotRules.parseConfig({ opponents: 2 })));
    const v = whotRules.view!(s);
    expect(v.seed).toBe('');
    expect(v.hands[0]).toEqual(s.hands[0]);
    expect(v.hands[1]).toHaveLength(s.hands[1].length);
    expect(v.hands[1].every((c) => c === -1)).toBe(true);
    expect(v.stock.every((c) => c === -1)).toBe(true);
    expect(whotRules.score(v)).toBe(whotRules.score(s));
  });
});
