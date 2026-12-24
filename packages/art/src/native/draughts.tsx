import React, { memo, useMemo, useRef } from 'react';
import { Animated, Pressable, View } from 'react-native';
import type { DraughtsPiece } from '@sagegames/game-draughts';
import { alpha, DraughtsBoardProps, draughtsSquareName, ResolvedLook } from '@sagegames/react-headless';
import { DRAUGHTS_FOOT, draughtsBoard, draughtsLayout, draughtsPiece, draughtsTray } from '../designs/draughts';
import { Art, PAINT } from './Art';
import { Slide, useGlide, useSlideStyle } from './motion';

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
  disabled: boolean;
  slide: Slide | null;
  ms: number;
  lift: number;
  onTap: (sq: number) => void;
}

const same = (a: SquareProps, b: SquareProps) =>
  (Object.keys(a) as (keyof SquareProps)[]).every((k) => (k === 'slide' ? a.slide?.key === b.slide?.key : a[k] === b[k]));

/** One dark square and its piece. Memoised so a move only redraws the squares that changed. */
const Square = memo(function Square({ sq, x, y, cell, piece, label, look, ready, selected, target, jumped, last, disabled, slide, ms, lift, onTap }: SquareProps) {
  const glow = look.colors.highlight.base;
  const moving = useSlideStyle(slide, ms, lift);
  const raised = useGlide(selected ? 1 : 0, ms > 0 ? 160 : 0);
  const art = useMemo(() => (piece ? draughtsPiece(piece > 0, Math.abs(piece) === 2, cell, look) : null), [piece, cell, look]);
  const ring = cell * 0.04;
  return (
    <Pressable
      testID={`draughts-sq-${sq}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      aria-selected={selected}
      disabled={disabled}
      onPress={() => onTap(sq)}
      style={{ position: 'absolute', left: x, top: y, width: cell, height: cell, backgroundColor: last ? alpha(glow, 0.24) : 'transparent', zIndex: slide ? 5 : selected ? 4 : 0 }}
    >
      {(ready || selected) && (
        <>
          <View style={{ position: 'absolute', left: ring - 4, top: ring - 4, right: ring - 4, bottom: ring - 4, borderRadius: cell, backgroundColor: alpha(glow, selected ? 0.5 : 0.24) }} />
          <View style={{ position: 'absolute', left: ring - 2, top: ring - 2, right: ring - 2, bottom: ring - 2, borderRadius: cell, borderWidth: selected ? 3 : 2, borderColor: glow }} />
        </>
      )}
      {art && (
        <Animated.View style={[{ width: cell, height: cell, opacity: jumped ? 0.45 : 1 }, moving]}>
          <Animated.View style={{ transform: [{ translateY: raised.interpolate({ inputRange: [0, 1], outputRange: [0, -cell * 0.14] }) }, { scale: raised.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] }) }] }}>
            <Art d={art} />
          </Animated.View>
        </Animated.View>
      )}
      {target && !piece && (
        <View style={{ position: 'absolute', left: '26%', top: '26%', width: '48%', height: '48%', borderRadius: cell, backgroundColor: alpha(glow, 0.3), alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: '70%', height: '70%', borderRadius: cell, backgroundColor: glow }} />
        </View>
      )}
    </Pressable>
  );
}, same);

/** A taken piece dropping into its tray from the square it stood on. */
function Taken({ mine, size, x, y, look, from, ms, lift }: { mine: boolean; size: number; x: number; y: number; look: ResolvedLook; from: Slide | null; ms: number; lift: number }) {
  const moving = useSlideStyle(from, ms, lift);
  return (
    <Animated.View style={[{ position: 'absolute', left: x, top: y, zIndex: from ? 6 : 0 }, moving]}>
      <Art d={draughtsPiece(mine, false, size, look)} />
    </Animated.View>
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
  if (!width) return <View style={{ height: 240 }} />;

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
    const falling = playback.busy && playback.by === (by ? 'cpu' : 'you');
    return (
      <View key={by} accessible accessibilityRole="image" accessibilityLabel={`${by ? labels.computer : labels.you}: ${count}`} testID={`draughts-tray-${by}`} style={{ position: 'absolute', left: 0, top: y, width: l.side, height: l.tray, zIndex: falling ? 6 : 0 }}>
        <Art d={tray} />
        {Array.from({ length: count }, (_, i) => {
          const x = 8 + i * step;
          const sq = i === count - 1 && falling ? doomed.current[doomed.current.length - 1] : undefined;
          const from = sq === undefined ? null : { dx: at(sq).x - x, dy: at(sq).y - y - 2, key: count };
          return <Taken key={i} mine={by === 1} size={size} x={x} y={2} look={look} from={from} ms={ms} lift={lift} />;
        })}
      </View>
    );
  };

  return (
    <View testID="draughts-board" style={{ width: l.side, height: top + l.side + DRAUGHTS_FOOT + l.tray, alignSelf: 'center' }}>
      <Art d={wood} style={{ position: 'absolute', left: 0, top }} />
      {l.tray > 0 && [1, 0].map((by) => taken(by as 0 | 1))}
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
            disabled={disabled}
            slide={s && s.to === sq ? { dx: ((s.from % n) - c) * l.cell, dy: (Math.floor(s.from / n) - r) * l.cell, key: s.key } : null}
            ms={ms}
            lift={lift}
            onTap={model.tap}
          />
        );
      })}
    </View>
  );
}
