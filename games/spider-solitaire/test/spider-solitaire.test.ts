import { describe, expect, it } from 'vitest';
import { createRng, makeCard } from '@sagegames/engine';
import {
  SPIDER_DONE,
  SPIDER_FOUR_SUIT_DEALS,
  SPIDER_STOCK,
  spiderLayout,
  spiderDeck,
  spiderMoveCards,
  spiderRelabel,
  spiderSolitaireCanDeal,
  spiderSolitaireDeal,
  spiderSolitaireHint,
  spiderSolitaireRules as rules,
  SpiderSolitaireState,
  SpiderMove,
  solveSpider,
} from '@sagegames/game-spider-solitaire';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const c = (name: string) => {
  const rank = { A: 1, J: 11, Q: 12, K: 13 }[name.slice(0, -1)] ?? Number(name.slice(0, -1));
  return makeCard(name.slice(-1) as 'S' | 'H' | 'D' | 'C', rank);
};
/** Card names from one rank down to another in a suit: run('S', 13, 2) is K down to 2 of spades. */
const run = (suit: string, from = 13, to = 1) => Array.from({ length: from - to + 1 }, (_, i) => `${['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][from - i]}${suit}`);
const act = (s: SpiderSolitaireState, type: string, payload: unknown = {}) => {
  const a = rules.parseAction(type, payload);
  if (!a) throw new Error(`bad action ${type}`);
  return rules.reduce(s, a, 1000);
};
const play = (s: SpiderSolitaireState, m: SpiderMove) => ('deal' in m ? act(s, 'DEAL') : act(s, 'MOVE', m));
/** A made-up table: face-up cards by name per column, face-down cards as a count of filler. */
function table(up: string[][], extra: Partial<SpiderSolitaireState> = {}, down: number[] = []): SpiderSolitaireState {
  const base = rules.init('table', rules.parseConfig({ level: 'easy' }));
  return {
    ...base,
    up: Array.from({ length: 10 }, (_, i) => (up[i] ?? []).map(c)),
    down: Array.from({ length: 10 }, (_, i) => Array.from({ length: down[i] ?? 0 }, () => c('KC'))),
    stock: [],
    ...extra,
  };
}
const suitsIn = (s: SpiderSolitaireState) => new Set([...s.stock, ...s.down.flat(), ...s.up.flat()].map((x) => Math.floor(x / 13))).size;

describe('spider solitaire: setup', () => {
  it('reads the level and the switch, and rejects anything else', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', noEmptyDeal: true });
    expect(rules.parseConfig({ level: 'hard', noEmptyDeal: false })).toEqual({ level: 'hard', noEmptyDeal: false });
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
    expect(() => rules.parseConfig({ noEmptyDeal: 'no' })).toThrow();
    expect(rules.options?.map((o) => o.key)).toEqual(['level', 'noEmptyDeal']);
  });

  it('deals two packs: 54 cards in ten columns with the top ones face up, and 50 in the stock', () => {
    const s = rules.init('deal', rules.parseConfig({}));
    expect(s.down.map((d) => d.length + 1)).toEqual([6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
    expect(s.up.every((u) => u.length === 1)).toBe(true);
    expect(s.stock).toHaveLength(50);
    expect(s.down.flat().length + s.stock.length + 10).toBe(104);
  });

  it('plays with one suit on easy, two on medium and four on hard', () => {
    for (const [level, suits] of [['easy', 1], ['medium', 2], ['hard', 4]] as const) {
      const s = rules.init(`suits-${level}`, rules.parseConfig({ level }));
      expect(s.suits).toBe(suits);
      expect(suitsIn(s)).toBe(suits);
      const all = [...s.stock, ...s.down.flat(), ...s.up.flat()];
      // Every card of a suit in play appears the same number of times: 104 cards in all.
      const counts = new Map<number, number>();
      for (const x of all) counts.set(x, (counts.get(x) ?? 0) + 1);
      expect([...counts.values()].every((n) => n === 8 / suits)).toBe(true);
      expect(counts.size).toBe(13 * suits);
    }
  });

  it('deals the same cards for the same seed and different ones for another', () => {
    for (const level of ['easy', 'hard'] as const) {
      const a = rules.init('same', rules.parseConfig({ level }));
      expect(rules.init('same', rules.parseConfig({ level }))).toEqual(a);
      expect(rules.init('other', rules.parseConfig({ level })).up).not.toEqual(a.up);
    }
  });

  it('parses actions and rejects malformed ones', () => {
    expect(rules.parseAction('MOVE', { from: 3, to: 7 })).toEqual({ type: 'MOVE', payload: { from: 3, to: 7, count: 1 } });
    expect(rules.parseAction('MOVE', { from: 3, to: 7, count: 4 })).toEqual({ type: 'MOVE', payload: { from: 3, to: 7, count: 4 } });
    expect(rules.parseAction('DEAL', {})).toEqual({ type: 'DEAL', payload: {} });
    expect(rules.parseAction('MOVE', { from: 10, to: 2 })).toBeNull();
    expect(rules.parseAction('MOVE', { from: 1, to: 2, count: 0 })).toBeNull();
    expect(rules.parseAction('MOVE', { from: 1, to: 2, count: 14 })).toBeNull();
    expect(rules.parseAction('MOVE', { from: -1, to: 2 })).toBeNull();
    expect(rules.parseAction('UNDO', 5)).toBeNull();
    expect(rules.parseAction('FLY', {})).toBeNull();
  });
});

describe('spider solitaire: every deal can be won', () => {
  for (const level of ['easy', 'medium'] as const) {
    for (const noEmptyDeal of [true, false]) {
      it(`${level}${noEmptyDeal ? '' : ', deal any time'}: the solver wins each deal`, () => {
        for (let i = 0; i < 4; i++) {
          const d = spiderSolitaireDeal(`win-${level}-${i}`, rules.parseConfig({ level, noEmptyDeal }));
          expect(d.solved).toBe(true);
        }
      });
    }
  }

  it('is won by playing the solver’s moves through the game (easy and medium)', () => {
    for (const level of ['easy', 'medium'] as const) {
      let s = rules.init(`playthrough-${level}`, rules.parseConfig({ level }));
      const r = solveSpider({ down: s.down, up: s.up, stock: s.stock, done: 0 }, { noEmptyDeal: true, budget: 50000 });
      expect(r.solved).toBe(true);
      for (const m of r.moves) {
        const next = play(s, m);
        expect(next).not.toBe(s);
        s = next;
      }
      expect(s.won).toBe(true);
      expect(s.done).toHaveLength(8);
    }
  });

  it('hard deals come from the list of four-suit deals the solver won', () => {
    expect(SPIDER_FOUR_SUIT_DEALS.length).toBeGreaterThanOrEqual(100);
    expect(new Set(SPIDER_FOUR_SUIT_DEALS).size).toBe(SPIDER_FOUR_SUIT_DEALS.length);
    // A few of them, checked again (each takes the solver about half a second).
    for (const n of [SPIDER_FOUR_SUIT_DEALS[0], SPIDER_FOUR_SUIT_DEALS[SPIDER_FOUR_SUIT_DEALS.length - 1]]) {
      const p = spiderLayout(createRng(`spider-four-${n}`).shuffle(spiderDeck(4)));
      expect(solveSpider(p, { noEmptyDeal: true, budget: 8000, search: 'best' }).solved).toBe(true);
    }
  });

  it('a hard deal with its suits and columns moved round is won by the same moves, moved round', () => {
    const base = spiderLayout(createRng(`spider-four-${SPIDER_FOUR_SUIT_DEALS[0]}`).shuffle(spiderDeck(4)));
    const r = solveSpider(base, { noEmptyDeal: true, budget: 8000, search: 'best' });
    expect(r.solved).toBe(true);
    const order = [2, 0, 3, 1, 9, 4, 8, 5, 7, 6];
    const look = spiderRelabel(base, [3, 1, 0, 2], order);
    for (const noEmptyDeal of [true, false]) {
      let s: SpiderSolitaireState = { ...rules.init('look', rules.parseConfig({ level: 'hard', noEmptyDeal })), down: look.down, up: look.up, stock: look.stock };
      for (const m of r.moves) {
        const next = play(s, 'deal' in m ? m : { from: order[m.from], to: order[m.to], count: m.count });
        expect(next).not.toBe(s);
        s = next;
      }
      expect(s.won).toBe(true);
    }
  });

  it('hard deals are those listed deals, dressed differently by the seed', () => {
    const a = rules.init('hard-a', rules.parseConfig({ level: 'hard' }));
    const b = rules.init('hard-b', rules.parseConfig({ level: 'hard' }));
    expect(a.up).not.toEqual(b.up);
    expect(suitsIn(a)).toBe(4);
  });
});

describe('spider solitaire: play', () => {
  it('builds down on any suit, but only runs of one suit move together', () => {
    const s = table([['8H', '7S'], ['8D'], ['9C', '8C', '7C', '6C'], []]);
    // A 7 of spades on an 8 of diamonds.
    expect(spiderMoveCards(s, 0, 1, 1)).toEqual([c('7S')]);
    // The 8 of hearts and 7 of spades are mixed suits, so they don't move together.
    expect(spiderMoveCards(s, 0, 3, 2)).toBeNull();
    // A run of one suit moves as one, onto an empty column.
    expect(spiderMoveCards(s, 2, 3, 4)).toEqual(run('C', 9, 6).map(c));
    // An 8 doesn't go on an 8.
    expect(spiderMoveCards(s, 2, 1, 3)).toBeNull();
    const next = act(s, 'MOVE', { from: 2, to: 3, count: 4 });
    expect(next.up[3]).toEqual(run('C', 9, 6).map(c));
    expect(next.up[2]).toEqual([]);
    expect(next.moves).toBe(1);
    expect(next.score).toBe(s.score - 1);
  });

  it('turns over the card under the last face-up one', () => {
    const s = table([['5H'], ['6S']], {}, [2]);
    const next = act(s, 'MOVE', { from: 0, to: 1 });
    expect(next.down[0]).toHaveLength(1);
    expect(next.up[0]).toEqual([c('KC')]);
    expect(next.last[0].flipped).toBe(c('KC'));
  });

  it('takes off a finished run by itself and scores it', () => {
    const s = table([run('S', 13, 2), ['AS'], ['5D']], {}, [0, 0, 0]);
    const next = act(s, 'MOVE', { from: 1, to: 0 });
    expect(next.up[0]).toEqual([]);
    expect(next.done).toEqual([c('KS')]);
    expect(next.score).toBe(s.score - 1 + 100);
    expect(next.last.map((st) => [st.to, st.auto])).toEqual([[0, false], [SPIDER_DONE, true]]);
  });

  it('leaves the state alone on an illegal move', () => {
    const s = table([['8H'], ['3S']]);
    expect(act(s, 'MOVE', { from: 0, to: 1 })).toBe(s);
    expect(act(s, 'MOVE', { from: 4, to: 1 })).toBe(s);
    expect(act(s, 'MOVE', { from: 0, to: 0 })).toBe(s);
    expect(act(s, 'DEAL')).toBe(s);
  });

  it('deals a card onto every column, but not over an empty column unless the switch is off', () => {
    const s = rules.init('deal', rules.parseConfig({}));
    const dealt = act(s, 'DEAL');
    expect(dealt.stock).toHaveLength(40);
    expect(dealt.up.every((u) => u.length === 2)).toBe(true);
    expect(dealt.last.map((st) => [st.from, st.to])).toEqual(Array.from({ length: 10 }, (_, col) => [SPIDER_STOCK, col]));
    const gap = { ...s, up: s.up.map((u, i) => (i === 4 ? [] : u)), down: s.down.map((d, i) => (i === 4 ? [] : d)) };
    expect(spiderSolitaireCanDeal(gap)).toBe(false);
    expect(act(gap, 'DEAL')).toBe(gap);
    const loose = { ...gap, noEmptyDeal: false };
    expect(spiderSolitaireCanDeal(loose)).toBe(true);
    expect(act(loose, 'DEAL').up[4]).toHaveLength(1);
  });

  it('undoes moves and deals one at a time', () => {
    const s = rules.init('undo', rules.parseConfig({}));
    const a = act(s, 'DEAL');
    const b = act(a, 'UNDO');
    expect(b.up).toEqual(s.up);
    expect(b.stock).toEqual(s.stock);
    expect(b.undos).toBe(1);
    expect(act(s, 'UNDO')).toBe(s);
  });

  it('hints a legal move from what is in sight, and charges for it', () => {
    const s = rules.init('hint', rules.parseConfig({ level: 'medium' }));
    const hinted = act(s, 'HINT');
    expect(hinted.hint).not.toBeNull();
    expect(hinted.hintsUsed).toBe(1);
    expect(hinted.score).toBe(s.score - 10);
    const h = hinted.hint!;
    expect(play(s, h)).not.toBe(s);
    // The hint reads nothing hidden: the same table with other face-down cards gets the same hint.
    const masked = { ...s, down: s.down.map((d) => d.map(() => c('AH'))), stock: s.stock.map(() => c('AH')) };
    expect(spiderSolitaireHint(masked)).toEqual(h);
  });

  it('notices when no move is left', () => {
    // After the ace goes on the two, nothing fits anywhere: no card has one a rank higher to go on.
    const s = table([['AS'], ['2H'], ['3D'], ['5D'], ['7D'], ['9D'], ['JD'], ['KD'], ['5S'], ['7S']], {}, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    expect(s.stuck).toBe(false);
    const next = act(s, 'MOVE', { from: 0, to: 1 });
    expect(next.up[0]).toEqual([c('KC')]);
    expect(next.stuck).toBe(true);
    // With cards left in the stock, there is still a deal.
    expect(act({ ...s, stock: s.up.map((u) => u[0]) }, 'MOVE', { from: 0, to: 1 }).stuck).toBe(false);
  });

  it('wins when the eighth run is taken off', () => {
    const s = table([run('H', 13, 2), ['AH']], { done: [0, 13, 26, 39, 0, 13, 26].map((x) => x + 12) }, [0, 0]);
    const won = act(s, 'MOVE', { from: 1, to: 0 });
    expect(won.won).toBe(true);
    expect(won.over).toBe(true);
    expect(won.wonAtMs).toBe(1000);
    expect(rules.progress(won)).toBe(1);
    expect(act(won, 'UNDO')).toBe(won);
    const r = rules.result(won);
    expect(r.won).toBe(true);
    expect(rules.achievements.find((a) => a.id === 'spider_win')!.earned(r)).toBe(true);
    expect(rules.achievements.find((a) => a.id === 'spider_clean')!.earned(r)).toBe(true);
  });

  it('hides the stock, the face-down cards, the seed and the undo positions', () => {
    const s = act(rules.init('view', rules.parseConfig({})), 'DEAL');
    const v = rules.view!(s, 0) as SpiderSolitaireState;
    expect(v.seed).toBe('');
    expect(v.stock.every((x) => x === -1)).toBe(true);
    expect(v.down.flat().every((x) => x === -1)).toBe(true);
    expect(v.history.every((h) => h === '')).toBe(true);
    expect(v.up).toEqual(s.up);
    expect(rules.soloRanked).toBe(false);
  });

  it('replays to the same table and score', () => {
    const seed = 'replay';
    const { runtime, clock, config } = startGame(rules, seed, { level: 'easy' });
    for (let i = 0; i < 6; i++) {
      clock.wait(400);
      const s = runtime.getSnapshot().state;
      const h = spiderSolitaireHint(s);
      if (!h) break;
      if ('deal' in h) runtime.dispatch('DEAL', {});
      else runtime.dispatch('MOVE', h);
    }
    clock.wait(400);
    runtime.dispatch('UNDO', {});
    expectReplayMatches(runtime, seed, config);
  });
});
