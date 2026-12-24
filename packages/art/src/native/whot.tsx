import React, { memo, ReactNode, useMemo } from 'react';
import { Animated, Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import { WHOT_DECK, WHOT_SUITS } from '@sagegames/game-whot';
import { fmt, ResolvedLook, SageTheme, WhotBoardProps, whotCardName, whotPlayerName } from '@sagegames/react-headless';
import { CARD_RATIO, CARD_ROOM, whotBack, whotFace, whotFan, whotLine, whotShape, whotSizes } from '../designs/whot';
import { Art, engraved } from './Art';
import { degrees, useGlide, usePass } from './motion';

const heavy = (theme: SageTheme) => (theme.fonts.bold ? { fontFamily: theme.fonts.bold } : { fontWeight: '800' as const });

const Face = memo(function Face({ id, w, look, theme, raised, ring, dim }: { id: number; w: number; look: ResolvedLook; theme: SageTheme; raised?: boolean; ring?: boolean; dim?: boolean }) {
  const card = WHOT_DECK[id];
  const face = useMemo(() => whotFace(w, look, { raised, ring, dim }), [w, look, raised, ring, dim]);
  const h = Math.round(w * CARD_RATIO);
  const size = Math.max(12, w * 0.23);
  const number = { fontSize: size, lineHeight: size * 1.15, color: look.colors.shape.base, ...heavy(theme) };
  return (
    <View style={{ width: w, height: h }}>
      <Art d={face} style={{ position: 'absolute', left: -CARD_ROOM, top: -CARD_ROOM }} />
      <Text allowFontScaling={false} style={[number, { position: 'absolute', left: w * 0.1, top: w * 0.06 }]}>{card.number}</Text>
      <Text allowFontScaling={false} style={[number, { position: 'absolute', right: w * 0.1, bottom: w * 0.06, transform: [{ rotate: '180deg' }] }]}>{card.number}</Text>
      <View style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, alignItems: 'center', justifyContent: 'center', opacity: dim ? 0.6 : 1 }}>
        {card.shape === 'whot' ? (
          <Text allowFontScaling={false} numberOfLines={1} style={[heavy(theme), { fontSize: w * 0.28, color: look.colors.shape.base }]}>Whot</Text>
        ) : (
          <Art d={whotShape(card.shape, Math.round(w * 0.6), look)} size={Math.round(w * 0.6)} />
        )}
      </View>
    </View>
  );
});

function Back({ w, look }: { w: number; look: ResolvedLook }) {
  const back = useMemo(() => whotBack(w, look), [w, look]);
  return (
    <View style={{ width: w, height: Math.round(w * CARD_RATIO) }}>
      <Art d={back} style={{ position: 'absolute', left: -CARD_ROOM, top: -CARD_ROOM }} />
    </View>
  );
}

/** A card arriving from `dx, dy`, turning as it comes, with a thump when it lands on the pile. */
function Arrive({ on, dx, dy, turn, ms, slam, delay = 0, children, style }: { on: number | null; dx: number; dy: number; turn: number; ms: number; slam?: boolean; delay?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const pass = usePass(on, ms, delay);
  const input = [0, 0.7, 0.88, 1];
  const at = (stops: number[]) => pass.interpolate({ inputRange: input, outputRange: stops });
  const rest = slam ? 0 : 0.08;
  return (
    <Animated.View
      style={[
        style,
        {
          transform: [
            { translateX: at([dx, dx * rest, 0, 0]) },
            { translateY: at([dy, slam ? -10 : dy * rest, slam ? 3 : 0, 0]) },
            { rotate: pass.interpolate({ inputRange: input, outputRange: [`${turn}deg`, `${turn * rest}deg`, '0deg', '0deg'] }) },
            { scale: at([1.02, slam ? 1.14 : 1, slam ? 0.97 : 1, 1]) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** A card's place in the fan, moving over when the hand changes. */
function Place({ x, y, turn, z, ms, children }: { x: number; y: number; turn: number; z: number; ms: number; children: ReactNode }) {
  const [tx, ty, r] = [useGlide(x, ms), useGlide(y, ms), useGlide(turn, ms)];
  return <Animated.View style={{ position: 'absolute', left: 0, top: 0, zIndex: z, transform: [{ translateX: tx }, { translateY: ty }, { rotate: degrees(r) }] }}>{children}</Animated.View>;
}

export function WhotTable({ state, model, look, animation, motion, theme, labels, width, height, wide, disabled, marketLabel }: WhotBoardProps) {
  const hand = model.hand;
  const { pile: pileW, card: cardW } = whotSizes(width, height, wide);
  const fan = useMemo(() => whotFan(hand.length, width, cardW, look.show.fan), [hand.length, width, cardW, look]);
  const top = state.pile[state.pile.length - 1];
  // The card already on the pile when the table is first drawn has nowhere to come from.
  const [first] = React.useState(state.pile.length);
  if (!width) return <View style={{ height: 240 }} />;

  const ms = motion.reduced ? 0 : motion.ms('slow');
  const glide = motion.reduced ? 0 : 260;
  const pileH = Math.round(pileW * CARD_RATIO);
  const backW = Math.round(pileW * 0.5);
  const ink = look.colors.ink.base;
  const glow = look.colors.highlight.base;
  const caption = { ...engraved(theme, ink, look.colors.ground.dark, 13), textAlign: 'center' as const };
  const earlier = state.pile.slice(-4, -1);
  const lean = (id: number) => `${((id * 37) % 13) - 6}deg`;
  const canDraw = !disabled && model.calling === null;
  const last = state.log[state.log.length - 1];
  const byYou = last ? last.by === 0 : true;
  const line = whotLine(Math.min(width, pileW * 3.3), pileH + 74, look);

  return (
    <View testID="whot-table" style={{ width, alignSelf: 'center', gap: 14 }}>
      <View style={wide ? { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28 } : { gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18, flexWrap: 'wrap' }}>
          {state.hands.slice(1).map((h, i) => {
            const p = i + 1;
            const onLast = h.length === 1 && !state.over;
            const shown = Math.min(8, h.length);
            const w = state.hands.length > 2 ? Math.round(backW * 0.75) : backW;
            const step = w * 0.42;
            return (
              <View key={p} testID={`whot-opponent-${p}`} style={{ alignItems: 'center', gap: 8 }}>
                <View style={{ width: w + step * Math.max(0, shown - 1), height: Math.round(w * CARD_RATIO) + 6 }}>
                  {h.slice(0, shown).map((_, k) => {
                    const o = k - (shown - 1) / 2;
                    return (
                      <View key={k} style={{ position: 'absolute', left: k * step, top: look.show.fan ? 6 - o * o * 0.7 : 0, transform: [{ rotate: look.show.fan ? `${-o * 4}deg` : '0deg' }] }}>
                        <Back w={w} look={look} />
                      </View>
                    );
                  })}
                </View>
                <Text style={[caption, onLast && { color: glow }]}>
                  {onLast ? labels.whotLastCard.replace('{who}', whotPlayerName(state, p, labels)) : `${whotPlayerName(state, p, labels)}: ${fmt(labels, labels.a11yCardCount, { n: h.length })}`}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: Math.round(pileW * 0.34), paddingTop: 16, paddingBottom: 6 }}>
          {look.show.line && !wide && <Art d={line} style={{ position: 'absolute', left: (width - line.w) / 2, top: -8 }} />}
          <View style={{ alignItems: 'center', gap: 12, maxWidth: width / (wide ? 3 : 2) }}>
            <Pressable
              testID="whot-market"
              accessibilityRole="button"
              accessibilityLabel={`${marketLabel}, ${fmt(labels, labels.a11yCardCount, { n: state.stock.length })}`}
              accessibilityState={{ disabled: !canDraw }}
              disabled={!canDraw}
              onPress={model.goToMarket}
              style={({ pressed }) => ({ width: pileW, height: pileH, transform: [{ scale: pressed ? 0.96 : 1 }] })}
            >
              {[3, 2, 1].filter((k) => state.stock.length > k).map((k) => (
                <View key={k} style={{ position: 'absolute', left: -k * 1.2, top: k * 2 }}>
                  <Back w={pileW} look={look} />
                </View>
              ))}
              <Back w={pileW} look={look} />
              {canDraw && !model.playable.size && <View pointerEvents="none" style={{ position: 'absolute', left: -3, top: -3, right: -3, bottom: -3, borderWidth: 3, borderColor: glow, borderRadius: pileW * 0.125 * look.corners + 3 }} />}
            </Pressable>
            <Text style={caption}>
              {marketLabel} · {state.stock.length}
            </Text>
          </View>
          <View style={{ alignItems: 'center', gap: 12, maxWidth: width / (wide ? 3 : 2) }}>
            <View style={{ width: pileW, height: pileH }}>
              {earlier.map((id) => (
                <View key={id} style={{ position: 'absolute', left: 0, top: 0, transform: [{ rotate: lean(id) }] }}>
                  <Face id={id} w={pileW} look={look} theme={theme} />
                </View>
              ))}
              <Arrive on={state.pile.length === first ? null : top} dx={byYou ? 0 : -20} dy={byYou ? pileH * 1.3 : -pileH * 1.1} turn={byYou ? -10 : 24} ms={ms} slam={animation === 'full'} style={{ position: 'absolute', left: 0, top: 0, zIndex: 3 }}>
                <View accessible accessibilityRole="image" accessibilityLabel={whotCardName(top, labels)} testID="whot-pile" style={{ transform: [{ rotate: lean(top) }] }}>
                  <Face id={top} w={pileW} look={look} theme={theme} />
                </View>
              </Arrive>
            </View>
            <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
              {state.call && <Art d={whotShape(state.call, 16, look)} size={16} />}
              <Text style={caption}>{state.call ? labels.whotShapes[state.call] : whotCardName(top, labels)}</Text>
            </View>
          </View>
        </View>
      </View>

      {model.calling !== null && (
        <View accessibilityLabel={labels.whotChooseShape} testID="whot-shapes" style={{ flexDirection: 'row', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
          {WHOT_SUITS.map((suit) => (
            <Pressable
              key={suit}
              testID={`whot-call-${suit}`}
              accessibilityRole="button"
              accessibilityLabel={labels.whotShapes[suit]}
              onPress={() => model.chooseCall(suit)}
              style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 12 * look.corners, backgroundColor: look.colors.card.light, borderBottomWidth: 3, borderBottomColor: look.colors.card.dark, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.95 : 1 }] })}
            >
              <Art d={whotShape(suit, 34, look)} size={34} />
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" onPress={model.cancel} style={{ minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' }}>
            <Text style={caption}>{labels.whotPutBack}</Text>
          </Pressable>
        </View>
      )}

      <View testID="whot-hand" accessibilityLabel={labels.cards} style={{ width, height: fan.height }}>
        {hand.map((id, k) => {
          const c = fan.cards[k];
          const can = !disabled && model.playable.has(id);
          return (
            <Place key={id} x={c.x} y={c.y - (can ? 20 : 0)} turn={c.turn} z={k} ms={glide}>
              <Arrive on={id} dx={width * 0.36 - c.x} dy={-pileH * 1.3} turn={-14} ms={ms} delay={state.moves > 0 ? 0 : k * 90}>
                <Pressable
                  testID={`whot-card-${id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${whotCardName(id, labels)}${can ? `, ${labels.a11yCanPlay}` : ''}`}
                  accessibilityState={{ disabled: !can }}
                  disabled={disabled}
                  onPress={() => model.tapCard(id)}
                  style={({ pressed }) => ({ transform: [{ scale: pressed && can ? 0.96 : 1 }] })}
                >
                  <Face id={id} w={cardW} look={look} theme={theme} raised={can} ring={can && model.calling === id} dim={!disabled && !can} />
                </Pressable>
              </Arrive>
            </Place>
          );
        })}
      </View>
    </View>
  );
}
