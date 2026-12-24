/** Spider Solitaire: how to play, the table, events, status and move playback, for the web and React Native views. */
import { cardRank } from '@sagegames/engine';
import {
  SPIDER_COLUMNS,
  SPIDER_DONE,
  SPIDER_RUNS,
  SPIDER_SOLITAIRE_GAME_ID,
  SPIDER_STOCK,
  spiderMoveCards,
  spiderRunLength,
  spiderSolitaireCanDeal,
  SpiderSolitaireState,
  SpiderStep,
} from '@sagegames/game-spider-solitaire';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';
import { PatiencePile, PatienceRules, PatienceSel, PatienceTable, patienceCardName } from './solitaire/table';

export const spiderSolitaireGuide: GameGuide = {
  goal: 'Clear the table by building eight runs, each one suit from king down to ace.',
  steps: [
    { title: 'The table', text: 'Two packs are dealt into ten columns with only the top card of each face up. The other 50 cards wait in the stock, top left.' },
    { title: 'Building down', text: 'Put a card on any card one rank higher, whatever its suit: a 6 on any 7. When a column’s face-up cards are gone, the card below turns over.' },
    { title: 'Moving runs', text: 'Cards of one suit in order (8, 7, 6 of hearts) move together. Mixed suits don’t, so build in suit when you can. Any card or run may go into an empty column.' },
    { title: 'Dealing', text: 'Tap the stock to deal one more card onto every column, when you run out of moves.' },
    { title: 'Finished runs', text: 'A full run of one suit from king down to ace leaves the table by itself. Clear all eight to win. Undo takes back a move, and Hint shows one worth trying.' },
    { title: 'Your first game', text: 'Tap a card, then where it goes, or drag it there. Tap a card twice to send it to its best place.' },
  ],
  switches: {
    'noEmptyDeal=false': { title: 'Deal any time', text: 'In this game you may deal from the stock even with an empty column: the empty column gets a card like the rest.' },
  },
};

/** Spider Solitaire's own words; language packs replace them through labels.gameText. */
export const SPIDER_SOLITAIRE_TEXT = {
  stockLeft: 'Stock, {n, plural, one {# deal} other {# deals}} left. Tap to deal',
  stockBlocked: 'Stock, {n, plural, one {# deal} other {# deals}} left. Fill the empty columns first',
  stockEmpty: 'Stock empty',
  done: 'Finished run {n}',
  doneEmpty: 'Finished run {n}, not yet',
  column: 'Column {n}',
  emptyColumn: 'Column {n}, empty',
  faceDown: '{n} face down',
  undo: 'Undo',
  hint: 'Hint',
  deal: 'Deal',
  pickTarget: 'Tap where it goes',
  stuck: 'No moves left. Undo a move to try another way.',
  won: 'All eight runs cleared!',
  fillFirst: 'Fill the empty columns before you deal.',
  hintDeal: 'Hint: deal from the stock.',
  hintMove: 'Hint: move the {card} to {pile}.',
  runs: 'Runs',
  oneSuit: 'One suit',
  twoSuits: 'Two suits',
  fourSuits: 'Four suits',
  dealAnyTime: 'Deal any time',
  keys: 'Arrows to move, Enter to pick up and put down, D to deal, U to undo, H for a hint',
};
export type SpiderSolitaireText = typeof SPIDER_SOLITAIRE_TEXT;
export const spiderSolitaireText = (labels: SageLabels): SpiderSolitaireText => gameText(labels, SPIDER_SOLITAIRE_GAME_ID, SPIDER_SOLITAIRE_TEXT);

const emptyCols = (state: Pick<SpiderSolitaireState, 'up'>) => state.up.some((u) => u.length === 0);

/** The table to draw: the stock and the eight places for finished runs along the top, then the ten columns. */
export function spiderSolitaireTable(state: SpiderSolitaireState, labels: SageLabels): PatienceTable {
  const text = spiderSolitaireText(labels);
  const deals = Math.ceil(state.stock.length / SPIDER_COLUMNS);
  const canDeal = spiderSolitaireCanDeal(state);
  const stock: PatiencePile = {
    id: SPIDER_STOCK,
    kind: 'stock',
    cards: Array.from({ length: deals }, () => null),
    layout: 'stack',
    pickFrom: deals,
    label: !deals ? text.stockEmpty : fmt('en', canDeal ? text.stockLeft : text.stockBlocked, { n: deals }),
    mark: deals ? undefined : '·',
    badge: deals ? String(deals) : undefined,
    pressable: canDeal,
  };
  const done = Array.from(
    { length: SPIDER_RUNS },
    (_, i): PatiencePile => ({
      id: SPIDER_DONE + i,
      kind: 'foundation',
      cards: i < state.done.length ? [state.done[i]] : [],
      layout: 'stack',
      pickFrom: 1,
      label: fmt('en', i < state.done.length ? text.done : text.doneEmpty, { n: i + 1 }),
      mark: 'K',
    })
  );
  const rows = state.up.map((up, col): PatiencePile => {
    const down = state.down[col].length;
    const cards = [...state.down[col].map(() => null), ...up];
    return {
      id: col,
      kind: 'column',
      cards,
      layout: 'fan',
      pickFrom: cards.length - spiderRunLength(up),
      label: cards.length ? `${fmt('en', text.column, { n: col + 1 })}${down ? `, ${fmt('en', text.faceDown, { n: down })}` : ''}` : fmt('en', text.emptyColumn, { n: col + 1 }),
    };
  });
  return { columns: SPIDER_COLUMNS, top: [{ pile: stock, col: 0 }, ...done.map((pile, i) => ({ pile, col: 2 + i }))], rows };
}

const countFrom = (state: SpiderSolitaireState, from: number, index: number) => state.down[from].length + state.up[from].length - index;

/** Which moves the table allows, for picking and highlighting. */
export function spiderSolitairePickRules(state: SpiderSolitaireState): PatienceRules {
  const legal = (from: number, index: number, to: number) => from < SPIDER_COLUMNS && !!spiderMoveCards(state, from, to, countFrom(state, from, index));
  return {
    canDrop: legal,
    quick(from, index) {
      if (from >= SPIDER_COLUMNS) return null;
      const head = state.up[from][state.up[from].length - countFrom(state, from, index)];
      let any: number | null = null;
      let empty: number | null = null;
      for (let to = 0; to < SPIDER_COLUMNS; to++) {
        if (!legal(from, index, to)) continue;
        const top = state.up[to][state.up[to].length - 1];
        if (top === undefined) {
          // A whole column has nothing to gain from another empty one.
          if (empty === null && !(index === 0)) empty = to;
          continue;
        }
        if (Math.floor(top / 13) === Math.floor(head / 13)) return to;
        if (any === null) any = to;
      }
      return any ?? empty;
    },
  };
}

/** The action for a move picked on the table. */
export const spiderSolitaireMovePayload = (state: SpiderSolitaireState, from: number, index: number, to: number) => ({ from, to, count: countFrom(state, from, index) });

export const spiderSolitaireEvents: EventDetector<SpiderSolitaireState> = (prev, next) => {
  if (next.turn === prev.turn) return [];
  const events: GameEvent[] = [];
  if (next.done.length > prev.done.length && next.undos === prev.undos && !next.won) events.push({ kind: 'scored', points: next.score - prev.score + 1 });
  if (next.won && !prev.won) events.push({ kind: 'solved' }, { kind: 'complete' });
  return events;
};

/** The level and rules in play, for a caption: "Hard · Four suits". */
export function spiderSolitaireCaption(state: Pick<SpiderSolitaireState, 'level' | 'suits' | 'noEmptyDeal'>, labels: SageLabels): string {
  const text = spiderSolitaireText(labels);
  const level = labels.choiceNames?.[`level.${state.level}`] ?? state.level;
  const suits = state.suits === 1 ? text.oneSuit : state.suits === 2 ? text.twoSuits : text.fourSuits;
  return [level, suits, ...(state.noEmptyDeal ? [] : [text.dealAnyTime])].join(' · ');
}

/** One line on how things stand: the picked run, a hint, a held-up deal, or the end. */
export function spiderSolitaireStatus(state: SpiderSolitaireState, sel: PatienceSel | null, labels: SageLabels): string | null {
  const text = spiderSolitaireText(labels);
  if (state.won) return text.won;
  if (state.stuck) return text.stuck;
  if (sel) return text.pickTarget;
  if (state.hint) {
    if ('deal' in state.hint) return text.hintDeal;
    const { from, to, count } = state.hint;
    const card = state.up[from][state.up[from].length - count];
    return fmt(labels, text.hintMove, { card: patienceCardName(card).toLowerCase(), pile: fmt('en', text.column, { n: to + 1 }).toLowerCase() });
  }
  if (state.stock.length && state.noEmptyDeal && emptyCols(state) && !state.up.every((u) => u.length === 0)) return text.fillFirst;
  return null;
}

/** Where the hint points on the table. */
export function spiderSolitaireHintMark(state: SpiderSolitaireState): { from: number; index: number; to: number } | null {
  const h = state.hint;
  if (!h) return null;
  if ('deal' in h) return { from: SPIDER_STOCK, index: Math.max(0, Math.ceil(state.stock.length / SPIDER_COLUMNS) - 1), to: -1 };
  return { from: h.from, index: state.down[h.from].length + state.up[h.from].length - h.count, to: h.to };
}

/** The cards that just arrived somewhere, for the table to slide in: the last run to leave, else the move or every card of a deal. */
export function spiderSolitaireArrivals(state: Pick<SpiderSolitaireState, 'last'>): Array<{ from: number; to: number; count: number }> {
  const auto = state.last.filter((s) => s.auto);
  const steps = auto.length ? auto.slice(-1) : state.last;
  return steps.map((s) => ({ from: s.from, to: s.to, count: s.cards.length }));
}

/** Puts a finished run back on its column (for frames). */
function unfinish(s: SpiderSolitaireState, step: SpiderStep): SpiderSolitaireState {
  const up = s.up.map((u) => u.slice());
  const down = s.down.map((d) => d.slice());
  const col = step.from;
  if (step.flipped >= 0) {
    if (up[col].length !== 1 || up[col][0] !== step.flipped) throw new Error('flip mismatch');
    up[col] = [];
    down[col].push(step.flipped);
  }
  if (cardRank(step.cards[0]) !== 13) throw new Error('run mismatch');
  up[col].push(...step.cards);
  return { ...s, up, down, done: s.done.slice(0, -1) };
}

/** Your move or deal, then each finished run leaving the table, one at a time (null when none left). */
export function spiderSolitaireFrames(prev: SpiderSolitaireState, next: SpiderSolitaireState): PlaybackFrame<SpiderSolitaireState>[] | null {
  if (next.turn !== prev.turn + 1) return null;
  const autos = next.last.filter((s) => s.auto);
  const own = next.last.filter((s) => !s.auto);
  if (!autos.length) return null;
  const states: SpiderSolitaireState[] = [next];
  let s = next;
  try {
    for (let i = autos.length - 1; i >= 0; i--) {
      s = { ...unfinish(s, autos[i]), won: false, over: false, stuck: false };
      states.unshift(s);
    }
  } catch {
    return null;
  }
  return states.map((st, i) => ({
    state: i === states.length - 1 ? next : { ...st, last: i === 0 ? own : [autos[i - 1]] },
    ms: i === 0 ? PLAYBACK_MS.step : Math.round(PLAYBACK_MS.step * 1.2),
    by: 'you' as const,
  }));
}
