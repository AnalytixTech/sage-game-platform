import React, { CSSProperties, memo, useCallback, useMemo } from 'react';
import { hexCanSwap, hexPlayerMoves, HexState } from '@sagegames/game-hex';
import {
  alpha,
  GameViewProps,
  hexCellName,
  hexEvents,
  hexFrames,
  hexLayout,
  hexOrderedMoves,
  hexStatus,
  hexText,
  mix,
  SageTheme,
  useGameEvents,
  usePlayback,
  usePointPick,
  fmt,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Pulse, Stat, useLand, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { boardWidth, GridShell, levelName } from './ticTacToe/shell';

const HEX_GAME_ID = 'game_hex_001';
const BOARD_MAX = 640;
/** Your stones and edges, and the computer's. */
export const HEX_YOU = '#e4573d';
export const HEX_CPU = '#2d6cb5';
const HEX_SHAPE = 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)';
/** A pointy-top hexagon is this much taller than it is wide. */
const TALL = 2 / Math.sqrt(3);

/** A stone: warm for you, cool for the computer. */
export function HexStone({ side, size }: { side: 1 | -1; size: number }) {
  const skin = useSkin(HEX_GAME_ID);
  if (skin) return skin.draw('tile', size, size * TALL, { who: side === 1 ? 'you' : 'cpu' });
  const base = side === 1 ? HEX_YOU : HEX_CPU;
  return (
    <span
      aria-hidden
      style={{
        display: 'block',
        width: size,
        height: size,
        borderRadius: '50%',
        background: `radial-gradient(circle at 36% 30%, ${mix(base, '#ffffff', 0.35)}, ${base} 55%, ${mix(base, '#000000', 0.35)})`,
        boxShadow: `0 ${Math.max(1, size * 0.06)}px ${Math.max(2, size * 0.12)}px rgba(0,0,0,0.35)`,
      }}
    />
  );
}

interface CellProps {
  cell: number;
  value: number;
  x: number;
  y: number;
  w: number;
  theme: SageTheme;
  label: string;
  cursor: boolean;
  last: boolean;
  chain: boolean;
  disabled: boolean;
  tile: string;
  onTap: (cell: number) => void;
}

const Cell = memo(function Cell({ cell, value, x, y, w, theme, label, cursor, last, chain, disabled, tile, onTap }: CellProps) {
  const land = useLand<HTMLSpanElement>(value !== 0, { from: 'above' });
  const h = w * TALL;
  const skin = useSkin(HEX_GAME_ID);
  const style: CSSProperties = {
    position: 'absolute',
    left: x,
    top: y,
    width: w,
    height: h,
    padding: 0,
    border: 'none',
    clipPath: HEX_SHAPE,
    background: skin ? (cursor ? alpha(theme.colors.focus, 0.45) : 'transparent') : cursor ? theme.colors.focus : last ? mix(tile, '#ffffff', 0.3) : tile,
    display: 'grid',
    placeItems: 'center',
    cursor: value === 0 && !disabled ? 'pointer' : 'default',
    touchAction: 'manipulation',
  };
  const inner = Math.max(4, w - 4);
  if (skin) {
    // The button keeps the hexagon's shape for taps; the tile is drawn beside it, so its edge and its landing aren't cut off.
    return (
      <>
        <span aria-hidden style={{ position: 'absolute', left: x, top: y, width: w, height: h, pointerEvents: 'none' }}>
          {skin.behind('tile', w, h)}
          {value !== 0 ? (
            <span ref={land} style={{ display: 'block', position: 'relative' }}>
              <Pulse active={chain}>{skin.draw('tile', w, h, { who: value > 0 ? 'you' : 'cpu', glow: chain || last })}</Pulse>
            </span>
          ) : null}
        </span>
        <button type="button" className="sg-hex-cell" data-testid={`hex-cell-${cell}`} aria-label={label} tabIndex={-1} disabled={disabled || value !== 0} onClick={() => onTap(cell)} style={style} />
      </>
    );
  }
  return (
    <button type="button" className="sg-hex-cell" data-testid={`hex-cell-${cell}`} aria-label={label} tabIndex={-1} disabled={disabled || value !== 0} onClick={() => onTap(cell)} style={style}>
      <span aria-hidden style={{ position: 'absolute', inset: cursor ? 3 : 1.5, clipPath: HEX_SHAPE, background: value === 0 && cursor ? tile : 'transparent' }} />
      {value !== 0 ? (
        <span ref={land} style={{ display: 'grid', position: 'relative' }}>
          <Pulse active={chain}>
            <span style={{ display: 'grid', borderRadius: '50%', boxShadow: chain ? `0 0 0 3px ${alpha('#ffffff', 0.85)}` : 'none' }}>
              <HexStone side={value as 1 | -1} size={Math.round(inner * 0.72)} />
            </span>
          </Pulse>
        </span>
      ) : null}
    </button>
  );
});

const HOVER_CSS = `@media (hover: hover) and (pointer: fine) { .sg-hex-cell:not(:disabled):hover { filter: brightness(1.2); } }`;

export function HexView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<HexState>) {
  const motion = useMotion();
  // Your stone, then the computer's reply after a short pause.
  const pb = usePlayback(real, hexFrames, motion.reduced);
  const state = pb.state;
  const n = state.size;
  const text = hexText(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const layout = useMemo(() => hexLayout(n), [n]);
  const moves = useMemo(() => (off ? [] : hexOrderedMoves(state, hexPlayerMoves(state))), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { cell: path[0] }), [dispatch]);
  const pick = usePointPick(moves, play, state.plies, layout);
  const canSwap = !off && hexCanSwap(state);
  useGameEvents(state, hexEvents, 'move');
  useGameKeys((e) => {
    if ((e.key === 's' || e.key === 'S') && canSwap) {
      dispatch('SWAP', {});
      return true;
    }
    return pick.onKey(e.key);
  }, !paused && !ended);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const width = boardWidth(room);
  const skin = useSkin(HEX_GAME_ID);
  const pad = Math.max(10, Math.round(width * 0.035));
  // The slanted board is n + (n - 1) / 2 cells wide.
  const w = Math.max(14, Math.floor((width - pad * 2) / (n + (n - 1) / 2)));
  const h = w * TALL;
  const rowStep = h * 0.75;
  const boardW = Math.round(pad * 2 + w * (n + (n - 1) / 2));
  const boardH = Math.round(pad * 2 + rowStep * (n - 1) + h);
  const disabled = off || pick.locked;
  const last = state.lastMoves[state.lastMoves.length - 1]?.cell;
  const chain = useMemo(() => new Set(state.line ?? []), [state.line]);
  const status = pb.busy ? labels.computerMoving : hexStatus(state, labels);
  const align = room.wide ? 'left' : 'center';
  const tile = mix(theme.colors.surface, '#8a7a5c', 0.35);
  const at = (p: number) => {
    const r = Math.floor(p / n);
    const c = p % n;
    return { x: pad + (c + r / 2) * w, y: pad + r * rowStep };
  };
  // The four edges: yours top and bottom, the computer's left and right.
  const corner = (p: number) => {
    const { x, y } = at(p);
    return { x: x + w / 2, y: y + h / 2 };
  };
  const tl = corner(0);
  const tr = corner(n - 1);
  const bl = corner((n - 1) * n);
  const br = corner(n * n - 1);
  const edge = Math.max(4, Math.round(w * 0.22));
  const out = h * 0.62;
  const side = w * 0.62;
  const youStones = state.board.filter((v) => v === 1).length;

  const board = (
    <div
      ref={room.board}
      role="grid"
      aria-label={fmt(labels, text.a11yBoard, { cpu: labels.computer })}
      data-testid="hex-board"
      style={{ position: 'relative', width: boardW, height: boardH, flex: 'none', userSelect: 'none', isolation: 'isolate' }}
    >
      <style>{HOVER_CSS}</style>
      {skin?.behind('board', boardW, boardH, { n, cell: w, pad })}
      <svg aria-hidden width={boardW} height={boardH} style={{ position: 'absolute', inset: 0, display: skin ? 'none' : undefined }}>
        <g strokeWidth={edge} strokeLinecap="round" fill="none">
          <line x1={tl.x - w / 2} y1={tl.y - out} x2={tr.x + w / 2} y2={tr.y - out} stroke={HEX_YOU} />
          <line x1={bl.x - w / 2} y1={bl.y + out} x2={br.x + w / 2} y2={br.y + out} stroke={HEX_YOU} />
          <line x1={tl.x - side} y1={tl.y - h * 0.3} x2={bl.x - side} y2={bl.y + h * 0.3} stroke={HEX_CPU} />
          <line x1={tr.x + side} y1={tr.y - h * 0.3} x2={br.x + side} y2={br.y + h * 0.3} stroke={HEX_CPU} />
        </g>
      </svg>
      {state.board.map((v, cell) => {
        const { x, y } = at(cell);
        const who = v > 0 ? text.a11yYours : v < 0 ? fmt(labels, text.a11yTheirs, { cpu: labels.computer }) : labels.a11yEmpty;
        return (
          <Cell
            key={cell}
            cell={cell}
            value={v}
            x={x}
            y={y}
            w={w}
            theme={theme}
            label={`${hexCellName(n, cell)}, ${who}${chain.has(cell) ? `, ${text.a11yChain}` : ''}`}
            cursor={!disabled && pick.cursor === cell}
            last={cell === last}
            chain={chain.has(cell)}
            disabled={disabled}
            tile={tile}
            onTap={pick.tap}
          />
        );
      })}
    </div>
  );

  const actions = canSwap ? (
    <Button label={text.swap} variant="primary" compact onClick={() => dispatch('SWAP', {})} testId="hex-swap" ariaLabel={text.swapHint} />
  ) : null;

  return (
    <GridShell
      theme={theme}
      room={room}
      stats={
        <>
          <Stat label={labels.you} value={<HexStone side={1} size={18} />} align={align} />
          <Stat label={text.stones} value={youStones} align={align} />
          <Stat label={text.level} value={levelName(labels, state.level)} align={align} />
        </>
      }
      status={status}
      urgent={canSwap}
      statusKey={state.plies}
      board={board}
      actions={actions}
      hint={labels.boardKeysHint}
    />
  );
}
