import React, { useCallback, useMemo } from 'react';
import { TSORO_LAYOUT, TSORO_LINES, TSORO_PIECES, tsoroPlayerMoves, TsoroState } from '@sagegames/game-tsoro-yematatu';
import { gameAccent, GameViewProps, tsoroYematatuEvents, tsoroYematatuStatus, useGameEvents, usePointPick, tsoroYematatuFrames, usePlayback } from '@sagegames/react-headless';
import { Pop, row, stack, Stat, typeStyle, useMotion } from '../ui';
import { PointBoard } from './pointBoard';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';

const TSORO_ID = 'game_tsoro_yematatu_001';
const BOARD_MAX = 520;
/** The triangle is a little wider than it is tall. */
const ASPECT = 0.86;
const SEGMENTS = TSORO_LINES.map(([a, , c]) => [a, c] as const);
const NAMES = ['top', 'middle left', 'centre', 'middle right', 'bottom left', 'bottom middle', 'bottom right'];

export function TsoroYematatuView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<TsoroState>) {
  const motion = useMotion();
  // Your move and the computer's reply, played back step by step.
  const pb = usePlayback(real, tsoroYematatuFrames, motion.reduced);
  const state = pb.state;
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : tsoroPlayerMoves(state)), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { path }), [dispatch]);
  const pick = usePointPick(moves, play, state.moves, TSORO_LAYOUT);
  const { events, seq } = useGameEvents(state, tsoroYematatuEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, TSORO_ID);

  useGameKeys((e) => pick.onKey(e.key), !paused && !ended);

  // As wide as fits, and short enough that the board fits the screen's height too.
  const width = room.width ? Math.min(room.width, Math.max(BOARD_MIN, room.height) / ASPECT) : 0;
  const disabled = off || pick.locked;
  const status = pb.busy ? labels.computerMoving : tsoroYematatuStatus(state, pick, labels);
  const last = new Map<number, 'you' | 'cpu'>();
  for (const m of state.lastMoves.slice(-2)) m.path.forEach((p) => last.set(p, m.by));
  const glow = new Set(state.line ?? []);
  const done = events.some((e) => e.kind === 'complete');

  const wide = room.wide;
  const stats = (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={labels.pieces} value={TSORO_PIECES - state.placed[0] > 0 ? TSORO_PIECES - state.placed[0] : '✓'} align={wide ? 'left' : 'center'} icon="star" />
      <Stat label={labels.moves} value={state.moves} align={wide ? 'left' : 'center'} />
    </div>
  );
  const statusEl = status ? (
    <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: c.textMuted, textAlign: wide ? 'left' : 'center' }}>
      {status}
    </div>
  ) : state.line ? (
    <Pop trigger={done ? seq : null}>
      <div style={{ ...typeStyle(theme, theme.typography.body), color: state.outcome === 'win' ? c.success : c.warning, textAlign: wide ? 'left' : 'center' }}>{labels.threeInLine}</div>
    </Pop>
  ) : null;

  const board = width ? (
    <PointBoard
      labels={labels}
      testId="tsoro"
      gameId={TSORO_ID}
      boardRef={room.board}
      layout={TSORO_LAYOUT}
      lines={SEGMENTS}
      cells={state.board}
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
      name={(p) => NAMES[p]}
    />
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
