/** Solitaire: how to play, the table, events, status and move playback, for the web and React Native views. */
import { cardRank } from '@sagegames/engine';
import {
  SOL_COLUMNS,
  SOL_FOUNDATION,
  SOL_STOCK,
  SOL_WASTE,
  SOLITAIRE_GAME_ID,
  solitaireCanFinish,
  solitaireMoveCards,
  solitaireRedeals,
  SolitaireState,
  SolitaireStep,
} from '@sagegames/game-solitaire';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';
import { PatiencePile, PatienceRules, PatienceSel, PatienceTable, patienceCardName, patienceSuitSymbol } from './solitaire/table';

export * from './solitaire/table';

export const solitaireGuide: GameGuide = {
  goal: 'Move all 52 cards onto the four foundations, each suit from ace up to king.',
  steps: [
    { title: 'The table', text: 'Seven columns are dealt with only their top card face up. The rest of the pack waits face down in the stock, top left. The four foundations, top right, start empty.' },
    { title: 'Building columns', text: 'In the columns, put a card on one a rank higher of the other colour: a red 7 on a black 8. A run built like this can move together. When a column’s face-up cards are gone, the card below turns over.' },
    { title: 'Empty columns', text: 'Only a king, or a run headed by a king, can fill an empty column.' },
    { title: 'The stock', text: 'Tap the stock to turn a card onto the waste. Its top card can go to a column or a foundation. When the stock is empty, tap it to turn the waste back over.' },
    { title: 'Help', text: 'Cards nothing could still need go up to the foundations by themselves. Undo takes back a move, and Hint shows one worth trying (it costs a few points).' },
    { title: 'Your first game', text: 'Tap a card, then where it goes, or drag it there. Tap a card twice to send it to its best place.' },
  ],
  switches: {
    'drawThree=true': { title: 'Draw three', text: 'In this game the stock turns three cards at a time, and only the top one of them can be played.' },
    'unlimitedPasses=false': { title: 'Limited passes', text: 'In this game the waste turns back over only a few times: never with draw one, twice with draw three. Use the stock with care.' },
  },
};

/** Solitaire's own words; language packs replace them through labels.gameText. */
export const SOLITAIRE_TEXT = {
  stock: 'Stock',
  stockLeft: 'Stock, {n, plural, one {# card} other {# cards}}. Tap to turn',
  stockEmpty: 'Stock empty. Tap to turn the waste over',
  stockDone: 'Stock empty',
  waste: 'Waste',
  foundation: 'Foundation, {suit}',
  column: 'Column {n}',
  emptyColumn: 'Column {n}, empty',
  faceDown: '{n} face down',
  undo: 'Undo',
  hint: 'Hint',
  finish: 'Finish',
  pickTarget: 'Tap where it goes',
  stuck: 'No moves left. Undo a move, or start a new deal.',
  won: 'Table cleared!',
  finishReady: 'Every card is showing: tap Finish.',
  hintDraw: 'Hint: turn a card from the stock.',
  hintMove: 'Hint: move the {card} to {pile}.',
  hintNone: 'No helpful move. Try undo.',
  passesLeft: '{n, plural, one {# pass} other {# passes}} left',
  lastPass: 'Last pass through the stock',
  score: 'Score',
  drawOne: 'Draw one',
  drawThree: 'Draw three',
  onePass: 'Limited passes',
  keys: 'Arrows to move, Enter to pick up and put down, D to deal, U to undo, H for a hint',
};
export type SolitaireText = typeof SOLITAIRE_TEXT;
export const solitaireText = (labels: SageLabels): SolitaireText => gameText(labels, SOLITAIRE_GAME_ID, SOLITAIRE_TEXT);

const SUIT_WORDS = ['spades', 'hearts', 'diamonds', 'clubs'];

function pileName(id: number, text: SolitaireText): string {
  if (id < SOL_COLUMNS) return fmt('en', text.column, { n: id + 1 });
  if (id === SOL_WASTE) return text.waste;
  if (id >= SOL_FOUNDATION && id < SOL_FOUNDATION + 4) return fmt('en', text.foundation, { suit: SUIT_WORDS[id - SOL_FOUNDATION] });
  return text.stock;
}

/** The table to draw: stock and waste, the four foundations, then the seven columns. */
export function solitaireTable(state: SolitaireState, labels: SageLabels): PatienceTable {
  const text = solitaireText(labels);
  const canTurn = state.waste.length > 0 && state.passes < solitaireRedeals(state);
  const stock: PatiencePile = {
    id: SOL_STOCK,
    kind: 'stock',
    cards: state.stock.map(() => null),
    layout: 'stack',
    pickFrom: state.stock.length,
    label: state.stock.length ? fmt('en', text.stockLeft, { n: state.stock.length }) : canTurn ? text.stockEmpty : text.stockDone,
    mark: state.stock.length ? undefined : canTurn ? '↺' : '·',
    badge: state.stock.length ? String(state.stock.length) : undefined,
    pressable: state.stock.length > 0 || canTurn,
  };
  const waste: PatiencePile = { id: SOL_WASTE, kind: 'waste', cards: state.waste.slice(), layout: 'spread', spread: state.drawThree ? 3 : 1, pickFrom: Math.max(0, state.waste.length - 1), label: text.waste };
  const foundations = state.foundations.map(
    (n, suit): PatiencePile => ({
      id: SOL_FOUNDATION + suit,
      kind: 'foundation',
      cards: Array.from({ length: n }, (_, r) => suit * 13 + r),
      layout: 'stack',
      pickFrom: Math.max(0, n - 1),
      label: pileName(SOL_FOUNDATION + suit, text),
      mark: patienceSuitSymbol(suit),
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
      pickFrom: up.length ? down : cards.length,
      label: cards.length ? `${fmt('en', text.column, { n: col + 1 })}${down ? `, ${fmt('en', text.faceDown, { n: down })}` : ''}` : fmt('en', text.emptyColumn, { n: col + 1 }),
      mark: 'K',
    };
  });
  return {
    columns: SOL_COLUMNS,
    top: [{ pile: stock, col: 0 }, { pile: waste, col: 1, span: 2 }, ...foundations.map((pile, i) => ({ pile, col: 3 + i }))],
    rows,
  };
}

const countFrom = (state: SolitaireState, from: number, index: number) => (from < SOL_COLUMNS ? state.down[from].length + state.up[from].length - index : 1);

/** Which moves the table allows, for picking and highlighting. */
export function solitairePickRules(state: SolitaireState): PatienceRules {
  const legal = (from: number, index: number, to: number) => {
    const count = countFrom(state, from, index);
    const cards = solitaireMoveCards(state, from, to, count);
    if (!cards) return false;
    // Each card has its own foundation.
    return to < SOL_FOUNDATION || to === SOL_FOUNDATION + Math.floor(cards[0] / 13);
  };
  return {
    canDrop: legal,
    quick(from, index) {
      const count = countFrom(state, from, index);
      if (count === 1 && from < SOL_FOUNDATION) {
        const cards = solitaireMoveCards(state, from, SOL_FOUNDATION, 1);
        if (cards) return SOL_FOUNDATION + Math.floor(cards[0] / 13);
      }
      let empty: number | null = null;
      for (let to = 0; to < SOL_COLUMNS; to++) {
        if (!legal(from, index, to)) continue;
        if (state.up[to].length) return to;
        // A king already alone in its column has nowhere better to go.
        if (empty === null && !(from < SOL_COLUMNS && index === 0)) empty = to;
      }
      return empty;
    },
  };
}

/** The action for a move picked on the table. */
export const solitaireMovePayload = (state: SolitaireState, from: number, index: number, to: number) => ({ from, to, count: countFrom(state, from, index) });

export const solitaireEvents: EventDetector<SolitaireState> = (prev, next) => {
  if (next.turn === prev.turn) return [];
  const events: GameEvent[] = [];
  const before = prev.foundations.reduce((a, b) => a + b, 0);
  const after = next.foundations.reduce((a, b) => a + b, 0);
  const gained = next.score - prev.score;
  if (after > before && gained > 0 && !next.won) events.push({ kind: 'scored', points: gained });
  else if (gained < 0 && next.undos === prev.undos) events.push({ kind: 'pointsLost', points: -gained });
  if (next.won && !prev.won) events.push({ kind: 'solved' }, { kind: 'complete' });
  return events;
};

/** One line on how things stand: the picked card, a hint, a finish, or the end. */
export function solitaireStatus(state: SolitaireState, sel: PatienceSel | null, labels: SageLabels): string | null {
  const text = solitaireText(labels);
  if (state.won) return text.won;
  if (state.stuck) return text.stuck;
  if (sel) return text.pickTarget;
  if (state.hint) {
    if ('draw' in state.hint) return text.hintDraw;
    const { from, to, count } = state.hint;
    const card = from < SOL_COLUMNS ? state.up[from][state.up[from].length - count] : from === SOL_WASTE ? state.waste[state.waste.length - 1] : (from - SOL_FOUNDATION) * 13 + state.foundations[from - SOL_FOUNDATION] - 1;
    const dest = to >= SOL_FOUNDATION ? SOL_FOUNDATION + Math.floor(card / 13) : to;
    return fmt(labels, text.hintMove, { card: patienceCardName(card).toLowerCase(), pile: pileName(dest, text).toLowerCase() });
  }
  if (solitaireCanFinish(state)) return text.finishReady;
  if (!state.unlimitedPasses) {
    const left = solitaireRedeals(state) - state.passes;
    if (left === 0 && !state.stock.length) return null;
    return left === 0 ? text.lastPass : fmt(labels, text.passesLeft, { n: left + 1 });
  }
  return null;
}

/** The steps to animate for a state: the last card the game sent up, else the whole move. */
export function solitaireMoving(state: Pick<SolitaireState, 'last'>): SolitaireStep[] {
  const auto = state.last.filter((s) => s.auto);
  return auto.length ? auto.slice(-1) : state.last;
}

/** The level and rules in play, for a caption: "Medium · Draw three". */
export function solitaireCaption(state: Pick<SolitaireState, 'level' | 'drawThree' | 'unlimitedPasses'>, labels: SageLabels): string {
  const text = solitaireText(labels);
  const level = labels.choiceNames?.[`level.${state.level}`] ?? state.level;
  return [level, state.drawThree ? text.drawThree : text.drawOne, ...(state.unlimitedPasses ? [] : [text.onePass])].join(' · ');
}

/** Where the hint points on the table: the card (and those above it) and the pile it goes to. */
export function solitaireHintMark(state: SolitaireState): { from: number; index: number; to: number } | null {
  const h = state.hint;
  if (!h) return null;
  if ('draw' in h) return { from: SOL_STOCK, index: Math.max(0, state.stock.length - 1), to: -1 };
  const { from, to, count } = h;
  if (from < SOL_COLUMNS) {
    const card = state.up[from][state.up[from].length - count];
    return { from, index: state.down[from].length + state.up[from].length - count, to: to >= SOL_FOUNDATION ? SOL_FOUNDATION + Math.floor(card / 13) : to };
  }
  if (from === SOL_WASTE) {
    const card = state.waste[state.waste.length - 1];
    return { from, index: state.waste.length - 1, to: to >= SOL_FOUNDATION ? SOL_FOUNDATION + Math.floor(card / 13) : to };
  }
  return { from, index: Math.max(0, state.foundations[from - SOL_FOUNDATION] - 1), to };
}

/** The cards that just arrived somewhere, for the table to slide in (null when nothing moved onto a pile). */
export function solitaireArrival(state: Pick<SolitaireState, 'last'>): { from: number; to: number; count: number } | null {
  const steps = solitaireMoving(state);
  const step = steps[steps.length - 1];
  if (!step || step.to === SOL_STOCK) return null;
  return { from: step.from, to: step.to, count: step.cards.length };
}

/** Takes an auto step back off the table (for frames). */
function unsend(s: SolitaireState, step: SolitaireStep): SolitaireState {
  const card = step.cards[0];
  const suit = Math.floor(card / 13);
  const foundations = s.foundations.slice();
  foundations[suit]--;
  if (foundations[suit] !== cardRank(card) - 1) throw new Error('foundation mismatch');
  if (step.from === SOL_WASTE) return { ...s, foundations, waste: [...s.waste, card] };
  const up = s.up.map((u) => u.slice());
  const down = s.down.map((d) => d.slice());
  if (step.flipped >= 0) {
    if (up[step.from].length !== 1 || up[step.from][0] !== step.flipped) throw new Error('flip mismatch');
    up[step.from] = [];
    down[step.from].push(step.flipped);
  }
  up[step.from].push(card);
  return { ...s, foundations, up, down };
}

/**
 * Your move, then each card the game sent up by itself, one at a time. Null when the game sent
 * nothing up (the move simply shows).
 */
export function solitaireFrames(prev: SolitaireState, next: SolitaireState): PlaybackFrame<SolitaireState>[] | null {
  if (next.turn !== prev.turn + 1) return null;
  const autos = next.last.filter((s) => s.auto);
  const own = next.last.filter((s) => !s.auto);
  if (!autos.length) return null;
  const states: SolitaireState[] = [next];
  let s = next;
  for (let i = autos.length - 1; i >= 0; i--) {
    s = { ...unsend(s, autos[i]), won: false, over: false, stuck: false };
    states.unshift(s);
  }
  // states[0] is the table right after your own move; states[i + 1] after the i-th card sent up.
  return states.map((st, i) => ({
    state: i === states.length - 1 ? next : { ...st, last: i === 0 ? own : [autos[i - 1]] },
    ms: i === 0 ? PLAYBACK_MS.step : Math.round(PLAYBACK_MS.step * 0.6),
    by: 'you' as const,
  }));
}
