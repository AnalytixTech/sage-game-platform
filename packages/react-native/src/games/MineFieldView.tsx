import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { MINE_FIELD_GAME_ID, MineFieldState } from '@sagegames/game-mine-field';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mineFieldCellName,
  mineFieldEvents,
  mineFieldMinesLeft,
  mineFieldNumberColor,
  mineFieldRipple,
  mineFieldStatus,
  mineFieldWords,
  mix,
  SageTheme,
  useGameEvents,
  useSkin,
  Skin,
} from '@sagegames/react-headless';
import { Button, Confetti, shadowStyle, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { bare } from '../skin';

/** A pennant on a pole, drawn with views. */
function FlagMark({ size, color }: { size: number; color: string }) {
  const s = size / 24;
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', left: 6 * s, top: 4 * s, width: 2.4 * s, height: 17 * s, borderRadius: s, backgroundColor: color }} />
      <View style={{ position: 'absolute', left: 4 * s, top: 19.8 * s, width: 7 * s, height: 2.4 * s, borderRadius: s, backgroundColor: color }} />
      <View
        style={{
          position: 'absolute',
          left: 8 * s,
          top: 4.5 * s,
          width: 0,
          height: 0,
          borderTopWidth: 4 * s,
          borderBottomWidth: 4 * s,
          borderLeftWidth: 10 * s,
          borderTopColor: 'transparent',
          borderBottomColor: 'transparent',
          borderLeftColor: color,
        }}
      />
    </View>
  );
}

/** A round mine with spikes, drawn with views. */
function MineMark({ size, color }: { size: number; color: string }) {
  const s = size / 24;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {[0, 45, 90, 135].map((deg) => (
        <View key={deg} style={{ position: 'absolute', width: 20 * s, height: 2 * s, borderRadius: s, backgroundColor: color, transform: [{ rotate: `${deg}deg` }] }} />
      ))}
      <View style={{ width: 13 * s, height: 13 * s, borderRadius: 6.5 * s, backgroundColor: color }}>
        <View style={{ position: 'absolute', left: 3 * s, top: 3 * s, width: 3.2 * s, height: 3.2 * s, borderRadius: 1.6 * s, backgroundColor: '#ffffff', opacity: 0.7 }} />
      </View>
    </View>
  );
}

export function MineFieldView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<MineFieldState>) {
  const t = mineFieldWords(labels);
  const motion = useMotion();
  const c = theme.colors;
  const skin = useSkin(MINE_FIELD_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, MINE_FIELD_GAME_ID);
  const room = useBoardFit(560, theme.spacing.lg, { sidePanel: true });
  const { events, seq } = useGameEvents(state, mineFieldEvents, 'move');
  const [flagMode, setFlagMode] = useState(false);
  const off = !!paused || !!ended || state.over;
  const act = useCallback(
    (cell: number, flag: boolean) => {
      if (off) return;
      dispatch(flag ? 'FLAG' : 'REVEAL', { cell });
    },
    [off, dispatch]
  );

  const shown = useRef(false);
  useEffect(() => {
    shown.current = true;
  }, []);
  const ripple = shown.current && !motion.reduced ? mineFieldRipple(state) : new Map<number, number>();
  const frame = skin ? 7 : 3;
  const cell = Math.max(18, Math.floor(Math.min((room.width - frame * 2) / state.cols, (room.height - frame * 2) / state.rows)));
  const drawing = { n: state.cols, pad: frame, size: cell, shut: state.open.map((o) => (o ? 0 : 1)).join('') };
  const lost = findEvent(events, 'mistake');
  const solved = findEvent(events, 'solved');
  const wide = room.wide;

  const stats = (
    <View style={wide ? { gap: theme.spacing.md } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={t.minesLeft} value={mineFieldMinesLeft(state)} align={wide ? 'flex-start' : 'center'} icon="bolt" />
      <Stat label={labels.moves} value={state.moves} align={wide ? 'flex-start' : 'center'} />
    </View>
  );
  const statusEl = (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: state.outcome === 'won' ? c.success : state.outcome === 'lost' ? c.danger : c.textMuted, textAlign: wide ? 'left' : 'center' }]}>
      {mineFieldStatus(state, labels)}
    </Text>
  );
  const tools = (
    <Button compact variant={flagMode ? 'primary' : 'ghost'} label={t.flagMode} accessibilityLabel={`${t.flagMode}: ${flagMode ? 'on' : 'off'}`} onPress={() => setFlagMode((f) => !f)} disabled={off} />
  );

  const board = (
    <Shake trigger={lost ? seq : null}>
      <View
        onLayout={room.onBoardLayout}
        testID="mine-field"
        accessibilityLabel={fmt(labels, t.board, { rows: state.rows, cols: state.cols })}
        style={[{ padding: frame, borderRadius: theme.radii.md, backgroundColor: mix(c.surface, accent, 0.18) }, skin ? bare : shadowStyle(theme, 'md')]}
      >
        {skin?.behind('field', cell * state.cols + frame * 2, cell * state.rows + frame * 2, drawing)}
        <View style={{ width: cell * state.cols, flexDirection: 'row', flexWrap: 'wrap' }}>
          {Array.from({ length: state.rows * state.cols }, (_, i) => (
            <MineCell
              key={i}
              index={i}
              theme={theme}
              accent={accent}
              skin={skin}
              size={cell}
              open={state.open[i]}
              flag={state.flag[i]}
              mine={state.mine[i] && (state.open[i] || (state.outcome === 'lost' && !state.flag[i]))}
              wrongFlag={state.over && state.flag[i] && !state.mine[i]}
              exploded={state.exploded === i}
              count={state.open[i] ? state.counts[i] : 0}
              rippleOrder={ripple.get(i) ?? -1}
              rippleKey={state.moves}
              name={mineFieldCellName(state, i, labels)}
              paused={!!paused}
              flagMode={flagMode}
              onAct={act}
            />
          ))}
        </View>
        <Confetti fire={solved ? seq : null} />
      </View>
    </Shake>
  );

  if (wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {statusEl}
          {tools}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {statusEl}
      {board}
      {tools}
    </View>
  );
}

const MineCell = React.memo(function MineCell({
  index,
  theme,
  accent,
  skin,
  size,
  open,
  flag,
  mine,
  wrongFlag,
  exploded,
  count,
  rippleOrder,
  rippleKey,
  name,
  paused,
  flagMode,
  onAct,
}: {
  index: number;
  theme: SageTheme;
  accent: string;
  skin: Skin | null;
  size: number;
  open: boolean;
  flag: boolean;
  mine: boolean;
  wrongFlag: boolean;
  exploded: boolean;
  count: number;
  rippleOrder: number;
  rippleKey: number;
  name: string;
  paused: boolean;
  flagMode: boolean;
  onAct: (cell: number, flag: boolean) => void;
}) {
  const c = theme.colors;
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (rippleOrder < 0) return;
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 180, delay: Math.min(rippleOrder, 40) * 12, useNativeDriver: true }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rippleKey, rippleOrder]);
  const bg = exploded ? c.danger : open ? c.surface : mix(c.surfaceAlt, accent, 0.28);
  const gap = Math.max(1, Math.round(size * 0.06));
  const glyph = Math.round(size * 0.62);
  const print = skin ? skin.color(['', 'one', 'two', 'three', 'four'][count] || 'more') : mineFieldNumberColor(theme, count);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      testID={`mine-cell-${index}`}
      onPress={() => onAct(index, flagMode)}
      onLongPress={() => onAct(index, true)}
      delayLongPress={350}
      style={{ width: size, height: size, padding: gap / 2 }}
    >
      <Animated.View
        style={{
          flex: 1,
          opacity: fade,
          borderRadius: Math.max(2, Math.round(size * 0.18)),
          backgroundColor: skin ? 'transparent' : bg,
          borderWidth: skin ? 0 : 1,
          borderColor: open ? alpha(c.border, 0.7) : alpha(accent, 0.45),
          borderBottomWidth: skin ? 0 : open ? 1 : Math.max(2, Math.round(size * 0.08)),
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {paused ? null : mine ? (
          skin ? skin.draw('mine', size * 0.8, size * 0.8, { hit: exploded }) : <MineMark size={glyph} color={exploded ? '#ffffff' : c.text} />
        ) : flag && skin ? (
          skin.draw('flag', size * 0.8, size * 0.8, { wrong: wrongFlag })
        ) : flag ? (
          <View style={{ opacity: wrongFlag ? 0.45 : 1 }}>
            <FlagMark size={glyph} color={wrongFlag ? c.textMuted : c.danger} />
          </View>
        ) : open && count > 0 ? (
          <Text style={{ fontSize: Math.round(size * 0.56), fontWeight: '800', color: print }}>{count}</Text>
        ) : null}
      </Animated.View>
    </Pressable>
  );
});
