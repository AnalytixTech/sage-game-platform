import React, { useCallback, useMemo } from 'react';
import { Text, View } from 'react-native';
import { NMM_LAYOUT, NMM_LINES, NMM_PIECES, nmmPlacing, nmmPlayerMoves, NmmState } from '@sagegames/game-nine-mens-morris';
import {
  gameAccent,
  GameViewProps,
  nineMensMorrisEvents,
  nineMensMorrisFrames,
  nineMensMorrisLast,
  nineMensMorrisPointName,
  nineMensMorrisPreview,
  nineMensMorrisStatus,
  nineMensMorrisWords,
  useGameEvents,
  usePlayback,
  usePointPick,
} from '@sagegames/react-headless';
import { FloatUp, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { PointBoard } from './PointBoard';

const NMM_ID = 'game_nine_mens_morris_001';
const BOARD_MAX = 560;

export function NineMensMorrisView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<NmmState>) {
  const motion = useMotion();
  const pb = usePlayback(real, nineMensMorrisFrames, motion.reduced);
  const state = pb.state;
  const t = nineMensMorrisWords(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : nmmPlayerMoves(state)), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { path }), [dispatch]);
  const pick = usePointPick(moves, play, state.moves, NMM_LAYOUT);
  const { events, seq } = useGameEvents(state, nineMensMorrisEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const accent = gameAccent(theme, NMM_ID);

  const width = Math.round(Math.min(room.width, room.height));
  const disabled = off || pick.locked;
  const placing = nmmPlacing(state);
  const takeAt = placing ? 1 : 2;
  const status = pb.busy ? labels.computerMoving : nineMensMorrisStatus(state, pick, labels);
  const cells = useMemo(() => nineMensMorrisPreview(state.board, pick.path, placing), [state.board, pick.path, placing]);
  const last = nineMensMorrisLast(state);
  const glow = new Set(state.line ?? []);
  const gained = events.find((e) => e.kind === 'piecesCaptured');
  const lost = events.find((e) => e.kind === 'piecesLost');
  const align = room.wide ? ('flex-start' as const) : ('center' as const);

  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={`${labels.you}: ${t.removed}`} value={state.captured[0]} align={align} icon="star" />
      <Shake trigger={lost ? seq : null}>
        <Stat label={`${labels.computer}: ${t.removed}`} value={state.captured[1]} align={align} />
      </Shake>
      {placing ? <Stat label={t.inHand} value={NMM_PIECES - state.placed[0]} align={align} /> : <Stat label={labels.moves} value={state.moves} align={align} />}
    </View>
  );
  const statusEl = status ? (
    <Pop trigger={pick.path.length >= takeAt ? pick.path.join('-') : null}>
      <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: pick.path.length >= takeAt ? c.warning : c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
        {status}
      </Text>
    </Pop>
  ) : null;

  const board = (
    <PointBoard
      labels={labels}
      testID="nmm"
      gameId={NMM_ID}
      onLayout={room.onBoardLayout}
      layout={NMM_LAYOUT}
      lines={NMM_LINES}
      cells={cells}
      pick={pick}
      last={last}
      glow={glow}
      doomed={pb.doomed}
      slide={pb.slide}
      width={width}
      aspect={1}
      accent={accent}
      theme={theme}
      disabled={disabled}
      name={nineMensMorrisPointName}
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
