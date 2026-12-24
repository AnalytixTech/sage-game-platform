import React, { useCallback, useMemo } from 'react';
import { MORA_LAYOUT, MORA_LINES, moraPlacing, moraPlayerMoves, MoraState } from '@sagegames/game-morabaraba';
import { morabarabaEvents, morabarabaPointName, morabarabaPreview, morabarabaStatus, gameAccent, GameViewProps, useGameEvents, usePointPick, morabarabaFrames, usePlayback } from '@sagegames/react-headless';
import { FloatUp, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { PointBoard } from './pointBoard';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';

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
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, MORA_ID);

  useGameKeys((e) => pick.onKey(e.key), !paused && !ended);

  const width = room.width ? Math.min(room.width, Math.max(BOARD_MIN, room.height) / ASPECT) : 0;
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
    <Pop trigger={pick.path.length >= shotAt ? pick.path.join('-') : null}>
      <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: pick.path.length >= shotAt ? c.warning : c.textMuted, textAlign: wide ? 'left' : 'center' }}>
        {status}
      </div>
    </Pop>
  ) : null;

  const board = width ? (
    <PointBoard
      labels={labels}
      testId="mora"
      gameId={MORA_ID}
      boardRef={room.board}
      layout={MORA_LAYOUT}
      lines={MORA_LINES}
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
      name={morabarabaPointName}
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
