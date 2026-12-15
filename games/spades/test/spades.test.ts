import { describe, expect, it } from 'vitest';
import { makeCard } from '@sagegames/engine';
import {
  chooseSpadesBid,
  chooseSpadesCard,
  spadesBidChoices,
  spadesHandEstimate,
  SpadesLevel,
  spadesPlayable,
  SpadesPlay,
  spadesRules,
  SpadesState,
  spadesTrickWinner,
  spadesVoids,
  scoreSpadesHand,
} from '@sagegames/game-spades';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const C = makeCard;
const init = (seed: string, config: Record<string, unknown> = {}) => spadesRules.init(seed, spadesRules.parseConfig(config));
const play = (s: SpadesState, card: number) => spadesRules.reduce(s, { type: 'PLAY', payload: { card } }, 0);
const bid = (s: SpadesState, n: number) => spadesRules.reduce(s, { type: 'BID', payload: { bid: n } }, 0);

/** Your move as the given level would choose it. */
function auto(s: SpadesState, level: SpadesLevel): SpadesState {
  if (s.phase === 'bid') return bid(s, chooseSpadesBid(s, 0, level));
  return play(s, chooseSpadesCard(s, 0, level));
}

/** A position mid-hand with the given hands, bids, trick and earlier plays. */
function position(
  hands: number[][],
  opts: { trick?: SpadesPlay[]; plays?: SpadesPlay[]; turn?: number; broken?: boolean; bids?: number[]; tricksWon?: number[]; scores?: number[]; bagCount?: number[]; config?: Record<string, unknown> } = {}
): SpadesState {
  const base = init('set', opts.config);
  const trick = opts.trick ?? [];
  const before = opts.plays ?? [];
  return {
    ...base,
    hands,
    phase: 'play',
    bids: opts.bids ?? [3, 3, 3, 3],
    trick,
    plays: [...before, ...trick],
    turn: opts.turn ?? 0,
    spadesBroken: opts.broken ?? false,
    tricksWon: opts.tricksWon ?? [0, 0, 0, 0],
    scores: opts.scores ?? [0, 0],
    bagCount: opts.bagCount ?? [0, 0],
    log: [],
    logCount: 0,
  };
}

/** The last trick of a hand: twelve tricks already played (made up), each seat holding one card. */
function lastTrick(last: number[], opts: { bids: number[]; tricksWon: number[]; scores?: number[]; bagCount?: number[]; config?: Record<string, unknown> }): SpadesState {
  const rest = Array.from({ length: 52 }, (_, c) => c).filter((c) => !last.includes(c));
  const plays = rest.map((card, i) => ({ by: i % 4, card }));
  return position(
    last.map((c) => [c]),
    { plays, broken: true, ...opts }
  );
}

describe('spades: config and deal', () => {
  it('defaults to medium, game to 500, nil bids and the bag penalty on', () => {
    expect(spadesRules.parseConfig({})).toEqual({ level: 'medium', target: 500, nil: true, bagPenalty: true });
    expect(spadesRules.parseConfig({ target: 300 }).target).toBe(300);
    expect(() => spadesRules.parseConfig({ target: 200 })).toThrow();
    expect(() => spadesRules.parseConfig({ level: 'expert' })).toThrow();
    expect(() => spadesRules.parseConfig({ nil: 1 })).toThrow();
  });

  it('deals thirteen cards each and you bid first', () => {
    for (let g = 0; g < 10; g++) {
      const s = init(`d${g}`);
      expect(s.hands.map((h) => h.length)).toEqual([13, 13, 13, 13]);
      expect(new Set(s.hands.flat()).size).toBe(52);
      expect(s.phase).toBe('bid');
      expect(s.turn).toBe(0);
      expect(s.bids).toEqual([null, null, null, null]);
    }
  });

  it('parses actions and rejects bad ones', () => {
    expect(spadesRules.parseAction('BID', { bid: 0 })).toEqual({ type: 'BID', payload: { bid: 0 } });
    expect(spadesRules.parseAction('BID', { bid: 14 })).toBeNull();
    expect(spadesRules.parseAction('BID', { bid: 2.5 })).toBeNull();
    expect(spadesRules.parseAction('PLAY', { card: 51 })).toEqual({ type: 'PLAY', payload: { card: 51 } });
    expect(spadesRules.parseAction('PLAY', { card: -1 })).toBeNull();
    expect(spadesRules.parseAction('PASS', {})).toBeNull();
  });
});

describe('spades: bidding', () => {
  it('everyone bids in turn, then the player left of the dealer leads', () => {
    const s = init('b1');
    const next = bid(s, 3);
    expect(next.bids[0]).toBe(3);
    expect(next.bids.every((b) => b !== null && b >= 0 && b <= 13)).toBe(true);
    expect(next.phase).toBe('play');
    // East dealt, so you lead the first trick.
    expect(next.turn).toBe(0);
    expect(next.log.filter((e) => e.kind === 'bid').map((e) => e.by)).toEqual([0, 1, 2, 3]);
    expect(play(s, s.hands[0][0])).toBe(s);
  });

  it('nil is a bid only with nil bids on', () => {
    expect(spadesBidChoices({ nil: true })[0]).toBe(0);
    expect(spadesBidChoices({ nil: false })[0]).toBe(1);
    const off = init('b2', { nil: false });
    expect(bid(off, 0)).toBe(off);
    expect(bid(init('b2'), 0).bids[0]).toBe(0);
  });

  it('the computers bid by the strength of their hands', () => {
    const strong = [C('S', 1), C('S', 13), C('S', 12), C('S', 11), C('S', 10), C('H', 1), C('H', 13), C('C', 1), C('D', 1), C('D', 13), C('C', 2), C('H', 2), C('D', 3)];
    const weak = [C('S', 2), C('S', 3), C('H', 2), C('H', 3), C('H', 4), C('C', 3), C('C', 4), C('C', 5), C('C', 6), C('D', 2), C('D', 4), C('D', 5), C('D', 6)];
    expect(spadesHandEstimate(strong)).toBeGreaterThan(7);
    expect(spadesHandEstimate(weak)).toBeLessThan(1);
    const s = init('b3');
    const withHands = { ...s, hands: [s.hands[0], strong, weak, s.hands[3]] };
    expect(chooseSpadesBid(withHands, 1, 'medium')).toBeGreaterThanOrEqual(7);
    expect(chooseSpadesBid(withHands, 2, 'medium')).toBe(0);
    expect(chooseSpadesBid({ ...withHands, nil: false }, 2, 'medium')).toBe(1);
    // Easy never bids nil.
    expect(chooseSpadesBid(withHands, 2, 'easy')).toBeGreaterThanOrEqual(1);
  });
});

describe('spades: playing', () => {
  it('spades cannot be led until broken, unless you hold nothing else', () => {
    const s = position([[C('S', 3), C('H', 4)], [C('C', 3)], [C('C', 4)], [C('C', 5)]]);
    expect(spadesPlayable(s)).toEqual([C('H', 4)]);
    expect(play(s, C('S', 3))).toBe(s);
    expect(spadesPlayable({ ...s, spadesBroken: true })).toHaveLength(2);
    expect(spadesPlayable(position([[C('S', 3), C('S', 9)], [C('C', 3)], [C('C', 4)], [C('C', 5)]]))).toHaveLength(2);
  });

  it('you must follow suit, and may trump when you cannot', () => {
    const s = position([[C('D', 3), C('S', 4), C('H', 9)], [C('C', 3)], [C('C', 4)], [C('C', 5)]], { trick: [{ by: 3, card: C('D', 9) }] });
    expect(spadesPlayable(s)).toEqual([C('D', 3)]);
    const voidIn = position([[C('S', 4), C('H', 9)], [C('C', 3)], [C('C', 4)], [C('C', 5)]], { trick: [{ by: 3, card: C('D', 9) }] });
    expect(spadesPlayable(voidIn)).toHaveLength(2);
  });

  it('the highest spade takes the trick, or else the highest card of the suit led', () => {
    expect(
      spadesTrickWinner([
        { by: 1, card: C('H', 1) },
        { by: 2, card: C('S', 2) },
        { by: 3, card: C('H', 13) },
        { by: 0, card: C('D', 1) },
      ])
    ).toBe(2);
    expect(
      spadesTrickWinner([
        { by: 1, card: C('H', 9) },
        { by: 2, card: C('D', 1) },
        { by: 3, card: C('H', 13) },
        { by: 0, card: C('H', 1) },
      ])
    ).toBe(0);
  });

  it('a spade played on another suit breaks spades', () => {
    const s = position(
      [
        [C('S', 4), C('H', 2)],
        [C('C', 3), C('C', 6)],
        [C('C', 4), C('C', 7)],
        [C('C', 5), C('C', 8)],
      ],
      {
        trick: [
          { by: 1, card: C('D', 9) },
          { by: 2, card: C('D', 10) },
          { by: 3, card: C('D', 11) },
        ],
        plays: [],
      }
    );
    const next = play(s, C('S', 4));
    expect(next.spadesBroken).toBe(true);
    expect(next.tricksWon[0]).toBe(1);
    expect(next.log.some((e) => e.kind === 'broken')).toBe(true);
    expect(next.log.some((e) => e.kind === 'trick' && e.by === 0)).toBe(true);
  });
});

describe('spades: scoring', () => {
  it('a made bid scores 10 a trick plus a point a bag; a short one loses 10 a trick', () => {
    const r = scoreSpadesHand([3, 4, 2, 3], [5, 3, 2, 3], [0, 0], true);
    expect(r.points).toEqual([52, -70]);
    expect(r.bags).toEqual([2, 0]);
    expect(r.set).toEqual([false, true]);
  });

  it('nil wins or loses 100, and its tricks are bags', () => {
    const made = scoreSpadesHand([0, 4, 5, 4], [0, 4, 5, 4], [0, 0], true);
    expect(made.points[0]).toBe(150);
    const broken = scoreSpadesHand([0, 4, 5, 4], [2, 3, 5, 3], [0, 0], true);
    // Nil lost (-100), partner made 5 (50), two bags from the nil player.
    expect(broken.points[0]).toBe(-48);
    expect(broken.bags[0]).toBe(2);
  });

  it('every ten bags cost 100 with the bag penalty, nothing without it', () => {
    const on = scoreSpadesHand([3, 3, 3, 3], [5, 1, 5, 2], [8, 0], true);
    expect(on.points[0]).toBe(60 + 4 - 100);
    expect(on.bagCount[0]).toBe(2);
    expect(on.penalties[0]).toBe(1);
    const off = scoreSpadesHand([3, 3, 3, 3], [5, 1, 5, 2], [8, 0], false);
    expect(off.points[0]).toBe(64);
    expect(off.bagCount[0]).toBe(12);
  });

  it('a finished hand adds to the totals and deals again', () => {
    const s = lastTrick([C('S', 1), C('H', 2), C('H', 3), C('H', 4)], { bids: [4, 4, 2, 3], tricksWon: [3, 4, 2, 2] });
    const next = play(s, C('S', 1));
    expect(next.lastHand?.points).toEqual([60, -70]);
    expect(next.scores).toEqual([60, -70]);
    expect(next.handNo).toBe(1);
    expect(next.phase).toBe('bid');
    expect(next.dealer).toBe(0);
    // West bids first now; the computers bid up to you.
    expect(next.log.filter((e) => e.kind === 'bid').map((e) => e.by)).toEqual([1, 2, 3]);
    expect(next.turn).toBe(0);
  });

  it('the first team to the target wins; a tie at the target plays on', () => {
    const s = lastTrick([C('S', 1), C('H', 2), C('H', 3), C('H', 4)], { bids: [4, 4, 2, 3], tricksWon: [3, 4, 2, 2], scores: [450, 300] });
    const next = play(s, C('S', 1));
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('win');
    expect(spadesRules.score(next)).toBeGreaterThan(0);
    expect(spadesRules.result(next).outcome).toBe('win');
    expect(play(next, C('S', 1))).toBe(next);
    const lose = play(lastTrick([C('S', 1), C('H', 2), C('H', 3), C('H', 4)], { bids: [4, 4, 2, 3], tricksWon: [3, 4, 2, 2], scores: [100, 600] }), C('S', 1));
    expect(lose.outcome).toBe('loss');
    const tie = play(lastTrick([C('S', 1), C('H', 2), C('H', 3), C('H', 4)], { bids: [4, 4, 2, 3], tricksWon: [3, 4, 2, 2], scores: [470, 600] }), C('S', 1));
    expect(tie.scores).toEqual([530, 530]);
    expect(tie.over).toBe(false);
    // A shorter game.
    const short = play(lastTrick([C('S', 1), C('H', 2), C('H', 3), C('H', 4)], { bids: [4, 4, 2, 3], tricksWon: [3, 4, 2, 2], scores: [250, 0], config: { target: 300 } }), C('S', 1));
    expect(short.over).toBe(true);
  });

  it('counts a nil you make', () => {
    const s = lastTrick([C('H', 2), C('H', 5), C('S', 3), C('H', 4)], { bids: [0, 4, 6, 3], tricksWon: [0, 4, 5, 3] });
    const next = play(s, C('H', 2));
    expect(next.nilsMade).toBe(1);
    expect(next.lastHand?.points[0]).toBe(100 + 60);
  });
});

describe('spades: computer players', () => {
  it('play low when the partner has the trick, and trump when out of the suit led', () => {
    const partnerWins = position([[C('C', 5)], [C('D', 12), C('D', 7), C('D', 3)], [C('C', 3)], [C('C', 4)]], {
      trick: [
        { by: 2, card: C('D', 1) },
        { by: 3, card: C('D', 9) },
      ],
      turn: 0,
    });
    expect(chooseSpadesCard({ ...partnerWins, hands: [[C('D', 12), C('D', 7), C('D', 3)], [C('C', 3)], [C('C', 4)], [C('C', 5)]] }, 0, 'medium')).toBe(C('D', 3));
    const trump = position([[C('C', 5)], [C('S', 9), C('S', 2), C('H', 3)], [C('C', 3)], [C('C', 4)]], { trick: [{ by: 0, card: C('D', 13) }], turn: 1, bids: [3, 4, 3, 3] });
    expect(chooseSpadesCard(trump, 1, 'medium')).toBe(C('S', 2));
  });

  it('a nil bidder ducks with its highest losing card', () => {
    const s = position([[C('C', 5)], [C('D', 12), C('D', 7), C('D', 3)], [C('C', 3)], [C('C', 4)]], { trick: [{ by: 0, card: C('D', 9) }], turn: 1, bids: [3, 0, 3, 3] });
    expect(chooseSpadesCard(s, 1, 'medium')).toBe(C('D', 7));
  });

  it('know who has run out of a suit', () => {
    const voids = spadesVoids([
      { by: 0, card: C('C', 2) },
      { by: 1, card: C('S', 9) },
      { by: 2, card: C('C', 4) },
      { by: 3, card: C('C', 5) },
    ]);
    expect(voids.has('1C')).toBe(true);
    expect(voids.has('2C')).toBe(false);
  });

  it('play whole games at every level, quickly, with replays matching', () => {
    let slowest = 0;
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const seed = `full-${level}`;
      const { runtime, config } = startGame(spadesRules, seed, { level, target: 300, bagPenalty: level !== 'easy' });
      for (let k = 0; k < 1500 && !runtime.getSnapshot().over; k++) {
        const s = runtime.getSnapshot().state;
        const t = performance.now();
        if (s.phase === 'bid') runtime.dispatch('BID', { bid: chooseSpadesBid(s, 0, 'medium') });
        else runtime.dispatch('PLAY', { card: chooseSpadesCard(s, 0, 'medium') });
        slowest = Math.max(slowest, performance.now() - t);
      }
      expect(runtime.getSnapshot().over).toBe(true);
      const end = runtime.getSnapshot().state;
      expect(end.hands.flat().length + end.plays.length).toBe(52);
      expectReplayMatches(runtime, seed, config);
    }
    expect(slowest).toBeLessThan(100);
  });

  it('easy loses to hard over a run of seeded games', () => {
    let easyWins = 0;
    let hardWins = 0;
    for (let g = 0; g < 10; g++) {
      let s = init(`duel${g}`, { level: 'hard', target: 300 });
      for (let k = 0; k < 3000 && !s.over; k++) s = auto(s, 'easy');
      if (s.outcome === 'win') easyWins++;
      let t = init(`duel${g}`, { level: 'easy', target: 300 });
      for (let k = 0; k < 3000 && !t.over; k++) t = auto(t, 'hard');
      if (t.outcome === 'win') hardWins++;
    }
    expect(hardWins).toBeGreaterThan(easyWins + 5);
  });

  it('is deterministic: same seed and actions give the same state', () => {
    const run = () => {
      let s = init('same', { level: 'hard' });
      for (let k = 0; k < 40 && !s.over; k++) s = auto(s, 'medium');
      return s;
    };
    expect(run()).toEqual(run());
  });
});

describe('spades: views', () => {
  it('hides the other hands, your partner’s too, and the seed', () => {
    const s = init('v');
    const v = spadesRules.view!(s);
    expect(v.hands[0]).toEqual(s.hands[0]);
    for (const p of [1, 2, 3]) expect(v.hands[p].every((c) => c === -1)).toBe(true);
    expect(v.seed).toBe('');
    expect(spadesRules.soloRanked).toBe(false);
    expect(spadesRules.versus).toBeUndefined();
  });
});
