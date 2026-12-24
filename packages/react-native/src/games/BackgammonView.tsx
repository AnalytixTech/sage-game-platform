import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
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
import { Button, FloatUp, Land, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { Die } from './Dice';

const BOARD_MAX = 760;
const POINT_LEN = 4.6;

/** The board drawn from plain views: halves, triangle points, bar and trays. */
const BoardArt = React.memo(function BoardArt({ theme, accent, unit }: { theme: SageTheme; accent: string; unit: number }) {
  const c = theme.colors;
  const felt = alpha(accent, 0.12);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: G.width * unit, height: G.height * unit, backgroundColor: c.surface }}>
      <View style={{ position: 'absolute', left: G.edge * unit, top: G.edge * unit, width: 6 * unit, height: (G.height - 2 * G.edge) * unit, backgroundColor: felt }} />
      <View style={{ position: 'absolute', left: (G.edge + 7) * unit, top: G.edge * unit, width: 6 * unit, height: (G.height - 2 * G.edge) * unit, backgroundColor: felt }} />
      <View style={{ position: 'absolute', left: (G.bar - 0.5) * unit, top: 0, width: unit, height: G.height * unit, backgroundColor: alpha(c.text, 0.14) }} />
      <View style={{ position: 'absolute', left: (G.tray - 0.5) * unit, top: G.edge * unit, width: unit, height: (G.height / 2 - 0.4) * unit, borderRadius: 3, backgroundColor: alpha(c.text, 0.08) }} />
      <View style={{ position: 'absolute', left: (G.tray - 0.5) * unit, top: (G.height / 2 + 0.2) * unit, width: unit, height: (G.height / 2 - 0.4) * unit, borderRadius: 3, backgroundColor: alpha(c.text, 0.08) }} />
      {Array.from({ length: 24 }, (_, i) => {
        const top = backgammonTopPoint(i);
        const x = backgammonPointX(i);
        const colour = i % 2 ? alpha(accent, 0.75) : alpha(c.text, 0.32);
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: (x - 0.48) * unit,
              top: top ? G.edge * unit : (G.height - G.edge - POINT_LEN) * unit,
              width: 0,
              height: 0,
              borderLeftWidth: 0.48 * unit,
              borderRightWidth: 0.48 * unit,
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
              ...(top ? { borderTopWidth: POINT_LEN * unit, borderTopColor: colour } : { borderBottomWidth: POINT_LEN * unit, borderBottomColor: colour }),
            }}
          />
        );
      })}
    </View>
  );
});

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
  const sel = picked ?? (targets.has(BACKGAMMON_BAR) ? BACKGAMMON_BAR : null);
  const destinations = useMemo(() => new Set((sel !== null ? targets.get(sel) ?? [] : []).map((s) => s.to)), [sel, targets]);
  const { events, seq } = useGameEvents(state, backgammonEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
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

  const width = Math.floor(Math.min(room.width, room.height * (G.width / G.height)));
  const unit = width / G.width;
  const height = unit * G.height;
  const status = backgammonStatus(state, labels, pb.busy, sel !== null && picked !== null);
  const hit = findEvent(events, 'piecesCaptured');
  const lost = findEvent(events, 'piecesLost');
  const [myPips, theirPips] = backgammonPips(state);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);

  const mover: 0 | 1 = pb.by === 'cpu' ? 1 : 0;
  const slideInfo = pb.slide ? backgammonStepSpots(state, mover, { from: pb.slide.from, to: pb.slide.to, die: 0, hit: false }) : null;
  const slideFor = (at: number, side: 0 | 1, k: number, n: number) => {
    if (!pb.slide || !slideInfo || pb.slide.to !== at || side !== mover || k !== n - 1) return null;
    return { dx: (slideInfo.from[0] - slideInfo.to[0]) * unit, dy: (slideInfo.from[1] - slideInfo.to[1]) * unit, key: pb.key };
  };
  const size = unit * G.checker;
  const checkers: React.ReactNode[] = [];
  const stackOf = (at: number, side: 0 | 1, n: number, key: string) => {
    const col = BACKGAMMON_CHECKER_COLOURS[side];
    const tray = at === BACKGAMMON_OFF;
    const h = tray ? size * 0.3 : size;
    for (let k = 0; k < n; k++) {
      const [x, y] = backgammonSpot(at, side, k, n);
      const slide = slideFor(at, side, k, n);
      checkers.push(
        <Land key={`${key}-${k}`} present slide={slide} style={{ position: 'absolute', left: x * unit - size / 2, top: y * unit - h / 2, width: size, height: h, zIndex: slide ? 3 : 1 }}>
          <View style={{ width: size, height: h, borderRadius: tray ? 2 : size / 2, backgroundColor: skin ? 'transparent' : col.fill, borderWidth: skin ? 0 : Math.max(1, Math.round(size * 0.08)), borderColor: col.edge, alignItems: 'center', justifyContent: 'center' }}>
            {skin?.behind('piece', size, h, { mine: side === 0, side: tray })}
            {k === n - 1 && n > 5 && !tray ? <Text style={{ color: side === 0 ? '#3b3f4a' : '#f5efe2', fontSize: Math.round(size * 0.42), fontWeight: '700' }}>{n}</Text> : null}
          </View>
        </Land>
      );
    }
  };
  state.board.forEach((v, i) => v && stackOf(i, v > 0 ? 0 : 1, Math.abs(v), `p${i}`));
  ([0, 1] as const).forEach((side) => {
    stackOf(BACKGAMMON_BAR, side, state.bar[side], `b${side}`);
    stackOf(BACKGAMMON_OFF, side, state.off[side], `o${side}`);
  });

  const ring = (on: 'source' | 'picked' | 'target' | null) =>
    on ? { borderWidth: on === 'source' ? 2 : 3, borderColor: alpha(accent, on === 'source' ? 0.6 : 1), backgroundColor: on === 'target' ? alpha(accent, 0.3) : on === 'picked' ? alpha(accent, 0.22) : 'transparent', borderRadius: unit * 0.2 } : null;
  const pads: React.ReactNode[] = [];
  for (let i = 0; i < 24; i++) {
    const on = destinations.has(i) ? 'target' : sel === i ? 'picked' : targets.has(i) ? 'source' : null;
    const live = destinations.has(i) || targets.has(i);
    pads.push(
      <Pressable
        key={`h${i}`}
        testID={`backgammon-point-${i}`}
        accessibilityRole="button"
        accessibilityLabel={backgammonPointName(state.board, i, labels)}
        accessibilityState={{ disabled: !live, selected: sel === i }}
        disabled={!live}
        onPress={() => tap(i)}
        style={[{ position: 'absolute', left: (backgammonPointX(i) - 0.5) * unit, top: backgammonTopPoint(i) ? G.edge * unit : (G.height - G.edge - POINT_LEN - 0.3) * unit, width: unit, height: (POINT_LEN + 0.3) * unit, zIndex: 4 }, ring(on)]}
      />
    );
  }
  pads.push(
    <Pressable
      key="bar"
      testID="backgammon-bar"
      accessibilityRole="button"
      accessibilityLabel={`${text.barName}, ${fmt(labels, text.yours, { n: state.bar[0] })}`}
      disabled={!targets.has(BACKGAMMON_BAR)}
      onPress={() => tap(BACKGAMMON_BAR)}
      style={[{ position: 'absolute', left: (G.bar - 0.5) * unit, top: 0, width: unit, height: height / 2, zIndex: 4 }, ring(sel === BACKGAMMON_BAR ? 'picked' : targets.has(BACKGAMMON_BAR) ? 'source' : null)]}
    />
  );
  const offLive = destinations.has(BACKGAMMON_OFF);
  pads.push(
    <Pressable
      key="off"
      testID="backgammon-off"
      accessibilityRole="button"
      accessibilityLabel={`${text.offName}, ${fmt(labels, text.yours, { n: state.off[0] })}`}
      disabled={!offLive}
      onPress={() => tap(BACKGAMMON_OFF)}
      style={[{ position: 'absolute', left: (G.tray - 0.5) * unit, top: height / 2, width: unit, height: height / 2 - G.edge * unit, zIndex: 4 }, ring(offLive ? 'target' : null)]}
    />
  );

  const board = (
    <View testID="backgammon" onLayout={room.onBoardLayout} accessibilityLabel={text.board} style={{ width, height, borderRadius: theme.radii.md, overflow: skin ? 'visible' : 'hidden', backgroundColor: skin ? 'transparent' : c.surface }}>
      {skin ? skin.behind('board', width, height) : <BoardArt theme={theme} accent={accent} unit={unit} />}
      {checkers}
      {pads}
      <FloatUp trigger={hit ? seq : null} text={hit ? '×' : ''} color={c.success} style={{ top: '45%', left: '45%' }} />
    </View>
  );
  const dice = backgammonDiceShown(state);
  const diceEl = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, alignItems: 'center', justifyContent: align }}>
      {dice.length ? (
        dice.map((d, i) => <Die key={i} skin={skin} value={d.value} used={d.used} size={dice.length > 2 ? 34 : 42} theme={theme} rollKey={state.rolls} accent={state.turn === 0 ? accent : c.textMuted} label={`${state.turn === 0 ? labels.you : labels.computer}: ${d.value}`} testID={`backgammon-die-${i}`} />)
      ) : (
        <Die skin={skin} value={null} size={42} theme={theme} label={text.roll} testID="backgammon-die-0" />
      )}
      <Button label={text.roll} onPress={doRoll} disabled={!canRoll} testID="backgammon-roll" />
      <Button label={text.undo} onPress={doUndo} disabled={!canUndo} variant="secondary" compact testID="backgammon-undo" />
    </View>
  );
  const stats = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: room.wide ? 'flex-start' : 'space-around', gap: theme.spacing.lg, alignSelf: 'stretch' }}>
      <Stat label={text.pips} value={`${myPips}–${theirPips}`} align={align} />
      <Pop trigger={findEvent(events, 'scored') ? seq : null}>
        <Stat label={text.off} value={`${state.off[0]}–${state.off[1]}`} align={align} icon="star" />
      </Pop>
      <Shake trigger={lost ? seq : null}>
        <Stat label={text.hits} value={`${state.hits[0]}–${state.hits[1]}`} align={align} />
      </Shake>
      <Stat label={text.turn} value={state.turns} align={align} />
    </View>
  );
  const statusEl = status ? (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: state.turn === 0 && !pb.busy ? c.text : c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
      {status}
    </Text>
  ) : null;

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {diceEl}
          {statusEl}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {diceEl}
      {statusEl}
      {board}
    </View>
  );
}
