import React, { useCallback, useMemo } from 'react';
import { Text, View } from 'react-native';
import { FANO_LAYOUT, FANO_LINES, fanoronaPlayerMoves, FanoronaState } from '@sagegames/game-fanorona';
import { fanoronaEvents, fanoronaPointName, fanoronaPreview, fanoronaStatus, gameAccent, GameViewProps, useGameEvents, usePointPick, fanoronaFrames, usePlayback } from '@sagegames/react-headless';
import { Button, FloatUp, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { PointBoard } from './PointBoard';

const FANO_ID = 'game_fanorona_001';
const BOARD_MAX = 720;
/** Nine points across and five down. */
const ASPECT = 0.5;

export function FanoronaView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<FanoronaState>) {
  const motion = useMotion();
  // Your move and the computer's reply, played back step by step.
  const pb = usePlayback(real, fanoronaFrames, motion.reduced);
  const state = pb.state;
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : fanoronaPlayerMoves(state)), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { path }), [dispatch]);
  const pick = usePointPick(moves, play, state.plies, FANO_LAYOUT);
  const stop = useCallback(() => dispatch('STOP', {}), [dispatch]);
  const { events, seq } = useGameEvents(state, fanoronaEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const accent = gameAccent(theme, FANO_ID);

  const width = Math.round(Math.min(room.width, room.height / ASPECT));
  const disabled = off || pick.locked;
  const status = pb.busy ? labels.computerMoving : fanoronaStatus(state, pick, labels);
  const cells = useMemo(() => fanoronaPreview(state.board, pick.path), [state.board, pick.path]);
  const last = new Map<number, 'you' | 'cpu'>();
  const lastTurn = state.lastMoves[state.lastMoves.length - 1];
  for (const m of state.lastMoves) if (lastTurn && m.by === lastTurn.by && m.turn === lastTurn.turn) [m.from, m.to].forEach((p) => last.set(p, m.by));
  // While a capture run goes on, the points it has passed through glow so the way back is clear.
  const glow = useMemo(() => new Set(state.chain?.visited ?? []), [state.chain]);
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

  const stopEl = (
    <View style={{ opacity: state.chain && !disabled ? 1 : 0, alignSelf: room.wide ? 'flex-start' : 'center' }} pointerEvents={state.chain && !disabled ? 'auto' : 'none'}>
      <Button compact variant="secondary" label={labels.fanoStop} onPress={stop} disabled={!state.chain || disabled} testID="fano-stop" />
    </View>
  );

  const board = (
    <PointBoard
      labels={labels}
      testID="fano"
      gameId={FANO_ID}
      onLayout={room.onBoardLayout}
      layout={FANO_LAYOUT}
      lines={FANO_LINES}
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
      name={fanoronaPointName}
    >
      <FloatUp trigger={gained ? seq : null} text={gained ? `+${gained.pieces}` : ''} color={c.success} style={{ top: '8%', right: '10%' }} />
    </PointBoard>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {statusEl}
          {stopEl}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {statusEl}
      {board}
      {stopEl}
    </View>
  );
}
