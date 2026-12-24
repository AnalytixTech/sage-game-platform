/** FreeCell: how to play, the table, events, status and move playback, for the web and React Native views. */
import { cardRank } from '@sagegames/engine';
import {
  FC_CELL,
  FC_COLUMNS,
  FC_FOUNDATION,
  FREECELL_GAME_ID,
  freecellCanFinish,
  freecellMoveCards,
  freecellMoveLimit,
  freecellRunLength,
  FreecellState,
  FreecellStep,
} from '@sagegames/game-freecell';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';
import { PatiencePile, PatienceRules, PatienceSel, PatienceTable, patienceCardName, patienceSuitSymbol } from './solitaire/table';

export const freecellGuide: GameGuide = {
  goal: 'Move all 52 cards onto the four foundations, each suit from ace up to king.',
  steps: [
    { title: 'The table', text: 'Every card is dealt face up into eight columns. Top left are the free cells, each holding one card; top right are the four foundations.' },
    { title: 'Building columns', text: 'In the columns, put a card on one a rank higher of the other colour: a red 7 on a black 8. Any card may go into an empty column.' },
    { title: 'Free cells', text: 'Park any card in an empty free cell to get at the cards under it, and bring it back out when it fits somewhere.' },
    { title: 'Moving runs', text: 'Cards move one at a time, but the game moves a run for you when there is room to shift it card by card: one more card than your empty cells, doubled for each empty column.' },
    { title: 'Help', text: 'Cards nothing could still need go up by themselves. Undo takes back a move, and Hint finds a move that leads to a win (it costs a few points).' },
    { title: 'Your first game', text: 'Tap a card, then where it goes, or drag it there. Tap a card twice to send it to its best place.' },
  ],
  switches: {
    'sameSuit=true': { title: 'Build by suit', text: 'In this game a card goes only on the next card up of its own suit: the 7 of hearts on the 8 of hearts. Runs that move together are one suit too.' },
    'autoPlay=false': { title: 'Play every card yourself', text: 'In this game no card goes up to the foundations by itself. Send each one up yourself, or tap Finish once the columns run down in order.' },
  },
};

/** FreeCell's own words; language packs replace them through labels.gameText. */
export const FREECELL_TEXT = {
  cell: 'Free cell {n}',
  emptyCell: 'Free cell {n}, empty',
  foundation: 'Foundation, {suit}',
  column: 'Column {n}',
  emptyColumn: 'Column {n}, empty',
  undo: 'Undo',
  hint: 'Hint',
  finish: 'Finish',
  pickTarget: 'Tap where it goes',
  tooMany: 'Only {n, plural, one {# card can move} other {# cards can move together}} now. Empty a cell or a column first.',
  stuck: 'No moves left. Undo a move to try another way.',
  won: 'Every card is home!',
  finishReady: 'The columns are in order: tap Finish.',
  hintMove: 'Hint: move the {card} to {pile}.',
  canMove: '{n, plural, one {You can move one card at a time} other {Runs of up to # cards can move}}',
  cells: '{n} free cells',
  bySuit: 'By suit',
  inColours: 'Alternate colours',
  keys: 'Arrows to move, Enter to pick up and put down, U to undo, H for a hint',
};
export type FreecellText = typeof FREECELL_TEXT;
export const freecellText = (labels: SageLabels): FreecellText => gameText(labels, FREECELL_GAME_ID, FREECELL_TEXT);

const SUIT_WORDS = ['spades', 'hearts', 'diamonds', 'clubs'];

function pileName(id: number, text: FreecellText): string {
  if (id < FC_COLUMNS) return fmt('en', text.column, { n: id + 1 });
  if (id < FC_FOUNDATION) return fmt('en', text.cell, { n: id - FC_CELL + 1 });
  return fmt('en', text.foundation, { suit: SUIT_WORDS[id - FC_FOUNDATION] });
}

/** The table to draw: free cells and foundations along the top, then the eight columns. */
export function freecellTable(state: FreecellState, labels: SageLabels): PatienceTable {
  const text = freecellText(labels);
  const cells = state.cells.map(
    (card, i): PatiencePile => ({
      id: FC_CELL + i,
      kind: 'cell',
      cards: card >= 0 ? [card] : [],
      layout: 'stack',
      pickFrom: 0,
      label: card >= 0 ? fmt('en', text.cell, { n: i + 1 }) : fmt('en', text.emptyCell, { n: i + 1 }),
    })
  );
  const foundations = state.foundations.map(
    (n, suit): PatiencePile => ({
      id: FC_FOUNDATION + suit,
      kind: 'foundation',
      cards: Array.from({ length: n }, (_, r) => suit * 13 + r),
      layout: 'stack',
      // Cards don't come back down from the foundations in FreeCell.
      pickFrom: n,
      label: pileName(FC_FOUNDATION + suit, text),
      mark: patienceSuitSymbol(suit),
    })
  );
  const rows = state.columns.map(
    (cards, col): PatiencePile => ({
      id: col,
      kind: 'column',
      cards: cards.slice(),
      layout: 'fan',
      pickFrom: cards.length - freecellRunLength(cards, state.sameSuit),
      label: cards.length ? fmt('en', text.column, { n: col + 1 }) : fmt('en', text.emptyColumn, { n: col + 1 }),
    })
  );
  return {
    columns: FC_COLUMNS,
    top: [...cells.map((pile, i) => ({ pile, col: i })), ...foundations.map((pile, i) => ({ pile, col: 4 + i }))],
    rows,
  };
}

const countFrom = (state: FreecellState, from: number, index: number) => (from < FC_COLUMNS ? state.columns[from].length - index : 1);

/** Which moves the table allows, for picking and highlighting. */
export function freecellPickRules(state: FreecellState): PatienceRules {
  const legal = (from: number, index: number, to: number) => {
    const cards = freecellMoveCards(state, from, to, countFrom(state, from, index));
    if (!cards) return false;
    return to < FC_FOUNDATION || to === FC_FOUNDATION + Math.floor(cards[0] / 13);
  };
  return {
    canDrop: legal,
    quick(from, index) {
      const count = countFrom(state, from, index);
      if (count === 1) {
        const cards = freecellMoveCards(state, from, FC_FOUNDATION, 1);
        if (cards) return FC_FOUNDATION + Math.floor(cards[0] / 13);
      }
      let empty: number | null = null;
      for (let to = 0; to < FC_COLUMNS; to++) {
        if (!legal(from, index, to)) continue;
        if (state.columns[to].length) return to;
        // A whole column has nothing to gain from another empty one.
        if (empty === null && !(from < FC_COLUMNS && index === 0)) empty = to;
      }
      if (empty !== null) return empty;
      if (count === 1 && from < FC_COLUMNS) {
        for (let i = 0; i < state.cellCount; i++) if (state.cells[i] < 0) return FC_CELL + i;
      }
      return null;
    },
  };
}

/** The action for a move picked on the table. */
export const freecellMovePayload = (state: FreecellState, from: number, index: number, to: number) => ({ from, to, count: countFrom(state, from, index) });

export const freecellEvents: EventDetector<FreecellState> = (prev, next) => {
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

/** The level and rules in play, for a caption: "Hard · 3 free cells · By suit". */
export function freecellCaption(state: Pick<FreecellState, 'level' | 'cellCount' | 'sameSuit'>, labels: SageLabels): string {
  const text = freecellText(labels);
  const level = labels.choiceNames?.[`level.${state.level}`] ?? state.level;
  return [level, fmt(labels, text.cells, { n: state.cellCount }), state.sameSuit ? text.bySuit : text.inColours].join(' · ');
}

/** One line on how things stand: the picked run, a hint, a finish, or the end. */
export function freecellStatus(state: FreecellState, sel: PatienceSel | null, labels: SageLabels): string | null {
  const text = freecellText(labels);
  if (state.won) return text.won;
  if (state.stuck) return text.stuck;
  if (sel) {
    const count = countFrom(state, sel.pile, sel.index);
    const most = freecellMoveLimit(state, false);
    return count > most ? fmt(labels, text.tooMany, { n: most }) : text.pickTarget;
  }
  if (state.hint) {
    const { from, to, count } = state.hint;
    const card = from < FC_COLUMNS ? state.columns[from][state.columns[from].length - count] : state.cells[from - FC_CELL];
    const dest = to >= FC_FOUNDATION ? FC_FOUNDATION + Math.floor(card / 13) : to;
    return fmt(labels, text.hintMove, { card: patienceCardName(card).toLowerCase(), pile: pileName(dest, text).toLowerCase() });
  }
  if (freecellCanFinish(state)) return text.finishReady;
  return fmt(labels, text.canMove, { n: Math.min(13, freecellMoveLimit(state, false)) });
}

/** Where the hint points on the table. */
export function freecellHintMark(state: FreecellState): { from: number; index: number; to: number } | null {
  const h = state.hint;
  if (!h) return null;
  const card = h.from < FC_COLUMNS ? state.columns[h.from][state.columns[h.from].length - h.count] : state.cells[h.from - FC_CELL];
  return {
    from: h.from,
    index: h.from < FC_COLUMNS ? state.columns[h.from].length - h.count : 0,
    to: h.to >= FC_FOUNDATION ? FC_FOUNDATION + Math.floor(card / 13) : h.to,
  };
}

/** The cards that just arrived somewhere, for the table to slide in: the last card sent up, else the move. */
export function freecellArrival(state: Pick<FreecellState, 'last'>): { from: number; to: number; count: number } | null {
  const step = state.last[state.last.length - 1];
  return step ? { from: step.from, to: step.to, count: step.cards.length } : null;
}

/** Takes a card the game sent up back off its foundation (for frames). */
function unsend(s: FreecellState, step: FreecellStep): FreecellState {
  const card = step.cards[0];
  const suit = Math.floor(card / 13);
  const foundations = s.foundations.slice();
  foundations[suit]--;
  if (foundations[suit] !== cardRank(card) - 1) throw new Error('foundation mismatch');
  if (step.from < FC_COLUMNS) {
    const columns = s.columns.map((c) => c.slice());
    columns[step.from].push(card);
    return { ...s, foundations, columns };
  }
  const cells = s.cells.slice();
  cells[step.from - FC_CELL] = card;
  return { ...s, foundations, cells };
}

/** Your move, then each card the game sent up by itself, one at a time (null when none went up). */
export function freecellFrames(prev: FreecellState, next: FreecellState): PlaybackFrame<FreecellState>[] | null {
  if (next.turn !== prev.turn + 1) return null;
  const autos = next.last.filter((s) => s.auto);
  const own = next.last.filter((s) => !s.auto);
  if (!autos.length) return null;
  const states: FreecellState[] = [next];
  let s = next;
  for (let i = autos.length - 1; i >= 0; i--) {
    s = { ...unsend(s, autos[i]), won: false, over: false, stuck: false };
    states.unshift(s);
  }
  // states[0] is the table right after your own move (the finish has none); then one card up at a time.
  const frames = states.map((st, i) => ({
    state: i === states.length - 1 ? next : { ...st, last: i === 0 ? own : [autos[i - 1]] },
    ms: i === 0 ? PLAYBACK_MS.step : Math.round(PLAYBACK_MS.step * 0.6),
    by: 'you' as const,
  }));
  return own.length ? frames : frames.slice(1);
}
