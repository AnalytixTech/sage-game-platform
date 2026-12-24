import React, { CSSProperties, memo, useCallback, useMemo } from 'react';
import { ticTacToePlayerMoves, TicTacToeState } from '@sagegames/game-tic-tac-toe';
import {
  alpha,
  gameAccent,
  GameViewProps,
  mix,
  SageTheme,
  ticTacToeCellName,
  ticTacToeEvents,
  ticTacToeFrames,
  ticTacToeStatus,
  ticTacToeText,
  TTT_LAYOUT,
  useGameEvents,
  usePlayback,
  usePointPick,
  Skin,
  useSkin,
} from '@sagegames/react-headless';
import { Pulse, Stat, useLand, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { boardWidth, GridShell, levelName } from './ticTacToe/shell';

const TTT_ID = 'game_tic_tac_toe_001';
const BOARD_MAX = 420;

/** A cross or a ring, drawn in a 100 by 100 box. */
export function TicTacToeMark({ side, color, size }: { side: 1 | -1; color: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      {side === 1 ? (
        <path d="M24 24L76 76M76 24L24 76" stroke={color} strokeWidth={13} strokeLinecap="round" fill="none" />
      ) : (
        <circle cx={50} cy={50} r={28} stroke={color} strokeWidth={12} fill="none" />
      )}
    </svg>
  );
}

interface SquareProps {
  cell: number;
  value: number;
  size: number;
  skin: Skin | null;
  theme: SageTheme;
  accent: string;
  label: string;
  open: boolean;
  cursor: boolean;
  glow: boolean;
  last: boolean;
  disabled: boolean;
  onTap: (cell: number) => void;
}

const Square = memo(function Square({ cell, value, size, skin, theme, accent, label, open, cursor, glow, last, disabled, onTap }: SquareProps) {
  const c = theme.colors;
  const ref = useLand<HTMLSpanElement>(value !== 0, { from: value > 0 ? 'below' : 'above' });
  const style: CSSProperties = {
    width: size,
    height: size,
    padding: 0,
    border: 'none',
    borderRadius: theme.radii.md,
    background: glow ? alpha(c.warning, 0.28) : last ? (skin ? alpha('#ffffff', 0.07) : mix(accent, c.surface, 0.8)) : skin ? 'transparent' : c.surface,
    boxShadow: cursor ? `inset 0 0 0 3px ${c.focus}` : skin ? 'none' : `inset 0 0 0 1px ${alpha(c.text, 0.08)}`,
    display: 'grid',
    placeItems: 'center',
    cursor: open && !disabled ? 'pointer' : 'default',
    touchAction: 'manipulation',
  };
  return (
    <button type="button" data-testid={`ttt-cell-${cell}`} aria-label={label} tabIndex={-1} disabled={disabled || !open} onClick={() => onTap(cell)} style={style}>
      {value !== 0 ? (
        <span ref={ref} style={{ display: 'grid' }}>
          <Pulse active={glow}>
            {skin ? skin.draw('mark', size * 0.8, size * 0.8, { mine: value > 0 }) : <TicTacToeMark side={value as 1 | -1} color={value > 0 ? accent : mix(c.text, accent, 0.2)} size={Math.round(size * 0.78)} />}
          </Pulse>
        </span>
      ) : null}
    </button>
  );
});

export function TicTacToeView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<TicTacToeState>) {
  const motion = useMotion();
  // Your mark and the computer's reply, played back one after the other.
  const pb = usePlayback(real, ticTacToeFrames, motion.reduced);
  const state = pb.state;
  const text = ticTacToeText(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : ticTacToePlayerMoves(state).map((cell) => [cell])), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { cell: path[0] }), [dispatch]);
  const pick = usePointPick(moves, play, state.moves, TTT_LAYOUT);
  useGameEvents(state, ticTacToeEvents, 'move');
  useGameKeys((e) => pick.onKey(e.key), !paused && !ended);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, TTT_ID);
  const skin = useSkin(TTT_ID);
  const width = boardWidth(room);
  const gap = Math.max(6, Math.round(width * 0.025));
  const size = Math.floor((width - gap * 4) / 3);
  const disabled = off || pick.locked;
  const glow = new Set(state.line ?? []);
  const last = state.lastMoves[state.lastMoves.length - 1]?.cell;
  const status = pb.busy ? labels.computerMoving : ticTacToeStatus(state, labels);
  const who = (v: number) => (v === 0 ? labels.a11yEmpty : v > 0 ? text.a11yCross : text.a11yRing);
  const align = room.wide ? 'left' : 'center';

  const board = (
    <div
      ref={room.board}
      role="grid"
      aria-label={text.a11yBoard}
      data-testid="tic-tac-toe-board"
      style={{ display: 'grid', gridTemplateColumns: `repeat(3, ${size}px)`, gap, padding: gap, borderRadius: theme.radii.lg, background: skin ? 'none' : mix(accent, c.surface, 0.82), flex: 'none', position: 'relative', isolation: 'isolate' }}
    >
      {skin?.behind('board', size * 3 + gap * 4)}
      {state.board.map((v, cell) => (
        <Square
          key={cell}
          cell={cell}
          value={v}
          size={size}
          skin={skin}
          theme={theme}
          accent={accent}
          label={`${ticTacToeCellName(cell)}, ${who(v)}`}
          open={pick.sources.has(cell)}
          cursor={!disabled && pick.cursor === cell}
          glow={glow.has(cell)}
          last={cell === last}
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
          <Stat label={labels.you} value="✕" align={align} />
          <Stat label={labels.computer} value="◯" align={align} />
          <Stat label={text.level} value={levelName(labels, state.level)} align={align} />
        </>
      }
      status={status}
      statusKey={state.plies}
      board={board}
      hint={labels.boardKeysHint}
    />
  );
}
