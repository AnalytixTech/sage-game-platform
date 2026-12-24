import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { chessCaptured, chessMovePayload, ChessMoveChoice, chessPlayerMoves, ChessState } from '@sagegames/game-chess';
import {
  alpha,
  chessEvents,
  chessFrames,
  chessLayout,
  chessLeadText,
  chessPaths,
  chessPieceName,
  chessPieceSvg,
  chessPieceSymbol,
  chessSquareLabel,
  chessStatus,
  chessText,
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
import { Land, Pop, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { fitWidth, GridShell, levelName } from './TicTacToe/Shell';

const CHESS_ID = 'game_chess_001';
const BOARD_MAX = 600;
const PROMO_KINDS = [5, 4, 3, 2];

/** react-native-svg draws the pieces when the app has it; otherwise the chess symbols stand in. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let SvgXml: React.ComponentType<any> | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  SvgXml = require('react-native-svg').SvgXml ?? null;
} catch {
  SvgXml = null;
}

export function ChessPiece({ piece, size }: { piece: number; size: number }) {
  const skin = useSkin(CHESS_ID);
  if (skin) return skin.draw('piece', size, size, { kind: Math.abs(piece), white: piece > 0 });
  if (SvgXml) return <SvgXml xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">${chessPieceSvg(piece, piece > 0)}</svg>`} width={size} height={size} />;
  return (
    <Text
      style={{
        fontSize: Math.round(size * 0.78),
        lineHeight: Math.round(size * 0.95),
        color: piece > 0 ? '#fbf7ee' : '#2b2723',
        textShadowColor: piece > 0 ? '#2b2723' : '#efe7d6',
        textShadowRadius: 2,
        textShadowOffset: { width: 0, height: 0 },
      }}
    >
      {chessPieceSymbol(piece)}
    </Text>
  );
}

interface SquareProps {
  sq: number;
  piece: number;
  x: number;
  y: number;
  size: number;
  shade: string;
  ink: string;
  theme: SageTheme;
  label: string;
  file: string | null;
  rank: string | null;
  open: boolean;
  picked: boolean;
  target: boolean;
  last: boolean;
  check: boolean;
  disabled: boolean;
  slide: { dx: number; dy: number; key: number } | null;
  onTap: (sq: number) => void;
}

const Square = memo(function Square({ sq, piece, x, y, size, shade, ink, theme, label, file, rank, open, picked, target, last, check, disabled, slide, onTap }: SquareProps) {
  const c = theme.colors;
  const tint = picked ? alpha(c.focus, 0.45) : last ? alpha(c.warning, 0.32) : 'transparent';
  const coord = { position: 'absolute' as const, fontSize: Math.max(8, Math.round(size * 0.17)), color: ink, fontWeight: '600' as const };
  return (
    <Pressable
      testID={`chess-sq-${sq}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || !open, selected: picked }}
      disabled={disabled || !open}
      onPress={() => onTap(sq)}
      style={{ position: 'absolute', left: x, top: y, width: size, height: size, backgroundColor: shade, zIndex: slide ? 2 : 1 }}
    >
      <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: tint, borderWidth: check ? 3 : 0, borderColor: c.danger }} />
      {rank ? <Text style={[coord, { left: 3, top: 2 }]}>{rank}</Text> : null}
      {file ? <Text style={[coord, { right: 3, bottom: 1 }]}>{file}</Text> : null}
      {piece ? (
        <Land present={piece !== 0} slide={slide} style={{ position: 'absolute', left: size * 0.06, top: size * 0.06, width: size * 0.88, height: size * 0.88, alignItems: 'center', justifyContent: 'center' }}>
          <ChessPiece piece={piece} size={size * 0.88} />
        </Land>
      ) : null}
      {target ? (
        piece ? (
          <View style={{ position: 'absolute', left: 2, top: 2, right: 2, bottom: 2, borderRadius: size, borderWidth: Math.max(3, size * 0.08), borderColor: alpha('#1c1a17', 0.35) }} />
        ) : (
          <View style={{ position: 'absolute', left: size * 0.35, top: size * 0.35, width: size * 0.3, height: size * 0.3, borderRadius: size, backgroundColor: alpha('#1c1a17', 0.32) }} />
        )
      ) : null}
    </Pressable>
  );
});

function LostRow({ kinds, white, label, size }: { kinds: number[]; white: boolean; label: string; size: number }) {
  if (!kinds.length) return null;
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
      {kinds.map((k, i) => (
        <View key={i} style={{ marginRight: -size * 0.3 }}>
          <ChessPiece piece={white ? k : -k} size={size} />
        </View>
      ))}
    </View>
  );
}

export function ChessView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<ChessState>) {
  const motion = useMotion();
  const pb = usePlayback(real, chessFrames, motion.reduced);
  const state = pb.state;
  const text = chessText(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const choices = useMemo(() => (off ? [] : chessPlayerMoves(state)), [state, off]);
  const paths = useMemo(() => chessPaths(choices), [choices]);
  const [promo, setPromo] = useState<ChessMoveChoice[] | null>(null);
  useEffect(() => setPromo(null), [state.plies]);
  const play = useCallback(
    (path: number[]) => {
      const found = choices.filter((m) => m.from === path[0] && m.target === path[1]);
      if (found.length > 1) setPromo(found);
      else if (found.length === 1) dispatch('MOVE', chessMovePayload(found[0]));
    },
    [choices, dispatch]
  );
  const pick = usePointPick(paths, play, state.plies, chessLayout(state.you), !!promo);
  useGameEvents(state, chessEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const accent = gameAccent(theme, CHESS_ID);
  const skin = useSkin(CHESS_ID);
  const width = fitWidth(room);
  const cell = width / 8;
  const disabled = off || pick.locked || !!promo;
  const light = skin ? skin.color('lightSquare') : mix(accent, '#f1e7d3', 0.84);
  const dark = skin ? skin.color('darkSquare') : mix(accent, '#9a7752', 0.62);
  const last = state.lastMoves[state.lastMoves.length - 1];
  const checkSq = state.check && !state.over ? state.board.indexOf(6 * state.side) : -1;
  const status = promo ? text.pickPromotion : pb.busy ? labels.computerMoving : chessStatus(state, labels);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const lost = chessCaptured(state);
  const pos = (sq: number) => {
    const col = state.you === 1 ? sq & 7 : 7 - (sq & 7);
    const r = state.you === 1 ? sq >> 3 : 7 - (sq >> 3);
    return { x: col * cell, y: r * cell, col, r };
  };

  const board = (
    <View testID="chess-board" accessibilityLabel={text.a11yBoard} onLayout={room.onBoardLayout} style={{ width, height: width, borderRadius: theme.radii.sm, overflow: skin ? 'visible' : 'hidden', borderWidth: skin ? 0 : 2, borderColor: dark }}>
      {skin?.behind('board', width)}
      {state.board.map((piece, sq) => {
        const { x, y, col, r } = pos(sq);
        const isLight = ((sq >> 3) + (sq & 7)) % 2 === 0;
        const slide = last && last.to === sq && piece ? { dx: pos(last.from).x - x, dy: pos(last.from).y - y, key: state.plies } : null;
        return (
          <Square
            key={sq}
            sq={sq}
            piece={piece}
            x={x}
            y={y}
            size={cell}
            shade={skin ? 'transparent' : isLight ? light : dark}
            ink={isLight ? dark : light}
            theme={theme}
            label={chessSquareLabel(text, labels, sq, piece)}
            file={r === 7 ? 'abcdefgh'[sq & 7] : null}
            rank={col === 0 ? String(8 - (sq >> 3)) : null}
            open={!disabled && (pick.path.length ? pick.targets.has(sq) || pick.sources.has(sq) : pick.sources.has(sq))}
            picked={pick.path[0] === sq}
            target={pick.targets.has(sq) && pick.path.length > 0}
            last={!!last && (last.from === sq || last.to === sq)}
            check={sq === checkSq}
            disabled={disabled}
            slide={slide}
            onTap={pick.tap}
          />
        );
      })}
      {promo ? (
        <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha('#000000', 0.35), zIndex: 5 }}>
          <Pop trigger={promo[0].from}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, backgroundColor: c.surface, padding: theme.spacing.sm, borderRadius: theme.radii.md }}>
              {PROMO_KINDS.map((kind) => {
                const choice = promo.find((m) => m.promo === kind);
                if (!choice) return null;
                return (
                  <Pressable
                    key={kind}
                    testID={`chess-promo-${kind}`}
                    accessibilityRole="button"
                    accessibilityLabel={fmt(labels, text.promote, { piece: chessPieceName(text, kind) })}
                    onPress={() => {
                      setPromo(null);
                      dispatch('MOVE', chessMovePayload(choice));
                    }}
                    style={{ width: cell * 1.05, height: cell * 1.05, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: alpha(accent, 0.6), borderRadius: theme.radii.sm, backgroundColor: light }}
                  >
                    <ChessPiece piece={kind * state.you} size={cell * 0.9} />
                  </Pressable>
                );
              })}
              <Pressable accessibilityRole="button" accessibilityLabel={text.cancel} onPress={() => setPromo(null)} style={{ padding: theme.spacing.xs }}>
                <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{text.cancel}</Text>
              </Pressable>
            </View>
          </Pop>
        </View>
      ) : null}
    </View>
  );

  const capturedSize = Math.max(16, Math.min(24, cell * 0.38));
  const theirs = state.you === 1 ? lost.black : lost.white;
  const mine = state.you === 1 ? lost.white : lost.black;
  const colourName = (white: boolean) => (white ? text.white : text.black);

  return (
    <GridShell
      theme={theme}
      room={room}
      stats={
        <>
          <Stat label={text.youPlay} value={colourName(state.you === 1)} align={align} />
          <Stat label={text.moves} value={state.moves} align={align} />
          <Stat label={text.lead} value={chessLeadText(state, labels)} align={align} />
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
            <LostRow kinds={theirs} white={state.you !== 1} label={fmt(labels, text.a11yLost, { colour: colourName(state.you !== 1) })} size={capturedSize} />
            <LostRow kinds={mine} white={state.you === 1} label={fmt(labels, text.a11yLost, { colour: colourName(state.you === 1) })} size={capturedSize} />
          </View>
        ) : null
      }
    />
  );
}
