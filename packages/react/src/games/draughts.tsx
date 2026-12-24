import React, { CSSProperties, memo } from 'react';
import type { DraughtsPiece, DraughtsState } from '@sagegames/game-draughts';
import {
  alpha,
  draughtsEvents,
  draughtsSquareName,
  draughtsStatus,
  findEvent,
  gameAccent,
  GameViewProps,
  mix,
  SageTheme,
  useDraughts,
  draughtsFrames,
  useGameEvents,
  useGraphics,
  usePlayback,
  defaultLabels,
  fmt,
  SageLabels,
} from '@sagegames/react-headless';
import { FloatUp, gradientCss, Pop, row, shadowCss, stack, Stat, typeStyle, useLand, useMotion } from '../ui';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';

const DRAUGHTS_ID = 'game_draughts_001';
const BOARD_MAX = 720;
/** Smallest square side, so pieces stay easy to tap on a 10x10 board. */
const MIN_SQUARE = 30;
const PEARL = '#f7f6f8';

/**
 * Square buttons: no double-tap zoom on phones, and the hover glow only on devices that really
 * hover (so it doesn't stick after a tap on a touch screen).
 */
const SQUARE_CSS = `
.sg-dr-sq { touch-action: manipulation; -webkit-tap-highlight-color: transparent; transition: filter 120ms; }
@media (hover: hover) and (pointer: fine) { .sg-dr-sq:not(:disabled):hover { filter: brightness(1.15); } }
.sg-dr-sq:focus-visible { outline: none; }
.sg-dr-piece { transition: transform 160ms cubic-bezier(.2,.8,.3,1.2); }
`;

interface SquareProps {
  labels?: SageLabels;
  sq: number;
  name: string;
  piece: DraughtsPiece;
  size: number;
  theme: SageTheme;
  dark: string;
  movable: boolean;
  selected: boolean;
  target: boolean;
  jumped: boolean;
  /** Where this square's piece slides in from, in pixels, while a move plays back. */
  slide?: { dx: number; dy: number; key: number } | null;
  last: 'you' | 'cpu' | null;
  cursor: boolean;
  disabled: boolean;
  onTap: (sq: number) => void;
}

/** One dark square and its piece. Memoised so a move only redraws the squares that changed. */
const Square = memo(function Square({ labels = defaultLabels, sq, name, piece, size, theme, dark, movable, selected, target, jumped, slide = null, last, cursor, disabled, onTap }: SquareProps) {
  const c = theme.colors;
  const mine = piece > 0;
  const king = piece === 2 || piece === -2;
  const pieceSize = Math.round(size * 0.78);
  const ring = selected ? c.primary : movable ? alpha(c.primary, 0.6) : 'transparent';
  const style: CSSProperties = {
    width: size,
    height: size,
    padding: 0,
    border: 'none',
    background: last ? mix(dark, last === 'cpu' ? c.text : c.primary, 0.3) : dark,
    boxShadow: cursor ? `inset 0 0 0 3px ${c.primary}` : 'none',
    display: 'grid',
    placeItems: 'center',
    cursor: !disabled && (movable || target || selected) ? 'pointer' : 'default',
    position: 'relative',
    // A sliding piece passes over the squares between, so draw it above them.
    zIndex: slide ? 2 : undefined,
  };
  const pieceRef = useLand<HTMLSpanElement>(piece !== 0, { from: mine ? 'below' : 'above', slide });
  const crownRef = useLand<HTMLSpanElement>(king);
  const who =
    piece === 0 ? labels.a11yEmpty : mine ? (king ? labels.a11yYourKing : labels.a11yYourPiece) : king ? labels.a11yComputerKing : labels.a11yComputerPiece;
  return (
    <button
      type="button"
      className="sg-dr-sq"
      data-testid={`draughts-sq-${sq}`}
      aria-label={`${name}, ${who}${target ? `, ${labels.a11yMoveHere}` : ''}`}
      aria-pressed={selected || undefined}
      tabIndex={-1}
      disabled={disabled}
      onClick={() => onTap(sq)}
      style={style}
    >
      {piece !== 0 && (
        <span
          ref={pieceRef}
          className="sg-dr-piece"
          aria-hidden
          style={{
            width: pieceSize,
            height: pieceSize,
            borderRadius: '50%',
            boxSizing: 'border-box',
            background: mine ? gradientCss([c.primary, c.primaryAlt]) : PEARL,
            border: `2px solid ${mine ? alpha('#000000', 0.25) : alpha('#000000', 0.18)}`,
            boxShadow: `0 0 0 ${selected || movable ? 3 : 0}px ${ring}, 0 3px 0 ${alpha('#000000', 0.35)}`,
            transform: selected ? 'translateY(-3px) scale(1.06)' : 'none',
            opacity: jumped ? 0.35 : 1,
            display: 'grid',
            placeItems: 'center',
            color: mine ? '#ffffff' : '#1f2937',
            fontSize: Math.round(pieceSize * 0.5),
            lineHeight: 1,
          }}
        >
          {king ? <span ref={crownRef}>♛</span> : null}
        </span>
      )}
      {target && piece === 0 && (
        <span aria-hidden style={{ width: Math.max(10, size * 0.3), height: Math.max(10, size * 0.3), borderRadius: '50%', background: alpha(c.primary, 0.75), boxShadow: `0 0 0 4px ${alpha(c.primary, 0.25)}` }} />
      )}
    </button>
  );
});

export function DraughtsView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<DraughtsState>) {
  const motion = useMotion();
  const graphics = useGraphics(DRAUGHTS_ID);
  const RichBoard = graphics?.art.Board;

  // Your move and the computer's reply, played back square by square.
  const pb = usePlayback(real, draughtsFrames, motion.reduced);
  const state = pb.state;
  const board = useDraughts(state, dispatch, { paused: paused || pb.busy, ended });
  const { events, seq } = useGameEvents(state, draughtsEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, DRAUGHTS_ID);

  // Keyboard: arrows move the cursor, Enter picks up and puts down, Esc drops the piece.
  useGameKeys((e) => board.onKey(e.key), !paused && !ended);

  const n = state.size;
  const frame = 6;
  // A square board that fits both across and down. Below BOARD_MIN of height, or below
  // MIN_SQUARE per square, the page scrolls instead, so squares never get too small to tap.
  const side = room.width ? Math.min(room.width, Math.max(BOARD_MIN, n * MIN_SQUARE + frame * 2, room.height)) : 0;
  const cell = side ? Math.max(24, Math.floor((side - frame * 2) / n)) : 0;
  const boardSide = cell * n + frame * 2;
  const light = mix(accent, c.surface, 0.82);
  const dark = mix(accent, c.surfaceAlt, 0.42);

  const youGain = findEvent(events, 'piecesCaptured');
  const crowned = findEvent(events, 'crowned');
  const status = pb.busy ? labels.computerMoving : draughtsStatus(state, board, labels);
  const disabled = paused || ended || board.locked || state.over || pb.busy;
  const lastSquares = new Map<number, 'you' | 'cpu'>();
  for (const m of [board.lastYou, board.lastCpu]) if (m) [m.from, ...m.path].forEach((sq) => lastSquares.set(sq, m.by));

  const wide = room.wide;
  const stats = (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={labels.you} value={state.captured[0]} align={wide ? 'left' : 'center'} icon="star" />
      <Stat label={labels.computer} value={state.captured[1]} align={wide ? 'left' : 'center'} />
      <Stat label={labels.moves} value={state.moves} align={wide ? 'left' : 'center'} />
    </div>
  );

  const squares: React.ReactNode[] = [];
  for (let sq = 0; sq < n * n; sq++) {
    const r = Math.floor(sq / n);
    const col = sq % n;
    if ((r + col) % 2 === 0) {
      squares.push(<div key={sq} aria-hidden style={{ width: cell, height: cell, background: light }} />);
      continue;
    }
    squares.push(
      <Square
        key={sq}
        labels={labels}
        sq={sq}
        name={draughtsSquareName(n, sq)}
        piece={state.board[sq]}
        size={cell}
        theme={theme}
        dark={dark}
        movable={board.selected === null && board.movable.has(sq)}
        selected={board.selected === sq}
        target={board.targets.has(sq)}
        jumped={board.jumped.has(sq) || pb.doomed.has(sq)}
        slide={
          pb.slide && pb.slide.to === sq
            ? { dx: ((pb.slide.from % n) - col) * cell, dy: (Math.floor(pb.slide.from / n) - r) * cell, key: pb.slide.key }
            : null
        }
        last={lastSquares.get(sq) ?? null}
        cursor={!disabled && board.cursor === sq}
        disabled={disabled}
        onTap={board.tap}
      />
    );
  }

  const boardEl = graphics && RichBoard ? (
    <div ref={room.board} style={{ position: 'relative', maxWidth: '100%' }}>
      <RichBoard state={state} model={board} playback={pb} look={graphics.look} animation={graphics.animation} motion={motion} theme={theme} labels={labels} width={room.width} height={Math.max(BOARD_MIN, room.height)} wide={room.wide} disabled={disabled} />
      <FloatUp trigger={youGain ? seq : null} text={youGain ? `+${youGain.pieces}` : ''} color={c.success} style={{ top: '8%', right: '10%' }} />
    </div>
  ) : (
    <div
      ref={room.board}
      data-testid="draughts-board"
      role="grid"
      aria-label={fmt(labels, labels.a11yBoardSize, { n })}
      style={{
        position: 'relative',
        width: boardSide,
        height: boardSide,
        boxSizing: 'border-box',
        padding: frame,
        borderRadius: theme.radii.lg,
        background: mix(accent, c.surface, 0.3),
        boxShadow: shadowCss(theme, 'md'),
        display: 'grid',
        gridTemplateColumns: `repeat(${n}, ${cell}px)`,
        gridAutoRows: `${cell}px`,
        overflow: 'hidden',
        userSelect: 'none',
      }}
    >
      {squares}
      <FloatUp trigger={youGain ? seq : null} text={youGain ? `+${youGain.pieces}` : ''} color={c.success} style={{ top: '8%', right: '10%' }} />
    </div>
  );

  const statusEl = status ? (
    <Pop trigger={crowned ? seq : null}>
      <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: board.mustCapture && board.selected === null ? c.warning : c.textMuted, textAlign: wide ? 'left' : 'center' }}>
        {crowned ? `${labels.crowned} ${status}` : status}
      </div>
    </Pop>
  ) : null;

  if (wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        <style>{SQUARE_CSS}</style>
        {boardEl}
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
      <style>{SQUARE_CSS}</style>
      {stats}
      {statusEl}
      {boardEl}
    </div>
  );
}
