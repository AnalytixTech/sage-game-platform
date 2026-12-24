import React, { useCallback, useMemo } from 'react';
import { DARA_LAYOUT, DARA_LINES, daraPlayerMoves, DaraState } from '@sagegames/game-dara';
import { daraEvents, daraPointName, daraPreview, daraStatus, gameAccent, GameViewProps, useGameEvents, usePointPick, daraFrames, usePlayback } from '@sagegames/react-headless';
import { FloatUp, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { PointBoard } from './pointBoard';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';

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
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, DARA_ID);

  useGameKeys((e) => pick.onKey(e.key), !paused && !ended);

  const width = room.width ? Math.min(room.width, Math.max(BOARD_MIN, room.height) / ASPECT) : 0;
  const disabled = off || pick.locked;
  const status = pb.busy ? labels.computerMoving : daraStatus(state, pick, labels);
  const cells = useMemo(() => daraPreview(state.board, pick.path), [state.board, pick.path]);
  const last = new Map<number, 'you' | 'cpu'>();
  for (const m of state.lastMoves.slice(-2)) m.path.slice(0, 2).forEach((p) => last.set(p, m.by));
  const glow = new Set(state.line ?? []);
  const gained = events.find((e) => e.kind === 'piecesCaptured');
  const lost = events.find((e) => e.kind === 'piecesLost');

  const wide = room.wide;
  const stats = (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={labels.you} value={state.captured[0]} align={wide ? 'left' : 'center'} icon="star" />
      <Shake trigger={lost ? seq : null}>
        <Stat label={labels.computer} value={state.captured[1]} align={wide ? 'left' : 'center'} />
      </Shake>
      <Stat label={labels.moves} value={state.moves} align={wide ? 'left' : 'center'} />
    </div>
  );
  const statusEl = status ? (
    <Pop trigger={pick.path.length >= 2 ? pick.path.join('-') : null}>
      <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: pick.path.length >= 2 ? c.warning : c.textMuted, textAlign: wide ? 'left' : 'center' }}>
        {status}
      </div>
    </Pop>
  ) : null;

  const board = width ? (
    <PointBoard
      labels={labels}
      testId="dara"
      gameId={DARA_ID}
      boardRef={room.board}
      layout={DARA_LAYOUT}
      lines={DARA_LINES}
      cells={cells}
      pick={pick}
      last={last}
      glow={glow}
      doomed={pb.doomed}
      slide={pb.slide}
      width={Math.round(width)}
      aspect={ASPECT}
      accent={accent}
      theme={theme}
      disabled={disabled}
      name={daraPointName}
    >
      <FloatUp trigger={gained ? seq : null} text={gained ? '+1' : ''} color={c.success} style={{ top: '8%', right: '10%' }} />
    </PointBoard>
  ) : (
    <div ref={room.board} />
  );

  if (wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        {board}
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          {stats}
          {statusEl}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{labels.boardKeysHint}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {statusEl}
      {board}
    </div>
  );
}
