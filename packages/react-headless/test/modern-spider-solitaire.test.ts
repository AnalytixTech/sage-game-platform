import { describe, expect, it } from 'vitest';
import { makeCard } from '@sagegames/engine';
import { SPIDER_DONE, SPIDER_STOCK, spiderSolitaireRules as rules, SpiderSolitaireState } from '@sagegames/game-spider-solitaire';
import {
  defaultLabels,
  guideFor,
  SPIDER_SOLITAIRE_TEXT,
  spiderSolitaireArrivals,
  spiderSolitaireCaption,
  spiderSolitaireEvents,
  spiderSolitaireFrames,
  spiderSolitaireGuide,
  spiderSolitaireHintMark,
  spiderSolitaireMovePayload,
  spiderSolitairePickRules,
  spiderSolitaireStatus,
  spiderSolitaireTable,
} from '@sagegames/react-headless';

const c = (name: string) => {
  const rank = { A: 1, J: 11, Q: 12, K: 13 }[name.slice(0, -1)] ?? Number(name.slice(0, -1));
  return makeCard(name.slice(-1) as 'S' | 'H' | 'D' | 'C', rank);
};
const NAMES = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const run = (suit: string, from: number, to: number) => Array.from({ length: from - to + 1 }, (_, i) => `${NAMES[from - i]}${suit}`);
const act = (s: SpiderSolitaireState, type: string, payload: unknown = {}) => rules.reduce(s, rules.parseAction(type, payload)!, 1000);
function table(up: string[][], extra: Partial<SpiderSolitaireState> = {}, down: number[] = []): SpiderSolitaireState {
  const base = rules.init('headless', rules.parseConfig({ level: 'easy' }));
  return {
    ...base,
    up: Array.from({ length: 10 }, (_, i) => (up[i] ?? []).map(c)),
    down: Array.from({ length: 10 }, (_, i) => Array.from({ length: down[i] ?? 0 }, () => c('KC'))),
    stock: [],
    ...extra,
  };
}

describe('spider solitaire headless', () => {
  it('has a guide note for every switch and shows it only when the switch is moved', () => {
    for (const option of rules.options!.filter((o) => o.kind === 'switch')) {
      const usual = option.choices[0].value;
      expect(spiderSolitaireGuide.switches?.[`${option.key}=${!usual}`], option.key).toBeTruthy();
      const base = guideFor(defaultLabels, rules.gameId, {})!;
      expect(guideFor(defaultLabels, rules.gameId, { [option.key]: !usual })!.steps.length).toBe(base.steps.length + 1);
    }
  });

  it('lays out the stock, the places for finished runs and the ten columns', () => {
    const s = rules.init('layout', rules.parseConfig({}));
    const t = spiderSolitaireTable(s, defaultLabels);
    expect(t.columns).toBe(10);
    expect(t.top.map((x) => [x.pile.id, x.col])).toEqual([[SPIDER_STOCK, 0], ...Array.from({ length: 8 }, (_, i) => [SPIDER_DONE + i, 2 + i])]);
    expect(t.top[0].pile).toMatchObject({ kind: 'stock', badge: '5', pressable: true, label: 'Stock, 5 deals left. Tap to deal' });
    expect(t.top[0].pile.cards).toEqual([null, null, null, null, null]);
    expect(t.top[1].pile).toMatchObject({ cards: [], label: 'Finished run 1, not yet' });
    expect(t.rows[0].cards).toHaveLength(6);
    expect(t.rows[0].cards.slice(0, 5).every((x) => x === null)).toBe(true);
    expect(t.rows[0].pickFrom).toBe(5);
    expect(t.rows[0].label).toBe('Column 1, 5 face down');
    // Only a run of one suit can be picked up together.
    const mixed = spiderSolitaireTable(table([['9S', '8H', '7H'], []]), defaultLabels);
    expect(mixed.rows[0].pickFrom).toBe(1);
    expect(mixed.rows[1].label).toBe('Column 2, empty');
    expect(mixed.top[0].pile).toMatchObject({ label: 'Stock empty', pressable: false });
  });

  it('says when the stock waits for empty columns to be filled', () => {
    const s = rules.init('gap', rules.parseConfig({}));
    const gap = { ...s, up: s.up.map((u, i) => (i === 2 ? [] : u)), down: s.down.map((d, i) => (i === 2 ? [] : d)) };
    expect(spiderSolitaireTable(gap, defaultLabels).top[0].pile).toMatchObject({ pressable: false, label: 'Stock, 5 deals left. Fill the empty columns first' });
    expect(spiderSolitaireStatus(gap, null, defaultLabels)).toBe(SPIDER_SOLITAIRE_TEXT.fillFirst);
    expect(spiderSolitaireStatus({ ...gap, noEmptyDeal: false }, null, defaultLabels)).toBeNull();
  });

  it('knows where a picked run may go, and where one tap sends it', () => {
    const s = table([['9H', '8S'], ['9S'], ['KC', 'QD'], [], ['7D', '7S', '6S'], ['5D']]);
    const r = spiderSolitairePickRules(s);
    expect(r.canDrop(4, 1, 0)).toBe(true);
    expect(r.canDrop(4, 1, 1)).toBe(false);
    expect(r.canDrop(4, 1, 3)).toBe(true);
    expect(r.canDrop(SPIDER_STOCK, 0, 3)).toBe(false);
    // The seven and six of spades go on the eight of spades (same suit) first.
    expect(r.quick(4, 1)).toBe(0);
    // The eight of spades: on a nine of the same suit rather than to the empty column.
    expect(r.quick(0, 1)).toBe(1);
    // Any suit will do when there is no other: the five of diamonds on the six of spades.
    expect(r.quick(5, 0)).toBe(4);
    // Nothing takes the queen of diamonds but the empty column.
    expect(r.quick(2, 1)).toBe(3);
    // A whole column isn't moved to another empty one.
    expect(spiderSolitairePickRules(table([['5D'], []])).quick(0, 0)).toBeNull();
    expect(spiderSolitaireMovePayload(s, 4, 1, 0)).toEqual({ from: 4, to: 0, count: 2 });
  });

  it('reports a finished run and the win, and nothing for a plain move', () => {
    const s = table([run('S', 13, 2), ['AS'], ['5D'], ['6C']], {}, [0, 0, 0]);
    const done = act(s, 'MOVE', { from: 1, to: 0 });
    expect(spiderSolitaireEvents(s, done)).toEqual([{ kind: 'scored', points: 100 }]);
    const plain = act(s, 'MOVE', { from: 2, to: 3 });
    expect(spiderSolitaireEvents(s, plain)).toEqual([]);
    const end = table([run('H', 13, 2), ['AH']], { done: [12, 25, 38, 51, 12, 25, 38] });
    expect(spiderSolitaireEvents(end, act(end, 'MOVE', { from: 1, to: 0 })).map((e) => e.kind)).toEqual(['solved', 'complete']);
  });

  it('says what is going on, and names the level and suits', () => {
    const s = table([['9S'], ['8H']]);
    expect(spiderSolitaireStatus(s, { pile: 1, index: 0 }, defaultLabels)).toBe(SPIDER_SOLITAIRE_TEXT.pickTarget);
    const hinted = act(s, 'HINT');
    expect(spiderSolitaireStatus(hinted, null, defaultLabels)).toBe('Hint: move the 8 of hearts to column 1.');
    expect(spiderSolitaireHintMark(hinted)).toEqual({ from: 1, index: 0, to: 0 });
    const deal = { ...rules.init('d', rules.parseConfig({})), hint: { deal: true } as const };
    expect(spiderSolitaireStatus(deal, null, defaultLabels)).toBe(SPIDER_SOLITAIRE_TEXT.hintDeal);
    expect(spiderSolitaireHintMark(deal)).toEqual({ from: SPIDER_STOCK, index: 4, to: -1 });
    expect(spiderSolitaireStatus({ ...s, stuck: true }, null, defaultLabels)).toBe(SPIDER_SOLITAIRE_TEXT.stuck);
    expect(spiderSolitaireStatus({ ...s, won: true }, null, defaultLabels)).toBe(SPIDER_SOLITAIRE_TEXT.won);
    expect(spiderSolitaireCaption({ level: 'hard', suits: 4, noEmptyDeal: true }, defaultLabels)).toBe('Hard · Four suits');
    expect(spiderSolitaireCaption({ level: 'easy', suits: 1, noEmptyDeal: false }, defaultLabels)).toBe('Easy · One suit · Deal any time');
  });

  it('slides in what arrived: a move, every card of a deal, or the run that left', () => {
    const s = rules.init('arrive', rules.parseConfig({}));
    expect(spiderSolitaireArrivals(s)).toEqual([]);
    const dealt = act(s, 'DEAL');
    expect(spiderSolitaireArrivals(dealt)).toEqual(Array.from({ length: 10 }, (_, col) => ({ from: SPIDER_STOCK, to: col, count: 1 })));
    const t = table([run('S', 13, 2), ['AS']], {}, [1, 0]);
    expect(spiderSolitaireArrivals(act(t, 'MOVE', { from: 1, to: 0 }))).toEqual([{ from: 0, to: SPIDER_DONE, count: 13 }]);
  });

  it('plays your move first, then each finished run leaving', () => {
    const s = table([run('S', 13, 2), ['AS'], ['5D']], {}, [1, 0, 0]);
    const next = act(s, 'MOVE', { from: 1, to: 0 });
    const frames = spiderSolitaireFrames(s, next)!;
    expect(frames).toHaveLength(2);
    // First the ace lands on the run, then the run leaves and the card below turns over.
    expect(frames[0].state.up[0]).toHaveLength(13);
    expect(frames[0].state.down[0]).toHaveLength(1);
    expect(frames[0].state.done).toEqual([]);
    expect(frames[0].state.last.map((st) => st.auto)).toEqual([false]);
    expect(frames[1].state).toBe(next);
    // A plain move needs no frames.
    expect(spiderSolitaireFrames(s, act(s, 'MOVE', { from: 2, to: 0 }))).toBeNull();
  });
});
