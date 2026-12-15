/**
 * The card table shared by the patience games (Solitaire, Free Cell, Spider Solitaire): a model of
 * the piles to draw, and the tap/keyboard logic for picking up a card or run and putting it down.
 * Shared by the web and React Native views, so all three games play the same way.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type PatiencePileKind = 'stock' | 'waste' | 'foundation' | 'column' | 'cell';

export interface PatiencePile {
  /** The pile's number in the game's actions. */
  id: number;
  kind: PatiencePileKind;
  /** Bottom first; null for a card lying face down. */
  cards: Array<number | null>;
  /** 'fan' spreads cards down a column, 'spread' shows the top `spread` cards side by side, 'stack' only the top card. */
  layout: 'fan' | 'spread' | 'stack';
  /** Cards shown side by side for 'spread'. */
  spread?: number;
  /** The first card that can be picked up (with every card above it); cards.length when none. */
  pickFrom: number;
  /** Accessible name of the pile. */
  label: string;
  /** Shown on an empty pile: a suit symbol, "K", or a count. */
  mark?: string;
  /** A number shown on the pile (cards left in the stock, deals left). */
  badge?: string;
  /** Tapping the pile itself does something (the stock deals). */
  pressable?: boolean;
}

export interface PatienceTable {
  /** Columns of the grid the table is laid out on. */
  columns: number;
  /** Piles along the top, each at a grid column (the stock, waste, cells and foundations). */
  top: Array<{ pile: PatiencePile; col: number; span?: number }>;
  /** The columns below, one per grid column. */
  rows: PatiencePile[];
}

export interface PatienceSel {
  pile: number;
  index: number;
}

/** What a game says about its moves, for the pick logic. */
export interface PatienceRules {
  /** Whether the card at `index` (and every card above it) may go on pile `to`. */
  canDrop(from: number, index: number, to: number): boolean;
  /** Where one tap on a card sends it (a foundation first, then a column), or null. */
  quick(from: number, index: number): number | null;
}

export interface PatiencePick {
  sel: PatienceSel | null;
  /** Pile under the keyboard cursor. */
  focus: number;
  /** Piles the selection may go to (for highlighting). */
  targets: ReadonlySet<number>;
  onCard(pile: number, index: number): void;
  onPile(pile: number): void;
  /** Handle a key; true when it was used. */
  onKey(key: string): boolean;
  clear(): void;
}

export function patiencePiles(table: PatienceTable): PatiencePile[] {
  return [...table.top.map((t) => t.pile), ...table.rows];
}

export function findPile(table: PatienceTable, id: number): PatiencePile | undefined {
  return patiencePiles(table).find((p) => p.id === id);
}

/**
 * Tap a card to pick it up (with the cards on top of it), then tap where it goes. Tapping the
 * picked card again sends it to the best place for it. A tap on the stock deals. With the
 * keyboard: arrows move between piles, Enter or Space picks up the longest run (or deals from
 * the stock) and puts it down on the pile under the cursor, Escape lets go.
 *
 * @param move called with a legal move: the card at `index` of `from` (and those above it) to `to`
 * @param deal what a tap on a pressable pile does
 * @param resetKey changes after every move, to drop the selection
 */
export function usePatiencePick(table: PatienceTable, rules: PatienceRules, move: (from: number, index: number, to: number) => void, deal: (pile: number) => void, resetKey: unknown, disabled = false): PatiencePick {
  const [sel, setSel] = useState<PatienceSel | null>(null);
  const [focus, setFocus] = useState(() => table.rows[0]?.id ?? 0);
  const ref = useRef({ table, rules, move, deal, disabled });
  ref.current = { table, rules, move, deal, disabled };
  const selRef = useRef(sel);
  selRef.current = sel;

  useEffect(() => setSel(null), [resetKey]);

  const pick = useCallback((pile: number, index: number) => {
    const p = findPile(ref.current.table, pile);
    if (!p || index < p.pickFrom || index >= p.cards.length) return false;
    setSel({ pile, index });
    return true;
  }, []);

  const tryDrop = useCallback((from: PatienceSel, to: number): boolean => {
    const { rules: r, move: m } = ref.current;
    if (from.pile === to || !r.canDrop(from.pile, from.index, to)) return false;
    m(from.pile, from.index, to);
    setSel(null);
    return true;
  }, []);

  const onCard = useCallback((pile: number, index: number) => {
    const { table: t, rules: r, deal: d, disabled: off } = ref.current;
    if (off) return;
    const p = findPile(t, pile);
    if (!p) return;
    setFocus(pile);
    if (p.pressable) {
      setSel(null);
      d(pile);
      return;
    }
    const current = selRef.current;
    if (current) {
      if (current.pile === pile && current.index === index) {
        const to = r.quick(pile, index);
        setSel(null);
        if (to !== null) ref.current.move(pile, index, to);
        return;
      }
      if (current.pile !== pile && tryDrop(current, pile)) return;
    }
    setSel(index >= p.pickFrom && index < p.cards.length ? { pile, index } : null);
  }, [tryDrop]);

  const onPile = useCallback((pile: number) => {
    const { table: t, disabled: off } = ref.current;
    if (off) return;
    const p = findPile(t, pile);
    if (!p) return;
    setFocus(pile);
    if (p.pressable) {
      setSel(null);
      ref.current.deal(pile);
      return;
    }
    const current = selRef.current;
    if (current && current.pile !== pile && tryDrop(current, pile)) return;
    // A tap on a pile's empty space picks up its top card, if it can be picked up.
    setSel(!current && p.cards.length && p.pickFrom < p.cards.length ? { pile, index: p.cards.length - 1 } : null);
  }, [tryDrop]);

  const onKey = useCallback(
    (key: string): boolean => {
      const { table: t, rules: r, disabled: off } = ref.current;
      if (off) return false;
      const rows: number[][] = [t.top.slice().sort((a, b) => a.col - b.col).map((x) => x.pile.id), t.rows.map((p) => p.id)].filter((row) => row.length);
      const colOf = (id: number) => {
        const top = t.top.find((x) => x.pile.id === id);
        return top ? top.col : t.rows.findIndex((p) => p.id === id);
      };
      const rowOf = (id: number) => rows.findIndex((row) => row.includes(id));
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const row = rows[Math.max(0, rowOf(focus))];
        const i = row.indexOf(focus);
        const next = row[(Math.max(0, i) + (key === 'ArrowRight' ? 1 : row.length - 1)) % row.length];
        setFocus(next);
        return true;
      }
      if (key === 'ArrowUp' || key === 'ArrowDown') {
        const at = Math.max(0, rowOf(focus));
        const to = rows[Math.min(rows.length - 1, Math.max(0, at + (key === 'ArrowDown' ? 1 : -1)))];
        const col = colOf(focus);
        let best = to[0];
        for (const id of to) if (Math.abs(colOf(id) - col) < Math.abs(colOf(best) - col)) best = id;
        setFocus(best);
        return true;
      }
      if (key === 'Escape') {
        if (!sel) return false;
        setSel(null);
        return true;
      }
      if (key === 'Enter' || key === ' ') {
        const p = findPile(t, focus);
        if (!p) return false;
        if (p.pressable && !sel) {
          ref.current.deal(focus);
          return true;
        }
        if (sel) {
          if (sel.pile === focus) {
            const to = r.quick(sel.pile, sel.index);
            if (to !== null) ref.current.move(sel.pile, sel.index, to);
            setSel(null);
            return true;
          }
          // The longest part of the picked run that fits.
          const from = findPile(t, sel.pile);
          if (from) {
            for (let i = sel.index; i < from.cards.length; i++) if (tryDrop({ pile: sel.pile, index: i }, focus)) return true;
          }
          setSel(null);
          return true;
        }
        if (p.cards.length && p.pickFrom < p.cards.length) pick(focus, p.pickFrom);
        return true;
      }
      return false;
    },
    [focus, sel, pick, tryDrop]
  );

  const targets = useMemo(() => {
    if (!sel) return new Set<number>();
    return new Set(patiencePiles(table).filter((p) => p.id !== sel.pile && rules.canDrop(sel.pile, sel.index, p.id)).map((p) => p.id));
  }, [sel, table, rules]);

  const clear = useCallback(() => setSel(null), []);
  return { sel, focus, targets, onCard, onPile, onKey, clear };
}

/** "3:07": minutes and seconds of play. */
export function patienceClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const SUIT_SYMBOLS = ['♠', '♥', '♦', '♣'];
const SUIT_WORDS = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANK_WORDS = ['', 'Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'];

/** A suit's symbol, by suit number (spades, hearts, diamonds, clubs). */
export const patienceSuitSymbol = (suit: number) => SUIT_SYMBOLS[suit] ?? '';
/** "Queen of hearts" (English; a card of 0 to 51). */
export function patienceCardName(card: number): string {
  return `${RANK_WORDS[(card % 13) + 1]} of ${SUIT_WORDS[Math.floor(card / 13)]}`;
}
