import { describe, expect, it } from 'vitest';
import { makeCard } from '@sagegames/engine';
import {
  chooseRummyAction,
  flipRummy,
  rummyBestMelds,
  rummyCanLayOff,
  rummyHandPoints,
  RummyLevel,
  RummyMeld,
  rummyMeldKind,
  rummyOptions,
  rummyRules,
  rummySortMeld,
  RummyState,
} from '@sagegames/game-rummy';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const C = makeCard;
const init = (seed: string, config: Record<string, unknown> = {}) => rummyRules.init(seed, rummyRules.parseConfig(config));
const go = (s: RummyState, type: string, payload: unknown) => rummyRules.reduce(s, rummyRules.parseAction(type, payload)!, 0);

/** Your move as the given level would choose it. */
function auto(s: RummyState, level: RummyLevel): RummyState {
  return rummyRules.reduce(s, chooseRummyAction(s, 0, level)!, 0);
}

/** A position in the middle of a round: your turn, after you have drawn unless `phase` says otherwise. */
function position(
  hands: number[][],
  opts: { melds?: RummyMeld[]; stock?: number[]; discard?: number[]; phase?: 'draw' | 'play'; melded?: boolean[]; scores?: number[]; taken?: number | null; config?: Record<string, unknown>; turnovers?: number } = {}
): RummyState {
  const base = init('set', opts.config);
  return {
    ...base,
    hands,
    melds: opts.melds ?? [],
    stock: opts.stock ?? [C('C', 2), C('C', 3), C('C', 4), C('D', 9), C('D', 10)],
    discard: opts.discard ?? [C('D', 13)],
    phase: opts.phase ?? 'play',
    turn: 0,
    taken: opts.taken ?? null,
    melded: opts.melded ?? [false, false],
    scores: opts.scores ?? [0, 0],
    turnovers: opts.turnovers ?? 0,
    log: [],
    logCount: 0,
  };
}

describe('rummy: config and deal', () => {
  it('defaults to medium, game to 100, aces high or low and rummy doubled', () => {
    expect(rummyRules.parseConfig({})).toEqual({ level: 'medium', target: 100, aceHigh: true, rummyDouble: true });
    expect(rummyRules.parseConfig({ target: 50, aceHigh: false, rummyDouble: false, level: 'hard' })).toEqual({ level: 'hard', target: 50, aceHigh: false, rummyDouble: false });
    expect(() => rummyRules.parseConfig({ target: 70 })).toThrow();
  });

  it('deals ten cards each, turns one up and you draw first', () => {
    const s = init('deal');
    expect(s.hands.map((h) => h.length)).toEqual([10, 10]);
    expect(s.discard.length).toBe(1);
    expect(s.stock.length).toBe(31);
    expect(new Set([...s.hands.flat(), ...s.stock, ...s.discard]).size).toBe(52);
    expect(s.turn).toBe(0);
    expect(s.phase).toBe('draw');
    expect(rummyOptions(s)).toEqual({ draw: true, takeDiscard: true, discard: [] });
  });

  it('parses actions and rejects bad ones', () => {
    const p = rummyRules.parseAction;
    expect(p('DRAW', { from: 'stock' })).toEqual({ type: 'DRAW', payload: { from: 'stock' } });
    expect(p('DRAW', { from: 'deck' })).toBeNull();
    expect(p('MELD', { cards: [1, 2] })).toBeNull();
    expect(p('MELD', { cards: [1, 1, 2] })).toBeNull();
    expect(p('MELD', { cards: [1, 2, 60] })).toBeNull();
    expect(p('LAYOFF', { card: 3, meld: 1.5 })).toBeNull();
    expect(p('DISCARD', { card: -1 })).toBeNull();
    expect(p('PLAY', { card: 3 })).toBeNull();
    expect(p('DISCARD', null)).toBeNull();
  });
});

describe('rummy: melds', () => {
  it('knows sets and runs, with the ace high or low', () => {
    expect(rummyMeldKind([C('S', 7), C('H', 7), C('D', 7)], true)).toBe('set');
    expect(rummyMeldKind([C('S', 7), C('H', 7)], true)).toBeNull();
    expect(rummyMeldKind([C('H', 5), C('H', 7), C('H', 6)], true)).toBe('run');
    expect(rummyMeldKind([C('H', 5), C('S', 6), C('H', 7)], true)).toBeNull();
    expect(rummyMeldKind([C('H', 1), C('H', 2), C('H', 3)], true)).toBe('run');
    expect(rummyMeldKind([C('H', 12), C('H', 13), C('H', 1)], true)).toBe('run');
    expect(rummyMeldKind([C('H', 13), C('H', 1), C('H', 2)], true)).toBeNull();
    // Aces low only.
    expect(rummyMeldKind([C('H', 12), C('H', 13), C('H', 1)], false)).toBeNull();
    expect(rummyMeldKind([C('H', 1), C('H', 2), C('H', 3)], false)).toBe('run');
    expect(rummySortMeld([C('S', 1), C('S', 13), C('S', 12)], true)).toEqual([C('S', 12), C('S', 13), C('S', 1)]);
  });

  it('lays off a fourth card on a set and the next card at either end of a run', () => {
    const set: RummyMeld = { cards: [C('S', 9), C('H', 9), C('D', 9)], kind: 'set', owner: 1 };
    const run: RummyMeld = { cards: [C('C', 4), C('C', 5), C('C', 6)], kind: 'run', owner: 1 };
    expect(rummyCanLayOff(set, C('C', 9), true)).toBe(true);
    expect(rummyCanLayOff({ ...set, cards: [...set.cards, C('C', 9)] }, C('C', 9), true)).toBe(false);
    expect(rummyCanLayOff(run, C('C', 3), true)).toBe(true);
    expect(rummyCanLayOff(run, C('C', 7), true)).toBe(true);
    expect(rummyCanLayOff(run, C('C', 8), true)).toBe(false);
    expect(rummyCanLayOff(run, C('H', 7), true)).toBe(false);
  });

  it('finds the melds that leave the fewest points', () => {
    // 7♠ and 8♠ could go in the run or the sets: two sets leave least (5♠, 6♠ and K♣).
    const hand = [C('S', 5), C('S', 6), C('S', 7), C('H', 7), C('D', 7), C('S', 8), C('H', 8), C('D', 8), C('C', 13)];
    const best = rummyBestMelds(hand, true);
    expect(rummyHandPoints(best.deadwood)).toBe(5 + 6 + 10);
    expect(best.melds.length).toBe(2);
    // With a table meld, a leftover card that fits counts as laid off.
    const table: RummyMeld[] = [{ cards: [C('C', 10), C('C', 11), C('C', 12)], kind: 'run', owner: 1 }];
    expect(rummyBestMelds(hand, true, table).layoffs).toContain(C('C', 13));
  });
});

describe('rummy: a turn', () => {
  it('draw, then meld, lay off and discard; the computer then plays its turn', () => {
    let s = init('turn');
    expect(go(s, 'DISCARD', { card: s.hands[0][0] })).toBe(s);
    const top = s.discard[0];
    s = go(s, 'DRAW', { from: 'discard' });
    expect(s.hands[0]).toContain(top);
    expect(s.phase).toBe('play');
    expect(s.taken).toBe(top);
    // The card just taken can't go straight back.
    expect(go(s, 'DISCARD', { card: top })).toBe(s);
    expect(go(s, 'DRAW', { from: 'stock' })).toBe(s);
    const other = s.hands[0].find((c) => c !== top)!;
    const after = go(s, 'DISCARD', { card: other });
    expect(after.turn).toBe(0);
    expect(after.phase).toBe('draw');
    expect(after.log.some((e) => e.by === 1 && e.kind === 'discard')).toBe(true);
    expect(after.hands[1].length + after.melds.filter((m) => m.owner === 1).flatMap((m) => m.cards).length).toBeGreaterThanOrEqual(10);
  });

  it('rejects melds that are not sets or runs and lay-offs that do not fit', () => {
    const s = position([[C('S', 5), C('S', 6), C('H', 8), C('D', 2)], [C('C', 9), C('C', 10)]], { melds: [{ cards: [C('H', 9), C('H', 10), C('H', 11)], kind: 'run', owner: 1 }] });
    expect(go(s, 'MELD', { cards: [C('S', 5), C('S', 6), C('H', 8)] })).toBe(s);
    expect(go(s, 'LAYOFF', { card: C('S', 5), meld: 0 })).toBe(s);
    expect(go(s, 'LAYOFF', { card: C('H', 8), meld: 3 })).toBe(s);
    const laid = go(s, 'LAYOFF', { card: C('H', 8), meld: 0 });
    expect(laid.melds[0].cards).toEqual([C('H', 8), C('H', 9), C('H', 10), C('H', 11)]);
    expect(laid.hands[0]).not.toContain(C('H', 8));
    expect(laid.turn).toBe(0);
  });

  it('turns the discard pile over when the stock runs out, and voids the round after two turnovers', () => {
    const pile = [C('C', 2), C('C', 7), C('D', 4), C('H', 12)];
    const s = position([[C('S', 5), C('S', 9)], [C('C', 9), C('C', 11)]], { stock: [], discard: pile, phase: 'draw' });
    const t = go(s, 'DRAW', { from: 'stock' });
    expect(t.log.some((e) => e.kind === 'turnover')).toBe(true);
    // The oldest discard is the next card drawn.
    expect(t.hands[0]).toContain(C('C', 2));
    const v = go({ ...s, turnovers: 2 }, 'DRAW', { from: 'stock' });
    expect(v.log.some((e) => e.kind === 'void')).toBe(true);
    expect(v.scores).toEqual([0, 0]);
    expect(v.roundNo).toBe(1);
  });
});

describe('rummy: scoring', () => {
  const left = [C('C', 13), C('C', 9), C('D', 1)]; // 10 + 9 + 1

  it('going out scores the other hand; all in one turn is rummy and doubles', () => {
    const s = position([[C('S', 5), C('S', 6), C('S', 7), C('H', 9)], left]);
    const melded = go(s, 'MELD', { cards: [C('S', 7), C('S', 5), C('S', 6)] });
    expect(melded.melds[0].cards).toEqual([C('S', 5), C('S', 6), C('S', 7)]);
    const out = go(melded, 'DISCARD', { card: C('H', 9) });
    expect(out.lastRound).toEqual({ winner: 0, points: 40, rummy: true, left });
    expect(out.scores).toEqual([40, 0]);
    expect(out.rummies).toBe(1);
    expect(out.roundNo).toBe(1);
  });

  it('no double after an earlier meld, or with the switch off', () => {
    const earlier = position([[C('S', 5), C('S', 6), C('S', 7), C('H', 9)], left], { melded: [true, false] });
    const a = go(go(earlier, 'MELD', { cards: [C('S', 5), C('S', 6), C('S', 7)] }), 'DISCARD', { card: C('H', 9) });
    expect(a.lastRound).toMatchObject({ winner: 0, points: 20, rummy: false });
    const off = position([[C('S', 5), C('S', 6), C('S', 7), C('H', 9)], left], { config: { rummyDouble: false } });
    const b = go(go(off, 'MELD', { cards: [C('S', 5), C('S', 6), C('S', 7)] }), 'DISCARD', { card: C('H', 9) });
    expect(b.lastRound).toMatchObject({ winner: 0, points: 20, rummy: true });
  });

  it('a meld or lay-off that empties the hand goes out with no discard', () => {
    const s = position([[C('S', 5), C('S', 6), C('S', 7)], left], { melded: [true, false] });
    const out = go(s, 'MELD', { cards: [C('S', 5), C('S', 6), C('S', 7)] });
    expect(out.lastRound).toMatchObject({ winner: 0, points: 20 });
    const lay = position([[C('S', 8)], left], { melded: [true, false], melds: [{ cards: [C('S', 5), C('S', 6), C('S', 7)], kind: 'run', owner: 1 }] });
    expect(go(lay, 'LAYOFF', { card: C('S', 8), meld: 0 }).scores).toEqual([20, 0]);
  });

  it('the first to the target wins the game', () => {
    const s = position([[C('S', 5), C('S', 6), C('S', 7), C('H', 9)], left], { scores: [70, 55] });
    const end = go(go(s, 'MELD', { cards: [C('S', 5), C('S', 6), C('S', 7)] }), 'DISCARD', { card: C('H', 9) });
    expect(end.over).toBe(true);
    expect(end.outcome).toBe('win');
    expect(end.scores).toEqual([110, 55]);
    expect(rummyRules.score(end)).toBeGreaterThan(0);
    const r = rummyRules.result(end);
    const earned = rummyRules.achievements!.filter((a) => a.earned(r)).map((a) => a.id);
    expect(earned).toEqual(['rummy_first_win', 'rummy_rummy']);
    const shut = go(go({ ...s, scores: [70, 0] }, 'MELD', { cards: [C('S', 5), C('S', 6), C('S', 7)] }), 'DISCARD', { card: C('H', 9) });
    expect(rummyRules.achievements!.filter((a) => a.earned(rummyRules.result(shut))).map((a) => a.id)).toContain('rummy_shutout');
  });
});

describe('rummy: computer player', () => {
  const cpu = (s: RummyState) => ({ ...s, turn: 1 });

  it('takes a discard that completes a meld and keeps its melds', () => {
    const hand = [C('S', 9), C('S', 10), C('H', 2), C('D', 6), C('C', 13)];
    for (const level of ['medium', 'hard'] as const) {
      const s = cpu(position([[C('H', 5)], hand], { phase: 'draw', discard: [C('C', 3), C('S', 11)], config: { level } }));
      expect(chooseRummyAction(s, 1, level)).toEqual({ type: 'DRAW', payload: { from: 'discard' } });
    }
    const play = cpu(position([[C('H', 5)], [C('S', 9), C('S', 10), C('S', 11), C('H', 2), C('C', 13)]]));
    expect(chooseRummyAction(play, 1, 'medium')).toEqual({ type: 'MELD', payload: { cards: [C('S', 9), C('S', 10), C('S', 11)] } });
  });

  it('discards high deadwood, and hard won’t feed a meld on the table', () => {
    const hand = [C('H', 2), C('C', 13), C('D', 12)];
    const s = cpu(position([[C('H', 5)], hand]));
    const medium = chooseRummyAction(s, 1, 'medium');
    expect(medium!.type).toBe('DISCARD');
    expect([C('C', 13), C('D', 12)]).toContain((medium!.payload as { card: number }).card);
    const table: RummyMeld[] = [{ cards: [C('C', 10), C('C', 11), C('C', 12)], kind: 'run', owner: 0 }];
    const hard = cpu(position([[C('H', 5)], hand], { melds: table, config: { level: 'hard' } }));
    // K♣ would be laid off by the hard computer itself; otherwise it keeps the card off the pile.
    const pick = chooseRummyAction(hard, 1, 'hard')!;
    expect(pick).toEqual({ type: 'LAYOFF', payload: { card: C('C', 13), meld: 0 } });
  });

  it('play whole games at every level, quickly, with replays matching', () => {
    let slowest = 0;
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const seed = `full-${level}`;
      const { runtime, config } = startGame(rummyRules, seed, { level, target: 50, aceHigh: level !== 'easy' });
      for (let k = 0; k < 1500 && !runtime.getSnapshot().over; k++) {
        const s = runtime.getSnapshot().state;
        const a = chooseRummyAction(s, 0, 'medium')!;
        const t = performance.now();
        runtime.dispatch(a.type, a.payload);
        slowest = Math.max(slowest, performance.now() - t);
      }
      expect(runtime.getSnapshot().over).toBe(true);
      const end = runtime.getSnapshot().state;
      expect(new Set([...end.hands.flat(), ...end.stock, ...end.discard, ...end.melds.flatMap((m) => m.cards)]).size).toBe(52);
      expectReplayMatches(runtime, seed, config);
    }
    expect(slowest).toBeLessThan(100);
  });

  it('easy loses to hard over a run of seeded games', () => {
    let easyWins = 0;
    let hardWins = 0;
    for (let g = 0; g < 10; g++) {
      let s = init(`duel${g}`, { level: 'hard', target: 50 });
      for (let k = 0; k < 3000 && !s.over; k++) s = auto(s, 'easy');
      if (s.outcome === 'win') easyWins++;
      let t = init(`duel${g}`, { level: 'easy', target: 50 });
      for (let k = 0; k < 3000 && !t.over; k++) t = auto(t, 'hard');
      if (t.outcome === 'win') hardWins++;
    }
    expect(hardWins).toBeGreaterThan(easyWins + 5);
  });

  it('is deterministic: same seed and actions give the same state', () => {
    const run = () => {
      let s = init('same', { level: 'hard' });
      for (let k = 0; k < 60 && !s.over; k++) s = auto(s, 'medium');
      return s;
    };
    expect(run()).toEqual(run());
  });
});

describe('rummy: versus and views', () => {
  it('two people take turns, each seeing the game from their side', () => {
    const v = rummyRules.versus!;
    let s = init('vs');
    const a = v.ply(s, { type: 'DRAW', payload: { from: 'stock' } })!;
    expect(a.turnOver).toBe(false);
    const card = a.state.hands[0][0];
    const b = v.ply(a.state, { type: 'DISCARD', payload: { card } })!;
    expect(b.turnOver).toBe(true);
    expect(b.state.turn).toBe(1);
    expect(b.state.hands[1].length).toBe(10);
    const flipped = v.flip(b.state);
    expect(flipped.turn).toBe(0);
    expect(flipped.hands[0]).toEqual(b.state.hands[1]);
    expect(flipRummy(flipped)).toEqual(b.state);
    expect(v.ply(b.state, { type: 'DRAW', payload: { from: 'stock' } })).toBeNull();
    expect(v.outcome(s)).toBeNull();
    // Play a whole game between two medium players.
    s = init('vs-game', { target: 50 });
    for (let k = 0; k < 4000 && !s.over; k++) {
      const r = v.ply(s, chooseRummyAction(s, 0, 'medium')!)!;
      expect(r).not.toBeNull();
      s = r.turnOver && !r.state.over ? v.flip(r.state) : r.state;
    }
    expect(s.over).toBe(true);
    expect(v.outcome(s)).not.toBeNull();
  });

  it('hides the other hand, the stock and the seed', () => {
    const s = init('v');
    const view = rummyRules.view!(s);
    expect(view.hands[0]).toEqual(s.hands[0]);
    expect(view.hands[1].every((c) => c === -1)).toBe(true);
    expect(view.stock.every((c) => c === -1)).toBe(true);
    expect(view.discard).toEqual(s.discard);
    expect(view.seed).toBe('');
    expect(rummyRules.soloRanked).toBe(false);
  });
});
