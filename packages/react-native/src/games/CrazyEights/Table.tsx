/**
 * Pieces of a card table for React Native, shared by the modern card games of this set (Crazy
 * Eights, Hearts, Spades, Rummy): a hand that fits its width, another player’s seat, a suit picker
 * and a trick.
 */
import React, { ReactNode, useContext, useState } from 'react';
import { Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import type { CardSuit } from '@sagegames/engine';
import { alpha, SageTheme, Skin } from '@sagegames/react-headless';
import { Pop, typeStyle, Land } from '../../ui/primitives';
import { CARD_ASPECT, PlayingCard, SUIT_SYMBOLS, CardSkin } from '../Cards';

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

export function CardHand<T>({ items, width, cardW, render, testID }: { items: readonly T[]; width: number; cardW: number; render: (item: T, index: number) => ReactNode; testID?: string }) {
  const { rows, step } = handRows(items.length, width, cardW);
  let at = 0;
  return (
    <View testID={testID} style={{ alignItems: 'center', gap: 6, paddingTop: Math.round(cardW * CARD_ASPECT * 0.1), alignSelf: 'stretch' }}>
      {rows.map((count, r) => {
        const start = at;
        at += count;
        return (
          <View key={r} style={{ flexDirection: 'row', justifyContent: 'center' }}>
            {items.slice(start, start + count).map((item, k) => (
              <View key={k} style={{ marginLeft: k ? Math.round(step - cardW) : 0, zIndex: k }}>
                {render(item, start + k)}
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}

export function Seat({
  name,
  count,
  theme,
  accent,
  active,
  warn,
  detail,
  testID,
  countLabel,
  style,
}: {
  name: string;
  count: number;
  theme: SageTheme;
  accent: string;
  active?: boolean;
  warn?: boolean;
  detail?: string;
  testID?: string;
  countLabel: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = theme.colors;
  const skin = useContext(CardSkin);
  const backW = 16;
  const caption = typeStyle(theme, theme.typography.caption);
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={`${name}, ${countLabel}`}
      style={[
        { alignItems: 'center', gap: 4, padding: theme.spacing.sm, borderRadius: theme.radii.md, backgroundColor: skin ? alpha(skin.color('ground', 'dark'), 0.3) : c.surface, borderWidth: active ? 2 : 1, borderColor: warn ? c.warning : active ? accent : c.border, minWidth: 88 },
        style,
      ]}
    >
      <Text style={[caption, { color: active ? c.text : c.textMuted, fontWeight: '700' }]}>{name}</Text>
      <View style={{ flexDirection: 'row', height: Math.round(backW * CARD_ASPECT) }}>
        {Array.from({ length: Math.min(count, 10) }, (_, k) => (
          <View key={k} style={{ marginLeft: k ? -Math.round(backW * 0.6) : 0 }}>
            <PlayingCard card={null} width={backW} theme={theme} accent={accent} />
          </View>
        ))}
      </View>
      <Text style={[caption, { color: warn ? c.warning : c.textMuted, textAlign: 'center' }]}>{detail ?? countLabel}</Text>
    </View>
  );
}

/** The colour a suit is printed in. */
const suitInk = (skin: Skin | null, suit: CardSuit): string => (skin ? skin.color(suit === 'H' || suit === 'D' ? 'red' : 'black') : suit === 'H' || suit === 'D' ? '#c8102e' : '#111827');

export function SuitPicker({
  theme,
  label,
  names,
  onPick,
  cancel,
  testID,
}: {
  theme: SageTheme;
  label: string;
  names: Record<CardSuit, string>;
  onPick: (suit: CardSuit) => void;
  cancel?: { label: string; onPress: () => void };
  testID?: string;
}) {
  const c = theme.colors;
  const skin = useContext(CardSkin);
  const suits: CardSuit[] = ['S', 'H', 'D', 'C'];
  return (
    <View testID={testID} accessibilityLabel={label} style={{ alignItems: 'center', gap: 6 }}>
      <Text style={[typeStyle(theme, theme.typography.caption), { color: c.text, fontWeight: '700' }]}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 8 }}>
        {suits.map((suit) => (
          <Pressable
            key={suit}
            testID={testID ? `${testID}-${suit}` : undefined}
            accessibilityRole="button"
            accessibilityLabel={names[suit]}
            onPress={() => onPick(suit)}
            style={{ width: 52, height: 52, borderRadius: theme.radii.md, borderWidth: 2, borderColor: alpha('#111827', 0.2), backgroundColor: skin ? skin.color('card') : '#ffffff', alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 28, color: suitInk(skin, suit) }}>{SUIT_SYMBOLS[suit]}</Text>
          </Pressable>
        ))}
        {cancel && (
          <Pressable accessibilityRole="button" onPress={cancel.onPress} style={{ padding: theme.spacing.sm }}>
            <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{cancel.label}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function SuitMark({ suit, size = 16 }: { suit: CardSuit; size?: number }) {
  const skin = useContext(CardSkin);
  return (
    <View style={{ width: size + 6, height: size + 6, borderRadius: size, backgroundColor: skin ? skin.color('card') : '#ffffff', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size, color: suitInk(skin, suit) }}>{SUIT_SYMBOLS[suit]}</Text>
    </View>
  );
}

/** One card of a trick: who played it (0 you, then clockwise round the table) and the card. */
/** A card thrown in from its player's side of the table. */
function Thrown({ card, dx, dy, children }: { card: number; dx: number; dy: number; children: ReactNode }) {
  const [slide] = useState({ dx, dy, key: card });
  return (
    <Land present slide={slide}>
      {children}
    </Land>
  );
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
  testID,
  label,
  center,
}: {
  trick: readonly TrickCard[];
  cardW: number;
  theme: SageTheme;
  seatName: (seat: number) => string;
  cardName: (card: number) => string;
  winner?: number | null;
  testID?: string;
  label: string;
  center?: ReactNode;
}) {
  const cardH = Math.round(cardW * CARD_ASPECT);
  const w = Math.round(cardW * 3.2);
  const h = Math.round(cardH * 2.3);
  const place = (seat: number): ViewStyle => {
    if (seat === 0) return { left: (w - cardW) / 2, bottom: 0 };
    if (seat === 2) return { left: (w - cardW) / 2, top: 0 };
    if (seat === 1) return { left: 0, top: (h - cardH) / 2 };
    return { right: 0, top: (h - cardH) / 2 };
  };
  const skin = useContext(CardSkin);
  const spoken = trick.map((p) => `${seatName(p.by)}: ${cardName(p.card)}`).join(', ');
  return (
    <View testID={testID} accessible accessibilityLabel={spoken ? `${label}: ${spoken}` : label} style={{ width: w, height: h }}>
      {!trick.length && center ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>{center}</View> : null}
      {trick.map((p) => (
        <View key={p.card} style={[{ position: 'absolute', zIndex: 1 }, place(p.by)]}>
          {skin ? (
            <Thrown card={p.card} dx={p.by === 1 ? -cardW * 1.3 : p.by === 3 ? cardW * 1.3 : 0} dy={p.by === 0 ? cardH * 1.3 : p.by === 2 ? -cardH * 1.3 : 0}>
              <PlayingCard card={p.card} width={cardW} theme={theme} highlight={winner === p.by} label={`${seatName(p.by)}: ${cardName(p.card)}`} testID={testID ? `${testID}-${p.card}` : undefined} />
            </Thrown>
          ) : (
            <Pop trigger={p.card}>
              <PlayingCard card={p.card} width={cardW} theme={theme} highlight={winner === p.by} label={`${seatName(p.by)}: ${cardName(p.card)}`} testID={testID ? `${testID}-${p.card}` : undefined} />
            </Pop>
          )}
        </View>
      ))}
    </View>
  );
}
