import React, { CSSProperties, memo } from 'react';
import { alpha, defaultLabels, mix, PointPickModel, pointSize, SageLabels, SageTheme } from '@sagegames/react-headless';
import { gradientCss, useLand } from '../ui';

/**
 * A board of points joined by lines, shared by Tsoro Yematatu, Dara, Morabaraba and Fanorona.
 * Points are tappable buttons; the lines are drawn underneath in SVG.
 */

const POINT_CSS = `
.sg-pt { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
@media (hover: hover) and (pointer: fine) { .sg-pt:not(:disabled):hover > span { filter: brightness(1.15); } }
.sg-pt:focus-visible { outline: none; }
.sg-pt > span { transition: transform 160ms cubic-bezier(.2,.8,.3,1.2), opacity 160ms; }
`;

const PEARL = '#f7f6f8';

export interface PointBoardProps {
  /** Words for screen readers; the provider's labels. */
  labels?: SageLabels;
  testId: string;
  /** Where each point sits, from 0 to 1 across and down. */
  layout: ReadonlyArray<readonly [number, number]>;
  /** Lines drawn between points. */
  lines: ReadonlyArray<readonly [number, number]>;
  /** What is on each point: 1 yours, -1 the computer's, 0 empty. */
  cells: readonly number[];
  pick: PointPickModel;
  /** Points of the last moves, to tint. */
  last?: ReadonlyMap<number, 'you' | 'cpu'>;
  /** Points to ring, such as a winning line or a mill. */
  glow?: ReadonlySet<number>;
  /** Points whose piece is about to be taken. */
  doomed?: ReadonlySet<number>;
  /** A piece sliding from one point to another (a move being played back); `key` changes per step. */
  slide?: { from: number; to: number; key: number } | null;
  width: number;
  /** Height as a share of width. */
  aspect: number;
  accent: string;
  theme: SageTheme;
  disabled: boolean;
  /** A name for each point, for screen readers. */
  name: (point: number) => string;
  boardRef?: React.Ref<HTMLDivElement>;
  children?: React.ReactNode;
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
  last: 'you' | 'cpu' | null;
  glow: boolean;
  doomed: boolean;
  /** Where this point's piece slides in from, in pixels, while a move plays back. */
  slide: { dx: number; dy: number; key: number } | null;
  cursor: boolean;
  disabled: boolean;
  testId: string;
  onTap: (point: number) => void;
}

const Point = memo(function Point({ labels, point, label, cell, x, y, size, theme, source, picked, target, last, glow, doomed, slide, cursor, disabled, testId, onTap }: PointProps) {
  const c = theme.colors;
  const piece = Math.round(size * 0.74);
  const ring = picked ? c.primary : target && cell !== 0 ? c.danger : glow ? c.warning : doomed ? c.danger : source ? alpha(c.primary, 0.6) : 'transparent';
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
    boxShadow: cursor ? `inset 0 0 0 3px ${c.primary}` : 'none',
    display: 'grid',
    placeItems: 'center',
    cursor: !disabled && (source || target || picked) ? 'pointer' : 'default',
    // A sliding piece passes over the points between, so draw it above them.
    zIndex: slide ? 2 : undefined,
  };
  const pieceRef = useLand<HTMLSpanElement>(cell !== 0, { from: cell > 0 ? 'below' : 'above', slide });
  const who = cell === 0 ? labels.a11yEmpty : cell > 0 ? labels.a11yYourPiece : labels.a11yComputerPiece;
  return (
    <button
      type="button"
      className="sg-pt"
      data-testid={`${testId}-pt-${point}`}
      aria-label={`${label}, ${who}${target ? `, ${cell ? labels.a11yTakePiece : labels.a11yMoveHere}` : ''}`}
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
            background: cell > 0 ? gradientCss([c.primary, c.primaryAlt]) : PEARL,
            border: `2px solid ${alpha('#000000', cell > 0 ? 0.25 : 0.18)}`,
            boxShadow: `0 0 0 ${ring === 'transparent' ? 0 : 3}px ${ring}, 0 3px 0 ${alpha('#000000', 0.35)}`,
            transform: picked ? 'translateY(-3px) scale(1.06)' : 'none',
            opacity: doomed ? 0.55 : 1,
            transition: 'opacity 240ms',
          }}
        />
      ) : (
        <span
          aria-hidden
          style={{
            width: target ? Math.max(12, size * 0.34) : Math.max(8, size * 0.2),
            height: target ? Math.max(12, size * 0.34) : Math.max(8, size * 0.2),
            borderRadius: '50%',
            background: target ? alpha(c.primary, 0.8) : last ? mix(c.textMuted, last === 'cpu' ? c.text : c.primary, 0.5) : c.textMuted,
            boxShadow: target ? `0 0 0 4px ${alpha(c.primary, 0.25)}` : 'none',
          }}
        />
      )}
    </button>
  );
});

export function PointBoard({ labels = defaultLabels, testId, layout, lines, cells, pick, last, glow, doomed, slide, width, aspect, accent, theme, disabled, name, boardRef, children }: PointBoardProps) {
  const c = theme.colors;
  const height = Math.round(width * aspect);
  // Room around the edge so pieces on the outer points aren't clipped.
  const size = pointSize(layout, width, height);
  const pad = size / 2 + 4;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const px = (p: number) => pad + layout[p][0] * innerW;
  const py = (p: number) => pad + layout[p][1] * innerH;
  return (
    <div
      ref={boardRef}
      data-testid={`${testId}-board`}
      role="grid"
      style={{ position: 'relative', width, height, borderRadius: theme.radii.lg, background: mix(accent, c.surface, 0.86), userSelect: 'none', flex: 'none' }}
    >
      <style>{POINT_CSS}</style>
      <svg width={width} height={height} aria-hidden style={{ position: 'absolute', inset: 0 }}>
        {lines.map(([a, b], i) => (
          <line key={i} x1={px(a)} y1={py(a)} x2={px(b)} y2={py(b)} stroke={mix(accent, c.text, 0.35)} strokeWidth={3} strokeLinecap="round" />
        ))}
      </svg>
      {layout.map((_, p) => (
        <Point
          key={p}
          labels={labels}
          point={p}
          label={name(p)}
          cell={cells[p]}
          x={px(p)}
          y={py(p)}
          size={size}
          theme={theme}
          source={pick.path.length === 0 && pick.sources.has(p) && cells[p] !== 0}
          picked={pick.path[0] === p && pick.path.length > 0 && cells[p] !== 0}
          target={pick.targets.has(p) && !(pick.path.length === 0 && cells[p] !== 0)}
          last={last?.get(p) ?? null}
          glow={!!glow?.has(p)}
          doomed={!!doomed?.has(p)}
          slide={slide && slide.to === p ? { dx: px(slide.from) - px(p), dy: py(slide.from) - py(p), key: slide.key } : null}
          cursor={!disabled && pick.cursor === p}
          disabled={disabled}
          testId={testId}
          onTap={pick.tap}
        />
      ))}
      {children}
    </div>
  );
}
