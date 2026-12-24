import React, { CSSProperties, memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { REVERSI_SIZE, reversiPlayerMoves, ReversiState } from '@sagegames/game-reversi';
import {
  alpha,
  gameAccent,
  GameViewProps,
  mix,
  REVERSI_LAYOUT,
  reversiCellName,
  reversiDiscs,
  reversiEvents,
  reversiFrames,
  reversiOrderedMoves,
  reversiStatus,
  reversiText,
  SageTheme,
  useGameEvents,
  usePlayback,
  usePointPick,
  useSkin,
} from '@sagegames/react-headless';
import { Pulse, Stat, useLand, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { boardWidth, GridShell, levelName } from './ticTacToe/shell';

const REVERSI_ID = 'game_reversi_001';
const BOARD_MAX = 560;

/** A disc: dark for you, light for the computer. */
export function ReversiDisc({ side, size }: { side: 1 | -1; size: number }) {
  const skin = useSkin(REVERSI_ID);
  if (skin) return skin.draw('piece', size, size, { mine: side === 1 });
  return (
    <span
      aria-hidden
      style={{
        display: 'block',
        width: size,
        height: size,
        borderRadius: '50%',
        background: side === 1 ? 'radial-gradient(circle at 36% 30%, #5a5868, #15141b 72%)' : 'radial-gradient(circle at 36% 30%, #ffffff, #e6e1d6 75%)',
        boxShadow: `0 ${Math.max(1, size * 0.07)}px ${Math.max(2, size * 0.12)}px rgba(0,0,0,0.4)`,
      }}
    />
  );
}

/** Turns the disc edge-on and back when its colour changes (skipped with reduced motion). */
function useTurnOver<T extends HTMLElement>(value: number): React.RefObject<T | null> {
  const motion = useMotion();
  const ref = useRef<T>(null);
  const was = useRef(value);
  useEffect(() => {
    const turned = was.current !== 0 && value !== 0 && was.current !== value;
    was.current = value;
    if (!turned || motion.reduced) return;
    ref.current?.animate?.([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0.05)', offset: 0.5 }, { transform: 'scaleX(1)' }], { duration: Math.max(1, motion.ms('base')), easing: 'ease-in-out' });
  }, [value, motion]);
  return ref;
}

interface SquareProps {
  cell: number;
  value: number;
  size: number;
  theme: SageTheme;
  label: string;
  open: boolean;
  cursor: boolean;
  last: boolean;
  doomed: boolean;
  disabled: boolean;
  felt: string;
  onTap: (cell: number) => void;
}

const Square = memo(function Square({ cell, value, size, theme, label, open, cursor, last, doomed, disabled, felt, onTap }: SquareProps) {
  const c = theme.colors;
  const land = useLand<HTMLSpanElement>(value !== 0, { from: value > 0 ? 'below' : 'above' });
  const turn = useTurnOver<HTMLSpanElement>(value);
  const skin = useSkin(REVERSI_ID);
  const style: CSSProperties = {
    width: size,
    height: size,
    padding: 0,
    border: 'none',
    borderRadius: 2,
    background: last ? (skin ? alpha('#ffffff', 0.16) : mix(felt, '#ffffff', 0.14)) : skin ? 'transparent' : felt,
    boxShadow: cursor ? `inset 0 0 0 3px ${c.focus}` : 'none',
    display: 'grid',
    placeItems: 'center',
    cursor: open && !disabled ? 'pointer' : 'default',
    touchAction: 'manipulation',
  };
  const disc = Math.round(size * 0.8);
  return (
    <button type="button" className="sg-rev-sq" data-testid={`rev-sq-${cell}`} aria-label={label} tabIndex={-1} disabled={disabled || !open} onClick={() => onTap(cell)} style={style}>
      {value !== 0 ? (
        <span ref={land} style={{ display: 'grid' }}>
          <span ref={turn} style={{ display: 'grid' }}>
            <Pulse active={doomed}>
              <span style={{ display: 'grid', borderRadius: '50%', boxShadow: doomed ? `0 0 0 3px ${alpha(c.warning, 0.9)}` : 'none' }}>
                <ReversiDisc side={value as 1 | -1} size={disc} />
              </span>
            </Pulse>
          </span>
        </span>
      ) : open ? (
        <span aria-hidden style={{ width: Math.max(6, size * 0.2), height: Math.max(6, size * 0.2), borderRadius: '50%', background: alpha('#000000', 0.28) }} />
      ) : null}
    </button>
  );
});

const HOVER_CSS = `@media (hover: hover) and (pointer: fine) { .sg-rev-sq:not(:disabled):hover { filter: brightness(1.15); } }`;

export function ReversiView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<ReversiState>) {
  const motion = useMotion();
  // Your disc, the discs it turns, then the computer's reply, one after the other.
  const pb = usePlayback(real, reversiFrames, motion.reduced);
  const state = pb.state;
  const text = reversiText(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : reversiOrderedMoves(state, reversiPlayerMoves(state))), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { cell: path[0] }), [dispatch]);
  const pick = usePointPick(moves, play, state.moves, REVERSI_LAYOUT);
  useGameEvents(state, reversiEvents, 'move');
  useGameKeys((e) => pick.onKey(e.key), !paused && !ended);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const accent = gameAccent(theme, REVERSI_ID);
  const skin = useSkin(REVERSI_ID);
  const width = boardWidth(room);
  const gap = Math.max(1, Math.round(width / 260));
  const pad = Math.max(4, Math.round(width * 0.025));
  const size = Math.floor((width - pad * 2 - gap * (REVERSI_SIZE - 1)) / REVERSI_SIZE);
  const disabled = off || pick.locked;
  const last = [...state.lastMoves].reverse().find((m) => m.cell >= 0)?.cell;
  const [mine, theirs] = reversiDiscs(state);
  const status = pb.busy ? labels.computerMoving : reversiStatus(state, labels);
  const who = (v: number, open: boolean) => (v > 0 ? text.a11yDark : v < 0 ? text.a11yLight : open ? text.a11yCanPlay : labels.a11yEmpty);
  const align = room.wide ? 'left' : 'center';
  const felt = mix(accent, '#14231c', 0.55);

  const board = (
    <div
      ref={room.board}
      role="grid"
      aria-label={text.a11yBoard}
      data-testid="reversi-board"
      style={{ display: 'grid', gridTemplateColumns: `repeat(${REVERSI_SIZE}, ${size}px)`, gap, padding: pad, borderRadius: theme.radii.lg, background: skin ? 'none' : mix(felt, '#000000', 0.45), flex: 'none', userSelect: 'none', position: 'relative', isolation: 'isolate' }}
    >
      {skin?.behind('board', size * REVERSI_SIZE + gap * (REVERSI_SIZE - 1) + pad * 2, undefined, { pad })}
      <style>{HOVER_CSS}</style>
      {state.board.map((v, cell) => {
        const open = pick.sources.has(cell);
        return (
          <Square
            key={cell}
            cell={cell}
            value={v}
            size={size}
            theme={theme}
            label={`${reversiCellName(cell)}, ${who(v, open && !disabled)}`}
            open={open}
            cursor={!disabled && pick.cursor === cell}
            last={cell === last}
            doomed={pb.doomed.has(cell)}
            disabled={disabled}
            felt={felt}
            onTap={pick.tap}
          />
        );
      })}
    </div>
  );

  return (
    <GridShell
      theme={theme}
      room={room}
      stats={
        <>
          <Stat label={labels.you} value={mine} align={align} />
          <Stat label={labels.computer} value={theirs} align={align} />
          <Stat label={text.level} value={levelName(labels, state.level)} align={align} />
        </>
      }
      status={status}
      urgent={state.lastMoves.slice(-2).some((m) => m.cell < 0)}
      statusKey={state.turns}
      board={board}
      hint={labels.boardKeysHint}
    />
  );
}
