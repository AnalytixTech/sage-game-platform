/**
 * Pieces of a card table shared by the modern card games of this set (Crazy Eights, Hearts,
 * Spades, Rummy): a hand that fits its width, another player’s seat, a suit picker and a trick.
 */
import React, { CSSProperties, ReactNode, useContext, useState } from 'react';
import type { CardSuit } from '@sagegames/engine';
import { alpha, SageTheme, Skin } from '@sagegames/react-headless';
import { Pop, row, stack, typeStyle, useLand } from '../../ui';
import { CARD_ASPECT, PlayingCard, SUIT_SYMBOLS, CardSkin } from '../cards';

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
  const skin = useContext(CardSkin);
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
        background: skin ? alpha(skin.color('ground', 'dark'), 0.3) : c.surface,
        borderWidth: active ? 2 : 1,
        borderStyle: 'solid',
        borderColor: warn ? c.warning : active ? accent : c.border,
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

/** The colour a suit is printed in. */
const suitInk = (skin: Skin | null, suit: CardSuit): string => (skin ? skin.color(suit === 'H' || suit === 'D' ? 'red' : 'black') : suit === 'H' || suit === 'D' ? '#c8102e' : '#111827');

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
  const skin = useContext(CardSkin);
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
              background: skin ? skin.color('card') : '#ffffff',
              color: suitInk(skin, suit),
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
  const skin = useContext(CardSkin);
  return (
    <span aria-hidden style={{ color: suitInk(skin, suit), background: skin ? skin.color('card') : '#ffffff', borderRadius: size, width: size + 6, height: size + 6, display: 'inline-grid', placeItems: 'center', fontSize: size, lineHeight: 1 }}>
      {SUIT_SYMBOLS[suit]}
    </span>
  );
}

/** One card of a trick: who played it (0 you, then clockwise round the table) and the card. */
/** A card thrown in from its player's side of the table. */
function Thrown({ card, dx, dy, children }: { card: number; dx: number; dy: number; children: ReactNode }) {
  const [slide] = useState({ dx, dy, key: card });
  return <div ref={useLand<HTMLDivElement>(true, { slide })}>{children}</div>;
}

export interface TrickCard {
  by: number;
  card: number;
}

/**
 * The cards of a trick in the middle of a four-seat table: you at the bottom, then the seats
 * clockwise (left, top, right). `center` shows while the trick is empty.
 */
export function TrickArea({
  trick,
  cardW,
  theme,
  seatName,
  cardName,
  winner,
  testId,
  label,
  center,
}: {
  trick: readonly TrickCard[];
  cardW: number;
  theme: SageTheme;
  seatName: (seat: number) => string;
  cardName: (card: number) => string;
  /** Seat whose card takes the trick, outlined once all four are down. */
  winner?: number | null;
  testId?: string;
  label: string;
  center?: ReactNode;
}) {
  const cardH = Math.round(cardW * CARD_ASPECT);
  const w = Math.round(cardW * 3.2);
  const h = Math.round(cardH * 2.3);
  const place = (seat: number): CSSProperties => {
    if (seat === 0) return { left: (w - cardW) / 2, bottom: 0 };
    if (seat === 2) return { left: (w - cardW) / 2, top: 0 };
    if (seat === 1) return { left: 0, top: (h - cardH) / 2 };
    return { right: 0, top: (h - cardH) / 2 };
  };
  const skin = useContext(CardSkin);
  const spoken = trick.map((p) => `${seatName(p.by)}: ${cardName(p.card)}`).join(', ');
  return (
    <div data-testid={testId} role="group" aria-label={spoken ? `${label}: ${spoken}` : label} style={{ position: 'relative', width: w, height: h, flex: 'none' }}>
      {!trick.length && center ? <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>{center}</div> : null}
      {trick.map((p) => (
        <div key={p.card} style={{ position: 'absolute', ...place(p.by), zIndex: 1 }}>
          {skin ? (
            <Thrown card={p.card} dx={p.by === 1 ? -cardW * 1.3 : p.by === 3 ? cardW * 1.3 : 0} dy={p.by === 0 ? cardH * 1.3 : p.by === 2 ? -cardH * 1.3 : 0}>
              <PlayingCard card={p.card} width={cardW} theme={theme} highlight={winner === p.by} label={`${seatName(p.by)}: ${cardName(p.card)}`} testId={testId ? `${testId}-${p.card}` : undefined} />
            </Thrown>
          ) : (
            <Pop trigger={p.card}>
              <PlayingCard card={p.card} width={cardW} theme={theme} highlight={winner === p.by} label={`${seatName(p.by)}: ${cardName(p.card)}`} testId={testId ? `${testId}-${p.card}` : undefined} />
            </Pop>
          )}
        </div>
      ))}
    </div>
  );
}
