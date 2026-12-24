/**
 * The card table shared by the patience games on React Native (Solitaire, Free Cell, Spider
 * Solitaire): piles along the top and fanned columns below. Cards are tapped: tap a card to pick
 * it up with the cards above it, then tap where it goes. Cards that arrive slide in, through the
 * motion primitives, so they stop with the animations switch and reduced motion.
 */
import React, { ReactNode, useContext } from 'react';
import { Pressable, Text, View } from 'react-native';
import { alpha, PatiencePick, PatiencePile, PatienceTable, SageTheme } from '@sagegames/react-headless';
import { FadeSlide, font } from '../../ui/primitives';
import { CARD_ASPECT, PlayingCard, CardSkin } from '../Cards';

export interface PatienceMoving {
  from: number;
  to: number;
  count: number;
  key: string;
}

export interface PatienceTableProps {
  table: PatienceTable;
  pick: PatiencePick;
  theme: SageTheme;
  accent: string;
  width: number;
  maxHeight: number;
  disabled: boolean;
  /** The cards that just arrived, to fade in: one move, or several at once (a deal). */
  moving: PatienceMoving | PatienceMoving[] | null;
  hint: { from: number; index: number; to: number } | null;
  testID: string;
  onLayout?: React.ComponentProps<typeof View>['onLayout'];
  children?: ReactNode;
}

export function PatienceTableView({ table, pick, theme, accent, width, maxHeight, disabled, moving, hint, testID, onLayout, children }: PatienceTableProps) {
  const c = theme.colors;
  const skin = useContext(CardSkin);
  const n = table.columns;
  const gap = Math.max(3, Math.round(width * 0.012));
  const cardW = Math.max(22, Math.floor((width - gap * (n - 1)) / n));
  const cardH = Math.round(cardW * CARD_ASPECT);
  const pitch = cardW + gap;
  const topH = table.top.length ? cardH + gap * 2 : 0;
  const room = Math.max(cardH * 2, maxHeight - topH);

  const fan = (pile: PatiencePile) => {
    const downs = pile.cards.filter((x) => x === null).length;
    const ups = pile.cards.length - downs;
    let downOff = cardH * 0.12;
    let upOff = cardH * 0.27;
    const need = downs * downOff + Math.max(0, ups - 1) * upOff;
    const have = room - cardH;
    if (need > have && need > 0) {
      const f = Math.max(0, have) / need;
      downOff = Math.max(cardH * 0.05, downOff * f);
      upOff = Math.max(cardH * 0.17, upOff * f);
    }
    const tops: number[] = [];
    let y = 0;
    pile.cards.forEach((card) => {
      tops.push(Math.round(y));
      y += card === null ? downOff : upOff;
    });
    return { tops, height: pile.cards.length ? tops[tops.length - 1] + cardH : cardH };
  };
  const fans = new Map(table.rows.map((p) => [p.id, fan(p)]));
  const rowsH = Math.max(cardH, ...[...fans.values()].map((f) => f.height));
  const sel = pick.sel;
  const moves = !moving ? [] : Array.isArray(moving) ? moving : [moving];

  const renderCard = (pile: PatiencePile, i: number, left: number, top: number) => {
    const card = pile.cards[i];
    const lifted = !!sel && sel.pile === pile.id && i >= sel.index;
    const hinted = !!hint && ((hint.from === pile.id && i >= hint.index) || (hint.to === pile.id && i === pile.cards.length - 1));
    const target = !!sel && pick.targets.has(pile.id) && i === pile.cards.length - 1;
    const came = moves.find((m) => m.to === pile.id);
    const arrived = !!came && i >= pile.cards.length - came.count;
    const face = (
      <PlayingCard
        card={card}
        width={cardW}
        theme={theme}
        accent={accent}
        selected={lifted}
        highlight={hinted || target}
        onPress={() => pick.onCard(pile.id, i)}
        disabled={disabled}
        label={card === null && pile.pressable ? pile.label : undefined}
        testID={`${testID}-card-${pile.id}-${i}`}
      />
    );
    return (
      <View key={i} style={{ position: 'absolute', left, top, zIndex: i + 1 }}>
        {arrived ? (
          <FadeSlide trigger={came!.key} from={pile.kind === 'foundation' ? 'bottom' : 'top'} distance={Math.round(cardH * 0.4)}>
            {face}
          </FadeSlide>
        ) : (
          face
        )}
      </View>
    );
  };

  const slot = (pile: PatiencePile, w: number, h: number) => {
    const target = !!sel && pick.targets.has(pile.id);
    const hinted = hint?.to === pile.id && !pile.cards.length;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={pile.label}
        disabled={disabled}
        onPress={() => pick.onPile(pile.id)}
        testID={`${testID}-pile-${pile.id}`}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: w,
          height: h,
          borderRadius: Math.max(4, Math.round(cardW * 0.09)),
          borderWidth: skin ? 0 : 1.5,
          borderStyle: 'dashed',
          borderColor: target || hinted ? accent : alpha(c.text, 0.25),
          backgroundColor: skin ? 'transparent' : target ? alpha(accent, 0.16) : alpha(c.text, 0.04),
          alignItems: 'center',
          paddingTop: Math.round(cardH * 0.3),
        }}
      >
        {skin?.behind('slot', cardW, cardH, { on: target || hinted })}
        <Text style={{ ...font(theme, 'bold'), color: alpha(c.text, 0.35), fontSize: Math.round(cardW * 0.42) }}>{pile.cards.length ? '' : pile.mark ?? ''}</Text>
      </Pressable>
    );
  };

  const renderTop = (pile: PatiencePile, col: number, span: number) => {
    const w = span * cardW + (span - 1) * gap;
    const shown = pile.layout === 'spread' ? Math.min(pile.spread ?? 1, pile.cards.length) : Math.min(2, pile.cards.length);
    const first = pile.cards.length - shown;
    const step = pile.layout === 'spread' ? Math.min(cardW * 0.3, (w - cardW) / Math.max(1, (pile.spread ?? 1) - 1)) : 0;
    return (
      <View key={pile.id} testID={`${testID}-slot-${pile.id}`} style={{ position: 'absolute', left: col * pitch, top: gap, width: w, height: cardH }}>
        {slot(pile, cardW, cardH)}
        {pile.cards.map((_, i) => (i < first ? null : renderCard(pile, i, (i - first) * step, 0)))}
        {pile.badge ? (
          <View
            pointerEvents="none"
            style={{ position: 'absolute', right: w - cardW - 4, top: -6, zIndex: 60, minWidth: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}
          >
            <Text style={{ ...font(theme, 'bold'), color: c.text, fontSize: 11, textAlign: 'center' }}>{pile.badge}</Text>
          </View>
        ) : null}
      </View>
    );
  };

  const renderColumn = (pile: PatiencePile, col: number) => {
    const f = fans.get(pile.id)!;
    return (
      <View key={pile.id} testID={`${testID}-slot-${pile.id}`} accessibilityLabel={pile.label} style={{ position: 'absolute', left: col * pitch, top: topH, width: cardW, height: rowsH }}>
        {slot(pile, cardW, pile.cards.length ? rowsH : cardH)}
        {pile.cards.map((_, i) => renderCard(pile, i, 0, f.tops[i]))}
      </View>
    );
  };

  return (
    <View testID={testID} onLayout={onLayout} style={{ width: n * cardW + (n - 1) * gap, height: topH + rowsH }}>
      {table.top.map((t) => renderTop(t.pile, t.col, t.span ?? 1))}
      {table.rows.map((p, col) => renderColumn(p, col))}
      {children}
    </View>
  );
}
