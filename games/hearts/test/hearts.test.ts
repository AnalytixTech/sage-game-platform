import { describe, expect, it } from 'vitest';
import { makeCard } from '@sagegames/engine';
import {
  chooseHeartsCard,
  chooseHeartsPass,
  heartsCardPoints,
  heartsLegalCards,
  HeartsLevel,
  heartsPassTarget,
  heartsPlayable,
  HeartsPlay,
  heartsRules,
  HeartsState,
  heartsTrickWinner,
  heartsVoids,
  JACK_OF_DIAMONDS,
  QUEEN_OF_SPADES,
  TWO_OF_CLUBS,
} from '@sagegames/game-hearts';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const C = makeCard;
const init = (seed: string, config: Record<string, unknown> = {}) => heartsRules.init(seed, heartsRules.parseConfig(config));
const play = (s: HeartsState, card: number) => heartsRules.reduce(s, { type: 'PLAY', payload: { card } }, 0);
const pass = (s: HeartsState, cards: number[]) => heartsRules.reduce(s, { type: 'PASS', payload: { cards } }, 0);

/** Your move as the given level would choose it. */
function auto(s: HeartsState, level: HeartsLevel): HeartsState {
  if (s.phase === 'pass') return pass(s, chooseHeartsPass(s, 0, level));
  return play(s, chooseHeartsCard(s, 0, level));
}

/** A position mid-hand: the given hands, the trick on the table, `plays` played before it. */
function position(
  hands: number[][],
  opts: { trick?: HeartsPlay[]; plays?: HeartsPlay[]; turn?: number; broken?: boolean; config?: Record<string, unknown>; handPoints?: number[]; scores?: number[] } = {}
): HeartsState {
  const base = init('set', { passing: false, ...opts.config });
  const trick = opts.trick ?? [];
  const before = opts.plays ?? Array.from({ length: 4 }, (_, k) => ({ by: k, card: 51 - k }));
  return {
    ...base,
    hands,
    phase: 'play',
    trick,
    plays: [...before, ...trick],
    turn: opts.turn ?? 0,
    heartsBroken: opts.broken ?? false,
    handPoints: opts.handPoints ?? [0, 0, 0, 0],
    scores: opts.scores ?? [0, 0, 0, 0],
    log: [],
    logCount: 0,
  };
}

/** The last trick of a hand, after twelve tricks that you led and took (your leads in `yours`). */
function lastTrick(last: number[], yours: number[], others: number[], opts: { config?: Record<string, unknown>; handPoints: number[]; scores?: number[] }): HeartsState {
  const plays: HeartsPlay[] = [];
  for (let t = 0; t < 12; t++) {
    plays.push({ by: 0, card: yours[t] });
    for (let k = 0; k < 3; k++) plays.push({ by: k + 1, card: others[t * 3 + k] });
  }
  return position(
    last.map((c) => [c]),
    { plays, broken: true, handPoints: opts.handPoints, scores: opts.scores, config: opts.config }
  );
}

const hearts = Array.from({ length: 13 }, (_, i) => C('H', i + 1));

describe('hearts: config and deal', () => {
  it('defaults to medium, game to 100, passing and the moon on', () => {
    expect(heartsRules.parseConfig({})).toEqual({ level: 'medium', target: 100, passing: true, moon: true, jackMinusTen: false });
    expect(heartsRules.parseConfig({ target: 50 }).target).toBe(50);
    expect(() => heartsRules.parseConfig({ target: 75 })).toThrow();
    expect(() => heartsRules.parseConfig({ level: 'expert' })).toThrow();
    expect(() => heartsRules.parseConfig({ moon: 'yes' })).toThrow();
  });

  it('deals thirteen cards each and starts by passing left', () => {
    for (let g = 0; g < 20; g++) {
      const s = init(`d${g}`);
      expect(s.hands.map((h) => h.length)).toEqual([13, 13, 13, 13]);
      expect(new Set(s.hands.flat()).size).toBe(52);
      expect(s.phase).toBe('pass');
      expect(s.passDir).toBe('left');
      expect(s.turn).toBe(0);
    }
  });

  it('with passing off the two of clubs leads at once (the computers play up to your turn)', () => {
    for (let g = 0; g < 10; g++) {
      const s = init(`np${g}`, { passing: false });
      expect(s.phase).toBe('play');
      expect(s.turn).toBe(0);
      if (s.trick.length) expect(s.trick[0].card).toBe(TWO_OF_CLUBS);
      else expect(heartsPlayable(s)).toEqual([TWO_OF_CLUBS]);
    }
  });

  it('parses actions and rejects bad ones', () => {
    expect(heartsRules.parseAction('PLAY', { card: 5 })).toEqual({ type: 'PLAY', payload: { card: 5 } });
    expect(heartsRules.parseAction('PLAY', { card: 52 })).toBeNull();
    expect(heartsRules.parseAction('PASS', { cards: [1, 2, 3] })).toEqual({ type: 'PASS', payload: { cards: [1, 2, 3] } });
    expect(heartsRules.parseAction('PASS', { cards: [1, 2] })).toBeNull();
    expect(heartsRules.parseAction('PASS', { cards: [1, 1, 2] })).toBeNull();
    expect(heartsRules.parseAction('PASS', null)).toBeNull();
    expect(heartsRules.parseAction('BID', {})).toBeNull();
  });
});

describe('hearts: passing', () => {
  it('passes three cards to the left and receives three from the right', () => {
    const s = init('p1');
    const mine = s.hands[0].slice(0, 3);
    const next = pass(s, mine);
    expect(next.moves).toBe(1);
    expect(next.received).toHaveLength(3);
    expect(next.hands[0]).toHaveLength(13);
    for (const c of mine) expect(next.hands[0]).not.toContain(c);
    for (const c of next.received) expect(next.hands[0]).toContain(c);
    // West got your cards (unless West has already played one of them).
    const west = [...next.hands[1], ...next.plays.filter((p) => p.by === 1).map((p) => p.card)];
    for (const c of mine) expect(west).toContain(c);
    expect(heartsPassTarget(0, 'left')).toBe(1);
    expect(heartsPassTarget(0, 'right')).toBe(3);
    expect(heartsPassTarget(0, 'across')).toBe(2);
  });

  it('rejects a pass of cards you do not hold, and playing before passing', () => {
    const s = init('p2');
    expect(pass(s, s.hands[1].slice(0, 3))).toBe(s);
    expect(play(s, s.hands[0][0])).toBe(s);
  });

  it('goes left, right, across, then no passing', () => {
    const seen = new Map<number, string>();
    let s = init('cycle', { level: 'easy' });
    for (let k = 0; k < 400 && !s.over && s.handNo < 5; k++) {
      seen.set(s.handNo, s.passDir);
      s = auto(s, 'medium');
    }
    expect([0, 1, 2, 3, 4].map((h) => seen.get(h))).toEqual(['left', 'right', 'across', 'none', 'left']);
  });
});

describe('hearts: playing', () => {
  it('the two of clubs leads the first trick', () => {
    const s = position([[TWO_OF_CLUBS, C('C', 9), C('H', 4)], [C('C', 3)], [C('C', 4)], [C('C', 5)]], { plays: [] });
    expect(heartsPlayable(s)).toEqual([TWO_OF_CLUBS]);
    expect(play(s, C('C', 9))).toBe(s);
  });

  it('you must follow suit when you can', () => {
    const s = position([[C('D', 3), C('D', 12), C('S', 4)], [C('C', 3)], [C('C', 4)], [C('C', 5)]], { trick: [{ by: 3, card: C('D', 9) }] });
    expect(heartsPlayable(s).sort()).toEqual([C('D', 3), C('D', 12)].sort());
    expect(play(s, C('S', 4))).toBe(s);
  });

  it('hearts cannot be led until broken, unless you hold nothing else', () => {
    const s = position([[C('H', 3), C('S', 4)], [C('C', 3)], [C('C', 4)], [C('C', 5)]]);
    expect(heartsPlayable(s)).toEqual([C('S', 4)]);
    expect(play(s, C('H', 3))).toBe(s);
    expect(heartsPlayable({ ...s, heartsBroken: true }).sort()).toEqual([C('H', 3), C('S', 4)].sort());
    const only = position([[C('H', 3), C('H', 9)], [C('C', 3)], [C('C', 4)], [C('C', 5)]]);
    expect(heartsPlayable(only)).toHaveLength(2);
  });

  it('no points on the first trick, unless the hand holds nothing else', () => {
    const first = { trick: [{ by: 3, card: TWO_OF_CLUBS }], plays: [] as HeartsPlay[] };
    const s = position([[C('H', 3), QUEEN_OF_SPADES, C('D', 5)], [C('C', 3)], [C('C', 4)], [C('C', 5)]], first);
    expect(heartsPlayable(s)).toEqual([C('D', 5)]);
    const pointsOnly = position([[C('H', 3), QUEEN_OF_SPADES], [C('C', 3)], [C('C', 4)], [C('C', 5)]], first);
    expect(heartsPlayable(pointsOnly)).toHaveLength(2);
  });

  it('the highest card of the suit led takes the trick; aces are high', () => {
    const trick = [
      { by: 1, card: C('S', 9) },
      { by: 2, card: C('S', 1) },
      { by: 3, card: C('H', 13) },
      { by: 0, card: C('S', 13) },
    ];
    expect(heartsTrickWinner(trick)).toBe(2);
  });

  it('a heart thrown on another suit breaks hearts and scores for the winner', () => {
    const s = position(
      [
        [C('H', 5), C('C', 2)],
        [C('S', 2), C('D', 4)],
        [C('S', 3), C('D', 6)],
        [C('C', 7), C('D', 8)],
      ],
      {
        trick: [
          { by: 1, card: C('S', 9) },
          { by: 2, card: C('S', 13) },
          { by: 3, card: C('S', 10) },
        ],
      }
    );
    const next = play(s, C('H', 5));
    expect(next.heartsBroken).toBe(true);
    expect(next.handPoints[2]).toBe(1);
    expect(next.tricksWon[2]).toBe(1);
    expect(next.log.some((e) => e.kind === 'broken')).toBe(true);
    expect(next.log.some((e) => e.kind === 'trick' && e.by === 2 && e.points === 1)).toBe(true);
  });

  it('counts hearts 1 and the queen of spades 13, and the jack of diamonds minus ten when switched on', () => {
    expect(heartsCardPoints(C('H', 2), false)).toBe(1);
    expect(heartsCardPoints(QUEEN_OF_SPADES, false)).toBe(13);
    expect(heartsCardPoints(JACK_OF_DIAMONDS, false)).toBe(0);
    expect(heartsCardPoints(JACK_OF_DIAMONDS, true)).toBe(-10);
  });
});

describe('hearts: end of a hand and of the game', () => {
  // You led and took every earlier trick: twelve hearts, with the queen of spades among the others' cards.
  const lastCards = [hearts[0], C('S', 2), C('D', 2), C('C', 2)];
  const others = Array.from({ length: 52 }, (_, c) => c).filter((c) => !hearts.includes(c) && !lastCards.includes(c));
  const yours = hearts.slice(1);

  it('shooting the moon gives everyone else 26', () => {
    const s = lastTrick(lastCards, yours, others, { handPoints: [25, 0, 0, 0], scores: [10, 20, 30, 40] });
    const next = play(s, hearts[0]);
    expect(next.lastHand).toEqual({ points: [0, 26, 26, 26], moon: 0 });
    expect(next.scores).toEqual([10, 46, 56, 66]);
    expect(next.moonShots).toBe(1);
    expect(next.handNo).toBe(1);
    expect(next.log.some((e) => e.kind === 'moon' && e.by === 0)).toBe(true);
  });

  it('with the moon switched off, taking every point scores 26', () => {
    const s = lastTrick(lastCards, yours, others, { handPoints: [25, 0, 0, 0], config: { moon: false } });
    const next = play(s, hearts[0]);
    expect(next.lastHand).toEqual({ points: [26, 0, 0, 0], moon: null });
    expect(next.moonShots).toBe(0);
  });

  it('the jack of diamonds takes ten off when switched on', () => {
    const lead = C('D', 13);
    const last = [lead, JACK_OF_DIAMONDS, C('D', 3), C('D', 4)];
    // One heart stays out of the earlier tricks, so nobody has taken every point.
    const pool = Array.from({ length: 52 }, (_, c) => c).filter((c) => !last.includes(c) && c !== C('H', 2));
    const on = lastTrick(last, pool.slice(0, 12), pool.slice(12, 48), { handPoints: [3, 5, 10, 8], config: { jackMinusTen: true } });
    expect(play(on, lead).lastHand?.points).toEqual([-7, 5, 10, 8]);
    const off = lastTrick(last, pool.slice(0, 12), pool.slice(12, 48), { handPoints: [3, 5, 10, 8] });
    expect(play(off, lead).lastHand?.points).toEqual([3, 5, 10, 8]);
  });

  it('ends when someone reaches the target, and the lowest score wins', () => {
    const s = lastTrick(lastCards, yours, others, { handPoints: [25, 0, 0, 0], scores: [10, 80, 70, 90] });
    const next = play(s, hearts[0]);
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('win');
    expect(next.scores).toEqual([10, 106, 96, 116]);
    expect(heartsRules.score(next)).toBeGreaterThan(0);
    expect(heartsRules.result(next).outcome).toBe('win');
    expect(play(next, hearts[0])).toBe(next);
    // A shorter game ends sooner.
    const short = lastTrick(lastCards, yours, others, { handPoints: [25, 0, 0, 0], scores: [10, 30, 20, 25], config: { target: 50 } });
    const after = play(short, hearts[0]);
    expect(after.over).toBe(true);
    expect(after.outcome).toBe('win');
  });

  it('a loss when another player ends lower', () => {
    const s = lastTrick(lastCards, yours, others, { handPoints: [25, 0, 0, 0], scores: [90, 10, 20, 30], config: { moon: false } });
    const next = play(s, hearts[0]);
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('loss');
  });
});

describe('hearts: computer players', () => {
  it('throw the queen of spades when they cannot follow, and duck under the winning card', () => {
    const s = position([[C('C', 5)], [QUEEN_OF_SPADES, C('H', 2), C('D', 9)], [C('C', 3)], [C('C', 4)]], { trick: [{ by: 0, card: C('C', 10) }], turn: 1, broken: true });
    for (const level of ['medium', 'hard'] as const) expect(chooseHeartsCard(s, 1, level)).toBe(QUEEN_OF_SPADES);
    const duck = position([[C('C', 5)], [C('D', 12), C('D', 7), C('D', 3)], [C('C', 3)], [C('C', 4)]], { trick: [{ by: 0, card: C('D', 9) }], turn: 1 });
    expect(chooseHeartsCard(duck, 1, 'medium')).toBe(C('D', 7));
  });

  it('pass the queen of spades and high hearts', () => {
    const s = init('passq');
    const hand = [QUEEN_OF_SPADES, C('S', 3), C('H', 1), C('H', 13), C('C', 2), C('C', 3), C('C', 4), C('C', 5), C('D', 2), C('D', 3), C('D', 4), C('D', 5), C('D', 6)];
    const chosen = chooseHeartsPass({ ...s, hands: [s.hands[0], hand, s.hands[2], s.hands[3]] }, 1, 'medium');
    expect(chosen).toContain(QUEEN_OF_SPADES);
    expect(chosen).toContain(C('H', 1));
    expect(chosen).toHaveLength(3);
  });

  it('know who has run out of a suit', () => {
    const plays = [
      { by: 0, card: C('C', 2) },
      { by: 1, card: C('C', 9) },
      { by: 2, card: C('D', 4) },
      { by: 3, card: C('C', 5) },
    ];
    const voids = heartsVoids(plays);
    expect(voids.has('2C')).toBe(true);
    expect(voids.has('1C')).toBe(false);
  });

  it('play whole games at every level, quickly, with replays matching', () => {
    let slowest = 0;
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const seed = `full-${level}`;
      const { runtime, config } = startGame(heartsRules, seed, { level, target: 50, jackMinusTen: level === 'hard' });
      for (let k = 0; k < 600 && !runtime.getSnapshot().over; k++) {
        const s = runtime.getSnapshot().state;
        const t = performance.now();
        if (s.phase === 'pass') runtime.dispatch('PASS', { cards: chooseHeartsPass(s, 0, 'medium') });
        else runtime.dispatch('PLAY', { card: chooseHeartsCard(s, 0, 'medium') });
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
    let easyPoints = 0;
    let hardPoints = 0;
    for (let g = 0; g < 12; g++) {
      let s = init(`duel${g}`, { level: 'hard' });
      for (let k = 0; k < 1500 && !s.over; k++) s = auto(s, 'easy');
      if (s.outcome === 'win') easyWins++;
      easyPoints += s.scores[0];
      let t = init(`duel${g}`, { level: 'easy' });
      for (let k = 0; k < 1500 && !t.over; k++) t = auto(t, 'hard');
      if (t.outcome === 'win') hardWins++;
      hardPoints += t.scores[0];
    }
    expect(hardWins).toBeGreaterThan(easyWins + 6);
    expect(hardPoints).toBeLessThan(easyPoints);
  });

  it('is deterministic: same seed and actions give the same state', () => {
    const run = () => {
      let s = init('same', { level: 'hard', jackMinusTen: true });
      for (let k = 0; k < 40 && !s.over; k++) s = auto(s, 'medium');
      return s;
    };
    expect(run()).toEqual(run());
  });
});

describe('hearts: views', () => {
  it('hides the computers’ hands and the seed', () => {
    const s = init('v');
    const v = heartsRules.view!(s);
    expect(v.hands[0]).toEqual(s.hands[0]);
    for (const p of [1, 2, 3]) expect(v.hands[p].every((c) => c === -1)).toBe(true);
    expect(v.seed).toBe('');
    expect(heartsRules.soloRanked).toBe(false);
    expect(heartsRules.versus).toBeUndefined();
  });

  it('legal cards ignore whose turn it is', () => {
    const s = position([[C('D', 3), C('S', 4)], [C('C', 3)], [C('C', 4)], [C('C', 5)]], { trick: [{ by: 3, card: C('D', 9) }], turn: 1 });
    expect(heartsLegalCards(s, s.hands[0])).toEqual([C('D', 3)]);
    expect(heartsPlayable(s)).toEqual([]);
  });
});
