import React, { memo, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { DOMINO_TILES, dominoEndsFor, DominoesState, dominoOptions, lineEnds } from '@sagegames/game-dominoes';
import {
  alpha,
  dominoesEvents,
  dominoesFrames,
  dominoesStatus,
  dominoesWords,
  dominoName,
  dominoSnake,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  useDominoPick,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { PIPS } from './Dice';

const DOMINOES_ID = 'game_dominoes_001';
const TABLE_MAX = 720;
const IVORY = '#fbf8f0';
const INK = '#1f2937';

function Half({ n, size }: { n: number; size: number }) {
  const pip = Math.max(2, Math.round(size * 0.16));
  return (
    <View style={{ width: size, height: size }}>
      {(PIPS[n] ?? []).map(([c, r], i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            width: pip,
            height: pip,
            borderRadius: pip / 2,
            backgroundColor: INK,
            left: Math.round(size * (0.25 + c * 0.25) - pip / 2),
            top: Math.round(size * (0.25 + r * 0.25) - pip / 2),
          }}
        />
      ))}
    </View>
  );
}

/** A domino face: two halves split by a line, ivory with dark pips (or face down in the accent). */
export const DominoFace = memo(function DominoFace({
  first,
  second,
  unit,
  upright,
  accent,
  hidden,
  glow,
  dim,
}: {
  first: number;
  second: number;
  unit: number;
  upright: boolean;
  accent: string;
  hidden?: boolean;
  glow?: boolean;
  dim?: boolean;
}) {
  const skin = useSkin(DOMINOES_ID);
  const [w, h] = upright ? [unit, unit * 2] : [unit * 2, unit];
  if (skin) return <View style={{ width: w, height: h, opacity: dim ? 0.55 : 1 }}>{hidden ? skin.draw('back', w, h) : skin.draw('tile', w, h, { a: first, b: second, glow })}</View>;
  return (
    <View
      style={{
        width: upright ? unit : unit * 2,
        height: upright ? unit * 2 : unit,
        flexDirection: upright ? 'column' : 'row',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: Math.max(3, Math.round(unit * 0.16)),
        backgroundColor: hidden ? mix(accent, '#000000', 0.15) : IVORY,
        borderWidth: glow ? 2 : 1,
        borderColor: glow ? accent : alpha('#000000', 0.25),
        opacity: dim ? 0.5 : 1,
      }}
    >
      {hidden ? null : (
        <>
          <Half n={first} size={unit - 3} />
          <View style={upright ? { height: 1, width: '64%', backgroundColor: alpha(INK, 0.45) } : { width: 1, height: '64%', backgroundColor: alpha(INK, 0.45) }} />
          <Half n={second} size={unit - 3} />
        </>
      )}
    </View>
  );
});

export function DominoesView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<DominoesState>) {
  const motion = useMotion();
  // Your tile, then the computer's draws and tiles, played back one at a time.
  const pb = usePlayback(real, dominoesFrames, motion.reduced);
  const state = pb.state;
  const w = dominoesWords(labels);
  const off = !!paused || !!ended || state.over || pb.busy || state.turn !== 0;
  const options = useMemo(() => (off ? { plays: [], draw: false, pass: false, next: false } : dominoOptions(state, 0)), [state, off]);
  const playable = useMemo(() => new Set(options.plays.map((m) => m.tile)), [options]);
  const hand = state.hands[0];
  const pick = useDominoPick(state, hand, dispatch, off);
  const { events, seq } = useGameEvents(state, dominoesEvents, 'move');
  const room = useBoardFit(TABLE_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const skin = useSkin(DOMINOES_ID);
  const accent = gameAccent(theme, DOMINOES_ID);

  const width = Math.max(240, room.width);
  const unit = Math.max(16, Math.min(30, Math.floor(width / 16)));
  const cols = Math.floor((width - 8) / unit);
  const shownLine = state.phase === 'handOver' && state.lastHand ? state.lastHand.line : state.line;
  const snake = useMemo(() => dominoSnake(shownLine, cols), [shownLine, cols]);
  const ends = lineEnds(shownLine);
  const choosingEnds = pick.choosing !== null ? dominoEndsFor(state, pick.choosing) : [];
  const lastPlayed = [...state.log].reverse().find((e) => e.kind === 'play')?.tile;
  const status = pb.busy ? labels.computerMoving : dominoesStatus(state, labels, pick.choosing !== null);
  const scored = findEvent(events, 'scored');
  const lost = findEvent(events, 'pointsLost');
  const reveal = state.phase === 'handOver' && state.lastHand ? state.lastHand.hands[1] : null;
  const handUnit = Math.max(20, Math.min(32, Math.floor((width - 8 * 7) / 8)));
  const cpuUnit = Math.max(10, Math.round(handUnit * 0.5));
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const handOver = state.phase === 'handOver';

  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <View>
        <Stat label={labels.you} value={state.scores[0]} align={align} icon="star" />
        <FloatUp trigger={scored ? seq : null} text={scored ? `+${scored.points}` : ''} color={c.success} style={{ top: -6, right: -18 }} />
      </View>
      <Shake trigger={lost ? seq : null}>
        <Stat label={labels.computer} value={state.scores[1]} align={align} />
      </Shake>
      <Stat label={fmt(labels, w.hand, { n: state.hand })} value={state.target > 0 ? fmt(labels, w.target, { n: state.target }) : w.oneHand} align={align} />
    </View>
  );

  const statusEl = status ? (
    <Pop trigger={handOver ? state.hand : null}>
      <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: handOver ? c.text : c.textMuted, textAlign: room.wide ? 'left' : 'center', fontWeight: handOver ? '700' : undefined }]}>
        {status}
      </Text>
    </Pop>
  ) : null;

  const cpuHand = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch', gap: theme.spacing.md }}>
      <View accessible accessibilityRole="image" accessibilityLabel={fmt(labels, w.cpuTiles, { cpu: labels.computer, n: (reveal ?? state.hands[1]).length })} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3, flex: 1 }}>
        {(reveal ?? state.hands[1]).map((t, i) => {
          const [a, b] = t >= 0 ? DOMINO_TILES[t] : [0, 0];
          return <DominoFace key={i} first={a} second={b} unit={cpuUnit} upright accent={accent} hidden={!reveal} />;
        })}
      </View>
      <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>
        {w.boneyard} · {state.boneyard.length}
      </Text>
    </View>
  );

  const table = (
    <View
      testID="dominoes-table"
      onLayout={room.onBoardLayout}
      style={{ alignSelf: 'stretch', height: Math.max(unit * 3, snake.height * unit + 8), borderRadius: theme.radii.lg, backgroundColor: skin ? 'transparent' : mix(accent, '#000000', 0.55), overflow: skin ? 'visible' : 'hidden' }}
    >
      {skin?.behind('table', width, Math.max(unit * 3, snake.height * unit + 8))}
      <View style={{ position: 'absolute', left: Math.max(4, Math.round((width - snake.width * unit) / 2)), top: 4 }}>
        {snake.spots.map((s) => {
          const isEnd = (s.i === 0 && choosingEnds.includes('left')) || (s.i === shownLine.length - 1 && choosingEnds.includes('right'));
          return (
            <View key={s.t} accessible accessibilityLabel={dominoName(s.t, labels)} style={{ position: 'absolute', left: s.x * unit, top: s.y * unit }}>
              <Pop trigger={s.t === lastPlayed ? state.logCount : null}>
                <DominoFace first={s.first} second={s.second} unit={unit} upright={s.h > s.w} accent={accent} glow={isEnd || s.t === lastPlayed} />
              </Pop>
            </View>
          );
        })}
      </View>
    </View>
  );

  const endButtons =
    pick.choosing !== null && ends ? (
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm, justifyContent: 'center', flexWrap: 'wrap' }}>
        <Button compact label={fmt(labels, w.playLeft, { n: ends[0] })} onPress={() => pick.end('left')} testID="dominoes-left" />
        <Button compact label={fmt(labels, w.playRight, { n: ends[1] })} onPress={() => pick.end('right')} testID="dominoes-right" />
      </View>
    ) : null;

  const actions =
    options.draw || options.pass || options.next ? (
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm, justifyContent: 'center' }}>
        {options.draw ? <Button compact label={`${w.draw} (${state.boneyard.length})`} onPress={() => dispatch('DRAW')} testID="dominoes-draw" /> : null}
        {options.pass ? <Button compact variant="secondary" label={w.pass} onPress={() => dispatch('PASS')} testID="dominoes-pass" /> : null}
        {options.next ? <Button compact label={w.nextHand} onPress={() => dispatch('NEXT')} testID="dominoes-next" /> : null}
      </View>
    ) : null;

  const yourHand = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', alignSelf: 'stretch', paddingTop: 10 }}>
      {hand.map((t) => {
        const [a, b] = DOMINO_TILES[t];
        const can = playable.has(t);
        const chosen = pick.choosing === t;
        return (
          <Pressable
            key={t}
            testID={`dominoes-tile-${t}`}
            accessibilityRole="button"
            accessibilityLabel={`${dominoName(t, labels)}${can ? `, ${w.canPlay}` : ''}`}
            accessibilityState={{ disabled: off || !can, selected: chosen }}
            disabled={off || !can}
            onPress={() => pick.tap(t)}
            style={{ transform: [{ translateY: can && !off ? (chosen ? -10 : -4) : 0 }] }}
          >
            <DominoFace first={a} second={b} unit={handUnit} upright accent={accent} glow={chosen} dim={!off && !can} />
          </Pressable>
        );
      })}
    </View>
  );

  const main = (
    <View style={{ gap: theme.spacing.md, alignItems: 'center', flex: room.wide ? 1 : undefined, alignSelf: 'stretch' }}>
      {cpuHand}
      {table}
      {endButtons}
      {yourHand}
    </View>
  );

  if (room.wide) {
    return (
      <View testID="dominoes" onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'flex-start' }}>
        {main}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {statusEl}
          {actions}
        </View>
      </View>
    );
  }
  return (
    <View testID="dominoes" onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {statusEl}
      {main}
      {actions}
    </View>
  );
}
