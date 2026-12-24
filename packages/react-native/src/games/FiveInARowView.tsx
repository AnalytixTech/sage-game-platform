import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { FIAR_SIZE, fiveInARowPlayerMoves, FiveInARowState } from '@sagegames/game-five-in-a-row';
import {
  alpha,
  FIAR_LAYOUT,
  fiveInARowEvents,
  fiveInARowFrames,
  fiveInARowOrderedMoves,
  fiveInARowPointName,
  fiveInARowStatus,
  fiveInARowText,
  fiveInARowThreats,
  gameAccent,
  GameViewProps,
  mix,
  SageTheme,
  useGameEvents,
  usePlayback,
  usePointPick,
  useSkin,
} from '@sagegames/react-headless';
import { Land, Pulse, Stat, useBoardFit, useMotion } from '../ui/primitives';
import { fitWidth, GridShell, levelName } from './TicTacToe/Shell';

const FIAR_ID = 'game_five_in_a_row_001';
const BOARD_MAX = 640;
const STARS = [3, 7, 11].flatMap((r) => [3, 7, 11].map((c) => r * FIAR_SIZE + c));

interface PointProps {
  point: number;
  value: number;
  x: number;
  y: number;
  size: number;
  theme: SageTheme;
  label: string;
  open: boolean;
  glow: boolean;
  last: boolean;
  danger: boolean;
  disabled: boolean;
  onTap: (point: number) => void;
}

const Point = memo(function Point({ point, value, x, y, size, theme, label, open, glow, last, danger, disabled, onTap }: PointProps) {
  const c = theme.colors;
  const stone = Math.round(size * 0.9);
  const skin = useSkin(FIAR_ID);
  return (
    <Pressable
      testID={`fiar-pt-${point}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || !open }}
      disabled={disabled || !open}
      onPress={() => onTap(point)}
      style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, alignItems: 'center', justifyContent: 'center', borderRadius: size, borderWidth: danger ? 2 : 0, borderColor: c.danger }}
    >
      {value !== 0 ? (
        <Land present={value !== 0} from={value > 0 ? 'below' : 'above'}>
          <Pulse active={glow}>
            <View style={{ width: stone, height: stone, borderRadius: stone, backgroundColor: skin ? 'transparent' : value > 0 ? '#1d2026' : '#eceef1', borderWidth: skin ? 0 : 1, borderColor: alpha('#000000', 0.3), alignItems: 'center', justifyContent: 'center' }}>
              {skin?.behind('piece', stone, stone, { mine: value > 0, seed: point % 3 })}
              {last || glow ? <View style={{ width: Math.max(4, stone * 0.28), height: Math.max(4, stone * 0.28), borderRadius: stone, backgroundColor: glow ? c.warning : value > 0 ? '#ffffff' : '#1d2026' }} /> : null}
            </View>
          </Pulse>
        </Land>
      ) : null}
    </Pressable>
  );
});

export function FiveInARowView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<FiveInARowState>) {
  const motion = useMotion();
  const pb = usePlayback(real, fiveInARowFrames, motion.reduced);
  const state = pb.state;
  const text = fiveInARowText(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : fiveInARowOrderedMoves(state, fiveInARowPlayerMoves(state))), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { point: path[0] }), [dispatch]);
  const pick = usePointPick(moves, play, state.moves, FIAR_LAYOUT);
  useGameEvents(state, fiveInARowEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const accent = gameAccent(theme, FIAR_ID);
  const skin = useSkin(FIAR_ID);
  const width = fitWidth(room);
  const cell = width / FIAR_SIZE;
  const at = (i: number) => cell / 2 + i * cell;
  const disabled = off || pick.locked;
  const glow = new Set(state.line ?? []);
  const threats = useMemo(() => new Set(state.over ? [] : fiveInARowThreats(state)), [state]);
  const last = state.lastMoves[state.lastMoves.length - 1]?.point;
  const status = pb.busy ? labels.computerMoving : fiveInARowStatus(state, labels);
  const who = (v: number) => (v === 0 ? labels.a11yEmpty : v > 0 ? text.a11yDark : text.a11yLight);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const ink = alpha('#3b2a14', 0.75);
  const span = at(FIAR_SIZE - 1) - at(0);

  const board = (
    <View testID="five-in-a-row-board" accessibilityLabel={text.a11yBoard} onLayout={room.onBoardLayout} style={{ width, height: width, borderRadius: theme.radii.md, backgroundColor: skin ? 'transparent' : mix(accent, '#e9c98f', 0.72) }}>
      {skin?.behind('board', width, width, { n: FIAR_SIZE })}
      {Array.from({ length: skin ? 0 : FIAR_SIZE }, (_, i) => (
        <React.Fragment key={i}>
          <View style={{ position: 'absolute', left: at(0), top: at(i) - 0.5, width: span, height: 1, backgroundColor: ink }} />
          <View style={{ position: 'absolute', top: at(0), left: at(i) - 0.5, height: span, width: 1, backgroundColor: ink }} />
        </React.Fragment>
      ))}
      {(skin ? [] : STARS).map((p) => {
        const r = Math.max(2, cell * 0.1);
        return <View key={`s${p}`} style={{ position: 'absolute', left: at(p % FIAR_SIZE) - r, top: at(Math.floor(p / FIAR_SIZE)) - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: ink }} />;
      })}
      {state.board.map((v, p) => (
        <Point
          key={p}
          point={p}
          value={v}
          x={at(p % FIAR_SIZE)}
          y={at(Math.floor(p / FIAR_SIZE))}
          size={cell}
          theme={theme}
          label={`${fiveInARowPointName(p)}, ${who(v)}`}
          open={v === 0 && !disabled}
          glow={glow.has(p)}
          last={p === last}
          danger={threats.has(p)}
          disabled={disabled}
          onTap={pick.tap}
        />
      ))}
    </View>
  );

  return (
    <GridShell
      theme={theme}
      room={room}
      stats={
        <>
          <Stat label={text.stones} value={state.moves} align={align} />
          <Stat label={text.level} value={levelName(labels, state.level)} align={align} />
        </>
      }
      status={status}
      urgent={threats.size > 0}
      statusKey={threats.size > 0 ? state.plies : null}
      board={board}
    />
  );
}
