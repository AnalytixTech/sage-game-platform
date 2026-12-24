import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BACKGAMMON_BAR, BACKGAMMON_OFF, backgammonPips, BackgammonState } from '@sagegames/game-backgammon';
import {
  alpha,
  BACKGAMMON_CHECKER_COLOURS,
  BACKGAMMON_GEOMETRY as G,
  BACKGAMMON_ID,
  backgammonDiceShown,
  backgammonEvents,
  backgammonFrames,
  backgammonPointName,
  backgammonPointX,
  backgammonSpot,
  backgammonStatus,
  backgammonStepSpots,
  backgammonTargets,
  backgammonText,
  backgammonTopPoint,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  SageTheme,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, Pop, row, Shake, stack, Stat, typeStyle, useLand, useMotion } from '../ui';
import { Die } from './dice';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';

const BOARD_MAX = 760;
const POINT_LEN = 4.6;

const CSS = `
.sg-bg-hit { touch-action: manipulation; -webkit-tap-highlight-color: transparent; background: transparent; border: 0; padding: 0; }
.sg-bg-hit:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
`;

/** The board drawing: frame, points, bar, trays and point numbers (no checkers). */
const BoardArt = React.memo(function BoardArt({ theme, accent }: { theme: SageTheme; accent: string }) {
  const c = theme.colors;
  const felt = alpha(accent, 0.12);
  const pts: React.ReactNode[] = [];
  for (let i = 0; i < 24; i++) {
    const x = backgammonPointX(i);
    const top = backgammonTopPoint(i);
    const base = top ? G.edge : G.height - G.edge;
    const tip = top ? G.edge + POINT_LEN : G.height - G.edge - POINT_LEN;
    pts.push(<polygon key={i} points={`${x - 0.48},${base} ${x + 0.48},${base} ${x},${tip}`} fill={i % 2 ? alpha(accent, 0.75) : alpha(c.text, 0.32)} />);
    pts.push(
      <text key={`n${i}`} x={x} y={top ? G.edge - 0.04 + 0.0 : G.height - 0.02} fontSize={0.2} textAnchor="middle" fill={alpha(c.text, 0.5)} dominantBaseline={top ? 'hanging' : 'auto'}>
        {i + 1}
      </text>
    );
  }
  return (
    <svg viewBox={`0 0 ${G.width} ${G.height}`} width="100%" height="100%" aria-hidden style={{ display: 'block', position: 'absolute', inset: 0 }}>
      <rect x={0} y={0} width={G.width} height={G.height} rx={0.25} fill={c.surface} />
      <rect x={G.edge} y={G.edge} width={6} height={G.height - 2 * G.edge} fill={felt} />
      <rect x={G.edge + 7} y={G.edge} width={6} height={G.height - 2 * G.edge} fill={felt} />
      <rect x={G.bar - 0.5} y={0} width={1} height={G.height} fill={alpha(c.text, 0.14)} />
      <rect x={G.tray - 0.5} y={G.edge} width={1} height={G.height / 2 - 0.4} rx={0.1} fill={alpha(c.text, 0.08)} />
      <rect x={G.tray - 0.5} y={G.height / 2 + 0.2} width={1} height={G.height / 2 - 0.4} rx={0.1} fill={alpha(c.text, 0.08)} />
      {pts}
      <rect x={0} y={0} width={G.width} height={G.height} rx={0.25} fill="none" stroke={alpha(c.text, 0.25)} strokeWidth={0.05} />
    </svg>
  );
});

/** One checker; `slide` plays it in from where it came while a move plays back. */
function Checker({ x, y, size, side, label, tray, slide }: { x: number; y: number; size: number; side: 0 | 1; label?: string | number; tray?: boolean; slide: { dx: number; dy: number; key: number } | null }) {
  const ref = useLand<HTMLDivElement>(true, { slide });
  const skin = useSkin(BACKGAMMON_ID);
  const col = BACKGAMMON_CHECKER_COLOURS[side];
  const h = tray ? size * 0.3 : size;
  return (
    <div
      ref={ref}
      aria-hidden
      style={{
        position: 'absolute',
        left: x - size / 2,
        top: y - h / 2,
        width: size,
        height: h,
        boxSizing: 'border-box',
        borderRadius: tray ? size * 0.08 : '50%',
        isolation: 'isolate',
        background: skin ? 'none' : col.fill,
        border: skin ? 'none' : `${Math.max(1, Math.round(size * 0.08))}px solid ${col.edge}`,
        boxShadow: tray || skin ? undefined : `inset 0 0 0 ${Math.max(1, Math.round(size * 0.14))}px ${alpha(col.edge, 0.25)}, 0 1px 2px ${alpha('#000000', 0.35)}`,
        color: side === 0 ? '#3b3f4a' : '#f5efe2',
        fontSize: Math.round(size * 0.42),
        fontWeight: 700,
        lineHeight: `${h - 2}px`,
        textAlign: 'center',
        pointerEvents: 'none',
        zIndex: slide ? 3 : 1,
      }}
    >
      {skin?.behind('piece', size, h, { mine: side === 0, side: !!tray })}
      {label}
    </div>
  );
}

export function BackgammonView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<BackgammonState>) {
  const motion = useMotion();
  const pb = usePlayback(real, backgammonFrames, motion.reduced);
  const state = pb.state;
  const text = backgammonText(labels);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => setPicked(null), [real]);
  const idle = !paused && !ended && !state.over && !pb.busy && state.turn === 0;
  const canRoll = idle && state.phase !== 'move';
  const canUndo = idle && state.phase === 'move' && state.steps.length > 0;
  const targets = useMemo(() => (idle && state.phase === 'move' ? backgammonTargets(state) : new Map<number, never[]>()), [idle, state]);
  // A checker on the bar must come in first, so it is picked for you.
  const sel = picked ?? (targets.has(BACKGAMMON_BAR) ? BACKGAMMON_BAR : null);
  const destinations = useMemo(() => new Set((sel !== null ? targets.get(sel) ?? [] : []).map((s) => s.to)), [sel, targets]);
  const { events, seq } = useGameEvents(state, backgammonEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const skin = useSkin(BACKGAMMON_ID);
  const accent = skin ? c.primary : gameAccent(theme, BACKGAMMON_ID);

  const doRoll = useCallback(() => dispatch('ROLL', {}), [dispatch]);
  const doUndo = useCallback(() => dispatch('UNDO', {}), [dispatch]);
  const tap = useCallback(
    (at: number) => {
      if (sel !== null && destinations.has(at)) {
        dispatch('MOVE', { from: sel, to: at });
        setPicked(null);
        return;
      }
      if (targets.has(at)) setPicked(at === picked ? null : at);
      else setPicked(null);
    },
    [sel, destinations, targets, picked, dispatch]
  );

  useGameKeys(
    (e) => {
      if ((e.key === 'r' || e.key === 'R' || ((e.key === ' ' || e.key === 'Enter') && e.target === document.body)) && canRoll) {
        doRoll();
        return true;
      }
      if ((e.key === 'u' || e.key === 'U' || e.key === 'Backspace') && canUndo) {
        doUndo();
        return true;
      }
      if (e.key === 'Escape' && picked !== null) {
        setPicked(null);
        return true;
      }
      return false;
    },
    !paused && !ended
  );

  const width = room.width ? Math.max(BOARD_MIN, Math.min(room.width, Math.max(BOARD_MIN, room.height) * (G.width / G.height))) : 0;
  const unit = width / G.width;
  const height = unit * G.height;
  const status = backgammonStatus(state, labels, pb.busy, sel !== null && picked !== null);
  const hit = findEvent(events, 'piecesCaptured');
  const lost = findEvent(events, 'piecesLost');
  const [myPips, theirPips] = backgammonPips(state);

  // The checker that just moved slides in from where it was.
  const mover: 0 | 1 = pb.by === 'cpu' ? 1 : 0;
  const slideInfo = pb.slide ? backgammonStepSpots(state, mover, { from: pb.slide.from, to: pb.slide.to, die: 0, hit: false }) : null;
  const slideFor = (at: number, side: 0 | 1, k: number, n: number) => {
    if (!pb.slide || !slideInfo || pb.slide.to !== at || side !== mover || k !== n - 1) return null;
    return { dx: (slideInfo.from[0] - slideInfo.to[0]) * unit, dy: (slideInfo.from[1] - slideInfo.to[1]) * unit, key: pb.key };
  };

  const checkers: React.ReactNode[] = [];
  const size = unit * G.checker;
  const stackOf = (at: number, side: 0 | 1, n: number, key: string) => {
    const shown = at === BACKGAMMON_OFF ? n : Math.min(n, 15);
    for (let k = 0; k < shown; k++) {
      const [x, y] = backgammonSpot(at, side, k, n);
      checkers.push(<Checker key={`${key}-${k}`} x={x * unit} y={y * unit} size={size} side={side} tray={at === BACKGAMMON_OFF} label={k === n - 1 && n > 5 && at !== BACKGAMMON_OFF ? n : undefined} slide={slideFor(at, side, k, n)} />);
    }
  };
  state.board.forEach((v, i) => v && stackOf(i, v > 0 ? 0 : 1, Math.abs(v), `p${i}`));
  ([0, 1] as const).forEach((side) => {
    stackOf(BACKGAMMON_BAR, side, state.bar[side], `b${side}`);
    stackOf(BACKGAMMON_OFF, side, state.off[side], `o${side}`);
  });

  // Tap areas: one per point, the bar and your tray.
  const hits: React.ReactNode[] = [];
  const marker = (key: string, x: number, y: number, w: number, h: number, on: 'source' | 'picked' | 'target' | null) =>
    on ? (
      <div
        key={key}
        aria-hidden
        style={{
          position: 'absolute',
          left: x,
          top: y,
          width: w,
          height: h,
          borderRadius: unit * 0.2,
          background: on === 'target' ? alpha(accent, 0.3) : on === 'picked' ? alpha(accent, 0.22) : 'transparent',
          boxShadow: `inset 0 0 0 ${on === 'source' ? 2 : 3}px ${alpha(accent, on === 'source' ? 0.6 : 1)}`,
          pointerEvents: 'none',
          zIndex: 2,
        }}
      />
    ) : null;
  for (let i = 0; i < 24; i++) {
    const x = (backgammonPointX(i) - 0.5) * unit;
    const y = backgammonTopPoint(i) ? G.edge * unit : (G.height - G.edge - POINT_LEN - 0.3) * unit;
    const h = (POINT_LEN + 0.3) * unit;
    const on = destinations.has(i) ? 'target' : sel === i ? 'picked' : targets.has(i) ? 'source' : null;
    const live = destinations.has(i) || targets.has(i);
    hits.push(marker(`m${i}`, x, y, unit, h, on));
    hits.push(
      <button
        key={`h${i}`}
        type="button"
        className="sg-bg-hit"
        data-testid={`backgammon-point-${i}`}
        aria-label={backgammonPointName(state.board, i, labels)}
        aria-pressed={sel === i}
        disabled={!live}
        onClick={() => tap(i)}
        style={{ position: 'absolute', left: x, top: y, width: unit, height: h, cursor: live ? 'pointer' : 'default', color: accent, zIndex: 4 }}
      />
    );
  }
  const barOn = sel === BACKGAMMON_BAR ? 'picked' : targets.has(BACKGAMMON_BAR) ? 'source' : null;
  hits.push(marker('mbar', (G.bar - 0.5) * unit, 0, unit, height / 2, barOn));
  hits.push(
    <button
      key="hbar"
      type="button"
      className="sg-bg-hit"
      data-testid="backgammon-bar"
      aria-label={`${text.barName}, ${fmt(labels, text.yours, { n: state.bar[0] })}`}
      disabled={!targets.has(BACKGAMMON_BAR)}
      onClick={() => tap(BACKGAMMON_BAR)}
      style={{ position: 'absolute', left: (G.bar - 0.5) * unit, top: 0, width: unit, height: height / 2, color: accent, zIndex: 4 }}
    />
  );
  const offLive = destinations.has(BACKGAMMON_OFF);
  hits.push(marker('moff', (G.tray - 0.5) * unit, height / 2, unit, height / 2 - G.edge * unit, offLive ? 'target' : null));
  hits.push(
    <button
      key="hoff"
      type="button"
      className="sg-bg-hit"
      data-testid="backgammon-off"
      aria-label={`${text.offName}, ${fmt(labels, text.yours, { n: state.off[0] })}`}
      disabled={!offLive}
      onClick={() => tap(BACKGAMMON_OFF)}
      style={{ position: 'absolute', left: (G.tray - 0.5) * unit, top: height / 2, width: unit, height: height / 2, cursor: offLive ? 'pointer' : 'default', color: accent, zIndex: 4 }}
    />
  );

  const board = width ? (
    <div ref={room.board} data-testid="backgammon" role="group" aria-label={text.board} style={{ position: 'relative', width, height, flex: 'none', borderRadius: theme.radii.md, isolation: 'isolate', ...(skin ? null : { overflow: 'hidden', boxShadow: `0 2px 10px ${alpha('#000000', 0.18)}` }) }}>
      <style>{CSS}</style>
      {skin ? skin.behind('board', width, height) : <BoardArt theme={theme} accent={accent} />}
      {checkers}
      {hits}
      <FloatUp trigger={hit ? seq : null} text={hit ? '×' : ''} color={c.success} style={{ top: '45%', left: '45%' }} />
    </div>
  ) : (
    <div ref={room.board} />
  );

  const wide = room.wide;
  const moverColour = state.turn === 0 ? accent : c.textMuted;
  const dice = backgammonDiceShown(state);
  const diceEl = (
    <div style={row(theme.spacing.sm, { alignItems: 'center', justifyContent: wide ? 'flex-start' : 'center', flexWrap: 'wrap' })}>
      {dice.length ? (
        dice.map((d, i) => <Die key={i} skin={skin} value={d.value} used={d.used} size={dice.length > 2 ? 36 : 44} theme={theme} rollKey={state.rolls} accent={moverColour} label={`${state.turn === 0 ? labels.you : labels.computer}: ${d.value}`} testId={`backgammon-die-${i}`} />)
      ) : (
        <Die skin={skin} value={null} size={44} theme={theme} label={text.roll} testId="backgammon-die-0" />
      )}
      <Button label={text.roll} onClick={doRoll} disabled={!canRoll} testId="backgammon-roll" />
      <Button label={text.undo} onClick={doUndo} disabled={!canUndo} variant="secondary" compact testId="backgammon-undo" />
    </div>
  );
  const align = wide ? ('left' as const) : ('center' as const);
  const stats = (
    <div style={wide ? row(theme.spacing.lg, { flexWrap: 'wrap' }) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={text.pips} value={`${myPips}–${theirPips}`} align={align} />
      <Pop trigger={findEvent(events, 'scored') ? seq : null}>
        <Stat label={text.off} value={`${state.off[0]}–${state.off[1]}`} align={align} icon="star" />
      </Pop>
      <Shake trigger={lost ? seq : null}>
        <Stat label={text.hits} value={`${state.hits[0]}–${state.hits[1]}`} align={align} />
      </Shake>
      <Stat label={text.turn} value={state.turns} align={align} />
    </div>
  );
  const statusEl = status ? (
    <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: state.turn === 0 && !pb.busy ? c.text : c.textMuted, textAlign: align, minHeight: 22 }}>
      {status}
    </div>
  ) : null;

  if (wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        {board}
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          {stats}
          {diceEl}
          {statusEl}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{text.keysHint}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {diceEl}
      {statusEl}
      {board}
    </div>
  );
}
