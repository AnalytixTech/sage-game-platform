import React, { useEffect, useRef } from 'react';
import { Animated, Easing, PanResponder, Pressable, Text, View } from 'react-native';
import { NUMBER_MERGE_GAME_ID, numberMergeMoves, NumberMergeDir, NumberMergeState } from '@sagegames/game-number-merge';
import { alpha, findEvent, fmt, gameAccent, GameViewProps, mix, numberMergeEvents, numberMergeStatus, numberMergeTileColors, numberMergeWords, SageTheme, swipeDir, useGameEvents, useSkin, Skin, tileRank } from '@sagegames/react-headless';
import { Button, Confetti, FloatUp, shadowStyle, Shake, SIDE_PANEL, squareFit, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { bare } from '../skin';

const OUTLINE = [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const;
const ARROWS: Record<NumberMergeDir, string> = { up: '↑', down: '↓', left: '←', right: '→' };

export function NumberMergeView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<NumberMergeState>) {
  const t = numberMergeWords(labels);
  const motion = useMotion();
  const c = theme.colors;
  const skin = useSkin(NUMBER_MERGE_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, NUMBER_MERGE_GAME_ID);
  const room = useBoardFit(480, theme.spacing.lg, { sidePanel: true });
  const side = squareFit(room);
  const { events, seq } = useGameEvents(state, numberMergeEvents, 'move');
  const n = state.size;
  const off = !!paused || !!ended || state.over;
  const legal = off ? [] : numberMergeMoves(state);
  const canUndo = state.undo && !!state.previous && !off;

  // The latest handler, read by the pan responder made once.
  const slideRef = useRef<(dir: NumberMergeDir) => void>(() => undefined);
  slideRef.current = (dir) => {
    if (!off && legal.includes(dir)) dispatch('MOVE', { dir });
  };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 8,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => {
        const dir = swipeDir(g.dx, g.dy);
        if (dir) slideRef.current(dir);
      },
    })
  ).current;

  const shown = useRef(false);
  useEffect(() => {
    shown.current = true;
  }, []);
  const animate = shown.current && !motion.reduced;
  const moveKey = state.moves * 1000 + state.undos;
  const gap = Math.max(6, Math.round(side * 0.025));
  const cell = side ? (side - gap * (n + 1)) / n : 0;
  const pos = (i: number) => ({ x: gap + (i % n) * (cell + gap), y: gap + Math.floor(i / n) * (cell + gap) });
  const slideMs = Math.max(0, Math.round(motion.ms('fast') * 0.9));

  const scored = findEvent(events, 'scored');
  const lost = findEvent(events, 'pointsLost');
  const solved = findEvent(events, 'solved');
  const status = numberMergeStatus(state, labels);

  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <View>
        <Stat label={labels.score} value={state.score} align={room.wide ? 'flex-start' : 'center'} icon="star" />
        <FloatUp trigger={scored ? seq : null} text={scored ? `+${scored.points}` : ''} color={accent} />
      </View>
      <Stat label={t.best} value={state.best} align={room.wide ? 'flex-start' : 'center'} />
      <Stat label={t.target} value={state.target} align={room.wide ? 'flex-start' : 'center'} />
      <Stat label={labels.moves} value={state.moves} align={room.wide ? 'flex-start' : 'center'} />
    </View>
  );

  const statusEl = (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: state.outcome === 'won' ? c.success : state.over ? c.danger : c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
      {status}
    </Text>
  );

  const pad = (
    <View style={{ flexDirection: 'row', gap: theme.spacing.sm, justifyContent: 'center', flexWrap: 'wrap' }}>
      {(['left', 'up', 'down', 'right'] as const).map((dir) => {
        const ok = legal.includes(dir);
        return (
          <Pressable
            key={dir}
            accessibilityRole="button"
            accessibilityLabel={t[`slide${dir[0].toUpperCase()}${dir.slice(1)}` as 'slideUp']}
            disabled={!ok}
            onPress={() => slideRef.current(dir)}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: theme.radii.md,
              borderWidth: 1,
              borderColor: c.border,
              backgroundColor: pressed ? c.cellSelected : c.surfaceAlt,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: ok ? 1 : 0.4,
              ...(skin ? bare : null),
            })}
          >
            {skin?.behind('pad', 44, 44)}
            <Text style={{ fontSize: 20, color: c.text }}>{ARROWS[dir]}</Text>
          </Pressable>
        );
      })}
      {state.undo && <Button compact variant="ghost" icon="back" label={t.undo} onPress={() => dispatch('UNDO', {})} disabled={!canUndo} />}
    </View>
  );

  const board = (
    <Shake trigger={lost ? seq : null}>
      <View
        {...pan.panHandlers}
        onLayout={room.onBoardLayout}
        testID="number-merge"
        accessibilityLabel={fmt(labels, t.board, { size: n })}
        style={[
          { width: side, height: side, borderRadius: theme.radii.lg, backgroundColor: mix(c.surface, accent, 0.12), borderWidth: 1, borderColor: alpha(accent, 0.35), overflow: skin ? 'visible' : 'hidden' },
          skin ? bare : shadowStyle(theme, 'md'),
        ]}
      >
        {skin?.behind('tray', side, side, { n, gap, size: cell })}
        {Array.from({ length: n * n }, (_, i) => {
          const p = pos(i);
          const tile = state.tiles.find((x) => x.cell === i);
          const r = Math.floor(i / n) + 1;
          const col = (i % n) + 1;
          return (
            <View
              key={`slot-${i}`}
              accessible
              accessibilityLabel={tile ? fmt(labels, t.tile, { row: r, col, value: tile.value }) : fmt(labels, t.empty, { row: r, col })}
              style={{ position: 'absolute', left: p.x, top: p.y, width: cell, height: cell, borderRadius: theme.radii.md, backgroundColor: skin ? 'transparent' : alpha(c.text, 0.06) }}
            />
          );
        })}
        {animate && state.ghosts.map((g) => <MergeTile key={`g${g.id}-${moveKey}`} skin={skin} theme={theme} value={g.value} at={pos(g.to)} from={pos(g.from)} size={cell} ms={slideMs} moveKey={moveKey} animate ghost paused={!!paused} />)}
        {state.tiles.map((tile) => (
          <MergeTile
            key={tile.id}
            skin={skin}
            theme={theme}
            value={tile.value}
            at={pos(tile.cell)}
            from={tile.from !== undefined && tile.from !== tile.cell ? pos(tile.from) : null}
            born={tile.born}
            size={cell}
            ms={slideMs}
            moveKey={moveKey}
            animate={animate}
            paused={!!paused}
          />
        ))}
        <Confetti fire={solved ? seq : null} />
      </View>
    </Shake>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {statusEl}
          {pad}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {statusEl}
      {board}
      {pad}
    </View>
  );
}

/** One tile: slides from where it was, pops in when merged, grows when new. */
function MergeTile({
  skin,
  theme,
  value,
  at,
  from,
  born,
  size,
  ms,
  moveKey,
  animate,
  ghost,
  paused,
}: {
  skin: Skin | null;
  theme: SageTheme;
  value: number;
  at: { x: number; y: number };
  from: { x: number; y: number } | null;
  born?: 'spawn' | 'merge';
  size: number;
  ms: number;
  moveKey: number;
  animate: boolean;
  ghost?: boolean;
  paused: boolean;
}) {
  const { bg, fg, glow } = numberMergeTileColors(theme, value);
  const xy = useRef(new Animated.ValueXY({ x: at.x, y: at.y })).current;
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!animate || ms <= 0) {
      xy.setValue({ x: at.x, y: at.y });
      scale.setValue(1);
      opacity.setValue(1);
      return;
    }
    const ease = Easing.out(Easing.cubic);
    if (from) {
      xy.setValue({ x: from.x, y: from.y });
      const go = Animated.timing(xy, { toValue: { x: at.x, y: at.y }, duration: ms, easing: ease, useNativeDriver: true });
      if (ghost) Animated.sequence([go, Animated.timing(opacity, { toValue: 0, duration: 60, useNativeDriver: true })]).start();
      else go.start();
    } else {
      xy.setValue({ x: at.x, y: at.y });
      if (born) {
        scale.setValue(born === 'merge' ? 0.4 : 0);
        opacity.setValue(0);
        Animated.sequence([
          Animated.delay(ms),
          Animated.parallel([
            Animated.timing(opacity, { toValue: 1, duration: 40, useNativeDriver: true }),
            born === 'merge'
              ? Animated.sequence([
                  Animated.timing(scale, { toValue: 1.16, duration: ms * 0.6, easing: ease, useNativeDriver: true }),
                  Animated.timing(scale, { toValue: 1, duration: ms * 0.6, useNativeDriver: true }),
                ])
              : Animated.timing(scale, { toValue: 1, duration: ms * 1.2, easing: ease, useNativeDriver: true }),
          ]),
        ]).start();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moveKey, at.x, at.y]);
  const digits = String(value).length;
  const jelly = Math.min(11, tileRank(value) + 1);
  const number = { fontWeight: '800' as const, fontVariant: ['tabular-nums' as const], fontSize: Math.round(size * (digits <= 2 ? 0.46 : digits === 3 ? 0.38 : 0.3)) };
  const edge = Math.max(1, Math.round(size * 0.025));
  return (
    <Animated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        {
          position: 'absolute',
          left: 0,
          top: 0,
          width: size,
          height: size,
          borderRadius: theme.radii.md,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: ghost ? 1 : 2,
          opacity,
          transform: [{ translateX: xy.x }, { translateY: xy.y }, { scale }],
        },
        skin ? bare : glow ? { shadowColor: glow, shadowOpacity: 1, shadowRadius: size * 0.2, shadowOffset: { width: 0, height: 0 }, elevation: 6 } : shadowStyle(theme, 'sm'),
      ]}
    >
      {skin?.behind('jelly', size, size, { k: jelly })}
      {/* A dark line round white numbers, so they read on pale jellies too. */}
      {skin && !paused
        ? OUTLINE.map(([x, y]) => (
            <View key={`${x}${y}`} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: x * edge }, { translateY: y * edge }] }}>
              <Text style={{ ...number, color: skin.color(`jelly${jelly}`, 'dark') }}>{value}</Text>
            </View>
          ))
        : null}
      <Text style={{ ...number, color: skin?.color('number') ?? fg }}>{paused ? '' : value}</Text>
    </Animated.View>
  );
}
