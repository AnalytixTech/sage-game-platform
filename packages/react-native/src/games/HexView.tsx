import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { hexCanSwap, hexPlayerMoves, HexState } from '@sagegames/game-hex';
import {
  alpha,
  GameViewProps,
  hexCellName,
  hexEvents,
  hexFrames,
  hexLayout,
  hexOrderedMoves,
  hexStatus,
  hexText,
  mix,
  useGameEvents,
  usePlayback,
  usePointPick,
  fmt,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Land, Pulse, Stat, useBoardFit, useMotion } from '../ui/primitives';
import { fitWidth, GridShell, levelName } from './TicTacToe/Shell';

const HEX_GAME_ID = 'game_hex_001';
const BOARD_MAX = 640;
/** Your stones and edges, and the computer's. */
const HEX_YOU = '#e4573d';
const HEX_CPU = '#2d6cb5';
/** Rows of a hex grid sit this far apart, for cells one unit wide. */
const ROW_STEP = Math.sqrt(3) / 2;

interface CellProps {
  cell: number;
  value: number;
  x: number;
  y: number;
  w: number;
  label: string;
  last: boolean;
  chain: boolean;
  disabled: boolean;
  tile: string;
  onTap: (cell: number) => void;
}

const Cell = memo(function Cell({ cell, value, x, y, w, label, last, chain, disabled, tile, onTap }: CellProps) {
  const stone = Math.round(w * 0.74);
  const base = value > 0 ? HEX_YOU : HEX_CPU;
  const skin = useSkin(HEX_GAME_ID);
  const tall = (w * 2) / Math.sqrt(3);
  const up = (w - tall) / 2;
  return (
    <Pressable
      testID={`hex-cell-${cell}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || value !== 0 }}
      disabled={disabled || value !== 0}
      onPress={() => onTap(cell)}
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: w - 1,
        height: w - 1,
        borderRadius: w,
        backgroundColor: skin ? 'transparent' : last ? mix(tile, '#ffffff', 0.3) : tile,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {skin ? <View style={{ position: 'absolute', left: 0, top: up }}>{skin.draw('tile', w, tall)}</View> : null}
      {value !== 0 && skin ? (
        <View style={{ position: 'absolute', left: 0, top: up }}>
          <Land present from="above">
            <Pulse active={chain}>{skin.draw('tile', w, tall, { who: value > 0 ? 'you' : 'cpu', glow: chain || last })}</Pulse>
          </Land>
        </View>
      ) : value !== 0 ? (
        <Land present from="above">
          <Pulse active={chain}>
            <View
              style={{
                width: stone,
                height: stone,
                borderRadius: stone,
                backgroundColor: base,
                borderWidth: chain ? 3 : 1,
                borderColor: chain ? alpha('#ffffff', 0.9) : mix(base, '#000000', 0.35),
              }}
            />
          </Pulse>
        </Land>
      ) : null}
    </Pressable>
  );
});

export function HexView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<HexState>) {
  const motion = useMotion();
  const pb = usePlayback(real, hexFrames, motion.reduced);
  const state = pb.state;
  const n = state.size;
  const text = hexText(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const layout = useMemo(() => hexLayout(n), [n]);
  const moves = useMemo(() => (off ? [] : hexOrderedMoves(state, hexPlayerMoves(state))), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { cell: path[0] }), [dispatch]);
  const pick = usePointPick(moves, play, state.plies, layout);
  const canSwap = !off && hexCanSwap(state);
  useGameEvents(state, hexEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const width = fitWidth(room);
  const skin = useSkin(HEX_GAME_ID);
  const pad = Math.max(8, Math.round(width * 0.03));
  const w = Math.max(14, Math.floor((width - pad * 2) / (n + (n - 1) / 2)));
  const step = w * ROW_STEP;
  const boardW = Math.round(pad * 2 + w * (n + (n - 1) / 2));
  const boardH = Math.round(pad * 2 + step * (n - 1) + w);
  const disabled = off || pick.locked;
  const last = state.lastMoves[state.lastMoves.length - 1]?.cell;
  const chain = useMemo(() => new Set(state.line ?? []), [state.line]);
  const status = pb.busy ? labels.computerMoving : hexStatus(state, labels);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const tile = mix(theme.colors.surface, '#8a7a5c', 0.35);
  const at = (p: number) => {
    const r = Math.floor(p / n);
    const c = p % n;
    return { x: pad + (c + r / 2) * w, y: pad + r * step };
  };
  const bar = Math.max(3, Math.round(w * 0.16));
  const youStones = state.board.filter((v) => v === 1).length;

  // Coloured marks beside the edge cells: yours along the top and bottom, the computer's left and right.
  const edges: React.ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    const top = at(i);
    const bottom = at((n - 1) * n + i);
    const left = at(i * n);
    const right = at(i * n + n - 1);
    edges.push(
      <View key={`t${i}`} style={{ position: 'absolute', left: top.x + w * 0.15, top: top.y - bar - 2, width: w * 0.7, height: bar, borderRadius: bar, backgroundColor: HEX_YOU }} />,
      <View key={`b${i}`} style={{ position: 'absolute', left: bottom.x + w * 0.15, top: bottom.y + w + 1, width: w * 0.7, height: bar, borderRadius: bar, backgroundColor: HEX_YOU }} />,
      <View key={`l${i}`} style={{ position: 'absolute', left: left.x - bar - 2, top: left.y + w * 0.15, width: bar, height: w * 0.7, borderRadius: bar, backgroundColor: HEX_CPU }} />,
      <View key={`r${i}`} style={{ position: 'absolute', left: right.x + w + 1, top: right.y + w * 0.15, width: bar, height: w * 0.7, borderRadius: bar, backgroundColor: HEX_CPU }} />
    );
  }

  const board = (
    <View testID="hex-board" accessibilityLabel={fmt(labels, text.a11yBoard, { cpu: labels.computer })} onLayout={room.onBoardLayout} style={{ width: boardW, height: boardH }}>
      {skin ? <View style={{ position: 'absolute', left: 0, top: 0 }}>{skin.draw('board', boardW, boardH, { n, cell: w, pad, up: 1 })}</View> : edges}
      {state.board.map((v, cell) => {
        const { x, y } = at(cell);
        const who = v > 0 ? text.a11yYours : v < 0 ? fmt(labels, text.a11yTheirs, { cpu: labels.computer }) : labels.a11yEmpty;
        return (
          <Cell
            key={cell}
            cell={cell}
            value={v}
            x={x}
            y={y}
            w={w}
            label={`${hexCellName(n, cell)}, ${who}${chain.has(cell) ? `, ${text.a11yChain}` : ''}`}
            last={cell === last}
            chain={chain.has(cell)}
            disabled={disabled}
            tile={tile}
            onTap={pick.tap}
          />
        );
      })}
    </View>
  );

  const actions = canSwap ? <Button label={text.swap} variant="primary" compact onPress={() => dispatch('SWAP', {})} testID="hex-swap" /> : null;

  return (
    <GridShell
      theme={theme}
      room={room}
      stats={
        <>
          <Stat label={text.stones} value={youStones} align={align} />
          <Stat label={text.level} value={levelName(labels, state.level)} align={align} />
        </>
      }
      status={status}
      urgent={canSwap}
      statusKey={state.plies}
      board={board}
      actions={actions}
    />
  );
}
