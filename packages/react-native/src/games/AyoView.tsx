import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { AyoState } from '@sagegames/game-ayo';
import { alpha, AYO_ROWS, ayoEvents, defaultLabels, findEvent, fmt, gameAccent, GameViewProps, SageLabels, SageTheme, useAyo, useGameEvents, useGraphics, ayoBoardFrames, ayoStoreStatus, usePlayback } from '@sagegames/react-headless';
import { Bump, FloatUp, gradientStyle, Pop, shadowStyle, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';

const AYO_ID = 'game_ayo_001';
const BOARD_MAX = 760;
const COMPACT_MAX = 560;

interface PitProps {
  labels?: SageLabels;
  /** Wait before the seeds bump, so a sowing move ripples from pit to pit (ms). */
  sowDelay?: number;
  pit: number;
  seeds: number;
  size: number;
  theme: SageTheme;
  mine: boolean;
  playable: boolean;
  lastBy: 'you' | 'cpu' | null;
  /** Seeds about to be captured from this pit. */
  doomed?: boolean;
  focused: boolean;
  disabled: boolean;
  onSow: (pit: number) => void;
}

/** One pit. Memoised so a move only redraws the pits whose seeds or highlight changed. */
const Pit = memo(function Pit({ labels = defaultLabels, sowDelay = 0, pit, seeds, size, theme, mine, playable, lastBy, doomed = false, focused, disabled, onSow }: PitProps) {
  const c = theme.colors;
  const ring = doomed ? c.danger : lastBy === 'cpu' ? c.text : lastBy === 'you' || focused ? c.primary : playable ? alpha(c.primary, 0.45) : c.border;
  const dots = Math.min(seeds, 8);
  return (
    <Pressable
      testID={mine ? `ayo-pit-${pit}` : undefined}
      accessibilityRole={mine ? 'button' : undefined}
      accessibilityLabel={fmt(labels, mine ? labels.a11yYourPit : labels.a11yComputerPit, { pit: mine ? pit + 1 : pit - 5, n: seeds })}
      accessibilityState={{ disabled: !mine || disabled || !playable }}
      disabled={!mine || disabled || !playable}
      onPress={() => onSow(pit)}
      hitSlop={4}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })}
    >
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: lastBy || focused ? 3 : 2,
          borderColor: ring,
          backgroundColor: c.surfaceAlt,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: mine && !playable && !disabled ? 0.55 : 1,
        }}
      >
        <Bump value={seeds} delay={sowDelay}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: size * 0.56, justifyContent: 'center', gap: 2, opacity: doomed ? 0.45 : 1 }}>
            {Array.from({ length: dots }, (_, i) => (
              <View
                key={i}
                style={[
                  { width: size * 0.11, height: size * 0.11, borderRadius: size * 0.055 },
                  mine ? gradientStyle([c.primary, c.primaryAlt]) : { backgroundColor: '#f7f6f8' },
                ]}
              />
            ))}
          </View>
        </Bump>
        <Text style={[typeStyle(theme, theme.typography.caption), { position: 'absolute', bottom: size * 0.08, color: c.text, fontSize: Math.max(11, size * 0.22) }]}>{seeds}</Text>
      </View>
    </Pressable>
  );
});

/** A store: a tall capsule beside the rows, or a slim bar above or below them on narrow screens. */
function Store({ seeds, label, size, theme, color, popKey, bar }: { seeds: number; label: string; size: number; theme: SageTheme; color: string; popKey: number | null; bar?: number }) {
  const c = theme.colors;
  if (bar) {
    return (
      <Pop trigger={popKey}>
        <View style={{ width: bar, height: 34, borderRadius: 17, borderWidth: 2, borderColor: alpha(color, 0.6), backgroundColor: alpha(color, 0.12), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{label}</Text>
          <Text style={[typeStyle(theme, theme.typography.numeric), { color: c.text, fontSize: 18 }]}>{seeds}</Text>
        </View>
      </Pop>
    );
  }
  return (
    <Pop trigger={popKey}>
      <View style={{ width: size, height: size * 2 + 8, borderRadius: size / 2, borderWidth: 2, borderColor: alpha(color, 0.6), backgroundColor: alpha(color, 0.12), alignItems: 'center', justifyContent: 'center' }}>
        <Text style={[typeStyle(theme, theme.typography.numeric), { color: c.text, fontSize: Math.max(16, size * 0.42) }]}>{seeds}</Text>
        <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted, fontSize: Math.max(9, size * 0.17) }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Pop>
  );
}

export function AyoView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<AyoState>) {
  const motion = useMotion();
  const graphics = useGraphics(AYO_ID);
  const RichBoard = graphics?.art.Board;

  // Your sowing and the computer's reply, played back seed by seed.
  const pb = usePlayback(real, ayoBoardFrames, motion.reduced);
  const state = pb.state;
  const board = useAyo(state, dispatch, { paused: paused || pb.busy, ended });
  const { events, seq } = useGameEvents(state, ayoEvents, 'sow');
  // Room for the board (shared with the other games): the free width, and the height left for it
  // once the launcher header, stats and status line are drawn. `wide` puts the stats beside the
  // board on wide, short screens such as a phone in landscape.
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const accent = gameAccent(theme, AYO_ID);

  // On narrow screens the stores move above and below the rows, so the six pits get the whole width.
  const compact = !room.wide && room.width < COMPACT_MAX;
  const gap = compact ? 6 : theme.spacing.sm;
  const pad = compact ? theme.spacing.sm : theme.spacing.md;
  const border = 4;
  const columns = compact ? 6 : 8;
  const byWidth = (room.width - pad * 2 - border - gap * (columns - 1)) / columns;
  const extraRows = compact ? 2 * (34 + gap) : 0;
  const byHeight = (room.height - pad * 2 - border - gap - extraRows) / 2;
  const pit = Math.max(32, Math.floor(Math.min(byWidth, byHeight, 92)));
  const boardWidth = pit * columns + gap * (columns - 1) + pad * 2 + border;
  const rowsWidth = pit * 6 + gap * 5;

  const youGain = findEvent(events, 'seedsCaptured');
  const cpuGain = findEvent(events, 'seedsLost');
  const status = state.over
    ? null
    : pb.busy
      ? labels.computerMoving
      : labels.boardWaiting ??
        ayoStoreStatus(state, labels) ??
        (board.lastCpu
      ? board.lastCpu.captured > 0
        ? labels.computerCaptured.replace('{n}', String(board.lastCpu.captured))
        : labels.computerPlayed
      : labels.yourTurn);

  const disabled = paused || ended || board.locked || pb.busy;

  const renderRow = (rowIdx: 0 | 1) => {
    const pits = AYO_ROWS[rowIdx];
    return (
      <View style={{ flexDirection: 'row', gap }}>
        {pits.map((p) => {
          const mine = p < 6;
          const lastBy = board.lastCpu?.pit === p ? 'cpu' : board.lastYou?.pit === p ? 'you' : null;
          return (
            <Pit
              labels={labels}
              doomed={pb.doomed.has(p)}
              key={p}
              pit={p}
              seeds={state.pits[p]}
              size={pit}
              theme={theme}
              mine={mine}
              playable={mine && board.playable.has(p)}
              lastBy={lastBy}
              focused={false}
              disabled={disabled}
              onSow={board.sow}
            />
          );
        })}
      </View>
    );
  };

  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={labels.you} value={state.stores[0]} align={room.wide ? 'flex-start' : 'center'} icon="star" />
      <Stat label={labels.moves} value={state.moves} align={room.wide ? 'flex-start' : 'center'} />
      <Stat label={labels.computer} value={state.stores[1]} align={room.wide ? 'flex-start' : 'center'} />
    </View>
  );
  const statusEl = status ? (
    <Text style={[typeStyle(theme, theme.typography.body), { color: c.textMuted, textAlign: room.wide ? 'left' : 'center' }]} accessibilityLiveRegion="polite">
      {status}
    </Text>
  ) : null;

  const boardEl = graphics && RichBoard ? (
    <View onLayout={room.onBoardLayout}>
      <RichBoard state={state} model={board} playback={pb} look={graphics.look} animation={graphics.animation} motion={motion} theme={theme} labels={labels} width={room.width} height={room.height} wide={room.wide} disabled={disabled} />
      <FloatUp trigger={youGain ? seq : null} text={youGain ? `+${youGain.seeds}` : ''} color={c.success} style={compact ? { bottom: 40 } : { top: '10%', right: pit }} />
    </View>
  ) : (
    <View
      testID="ayo-board"
      onLayout={room.onBoardLayout}
      style={[
        { width: boardWidth, padding: pad, borderRadius: theme.radii.xl, borderWidth: 2, borderColor: alpha(accent, 0.55), backgroundColor: c.surface, flexDirection: compact ? 'column' : 'row', alignItems: 'center', gap },
        shadowStyle(theme, 'md'),
      ]}
    >
      <Store seeds={state.stores[1]} label={labels.computer} size={pit} theme={theme} color={c.textMuted} popKey={cpuGain ? seq : null} bar={compact ? rowsWidth : undefined} />
      <View style={{ gap }}>
        {renderRow(0)}
        {renderRow(1)}
      </View>
      <Store seeds={state.stores[0]} label={labels.you} size={pit} theme={theme} color={c.primary} popKey={youGain ? seq : null} bar={compact ? rowsWidth : undefined} />
      <FloatUp trigger={youGain ? seq : null} text={youGain ? `+${youGain.seeds}` : ''} color={c.success} style={compact ? { bottom: 40 } : { top: '10%', right: pit }} />
    </View>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {boardEl}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {statusEl}
        </View>
      </View>
    );
  }

  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {statusEl}
      {boardEl}
    </View>
  );
}
