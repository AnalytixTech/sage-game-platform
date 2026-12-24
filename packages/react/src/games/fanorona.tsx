import React, { useCallback, useMemo } from 'react';
import { FANO_LAYOUT, FANO_LINES, fanoronaPlayerMoves, FanoronaState } from '@sagegames/game-fanorona';
import { fanoronaEvents, fanoronaPointName, fanoronaPreview, fanoronaStatus, gameAccent, GameViewProps, useGameEvents, usePointPick, fanoronaFrames, usePlayback } from '@sagegames/react-headless';
import { Button, FloatUp, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { PointBoard } from './pointBoard';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';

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
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, FANO_ID);

  useGameKeys((e) => {
    if ((e.key === 's' || e.key === 'S') && state.chain && !off) {
      stop();
      return true;
    }
    return pick.onKey(e.key);
  }, !paused && !ended);

  const width = room.width ? Math.min(room.width, Math.max(BOARD_MIN, room.height) / ASPECT) : 0;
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

  const stopEl = (
    <div style={{ visibility: state.chain && !disabled ? 'visible' : 'hidden', alignSelf: wide ? 'flex-start' : 'center' }}>
      <Button compact variant="secondary" label={labels.fanoStop} onClick={stop} disabled={!state.chain || disabled} testId="fano-stop" />
    </div>
  );

  const board = width ? (
    <PointBoard
      labels={labels}
      testId="fano"
      gameId={FANO_ID}
      boardRef={room.board}
      layout={FANO_LAYOUT}
      lines={FANO_LINES}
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
      name={fanoronaPointName}
    >
      <FloatUp trigger={gained ? seq : null} text={gained ? `+${gained.pieces}` : ''} color={c.success} style={{ top: '8%', right: '10%' }} />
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
          {stopEl}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{labels.fanoKeysHint}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {statusEl}
      {board}
      {stopEl}
    </div>
  );
}
