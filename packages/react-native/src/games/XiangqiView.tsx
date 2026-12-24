import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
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
import { Land, Stat, useBoardFit, useMotion } from '../ui/primitives';
import { fitWidth, GridShell, levelName } from './TicTacToe/Shell';

const XIANGQI_ID = 'game_xiangqi_001';
const BOARD_MAX = 560;

/** A round xiangqi piece with its character. */
export function XiangqiPiece({ piece, size }: { piece: number; size: number }) {
  const skin = useSkin(XIANGQI_ID);
  if (skin) return skin.draw('piece', size, size, { face: xiangqiPieceFace(piece), red: piece > 0 });
  const ink = piece > 0 ? XIANGQI_INK.red : XIANGQI_INK.black;
  return (
    <View style={{ width: size, height: size, borderRadius: size, backgroundColor: XIANGQI_INK.face, borderWidth: Math.max(1, size * 0.05), borderColor: XIANGQI_INK.rim, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', left: size * 0.08, top: size * 0.08, right: size * 0.08, bottom: size * 0.08, borderRadius: size, borderWidth: 1, borderColor: alpha(ink, 0.7) }} />
      <Text style={{ color: ink, fontSize: Math.round(size * 0.52), fontWeight: '700', lineHeight: Math.round(size * 0.66) }}>{xiangqiPieceFace(piece)}</Text>
    </View>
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
  disabled: boolean;
  slide: { dx: number; dy: number; key: number } | null;
  onTap: (p: number) => void;
}

const Point = memo(function Point({ p, piece, x, y, size, theme, label, open, picked, target, last, check, disabled, slide, onTap }: PointProps) {
  const c = theme.colors;
  const ring = picked ? c.focus : check ? c.danger : last ? alpha(c.warning, 0.9) : null;
  const disc = size * 0.9;
  return (
    <Pressable
      testID={`xq-pt-${p}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || !open, selected: picked }}
      disabled={disabled || !open}
      onPress={() => onTap(p)}
      style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, alignItems: 'center', justifyContent: 'center', borderRadius: size, borderWidth: ring ? 3 : 0, borderColor: ring ?? 'transparent', zIndex: slide ? 2 : 1 }}
    >
      {piece ? (
        <Land present={piece !== 0} slide={slide}>
          <XiangqiPiece piece={piece} size={disc} />
        </Land>
      ) : null}
      {target ? (
        piece ? (
          <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: size, borderWidth: Math.max(3, size * 0.09), borderColor: alpha(c.danger, 0.6) }} />
        ) : (
          <View style={{ width: size * 0.3, height: size * 0.3, borderRadius: size, backgroundColor: alpha('#1c1a17', 0.4) }} />
        )
      ) : null}
    </Pressable>
  );
});

function LostRow({ kinds, red, label, size }: { kinds: number[]; red: boolean; label: string; size: number }) {
  if (!kinds.length) return null;
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
      {kinds.map((k, i) => (
        <XiangqiPiece key={i} piece={red ? k : -k} size={size} />
      ))}
    </View>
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
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const accent = gameAccent(theme, XIANGQI_ID);
  const skin = useSkin(XIANGQI_ID);
  const width = fitWidth(room, 10 / 9);
  const cell = width / 9;
  const height = cell * 10;
  const disabled = off || pick.locked;
  const last = state.lastMoves[state.lastMoves.length - 1];
  const checkPt = state.check && !state.over ? state.board.indexOf(7 * state.side) : -1;
  const status = pb.busy ? labels.computerMoving : xiangqiStatus(state, labels);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const ink = alpha('#4a3018', 0.8);
  const lost = xiangqiCaptured(state);
  const at = (i: number) => cell / 2 + i * cell;
  const pos = (p: number) => {
    const col = state.you === 1 ? p % 9 : 8 - (p % 9);
    const r = state.you === 1 ? Math.floor(p / 9) : 9 - Math.floor(p / 9);
    return { x: at(col), y: at(r) };
  };
  const hLine = (r: number) => <View key={`h${r}`} style={{ position: 'absolute', left: at(0), top: at(r) - 0.5, width: at(8) - at(0), height: 1, backgroundColor: ink }} />;
  const vLine = (c: number, from: number, to: number) => <View key={`v${c}-${from}`} style={{ position: 'absolute', left: at(c) - 0.5, top: at(from), width: 1, height: at(to) - at(from), backgroundColor: ink }} />;
  const diagonal = (top: number, angle: number) => {
    const length = Math.SQRT2 * 2 * cell;
    return <View key={`d${top}${angle}`} style={{ position: 'absolute', left: at(4) - length / 2, top: at(top + 1) - 0.5, width: length, height: 1, backgroundColor: ink, transform: [{ rotate: `${angle}deg` }] }} />;
  };

  const board = (
    <View testID="xiangqi-board" accessibilityLabel={text.a11yBoard} onLayout={room.onBoardLayout} style={{ width, height, borderRadius: theme.radii.md, backgroundColor: skin ? 'transparent' : mix(accent, '#ecd3a0', 0.8) }}>
      {skin?.behind('board', width, height)}
      {Array.from({ length: skin ? 0 : 10 }, (_, r) => hLine(r))}
      {Array.from({ length: skin ? 0 : 9 }, (_, c) => (c === 0 || c === 8 ? [vLine(c, 0, 9)] : [vLine(c, 0, 4), vLine(c, 5, 9)]))}
      {(skin ? [] : [0, 7]).flatMap((top) => [diagonal(top, 45), diagonal(top, -45)])}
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
            disabled={disabled}
            slide={slide}
            onTap={pick.tap}
          />
        );
      })}
    </View>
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
      actions={
        theirs.length || mine.length ? (
          <View style={{ gap: 4, alignItems: room.wide ? 'flex-start' : 'center' }}>
            <LostRow kinds={theirs} red={state.you !== 1} label={fmt(labels, text.a11yLost, { colour: colourName(state.you !== 1) })} size={lostSize} />
            <LostRow kinds={mine} red={state.you === 1} label={fmt(labels, text.a11yLost, { colour: colourName(state.you === 1) })} size={lostSize} />
          </View>
        ) : null
      }
    />
  );
}
