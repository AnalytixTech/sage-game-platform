import { describe, expect, it } from 'vitest';
import {
  FC_CELL,
  FC_FOUNDATION,
  freecellCanFinish,
  freecellDeal,
  freecellHint,
  freecellMoveCards,
  freecellMoveLimit,
  freecellRules as rules,
  FreecellState,
  solveFreecell,
} from '@sagegames/game-freecell';
import { makeCard } from '@sagegames/engine';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const c = (name: string) => {
  const rank = { A: 1, J: 11, Q: 12, K: 13 }[name.slice(0, -1)] ?? Number(name.slice(0, -1));
  return makeCard(name.slice(-1) as 'S' | 'H' | 'D' | 'C', rank);
};
const act = (s: FreecellState, type: string, payload: unknown = {}) => {
  const a = rules.parseAction(type, payload);
  if (!a) throw new Error(`bad action ${type}`);
  return rules.reduce(s, a, 1000);
};
/** A made-up table: columns by card names, cells (null for empty). */
function table(cols: string[][], extra: Partial<FreecellState> = {}, cells: Array<string | null> = [null, null, null, null]): FreecellState {
  const base = rules.init('table', rules.parseConfig({ level: 'easy', autoPlay: false }));
  const columns = Array.from({ length: 8 }, (_, i) => (cols[i] ?? []).map(c));
  return { ...base, columns, cells: cells.map((x) => (x ? c(x) : -1)), cellCount: cells.length, foundations: [0, 0, 0, 0], ...extra };
}
const filler = ['KS', 'KH', 'KD', 'KC'];

describe('freecell: setup', () => {
  it('reads the level and the switches, and rejects anything else', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', sameSuit: false, autoPlay: true });
    expect(rules.parseConfig({ level: 'hard', sameSuit: true, autoPlay: false })).toEqual({ level: 'hard', sameSuit: true, autoPlay: false });
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
    expect(() => rules.parseConfig({ sameSuit: 1 })).toThrow();
    expect(rules.options?.map((o) => o.key)).toEqual(['level', 'sameSuit', 'autoPlay']);
  });

  it('deals all 52 cards face up into eight columns, with four free cells (three on hard)', () => {
    const s = rules.init('deal', rules.parseConfig({ autoPlay: false }));
    expect(s.columns.map((col) => col.length)).toEqual([7, 7, 7, 7, 6, 6, 6, 6]);
    expect(new Set(s.columns.flat()).size).toBe(52);
    expect(s.cells).toEqual([-1, -1, -1, -1]);
    const hard = rules.init('deal', rules.parseConfig({ level: 'hard' }));
    expect(hard.cellCount).toBe(3);
    expect(hard.cells).toHaveLength(3);
  });

  it('deals the same cards for the same seed and different ones for another', () => {
    const a = rules.init('same', rules.parseConfig({}));
    expect(rules.init('same', rules.parseConfig({}))).toEqual(a);
    expect(rules.init('other', rules.parseConfig({})).columns).not.toEqual(a.columns);
  });

  it('parses actions and rejects malformed ones', () => {
    expect(rules.parseAction('MOVE', { from: 8, to: 2 })).toEqual({ type: 'MOVE', payload: { from: 8, to: 2, count: 1 } });
    expect(rules.parseAction('MOVE', { from: 0, to: 3, count: 4 })).toEqual({ type: 'MOVE', payload: { from: 0, to: 3, count: 4 } });
    expect(rules.parseAction('MOVE', { from: 16, to: 2 })).toBeNull();
    expect(rules.parseAction('MOVE', { from: 0, to: 2, count: 0 })).toBeNull();
    expect(rules.parseAction('MOVE', { from: 0.5, to: 2 })).toBeNull();
    expect(rules.parseAction('DRAW', {})).toBeNull();
    expect(rules.parseAction('UNDO', 3)).toBeNull();
  });
});

describe('freecell: every deal can be won', () => {
  for (const level of ['easy', 'medium', 'hard'] as const) {
    for (const sameSuit of [false, true]) {
      it(`${level}${sameSuit ? ', by suit' : ''}`, () => {
        for (let i = 0; i < 3; i++) {
          const s = rules.init(`win-${level}-${i}`, rules.parseConfig({ level, sameSuit }));
          expect(solveFreecell({ columns: s.columns, cells: s.cells, foundations: s.foundations }, { sameSuit }, 60_000).solved).toBe(true);
        }
      });
    }
  }

  it('is won by playing the solver’s moves through the game', () => {
    for (const config of [{ level: 'easy' }, { level: 'hard' }, { level: 'medium', sameSuit: true }]) {
      let s = rules.init('playthrough', rules.parseConfig(config));
      const solution = solveFreecell({ columns: s.columns, cells: s.cells, foundations: s.foundations }, s, 60_000);
      expect(solution.solved).toBe(true);
      for (const m of solution.moves) {
        const next = act(s, 'MOVE', m);
        expect(next, JSON.stringify(m)).not.toBe(s);
        s = next;
      }
      expect(s.won).toBe(true);
      expect(rules.isOver(s)).toBe(true);
      expect(rules.result(s)).toMatchObject({ won: true, foundationCards: 52 });
    }
  });

  it('gives easy deals the solver wins quickly, and hard ones that take longer', () => {
    let easy = 0;
    let hard = 0;
    for (let i = 0; i < 5; i++) {
      easy += freecellDeal(`grade${i}`, rules.parseConfig({ level: 'easy' })).nodes;
      hard += freecellDeal(`grade${i}`, rules.parseConfig({ level: 'hard' })).nodes;
    }
    expect(hard).toBeGreaterThan(easy * 3);
  });
});

describe('freecell: moves', () => {
  it('builds down in alternating colours, and any card fills an empty column or cell', () => {
    const s = table([['9S'], ['2D', '8H'], ['8C'], [], ['QD'], ...filler.map((k) => [k])].slice(0, 8));
    expect(freecellMoveCards(s, 1, 0, 1)).toEqual([c('8H')]);
    expect(freecellMoveCards(s, 2, 0, 1)).toBeNull(); // same colour
    expect(freecellMoveCards(s, 4, 3, 1)).toEqual([c('QD')]); // any card into an empty column
    expect(freecellMoveCards(s, 2, FC_CELL + 1, 1)).toEqual([c('8C')]);
    const next = act(s, 'MOVE', { from: 1, to: 0 });
    expect(next.columns[0]).toEqual([c('9S'), c('8H')]);
    expect(next.columns[1]).toEqual([c('2D')]);
    expect(next.moves).toBe(1);
  });

  it('keeps one card to a cell, and cards only come out of cells one at a time', () => {
    const s = table([['9S', '8H'], ['5C']], {}, ['3D', null, null, null]);
    expect(freecellMoveCards(s, 0, FC_CELL, 1)).toBeNull(); // taken
    expect(freecellMoveCards(s, 0, FC_CELL + 1, 2)).toBeNull(); // two cards
    const parked = act(s, 'MOVE', { from: 1, to: FC_CELL + 2 });
    expect(parked.cells).toEqual([c('3D'), -1, c('5C'), -1]);
    expect(act(parked, 'MOVE', { from: FC_CELL + 2, to: 1 }).columns[1]).toEqual([c('5C')]);
  });

  it('moves a run only as far as the free cells and empty columns allow', () => {
    const run = ['10S', '9H', '8S', '7H', '6S'];
    const s = table([run, ['JD'], ['3C'], ['4C'], ['5C'], ['6C'], ['7C'], ['8C']], {}, ['2C', '2S', null, null]);
    expect(freecellMoveLimit(s, false)).toBe(3);
    expect(freecellMoveCards(s, 0, 1, 5)).toBeNull();
    // Two more free cells: (4 + 1) cards.
    const roomy = { ...s, cells: [-1, -1, -1, -1] };
    expect(freecellMoveLimit(roomy, false)).toBe(5);
    expect(act(roomy, 'MOVE', { from: 0, to: 1, count: 5 }).columns[1]).toHaveLength(6);
    // An empty column doubles it, but not the one being moved into.
    const empty = { ...s, columns: [...s.columns.slice(0, 7), []] };
    expect(freecellMoveLimit(empty, false)).toBe(6);
    expect(freecellMoveLimit(empty, true)).toBe(3);
    expect(freecellMoveCards(empty, 0, 1, 5)).toEqual(run.map(c));
    expect(freecellMoveCards(empty, 0, 7, 4)).toBeNull();
    expect(freecellMoveCards(empty, 0, 7, 3)).toEqual(run.slice(2).map(c));
    // Only a real run moves together.
    expect(freecellMoveCards(table([['9S', '9H']]), 0, 1, 2)).toBeNull();
  });

  it('builds by suit with the switch on', () => {
    const s = table([['9S'], ['8H'], ['8S', '7S']], { sameSuit: true });
    expect(freecellMoveCards(s, 1, 0, 1)).toBeNull();
    expect(freecellMoveCards(s, 2, 0, 2)).toEqual([c('8S'), c('7S')]);
    const colours = table([['9S'], ['8H'], ['8S', '7S']]);
    expect(freecellMoveCards(colours, 1, 0, 1)).toEqual([c('8H')]);
    expect(freecellMoveCards(colours, 2, 0, 2)).toBeNull();
  });

  it('builds the foundations up by suit, and sends safe cards up when the switch is on', () => {
    const s = table([['9S', 'AH'], ['2H'], ['5C', 'AS']]);
    expect(freecellMoveCards(s, 1, FC_FOUNDATION, 1)).toBeNull();
    const up = act(s, 'MOVE', { from: 0, to: FC_FOUNDATION + 3 }); // any foundation: the card goes to its suit
    expect(up.foundations).toEqual([0, 1, 0, 0]);
    expect(up.last[0]).toMatchObject({ to: FC_FOUNDATION + 1, auto: false });
    expect(up.score).toBe(10);
    expect(act(up, 'MOVE', { from: 0, to: FC_FOUNDATION + 1 })).toBe(up); // 9S isn't next
    // With the switch on, the two of hearts and the ace of spades follow by themselves.
    const auto = act({ ...s, autoPlay: true }, 'MOVE', { from: 0, to: FC_FOUNDATION });
    expect(auto.foundations).toEqual([1, 2, 0, 0]);
    expect(auto.last.filter((x) => x.auto).map((x) => x.cards[0])).toEqual([c('2H'), c('AS')]);
  });

  it('leaves the state alone on an illegal move', () => {
    const s = table([['9S'], ['8C']]);
    expect(act(s, 'MOVE', { from: 1, to: 0 })).toBe(s);
    expect(act(s, 'MOVE', { from: 0, to: 0 })).toBe(s);
    expect(act(s, 'MOVE', { from: FC_CELL, to: 0 })).toBe(s); // empty cell
    expect(act(s, 'MOVE', { from: FC_FOUNDATION, to: 0 })).toBe(s); // cards don't come back down
    expect(act({ ...s, cellCount: 3, cells: [-1, -1, -1] }, 'MOVE', { from: 0, to: FC_CELL + 3 })).toEqual({ ...s, cellCount: 3, cells: [-1, -1, -1] });
  });

  it('undoes moves one at a time', () => {
    const s0 = table([['9S'], ['2D', '8H'], ['5C']]);
    const s1 = act(s0, 'MOVE', { from: 1, to: 0 });
    const s2 = act(s1, 'MOVE', { from: 2, to: FC_CELL });
    const u1 = act(s2, 'UNDO');
    expect(u1.columns).toEqual(s1.columns);
    expect(u1.cells).toEqual(s1.cells);
    const u2 = act(u1, 'UNDO');
    expect(u2.columns).toEqual(s0.columns);
    expect(u2.undos).toBe(2);
    expect(act(u2, 'UNDO')).toBe(u2);
  });

  it('hints a move that leads to a win, and charges for it', () => {
    const s = rules.init('hint', rules.parseConfig({ level: 'medium' }));
    const h = act(s, 'HINT');
    expect(h.hint).not.toBeNull();
    expect(freecellMoveCards(s, h.hint!.from, h.hint!.to, h.hint!.count)).not.toBeNull();
    expect(h.score).toBe(s.score - 20);
    expect(h.hintsUsed).toBe(1);
    const moved = act(h, 'MOVE', h.hint!);
    expect(moved.hint).toBeNull();
    const after = solveFreecell({ columns: moved.columns, cells: moved.cells, foundations: moved.foundations }, moved, 60_000);
    expect(after.solved).toBe(true);
    // Hints are quick on hard deals too.
    const hard = rules.init('hint', rules.parseConfig({ level: 'hard' }));
    const t = performance.now();
    expect(freecellHint(hard)).not.toBeNull();
    expect(performance.now() - t).toBeLessThan(500);
  });

  it('notices when no move is left', () => {
    // Full cells, no empty column, nothing fits anywhere.
    const cols = [['KS', 'QS'], ['KH', 'QH'], ['KD', 'QD'], ['KC', 'QC'], ['JS'], ['JH'], ['JD'], ['JC']];
    const s = table(cols, {}, ['10S', '10H', '10D', null]);
    const stuck = act(s, 'MOVE', { from: 7, to: FC_CELL + 3 });
    expect(stuck.stuck).toBe(false); // the jack of clubs can go back down
    // Every card in sight is black: nothing fits on anything, and no ace is showing.
    const full = table([['2S', '5S'], ['2C', '5C'], ['2H', '7S'], ['2D', '7C'], ['AS', '9S'], ['AC', '9C'], ['AH', 'JS'], ['AD', 'JC', 'KS']], {}, ['3S', '3C', 'QS', null]);
    const last = act(full, 'MOVE', { from: 7, to: FC_CELL + 3 });
    expect(last.stuck).toBe(true);
    expect(act(last, 'UNDO').stuck).toBe(false);
  });

  it('finishes by itself once every column runs down in order, and wins', () => {
    const s = table([['KS', 'QH'], ['KH', 'QS'], ['KD'], ['KC', 'QD', 'JC'], ['QC']], { foundations: [11, 11, 11, 10] });
    expect(freecellCanFinish(s)).toBe(true);
    expect(freecellCanFinish(table([['5S', '6S']]))).toBe(false);
    const done = act(s, 'FINISH');
    expect(done.won).toBe(true);
    expect(done.foundations).toEqual([13, 13, 13, 13]);
    expect(rules.score(done)).toBeGreaterThan(500);
    expect(rules.achievements!.find((a) => a.id === 'freecell_win')!.earned(rules.result(done), rules.score(done))).toBe(true);
    expect(rules.achievements!.find((a) => a.id === 'freecell_three')!.earned(rules.result(done), rules.score(done))).toBe(false);
    expect(act(done, 'UNDO')).toBe(done);
  });
});

describe('freecell: views and replay', () => {
  it('hides the seed and the undo positions', () => {
    const s = act(rules.init('view', rules.parseConfig({ level: 'easy' })), 'HINT');
    const moved = act(s, 'MOVE', s.hint!);
    const v = rules.view!(moved);
    expect(v.seed).toBe('');
    expect(v.history).toEqual(['']);
    expect(v.columns).toEqual(moved.columns);
    expect(rules.soloRanked).toBe(false);
  });

  it('replays to the same table and score', () => {
    const seed = 'replay';
    const { runtime, clock, config } = startGame(rules, seed, { level: 'easy' });
    for (let i = 0; i < 30 && !runtime.getSnapshot().over; i++) {
      clock.wait(400);
      const hint = freecellHint(runtime.getSnapshot().state);
      if (!hint) break;
      runtime.dispatch('MOVE', hint);
      if (i % 6 === 3) runtime.dispatch('UNDO', {});
    }
    expectReplayMatches(runtime, seed, config);
  });
});
