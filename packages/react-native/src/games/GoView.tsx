import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { GO_GAME_ID, goLegalPoints, GoState, goStarPoints } from '@sagegames/game-go';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  goEvents,
  goFrames,
  goInAtari,
  goLayout,
  goOrderedMoves,
  goPointName,
  goResultLine,
  goStatus,
  goText,
  mix,
  SageTheme,
  useGameEvents,
  usePlayback,
  usePointPick,
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, Land, Pulse, Stat, useBoardFit, useMotion } from '../ui/primitives';
import { fitWidth, GridShell, levelName } from './TicTacToe/Shell';

const BOARD_MAX = 680;

interface PointProps {
  point: number;
  colour: number;
  x: number;
  y: number;
  size: number;
  theme: SageTheme;
  label: string;
  open: boolean;
  last: boolean;
  danger: boolean;
  dead: boolean;
  doomed: boolean;
  area: number;
  disabled: boolean;
  onTap: (point: number) => void;
}

const Point = memo(function Point({ point, colour, x, y, size, theme, label, open, last, danger, dead, doomed, area, disabled, onTap }: PointProps) {
  const c = theme.colors;
  const stone = Math.round(size * 0.92);
  const skin = useSkin(GO_GAME_ID);
  const mark = Math.max(4, Math.round(stone * 0.3));
  const square =
    area !== 0 ? <View style={{ position: 'absolute', width: mark, height: mark, backgroundColor: area > 0 ? '#111317' : '#f4f5f7', borderWidth: 1, borderColor: 'rgba(0,0,0,0.4)' }} /> : null;
  return (
    <Pressable
      testID={`go-pt-${point}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || !open }}
      disabled={disabled || !open}
      onPress={() => onTap(point)}
      style={{
        position: 'absolute',
        left: x - size / 2,
        top: y - size / 2,
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: size,
        borderWidth: danger ? 2 : 0,
        borderColor: c.danger,
      }}
    >
      {colour !== 0 ? (
        <Land present={colour !== 0} from="above">
          <Pulse active={danger}>
            <View
              style={{
                width: stone,
                height: stone,
                borderRadius: stone,
                opacity: doomed ? 0.4 : dead ? 0.45 : 1,
                backgroundColor: skin ? 'transparent' : colour > 0 ? '#16181d' : '#eef0f3',
                borderWidth: skin ? 0 : 1,
                borderColor: alpha('#000000', 0.3),
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {skin?.behind('piece', stone, stone, { black: colour > 0 })}
              {last ? <View style={{ width: mark, height: mark, borderRadius: mark, borderWidth: 2, borderColor: colour > 0 ? '#ffffff' : '#16181d' }} /> : null}
              {dead ? square : null}
            </View>
          </Pulse>
        </Land>
      ) : (
        square
      )}
    </Pressable>
  );
});

export function GoView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<GoState>) {
  const motion = useMotion();
  const pb = usePlayback(real, goFrames, motion.reduced);
  const state = pb.state;
  const text = goText(labels);
  const size = state.size;
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : goOrderedMoves(state, goLegalPoints(state))), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { point: path[0] }), [dispatch]);
  const pass = useCallback(() => dispatch('PASS', {}), [dispatch]);
  const pick = usePointPick(moves, play, state.plies, goLayout(size));
  const { events, seq } = useGameEvents(state, goEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const accent = gameAccent(theme, GO_GAME_ID);
  const skin = useSkin(GO_GAME_ID);
  const width = fitWidth(room);
  const cell = width / size;
  const at = (i: number) => cell / 2 + i * cell;
  const span = at(size - 1) - at(0);
  const disabled = off || pick.locked;
  const open = useMemo(() => new Set(moves.map((m) => m[0])), [moves]);
  const atari = useMemo(() => new Set(state.over ? [] : goInAtari(state)), [state]);
  const dead = useMemo(() => new Set(state.count?.dead ?? []), [state.count]);
  const stars = useMemo(() => goStarPoints(size), [size]);
  const last = state.lastMoves[state.lastMoves.length - 1]?.point ?? -1;
  const status = pb.busy ? labels.computerMoving : state.over ? goResultLine(state, labels) : goStatus(state, labels);
  const colourOf = (v: number) => (v === 0 ? 0 : (v === 1) === state.black ? 1 : -1);
  const who = (v: number, p: number) => (v === 0 ? labels.a11yEmpty : `${colourOf(v) > 0 ? text.a11yBlack : text.a11yWhite}${dead.has(p) ? `, ${text.a11yDead}` : ''}`);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const ink = alpha('#3b2a14', 0.78);
  const took = findEvent(events, 'piecesCaptured');

  const board = (
    <View
      testID="go-board"
      accessibilityLabel={fmt(labels, text.a11yBoard, { size })}
      onLayout={room.onBoardLayout}
      style={{ width, height: width, borderRadius: theme.radii.md, backgroundColor: skin ? 'transparent' : mix(accent, '#e3bd7a', 0.7) }}
    >
      {skin?.behind('board', width, width, { n: size, stars: stars.join(' ') })}
      {Array.from({ length: skin ? 0 : size }, (_, i) => (
        <React.Fragment key={i}>
          <View style={{ position: 'absolute', left: at(0), top: at(i) - 0.5, width: span, height: 1, backgroundColor: ink }} />
          <View style={{ position: 'absolute', top: at(0), left: at(i) - 0.5, height: span, width: 1, backgroundColor: ink }} />
        </React.Fragment>
      ))}
      {(skin ? [] : stars).map((p) => {
        const r = Math.max(2, cell * 0.1);
        return <View key={`s${p}`} style={{ position: 'absolute', left: at(p % size) - r, top: at(Math.floor(p / size)) - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: ink }} />;
      })}
      {state.board.map((v, p) => (
        <Point
          key={p}
          point={p}
          colour={colourOf(v)}
          x={at(p % size)}
          y={at(Math.floor(p / size))}
          size={cell}
          theme={theme}
          label={`${goPointName(size, p)}, ${who(v, p)}`}
          open={open.has(p)}
          last={p === last}
          danger={atari.has(p)}
          dead={dead.has(p)}
          doomed={pb.doomed.has(p)}
          area={state.count ? colourOf(state.count.owners[p]) : 0}
          disabled={disabled}
          onTap={pick.tap}
        />
      ))}
      <FloatUp trigger={took ? seq : null} text={took && took.kind === 'piecesCaptured' ? `+${took.pieces}` : ''} color={c.success} style={{ top: '6%', right: '8%' }} />
    </View>
  );

  return (
    <GridShell
      theme={theme}
      room={room}
      stats={
        <>
          <Stat label={text.captured} value={state.captured[0]} align={align} icon="star" />
          <Stat label={text.lost} value={state.captured[1]} align={align} />
          <Stat label={text.level} value={levelName(labels, state.level)} align={align} />
        </>
      }
      status={status}
      urgent={atari.size > 0 && !state.over}
      statusKey={state.plies}
      board={board}
      actions={state.over ? null : <Button compact variant="secondary" label={text.pass} accessibilityLabel={text.passA11y} onPress={pass} disabled={off} />}
    />
  );
}
