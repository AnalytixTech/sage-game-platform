import React, { useCallback, useMemo } from 'react';
import { PEG_SOLITAIRE_GAME_ID, pegCount, PegSolitaireState } from '@sagegames/game-peg-solitaire';
import {
  findEvent,
  gameAccent,
  GameViewProps,
  pegGlow,
  pegLayout,
  pegPaths,
  pegPointCells,
  pegPointName,
  pegSolitaireEvents,
  pegSolitaireFrames,
  pegSolitaireStatus,
  pegSolitaireWords,
  useGameEvents,
  usePlayback,
  usePointPick,
} from '@sagegames/react-headless';
import { Button, Confetti, FloatUp, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { PointBoard } from './pointBoard';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';

const BOARD_MAX = 560;

export function PegSolitaireView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<PegSolitaireState>) {
  const motion = useMotion();
  const pb = usePlayback(real, pegSolitaireFrames, motion.reduced);
  const state = pb.state;
  const words = pegSolitaireWords(labels);
  const shape = pegLayout(state.board);
  const over = real.completed || real.ended;
  const off = !!paused || !!ended || over || pb.busy;
  const moves = useMemo(() => (off ? [] : pegPaths(state)), [state, off]);
  const play = useCallback(
    (path: number[]) => dispatch('JUMP', { from: shape.holes[path[0]], to: shape.holes[path[1]] }),
    [dispatch, shape]
  );
  const pick = usePointPick(moves, play, real.history.length * 2 + real.undos, shape.layout);
  const { events, seq } = useGameEvents(real, pegSolitaireEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, PEG_SOLITAIRE_GAME_ID);

  useGameKeys((e) => {
    const key = e.key.toLowerCase();
    if (key === 'h' && !over) dispatch('HINT', {});
    else if (key === 'u' && real.history.length && !over) dispatch('UNDO', {});
    else if (e.key === 'Escape') pick.cancel();
    else return pick.onKey(e.key);
    return true;
  }, !paused && !ended);

  const width = room.width ? Math.min(room.width, Math.max(BOARD_MIN, room.height)) : 0;
  const cells = useMemo(() => pegPointCells(state), [state]);
  const glow = useMemo(() => pegGlow(real), [real]);
  const last = new Map<number, 'you' | 'cpu'>();
  const lastJump = state.history[state.history.length - 1];
  if (lastJump) last.set(shape.pointOf[lastJump.to], 'you');
  const scored = findEvent(events, 'scored');
  const stuck = findEvent(events, 'badGuess');
  const solved = findEvent(events, 'solved');
  const status = pegSolitaireStatus(real, pick.path.length > 0, labels);
  const wide = room.wide;
  const align = wide ? 'left' : 'center';
  const warn = real.stuck || real.hint?.kind === 'undo';

  const stats = (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={words.pegsLeft} value={pegCount(real.cells)} align={align} />
      <div style={{ position: 'relative' }}>
        <Stat label={labels.score} value={real.score} align={align} icon="star" />
        <FloatUp trigger={scored && scored.points > 0 ? seq : null} text={scored ? `+${scored.points}` : ''} color={c.success} style={{ top: 0, left: '50%' }} />
      </div>
      <Stat label={labels.moves} value={real.history.length} align={align} />
    </div>
  );

  const statusEl = (
    <Pop trigger={solved || stuck ? seq : null}>
      <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: real.completed ? c.success : warn ? c.warning : c.textMuted, textAlign: align }}>
        {status}
      </div>
    </Pop>
  );

  const buttons = (
    <div style={row(theme.spacing.sm, { flexWrap: 'wrap', justifyContent: wide ? 'flex-start' : 'center' })}>
      <Button compact variant="ghost" icon="bulb" label={labels.hint} onClick={() => dispatch('HINT', {})} disabled={off} />
      <Button compact variant={real.stuck ? 'primary' : 'ghost'} icon="back" label={words.undo} onClick={() => dispatch('UNDO', {})} disabled={off || real.history.length === 0} />
      {real.stuck && <Button compact variant="ghost" label={words.end} onClick={() => dispatch('END', {})} disabled={off} />}
    </div>
  );

  const board = width ? (
    <Shake trigger={stuck ? seq : null}>
      <PointBoard
        labels={labels}
        testId="peg-solitaire"
        gameId={PEG_SOLITAIRE_GAME_ID}
        boardRef={room.board}
        layout={shape.layout}
        lines={shape.lines}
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
        disabled={off || pick.locked}
        name={(p) => pegPointName(real, p, words, labels.locale)}
      >
        <Confetti fire={solved ? seq : null} colors={[accent, c.success, c.warning]} />
      </PointBoard>
    </Shake>
  ) : (
    <div ref={room.board} data-testid="peg-solitaire-board" />
  );

  if (wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        {board}
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{words[real.board]}</div>
          {stats}
          {statusEl}
          {buttons}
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
      {buttons}
    </div>
  );
}
