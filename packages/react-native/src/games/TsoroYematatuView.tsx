import React, { useCallback, useMemo } from 'react';
import { Text, View } from 'react-native';
import { TSORO_LAYOUT, TSORO_LINES, TSORO_PIECES, tsoroPlayerMoves, TsoroState } from '@sagegames/game-tsoro-yematatu';
import { gameAccent, GameViewProps, tsoroYematatuEvents, tsoroYematatuStatus, useGameEvents, usePointPick } from '@sagegames/react-headless';
import { Pop, SIDE_PANEL, Stat, typeStyle, useBoardFit } from '../ui/primitives';
import { PointBoard } from './PointBoard';

const TSORO_ID = 'game_tsoro_yematatu_001';
const BOARD_MAX = 520;
const ASPECT = 0.86;
const SEGMENTS = TSORO_LINES.map(([a, , c]) => [a, c] as const);
const NAMES = ['top', 'middle left', 'centre', 'middle right', 'bottom left', 'bottom middle', 'bottom right'];

export function TsoroYematatuView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<TsoroState>) {
  const off = !!paused || !!ended || state.over;
  const moves = useMemo(() => (off ? [] : tsoroPlayerMoves(state)), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { path }), [dispatch]);
  const pick = usePointPick(moves, play, state.moves, TSORO_LAYOUT);
  const { events, seq } = useGameEvents(state, tsoroYematatuEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const accent = gameAccent(theme, TSORO_ID);

  const width = Math.round(Math.min(room.width, room.height / ASPECT));
  const disabled = off || pick.locked;
  const status = tsoroYematatuStatus(state, pick, labels);
  const last = new Map<number, 'you' | 'cpu'>();
  for (const m of state.lastMoves.slice(-2)) m.path.forEach((p) => last.set(p, m.by));
  const glow = new Set(state.line ?? []);
  const done = events.some((e) => e.kind === 'complete');
  const left = TSORO_PIECES - state.placed[0];

  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={labels.pieces} value={left > 0 ? left : '✓'} align={room.wide ? 'flex-start' : 'center'} icon="star" />
      <Stat label={labels.moves} value={state.moves} align={room.wide ? 'flex-start' : 'center'} />
    </View>
  );
  const text = status ?? (state.line ? labels.threeInLine : null);
  const statusEl = text ? (
    <Pop trigger={done ? seq : null}>
      <Text
        accessibilityLiveRegion="polite"
        style={[typeStyle(theme, theme.typography.body), { color: status ? c.textMuted : state.outcome === 'win' ? c.success : c.warning, textAlign: room.wide ? 'left' : 'center' }]}
      >
        {text}
      </Text>
    </Pop>
  ) : null;

  const board = (
    <PointBoard
      labels={labels}
      testID="tsoro"
      onLayout={room.onBoardLayout}
      layout={TSORO_LAYOUT}
      lines={SEGMENTS}
      cells={state.board}
      pick={pick}
      last={last}
      glow={glow}
      width={width}
      aspect={ASPECT}
      accent={accent}
      theme={theme}
      disabled={disabled}
      name={(p) => NAMES[p]}
    />
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {board}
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
      {board}
    </View>
  );
}
