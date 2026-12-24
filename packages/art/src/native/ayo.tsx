import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, Text, View, ViewStyle } from 'react-native';
import { AyoBoardProps, fmt, ResolvedLook } from '@sagegames/react-headless';
import { AYO_FOOT, ayoBoard, AyoLayout, ayoLayout, AyoRing, ayoRing, ayoSeeds, Sowing, sowingStep, stillBoard } from '../designs/ayo';
import { Art, engraved, PAINT } from './Art';
import { useGlide, usePass } from './motion';

const HAND = 96;

export function AyoBoard({ state, model, playback, look, animation, motion, theme, labels, width, height, wide, disabled }: AyoBoardProps) {
  const l = useMemo(() => ayoLayout(width, height, !wide), [width, height, wide]);
  const wood = useMemo(() => ayoBoard(l, look, PAINT), [l, look]);

  // What is moving, worked out while drawing so the seeds never blink out between frames.
  const [seen, setSeen] = useState(state);
  const [sowing, setSowing] = useState<Sowing>(() => stillBoard(state));
  if (seen !== state) {
    setSeen(state);
    setSowing(sowingStep(seen, state, sowing));
  }
  if (!width) return <View style={{ height: 240 }} />;

  const ink = look.colors.ink.base;
  const under = look.colors.pit.dark;
  const lastOf = (p: number) => model.lastCpu?.pit === p || model.lastYou?.pit === p;
  const ringOf = (p: number): AyoRing | null => (playback.doomed.has(p) ? 'capture' : !disabled && model.playable.has(p) ? 'play' : lastOf(p) ? 'last' : null);

  return (
    <View testID="ayo-board" style={{ width: l.w, height: l.h + AYO_FOOT, alignSelf: 'center' }}>
      <Art d={wood} style={{ position: 'absolute', left: 0, top: 0 }} />
      {[1, 0].map((side) => {
        const p = l.spots[12 + side];
        const n = state.stores[side];
        const number: ViewStyle = l.upright ? { position: 'absolute', right: 14 * l.scale, top: 0, bottom: 0, justifyContent: 'center' } : { position: 'absolute', left: 0, right: 0, bottom: 12 * l.scale, alignItems: 'center' };
        return (
          <View key={side} accessible accessibilityRole="image" accessibilityLabel={`${side ? labels.computer : labels.you}: ${n}`} style={{ position: 'absolute', left: p.x - p.w / 2, top: p.y - p.h / 2, width: p.w, height: p.h }}>
            {look.show.storeSeeds && n > 0 && <Art d={ayoSeeds(n, p.w, p.h, 12 + side, true, l.scale, look)} />}
            <View style={number}>
              <Text style={engraved(theme, ink, under, Math.max(15, 24 * l.scale))}>{n}</Text>
            </View>
          </View>
        );
      })}
      {state.pits.map((n, p) => {
        const s = l.spots[p];
        const mine = p < 6;
        const can = mine && !disabled && model.playable.has(p);
        const ring = ringOf(p);
        return (
          <Pressable
            key={p}
            testID={mine ? `ayo-pit-${p}` : undefined}
            accessibilityRole={mine ? 'button' : 'image'}
            accessibilityLabel={fmt(labels, mine ? labels.a11yYourPit : labels.a11yComputerPit, { pit: mine ? p + 1 : p - 5, n })}
            accessibilityState={{ disabled: !can }}
            disabled={!can}
            onPress={() => model.sow(p)}
            style={({ pressed }) => ({ position: 'absolute', left: s.x - s.w / 2, top: s.y - s.h / 2, width: s.w, height: s.h, transform: [{ scale: pressed ? 0.95 : 1 }] })}
          >
            {ring && <Art d={ayoRing(ring, s.w, s.h, look)} style={{ position: 'absolute', left: -8, top: -8 }} />}
            <Heap n={n} p={p} l={l} look={look} bounce={animation === 'full' && !motion.reduced} ms={motion.ms('base')} />
          </Pressable>
        );
      })}
      {look.show.numbers &&
        state.pits.map((n, p) => (
          <View key={p} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: l.numbers[p].x - 16, top: l.numbers[p].y - 12, width: 32, height: 24, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={engraved(theme, ink, under, Math.max(13, 18 * l.scale))}>{n}</Text>
          </View>
        ))}
      {look.show.hand && sowing.hand && !motion.reduced && <Hand l={l} look={look} at={sowing.hand.at} seeds={sowing.hand.seeds} />}
      {sowing.flight && !motion.reduced && <Flight key={sowing.flight.key} l={l} look={look} flight={sowing.flight} ms={motion.ms('slow')} arc={animation === 'full'} />}
    </View>
  );
}

/** The seeds in one pit. A seed that has just landed gives the heap a small bump. */
function Heap({ n, p, l, look, bounce, ms }: { n: number; p: number; l: AyoLayout; look: ResolvedLook; bounce: boolean; ms: number }) {
  const scale = useRef(new Animated.Value(1)).current;
  const was = useRef(n);
  useEffect(() => {
    const up = n > was.current;
    was.current = n;
    if (!up || !bounce) return;
    const step = (toValue: number, part: number) => Animated.timing(scale, { toValue, duration: Math.max(1, ms * part), useNativeDriver: true });
    Animated.sequence([step(1.1, 0.35), step(1, 0.65)]).start();
  }, [n, bounce, ms, scale]);
  const s = l.spots[p];
  const seeds = useMemo(() => ayoSeeds(n, s.w, s.h, p, false, l.scale, look), [n, s, p, l, look]);
  return <Animated.View style={{ width: s.w, height: s.h, transform: [{ scale }] }}>{n > 0 && <Art d={seeds} />}</Animated.View>;
}

/** Seeds still to be dropped, held over the pit being sown. */
function Hand({ l, look, at, seeds }: { l: AyoLayout; look: ResolvedLook; at: number; seeds: number }) {
  const s = l.spots[at];
  const size = HAND * l.scale;
  const x = useGlide(s.x - size / 2, 130);
  const y = useGlide(s.y - size / 2 - 16 * l.scale, 130);
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, zIndex: 4, transform: [{ translateX: x }, { translateY: y }] }}>
      <Art d={ayoSeeds(seeds, size, size, 3, false, l.scale * 1.12, look, true)} />
    </Animated.View>
  );
}

/** Captured seeds lifting out of their pits and into the store. */
function Flight({ l, look, flight, ms, arc }: { l: AyoLayout; look: ResolvedLook; flight: NonNullable<Sowing['flight']>; ms: number; arc: boolean }) {
  const each = Math.max(1, Math.round(flight.seeds / flight.from.length));
  return (
    <>
      {flight.from.map((p, i) => (
        <Captured key={p} l={l} look={look} from={p} to={flight.to} seeds={each} ms={ms} delay={i * 70} arc={arc} />
      ))}
    </>
  );
}

function Captured({ l, look, from, to, seeds, ms, delay, arc }: { l: AyoLayout; look: ResolvedLook; from: number; to: number; seeds: number; ms: number; delay: number; arc: boolean }) {
  const pass = usePass(1, Math.max(1, ms), delay);
  const size = HAND * l.scale;
  const [a, b] = [l.spots[from], l.spots[to]];
  const at = (stops: number[]) => pass.interpolate({ inputRange: [0, 0.5, 0.92, 1], outputRange: stops });
  const x = (v: number) => v - size / 2;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        zIndex: 5,
        opacity: at([1, 1, 1, 0]),
        transform: [{ translateX: at([x(a.x), x((a.x + b.x) / 2), x(b.x), x(b.x)]) }, { translateY: at([x(a.y), x((a.y + b.y) / 2) - (arc ? 34 * l.scale : 0), x(b.y), x(b.y)]) }, { scale: at([1, arc ? 1.25 : 1, 0.9, 0.9]) }],
      }}
    >
      <Art d={ayoSeeds(seeds, size, size, from, false, l.scale, look, true)} />
    </Animated.View>
  );
}
