import React, { CSSProperties, memo, useCallback, useMemo } from 'react';
import { CC_COORDS, CC_ZONE, ccPlayerMoves, CHINESE_CHECKERS_GAME_ID, ChineseCheckersState } from '@sagegames/game-chinese-checkers';
import {
  alpha,
  CC_BOARD_ASPECT,
  ccLastPath,
  ccLayout,
  ccRuns,
  ccPointName,
  ccTapMoves,
  chineseCheckersEvents,
  chineseCheckersFrames,
  chineseCheckersHome,
  chineseCheckersStatus,
  chineseCheckersText,
  findEvent,
  gameAccent,
  GameViewProps,
  mix,
  SageLabels,
  SageTheme,
  useGameEvents,
  usePlayback,
  usePointPick,
  pointArt,
  useSkin,
} from '@sagegames/react-headless';
import { FloatUp, gradientCss, Stat, useLand, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { boardWidth, GridShell, levelName } from './ticTacToe/shell';

const BOARD_MAX = 640;
const PEARL = '#f7f6f8';

const POINT_CSS = `
.sg-cc-pt { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
@media (hover: hover) and (pointer: fine) { .sg-cc-pt:not(:disabled):hover > span { filter: brightness(1.15); } }
.sg-cc-pt:focus-visible { outline: none; }
.sg-cc-pt > span { transition: transform 160ms cubic-bezier(.2,.8,.3,1.2); }
`;

/** A triangle of the star, from its three corner points (q, r), pushed out a little from its centre. */
function cornersPx(corners: ReadonlyArray<readonly [number, number]>, unit: number, grow: number): string {
  const px = corners.map(([q, r]) => [(q + r / 2 + 7) * unit, ((r + 8) * (Math.sqrt(3) / 2) + 1) * unit]);
  const cx = (px[0][0] + px[1][0] + px[2][0]) / 3;
  const cy = (px[0][1] + px[1][1] + px[2][1]) / 3;
  return px.map(([x, y]) => `${cx + (x - cx) * grow},${cy + (y - cy) * grow}`).join(' ');
}

interface PointProps {
  labels: SageLabels;
  point: number;
  label: string;
  cell: number;
  x: number;
  y: number;
  size: number;
  theme: SageTheme;
  source: boolean;
  picked: boolean;
  target: boolean;
  cursor: boolean;
  disabled: boolean;
  slide: { dx: number; dy: number; key: number } | null;
  onTap: (point: number) => void;
}

const Point = memo(function Point({ labels, point, label, cell, x, y, size, theme, source, picked, target, cursor, disabled, slide, onTap }: PointProps) {
  const c = theme.colors;
  const piece = Math.round(size * 0.8);
  const skin = useSkin(CHINESE_CHECKERS_GAME_ID);
  const pieceRef = useLand<HTMLSpanElement>(cell !== 0, { from: cell > 0 ? 'below' : 'above', slide });
  const who = cell === 0 ? labels.a11yEmpty : cell > 0 ? labels.a11yYourPiece : labels.a11yComputerPiece;
  const ring = picked ? c.primary : source ? alpha(c.primary, 0.55) : 'transparent';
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
    boxShadow: cursor ? `inset 0 0 0 2px ${c.focus}` : 'none',
    display: 'grid',
    placeItems: 'center',
    cursor: !disabled && (source || target || picked) ? 'pointer' : 'default',
    zIndex: slide ? 2 : undefined,
  };
  return (
    <button
      type="button"
      className="sg-cc-pt"
      data-testid={`cc-pt-${point}`}
      aria-label={`${label}, ${who}${target ? `, ${labels.a11yMoveHere}` : ''}`}
      aria-pressed={picked || undefined}
      tabIndex={-1}
      disabled={disabled}
      onClick={() => onTap(point)}
      style={style}
    >
      {cell !== 0 ? (
        <span
          ref={pieceRef}
          aria-hidden
          style={{
            width: piece,
            height: piece,
            borderRadius: '50%',
            boxSizing: 'border-box',
            background: skin ? 'none' : cell > 0 ? gradientCss([c.primary, c.primaryAlt]) : PEARL,
            border: skin ? 'none' : `2px solid ${alpha('#000000', cell > 0 ? 0.25 : 0.2)}`,
            boxShadow: skin && ring === 'transparent' ? 'none' : `0 0 0 ${ring === 'transparent' ? 0 : 2}px ${ring}${skin ? '' : `, 0 2px 0 ${alpha('#000000', 0.35)}`}`,
            transform: picked ? 'translateY(-2px) scale(1.08)' : 'none',
          }}
        >
          {skin?.draw('piece', piece, piece, { mine: cell > 0 })}
        </span>
      ) : skin && !target ? null : (
        <span
          aria-hidden
          style={{
            width: target ? Math.max(9, size * 0.42) : Math.max(4, size * 0.24),
            height: target ? Math.max(9, size * 0.42) : Math.max(4, size * 0.24),
            borderRadius: '50%',
            background: target ? alpha(c.primary, 0.85) : alpha(c.text, 0.28),
            boxShadow: target ? `0 0 0 3px ${alpha(c.primary, 0.25)}` : 'none',
          }}
        />
      )}
    </button>
  );
});

export function ChineseCheckersView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<ChineseCheckersState>) {
  const motion = useMotion();
  const pb = usePlayback(real, chineseCheckersFrames, motion.reduced);
  const state = pb.state;
  const text = chineseCheckersText(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : ccTapMoves(ccPlayerMoves(state))), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { from: path[0], to: path[1] }), [dispatch]);
  const pick = usePointPick(moves, play, state.plies, ccLayout);
  const { events, seq } = useGameEvents(state, chineseCheckersEvents, 'move');
  useGameKeys((e) => pick.onKey(e.key), !paused && !ended);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, CHINESE_CHECKERS_GAME_ID);
  const skin = useSkin(CHINESE_CHECKERS_GAME_ID);
  const width = boardWidth(room, CC_BOARD_ASPECT);
  const height = Math.round(width * CC_BOARD_ASPECT);
  const unit = width / 14;
  const px = (p: number) => ccLayout[p][0] * width;
  const py = (p: number) => ccLayout[p][1] * height;
  const disabled = off || pick.locked;
  const home = chineseCheckersHome(state);
  const picked = pick.path.length > 0;
  const status = pb.busy ? labels.computerMoving : chineseCheckersStatus(state, labels, picked && pick.sources.size > 1);
  const align = room.wide ? 'left' : 'center';
  const cpuPath = pb.busy ? null : ccLastPath(state, 'cpu');
  const scored = findEvent(events, 'scored');
  const line = mix(accent, c.text, 0.4);

  const board = (
    <div ref={room.board} role="grid" aria-label={text.a11yBoard} data-testid="cc-board" style={{ position: 'relative', width, height, flex: 'none', userSelect: 'none', isolation: 'isolate' }}>
      {skin?.behind('board', width, height, { spots: pointArt([], CC_COORDS.length, px, py).spots })}
      <style>{POINT_CSS}</style>
      <svg width={width} height={height} aria-hidden style={{ position: 'absolute', inset: 0 }}>
        <g style={{ display: skin ? 'none' : undefined }}>
        <polygon
          points={cornersPx(
            [
              [8, -4],
              [-4, 8],
              [-4, -4],
            ],
            unit,
            1.1
          )}
          fill={mix(accent, c.surface, 0.84)}
          strokeLinejoin="round"
        />
        <polygon
          points={cornersPx(
            [
              [-8, 4],
              [4, -8],
              [4, 4],
            ],
            unit,
            1.1
          )}
          fill={mix(accent, c.surface, 0.84)}
          strokeLinejoin="round"
        />
        {/* Your goal at the top, dashed in your colour; your start at the bottom. */}
        <polygon
          points={cornersPx(
            [
              [1, -5],
              [4, -5],
              [4, -8],
            ],
            unit,
            1.45
          )}
          fill={alpha(c.primary, 0.12)}
          stroke={alpha(c.primary, 0.7)}
          strokeWidth={2}
          strokeDasharray="5 4"
          strokeLinejoin="round"
        />
        <polygon
          points={cornersPx(
            [
              [-4, 5],
              [-1, 5],
              [-4, 8],
            ],
            unit,
            1.45
          )}
          fill={alpha(c.text, 0.07)}
          strokeLinejoin="round"
        />
        {ccRuns.map(([a, b], i) => (
          <line key={i} x1={px(a)} y1={py(a)} x2={px(b)} y2={py(b)} stroke={alpha(line, 0.28)} strokeWidth={1} />
        ))}
        </g>
        {cpuPath ? (
          <polyline
            points={cpuPath.map((p) => `${px(p)},${py(p)}`).join(' ')}
            fill="none"
            stroke={alpha(c.text, 0.45)}
            strokeWidth={2}
            strokeDasharray="4 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
      </svg>
      {CC_COORDS.map((_, p) => {
        const cell = state.cells[p];
        const zone = CC_ZONE[p] === -1 ? `, ${text.a11yGoal}` : '';
        return (
          <Point
            key={p}
            labels={labels}
            point={p}
            label={`${ccPointName(labels, p)}${zone}`}
            cell={cell}
            x={px(p)}
            y={py(p)}
            size={unit}
            theme={theme}
            source={!picked && pick.sources.has(p) && cell > 0}
            picked={picked && pick.path[0] === p}
            target={picked && pick.targets.has(p)}
            cursor={!disabled && pick.cursor === p}
            disabled={disabled}
            slide={pb.slide && pb.slide.to === p ? { dx: px(pb.slide.from) - px(p), dy: py(pb.slide.from) - py(p), key: pb.slide.key } : null}
            onTap={pick.tap}
          />
        );
      })}
      <FloatUp trigger={scored ? seq : null} text={scored && scored.kind === 'scored' ? `+${scored.points}` : ''} color={c.success} style={{ top: '4%', right: '12%' }} />
    </div>
  );

  return (
    <GridShell
      theme={theme}
      room={room}
      stats={
        <>
          <Stat label={text.home} value={`${home.you}/10`} align={align} icon="star" />
          <Stat label={text.theirs} value={`${home.cpu}/10`} align={align} />
          <Stat label={text.level} value={levelName(labels, state.level)} align={align} />
        </>
      }
      status={status}
      statusKey={`${state.plies}-${picked}`}
      board={board}
      hint={text.keys}
    />
  );
}
