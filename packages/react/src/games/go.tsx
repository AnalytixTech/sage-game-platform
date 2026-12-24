import React, { CSSProperties, memo, useCallback, useMemo } from 'react';
import { GO_GAME_ID, goLegalPoints, GoState, goStarPoints } from '@sagegames/game-go';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  goEvents,
  goFrames,
  goInAtari,
  goLayout,
  goOrderedMoves,
  goPointName,
  goResultLine,
  goStatus,
  goText,
  mix,
  SageTheme,
  useGameEvents,
  usePlayback,
  usePointPick,
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, Pulse, Stat, useLand, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { boardWidth, GridShell, levelName } from './ticTacToe/shell';

const BOARD_MAX = 680;

/** A Go stone: black or white with a soft shine. */
export function GoStone({ black, size, faded }: { black: boolean; size: number; faded?: boolean }) {
  const skin = useSkin(GO_GAME_ID);
  if (skin) return <span style={{ display: 'block', opacity: faded ? 0.45 : 1 }}>{skin.draw('piece', size, size, { black })}</span>;
  return (
    <span
      aria-hidden
      style={{
        display: 'block',
        width: size,
        height: size,
        borderRadius: '50%',
        opacity: faded ? 0.45 : 1,
        background: black ? 'radial-gradient(circle at 35% 30%, #575d69, #0f1115 70%)' : 'radial-gradient(circle at 35% 30%, #ffffff, #d6d8dd 75%)',
        boxShadow: `0 ${Math.max(1, size * 0.07)}px ${Math.max(2, size * 0.12)}px rgba(0,0,0,0.35)`,
      }}
    />
  );
}

interface PointProps {
  point: number;
  /** 1 a black stone, -1 a white stone, 0 empty. */
  colour: number;
  x: number;
  y: number;
  size: number;
  theme: SageTheme;
  label: string;
  open: boolean;
  cursor: boolean;
  last: boolean;
  danger: boolean;
  dead: boolean;
  doomed: boolean;
  /** Area owner at the end: 1 black, -1 white, 0 none. */
  area: number;
  disabled: boolean;
  onTap: (point: number) => void;
}

const Point = memo(function Point({ point, colour, x, y, size, theme, label, open, cursor, last, danger, dead, doomed, area, disabled, onTap }: PointProps) {
  const c = theme.colors;
  const ref = useLand<HTMLSpanElement>(colour !== 0, { from: 'above' });
  const style: CSSProperties = {
    position: 'absolute',
    left: x - size / 2,
    top: y - size / 2,
    width: size,
    height: size,
    padding: 0,
    border: 'none',
    borderRadius: '50%',
    background: 'transparent',
    boxShadow: cursor ? `0 0 0 2px ${c.focus}` : danger ? `0 0 0 2px ${alpha(c.danger, 0.85)}` : 'none',
    display: 'grid',
    placeItems: 'center',
    cursor: open && !disabled ? 'pointer' : 'default',
    touchAction: 'manipulation',
  };
  const stone = Math.round(size * 0.92);
  const mark = Math.max(4, Math.round(stone * 0.3));
  return (
    <button type="button" className="sg-go-pt" data-testid={`go-pt-${point}`} aria-label={label} tabIndex={-1} disabled={disabled || !open} onClick={() => onTap(point)} style={style}>
      {colour !== 0 ? (
        <span ref={ref} style={{ display: 'grid', placeItems: 'center', position: 'relative', opacity: doomed ? 0.4 : 1, transition: 'opacity 200ms' }}>
          <Pulse active={danger}>
            <GoStone black={colour > 0} size={stone} faded={dead} />
          </Pulse>
          {last ? <span aria-hidden style={{ position: 'absolute', width: mark, height: mark, borderRadius: '50%', border: `2px solid ${colour > 0 ? '#ffffff' : '#15181d'}` }} /> : null}
          {area !== 0 && dead ? (
            <span aria-hidden style={{ position: 'absolute', width: mark, height: mark, background: area > 0 ? '#111317' : '#f4f5f7', border: '1px solid rgba(0,0,0,0.4)' }} />
          ) : null}
        </span>
      ) : area !== 0 ? (
        <span aria-hidden style={{ width: mark, height: mark, background: area > 0 ? '#111317' : '#f4f5f7', border: '1px solid rgba(0,0,0,0.4)', opacity: 0.85 }} />
      ) : null}
    </button>
  );
});

const HOVER_CSS = `@media (hover: hover) and (pointer: fine) { .sg-go-pt:not(:disabled):hover { background: rgba(0,0,0,0.12) !important; } }`;

export function GoView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<GoState>) {
  const motion = useMotion();
  const pb = usePlayback(real, goFrames, motion.reduced);
  const state = pb.state;
  const text = goText(labels);
  const size = state.size;
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : goOrderedMoves(state, goLegalPoints(state))), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { point: path[0] }), [dispatch]);
  const pass = useCallback(() => dispatch('PASS', {}), [dispatch]);
  const pick = usePointPick(moves, play, state.plies, goLayout(size));
  const { events, seq } = useGameEvents(state, goEvents, 'move');
  useGameKeys((e) => {
    if (!off && e.key.toLowerCase() === 'p') {
      pass();
      return true;
    }
    return pick.onKey(e.key);
  }, !paused && !ended);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, GO_GAME_ID);
  const skin = useSkin(GO_GAME_ID);
  const width = boardWidth(room);
  const cell = width / size;
  const at = (i: number) => cell / 2 + i * cell;
  const disabled = off || pick.locked;
  const open = useMemo(() => new Set(moves.map((m) => m[0])), [moves]);
  const atari = useMemo(() => new Set(state.over ? [] : goInAtari(state)), [state]);
  const dead = useMemo(() => new Set(state.count?.dead ?? []), [state.count]);
  const stars = useMemo(() => goStarPoints(size), [size]);
  const last = state.lastMoves[state.lastMoves.length - 1]?.point ?? -1;
  const status = pb.busy ? labels.computerMoving : state.over ? goResultLine(state, labels) : goStatus(state, labels);
  const colourOf = (v: number) => (v === 0 ? 0 : (v === 1) === state.black ? 1 : -1);
  const who = (v: number, p: number) => (v === 0 ? labels.a11yEmpty : `${colourOf(v) > 0 ? text.a11yBlack : text.a11yWhite}${dead.has(p) ? `, ${text.a11yDead}` : ''}`);
  const align = room.wide ? 'left' : 'center';
  const wood = mix(accent, '#e3bd7a', 0.7);
  const ink = alpha('#3b2a14', 0.78);
  const took = findEvent(events, 'piecesCaptured');

  const board = (
    <div
      ref={room.board}
      role="grid"
      aria-label={fmt(labels, text.a11yBoard, { size })}
      data-testid="go-board"
      style={{ position: 'relative', width, height: width, borderRadius: theme.radii.md, background: skin ? 'none' : wood, flex: 'none', userSelect: 'none', isolation: 'isolate' }}
    >
      <style>{HOVER_CSS}</style>
      {skin?.behind('board', width, width, { n: size, stars: stars.join(' ') })}
      <svg width={width} height={width} aria-hidden style={{ position: 'absolute', inset: 0, display: skin ? 'none' : undefined }}>
        {Array.from({ length: size }, (_, i) => (
          <g key={i}>
            <line x1={at(0)} y1={at(i)} x2={at(size - 1)} y2={at(i)} stroke={ink} strokeWidth={i === 0 || i === size - 1 ? 1.6 : 1} />
            <line x1={at(i)} y1={at(0)} x2={at(i)} y2={at(size - 1)} stroke={ink} strokeWidth={i === 0 || i === size - 1 ? 1.6 : 1} />
          </g>
        ))}
        {stars.map((p) => (
          <circle key={p} cx={at(p % size)} cy={at(Math.floor(p / size))} r={Math.max(2, cell * 0.1)} fill={ink} />
        ))}
      </svg>
      {state.board.map((v, p) => (
        <Point
          key={p}
          point={p}
          colour={colourOf(v)}
          x={at(p % size)}
          y={at(Math.floor(p / size))}
          size={cell}
          theme={theme}
          label={`${goPointName(size, p)}, ${who(v, p)}`}
          open={open.has(p)}
          cursor={!disabled && pick.cursor === p}
          last={p === last}
          danger={atari.has(p)}
          dead={dead.has(p)}
          doomed={pb.doomed.has(p)}
          area={state.count ? colourOf(state.count.owners[p]) : 0}
          disabled={disabled}
          onTap={pick.tap}
        />
      ))}
      <FloatUp trigger={took ? seq : null} text={took && took.kind === 'piecesCaptured' ? `+${took.pieces}` : ''} color={c.success} style={{ top: '6%', right: '8%' }} />
    </div>
  );

  return (
    <GridShell
      theme={theme}
      room={room}
      stats={
        <>
          <Stat label={text.captured} value={state.captured[0]} align={align} icon="star" />
          <Stat label={text.lost} value={state.captured[1]} align={align} />
          <Stat label={text.level} value={levelName(labels, state.level)} align={align} />
        </>
      }
      status={status}
      urgent={atari.size > 0 && !state.over}
      statusKey={state.plies}
      board={board}
      hint={text.keys}
      actions={
        state.over ? null : (
          <div style={{ display: 'flex', justifyContent: room.wide ? 'flex-start' : 'center' }}>
            <Button compact variant="secondary" label={text.pass} ariaLabel={text.passA11y} onClick={pass} disabled={off} testId="go-pass" />
          </div>
        )
      }
    />
  );
}
