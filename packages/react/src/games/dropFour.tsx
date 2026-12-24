import React, { CSSProperties, memo, useCallback, useEffect, useMemo, useState } from 'react';
import { DROP_COLS, DROP_ROWS, dropFourPlayerMoves, DropFourState } from '@sagegames/game-drop-four';
import {
  alpha,
  DROP_LAYOUT,
  dropFourCellName,
  dropFourEvents,
  dropFourFrames,
  dropFourFree,
  dropFourStatus,
  dropFourText,
  dropFourThreats,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  SageTheme,
  useGameEvents,
  usePlayback,
  usePointPick,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Pulse, Stat, useLand, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { boardWidth, GridShell, levelName } from './ticTacToe/shell';

const DROP_ID = 'game_drop_four_001';
const BOARD_MAX = 560;
/** Your discs and the computer's. */
export const DROP_YOU = '#ff7a59';
export const DROP_CPU = '#27303f';

/** A disc, with a rim so it reads on any frame colour. */
export function DropFourDisc({ side, size }: { side: 1 | -1; size: number }) {
  const skin = useSkin(DROP_ID);
  if (skin) return skin.draw('piece', size, size, { mine: side === 1 });
  const base = side === 1 ? DROP_YOU : DROP_CPU;
  return (
    <span
      aria-hidden
      style={{
        display: 'block',
        width: size,
        height: size,
        borderRadius: '50%',
        background: `radial-gradient(circle at 38% 32%, ${mix(base, '#ffffff', 0.7)}, ${base} 62%)`,
        boxShadow: `inset 0 0 0 ${Math.max(2, size * 0.09)}px ${alpha('#000000', side === 1 ? 0.14 : 0.3)}`,
      }}
    />
  );
}

interface CellProps {
  value: number;
  size: number;
  hole: string;
  glow: boolean;
  /** Where the disc slides in from (px above), and a key that changes once per arrival. */
  fall: { dy: number; key: number } | null;
}

const Cell = memo(function Cell({ value, size, hole, glow, fall }: CellProps) {
  const ref = useLand<HTMLSpanElement>(value !== 0, { from: 'above', slide: fall ? { dx: 0, dy: -fall.dy, key: fall.key, drop: true } : null });
  const disc = Math.round(size * 0.82);
  const skin = useSkin(DROP_ID);
  return (
    <span aria-hidden style={{ width: size, height: size, display: 'grid', placeItems: 'center' }}>
      <span style={{ width: disc, height: disc, borderRadius: '50%', background: skin ? 'none' : hole, display: 'grid', placeItems: 'center', boxShadow: skin ? 'none' : `inset 0 2px 3px ${alpha('#000000', 0.25)}`, position: 'relative' }}>
        {skin ? <span style={{ position: 'absolute', inset: 0 }}>{skin.draw('hole', disc)}</span> : null}
        {value !== 0 ? (
          <span ref={ref} style={{ display: 'grid', placeItems: 'center', position: 'relative' }}>
            <Pulse active={glow}>
              <DropFourDisc side={value as 1 | -1} size={disc} />
            </Pulse>
          </span>
        ) : null}
      </span>
    </span>
  );
});

interface ColumnProps {
  col: number;
  state: DropFourState;
  size: number;
  theme: SageTheme;
  label: string;
  open: boolean;
  cursor: boolean;
  danger: boolean;
  popping: boolean;
  disabled: boolean;
  hole: string;
  glow: ReadonlySet<number>;
  onTap: (col: number) => void;
}

function Column({ col, state, size, theme, label, open, cursor, danger, popping, disabled, hole, glow, onTap }: ColumnProps) {
  const c = theme.colors;
  const last = state.lastMoves[state.lastMoves.length - 1];
  const style: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    padding: 0,
    border: 'none',
    borderRadius: theme.radii.md,
    background: 'transparent',
    boxShadow: cursor ? `inset 0 0 0 3px ${c.focus}` : danger ? `inset 0 0 0 2px ${alpha(c.danger, 0.85)}` : popping && open ? `inset 0 0 0 2px ${alpha(c.warning, 0.85)}` : 'none',
    cursor: open && !disabled ? 'pointer' : 'default',
    touchAction: 'manipulation',
  };
  return (
    <button type="button" className="sg-drop-col" data-testid={`drop-col-${col}`} aria-label={label} tabIndex={-1} disabled={disabled || !open} onClick={() => onTap(col)} style={style}>
      {Array.from({ length: DROP_ROWS }, (_, row) => {
        const cell = row * DROP_COLS + col;
        const value = state.board[cell];
        let fall: CellProps['fall'] = null;
        if (last && last.col === col && value !== 0) {
          if (!last.pop && last.row === row) fall = { dy: (row + 1) * size, key: state.plies };
          else if (last.pop && row > 0) fall = { dy: size, key: state.plies };
        }
        return <Cell key={row} value={value} size={size} hole={hole} glow={glow.has(cell)} fall={fall} />;
      })}
    </button>
  );
}

const HOVER_CSS = `@media (hover: hover) and (pointer: fine) { .sg-drop-col:not(:disabled):hover { background: rgba(255,255,255,0.14) !important; } }`;

export function DropFourView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<DropFourState>) {
  const motion = useMotion();
  // Your disc and the computer's reply, played back one after the other.
  const pb = usePlayback(real, dropFourFrames, motion.reduced);
  const state = pb.state;
  const text = dropFourText(labels);
  const [popping, setPopping] = useState(false);
  const off = !!paused || !!ended || state.over || pb.busy;
  const all = useMemo(() => (off ? [] : dropFourPlayerMoves(state)), [state, off]);
  const canPop = all.some((m) => m.pop);
  useEffect(() => {
    if (!canPop && popping) setPopping(false);
  }, [canPop, popping]);
  const moves = useMemo(() => all.filter((m) => !!m.pop === popping).map((m) => [m.col]), [all, popping]);
  const play = useCallback(
    (path: number[]) => {
      dispatch('MOVE', popping ? { col: path[0], pop: true } : { col: path[0] });
      setPopping(false);
    },
    [dispatch, popping]
  );
  const pick = usePointPick(moves, play, state.moves, DROP_LAYOUT);
  useGameEvents(state, dropFourEvents, 'move');
  useGameKeys((e) => {
    if ((e.key === 'p' || e.key === 'P') && canPop) {
      setPopping((p) => !p);
      return true;
    }
    return pick.onKey(e.key);
  }, !paused && !ended);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, DROP_ID);
  const skin = useSkin(DROP_ID);
  const width = boardWidth(room, DROP_ROWS / DROP_COLS);
  const pad = Math.max(4, Math.round(width * 0.02));
  const size = Math.floor((width - pad * 2) / DROP_COLS);
  const disabled = off || pick.locked;
  const glow = useMemo(() => new Set(state.line ?? []), [state.line]);
  const threats = useMemo(() => new Set(state.over ? [] : dropFourThreats(state)), [state]);
  const open = useMemo(() => new Set(moves.map((m) => m[0])), [moves]);
  const status = pb.busy ? labels.computerMoving : dropFourStatus(state, labels, popping);
  const align = room.wide ? 'left' : 'center';
  const frame = mix(accent, '#0b1220', 0.25);
  const hole = mix(c.surface, frame, 0.25);

  const board = (
    <div
      ref={room.board}
      role="grid"
      aria-label={text.a11yBoard}
      data-testid="drop-four-board"
      style={{ display: 'grid', gridTemplateColumns: `repeat(${DROP_COLS}, ${size}px)`, padding: pad, borderRadius: theme.radii.lg, background: skin ? 'none' : frame, flex: 'none', userSelect: 'none', position: 'relative', isolation: 'isolate' }}
    >
      {skin?.behind('board', size * DROP_COLS + pad * 2, size * DROP_ROWS + pad * 2)}
      <style>{HOVER_CSS}</style>
      {Array.from({ length: DROP_COLS }, (_, col) => {
        const free = dropFourFree(state, col);
        const discs = state.board
          .map((v, cell) => ({ v, cell }))
          .filter(({ v, cell }) => v !== 0 && cell % DROP_COLS === col)
          .map(({ v, cell }) => fmt(labels, text.a11yCell, { ...dropFourCellName(cell), who: v > 0 ? text.a11yYours : fmt(labels, text.a11yTheirs, { cpu: labels.computer }) }))
          .reverse();
        const head = popping ? fmt(labels, text.a11yColumnPop, { col: col + 1 }) : fmt(labels, text.a11yColumn, { col: col + 1, n: free });
        return (
          <Column
            key={col}
            col={col}
            state={state}
            size={size}
            theme={theme}
            label={[head, ...discs].join('; ')}
            open={open.has(col)}
            cursor={!disabled && pick.cursor === col}
            danger={!popping && threats.has(col)}
            popping={popping}
            disabled={disabled}
            hole={hole}
            glow={glow}
            onTap={pick.tap}
          />
        );
      })}
    </div>
  );

  const actions = state.popOut ? (
    <Button
      label={popping ? text.dropInstead : text.popOut}
      variant={popping ? 'primary' : 'secondary'}
      compact
      disabled={disabled || !canPop}
      onClick={() => setPopping((p) => !p)}
      testId="drop-four-pop"
      ariaLabel={popping ? text.dropInstead : text.popOut}
    />
  ) : null;

  return (
    <GridShell
      theme={theme}
      room={room}
      stats={
        <>
          <Stat label={labels.you} value={<DropFourDisc side={1} size={18} />} align={align} />
          <Stat label={text.discs} value={state.moves} align={align} />
          <Stat label={text.level} value={levelName(labels, state.level)} align={align} />
        </>
      }
      status={status}
      urgent={threats.size > 0 && !popping}
      statusKey={threats.size > 0 ? state.plies : popping}
      board={board}
      actions={actions}
      hint={labels.boardKeysHint}
    />
  );
}
