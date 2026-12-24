import React, { useCallback, useMemo } from 'react';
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
import { FloatUp, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { PointBoard } from './pointBoard';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';

const NMM_ID = 'game_nine_mens_morris_001';
const BOARD_MAX = 560;

export function NineMensMorrisView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<NmmState>) {
  const motion = useMotion();
  // Your move and the computer's reply, played back step by step.
  const pb = usePlayback(real, nineMensMorrisFrames, motion.reduced);
  const state = pb.state;
  const t = nineMensMorrisWords(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : nmmPlayerMoves(state)), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { path }), [dispatch]);
  const pick = usePointPick(moves, play, state.moves, NMM_LAYOUT);
  const { events, seq } = useGameEvents(state, nineMensMorrisEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, NMM_ID);

  useGameKeys((e) => pick.onKey(e.key), !paused && !ended);

  const width = room.width ? Math.min(room.width, Math.max(BOARD_MIN, room.height)) : 0;
  const disabled = off || pick.locked;
  const placing = nmmPlacing(state);
  const takeAt = placing ? 1 : 2;
  const status = pb.busy ? labels.computerMoving : nineMensMorrisStatus(state, pick, labels);
  const cells = useMemo(() => nineMensMorrisPreview(state.board, pick.path, placing), [state.board, pick.path, placing]);
  const last = nineMensMorrisLast(state);
  const glow = new Set(state.line ?? []);
  const gained = events.find((e) => e.kind === 'piecesCaptured');
  const lost = events.find((e) => e.kind === 'piecesLost');

  const wide = room.wide;
  const align = wide ? 'left' : 'center';
  const stats = (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={`${labels.you}: ${t.removed}`} value={state.captured[0]} align={align} icon="star" />
      <Shake trigger={lost ? seq : null}>
        <Stat label={`${labels.computer}: ${t.removed}`} value={state.captured[1]} align={align} />
      </Shake>
      {placing ? <Stat label={t.inHand} value={NMM_PIECES - state.placed[0]} align={align} /> : <Stat label={labels.moves} value={state.moves} align={align} />}
    </div>
  );
  const statusEl = status ? (
    <Pop trigger={pick.path.length >= takeAt ? pick.path.join('-') : null}>
      <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: pick.path.length >= takeAt ? c.warning : c.textMuted, textAlign: align }}>
        {status}
      </div>
    </Pop>
  ) : null;

  const board = width ? (
    <PointBoard
      labels={labels}
      testId="nmm"
      gameId={NMM_ID}
      boardRef={room.board}
      layout={NMM_LAYOUT}
      lines={NMM_LINES}
      cells={cells}
      pick={pick}
      last={last}
      glow={glow}
      doomed={pb.doomed}
      slide={pb.slide}
      width={Math.round(width)}
      aspect={1}
      accent={accent}
      theme={theme}
      disabled={disabled}
      name={nineMensMorrisPointName}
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
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{t.keys}</div>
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
