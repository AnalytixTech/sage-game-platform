import { describe, expect, it } from 'vitest';
import { makeCard, standardDeck } from '@sagegames/engine';
import {
  chooseCrazyEightsMove,
  crazyEightsCanPlay,
  crazyEightsCardPoints,
  crazyEightsHandPoints,
  crazyEightsOptions,
  crazyEightsRules,
  CrazyEightsLevel,
  CrazyEightsState,
  flipCrazyEights,
} from '@sagegames/game-crazy-eights';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const C = makeCard;
/** A position with the given hands and top card; every other card is in the stock (in `stock` order when given). */
function deal(hands: number[][], top: number, config: Record<string, unknown> = {}, stockOrder?: number[]): CrazyEightsState {
  const base = crazyEightsRules.init('set', crazyEightsRules.parseConfig({ opponents: hands.length - 1, ...config }));
  const used = new Set([...hands.flat(), top, ...(stockOrder ?? [])]);
  const stock = [...standardDeck().filter((c) => !used.has(c)), ...(stockOrder ?? [])];
  return { ...base, hands, pile: [top], stock, drewOn: hands.map(() => null), eights: hands.map(() => 0) };
}
const play = (s: CrazyEightsState, card: number, suit?: string) => crazyEightsRules.reduce(s, { type: 'PLAY', payload: suit ? { card, suit } : { card } } as never, 0);
const draw = (s: CrazyEightsState) => crazyEightsRules.reduce(s, { type: 'DRAW', payload: {} }, 0);
const pass = (s: CrazyEightsState) => crazyEightsRules.reduce(s, { type: 'PASS', payload: {} }, 0);
const total = (s: CrazyEightsState) => s.hands.flat().length + s.stock.length + s.pile.length;

/** Your move as the given level would choose it. */
function auto(s: CrazyEightsState, level: CrazyEightsLevel) {
  const c = chooseCrazyEightsMove(s, 0, level);
  const action = c.kind === 'play' ? { type: 'PLAY', payload: c.suit ? { card: c.card, suit: c.suit } : { card: c.card } } : { type: c.kind === 'draw' ? 'DRAW' : 'PASS', payload: {} };
  return crazyEightsRules.reduce(s, action as never, 0);
}

describe('crazy eights: config and deal', () => {
  it('defaults to one computer, medium, drawing until you can play', () => {
    expect(crazyEightsRules.parseConfig({})).toEqual({ opponents: 1, level: 'medium', drawUntil: true, twosDrawTwo: false, queenSkips: false });
    expect(() => crazyEightsRules.parseConfig({ opponents: 4 })).toThrow();
    expect(() => crazyEightsRules.parseConfig({ level: 'expert' })).toThrow();
    expect(() => crazyEightsRules.parseConfig({ queenSkips: 'yes' })).toThrow();
  });

  it('deals seven cards each to two players and five to more, never starting on an eight', () => {
    for (let g = 0; g < 30; g++) {
      const two = crazyEightsRules.init(`d${g}`, crazyEightsRules.parseConfig({}));
      expect(two.hands.map((h) => h.length)).toEqual([7, 7]);
      const four = crazyEightsRules.init(`d${g}`, crazyEightsRules.parseConfig({ opponents: 3 }));
      expect(four.hands.map((h) => h.length)).toEqual([5, 5, 5, 5]);
      expect(four.pile[0] % 13).not.toBe(7);
      expect(new Set([...four.hands.flat(), ...four.stock, ...four.pile]).size).toBe(52);
    }
  });

  it('parses actions and rejects bad ones', () => {
    expect(crazyEightsRules.parseAction('PLAY', { card: 7, suit: 'H' })).toEqual({ type: 'PLAY', payload: { card: 7, suit: 'H' } });
    expect(crazyEightsRules.parseAction('PLAY', { card: 52 })).toBeNull();
    expect(crazyEightsRules.parseAction('PLAY', { card: 7, suit: 'X' })).toBeNull();
    expect(crazyEightsRules.parseAction('DRAW', null)).toEqual({ type: 'DRAW', payload: {} });
    expect(crazyEightsRules.parseAction('PASS', null)).toEqual({ type: 'PASS', payload: {} });
    expect(crazyEightsRules.parseAction('KNOCK', {})).toBeNull();
  });

  it('counts eights 50, court cards 10, aces 1', () => {
    expect(crazyEightsCardPoints(C('H', 8))).toBe(50);
    expect(crazyEightsCardPoints(C('S', 13))).toBe(10);
    expect(crazyEightsCardPoints(C('D', 1))).toBe(1);
    expect(crazyEightsHandPoints([C('C', 5), C('C', 11)])).toBe(15);
  });
});

describe('crazy eights: playing', () => {
  it('matches suit or rank, and an eight goes on anything', () => {
    const s = { pile: [C('H', 5)], suit: null, pending: 0, twosDrawTwo: false };
    expect(crazyEightsCanPlay(s, C('H', 12))).toBe(true);
    expect(crazyEightsCanPlay(s, C('S', 5))).toBe(true);
    expect(crazyEightsCanPlay(s, C('S', 6))).toBe(false);
    expect(crazyEightsCanPlay(s, C('C', 8))).toBe(true);
    expect(crazyEightsCanPlay({ ...s, suit: 'D' }, C('H', 12))).toBe(false);
    expect(crazyEightsCanPlay({ ...s, suit: 'D' }, C('D', 2))).toBe(true);
  });

  it('ignores cards you do not hold, cards that do not match and an eight with no suit named', () => {
    const s = deal([[C('S', 6), C('C', 8), C('H', 3)], [C('D', 4), C('D', 9)]], C('H', 5));
    expect(play(s, C('H', 9))).toBe(s);
    expect(play(s, C('S', 6))).toBe(s);
    expect(play(s, C('C', 8))).toBe(s);
    expect(pass(s)).toBe(s);
  });

  it('an eight names the suit the next player must follow', () => {
    const s = deal([[C('C', 8), C('H', 3)], [C('D', 4), C('S', 9)]], C('H', 5));
    const next = play(s, C('C', 8), 'D');
    expect(next.log.find((e) => e.by === 0 && e.kind === 'play')?.suit).toBe('D');
    expect(next.hands[1]).toEqual([C('S', 9)]);
    expect(next.turn).toBe(0);
    expect(next.suit).toBeNull();
  });

  it('going out wins and scores the cards left in the other hands', () => {
    const s = deal([[C('H', 9)], [C('S', 8), C('C', 13)]], C('H', 5));
    const next = play(s, C('H', 9));
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('win');
    expect(next.opponentPoints).toBe(60);
    expect(crazyEightsRules.score(next)).toBeGreaterThan(crazyEightsRules.score({ ...next, opponentPoints: 0 }));
    expect(play(next, C('H', 9))).toBe(next);
  });

  it('draws until a playable card comes, then lets you play it or pass', () => {
    // The stock is drawn from the end: S3, then D10, then H7 (playable).
    const s = deal([[C('S', 6)], [C('D', 4), C('D', 9)]], C('H', 5), {}, [C('H', 7), C('D', 10), C('S', 3)]);
    expect(crazyEightsOptions(s)).toEqual({ play: [], draw: true, pass: false });
    const next = draw(s);
    expect(next.hands[0]).toEqual([C('S', 6), C('S', 3), C('D', 10), C('H', 7)]);
    expect(next.drawn).toBe(C('H', 7));
    expect(crazyEightsOptions(next)).toEqual({ play: [C('H', 7)], draw: false, pass: true });
    expect(play(next, C('S', 6))).toBe(next);
    const passed = pass(next);
    expect(passed.drawn).toBeNull();
    expect(passed.log.some((e) => e.by === 1)).toBe(true);
  });

  it('with drawing until you can play off, you draw one card and the turn passes if it does not fit', () => {
    const s = deal([[C('S', 6)], [C('D', 4), C('D', 9)]], C('H', 5), { drawUntil: false }, [C('H', 7), C('D', 10), C('S', 3)]);
    const next = draw(s);
    expect(next.hands[0]).toEqual([C('S', 6), C('S', 3)]);
    expect(next.log.some((e) => e.by === 0 && e.kind === 'pass')).toBe(true);
    expect(next.log.some((e) => e.by === 1)).toBe(true);
  });

  it('twos make the next player draw two, unless they answer with a two', () => {
    const s = deal([[C('H', 2), C('H', 3), C('H', 4)], [C('D', 4), C('D', 9)]], C('H', 5), { twosDrawTwo: true });
    const next = play(s, C('H', 2));
    expect(next.log.find((e) => e.by === 1)?.kind).toBe('pick');
    expect(next.hands[1]).toHaveLength(4);
    const off = deal([[C('H', 2), C('H', 3), C('H', 4)], [C('D', 4), C('D', 9)]], C('H', 5));
    expect(play(off, C('H', 2)).log.some((e) => e.kind === 'pick')).toBe(false);
    // A two answered with a two passes four back to you.
    const back = deal([[C('H', 2), C('H', 3), C('H', 4)], [C('D', 2), C('D', 9)]], C('H', 5), { twosDrawTwo: true, level: 'hard' });
    const after = play(back, C('H', 2));
    expect(after.pending).toBe(4);
    expect(crazyEightsOptions(after).draw).toBe(true);
    expect(draw(after).hands[0]).toHaveLength(6);
  });

  it('the queen of spades skips the next player when switched on', () => {
    const on = deal([[C('S', 12), C('S', 3)], [C('S', 4), C('D', 9)]], C('S', 5), { queenSkips: true });
    const next = play(on, C('S', 12));
    expect(next.turn).toBe(0);
    expect(next.hands[1]).toHaveLength(2);
    expect(next.log.some((e) => e.kind === 'skip' && e.by === 1)).toBe(true);
    const off = deal([[C('S', 12), C('S', 3)], [C('S', 4), C('D', 9)]], C('S', 5));
    expect(play(off, C('S', 12)).hands[1]).toHaveLength(1);
  });

  it('ends a blocked round by counting when nobody can play or draw', () => {
    const base = deal([[C('S', 6), C('H', 1)], [C('D', 4), C('D', 13)]], C('C', 5));
    const s = { ...base, stock: [] as number[] };
    expect(crazyEightsOptions(s)).toEqual({ play: [], draw: false, pass: true });
    const next = pass(s);
    expect(next.over).toBe(true);
    expect(next.endReason).toBe('blocked');
    expect(next.outcome).toBe('win');
  });

  it('keeps every card in the game', () => {
    const { runtime } = startGame(crazyEightsRules, 'all', { opponents: 3 });
    for (let k = 0; k < 40 && !runtime.getSnapshot().over; k++) {
      const s = runtime.getSnapshot().state;
      const c = chooseCrazyEightsMove(s, 0, 'medium');
      runtime.dispatch(c.kind === 'play' ? 'PLAY' : c.kind === 'draw' ? 'DRAW' : 'PASS', c.kind === 'play' ? { card: c.card, suit: c.suit } : {});
      expect(total(runtime.getSnapshot().state)).toBe(52);
    }
  });
});

describe('crazy eights: computer players', () => {
  it('play whole games at every level, quickly, with replays matching', () => {
    let slowest = 0;
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (const opponents of [1, 3]) {
        const seed = `full-${level}-${opponents}`;
        const { runtime, config } = startGame(crazyEightsRules, seed, { level, opponents });
        for (let k = 0; k < 300 && !runtime.getSnapshot().over; k++) {
          const s = runtime.getSnapshot().state;
          const c = chooseCrazyEightsMove(s, 0, 'medium');
          const t = performance.now();
          runtime.dispatch(c.kind === 'play' ? 'PLAY' : c.kind === 'draw' ? 'DRAW' : 'PASS', c.kind === 'play' ? (c.suit ? { card: c.card, suit: c.suit } : { card: c.card }) : {});
          slowest = Math.max(slowest, performance.now() - t);
        }
        expect(runtime.getSnapshot().over).toBe(true);
        expectReplayMatches(runtime, seed, config);
      }
    }
    expect(slowest).toBeLessThan(100);
  });

  it('easy loses to hard over a run of seeded games', () => {
    let easyWins = 0;
    let hardWins = 0;
    for (let g = 0; g < 40; g++) {
      let s = crazyEightsRules.init(`duel${g}`, crazyEightsRules.parseConfig({ level: 'hard' }));
      for (let k = 0; k < 300 && !s.over; k++) s = auto(s, 'easy');
      if (s.outcome === 'win') easyWins++;
      let t = crazyEightsRules.init(`duel${g}`, crazyEightsRules.parseConfig({ level: 'easy' }));
      for (let k = 0; k < 300 && !t.over; k++) t = auto(t, 'hard');
      if (t.outcome === 'win') hardWins++;
    }
    expect(hardWins).toBeGreaterThan(easyWins + 10);
  });

  it('is deterministic: same seed and actions give the same state', () => {
    const run = () => {
      let s = crazyEightsRules.init('same', crazyEightsRules.parseConfig({ opponents: 2, level: 'hard', twosDrawTwo: true, queenSkips: true }));
      for (let k = 0; k < 30 && !s.over; k++) s = auto(s, 'medium');
      return s;
    };
    expect(run()).toEqual(run());
  });
});

describe('crazy eights: views and two players', () => {
  it('hides the other hands, the stock and the seed', () => {
    const s = crazyEightsRules.init('v', crazyEightsRules.parseConfig({ opponents: 2 }));
    const v = crazyEightsRules.view!(s);
    expect(v.hands[0]).toEqual(s.hands[0]);
    expect(v.hands[1].every((c) => c === -1)).toBe(true);
    expect(v.stock.every((c) => c === -1)).toBe(true);
    expect(v.seed).toBe('');
    expect(crazyEightsRules.soloRanked).toBe(false);
  });

  it('two people take turns, each seeing their own hand first', () => {
    const vs = crazyEightsRules.versus!;
    let s = crazyEightsRules.init('vs', crazyEightsRules.parseConfig({ ...vs.config }));
    let seat = 0;
    for (let k = 0; k < 400 && !s.over; k++) {
      const mine = seat === 0 ? s : vs.flip(s);
      const c = chooseCrazyEightsMove(mine, 0, 'medium');
      const action = c.kind === 'play' ? { type: 'PLAY' as const, payload: c.suit ? { card: c.card, suit: c.suit } : { card: c.card } } : { type: c.kind === 'draw' ? ('DRAW' as const) : ('PASS' as const), payload: {} as Record<string, never> };
      const r = vs.ply(mine, action);
      expect(r).not.toBeNull();
      const after = seat === 0 ? r!.state : vs.flip(r!.state);
      if (r!.turnOver) seat = 1 - seat;
      s = after;
    }
    expect(s.over).toBe(true);
    expect(flipCrazyEights(flipCrazyEights(s))).toEqual(s);
    expect(vs.outcome(s)).toBe(s.outcome);
    expect(vs.ply(s, { type: 'PASS', payload: {} })).toBeNull();
  });
});
