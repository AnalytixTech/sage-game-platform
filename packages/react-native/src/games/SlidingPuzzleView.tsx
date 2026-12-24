import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { SLIDING_PUZZLE_GAME_ID, SlidingPuzzleState } from '@sagegames/game-sliding-puzzle';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  slidingCellName,
  slidingPicture,
  slidingPuzzleEvents,
  slidingPuzzleFrames,
  slidingPuzzleStatus,
  slidingPuzzleWords,
  slidingSliceBox,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Confetti, font, Pop, shadowStyle, SIDE_PANEL, squareFit, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { bare } from '../skin';

/** react-native-svg draws picture tiles when the app has it; otherwise the tiles show numbers. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let SvgXml: React.ComponentType<any> | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  SvgXml = require('react-native-svg').SvgXml ?? null;
} catch {
  SvgXml = null;
}

const Slice = React.memo(function Slice({ svg, box, size }: { svg: string; box: string; size: number }) {
  if (!SvgXml) return null;
  return <SvgXml xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" preserveAspectRatio="none">${svg}</svg>`} width={size} height={size} />;
});

/** A tile that glides to its new cell (instantly when motion is off). */
function Tile({ left, top, ms, children }: { left: number; top: number; ms: number; children: React.ReactNode }) {
  const x = useRef(new Animated.Value(left)).current;
  const y = useRef(new Animated.Value(top)).current;
  useEffect(() => {
    if (!ms) {
      x.setValue(left);
      y.setValue(top);
      return;
    }
    const anim = Animated.parallel([
      Animated.timing(x, { toValue: left, duration: ms, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      Animated.timing(y, { toValue: top, duration: ms, easing: Easing.out(Easing.quad), useNativeDriver: false }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [left, top, ms, x, y]);
  return <Animated.View style={{ position: 'absolute', left: x, top: y }}>{children}</Animated.View>;
}

export function SlidingPuzzleView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<SlidingPuzzleState>) {
  const motion = useMotion();
  const pb = usePlayback(real, slidingPuzzleFrames, motion.reduced);
  const state = pb.state;
  const words = slidingPuzzleWords(labels);
  const { events, seq } = useGameEvents(real, slidingPuzzleEvents, 'move');
  const room = useBoardFit(520, theme.spacing.lg, { sidePanel: true });
  const side = squareFit(room);
  const skin = useSkin(SLIDING_PUZZLE_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, SLIDING_PUZZLE_GAME_ID);
  const c = theme.colors;
  const n = state.size;
  const off = !!paused || !!ended || real.completed;
  const picture = SvgXml ? slidingPicture(real) : null;
  const solved = findEvent(events, 'solved');
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const textAlign = room.wide ? ('left' as const) : ('center' as const);

  const gap = Math.max(4, Math.round(side * 0.018));
  const cell = Math.max(1, (side - gap * (n + 1)) / n);
  const pos = (i: number) => ({ left: gap + (i % n) * (cell + gap), top: gap + Math.floor(i / n) * (cell + gap) });
  const ms = motion.reduced ? 0 : motion.ms('fast');

  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={labels.moves} value={real.moves} align={align} />
      <Stat label={words.par} value={real.par} align={align} />
      <Stat label={labels.score} value={real.score} align={align} icon="star" />
    </View>
  );

  const statusEl = (
    <Pop trigger={solved ? seq : null}>
      <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: real.completed ? c.success : c.textMuted, textAlign }]}>
        {slidingPuzzleStatus(real, labels)}
      </Text>
    </Pop>
  );

  const preview =
    picture && SvgXml ? (
      <View accessible accessibilityRole="image" accessibilityLabel={fmt(labels, words.preview, { name: picture.name })} style={{ borderRadius: theme.radii.md, overflow: 'hidden', borderWidth: 1, borderColor: c.border }}>
        <SvgXml xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${picture.svg}</svg>`} width={room.wide ? 120 : 72} height={room.wide ? 120 : 72} />
      </View>
    ) : null;

  const board = (
    <View
      onLayout={room.onBoardLayout}
      testID="sliding-puzzle"
      accessibilityLabel={fmt(labels, words.board, { size: n })}
      style={[
        { width: side, height: side, borderRadius: theme.radii.lg, backgroundColor: mix(c.surface, accent, 0.14), borderWidth: 1, borderColor: alpha(accent, 0.35), overflow: skin ? 'visible' : 'hidden' },
        skin ? bare : shadowStyle(theme, 'md'),
      ]}
    >
      {skin?.behind('frame', side, side)}
      {state.tiles.map((tile, i) => {
        if (tile === 0) return null;
        const p = pos(i);
        const home = tile === i + 1;
        return (
          <Tile key={tile} left={p.left} top={p.top} ms={ms}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={slidingCellName(state, i, words, labels.locale)}
              testID={`sliding-tile-${tile}`}
              disabled={off || pb.busy}
              onPress={() => dispatch('SLIDE', { cell: i })}
              style={{
                width: cell,
                height: cell,
                borderRadius: theme.radii.md,
                borderWidth: home && !picture ? 2 : 1,
                borderColor: home && !picture ? alpha(c.success, 0.7) : alpha('#000000', 0.18),
                backgroundColor: picture ? c.surface : mix(c.surfaceAlt, accent, 0.22),
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                ...(skin ? { ...bare, borderRadius: 3, overflow: picture ? ('hidden' as const) : ('visible' as const) } : null),
              }}
            >
              {!picture && skin ? skin.behind('tile', cell, cell, { home }) : null}
              {picture ? (
                <>
                  <Slice svg={picture.svg} box={slidingSliceBox(tile, n)} size={skin ? cell : cell - 2} />
                  {skin?.behind('edge', cell, cell)}
                  {!real.completed && (
                    <Text style={{ position: 'absolute', left: 3, top: 2, paddingHorizontal: 4, borderRadius: 6, backgroundColor: alpha('#000000', 0.45), color: '#ffffff', fontSize: Math.max(10, cell * 0.16) }}>{tile}</Text>
                  )}
                </>
              ) : (
                <Text style={[typeStyle(theme, theme.typography.numeric), font(theme, 'bold'), { color: skin?.color('print') ?? c.text, fontSize: Math.max(16, cell * 0.4) }]}>{tile}</Text>
              )}
            </Pressable>
          </Tile>
        );
      })}
      <Confetti fire={solved ? seq : null} colors={[accent, c.success, c.warning]} />
    </View>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'flex-start' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          <Text style={[typeStyle(theme, theme.typography.caption), font(theme, 'medium'), { color: c.textMuted }]}>{fmt(labels, words.size, { size: n })}</Text>
          {stats}
          {statusEl}
          {preview}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {statusEl}
      {board}
      {preview}
    </View>
  );
}
