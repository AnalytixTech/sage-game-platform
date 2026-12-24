import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { REVERSI_SIZE, reversiPlayerMoves, ReversiState } from '@sagegames/game-reversi';
import {
  alpha,
  gameAccent,
  GameViewProps,
  mix,
  REVERSI_LAYOUT,
  reversiCellName,
  reversiDiscs,
  reversiEvents,
  reversiFrames,
  reversiOrderedMoves,
  reversiStatus,
  reversiText,
  SageTheme,
  useGameEvents,
  usePlayback,
  usePointPick,
  useSkin,
} from '@sagegames/react-headless';
import { Land, Pop, Pulse, Stat, useBoardFit, useMotion } from '../ui/primitives';
import { fitWidth, GridShell, levelName } from './TicTacToe/Shell';

const REVERSI_ID = 'game_reversi_001';
const BOARD_MAX = 560;

interface SquareProps {
  cell: number;
  value: number;
  size: number;
  theme: SageTheme;
  label: string;
  open: boolean;
  last: boolean;
  doomed: boolean;
  disabled: boolean;
  felt: string;
  onTap: (cell: number) => void;
}

const Square = memo(function Square({ cell, value, size, theme, label, open, last, doomed, disabled, felt, onTap }: SquareProps) {
  const c = theme.colors;
  const disc = Math.round(size * 0.8);
  const skin = useSkin(REVERSI_ID);
  return (
    <Pressable
      testID={`rev-sq-${cell}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || !open }}
      disabled={disabled || !open}
      onPress={() => onTap(cell)}
      style={{ width: size, height: size, borderRadius: 2, backgroundColor: last ? (skin ? alpha('#ffffff', 0.16) : mix(felt, '#ffffff', 0.14)) : skin ? 'transparent' : felt, alignItems: 'center', justifyContent: 'center' }}
    >
      {value !== 0 ? (
        <Land present={value !== 0} from={value > 0 ? 'below' : 'above'}>
          <Pop trigger={value}>
            <Pulse active={doomed}>
              <View
                style={{
                  width: disc,
                  height: disc,
                  borderRadius: disc,
                  backgroundColor: skin ? 'transparent' : value > 0 ? '#1b1a22' : '#f1ede4',
                  borderWidth: doomed ? 3 : skin ? 0 : 1,
                  borderColor: doomed ? c.warning : alpha('#000000', 0.35),
                }}
              >
                {skin ? <View style={{ position: 'absolute', left: doomed ? -3 : 0, top: doomed ? -3 : 0 }}>{skin.draw('piece', disc, disc, { mine: value > 0 })}</View> : null}
              </View>
            </Pulse>
          </Pop>
        </Land>
      ) : open && !disabled ? (
        <View style={{ width: Math.max(6, size * 0.2), height: Math.max(6, size * 0.2), borderRadius: size, backgroundColor: alpha('#000000', 0.28) }} />
      ) : null}
    </Pressable>
  );
});

export function ReversiView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<ReversiState>) {
  const motion = useMotion();
  const pb = usePlayback(real, reversiFrames, motion.reduced);
  const state = pb.state;
  const text = reversiText(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : reversiOrderedMoves(state, reversiPlayerMoves(state))), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { cell: path[0] }), [dispatch]);
  const pick = usePointPick(moves, play, state.moves, REVERSI_LAYOUT);
  useGameEvents(state, reversiEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const accent = gameAccent(theme, REVERSI_ID);
  const skin = useSkin(REVERSI_ID);
  const width = fitWidth(room);
  const gap = Math.max(1, Math.round(width / 260));
  const pad = Math.max(4, Math.round(width * 0.025));
  const size = Math.floor((width - pad * 2 - gap * (REVERSI_SIZE - 1)) / REVERSI_SIZE);
  const disabled = off || pick.locked;
  const last = [...state.lastMoves].reverse().find((m) => m.cell >= 0)?.cell;
  const [mine, theirs] = reversiDiscs(state);
  const status = pb.busy ? labels.computerMoving : reversiStatus(state, labels);
  const who = (v: number, open: boolean) => (v > 0 ? text.a11yDark : v < 0 ? text.a11yLight : open ? text.a11yCanPlay : labels.a11yEmpty);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const felt = mix(accent, '#14231c', 0.55);

  const board = (
    <View
      testID="reversi-board"
      accessibilityLabel={text.a11yBoard}
      onLayout={room.onBoardLayout}
      style={{ width: size * REVERSI_SIZE + gap * (REVERSI_SIZE - 1) + pad * 2, flexDirection: 'row', flexWrap: 'wrap', gap, padding: pad, borderRadius: theme.radii.lg, backgroundColor: skin ? 'transparent' : mix(felt, '#000000', 0.45) }}
    >
      {skin?.behind('board', size * REVERSI_SIZE + gap * (REVERSI_SIZE - 1) + pad * 2, undefined, { pad })}
      {state.board.map((v, cell) => {
        const open = pick.sources.has(cell);
        return (
          <Square
            key={cell}
            cell={cell}
            value={v}
            size={size}
            theme={theme}
            label={`${reversiCellName(cell)}, ${who(v, open && !disabled)}`}
            open={open}
            last={cell === last}
            doomed={pb.doomed.has(cell)}
            disabled={disabled}
            felt={felt}
            onTap={pick.tap}
          />
        );
      })}
    </View>
  );

  return (
    <GridShell
      theme={theme}
      room={room}
      stats={
        <>
          <Stat label={labels.you} value={mine} align={align} />
          <Stat label={labels.computer} value={theirs} align={align} />
          <Stat label={text.level} value={levelName(labels, state.level)} align={align} />
        </>
      }
      status={status}
      urgent={state.lastMoves.slice(-2).some((m) => m.cell < 0)}
      statusKey={state.turns}
      board={board}
    />
  );
}
