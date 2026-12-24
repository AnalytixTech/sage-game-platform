import React, { CSSProperties, memo, useCallback, useMemo } from 'react';
import { xiangqiCaptured, xiangqiPlayerMoves, XiangqiState } from '@sagegames/game-xiangqi';
import {
  alpha,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  SageTheme,
  useGameEvents,
  usePlayback,
  usePointPick,
  XIANGQI_INK,
  xiangqiEvents,
  xiangqiFrames,
  xiangqiLayout,
  xiangqiLeadText,
  xiangqiPieceFace,
  xiangqiPointLabel,
  xiangqiStatus,
  xiangqiText,
  useSkin,
} from '@sagegames/react-headless';
import { row, Stat, useLand, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { boardWidth, GridShell, levelName } from './ticTacToe/shell';

const XIANGQI_ID = 'game_xiangqi_001';
const BOARD_MAX = 560;

/** A round xiangqi piece with its character. */
export function XiangqiPiece({ piece, size }: { piece: number; size: number }) {
  const skin = useSkin(XIANGQI_ID);
  if (skin) return skin.draw('piece', size, size, { face: xiangqiPieceFace(piece), red: piece > 0 });
  const ink = piece > 0 ? XIANGQI_INK.red : XIANGQI_INK.black;
  return (
    <span
      aria-hidden
      style={{
        display: 'grid',
        placeItems: 'center',
        width: size,
        height: size,
        borderRadius: '50%',
        background: `radial-gradient(circle at 38% 32%, #fffaf0, ${XIANGQI_INK.face} 70%)`,
        border: `${Math.max(1, size * 0.05)}px solid ${XIANGQI_INK.rim}`,
        boxShadow: `inset 0 0 0 ${Math.max(1, size * 0.06)}px ${XIANGQI_INK.face}, inset 0 0 0 ${Math.max(2, size * 0.09)}px ${alpha(ink, 0.7)}, 0 ${Math.max(1, size * 0.06)}px ${Math.max(2, size * 0.12)}px rgba(0,0,0,0.35)`,
        color: ink,
        fontSize: Math.round(size * 0.56),
        lineHeight: 1,
        fontWeight: 700,
        fontFamily: '"Noto Serif SC", "Songti SC", "SimSun", serif',
      }}
    >
      {xiangqiPieceFace(piece)}
    </span>
  );
}

interface PointProps {
  p: number;
  piece: number;
  x: number;
  y: number;
  size: number;
  theme: SageTheme;
  label: string;
  open: boolean;
  picked: boolean;
  target: boolean;
  last: boolean;
  check: boolean;
  cursor: boolean;
  disabled: boolean;
  slide: { dx: number; dy: number; key: number } | null;
  onTap: (p: number) => void;
}

const Point = memo(function Point({ p, piece, x, y, size, theme, label, open, picked, target, last, check, cursor, disabled, slide, onTap }: PointProps) {
  const c = theme.colors;
  const ref = useLand<HTMLSpanElement>(piece !== 0, { from: 'none', slide });
  const ring = cursor ? c.focus : picked ? c.focus : check ? c.danger : last ? alpha(c.warning, 0.9) : null;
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
    boxShadow: ring ? `0 0 0 ${cursor || picked || check ? 3 : 2}px ${ring}` : 'none',
    cursor: open && !disabled ? 'pointer' : 'default',
    touchAction: 'manipulation',
    zIndex: slide ? 2 : 1,
  };
  const disc = size * 0.9;
  return (
    <button type="button" className="sg-xq-pt" data-testid={`xq-pt-${p}`} aria-label={label} aria-pressed={picked || undefined} tabIndex={-1} disabled={disabled || !open} onClick={() => onTap(p)} style={style}>
      {piece ? (
        <span ref={ref} style={{ position: 'absolute', left: (size - disc) / 2, top: (size - disc) / 2 }}>
          <XiangqiPiece piece={piece} size={disc} />
        </span>
      ) : null}
      {target ? (
        piece ? (
          <span aria-hidden style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: `${Math.max(3, size * 0.09)}px solid ${alpha(c.danger, 0.6)}` }} />
        ) : (
          <span aria-hidden style={{ position: 'absolute', left: '50%', top: '50%', width: size * 0.3, height: size * 0.3, marginLeft: -size * 0.15, marginTop: -size * 0.15, borderRadius: '50%', background: alpha('#1c1a17', 0.4) }} />
        )
      ) : null}
    </button>
  );
});

const HOVER_CSS = `@media (hover: hover) and (pointer: fine) { .sg-xq-pt:not(:disabled):hover { background: rgba(0,0,0,0.12) !important; } }`;

function LostRow({ kinds, red, label, size }: { kinds: number[]; red: boolean; label: string; size: number }) {
  if (!kinds.length) return null;
  return (
    <div role="img" aria-label={label} style={row(2, { flexWrap: 'wrap', alignItems: 'center' })}>
      {kinds.map((k, i) => (
        <XiangqiPiece key={i} piece={red ? k : -k} size={size} />
      ))}
    </div>
  );
}

export function XiangqiView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<XiangqiState>) {
  const motion = useMotion();
  const pb = usePlayback(real, xiangqiFrames, motion.reduced);
  const state = pb.state;
  const text = xiangqiText(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : xiangqiPlayerMoves(state)), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { from: path[0], to: path[1] }), [dispatch]);
  const pick = usePointPick(moves, play, state.plies, xiangqiLayout(state.you));
  useGameEvents(state, xiangqiEvents, 'move');
  useGameKeys((e) => pick.onKey(e.key), !paused && !ended);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const accent = gameAccent(theme, XIANGQI_ID);
  const skin = useSkin(XIANGQI_ID);
  const width = boardWidth(room, 10 / 9);
  const cell = width / 9;
  const height = cell * 10;
  const disabled = off || pick.locked;
  const last = state.lastMoves[state.lastMoves.length - 1];
  const checkPt = state.check && !state.over ? state.board.indexOf(7 * state.side) : -1;
  const status = pb.busy ? labels.computerMoving : xiangqiStatus(state, labels);
  const align = room.wide ? 'left' : 'center';
  const wood = mix(accent, '#ecd3a0', 0.8);
  const ink = alpha('#4a3018', 0.8);
  const lost = xiangqiCaptured(state);
  const at = (i: number) => cell / 2 + i * cell;
  const pos = (p: number) => {
    const col = state.you === 1 ? p % 9 : 8 - (p % 9);
    const r = state.you === 1 ? Math.floor(p / 9) : 9 - Math.floor(p / 9);
    return { x: at(col), y: at(r) };
  };
  const lines: string[] = [];
  for (let r = 0; r < 10; r++) lines.push(`M${at(0)} ${at(r)}H${at(8)}`);
  for (let c = 0; c < 9; c++) lines.push(c === 0 || c === 8 ? `M${at(c)} ${at(0)}V${at(9)}` : `M${at(c)} ${at(0)}V${at(4)}M${at(c)} ${at(5)}V${at(9)}`);
  for (const top of [0, 7]) lines.push(`M${at(3)} ${at(top)}L${at(5)} ${at(top + 2)}M${at(5)} ${at(top)}L${at(3)} ${at(top + 2)}`);
  const waves = Array.from({ length: 4 }, (_, i) => `M${at(0.5 + i * 2)} ${at(4.5)}q${cell * 0.25} ${-cell * 0.18} ${cell * 0.5} 0t${cell * 0.5} 0`).join('');

  const board = (
    <div ref={room.board} role="grid" aria-label={text.a11yBoard} data-testid="xiangqi-board" style={{ position: 'relative', width, height, borderRadius: theme.radii.md, background: skin ? 'none' : wood, flex: 'none', userSelect: 'none', isolation: 'isolate' }}>
      <style>{HOVER_CSS}</style>
      {skin?.behind('board', width, height)}
      <svg width={width} height={height} aria-hidden style={{ position: 'absolute', inset: 0, display: skin ? 'none' : undefined }}>
        <path d={lines.join('')} stroke={ink} strokeWidth={1.2} fill="none" />
        <path d={waves} stroke={alpha('#4a3018', 0.35)} strokeWidth={1.5} fill="none" strokeLinecap="round" />
      </svg>
      {state.board.map((piece, p) => {
        const { x, y } = pos(p);
        const slide = last && last.to === p && piece ? { dx: pos(last.from).x - x, dy: pos(last.from).y - y, key: state.plies } : null;
        return (
          <Point
            key={p}
            p={p}
            piece={piece}
            x={x}
            y={y}
            size={cell}
            theme={theme}
            label={xiangqiPointLabel(text, labels, p, piece)}
            open={!disabled && (pick.path.length ? pick.targets.has(p) || pick.sources.has(p) : pick.sources.has(p))}
            picked={pick.path[0] === p}
            target={pick.targets.has(p) && pick.path.length > 0}
            last={!!last && (last.from === p || last.to === p)}
            check={p === checkPt}
            cursor={!disabled && pick.cursor === p}
            disabled={disabled}
            slide={slide}
            onTap={pick.tap}
          />
        );
      })}
    </div>
  );

  const lostSize = Math.max(16, Math.min(22, cell * 0.4));
  const theirs = state.you === 1 ? lost.black : lost.red;
  const mine = state.you === 1 ? lost.red : lost.black;
  const colourName = (red: boolean) => (red ? text.red : text.black);

  return (
    <GridShell
      theme={theme}
      room={room}
      stats={
        <>
          <Stat label={text.youPlay} value={colourName(state.you === 1)} align={align} />
          <Stat label={text.moves} value={state.moves} align={align} />
          <Stat label={text.lead} value={xiangqiLeadText(state, labels)} align={align} />
          <Stat label={text.level} value={levelName(labels, state.level)} align={align} />
        </>
      }
      status={status}
      urgent={state.check && !state.over}
      statusKey={state.check ? state.plies : state.over ? 'over' : null}
      board={board}
      hint={labels.boardKeysHint}
      actions={
        theirs.length || mine.length ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: room.wide ? 'flex-start' : 'center' }}>
            <LostRow kinds={theirs} red={state.you !== 1} label={fmt(labels, text.a11yLost, { colour: colourName(state.you !== 1) })} size={lostSize} />
            <LostRow kinds={mine} red={state.you === 1} label={fmt(labels, text.a11yLost, { colour: colourName(state.you === 1) })} size={lostSize} />
          </div>
        ) : null
      }
    />
  );
}
