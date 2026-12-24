/**
 * A standard playing card, shared by the card games of the modern set (Solitaire, Hearts, Rummy…).
 * Cards are numbers 0 to 51 (see @sagegames/engine cards). Pass `card={null}` for a card face down.
 */
import React, { createContext, CSSProperties, useContext } from 'react';
import { cardRankName, cardSuit, isRedCard, PlayingCardId } from '@sagegames/engine';
import { alpha, SageTheme, Skin } from '@sagegames/react-headless';
import { font } from '../ui';

export const SUIT_SYMBOLS: Record<'S' | 'H' | 'D' | 'C', string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
const SUIT_WORDS: Record<'S' | 'H' | 'D' | 'C', string> = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
const RANK_WORDS: Record<string, string> = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' };
/** Height over width. */
export const CARD_ASPECT = 1.4;
const RED = '#c8102e';
const BLACK = '#111827';

/** "Queen of hearts": a card's name for screen readers (English; views may pass their own). */
export function cardSpokenName(card: PlayingCardId): string {
  const rank = cardRankName(card);
  return `${RANK_WORDS[rank] ?? rank} of ${SUIT_WORDS[cardSuit(card)]}`;
}

/** The rich drawings of the game whose cards these are, or null. Its view provides them. */
export const CardSkin = createContext<Skin | null>(null);

export interface PlayingCardProps {
  /** The card, or null when it lies face down. */
  card: PlayingCardId | null;
  width: number;
  theme: SageTheme;
  /** Lifted and outlined: picked to play or to move. */
  selected?: boolean;
  /** Outlined in the accent: a card that may be played now. */
  highlight?: boolean;
  /** Greyed out: can't be played now. */
  dimmed?: boolean;
  accent?: string;
  onPress?: () => void;
  disabled?: boolean;
  /** Screen reader name; defaults to the card's English name, or "Face-down card". */
  label?: string;
  testId?: string;
  style?: CSSProperties;
}

export function PlayingCard({ card, width, theme, selected, highlight, dimmed, accent, onPress, disabled, label, testId, style }: PlayingCardProps) {
  const height = Math.round(width * CARD_ASPECT);
  const skin = useContext(CardSkin);
  const ring = accent ?? theme.colors.primary;
  const radius = Math.max(4, Math.round(width * 0.09));
  const base: CSSProperties = {
    position: 'relative',
    width,
    height,
    flex: 'none',
    borderRadius: skin ? width * 0.1 * skin.look.corners : radius,
    boxSizing: 'border-box',
    padding: 0,
    border: skin ? 'none' : `1px solid ${alpha(BLACK, 0.18)}`,
    boxShadow: selected ? `0 0 0 3px ${ring}, 0 6px 14px ${alpha(BLACK, 0.3)}` : highlight ? `0 0 0 2px ${ring}` : skin ? 'none' : `0 1px 3px ${alpha(BLACK, 0.25)}`,
    transform: selected ? `translateY(-${Math.round(height * 0.08)}px)` : undefined,
    transition: 'transform 140ms ease, box-shadow 140ms ease',
    opacity: dimmed && !skin ? 0.55 : 1,
    cursor: onPress && !disabled ? 'pointer' : 'default',
    ...(skin ? { background: 'none', isolation: 'isolate' as const } : { overflow: 'hidden' as const }),
    ...style,
  };
  const name = label ?? (card === null ? 'Face-down card' : cardSpokenName(card));
  const Tag = onPress ? 'button' : 'div';
  const common = {
    'data-testid': testId,
    'aria-label': name,
    ...(onPress ? { type: 'button' as const, onClick: onPress, disabled: !!disabled } : { role: 'img' }),
  };
  if (skin) {
    return (
      <Tag {...common} style={base}>
        {card === null ? skin.behind('back', width, height, { dim: dimmed }) : skin.behind('card', width, height, { rank: cardRankName(card), suit: cardSuit(card), dim: dimmed })}
      </Tag>
    );
  }
  if (card === null) {
    const back = accent ?? theme.colors.primary;
    return (
      <Tag {...common} style={{ ...base, background: back }}>
        <span
          style={{
            position: 'absolute',
            inset: Math.max(3, Math.round(width * 0.07)),
            borderRadius: Math.max(2, radius - 3),
            border: `1.5px solid ${alpha('#ffffff', 0.55)}`,
            backgroundImage: `repeating-linear-gradient(45deg, ${alpha('#ffffff', 0.16)} 0 4px, transparent 4px 9px)`,
          }}
        />
      </Tag>
    );
  }
  const suit = cardSuit(card);
  const color = isRedCard(card) ? RED : BLACK;
  const corner = Math.max(10, Math.round(width * 0.27));
  return (
    <Tag {...common} style={{ ...base, background: '#ffffff', color }}>
      <span aria-hidden style={{ position: 'absolute', top: Math.round(width * 0.05), left: Math.round(width * 0.08), display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1 }}>
        <span style={{ ...font(theme, 'bold'), fontSize: corner }}>{cardRankName(card)}</span>
        <span style={{ fontSize: Math.round(corner * 0.85) }}>{SUIT_SYMBOLS[suit]}</span>
      </span>
      <span aria-hidden style={{ position: 'absolute', right: Math.round(width * 0.1), bottom: Math.round(width * 0.06), fontSize: Math.round(width * 0.5), lineHeight: 1 }}>
        {SUIT_SYMBOLS[suit]}
      </span>
    </Tag>
  );
}
