import React, { useCallback, useMemo } from 'react';
import { Text, View } from 'react-native';
import { MORA_LAYOUT, MORA_LINES, moraPlacing, moraPlayerMoves, MoraState } from '@sagegames/game-morabaraba';
import { morabarabaEvents, morabarabaPointName, morabarabaPreview, morabarabaStatus, gameAccent, GameViewProps, useGameEvents, usePointPick, morabarabaFrames, usePlayback } from '@sagegames/react-headless';
import { FloatUp, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { PointBoard } from './PointBoard';

const MORA_ID = 'game_morabaraba_001';
const BOARD_MAX = 560;
/** Three squares, one inside the other. */
const ASPECT = 1;

export function MorabarabaView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<MoraState>) {
  const motion = useMotion();
  // Your move and the computer's reply, played back step by step.
  const pb = usePlayback(real, morabarabaFrames, motion.reduced);
  const state = pb.state;
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : moraPlayerMoves(state)), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { path }), [dispatch]);
  const pick = usePointPick(moves, play, state.moves, MORA_LAYOUT);
  const { events, seq } = useGameEvents(state, morabarabaEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const accent = gameAccent(theme, MORA_ID);

  const width = Math.round(Math.min(room.width, room.height / ASPECT));
  const disabled = off || pick.locked;
  const placing = moraPlacing(state);
  /** Taps that make up a move before the shot piece: one while placing, two after. */
  const shotAt = placing ? 1 : 2;
  const status = pb.busy ? labels.computerMoving : morabarabaStatus(state, pick, labels);
  const cells = useMemo(() => morabarabaPreview(state.board, pick.path, placing), [state.board, pick.path, placing]);
  const last = new Map<number, 'you' | 'cpu'>();
  for (const m of state.lastMoves.slice(-2)) m.path.slice(0, m.shot ? m.path.length - 1 : m.path.length).forEach((p) => last.set(p, m.by));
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
    <Pop trigger={pick.path.length >= shotAt ? pick.path.join('-') : null}>
      <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: pick.path.length >= shotAt ? c.warning : c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
        {status}
      </Text>
    </Pop>
  ) : null;

  const board = (
    <PointBoard
      labels={labels}
      testID="mora"
      gameId={MORA_ID}
      onLayout={room.onBoardLayout}
      layout={MORA_LAYOUT}
      lines={MORA_LINES}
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
      name={morabarabaPointName}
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
