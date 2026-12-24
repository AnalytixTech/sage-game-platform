import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { CC_COORDS, CC_ZONE, ccPlayerMoves, CHINESE_CHECKERS_GAME_ID, ChineseCheckersState } from '@sagegames/game-chinese-checkers';
import {
  alpha,
  CC_BOARD_ASPECT,
  ccLastPath,
  ccLayout,
  ccPointName,
  ccRuns,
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
import { FloatUp, gradientStyle, Land, Stat, useBoardFit, useMotion } from '../ui/primitives';
import { fitWidth, GridShell, levelName } from './TicTacToe/Shell';

const BOARD_MAX = 640;
const PEARL = '#f7f6f8';

/** A straight line between two points, as a thin turned view. */
function Segment({ x1, y1, x2, y2, color, thickness }: { x1: number; y1: number; x2: number; y2: number; color: string; thickness: number }) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: (x1 + x2) / 2 - length / 2,
        top: (y1 + y2) / 2 - thickness / 2,
        width: length,
        height: thickness,
        borderRadius: thickness,
        backgroundColor: color,
        transform: [{ rotate: `${Math.atan2(y2 - y1, x2 - x1)}rad` }],
      }}
    />
  );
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
  disabled: boolean;
  slide: { dx: number; dy: number; key: number } | null;
  onTap: (point: number) => void;
}

const Point = memo(function Point({ labels, point, label, cell, x, y, size, theme, source, picked, target, disabled, slide, onTap }: PointProps) {
  const c = theme.colors;
  const piece = Math.round(size * 0.8);
  const skin = useSkin(CHINESE_CHECKERS_GAME_ID);
  const dot = target ? Math.max(9, size * 0.42) : Math.max(4, size * 0.24);
  const who = cell === 0 ? labels.a11yEmpty : cell > 0 ? labels.a11yYourPiece : labels.a11yComputerPiece;
  return (
    <Pressable
      testID={`cc-pt-${point}`}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${who}${target ? `, ${labels.a11yMoveHere}` : ''}`}
      accessibilityState={{ disabled, selected: picked }}
      disabled={disabled}
      onPress={() => onTap(point)}
      hitSlop={4}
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
                borderWidth: picked || source ? 2.5 : skin ? 0 : 1.5,
                borderColor: picked ? c.primary : source ? alpha(c.primary, 0.7) : alpha('#000000', cell > 0 ? 0.25 : 0.2),
                transform: [{ translateY: picked ? -2 : 0 }, { scale: picked ? 1.08 : 1 }],
              },
              skin ? null : cell > 0 ? gradientStyle([c.primary, c.primaryAlt]) : { backgroundColor: PEARL },
            ]}
          >
            {skin ? <View style={{ position: 'absolute', left: picked || source ? -2.5 : 0, top: picked || source ? -2.5 : 0 }}>{skin.draw('piece', piece, piece, { mine: cell > 0 })}</View> : null}
          </View>
        ) : skin && !target ? null : (
          <View style={{ width: dot, height: dot, borderRadius: dot, backgroundColor: target ? alpha(c.primary, 0.85) : alpha(c.text, 0.28) }} />
        )}
      </Land>
    </Pressable>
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
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const accent = gameAccent(theme, CHINESE_CHECKERS_GAME_ID);
  const skin = useSkin(CHINESE_CHECKERS_GAME_ID);
  const width = fitWidth(room, CC_BOARD_ASPECT);
  const height = Math.round(width * CC_BOARD_ASPECT);
  const unit = width / 14;
  const px = (p: number) => ccLayout[p][0] * width;
  const py = (p: number) => ccLayout[p][1] * height;
  const disabled = off || pick.locked;
  const home = chineseCheckersHome(state);
  const picked = pick.path.length > 0;
  const status = pb.busy ? labels.computerMoving : chineseCheckersStatus(state, labels, picked && pick.sources.size > 1);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const cpuPath = pb.busy ? null : ccLastPath(state, 'cpu');
  const scored = findEvent(events, 'scored');
  const field = mix(accent, c.surface, 0.84);
  const line = alpha(mix(accent, c.text, 0.4), 0.3);
  const pad = Math.round(unit * 1.15);

  const board = (
    <View testID="cc-board" accessibilityLabel={text.a11yBoard} onLayout={room.onBoardLayout} style={{ width, height }}>
      {/* The star: a disc under every point, overlapping into one shape, tinted at your goal (top) and start (bottom). */}
      {skin?.behind('board', width, height, { spots: pointArt([], CC_COORDS.length, px, py).spots })}
      {(skin ? [] : CC_COORDS).map((_, p) => (
        <View
          key={`f${p}`}
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: px(p) - pad / 2,
            top: py(p) - pad / 2,
            width: pad,
            height: pad,
            borderRadius: pad,
            backgroundColor: CC_ZONE[p] === -1 ? mix(c.primary, field, 0.82) : CC_ZONE[p] === 1 ? mix(c.text, field, 0.9) : field,
          }}
        />
      ))}
      {(skin ? [] : ccRuns).map(([a, b], i) => (
        <Segment key={`l${i}`} x1={px(a)} y1={py(a)} x2={px(b)} y2={py(b)} color={line} thickness={1} />
      ))}
      {cpuPath ? cpuPath.slice(1).map((p, i) => <Segment key={`m${i}`} x1={px(cpuPath[i])} y1={py(cpuPath[i])} x2={px(p)} y2={py(p)} color={alpha(c.text, 0.4)} thickness={2} />) : null}
      {CC_COORDS.map((_, p) => (
        <Point
          key={p}
          labels={labels}
          point={p}
          label={`${ccPointName(labels, p)}${CC_ZONE[p] === -1 ? `, ${text.a11yGoal}` : ''}`}
          cell={state.cells[p]}
          x={px(p)}
          y={py(p)}
          size={unit}
          theme={theme}
          source={!picked && pick.sources.has(p) && state.cells[p] > 0}
          picked={picked && pick.path[0] === p}
          target={picked && pick.targets.has(p)}
          disabled={disabled}
          slide={pb.slide && pb.slide.to === p ? { dx: px(pb.slide.from) - px(p), dy: py(pb.slide.from) - py(p), key: pb.slide.key } : null}
          onTap={pick.tap}
        />
      ))}
      <FloatUp trigger={scored ? seq : null} text={scored && scored.kind === 'scored' ? `+${scored.points}` : ''} color={c.success} style={{ top: '4%', right: '12%' }} />
    </View>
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
    />
  );
}
