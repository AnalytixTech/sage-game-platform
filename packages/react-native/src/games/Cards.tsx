/**
 * A standard playing card for React Native, shared by the card games of the modern set.
 * Cards are numbers 0 to 51 (see @sagegames/engine cards). Pass `card={null}` for a card face down.
 */
import React, { createContext, useContext } from 'react';
import { Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import { cardRankName, cardSuit, isRedCard, PlayingCardId } from '@sagegames/engine';
import { alpha, SageTheme, Skin } from '@sagegames/react-headless';
import { font } from '../ui/primitives';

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
  card: PlayingCardId | null;
  width: number;
  theme: SageTheme;
  selected?: boolean;
  highlight?: boolean;
  dimmed?: boolean;
  accent?: string;
  onPress?: () => void;
  disabled?: boolean;
  label?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function PlayingCard({ card, width, theme, selected, highlight, dimmed, accent, onPress, disabled, label, testID, style }: PlayingCardProps) {
  const height = Math.round(width * CARD_ASPECT);
  const skin = useContext(CardSkin);
  const ring = accent ?? theme.colors.primary;
  const radius = Math.max(4, Math.round(width * 0.09));
  const box: ViewStyle = {
    width,
    height,
    borderRadius: radius,
    borderWidth: selected ? 3 : highlight ? 2 : 1,
    borderColor: selected || highlight ? ring : alpha(BLACK, 0.18),
    overflow: 'hidden',
    opacity: dimmed ? 0.55 : 1,
    transform: selected ? [{ translateY: -Math.round(height * 0.08) }] : undefined,
    backgroundColor: card === null ? ring : '#ffffff',
    ...(skin ? { backgroundColor: 'transparent', borderWidth: 0, overflow: 'visible', opacity: 1 } : null),
  };
  const name = label ?? (card === null ? 'Face-down card' : cardSpokenName(card));
  let face: React.ReactNode;
  if (skin) {
    face = (
      <>
        {card === null ? skin.behind('back', width, height, { dim: dimmed }) : skin.behind('card', width, height, { rank: cardRankName(card), suit: cardSuit(card), dim: dimmed })}
        {selected || highlight ? <View style={{ position: 'absolute', left: -2, top: -2, right: -2, bottom: -2, borderWidth: selected ? 3 : 2, borderColor: ring, borderRadius: width * 0.1 * skin.look.corners + 2 }} /> : null}
      </>
    );
  } else if (card === null) {
    const inset = Math.max(3, Math.round(width * 0.07));
    face = <View style={{ position: 'absolute', top: inset, left: inset, right: inset, bottom: inset, borderRadius: Math.max(2, radius - 3), borderWidth: 1.5, borderColor: alpha('#ffffff', 0.55) }} />;
  } else {
    const color = isRedCard(card) ? RED : BLACK;
    const corner = Math.max(10, Math.round(width * 0.27));
    const suit = SUIT_SYMBOLS[cardSuit(card)];
    face = (
      <>
        <View style={{ position: 'absolute', top: Math.round(width * 0.05), left: Math.round(width * 0.08), alignItems: 'center' }}>
          <Text style={{ ...font(theme, 'bold'), fontSize: corner, lineHeight: corner * 1.1, color }}>{cardRankName(card)}</Text>
          <Text style={{ fontSize: Math.round(corner * 0.85), lineHeight: corner, color }}>{suit}</Text>
        </View>
        <Text style={{ position: 'absolute', right: Math.round(width * 0.1), bottom: Math.round(width * 0.04), fontSize: Math.round(width * 0.5), color }}>{suit}</Text>
      </>
    );
  }
  if (onPress) {
    return (
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ disabled: !!disabled, selected: !!selected }} disabled={disabled} onPress={onPress} style={[box, style]}>
        {face}
      </Pressable>
    );
  }
  return (
    <View testID={testID} accessible accessibilityRole="image" accessibilityLabel={name} style={[box, style]}>
      {face}
    </View>
  );
}
