import React, { CSSProperties, memo, useCallback, useEffect, useMemo, useState } from 'react';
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
import { Pop, row, Stat, typeStyle, useLand, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { boardWidth, GridShell, levelName } from './ticTacToe/shell';

const CHESS_ID = 'game_chess_001';
const BOARD_MAX = 600;
const PROMO_KINDS = [5, 4, 3, 2];

/** A chess piece drawn from the shared silhouettes. */
export function ChessPiece({ piece, size }: { piece: number; size: number }) {
  const skin = useSkin(CHESS_ID);
  if (skin) return skin.draw('piece', size, size, { kind: Math.abs(piece), white: piece > 0 });
  return <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden style={{ display: 'block' }} dangerouslySetInnerHTML={{ __html: chessPieceSvg(piece, piece > 0) }} />;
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
  cursor: boolean;
  disabled: boolean;
  slide: { dx: number; dy: number; key: number } | null;
  onTap: (sq: number) => void;
}

const Square = memo(function Square({ sq, piece, x, y, size, shade, ink, theme, label, file, rank, open, picked, target, last, check, cursor, disabled, slide, onTap }: SquareProps) {
  const c = theme.colors;
  const ref = useLand<HTMLSpanElement>(piece !== 0, { from: 'none', slide });
  const tint = picked ? alpha(c.focus, 0.45) : last ? alpha(c.warning, 0.32) : 'transparent';
  const style: CSSProperties = {
    position: 'absolute',
    left: x,
    top: y,
    width: size,
    height: size,
    padding: 0,
    border: 'none',
    borderRadius: 0,
    background: shade,
    boxShadow: cursor ? `inset 0 0 0 3px ${c.focus}` : check ? `inset 0 0 0 3px ${c.danger}` : 'none',
    cursor: open && !disabled ? 'pointer' : 'default',
    touchAction: 'manipulation',
  };
  const coord = { position: 'absolute' as const, fontSize: Math.max(8, Math.round(size * 0.17)), lineHeight: 1, color: ink, fontWeight: 600, pointerEvents: 'none' as const };
  return (
    <button type="button" className="sg-chess-sq" data-testid={`chess-sq-${sq}`} aria-label={label} aria-pressed={picked || undefined} tabIndex={-1} disabled={disabled || !open} onClick={() => onTap(sq)} style={style}>
      <span aria-hidden style={{ position: 'absolute', inset: 0, background: tint }} />
      {check ? <span aria-hidden style={{ position: 'absolute', inset: 0, background: `radial-gradient(circle, ${alpha(c.danger, 0.55)} 20%, transparent 72%)` }} /> : null}
      {rank ? <span style={{ ...coord, left: 3, top: 3 }}>{rank}</span> : null}
      {file ? <span style={{ ...coord, right: 3, bottom: 3 }}>{file}</span> : null}
      {piece ? (
        <span ref={ref} style={{ position: 'absolute', inset: size * 0.06, display: 'grid', placeItems: 'center', zIndex: slide ? 2 : 1 }}>
          <ChessPiece piece={piece} size={size * 0.88} />
        </span>
      ) : null}
      {target ? (
        piece ? (
          <span aria-hidden style={{ position: 'absolute', inset: 2, borderRadius: '50%', border: `${Math.max(3, size * 0.08)}px solid ${alpha('#1c1a17', 0.35)}`, zIndex: 3 }} />
        ) : (
          <span aria-hidden style={{ position: 'absolute', left: '50%', top: '50%', width: size * 0.3, height: size * 0.3, marginLeft: -size * 0.15, marginTop: -size * 0.15, borderRadius: '50%', background: alpha('#1c1a17', 0.32), zIndex: 3 }} />
        )
      ) : null}
    </button>
  );
});

const HOVER_CSS = `@media (hover: hover) and (pointer: fine) { .sg-chess-sq:not(:disabled):hover { filter: brightness(1.08); } }`;

/** The pieces one side has lost, small, in a row. */
function LostRow({ kinds, white, label, size }: { kinds: number[]; white: boolean; label: string; size: number }) {
  if (!kinds.length) return null;
  return (
    <div role="img" aria-label={label} style={row(0, { flexWrap: 'wrap', alignItems: 'center' })}>
      {kinds.map((k, i) => (
        <span key={i} style={{ marginRight: -size * 0.3 }}>
          <ChessPiece piece={white ? k : -k} size={size} />
        </span>
      ))}
    </div>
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
  const layout = chessLayout(state.you);
  const pick = usePointPick(paths, play, state.plies, layout, !!promo);
  useGameEvents(state, chessEvents, 'move');
  useGameKeys((e) => {
    if (promo) {
      if (e.key === 'Escape') {
        setPromo(null);
        return true;
      }
      return false;
    }
    return pick.onKey(e.key);
  }, !paused && !ended);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, CHESS_ID);
  const skin = useSkin(CHESS_ID);
  const width = boardWidth(room);
  const cell = width / 8;
  const disabled = off || pick.locked || !!promo;
  const light = skin ? skin.color('lightSquare') : mix(accent, '#f1e7d3', 0.84);
  const dark = skin ? skin.color('darkSquare') : mix(accent, '#9a7752', 0.62);
  const last = state.lastMoves[state.lastMoves.length - 1];
  const checkSq = state.check && !state.over ? state.board.indexOf(6 * state.side) : -1;
  const status = promo ? text.pickPromotion : pb.busy ? labels.computerMoving : chessStatus(state, labels);
  const align = room.wide ? 'left' : 'center';
  const lost = chessCaptured(state);
  const pos = (sq: number) => {
    const col = state.you === 1 ? sq & 7 : 7 - (sq & 7);
    const r = state.you === 1 ? sq >> 3 : 7 - (sq >> 3);
    return { x: col * cell, y: r * cell, col, r };
  };

  const board = (
    <div ref={room.board} role="grid" aria-label={text.a11yBoard} data-testid="chess-board" style={{ position: 'relative', width, height: width, borderRadius: theme.radii.sm, overflow: skin ? 'visible' : 'hidden', flex: 'none', userSelect: 'none', boxShadow: skin ? 'none' : `0 0 0 2px ${alpha(dark, 0.9)}`, isolation: 'isolate' }}>
      {skin?.behind('board', width)}
      <style>{HOVER_CSS}</style>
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
            cursor={!disabled && pick.cursor === sq}
            disabled={disabled}
            slide={slide}
            onTap={pick.tap}
          />
        );
      })}
      {promo ? (
        <div role="dialog" aria-label={text.pickPromotion} style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: alpha('#000000', 0.35), zIndex: 5 }}>
          <Pop trigger={promo[0].from}>
            <div style={{ ...row(theme.spacing.sm, { alignItems: 'center' }), background: c.surface, padding: theme.spacing.sm, borderRadius: theme.radii.md }}>
              {PROMO_KINDS.map((kind, i) => {
                const choice = promo.find((m) => m.promo === kind);
                if (!choice) return null;
                return (
                  <button
                    key={kind}
                    type="button"
                    autoFocus={i === 0}
                    data-testid={`chess-promo-${kind}`}
                    aria-label={fmt(labels, text.promote, { piece: chessPieceName(text, kind) })}
                    onClick={() => {
                      setPromo(null);
                      dispatch('MOVE', chessMovePayload(choice));
                    }}
                    style={{ width: cell * 1.05, height: cell * 1.05, padding: 2, border: `2px solid ${alpha(accent, 0.6)}`, borderRadius: theme.radii.sm, background: light, cursor: 'pointer' }}
                  >
                    <ChessPiece piece={kind * state.you} size={cell * 0.9} />
                  </button>
                );
              })}
              <button type="button" onClick={() => setPromo(null)} style={{ ...typeStyle(theme, theme.typography.caption), border: 'none', background: 'transparent', color: c.textMuted, cursor: 'pointer', padding: theme.spacing.xs }}>
                {text.cancel}
              </button>
            </div>
          </Pop>
        </div>
      ) : null}
    </div>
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
      hint={labels.boardKeysHint}
      actions={
        theirs.length || mine.length ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: room.wide ? 'flex-start' : 'center' }}>
            <LostRow kinds={theirs} white={state.you !== 1} label={fmt(labels, text.a11yLost, { colour: colourName(state.you !== 1) })} size={capturedSize} />
            <LostRow kinds={mine} white={state.you === 1} label={fmt(labels, text.a11yLost, { colour: colourName(state.you === 1) })} size={capturedSize} />
          </div>
        ) : null
      }
    />
  );
}
