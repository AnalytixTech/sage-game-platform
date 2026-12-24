import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { DROP_COLS, DROP_ROWS, dropFourPlayerMoves, DropFourState } from '@sagegames/game-drop-four';
import {
  alpha,
  DROP_LAYOUT,
  dropFourCellName,
  dropFourEvents,
  dropFourFrames,
  dropFourFree,
  dropFourStatus,
  dropFourText,
  dropFourThreats,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  SageTheme,
  useGameEvents,
  usePlayback,
  usePointPick,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Land, Pulse, Stat, useBoardFit, useMotion } from '../ui/primitives';
import { fitWidth, GridShell, levelName } from './TicTacToe/Shell';

const DROP_ID = 'game_drop_four_001';
const BOARD_MAX = 560;
const DROP_YOU = '#ff7a59';
const DROP_CPU = '#27303f';

interface CellProps {
  value: number;
  size: number;
  hole: string;
  glow: boolean;
  fall: { dy: number; key: number } | null;
}

const Cell = memo(function Cell({ value, size, hole, glow, fall }: CellProps) {
  const disc = Math.round(size * 0.82);
  const skin = useSkin(DROP_ID);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: disc, height: disc, borderRadius: disc, backgroundColor: skin ? 'transparent' : hole, alignItems: 'center', justifyContent: 'center' }}>
        {skin?.behind('hole', disc)}
        {value !== 0 ? (
          <Land present={value !== 0} from="above" slide={fall ? { dx: 0, dy: -fall.dy, key: fall.key, drop: true } : null}>
            <Pulse active={glow}>
              {skin ? skin.draw('piece', disc, disc, { mine: value > 0 }) : <View
                style={{
                  width: disc,
                  height: disc,
                  borderRadius: disc,
                  backgroundColor: value > 0 ? DROP_YOU : DROP_CPU,
                  borderWidth: Math.max(2, disc * 0.09),
                  borderColor: alpha('#000000', value > 0 ? 0.14 : 0.3),
                }}
              />}
            </Pulse>
          </Land>
        ) : null}
      </View>
    </View>
  );
});

interface ColumnProps {
  col: number;
  state: DropFourState;
  size: number;
  theme: SageTheme;
  label: string;
  open: boolean;
  danger: boolean;
  popping: boolean;
  disabled: boolean;
  hole: string;
  glow: ReadonlySet<number>;
  onTap: (col: number) => void;
}

function Column({ col, state, size, theme, label, open, danger, popping, disabled, hole, glow, onTap }: ColumnProps) {
  const c = theme.colors;
  const last = state.lastMoves[state.lastMoves.length - 1];
  // The ring takes 2 points on each side.
  const inner = size - 4;
  const ring = danger ? c.danger : popping && open ? c.warning : 'transparent';
  return (
    <Pressable
      testID={`drop-col-${col}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || !open }}
      disabled={disabled || !open}
      onPress={() => onTap(col)}
      style={{ borderRadius: theme.radii.md, borderWidth: 2, borderColor: ring }}
    >
      {Array.from({ length: DROP_ROWS }, (_, row) => {
        const cell = row * DROP_COLS + col;
        const value = state.board[cell];
        let fall: CellProps['fall'] = null;
        if (last && last.col === col && value !== 0) {
          if (!last.pop && last.row === row) fall = { dy: (row + 1) * inner, key: state.plies };
          else if (last.pop && row > 0) fall = { dy: inner, key: state.plies };
        }
        return <Cell key={row} value={value} size={inner} hole={hole} glow={glow.has(cell)} fall={fall} />;
      })}
    </Pressable>
  );
}

export function DropFourView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<DropFourState>) {
  const motion = useMotion();
  const pb = usePlayback(real, dropFourFrames, motion.reduced);
  const state = pb.state;
  const text = dropFourText(labels);
  const [popping, setPopping] = useState(false);
  const off = !!paused || !!ended || state.over || pb.busy;
  const all = useMemo(() => (off ? [] : dropFourPlayerMoves(state)), [state, off]);
  const canPop = all.some((m) => m.pop);
  useEffect(() => {
    if (!canPop && popping) setPopping(false);
  }, [canPop, popping]);
  const moves = useMemo(() => all.filter((m) => !!m.pop === popping).map((m) => [m.col]), [all, popping]);
  const play = useCallback(
    (path: number[]) => {
      dispatch('MOVE', popping ? { col: path[0], pop: true } : { col: path[0] });
      setPopping(false);
    },
    [dispatch, popping]
  );
  const pick = usePointPick(moves, play, state.moves, DROP_LAYOUT);
  useGameEvents(state, dropFourEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const accent = gameAccent(theme, DROP_ID);
  const skin = useSkin(DROP_ID);
  const width = fitWidth(room, DROP_ROWS / DROP_COLS);
  const pad = Math.max(4, Math.round(width * 0.02));
  const size = Math.floor((width - pad * 2) / DROP_COLS);
  const disabled = off || pick.locked;
  const glow = useMemo(() => new Set(state.line ?? []), [state.line]);
  const threats = useMemo(() => new Set(state.over ? [] : dropFourThreats(state)), [state]);
  const open = useMemo(() => new Set(moves.map((m) => m[0])), [moves]);
  const status = pb.busy ? labels.computerMoving : dropFourStatus(state, labels, popping);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const frame = mix(accent, '#0b1220', 0.25);
  const hole = mix(c.surface, frame, 0.25);

  const board = (
    <View testID="drop-four-board" accessibilityLabel={text.a11yBoard} onLayout={room.onBoardLayout} style={{ flexDirection: 'row', padding: pad, borderRadius: theme.radii.lg, backgroundColor: skin ? 'transparent' : frame }}>
      {skin?.behind('board', size * DROP_COLS + pad * 2, (size - 4) * DROP_ROWS + 4 + pad * 2)}
      {Array.from({ length: DROP_COLS }, (_, col) => {
        const discs = state.board
          .map((v, cell) => ({ v, cell }))
          .filter(({ v, cell }) => v !== 0 && cell % DROP_COLS === col)
          .map(({ v, cell }) => fmt(labels, text.a11yCell, { ...dropFourCellName(cell), who: v > 0 ? text.a11yYours : fmt(labels, text.a11yTheirs, { cpu: labels.computer }) }))
          .reverse();
        const head = popping ? fmt(labels, text.a11yColumnPop, { col: col + 1 }) : fmt(labels, text.a11yColumn, { col: col + 1, n: dropFourFree(state, col) });
        return (
          <Column
            key={col}
            col={col}
            state={state}
            size={size}
            theme={theme}
            label={[head, ...discs].join('; ')}
            open={open.has(col)}
            danger={!popping && threats.has(col)}
            popping={popping}
            disabled={disabled}
            hole={hole}
            glow={glow}
            onTap={pick.tap}
          />
        );
      })}
    </View>
  );

  const actions = state.popOut ? (
    <Button
      label={popping ? text.dropInstead : text.popOut}
      variant={popping ? 'primary' : 'secondary'}
      compact
      disabled={disabled || !canPop}
      onPress={() => setPopping((p) => !p)}
      testID="drop-four-pop"
    />
  ) : null;

  return (
    <GridShell
      theme={theme}
      room={room}
      stats={
        <>
          <Stat label={text.discs} value={state.moves} align={align} />
          <Stat label={text.level} value={levelName(labels, state.level)} align={align} />
        </>
      }
      status={status}
      urgent={threats.size > 0 && !popping}
      statusKey={threats.size > 0 ? state.plies : popping}
      board={board}
      actions={actions}
    />
  );
}
