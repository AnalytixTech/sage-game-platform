import React, { memo } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, defaultLabels, mix, pointArt, PointPickModel, pointSize, SageLabels, SageTheme, Skin, useSkin } from '@sagegames/react-headless';
import { gradientStyle, Land } from '../ui/primitives';

/**
 * A board of points joined by lines, shared by Tsoro Yematatu, Dara, Morabaraba and Fanorona.
 * Lines are thin rotated views, so no SVG library is needed.
 */

const PEARL = '#f7f6f8';

export interface PointBoardProps {
  /** Words for screen readers; the provider's labels. */
  labels?: SageLabels;
  testID: string;
  /** The game, for its rich drawings when the app has them. */
  gameId: string;
  layout: ReadonlyArray<readonly [number, number]>;
  lines: ReadonlyArray<readonly [number, number]>;
  cells: readonly number[];
  pick: PointPickModel;
  last?: ReadonlyMap<number, 'you' | 'cpu'>;
  glow?: ReadonlySet<number>;
  doomed?: ReadonlySet<number>;
  /** A piece sliding from one point to another (a move being played back); `key` changes per step. */
  slide?: { from: number; to: number; key: number } | null;
  width: number;
  aspect: number;
  accent: string;
  theme: SageTheme;
  disabled: boolean;
  name: (point: number) => string;
  onLayout?: (e: import('react-native').LayoutChangeEvent) => void;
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
  skin: Skin | null;
  theme: SageTheme;
  source: boolean;
  picked: boolean;
  target: boolean;
  last: 'you' | 'cpu' | null;
  glow: boolean;
  doomed: boolean;
  /** Where this point's piece slides in from, in points, while a move plays back. */
  slide: { dx: number; dy: number; key: number } | null;
  disabled: boolean;
  testID: string;
  onTap: (point: number) => void;
}

const Point = memo(function Point({ labels, point, label, cell, x, y, size, skin, theme, source, picked, target, last, glow, doomed, slide, disabled, testID, onTap }: PointProps) {
  const c = theme.colors;
  const piece = Math.round(size * (skin ? 0.8 : 0.74));
  const ring = picked ? c.primary : target && cell !== 0 ? c.danger : glow ? c.warning : doomed ? c.danger : source ? alpha(c.primary, 0.7) : alpha('#000000', cell > 0 ? 0.25 : 0.18);
  const dot = target ? Math.max(12, size * 0.34) : Math.max(8, size * 0.2);
  const who = cell === 0 ? labels.a11yEmpty : cell > 0 ? labels.a11yYourPiece : labels.a11yComputerPiece;
  return (
    <Pressable
      testID={`${testID}-pt-${point}`}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${who}${target ? `, ${cell ? labels.a11yTakePiece : labels.a11yMoveHere}` : ''}`}
      accessibilityState={{ disabled, selected: picked }}
      aria-selected={picked}
      disabled={disabled}
      onPress={() => onTap(point)}
      style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, alignItems: 'center', justifyContent: 'center', zIndex: slide ? 2 : 0 }}
    >
      <Land present={cell !== 0} from={cell > 0 ? 'below' : 'above'} slide={slide}>
      {cell !== 0 ? (
        <View
          style={[
            {
              width: piece,
              height: piece,
              borderRadius: piece / 2,
              borderWidth: skin ? 0 : picked || glow || doomed || source || (target && cell !== 0) ? 3 : 2,
              borderColor: ring,
              opacity: doomed ? 0.55 : 1,
              transform: [{ translateY: picked ? -3 : 0 }, { scale: picked ? 1.06 : 1 }],
            },
            skin ? null : cell > 0 ? gradientStyle([c.primary, c.primaryAlt]) : { backgroundColor: PEARL },
          ]}
        >
          {skin && (picked || glow || doomed || source || (target && cell !== 0)) ? <View style={{ position: 'absolute', left: -4, top: -4, width: piece + 8, height: piece + 8, borderRadius: piece, borderWidth: 3, borderColor: ring }} /> : null}
          {skin?.draw('piece', piece, piece, { mine: cell > 0 })}
        </View>
      ) : skin && !target ? null : (
        <View
          style={{
            width: dot,
            height: dot,
            borderRadius: dot,
            backgroundColor: target ? alpha(c.primary, 0.8) : last ? mix(c.textMuted, last === 'cpu' ? c.text : c.primary, 0.5) : c.textMuted,
          }}
        />
      )}
      </Land>
    </Pressable>
  );
});

export function PointBoard({ labels = defaultLabels, testID, gameId, layout, lines, cells, pick, last, glow, doomed, slide, width, aspect, accent, theme, disabled, name, onLayout, children }: PointBoardProps) {
  const c = theme.colors;
  const skin = useSkin(gameId);
  const height = Math.round(width * aspect);
  // Room around the edge so pieces on the outer points aren't clipped.
  const size = pointSize(layout, width, height);
  const pad = size / 2 + 4;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const px = (p: number) => pad + layout[p][0] * innerW;
  const py = (p: number) => pad + layout[p][1] * innerH;
  const stroke = mix(accent, c.text, 0.35);
  return (
    <View testID={`${testID}-board`} onLayout={onLayout} style={{ width, height, borderRadius: theme.radii.lg, backgroundColor: skin ? 'transparent' : mix(accent, c.surface, 0.86) }}>
      {skin?.behind('board', width, height, { ...pointArt(lines, layout.length, px, py), cell: Math.round(size) })}
      {(skin ? [] : lines).map(([a, b], i) => {
        const x1 = px(a);
        const y1 = py(a);
        const x2 = px(b);
        const y2 = py(b);
        const length = Math.hypot(x2 - x1, y2 - y1);
        const angle = Math.atan2(y2 - y1, x2 - x1);
        return (
          <View
            key={i}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: (x1 + x2) / 2 - length / 2,
              top: (y1 + y2) / 2 - 1.5,
              width: length,
              height: 3,
              borderRadius: 2,
              backgroundColor: stroke,
              transform: [{ rotate: `${angle}rad` }],
            }}
          />
        );
      })}
      {layout.map((_, p) => (
        <Point
          labels={labels}
          key={p}
          point={p}
          label={name(p)}
          cell={cells[p]}
          x={px(p)}
          y={py(p)}
          size={size}
          skin={skin}
          theme={theme}
          source={pick.path.length === 0 && pick.sources.has(p) && cells[p] !== 0}
          picked={pick.path[0] === p && pick.path.length > 0 && cells[p] !== 0}
          target={pick.targets.has(p) && !(pick.path.length === 0 && cells[p] !== 0)}
          last={last?.get(p) ?? null}
          glow={!!glow?.has(p)}
          doomed={!!doomed?.has(p)}
          slide={slide && slide.to === p ? { dx: px(slide.from) - px(p), dy: py(slide.from) - py(p), key: slide.key } : null}
          disabled={disabled}
          testID={testID}
          onTap={pick.tap}
        />
      ))}
      {children}
    </View>
  );
}
