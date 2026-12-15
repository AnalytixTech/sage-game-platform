import { describe, expect, it } from 'vitest';
import { makeCard } from '@sagegames/engine';
import { FC_CELL, FC_FOUNDATION, freecellRules as rules, FreecellState } from '@sagegames/game-freecell';
import {
  defaultLabels,
  FREECELL_TEXT,
  freecellArrival,
  freecellCaption,
  freecellEvents,
  freecellFrames,
  freecellGuide,
  freecellHintMark,
  freecellMovePayload,
  freecellPickRules,
  freecellStatus,
  freecellTable,
  freecellText,
  guideFor,
} from '@sagegames/react-headless';

const c = (name: string) => {
  const rank = { A: 1, J: 11, Q: 12, K: 13 }[name.slice(0, -1)] ?? Number(name.slice(0, -1));
  return makeCard(name.slice(-1) as 'S' | 'H' | 'D' | 'C', rank);
};
const act = (s: FreecellState, type: string, payload: unknown = {}) => rules.reduce(s, rules.parseAction(type, payload)!, 1000);
function table(cols: string[][], extra: Partial<FreecellState> = {}, cells: Array<string | null> = [null, null, null, null]): FreecellState {
  const base = rules.init('headless', rules.parseConfig({ level: 'easy', autoPlay: false }));
  const columns = Array.from({ length: 8 }, (_, i) => (cols[i] ?? []).map(c));
  return { ...base, columns, cells: cells.map((x) => (x ? c(x) : -1)), cellCount: cells.length, foundations: [0, 0, 0, 0], ...extra };
}

describe('freecell headless', () => {
  it('has a guide note for every switch and shows it only when the switch is moved', () => {
    for (const option of rules.options!.filter((o) => o.kind === 'switch')) {
      const usual = option.choices[0].value;
      expect(freecellGuide.switches?.[`${option.key}=${!usual}`], option.key).toBeTruthy();
      const base = guideFor(defaultLabels, rules.gameId, {})!;
      expect(guideFor(defaultLabels, rules.gameId, { [option.key]: !usual })!.steps.length).toBe(base.steps.length + 1);
    }
  });

  it('lays out the free cells, foundations and columns', () => {
    const s = table([['9S', '8H', '7C'], ['5D']], {}, ['3C', null, null]);
    const t = freecellTable(s, defaultLabels);
    expect(t.columns).toBe(8);
    expect(t.top.map((x) => [x.pile.id, x.col])).toEqual([[8, 0], [9, 1], [10, 2], [12, 4], [13, 5], [14, 6], [15, 7]]);
    expect(t.top[0].pile).toMatchObject({ kind: 'cell', cards: [c('3C')], label: 'Free cell 1' });
    expect(t.top[1].pile.label).toBe('Free cell 2, empty');
    expect(t.rows[0].pickFrom).toBe(0); // the whole run can be picked up
    expect(t.rows[2].label).toBe('Column 3, empty');
  });

  it('knows where a picked card may go, and where one tap sends it', () => {
    const s = table([['9S'], ['2D', '8H'], [], ['AC'], ['QD', '5S']]);
    const r = freecellPickRules(s);
    expect(r.canDrop(1, 1, 0)).toBe(true);
    expect(r.canDrop(1, 1, FC_CELL + 2)).toBe(true);
    expect(r.canDrop(3, 0, FC_FOUNDATION + 3)).toBe(true);
    expect(r.canDrop(3, 0, FC_FOUNDATION)).toBe(false);
    expect(r.quick(3, 0)).toBe(FC_FOUNDATION + 3);
    expect(r.quick(1, 1)).toBe(0);
    expect(r.quick(4, 1)).toBe(2); // the five of spades to the empty column
    expect(freecellPickRules(table([['9S'], ['KD', '5S'], ['7H', '6S'], ['2C'], ['2S'], ['3C'], ['3S'], ['10C']])).quick(1, 1)).toBe(FC_CELL); // nowhere else: a free cell
    expect(freecellMovePayload(s, 1, 1, 0)).toEqual({ from: 1, to: 0, count: 1 });
  });

  it('reports points, hints and the win', () => {
    const s = table([['AS'], ['9S']]);
    const up = act(s, 'MOVE', { from: 0, to: FC_FOUNDATION });
    expect(freecellEvents(s, up)).toEqual([{ kind: 'scored', points: 10 }]);
    const hinted = act(up, 'HINT');
    expect(freecellEvents(up, hinted)).toEqual([]);
    const end = table([['KS']], { foundations: [12, 13, 13, 13] });
    expect(freecellEvents(end, act(end, 'MOVE', { from: 0, to: FC_FOUNDATION })).map((e) => e.kind)).toEqual(['solved', 'complete']);
  });

  it('says what is going on', () => {
    const t = FREECELL_TEXT;
    const s = table([['9S'], ['2C', '8H']]);
    expect(freecellStatus(s, null, defaultLabels)).toBe('Runs of up to 13 cards can move');
    expect(freecellStatus(s, { pile: 1, index: 1 }, defaultLabels)).toBe(t.pickTarget);
    const tight = table([['10S', '9H', '8S', '7H'], ['3C'], ['4C'], ['5C'], ['6C'], ['7C'], ['8C'], ['9C']], {}, ['2C', '2S', '2D', null]);
    expect(freecellStatus(tight, { pile: 0, index: 0 }, defaultLabels)).toBe('Only 2 cards can move together now. Empty a cell or a column first.');
    expect(freecellStatus({ ...s, hint: { from: 1, to: 0, count: 1 } }, null, defaultLabels)).toBe('Hint: move the 8 of hearts to column 1.');
    expect(freecellStatus({ ...s, stuck: true }, null, defaultLabels)).toBe(t.stuck);
    expect(freecellStatus({ ...s, won: true }, null, defaultLabels)).toBe(t.won);
    expect(freecellStatus(table([['KS', 'QH']]), null, defaultLabels)).toBe(t.finishReady);
    expect(freecellCaption({ level: 'hard', cellCount: 3, sameSuit: true }, defaultLabels)).toBe('Hard · 3 free cells · By suit');
  });

  it('marks the hint on the table', () => {
    const s = table([['9S'], ['2C', '8H']], {}, ['AD', null, null, null]);
    expect(freecellHintMark(s)).toBeNull();
    expect(freecellHintMark({ ...s, hint: { from: 1, to: 0, count: 1 } })).toEqual({ from: 1, index: 1, to: 0 });
    expect(freecellHintMark({ ...s, hint: { from: FC_CELL, to: FC_FOUNDATION, count: 1 } })).toEqual({ from: FC_CELL, index: 0, to: FC_FOUNDATION + 2 });
  });

  it('lets a language pack replace the words', () => {
    const labels = { ...defaultLabels, gameText: { game_freecell_001: { cell: 'Celda {n}' } } };
    expect(freecellText(labels).cell).toBe('Celda {n}');
    expect(freecellTable(table([], {}, ['3C', null, null, null]), labels).top[0].pile.label).toBe('Celda 1');
  });

  it('plays your move, then each card sent up by itself, one at a time', () => {
    const s = table([['9S', 'AH'], ['2H'], ['5C', 'AS']], { autoPlay: true });
    const next = act(s, 'MOVE', { from: 0, to: FC_FOUNDATION });
    expect(next.foundations).toEqual([1, 2, 0, 0]);
    const frames = freecellFrames(s, next)!;
    expect(frames).toHaveLength(3);
    expect(frames[0].state.foundations).toEqual([0, 1, 0, 0]);
    expect(freecellArrival(frames[0].state)).toEqual({ from: 0, to: FC_FOUNDATION + 1, count: 1 });
    expect(frames[1].state.foundations).toEqual([0, 2, 0, 0]);
    expect(frames[2].state).toBe(next);
    const plain = table([['9S'], ['3C', '8H']]);
    expect(freecellFrames(plain, act(plain, 'MOVE', { from: 1, to: 0 }))).toBeNull();
    // The finish has no move of yours: only the cards going up.
    const fin = table([['KS', 'QS']], { foundations: [11, 13, 13, 13] });
    const won = act(fin, 'FINISH');
    expect(freecellFrames(fin, won)!.map((f) => f.state.foundations[0])).toEqual([12, 13]);
  });
});
