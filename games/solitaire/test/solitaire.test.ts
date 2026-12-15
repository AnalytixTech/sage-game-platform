import { describe, expect, it } from 'vitest';
import {
  SOL_FOUNDATION,
  SOL_STOCK,
  SOL_WASTE,
  solitaireCanFinish,
  solitaireDeal,
  solitaireHint,
  solitaireMoveCards,
  solitaireRedeals,
  solitaireRules as rules,
  SolitaireState,
  solveKlondike,
} from '@sagegames/game-solitaire';
import { makeCard } from '@sagegames/engine';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const c = (name: string) => {
  const rank = { A: 1, J: 11, Q: 12, K: 13 }[name.slice(0, -1)] ?? Number(name.slice(0, -1));
  return makeCard(name.slice(-1) as 'S' | 'H' | 'D' | 'C', rank);
};
const act = (s: SolitaireState, type: string, payload: unknown = {}) => {
  const a = rules.parseAction(type, payload);
  if (!a) throw new Error(`bad action ${type}`);
  return rules.reduce(s, a, 1000);
};
const empty7 = () => Array.from({ length: 7 }, () => [] as number[]);
/** A made-up table: columns given as [down, up] card names. */
function table(cols: Array<[string[], string[]]>, extra: Partial<SolitaireState> = {}): SolitaireState {
  const base = rules.init('table', rules.parseConfig({ level: 'easy' }));
  const down = empty7();
  const up = empty7();
  cols.forEach(([d, u], i) => {
    down[i] = d.map(c);
    up[i] = u.map(c);
  });
  return { ...base, down, up, stock: [], waste: [], foundations: [0, 0, 0, 0], ...extra };
}
const allCards = (s: SolitaireState) => [...s.stock, ...s.waste, ...s.down.flat(), ...s.up.flat()];

describe('solitaire: setup', () => {
  it('reads the level and the two switches, and rejects anything else', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', drawThree: false, unlimitedPasses: true });
    expect(rules.parseConfig({ level: 'hard', drawThree: true, unlimitedPasses: false })).toEqual({ level: 'hard', drawThree: true, unlimitedPasses: false });
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
    expect(() => rules.parseConfig({ drawThree: 'yes' })).toThrow();
    expect(rules.options?.map((o) => o.key)).toEqual(['level', 'drawThree', 'unlimitedPasses']);
  });

  it('deals 28 cards into seven columns, the top of each face up, and 24 into the stock', () => {
    const s = rules.init('deal', rules.parseConfig({}));
    expect(s.down.map((d) => d.length)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(s.up.map((u) => u.length)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(s.stock).toHaveLength(24);
    expect(new Set(allCards(s)).size).toBe(52);
  });

  it('deals the same cards for the same seed and different ones for another', () => {
    const a = rules.init('same', rules.parseConfig({}));
    expect(rules.init('same', rules.parseConfig({}))).toEqual(a);
    expect(rules.init('other', rules.parseConfig({})).stock).not.toEqual(a.stock);
  });

  it('parses actions and rejects malformed ones', () => {
    expect(rules.parseAction('MOVE', { from: 7, to: 2 })).toEqual({ type: 'MOVE', payload: { from: 7, to: 2, count: 1 } });
    expect(rules.parseAction('MOVE', { from: 0, to: 3, count: 4 })).toEqual({ type: 'MOVE', payload: { from: 0, to: 3, count: 4 } });
    expect(rules.parseAction('MOVE', { from: 13, to: 2 })).toBeNull();
    expect(rules.parseAction('MOVE', { from: 0, to: 2, count: 0 })).toBeNull();
    expect(rules.parseAction('MOVE', { from: -1, to: 2 })).toBeNull();
    expect(rules.parseAction('MOVE', null)).toBeNull();
    expect(rules.parseAction('DRAW', {})).toEqual({ type: 'DRAW', payload: {} });
    expect(rules.parseAction('DRAW', 5)).toBeNull();
    expect(rules.parseAction('FLY', {})).toBeNull();
  });
});

describe('solitaire: every deal can be won', () => {
  for (const level of ['easy', 'medium', 'hard'] as const) {
    for (const [drawThree, unlimitedPasses] of [[false, true], [true, true], [false, false], [true, false]]) {
      it(`${level}, draw ${drawThree ? 'three' : 'one'}, ${unlimitedPasses ? 'unlimited' : 'limited'} passes`, () => {
        for (let i = 0; i < 3; i++) {
          const config = rules.parseConfig({ level, drawThree, unlimitedPasses });
          const s = rules.init(`win-${level}-${i}`, config);
          const r = solveKlondike(
            { down: s.down, up: s.up, stock: s.stock, waste: s.waste, foundations: s.foundations, passes: 0 },
            { draw: drawThree ? 3 : 1, redeals: solitaireRedeals(config), budget: 50_000 }
          );
          expect(r.solved).toBe(true);
        }
      });
    }
  }

  it('gives hard deals that take the solver a longer search than easy ones', () => {
    let easy = 0;
    let hard = 0;
    for (let i = 0; i < 6; i++) {
      easy += solitaireDeal(`grade${i}`, rules.parseConfig({ level: 'easy' })).nodes;
      hard += solitaireDeal(`grade${i}`, rules.parseConfig({ level: 'hard' })).nodes;
    }
    expect(hard).toBeGreaterThan(easy * 2);
  });
});

describe('solitaire: moves', () => {
  it('builds down in alternating colours and lets only a king fill an empty column', () => {
    const s = table([[[], ['9S']], [['2D'], ['8H']], [[], ['8C']], [[], []], [[], ['KD', 'QS']]]);
    expect(solitaireMoveCards(s, 1, 0, 1)).toEqual([c('8H')]);
    expect(solitaireMoveCards(s, 2, 0, 1)).toBeNull(); // same colour
    expect(solitaireMoveCards(s, 0, 3, 1)).toBeNull(); // not a king
    expect(solitaireMoveCards(s, 4, 3, 2)).toEqual([c('KD'), c('QS')]);
    const next = act(s, 'MOVE', { from: 1, to: 0 });
    expect(next.up[0]).toEqual([c('9S'), c('8H')]);
    // The face-down card underneath turns over and scores.
    expect(next.up[1]).toEqual([c('2D')]);
    expect(next.last[0]).toMatchObject({ from: 1, to: 0, flipped: c('2D') });
    expect(next.score).toBe(5);
  });

  it('leaves the state alone on an illegal move', () => {
    const s = table([[[], ['9S']], [[], ['8C']]]);
    expect(act(s, 'MOVE', { from: 1, to: 0 })).toBe(s);
    expect(act(s, 'MOVE', { from: 0, to: 0 })).toBe(s);
    expect(act(s, 'MOVE', { from: 0, to: 1, count: 3 })).toBe(s);
    expect(act(s, 'MOVE', { from: SOL_WASTE, to: 1 })).toBe(s);
    expect(act(s, 'MOVE', { from: 0, to: SOL_STOCK })).toBe(s);
  });

  it('builds the foundations up by suit, and sends safe cards up by itself', () => {
    const s = table([[[], ['9S', '8H']], [[], ['AS']], [[], ['3H']]], { foundations: [0, 1, 0, 0] });
    const next = act(s, 'MOVE', { from: 1, to: SOL_FOUNDATION + 2 }); // any foundation: the ace goes to its suit
    expect(next.foundations[0]).toBe(1);
    expect(next.last[0]).toMatchObject({ to: SOL_FOUNDATION, auto: false });
    expect(act(s, 'MOVE', { from: 2, to: SOL_FOUNDATION })).toBe(s); // 3H needs the 2H first
    // A two is always safe: it goes up after any move.
    const two = table([[[], ['9S']], [[], ['2H']], [[], ['5C']], [[], ['8H']]], { foundations: [0, 1, 0, 0] });
    const moved = act(two, 'MOVE', { from: 3, to: 0 });
    expect(moved.foundations[1]).toBe(2);
    expect(moved.last.at(-1)).toMatchObject({ from: 1, auto: true, cards: [c('2H')] });
  });

  it('turns one card or three from the stock, then the waste back over', () => {
    const stock = [c('5D'), c('6D'), c('7D'), c('8D')];
    const one = act(table([[[], ['KS']]], { stock }), 'DRAW');
    expect(one.waste).toEqual([c('8D')]);
    const three = act(table([[[], ['KS']]], { stock, drawThree: true }), 'DRAW');
    expect(three.waste).toEqual([c('8D'), c('7D'), c('6D')]);
    let s = table([[[], ['KS']]], { stock: [c('5D'), c('6D')] });
    s = act(act(s, 'DRAW'), 'DRAW');
    expect(s.stock).toEqual([]);
    s = act(s, 'DRAW');
    expect(s.stock).toEqual([c('5D'), c('6D')]);
    expect(s.passes).toBe(1);
    expect(s.score).toBe(-50);
  });

  it('allows one pass with draw one, and three with draw three, when passes are limited', () => {
    let one = table([[[], ['KS']]], { stock: [c('5D')], unlimitedPasses: false });
    one = act(one, 'DRAW');
    expect(act(one, 'DRAW')).toBe(one);
    let three = table([[[], ['KS']]], { stock: [c('5D')], unlimitedPasses: false, drawThree: true });
    for (let pass = 0; pass < 3; pass++) {
      three = act(three, 'DRAW');
      if (pass < 2) three = act(three, 'DRAW');
    }
    expect(three.passes).toBe(2);
    expect(act(three, 'DRAW')).toBe(three);
    expect(three.score).toBe(0); // no charge for passes when they are limited
    expect(three.stuck).toBe(true);
  });

  it('undoes moves one at a time', () => {
    const s0 = rules.init('undo', rules.parseConfig({}));
    const s1 = act(s0, 'DRAW');
    const s2 = act(s1, 'DRAW');
    const u1 = act(s2, 'UNDO');
    expect(u1.waste).toEqual(s1.waste);
    expect(u1.stock).toEqual(s1.stock);
    const u2 = act(u1, 'UNDO');
    expect(u2.up).toEqual(s0.up);
    expect(u2.stock).toEqual(s0.stock);
    expect(u2.undos).toBe(2);
    expect(act(u2, 'UNDO')).toBe(u2);
  });

  it('hints from what is in sight, and charges for it', () => {
    const s = table([[[], ['9S']], [['2C'], ['8H']]], { stock: [c('5D')] });
    const h = act(s, 'HINT');
    expect(h.hint).toEqual({ from: 1, to: 0, count: 1 });
    expect(h.hintsUsed).toBe(1);
    expect(h.score).toBe(-20);
    expect(solitaireHint(table([[[], ['9S']]], { stock: [c('5D')] }))).toEqual({ draw: true });
    expect(act(h, 'MOVE', { from: 1, to: 0 }).hint).toBeNull();
  });

  it('finishes by itself once every card is showing, and wins', () => {
    const foundations = [12, 12, 13, 11];
    const s = table([[[], ['KS']], [[], ['KH', 'QC']], [[], ['KC']]], { foundations });
    expect(solitaireCanFinish(s)).toBe(true);
    const done = act(s, 'FINISH');
    expect(done.won).toBe(true);
    expect(done.over).toBe(true);
    expect(rules.isOver(done)).toBe(true);
    expect(done.foundations).toEqual([13, 13, 13, 13]);
    expect(rules.score(done)).toBeGreaterThan(500);
    expect(rules.result(done)).toMatchObject({ won: true, foundationCards: 52 });
    expect(rules.achievements!.find((a) => a.id === 'solitaire_win')!.earned(rules.result(done), rules.score(done))).toBe(true);
    expect(act(done, 'DRAW')).toBe(done);
  });
});

describe('solitaire: views and replay', () => {
  it('hides the stock, face-down cards, the seed and the undo positions', () => {
    const s = act(rules.init('view', rules.parseConfig({})), 'DRAW');
    const v = rules.view!(s);
    expect(v.stock.every((x) => x === -1)).toBe(true);
    expect(v.down.flat().every((x) => x === -1)).toBe(true);
    expect(v.down.map((d) => d.length)).toEqual(s.down.map((d) => d.length));
    expect(v.history).toEqual(['']);
    expect(v.seed).toBe('');
    expect(v.up).toEqual(s.up);
    expect(v.waste).toEqual(s.waste);
    expect(rules.soloRanked).toBe(false);
  });

  it('replays to the same table and score', () => {
    const seed = 'replay';
    const { runtime, clock, config } = startGame(rules, seed, { level: 'easy' });
    for (let i = 0; i < 40 && !runtime.getSnapshot().over; i++) {
      clock.wait(400);
      const s = runtime.getSnapshot().state;
      const hint = solitaireHint(s);
      if (!hint) break;
      if ('draw' in hint) runtime.dispatch('DRAW', {});
      else runtime.dispatch('MOVE', hint);
      if (i % 7 === 3) runtime.dispatch('UNDO', {});
    }
    expectReplayMatches(runtime, seed, config);
  });
});
