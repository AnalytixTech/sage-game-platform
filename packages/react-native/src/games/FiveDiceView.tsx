import React, { useCallback, useMemo, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import { FIVE_DICE_ROLLS, FIVE_DICE_TARGETS, FiveDiceCard, fiveDiceOptions, FiveDiceState, fiveDiceTotal, fiveDiceUpper, fiveDiceUpperBonus } from '@sagegames/game-five-dice';
import {
  alpha,
  findEvent,
  FIVE_DICE_ID,
  fiveDiceBoxName,
  fiveDiceEvents,
  fiveDiceFrames,
  fiveDiceStatus,
  fiveDiceText,
  fmt,
  gameAccent,
  GameViewProps,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, Pop, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { Die } from './Dice';

const CARD_MAX = 520;

/** A tumble key per die that changes only when that die was rolled (held dice stay still). */
function useDiceKeys(state: Pick<FiveDiceState, 'rolls' | 'held'>): number[] {
  const keys = useRef([0, 0, 0, 0, 0]);
  const seen = useRef(state.rolls);
  if (state.rolls !== seen.current) {
    keys.current = keys.current.map((k, i) => (state.held[i] ? k : k + 1));
    seen.current = state.rolls;
  }
  return keys.current;
}

export function FiveDiceView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<FiveDiceState>) {
  const motion = useMotion();
  const pb = usePlayback(real, fiveDiceFrames, motion.reduced);
  const state = pb.state;
  const text = fiveDiceText(labels);
  const idle = !paused && !ended && !state.over && !pb.busy && state.turn === 0;
  const canRoll = idle && state.rollsLeft > 0;
  const canHold = idle && state.rollsLeft > 0 && state.rollsLeft < FIVE_DICE_ROLLS;
  const options = useMemo(() => new Map((idle ? fiveDiceOptions(state) : []).map((o) => [o.box, o.points])), [idle, state]);
  const { events, seq } = useGameEvents(state, fiveDiceEvents, 'move');
  const room = useBoardFit(CARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const skin = useSkin(FIVE_DICE_ID);
  const accent = skin ? skin.color('tray') : gameAccent(theme, FIVE_DICE_ID);
  // The card is paper in the rich design, so its words are printed on it.
  const ink = skin ? { text: skin.color('print'), textMuted: skin.color('print', 'light') } : { text: c.text, textMuted: c.textMuted };
  const versus = state.cards.length > 1;
  const diceKeys = useDiceKeys(state);
  const lastCpu = state.log[state.log.length - 1]?.by === 1 ? state.log[state.log.length - 1].box : -1;
  const doRoll = useCallback(() => dispatch('ROLL', {}), [dispatch]);
  const doHold = useCallback((die: number) => dispatch('HOLD', { die }), [dispatch]);
  const doScore = useCallback((box: number) => dispatch('SCORE', { box }), [dispatch]);

  const status = fiveDiceStatus(state, labels, pb.busy);
  const scored = findEvent(events, 'scored');
  const mine = fiveDiceTotal(state.cards[0]);
  const rival = versus ? fiveDiceTotal(state.cards[1]) : FIVE_DICE_TARGETS[state.level];
  const panel = room.wide ? SIDE_PANEL : room.width;
  const dieSize = Math.max(38, Math.min(58, Math.floor((panel - 4 * 8) / 5) - 6));
  const body = typeStyle(theme, theme.typography.body);

  const dice = (
    <View style={[{ flexDirection: 'row', gap: 8, justifyContent: 'center' }, skin ? { alignSelf: 'center', width: dieSize * 5 + 56, height: dieSize + 40, paddingVertical: 18 } : null]}>
      {skin?.behind('tray', dieSize * 5 + 56, dieSize + 40)}
      {state.dice.map((d, i) => (
        <Die
          key={i}
          skin={skin}
          value={d || null}
          size={dieSize}
          theme={theme}
          rollKey={diceKeys[i]}
          held={state.held[i] && d > 0}
          accent={skin ? skin.color('held') : state.turn === 0 ? accent : c.textMuted}
          onPress={canHold ? () => doHold(i) : undefined}
          disabled={!canHold}
          label={d ? `${fmt(labels, text.die, { n: i + 1, value: d })}${state.held[i] ? `, ${text.held}` : ''}` : fmt(labels, text.die, { n: i + 1, value: '–' })}
          testID={`five-dice-die-${i}`}
        />
      ))}
    </View>
  );
  const controls = (
    <View style={{ alignItems: 'center' }}>
      <Button label={`${text.roll} · ${fmt(labels, text.rollsLeft, { n: state.turn === 0 ? state.rollsLeft : FIVE_DICE_ROLLS })}`} onPress={doRoll} disabled={!canRoll} testID="five-dice-roll" />
    </View>
  );

  const rowStyle = { flexDirection: 'row' as const, alignItems: 'center' as const, borderBottomWidth: 1, borderBottomColor: alpha(ink.text, 0.1), paddingVertical: 4, paddingHorizontal: 8 };
  const numStyle = { width: 70, alignItems: 'center' as const };
  const boxRow = (box: number) => {
    const name = fiveDiceBoxName(box, labels);
    const value = state.cards[0].boxes[box];
    const offer = options.get(box);
    return (
      <View key={box} style={rowStyle}>
        <Text style={[body, { flex: 1, color: ink.text }]}>{name}</Text>
        <View style={numStyle}>
          {value !== null ? (
            <Text accessibilityLabel={fmt(labels, text.boxFilled, { box: name, n: value })} style={[body, { color: ink.text, fontWeight: '700' }]}>
              {value}
            </Text>
          ) : offer !== undefined ? (
            <Pressable
              testID={`five-dice-box-${box}`}
              accessibilityRole="button"
              accessibilityLabel={fmt(labels, text.boxButton, { box: name, n: offer })}
              onPress={() => doScore(box)}
              style={{ width: '100%', alignItems: 'center', paddingVertical: 2, borderRadius: theme.radii.sm, borderWidth: 1, borderColor: alpha(accent, offer > 0 ? 0.9 : 0.35), backgroundColor: offer > 0 ? alpha(accent, 0.16) : 'transparent' }}
            >
              <Text style={[body, { color: offer > 0 ? ink.text : ink.textMuted }]}>{offer}</Text>
            </Pressable>
          ) : (
            <Text accessibilityLabel={fmt(labels, text.boxOpen, { box: name })} style={[body, { color: ink.textMuted }]}>
              ·
            </Text>
          )}
        </View>
        {versus ? (
          <View style={[numStyle, { backgroundColor: box === lastCpu ? alpha(accent, pb.busy ? 0.3 : 0.12) : undefined, borderRadius: 4 }]}>
            <Text style={[body, { color: ink.textMuted }]}>{state.cards[1].boxes[box] ?? '·'}</Text>
          </View>
        ) : null}
      </View>
    );
  };
  const total = (card: FiveDiceCard, what: 'upper' | 'bonus' | 'extra' | 'total') =>
    what === 'upper' ? `${fiveDiceUpper(card)}/63` : what === 'bonus' ? fiveDiceUpperBonus(card) : what === 'extra' ? card.extra : fiveDiceTotal(card);
  const sumRow = (label: string, what: 'upper' | 'bonus' | 'extra' | 'total') => (
    <View key={what} style={rowStyle}>
      <Text style={[body, { flex: 1, color: ink.textMuted, fontWeight: what === 'total' ? '700' : '400' }]}>{label}</Text>
      <View style={numStyle}>
        <Text style={[body, { color: ink.text, fontWeight: what === 'total' ? '700' : '400' }]}>{total(state.cards[0], what)}</Text>
      </View>
      {versus ? (
        <View style={numStyle}>
          <Text style={[body, { color: ink.textMuted, fontWeight: what === 'total' ? '700' : '400' }]}>{total(state.cards[1], what)}</Text>
        </View>
      ) : null}
    </View>
  );
  const card = (
    <View testID="five-dice" onLayout={room.onBoardLayout} accessibilityLabel={text.card} style={{ width: room.width, backgroundColor: skin ? skin.color('paper') : c.surface, borderRadius: theme.radii.md, overflow: 'hidden' }}>
      <View style={rowStyle}>
        <Text style={[body, { flex: 1, color: ink.text, fontWeight: '700' }]}>{text.card}</Text>
        <View style={numStyle}>
          <Text style={[body, { color: ink.text, fontWeight: '700' }]}>{labels.you}</Text>
        </View>
        {versus ? (
          <View style={numStyle}>
            <Text style={[body, { color: ink.text, fontWeight: '700' }]}>{labels.computer}</Text>
          </View>
        ) : null}
      </View>
      {[0, 1, 2, 3, 4, 5].map(boxRow)}
      {sumRow(text.topHalf, 'upper')}
      {sumRow(text.topBonus, 'bonus')}
      {[6, 7, 8, 9, 10, 11, 12].map(boxRow)}
      {state.fiveBonus ? sumRow(text.extraBonus, 'extra') : null}
      {sumRow(text.total, 'total')}
      <FloatUp trigger={scored ? seq : null} text={scored ? `+${scored.points}` : ''} color={c.success} style={{ top: '40%', left: '45%' }} />
    </View>
  );
  const stats = (
    <View style={{ flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Pop trigger={scored ? seq : null}>
        <Stat label={text.total} value={mine} align="center" icon="star" />
      </Pop>
      <Stat label={versus ? labels.computer : text.target} value={rival} align="center" />
      <Stat label={text.round} value={`${state.round}/13`} align="center" />
    </View>
  );
  const statusEl = status ? (
    <Text accessibilityLiveRegion="polite" style={[body, { color: state.turn === 0 && !pb.busy ? c.text : c.textMuted, textAlign: 'center' }]}>
      {status}
    </Text>
  ) : null;

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'flex-start' }}>
        <View style={{ width: panel, gap: theme.spacing.md }}>
          {stats}
          {dice}
          {controls}
          {statusEl}
        </View>
        {card}
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {dice}
      {controls}
      {statusEl}
      {card}
    </View>
  );
}
