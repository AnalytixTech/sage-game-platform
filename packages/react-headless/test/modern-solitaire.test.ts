import { describe, expect, it } from 'vitest';
import { makeCard } from '@sagegames/engine';
import { SOL_FOUNDATION, SOL_STOCK, SOL_WASTE, solitaireRules as rules, SolitaireState } from '@sagegames/game-solitaire';
import {
  defaultLabels,
  guideFor,
  patienceCardName,
  patienceClock,
  solitaireArrival,
  solitaireCaption,
  solitaireEvents,
  solitaireFrames,
  solitaireGuide,
  solitaireHintMark,
  solitaireMovePayload,
  solitairePickRules,
  solitaireStatus,
  solitaireTable,
  solitaireText,
  SOLITAIRE_TEXT,
} from '@sagegames/react-headless';

const c = (name: string) => {
  const rank = { A: 1, J: 11, Q: 12, K: 13 }[name.slice(0, -1)] ?? Number(name.slice(0, -1));
  return makeCard(name.slice(-1) as 'S' | 'H' | 'D' | 'C', rank);
};
const act = (s: SolitaireState, type: string, payload: unknown = {}) => rules.reduce(s, rules.parseAction(type, payload)!, 1000);
function table(cols: Array<[string[], string[]]>, extra: Partial<SolitaireState> = {}): SolitaireState {
  const base = rules.init('headless', rules.parseConfig({ level: 'easy' }));
  const down = Array.from({ length: 7 }, () => [] as number[]);
  const up = Array.from({ length: 7 }, () => [] as number[]);
  cols.forEach(([d, u], i) => {
    down[i] = d.map(c);
    up[i] = u.map(c);
  });
  return { ...base, down, up, stock: [], waste: [], foundations: [0, 0, 0, 0], ...extra };
}

describe('solitaire headless', () => {
  it('has a guide note for every switch and shows it only when the switch is moved', () => {
    for (const option of rules.options!.filter((o) => o.kind === 'switch')) {
      const usual = option.choices[0].value;
      expect(solitaireGuide.switches?.[`${option.key}=${!usual}`], option.key).toBeTruthy();
      const base = guideFor(defaultLabels, rules.gameId, {})!;
      const moved = guideFor(defaultLabels, rules.gameId, { [option.key]: !usual })!;
      expect(moved.steps.length).toBe(base.steps.length + 1);
    }
  });

  it('lays out the stock, waste, foundations and columns, hiding face-down cards', () => {
    const s = rules.init('layout', rules.parseConfig({}));
    const t = solitaireTable(s, defaultLabels);
    expect(t.columns).toBe(7);
    expect(t.top.map((x) => x.pile.id)).toEqual([SOL_STOCK, SOL_WASTE, 8, 9, 10, 11]);
    expect(t.top[0].pile.cards.every((x) => x === null)).toBe(true);
    expect(t.top[0].pile.label).toBe('Stock, 24 cards. Tap to turn');
    expect(t.rows[6].cards.slice(0, 6).every((x) => x === null)).toBe(true);
    expect(t.rows[6].pickFrom).toBe(6);
    expect(t.rows[6].label).toBe('Column 7, 6 face down');
  });

  it('knows where a picked card may go, and where one tap sends it', () => {
    const s = table([[[], ['9S']], [['2D'], ['8H']], [[], []], [[], ['AC']], [['3H'], ['KD', 'QS']]]);
    const r = solitairePickRules(s);
    expect(r.canDrop(1, 1, 0)).toBe(true);
    expect(r.canDrop(1, 1, 2)).toBe(false);
    expect(r.canDrop(3, 0, SOL_FOUNDATION + 3)).toBe(true);
    expect(r.canDrop(3, 0, SOL_FOUNDATION)).toBe(false); // the ace of clubs has its own foundation
    expect(r.quick(3, 0)).toBe(SOL_FOUNDATION + 3);
    expect(r.quick(1, 1)).toBe(0);
    expect(r.quick(4, 1)).toBe(2); // a king run to the empty column
    expect(solitairePickRules(table([[[], ['KD']], [[], []]])).quick(0, 0)).toBeNull(); // a king alone stays put
    expect(solitaireMovePayload(s, 4, 1, 2)).toEqual({ from: 4, to: 2, count: 2 });
  });

  it('reports points, losses and the win', () => {
    const s = table([[[], ['9S']], [['2D'], ['8H']]]);
    const moved = act(s, 'MOVE', { from: 1, to: 0 });
    expect(solitaireEvents(s, s)).toEqual([]);
    expect(solitaireEvents(s, moved)).toEqual([]); // a turned card scores but sends nothing up
    const up = table([[[], ['AS']]]);
    expect(solitaireEvents(up, act(up, 'MOVE', { from: 0, to: SOL_FOUNDATION }))).toEqual([{ kind: 'scored', points: 10 }]);
    const hinted = act(s, 'HINT');
    expect(solitaireEvents(s, hinted)).toEqual([]);
    const end = table([[[], ['KS']]], { foundations: [12, 13, 13, 13] });
    const kinds = solitaireEvents(end, act(end, 'MOVE', { from: 0, to: SOL_FOUNDATION })).map((e) => e.kind);
    expect(kinds).toEqual(['solved', 'complete']);
  });

  it('says what is going on', () => {
    const s = table([[[], ['9S']], [['2C'], ['8H']]], { stock: [c('5D')] });
    const t = SOLITAIRE_TEXT;
    expect(solitaireStatus(s, null, defaultLabels)).toBeNull();
    expect(solitaireStatus(s, { pile: 1, index: 1 }, defaultLabels)).toBe(t.pickTarget);
    expect(solitaireStatus(act(s, 'HINT'), null, defaultLabels)).toBe('Hint: move the 8 of hearts to column 1.');
    expect(solitaireStatus({ ...s, hint: { draw: true } }, null, defaultLabels)).toBe(t.hintDraw);
    expect(solitaireStatus({ ...s, stuck: true }, null, defaultLabels)).toBe(t.stuck);
    expect(solitaireStatus({ ...s, won: true }, null, defaultLabels)).toBe(t.won);
    expect(solitaireStatus(table([[[], ['KS']]], { foundations: [12, 13, 13, 13] }), null, defaultLabels)).toBe(t.finishReady);
    expect(solitaireStatus({ ...s, unlimitedPasses: false }, null, defaultLabels)).toBe(t.lastPass);
    expect(solitaireStatus({ ...s, unlimitedPasses: false, drawThree: true }, null, defaultLabels)).toBe('3 passes left');
    expect(solitaireCaption({ level: 'hard', drawThree: true, unlimitedPasses: false }, defaultLabels)).toBe('Hard · Draw three · Limited passes');
  });

  it('marks the hint on the table', () => {
    const s = table([[[], ['9S']], [['2C'], ['8H']]], { stock: [c('5D')] });
    expect(solitaireHintMark(s)).toBeNull();
    expect(solitaireHintMark(act(s, 'HINT'))).toEqual({ from: 1, index: 1, to: 0 });
    expect(solitaireHintMark({ ...s, hint: { draw: true } })).toEqual({ from: SOL_STOCK, index: 0, to: -1 });
    expect(solitaireHintMark({ ...s, hint: { from: 0, to: SOL_FOUNDATION, count: 1 } })).toEqual({ from: 0, index: 0, to: SOL_FOUNDATION });
  });

  it('lets a language pack replace the words', () => {
    const labels = { ...defaultLabels, gameText: { game_solitaire_001: { waste: 'Descarte' } } };
    expect(solitaireText(labels).waste).toBe('Descarte');
    expect(solitaireTable(rules.init('x', rules.parseConfig({})), labels).top[1].pile.label).toBe('Descarte');
  });

  it('plays your move, then each card sent up by itself, one at a time', () => {
    // Moving the 8 of hearts uncovers the ace of hearts, which goes up, then the two below it.
    const s = table([[[], ['9S']], [['2H', 'AH'], ['8H']], [[], ['5C']]]);
    const next = act(s, 'MOVE', { from: 1, to: 0 });
    expect(next.foundations[1]).toBe(2);
    const frames = solitaireFrames(s, next)!;
    expect(frames).toHaveLength(3);
    expect(frames[0].state.foundations[1]).toBe(0);
    expect(frames[0].state.up[1]).toEqual([c('AH')]);
    expect(solitaireArrival(frames[0].state)).toEqual({ from: 1, to: 0, count: 1 });
    expect(frames[1].state.foundations[1]).toBe(1);
    expect(solitaireArrival(frames[1].state)).toEqual({ from: 1, to: SOL_FOUNDATION + 1, count: 1 });
    expect(frames[2].state).toBe(next);
    // A move with nothing sent up just shows.
    const plain = table([[[], ['9S']], [['3C'], ['8H']]]);
    expect(solitaireFrames(plain, act(plain, 'MOVE', { from: 1, to: 0 }))).toBeNull();
    expect(solitaireArrival({ last: [{ from: SOL_WASTE, to: SOL_STOCK, cards: [1, 2], flipped: -1, auto: false }] })).toBeNull();
  });

  it('names cards and times', () => {
    expect(patienceCardName(c('QH'))).toBe('Queen of hearts');
    expect(patienceClock(187_400)).toBe('3:07');
  });
});
