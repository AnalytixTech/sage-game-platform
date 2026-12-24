import React, { useCallback, useMemo } from 'react';
import { Text, View } from 'react-native';
import { DARA_LAYOUT, DARA_LINES, daraPlayerMoves, DaraState } from '@sagegames/game-dara';
import { daraEvents, daraPointName, daraPreview, daraStatus, gameAccent, GameViewProps, useGameEvents, usePointPick, daraFrames, usePlayback } from '@sagegames/react-headless';
import { FloatUp, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { PointBoard } from './PointBoard';

const DARA_ID = 'game_dara_001';
const BOARD_MAX = 560;
/** Six points across and five down. */
const ASPECT = 0.8;

export function DaraView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<DaraState>) {
  const motion = useMotion();
  // Your move and the computer's reply, played back step by step.
  const pb = usePlayback(real, daraFrames, motion.reduced);
  const state = pb.state;
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : daraPlayerMoves(state)), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { path }), [dispatch]);
  const pick = usePointPick(moves, play, state.moves, DARA_LAYOUT);
  const { events, seq } = useGameEvents(state, daraEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const accent = gameAccent(theme, DARA_ID);

  const width = Math.round(Math.min(room.width, room.height / ASPECT));
  const disabled = off || pick.locked;
  const status = pb.busy ? labels.computerMoving : daraStatus(state, pick, labels);
  const cells = useMemo(() => daraPreview(state.board, pick.path), [state.board, pick.path]);
  const last = new Map<number, 'you' | 'cpu'>();
  for (const m of state.lastMoves.slice(-2)) m.path.slice(0, 2).forEach((p) => last.set(p, m.by));
  const glow = new Set(state.line ?? []);
  const gained = events.find((e) => e.kind === 'piecesCaptured');
  const lost = events.find((e) => e.kind === 'piecesLost');
  const align = room.wide ? ('flex-start' as const) : ('center' as const);

  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={labels.you} value={state.captured[0]} align={align} icon="star" />
      <Shake trigger={lost ? seq : null}>
        <Stat label={labels.computer} value={state.captured[1]} align={align} />
      </Shake>
      <Stat label={labels.moves} value={state.moves} align={align} />
    </View>
  );
  const statusEl = status ? (
    <Pop trigger={pick.path.length >= 2 ? pick.path.join('-') : null}>
      <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: pick.path.length >= 2 ? c.warning : c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
        {status}
      </Text>
    </Pop>
  ) : null;

  const board = (
    <PointBoard
      labels={labels}
      testID="dara"
      gameId={DARA_ID}
      onLayout={room.onBoardLayout}
      layout={DARA_LAYOUT}
      lines={DARA_LINES}
      cells={cells}
      pick={pick}
      last={last}
      glow={glow}
      doomed={pb.doomed}
      slide={pb.slide}
      width={width}
      aspect={ASPECT}
      accent={accent}
      theme={theme}
      disabled={disabled}
      name={daraPointName}
    >
      <FloatUp trigger={gained ? seq : null} text={gained ? '+1' : ''} color={c.success} style={{ top: '8%', right: '10%' }} />
    </PointBoard>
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
