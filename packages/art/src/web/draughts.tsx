import React, { memo, useEffect, useMemo, useRef } from 'react';
import type { DraughtsPiece } from '@sagegames/game-draughts';
import { alpha, DraughtsBoardProps, draughtsSquareName, fmt, ResolvedLook } from '@sagegames/react-headless';
import { DRAUGHTS_FOOT, draughtsBoard, draughtsLayout, draughtsPiece, draughtsTray } from '../designs/draughts';
import { Art, PAINT } from './Art';

const CSS = `
.sga-sq { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
.sga-sq:focus-visible { outline: none; }
.sga-lift { transition: transform 180ms cubic-bezier(.2,.8,.3,1.2); display: block; }
@keyframes sga-ring { from { transform: scale(.94); opacity: .9 } to { transform: scale(1.4); opacity: 0 } }
`;

interface Slide {
  dx: number;
  dy: number;
  key: number;
}

/** A piece that slides in from where it was, lifting on the way (a jump lifts higher). */
function useSlide(slide: Slide | null, ms: number, lift: number) {
  const ref = useRef<HTMLSpanElement>(null);
  const done = useRef<number | null>(null);
  const key = slide?.key ?? null;
  useEffect(() => {
    if (!slide || slide.key === done.current) return;
    done.current = slide.key;
    if (ms <= 0) return;
    const far = Math.max(Math.abs(slide.dx), Math.abs(slide.dy));
    ref.current?.animate?.(
      [
        { transform: `translate(${slide.dx}px, ${slide.dy}px) scale(1)` },
        { transform: `translate(${slide.dx * 0.5}px, ${slide.dy * 0.5 - far * 0.2 * lift}px) scale(${1 + 0.2 * lift})`, offset: 0.5 },
        { transform: 'translate(0, 0) scale(1)' },
      ],
      { duration: ms, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'backwards' }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return ref;
}

interface SquareProps {
  sq: number;
  x: number;
  y: number;
  cell: number;
  piece: DraughtsPiece;
  label: string;
  look: ResolvedLook;
  ready: boolean;
  selected: boolean;
  target: boolean;
  jumped: boolean;
  last: boolean;
  cursor: boolean;
  disabled: boolean;
  pulse: boolean;
  slide: Slide | null;
  ms: number;
  lift: number;
  onTap: (sq: number) => void;
}

const same = (a: SquareProps, b: SquareProps) =>
  (Object.keys(a) as (keyof SquareProps)[]).every((k) => (k === 'slide' ? a.slide?.key === b.slide?.key : a[k] === b[k]));

/** One dark square and its piece. Memoised so a move only redraws the squares that changed. */
const Square = memo(function Square({ sq, x, y, cell, piece, label, look, ready, selected, target, jumped, last, cursor, disabled, pulse, slide, ms, lift, onTap }: SquareProps) {
  const glow = look.colors.highlight.base;
  const ref = useSlide(slide, ms, lift);
  const art = useMemo(() => (piece ? draughtsPiece(piece > 0, Math.abs(piece) === 2, cell, look) : null), [piece, cell, look]);
  return (
    <button
      type="button"
      className="sga-sq"
      data-testid={`draughts-sq-${sq}`}
      aria-label={label}
      aria-pressed={selected || undefined}
      tabIndex={-1}
      disabled={disabled}
      onClick={() => onTap(sq)}
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: cell,
        height: cell,
        padding: 0,
        border: 0,
        background: last ? alpha(glow, 0.24) : 'none',
        boxShadow: cursor ? `inset 0 0 0 3px ${glow}` : 'none',
        cursor: !disabled && (ready || target || selected) ? 'pointer' : 'default',
        zIndex: slide ? 5 : selected ? 4 : undefined,
      }}
    >
      {(ready || selected) && (
        <>
          <span aria-hidden style={{ position: 'absolute', inset: cell * 0.04, borderRadius: '50%', boxShadow: `0 0 0 ${selected ? 3 : 2}px ${glow}, 0 0 12px 3px ${alpha(glow, selected ? 0.75 : 0.4)}` }} />
          {selected && pulse && <span aria-hidden style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: `2px solid ${glow}`, animation: 'sga-ring 1.4s ease-out infinite' }} />}
        </>
      )}
      {art && (
        <span ref={ref} aria-hidden style={{ position: 'absolute', inset: 0, opacity: jumped ? 0.45 : 1, transition: 'opacity 200ms' }}>
          <span className="sga-lift" style={{ transform: selected ? `translateY(${-cell * 0.14}px) scale(1.1)` : 'none' }}>
            <Art d={art} />
          </span>
        </span>
      )}
      {target && !piece && <span aria-hidden style={{ position: 'absolute', left: '33%', top: '33%', width: '34%', height: '34%', borderRadius: '50%', background: glow, boxShadow: `0 0 0 4px ${alpha(glow, 0.3)}, 0 0 10px ${alpha(glow, 0.6)}` }} />}
    </button>
  );
}, same);

/** A taken piece dropping into its tray from the square it stood on. */
function Taken({ mine, size, x, y, look, from, ms, lift }: { mine: boolean; size: number; x: number; y: number; look: ResolvedLook; from: Slide | null; ms: number; lift: number }) {
  const ref = useSlide(from, ms, lift);
  return (
    <span ref={ref} style={{ position: 'absolute', left: x, top: y, zIndex: from ? 6 : undefined }}>
      <Art d={draughtsPiece(mine, false, size, look)} />
    </span>
  );
}

export function DraughtsBoard({ state, model, playback, look, animation, motion, labels, width, height, wide, disabled }: DraughtsBoardProps) {
  const n = state.size;
  const l = useMemo(() => draughtsLayout(n, width, height, look.show.trays && !wide), [n, width, height, look, wide]);
  const wood = useMemo(() => draughtsBoard(n, l, look, PAINT), [n, l, look]);
  const tray = useMemo(() => draughtsTray(l.side, l.tray, look), [l, look]);
  // The squares the last taken pieces stood on, so they can fall from there into the tray.
  const doomed = useRef<number[]>([]);
  if (playback.doomed.size) doomed.current = [...playback.doomed];
  if (!width) return <div style={{ height: 240 }} />;

  const lift = animation === 'full' ? 1 : 0;
  const ms = motion.reduced ? 0 : motion.ms('slow');
  const last = new Set<number>();
  if (look.show.lastMove) for (const m of [model.lastYou, model.lastCpu]) if (m) [m.from, ...m.path].forEach((sq) => last.add(sq));
  const top = l.tray ? l.tray + 10 : 0;
  const at = (sq: number) => ({ x: l.frame + (sq % n) * l.cell, y: top + l.frame + Math.floor(sq / n) * l.cell });

  const taken = (by: 0 | 1) => {
    const count = state.captured[by];
    const size = l.tray - 6;
    const step = Math.min(size + 2, (l.side - size - 16) / Math.max(1, count - 1));
    const y = by === 1 ? 2 : top + l.side + DRAUGHTS_FOOT - 4;
    return (
      <div key={by} role="img" aria-label={`${by ? labels.computer : labels.you}: ${count}`} data-testid={`draughts-tray-${by}`} style={{ position: 'absolute', left: 0, top: y, width: l.side, height: l.tray }}>
        <Art d={tray} />
        {Array.from({ length: count }, (_, i) => {
          const x = 8 + i * step;
          const sq = i === count - 1 && playback.busy && playback.by === (by ? 'cpu' : 'you') ? doomed.current[doomed.current.length - 1] : undefined;
          const from = sq === undefined ? null : { dx: at(sq).x - x, dy: at(sq).y - y - 2, key: count };
          return <Taken key={i} mine={by === 1} size={size} x={x} y={2} look={look} from={from} ms={ms} lift={lift} />;
        })}
      </div>
    );
  };

  return (
    <div data-testid="draughts-board" style={{ position: 'relative', width: l.side, height: top + l.side + DRAUGHTS_FOOT + (l.tray ? l.tray : 0), margin: '0 auto', userSelect: 'none' }}>
      <style>{CSS}</style>
      <Art d={wood} style={{ position: 'absolute', left: 0, top }} />
      {l.tray > 0 && [1, 0].map((by) => taken(by as 0 | 1))}
      <div role="grid" aria-label={fmt(labels, labels.a11yBoardSize, { n })}>
        {state.board.map((piece, sq) => {
          const [r, c] = [Math.floor(sq / n), sq % n];
          if ((r + c) % 2 === 0) return null;
          const { x, y } = at(sq);
          const king = Math.abs(piece) === 2;
          const who = piece === 0 ? labels.a11yEmpty : piece > 0 ? (king ? labels.a11yYourKing : labels.a11yYourPiece) : king ? labels.a11yComputerKing : labels.a11yComputerPiece;
          const target = model.targets.has(sq);
          const s = playback.slide;
          return (
            <Square
              key={sq}
              sq={sq}
              x={x}
              y={y}
              cell={l.cell}
              piece={piece}
              label={`${draughtsSquareName(n, sq)}, ${who}${target ? `, ${labels.a11yMoveHere}` : ''}`}
              look={look}
              ready={!disabled && model.selected === null && model.movable.has(sq)}
              selected={model.selected === sq}
              target={target}
              jumped={model.jumped.has(sq) || playback.doomed.has(sq)}
              last={last.has(sq)}
              cursor={!disabled && model.cursor === sq}
              disabled={disabled}
              pulse={!motion.reduced && animation === 'full'}
              slide={s && s.to === sq ? { dx: ((s.from % n) - c) * l.cell, dy: (Math.floor(s.from / n) - r) * l.cell, key: s.key } : null}
              ms={ms}
              lift={lift}
              onTap={model.tap}
            />
          );
        })}
      </div>
    </div>
  );
}
