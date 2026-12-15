/**
 * Pieces of a card table shared by the modern card games of this set (Crazy Eights, Hearts,
 * Spades, Rummy): a hand that fits its width, another player's seat, and a suit picker.
 */
import React, { CSSProperties, ReactNode } from 'react';
import type { CardSuit } from '@sagegames/engine';
import { alpha, SageTheme } from '@sagegames/react-headless';
import { row, stack, typeStyle } from '../../ui';
import { CARD_ASPECT, PlayingCard, SUIT_SYMBOLS } from '../cards';

/** Cards may overlap down to this share of their width before the hand wraps onto another row. */
const MIN_SHOW = 0.42;

/** Split `n` cards into rows that fit `width` with each card showing at least MIN_SHOW of itself. */
export function handRows(n: number, width: number, cardW: number, gap = 6): { rows: number[]; step: number } {
  if (n <= 0) return { rows: [], step: cardW + gap };
  const perRow = Math.max(1, Math.floor((width - cardW) / (cardW * MIN_SHOW)) + 1);
  const rowsCount = Math.ceil(n / perRow);
  const per = Math.ceil(n / rowsCount);
  const rows: number[] = [];
  for (let left = n; left > 0; left -= per) rows.push(Math.min(per, left));
  const step = per <= 1 ? cardW + gap : Math.min(cardW + gap, (width - cardW) / (per - 1));
  return { rows, step };
}

/** A hand of cards laid out in one or more overlapping rows that fit `width`. */
export function CardHand<T>({
  items,
  width,
  cardW,
  render,
  testId,
  label,
}: {
  items: readonly T[];
  width: number;
  cardW: number;
  render: (item: T, index: number) => ReactNode;
  testId?: string;
  label: string;
}) {
  const { rows, step } = handRows(items.length, width, cardW);
  const lift = Math.round(cardW * CARD_ASPECT * 0.1);
  let at = 0;
  return (
    <div data-testid={testId} role="group" aria-label={label} style={stack(6, { alignItems: 'center', width: '100%', paddingTop: lift, userSelect: 'none' })}>
      {rows.map((count, r) => {
        const start = at;
        at += count;
        return (
          <div key={r} style={row(0, { justifyContent: 'center' })}>
            {items.slice(start, start + count).map((item, k) => (
              <div key={k} style={{ marginLeft: k ? Math.round(step - cardW) : 0, position: 'relative', zIndex: k }}>
                {render(item, start + k)}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** Another player's place at the table: name, a fan of card backs, and a line of facts. */
export function Seat({
  name,
  count,
  theme,
  accent,
  active,
  warn,
  detail,
  testId,
  countLabel,
  style,
}: {
  name: string;
  count: number;
  theme: SageTheme;
  accent: string;
  active?: boolean;
  warn?: boolean;
  detail?: ReactNode;
  testId?: string;
  countLabel: string;
  style?: CSSProperties;
}) {
  const c = theme.colors;
  const backW = 18;
  const shown = Math.min(count, 10);
  return (
    <div
      data-testid={testId}
      aria-label={`${name}, ${countLabel}`}
      style={stack(4, {
        alignItems: 'center',
        padding: `${theme.spacing.sm}px ${theme.spacing.md}px`,
        borderRadius: theme.radii.md,
        background: c.surface,
        border: `${active ? 2 : 1}px solid ${warn ? c.warning : active ? accent : c.border}`,
        minWidth: 92,
        ...style,
      })}
    >
      <div style={{ ...typeStyle(theme, theme.typography.caption), color: active ? c.text : c.textMuted, fontWeight: 700 }}>{name}</div>
      <div aria-hidden style={row(0, { height: Math.round(backW * CARD_ASPECT) })}>
        {Array.from({ length: shown }, (_, k) => (
          <div key={k} style={{ marginLeft: k ? -Math.round(backW * 0.6) : 0 }}>
            <PlayingCard card={null} width={backW} theme={theme} accent={accent} />
          </div>
        ))}
      </div>
      <div style={{ ...typeStyle(theme, theme.typography.caption), color: warn ? c.warning : c.textMuted, textAlign: 'center' }}>{detail ?? countLabel}</div>
    </div>
  );
}

/** Four buttons to pick a suit (1 to 4 on the keyboard: spades, hearts, diamonds, clubs). */
export function SuitPicker({
  theme,
  label,
  names,
  cursor,
  onPick,
  cancel,
  testId,
}: {
  theme: SageTheme;
  label: string;
  names: Record<CardSuit, string>;
  cursor: number;
  onPick: (suit: CardSuit) => void;
  cancel?: { label: string; onPress: () => void };
  testId?: string;
}) {
  const c = theme.colors;
  const suits: CardSuit[] = ['S', 'H', 'D', 'C'];
  return (
    <div role="group" aria-label={label} data-testid={testId} style={stack(6, { alignItems: 'center' })}>
      <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.text, fontWeight: 700 }}>{label}</div>
      <div style={row(8, { justifyContent: 'center', flexWrap: 'wrap', alignItems: 'center' })}>
        {suits.map((suit, k) => (
          <button
            key={suit}
            type="button"
            data-testid={testId ? `${testId}-${suit}` : undefined}
            aria-label={`${k + 1}: ${names[suit]}`}
            onClick={() => onPick(suit)}
            style={{
              width: 52,
              height: 52,
              borderRadius: theme.radii.md,
              border: `2px solid ${cursor === k ? c.primary : alpha('#111827', 0.2)}`,
              background: '#ffffff',
              color: suit === 'H' || suit === 'D' ? '#c8102e' : '#111827',
              fontSize: 28,
              lineHeight: 1,
              cursor: 'pointer',
              touchAction: 'manipulation',
            }}
          >
            {SUIT_SYMBOLS[suit]}
          </button>
        ))}
        {cancel && (
          <button type="button" onClick={cancel.onPress} style={{ ...typeStyle(theme, theme.typography.caption), background: 'none', border: 'none', color: c.textMuted, cursor: 'pointer', padding: 8 }}>
            {cancel.label}
          </button>
        )}
      </div>
    </div>
  );
}

/** A small round marker with a suit symbol, for the suit to follow or a broken suit. */
export function SuitMark({ suit, size = 18 }: { suit: CardSuit; size?: number }) {
  return (
    <span aria-hidden style={{ color: suit === 'H' || suit === 'D' ? '#c8102e' : '#111827', background: '#ffffff', borderRadius: size, width: size + 6, height: size + 6, display: 'inline-grid', placeItems: 'center', fontSize: size, lineHeight: 1 }}>
      {SUIT_SYMBOLS[suit]}
    </span>
  );
}
