import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { ticTacToePlayerMoves, TicTacToeState } from '@sagegames/game-tic-tac-toe';
import {
  alpha,
  gameAccent,
  GameViewProps,
  mix,
  SageTheme,
  ticTacToeCellName,
  ticTacToeEvents,
  ticTacToeFrames,
  ticTacToeStatus,
  ticTacToeText,
  TTT_LAYOUT,
  useGameEvents,
  usePlayback,
  usePointPick,
  Skin,
  useSkin,
} from '@sagegames/react-headless';
import { Land, Pulse, Stat, useBoardFit, useMotion } from '../ui/primitives';
import { fitWidth, GridShell, levelName } from './TicTacToe/Shell';

const TTT_ID = 'game_tic_tac_toe_001';
const BOARD_MAX = 420;

/** A cross (two crossed bars) or a ring, `size` points across. */
export function TicTacToeMark({ side, color, size }: { side: 1 | -1; color: string; size: number }) {
  if (side === -1) return <View style={{ width: size * 0.62, height: size * 0.62, borderRadius: size, borderWidth: Math.max(3, size * 0.12), borderColor: color }} />;
  const bar = { position: 'absolute' as const, width: size * 0.74, height: Math.max(4, size * 0.13), borderRadius: size, backgroundColor: color };
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[bar, { transform: [{ rotate: '45deg' }] }]} />
      <View style={[bar, { transform: [{ rotate: '-45deg' }] }]} />
    </View>
  );
}

interface SquareProps {
  cell: number;
  value: number;
  size: number;
  skin: Skin | null;
  theme: SageTheme;
  accent: string;
  label: string;
  open: boolean;
  glow: boolean;
  last: boolean;
  disabled: boolean;
  onTap: (cell: number) => void;
}

const Square = memo(function Square({ cell, value, size, skin, theme, accent, label, open, glow, last, disabled, onTap }: SquareProps) {
  const c = theme.colors;
  return (
    <Pressable
      testID={`ttt-cell-${cell}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || !open }}
      disabled={disabled || !open}
      onPress={() => onTap(cell)}
      style={{ width: size, height: size, borderRadius: theme.radii.md, alignItems: 'center', justifyContent: 'center', backgroundColor: glow ? alpha(c.warning, 0.28) : last ? (skin ? alpha('#ffffff', 0.07) : mix(accent, c.surface, 0.8)) : skin ? 'transparent' : c.surface }}
    >
      {value !== 0 ? (
        <Land present={value !== 0} from={value > 0 ? 'below' : 'above'}>
          <Pulse active={glow}>
            {skin ? skin.draw('mark', size * 0.8, size * 0.8, { mine: value > 0 }) : <TicTacToeMark side={value as 1 | -1} color={value > 0 ? accent : mix(c.text, accent, 0.2)} size={Math.round(size * 0.78)} />}
          </Pulse>
        </Land>
      ) : null}
    </Pressable>
  );
});

export function TicTacToeView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<TicTacToeState>) {
  const motion = useMotion();
  const pb = usePlayback(real, ticTacToeFrames, motion.reduced);
  const state = pb.state;
  const text = ticTacToeText(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : ticTacToePlayerMoves(state).map((cell) => [cell])), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { cell: path[0] }), [dispatch]);
  const pick = usePointPick(moves, play, state.moves, TTT_LAYOUT);
  useGameEvents(state, ticTacToeEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const accent = gameAccent(theme, TTT_ID);
  const skin = useSkin(TTT_ID);
  const width = fitWidth(room);
  const gap = Math.max(6, Math.round(width * 0.025));
  const size = Math.floor((width - gap * 4) / 3);
  const disabled = off || pick.locked;
  const glow = new Set(state.line ?? []);
  const last = state.lastMoves[state.lastMoves.length - 1]?.cell;
  const status = pb.busy ? labels.computerMoving : ticTacToeStatus(state, labels);
  const who = (v: number) => (v === 0 ? labels.a11yEmpty : v > 0 ? text.a11yCross : text.a11yRing);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);

  const board = (
    <View
      testID="tic-tac-toe-board"
      accessibilityLabel={text.a11yBoard}
      onLayout={room.onBoardLayout}
      style={{ width, flexDirection: 'row', flexWrap: 'wrap', gap, padding: gap, borderRadius: theme.radii.lg, backgroundColor: skin ? 'transparent' : mix(accent, c.surface, 0.82) }}
    >
      {skin?.behind('board', width)}
      {state.board.map((v, cell) => (
        <Square
          key={cell}
          cell={cell}
          value={v}
          size={size}
          skin={skin}
          theme={theme}
          accent={accent}
          label={`${ticTacToeCellName(cell)}, ${who(v)}`}
          open={pick.sources.has(cell)}
          glow={glow.has(cell)}
          last={cell === last}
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
          <Stat label={labels.you} value="✕" align={align} />
          <Stat label={labels.computer} value="◯" align={align} />
          <Stat label={text.level} value={levelName(labels, state.level)} align={align} />
        </>
      }
      status={status}
      statusKey={state.plies}
      board={board}
    />
  );
}
