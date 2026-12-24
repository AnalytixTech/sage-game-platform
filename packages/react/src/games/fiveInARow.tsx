import React, { CSSProperties, memo, useCallback, useMemo } from 'react';
import { FIAR_SIZE, fiveInARowPlayerMoves, FiveInARowState } from '@sagegames/game-five-in-a-row';
import {
  alpha,
  FIAR_LAYOUT,
  fiveInARowEvents,
  fiveInARowFrames,
  fiveInARowOrderedMoves,
  fiveInARowPointName,
  fiveInARowStatus,
  fiveInARowText,
  fiveInARowThreats,
  gameAccent,
  GameViewProps,
  mix,
  SageTheme,
  useGameEvents,
  usePlayback,
  usePointPick,
  useSkin,
} from '@sagegames/react-headless';
import { Pulse, Stat, useLand, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { boardWidth, GridShell, levelName } from './ticTacToe/shell';

const FIAR_ID = 'game_five_in_a_row_001';
const BOARD_MAX = 640;
const STARS = new Set([3, 7, 11].flatMap((r) => [3, 7, 11].map((c) => r * FIAR_SIZE + c)));

/** A stone: dark for you, light for the computer, with a soft shine. */
export function FiveInARowStone({ side, size, seed = 0 }: { side: 1 | -1; size: number; seed?: number }) {
  const skin = useSkin(FIAR_ID);
  if (skin) return skin.draw('piece', size, size, { mine: side === 1, seed: seed % 3 });
  return (
    <span
      aria-hidden
      style={{
        display: 'block',
        width: size,
        height: size,
        borderRadius: '50%',
        background: side === 1 ? 'radial-gradient(circle at 35% 30%, #5b6270, #15181d 70%)' : 'radial-gradient(circle at 35% 30%, #ffffff, #d9dbe0 75%)',
        boxShadow: `0 ${Math.max(1, size * 0.08)}px ${Math.max(2, size * 0.14)}px rgba(0,0,0,0.35)`,
      }}
    />
  );
}

interface PointProps {
  point: number;
  value: number;
  x: number;
  y: number;
  size: number;
  theme: SageTheme;
  label: string;
  open: boolean;
  cursor: boolean;
  glow: boolean;
  last: boolean;
  danger: boolean;
  disabled: boolean;
  onTap: (point: number) => void;
}

const Point = memo(function Point({ point, value, x, y, size, theme, label, open, cursor, glow, last, danger, disabled, onTap }: PointProps) {
  const c = theme.colors;
  const ref = useLand<HTMLSpanElement>(value !== 0, { from: value > 0 ? 'below' : 'above' });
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
    boxShadow: cursor ? `0 0 0 2px ${c.focus}` : danger ? `0 0 0 2px ${alpha(c.danger, 0.8)}` : 'none',
    display: 'grid',
    placeItems: 'center',
    cursor: open && !disabled ? 'pointer' : 'default',
    touchAction: 'manipulation',
  };
  const stone = Math.round(size * 0.9);
  return (
    <button type="button" className="sg-fiar-pt" data-testid={`fiar-pt-${point}`} aria-label={label} tabIndex={-1} disabled={disabled || !open} onClick={() => onTap(point)} style={style}>
      {value !== 0 ? (
        <span ref={ref} style={{ display: 'grid', placeItems: 'center', position: 'relative' }}>
          <Pulse active={glow}>
            <FiveInARowStone side={value as 1 | -1} size={stone} seed={point} />
          </Pulse>
          {last || glow ? (
            <span aria-hidden style={{ position: 'absolute', width: Math.max(4, stone * 0.28), height: Math.max(4, stone * 0.28), borderRadius: '50%', background: glow ? c.warning : value > 0 ? '#ffffff' : '#15181d', opacity: 0.85 }} />
          ) : null}
        </span>
      ) : null}
    </button>
  );
});

const HOVER_CSS = `@media (hover: hover) and (pointer: fine) { .sg-fiar-pt:not(:disabled):hover { background: rgba(0,0,0,0.12) !important; } }`;

export function FiveInARowView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<FiveInARowState>) {
  const motion = useMotion();
  const pb = usePlayback(real, fiveInARowFrames, motion.reduced);
  const state = pb.state;
  const text = fiveInARowText(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : fiveInARowOrderedMoves(state, fiveInARowPlayerMoves(state))), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { point: path[0] }), [dispatch]);
  const pick = usePointPick(moves, play, state.moves, FIAR_LAYOUT);
  useGameEvents(state, fiveInARowEvents, 'move');
  useGameKeys((e) => pick.onKey(e.key), !paused && !ended);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, FIAR_ID);
  const skin = useSkin(FIAR_ID);
  const width = boardWidth(room);
  const cell = width / FIAR_SIZE;
  const at = (i: number) => cell / 2 + i * cell;
  const disabled = off || pick.locked;
  const glow = new Set(state.line ?? []);
  const threats = useMemo(() => new Set(state.over ? [] : fiveInARowThreats(state)), [state]);
  const last = state.lastMoves[state.lastMoves.length - 1]?.point;
  const status = pb.busy ? labels.computerMoving : fiveInARowStatus(state, labels);
  const who = (v: number) => (v === 0 ? labels.a11yEmpty : v > 0 ? text.a11yDark : text.a11yLight);
  const align = room.wide ? 'left' : 'center';
  const wood = mix(accent, '#e9c98f', 0.72);
  const ink = alpha('#3b2a14', 0.75);

  const board = (
    <div ref={room.board} role="grid" aria-label={text.a11yBoard} data-testid="five-in-a-row-board" style={{ position: 'relative', width, height: width, borderRadius: theme.radii.md, background: skin ? 'none' : wood, flex: 'none', userSelect: 'none', isolation: 'isolate' }}>
      <style>{HOVER_CSS}</style>
      {skin?.behind('board', width, width, { n: FIAR_SIZE })}
      <svg width={width} height={width} aria-hidden style={{ position: 'absolute', inset: 0, display: skin ? 'none' : undefined }}>
        {Array.from({ length: FIAR_SIZE }, (_, i) => (
          <g key={i}>
            <line x1={at(0)} y1={at(i)} x2={at(FIAR_SIZE - 1)} y2={at(i)} stroke={ink} strokeWidth={1} />
            <line x1={at(i)} y1={at(0)} x2={at(i)} y2={at(FIAR_SIZE - 1)} stroke={ink} strokeWidth={1} />
          </g>
        ))}
        {[...STARS].map((p) => (
          <circle key={p} cx={at(p % FIAR_SIZE)} cy={at(Math.floor(p / FIAR_SIZE))} r={Math.max(2, cell * 0.1)} fill={ink} />
        ))}
      </svg>
      {state.board.map((v, p) => (
        <Point
          key={p}
          point={p}
          value={v}
          x={at(p % FIAR_SIZE)}
          y={at(Math.floor(p / FIAR_SIZE))}
          size={cell}
          theme={theme}
          label={`${fiveInARowPointName(p)}, ${who(v)}`}
          open={v === 0 && !disabled}
          cursor={!disabled && pick.cursor === p}
          glow={glow.has(p)}
          last={p === last}
          danger={threats.has(p)}
          disabled={disabled}
          onTap={pick.tap}
        />
      ))}
    </div>
  );

  return (
    <GridShell
      theme={theme}
      room={room}
      stats={
        <>
          <Stat label={text.stones} value={state.moves} align={align} />
          <Stat label={text.level} value={levelName(labels, state.level)} align={align} />
        </>
      }
      status={status}
      urgent={threats.size > 0}
      statusKey={threats.size > 0 ? state.plies : null}
      board={board}
      hint={labels.boardKeysHint}
    />
  );
}
