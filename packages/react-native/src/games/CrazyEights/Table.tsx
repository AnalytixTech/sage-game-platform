/**
 * Pieces of a card table for React Native, shared by the modern card games of this set (Crazy
 * Eights, Hearts, Spades, Rummy): a hand that fits its width, another player's seat, a suit picker.
 */
import React, { ReactNode } from 'react';
import { Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import type { CardSuit } from '@sagegames/engine';
import { alpha, SageTheme } from '@sagegames/react-headless';
import { typeStyle } from '../../ui/primitives';
import { CARD_ASPECT, PlayingCard, SUIT_SYMBOLS } from '../Cards';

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
  const backW = 16;
  const caption = typeStyle(theme, theme.typography.caption);
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={`${name}, ${countLabel}`}
      style={[
        { alignItems: 'center', gap: 4, padding: theme.spacing.sm, borderRadius: theme.radii.md, backgroundColor: c.surface, borderWidth: active ? 2 : 1, borderColor: warn ? c.warning : active ? accent : c.border, minWidth: 88 },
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
            style={{ width: 52, height: 52, borderRadius: theme.radii.md, borderWidth: 2, borderColor: alpha('#111827', 0.2), backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 28, color: suit === 'H' || suit === 'D' ? '#c8102e' : '#111827' }}>{SUIT_SYMBOLS[suit]}</Text>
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
  return (
    <View style={{ width: size + 6, height: size + 6, borderRadius: size, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size, color: suit === 'H' || suit === 'D' ? '#c8102e' : '#111827' }}>{SUIT_SYMBOLS[suit]}</Text>
    </View>
  );
}
