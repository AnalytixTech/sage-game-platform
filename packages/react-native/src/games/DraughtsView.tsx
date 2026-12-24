import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { DraughtsPiece, DraughtsState } from '@sagegames/game-draughts';
import {
  alpha,
  draughtsEvents,
  draughtsSquareName,
  draughtsStatus,
  findEvent,
  gameAccent,
  GameViewProps,
  mix,
  SageTheme,
  useDraughts,
  draughtsFrames,
  useGameEvents,
  useGraphics,
  usePlayback,
  defaultLabels,
  fmt,
  SageLabels,
} from '@sagegames/react-headless';
import { FloatUp, gradientStyle, Land, Pop, shadowStyle, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';

const DRAUGHTS_ID = 'game_draughts_001';
const BOARD_MAX = 720;
/** Smallest square side, so pieces stay easy to tap on a 10x10 board. */
const MIN_SQUARE = 30;
const PEARL = '#f7f6f8';

interface SquareProps {
  labels?: SageLabels;
  sq: number;
  name: string;
  piece: DraughtsPiece;
  size: number;
  theme: SageTheme;
  dark: string;
  movable: boolean;
  selected: boolean;
  target: boolean;
  jumped: boolean;
  /** Where this square's piece slides in from, in points, while a move plays back. */
  slide?: { dx: number; dy: number; key: number } | null;
  last: 'you' | 'cpu' | null;
  disabled: boolean;
  onTap: (sq: number) => void;
}

/** One dark square and its piece. Memoised so a move only redraws the squares that changed. */
const Square = memo(function Square({ labels = defaultLabels, sq, name, piece, size, theme, dark, movable, selected, target, jumped, slide = null, last, disabled, onTap }: SquareProps) {
  const c = theme.colors;
  const mine = piece > 0;
  const king = piece === 2 || piece === -2;
  const pieceSize = Math.round(size * 0.78);
  const who =
    piece === 0 ? labels.a11yEmpty : mine ? (king ? labels.a11yYourKing : labels.a11yYourPiece) : king ? labels.a11yComputerKing : labels.a11yComputerPiece;
  return (
    <Pressable
      testID={`draughts-sq-${sq}`}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${who}${target ? `, ${labels.a11yMoveHere}` : ''}`}
      accessibilityState={{ disabled, selected }}
      aria-selected={selected}
      disabled={disabled}
      onPress={() => onTap(sq)}
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: last ? mix(dark, last === 'cpu' ? c.text : c.primary, 0.3) : dark,
        // A sliding piece passes over the squares between, so draw it above them.
        zIndex: slide ? 2 : 0,
      }}
    >
      <Land present={piece !== 0} from={mine ? 'below' : 'above'} slide={slide}>
      {piece !== 0 && (
        <View
          style={[
            {
              width: pieceSize,
              height: pieceSize,
              borderRadius: pieceSize / 2,
              borderWidth: 2,
              borderColor: selected ? c.primary : movable ? alpha(c.primary, 0.7) : alpha('#000000', 0.2),
              alignItems: 'center',
              justifyContent: 'center',
              opacity: jumped ? 0.35 : 1,
              transform: [{ translateY: selected ? -3 : 0 }, { scale: selected ? 1.06 : 1 }],
            },
            mine ? gradientStyle([c.primary, c.primaryAlt]) : { backgroundColor: PEARL },
          ]}
        >
          <Land present={king}>
            {king && <Text style={{ color: mine ? '#ffffff' : '#1f2937', fontSize: Math.round(pieceSize * 0.5), lineHeight: Math.round(pieceSize * 0.62) }}>♛</Text>}
          </Land>
        </View>
      )}
      </Land>
      {target && piece === 0 && (
        <View style={{ width: Math.max(10, size * 0.3), height: Math.max(10, size * 0.3), borderRadius: size, backgroundColor: alpha(c.primary, 0.75) }} />
      )}
    </Pressable>
  );
});

export function DraughtsView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<DraughtsState>) {
  const motion = useMotion();
  const graphics = useGraphics(DRAUGHTS_ID);
  const RichBoard = graphics?.art.Board;

  // Your move and the computer's reply, played back square by square.
  const pb = usePlayback(real, draughtsFrames, motion.reduced);
  const state = pb.state;
  const board = useDraughts(state, dispatch, { paused: paused || pb.busy, ended });
  const { events, seq } = useGameEvents(state, draughtsEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const accent = gameAccent(theme, DRAUGHTS_ID);

  const n = state.size;
  const frame = 6;
  // A square board that fits both across and down, but squares never go below MIN_SQUARE:
  // on a short landscape phone the page scrolls a little instead.
  const side = Math.min(room.width, Math.max(room.height, n * MIN_SQUARE + frame * 2));
  const cell = Math.max(24, Math.floor((side - frame * 2) / n));
  const boardSide = cell * n + frame * 2;
  const light = mix(accent, c.surface, 0.82);
  const dark = mix(accent, c.surfaceAlt, 0.42);

  const youGain = findEvent(events, 'piecesCaptured');
  const crowned = findEvent(events, 'crowned');
  const status = pb.busy ? labels.computerMoving : draughtsStatus(state, board, labels);
  const disabled = paused || ended || board.locked || state.over || pb.busy;
  const lastSquares = new Map<number, 'you' | 'cpu'>();
  for (const m of [board.lastYou, board.lastCpu]) if (m) [m.from, ...m.path].forEach((sq) => lastSquares.set(sq, m.by));

  const rows: React.ReactNode[] = [];
  for (let r = 0; r < n; r++) {
    const cells: React.ReactNode[] = [];
    for (let col = 0; col < n; col++) {
      const sq = r * n + col;
      if ((r + col) % 2 === 0) {
        cells.push(<View key={sq} style={{ width: cell, height: cell, backgroundColor: light }} />);
        continue;
      }
      cells.push(
        <Square
          labels={labels}
          key={sq}
          sq={sq}
          name={draughtsSquareName(n, sq)}
          piece={state.board[sq]}
          size={cell}
          theme={theme}
          dark={dark}
          movable={board.selected === null && board.movable.has(sq)}
          selected={board.selected === sq}
          target={board.targets.has(sq)}
          jumped={board.jumped.has(sq) || pb.doomed.has(sq)}
          slide={
            pb.slide && pb.slide.to === sq
              ? { dx: ((pb.slide.from % n) - col) * cell, dy: (Math.floor(pb.slide.from / n) - r) * cell, key: pb.slide.key }
              : null
          }
          last={lastSquares.get(sq) ?? null}
          disabled={disabled}
          onTap={board.tap}
        />
      );
    }
    rows.push(
      <View key={r} style={{ flexDirection: 'row', zIndex: pb.slide && Math.floor(pb.slide.to / n) === r ? 2 : 0 }}>
        {cells}
      </View>
    );
  }

  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={labels.you} value={state.captured[0]} align={room.wide ? 'flex-start' : 'center'} icon="star" />
      <Stat label={labels.moves} value={state.moves} align={room.wide ? 'flex-start' : 'center'} />
      <Stat label={labels.computer} value={state.captured[1]} align={room.wide ? 'flex-start' : 'center'} />
    </View>
  );
  const statusEl = status ? (
    <Pop trigger={crowned ? seq : null}>
      <Text
        style={[typeStyle(theme, theme.typography.body), { color: board.mustCapture && board.selected === null ? c.warning : c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}
        accessibilityLiveRegion="polite"
      >
        {crowned ? `${labels.crowned} ${status}` : status}
      </Text>
    </Pop>
  ) : null;

  const boardEl = graphics && RichBoard ? (
    <View onLayout={room.onBoardLayout}>
      <RichBoard state={state} model={board} playback={pb} look={graphics.look} animation={graphics.animation} motion={motion} theme={theme} labels={labels} width={room.width} height={room.height} wide={room.wide} disabled={disabled} />
      <FloatUp trigger={youGain ? seq : null} text={youGain ? `+${youGain.pieces}` : ''} color={c.success} style={{ top: '8%', right: '10%' }} />
    </View>
  ) : (
    <View
      testID="draughts-board"
      onLayout={room.onBoardLayout}
      style={[{ width: boardSide, height: boardSide, padding: frame, borderRadius: theme.radii.lg, backgroundColor: mix(accent, c.surface, 0.3), overflow: 'hidden' }, shadowStyle(theme, 'md')]}
    >
      {rows}
      <FloatUp trigger={youGain ? seq : null} text={youGain ? `+${youGain.pieces}` : ''} color={c.success} style={{ top: '8%', right: '10%' }} />
    </View>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {boardEl}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {statusEl}
        </View>
      </View>
    );
  }

  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {statusEl}
      {boardEl}
    </View>
  );
}
