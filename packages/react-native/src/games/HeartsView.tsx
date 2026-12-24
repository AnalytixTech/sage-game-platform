import React from 'react';
import { Text, View } from 'react-native';
import { heartsPassTarget, HeartsState, heartsTrickWinner } from '@sagegames/game-hearts';
import {
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  heartsCardName,
  heartsEntryText,
  heartsEvents,
  heartsFrames,
  heartsPassLabel,
  heartsSeatName,
  heartsStatus,
  heartsWords,
  mix,
  useGameEvents,
  useHearts,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, FloatUp, shadowStyle, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { PlayingCard, CardSkin } from './Cards';
import { CardHand, Seat, SuitMark, TrickArea } from './CrazyEights/Table';

const ID = 'game_hearts_001';
const TABLE_MAX = 660;

export function HeartsView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<HeartsState>) {
  const motion = useMotion();
  const pb = usePlayback(real, heartsFrames, motion.reduced);
  const state = pb.state;
  const table = useHearts(state, dispatch, { paused: paused || pb.busy, ended });
  const { events, seq } = useGameEvents(state, heartsEvents, 'card');
  const room = useBoardFit(TABLE_MAX, theme.spacing.lg, { sidePanel: true });
  const t = heartsWords(labels);
  const c = theme.colors;
  const skin = useSkin(ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, ID);
  const caption = typeStyle(theme, theme.typography.caption);

  const inner = room.width - theme.spacing.md * 2;
  const cardW = Math.max(42, Math.min(72, Math.floor(inner / 6.5)));
  const trickW = Math.max(40, Math.min(68, Math.floor(inner / 7)));
  const cross = inner >= 520;
  const disabled = !!paused || !!ended || table.locked || state.over || state.turn !== 0 || pb.busy;
  const status = pb.busy ? labels.computerMoving : heartsStatus(state, table.picked.length, labels);
  const lost = findEvent(events, 'pointsLost');
  const moonShot = findEvent(events, 'scored');
  const cardName = (card: number) => heartsCardName(card, t);
  const seatName = (p: number) => heartsSeatName(p, labels);
  const news = table.since
    .map((e) => heartsEntryText(e, labels))
    .filter((x): x is string => !!x)
    .slice(-4);
  const level = labels.choiceNames?.[`level.${state.level}`] ?? state.level;
  const lastBy = pb.busy ? state.log[state.log.length - 1]?.by : undefined;
  const winner = state.trick.length === 4 ? heartsTrickWinner(state.trick) : null;

  const seat = (p: number, narrow = false) => {
    const points = fmt(labels, t.seatPoints, { now: state.handPoints[p], total: state.scores[p] });
    return (
      <Seat
        key={p}
        testID={`hearts-seat-${p}`}
        name={seatName(p)}
        count={state.hands[p].length}
        countLabel={`${fmt(labels, labels.a11yCardCount, { n: state.hands[p].length })}, ${points}`}
        detail={points}
        active={lastBy === p || (!pb.busy && !state.over && state.phase === 'play' && state.turn === p)}
        theme={theme}
        accent={accent}
        style={narrow ? { flex: 1, minWidth: 0 } : undefined}
      />
    );
  };

  const centreNote = (
    <View style={{ alignItems: 'center', gap: 4 }}>
      <SuitMark suit="H" />
      <Text style={[caption, { color: c.textMuted, fontWeight: '700', textAlign: 'center' }]}>
        {state.phase === 'pass' ? heartsPassLabel(state, labels) : state.heartsBroken ? t.heartsBroken : t.heartsWhole}
      </Text>
    </View>
  );
  const trickEl = <TrickArea trick={state.trick} cardW={trickW} theme={theme} seatName={seatName} cardName={cardName} winner={winner} testID="hearts-trick" label={t.trick} center={centreNote} />;

  const top = cross ? seat(2) : <View style={{ flexDirection: 'row', gap: 6, alignSelf: 'stretch' }}>{[1, 2, 3].map((p) => seat(p, true))}</View>;
  const middle = cross ? (
    <View style={{ flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' }}>
      {seat(1)}
      {trickEl}
      {seat(3)}
    </View>
  ) : (
    trickEl
  );

  const hand = (
    <Shake trigger={lost ? seq : null}>
      <CardHand
        testID="hearts-hand"
        items={table.hand}
        width={inner}
        cardW={cardW}
        render={(card) => {
          const picked = table.picked.includes(card);
          const can = !disabled && (table.passing || table.playable.has(card));
          return (
            <PlayingCard
              card={card}
              width={cardW}
              theme={theme}
              accent={accent}
              highlight={can && !table.passing}
              selected={picked}
              dimmed={!disabled && !can}
              onPress={() => table.tapCard(card)}
              disabled={disabled}
              label={`${cardName(card)}${picked ? `, ${labels.a11yOn}` : ''}${!table.passing && can ? `, ${labels.a11yCanPlay}` : ''}`}
              testID={`hearts-card-${card}`}
            />
          );
        }}
      />
    </Shake>
  );

  const statusEl = status ? (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
      {status}
    </Text>
  ) : null;
  const newsEl = news.length ? (
    <View testID="hearts-news" style={{ gap: 2 }}>
      {news.map((line, k) => (
        <Text key={`${state.logCount}-${k}`} style={[caption, { color: c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
          {line}
        </Text>
      ))}
    </View>
  ) : null;
  const num = { minWidth: 56, textAlign: 'right' as const };
  const scoreTable = (
    <View testID="hearts-scores" accessible accessibilityLabel={[0, 1, 2, 3].map((p) => `${seatName(p)} ${state.handPoints[p]}, ${state.scores[p]}`).join('; ')} style={{ gap: 2, alignSelf: room.wide ? 'stretch' : 'center' }}>
      <View style={{ flexDirection: 'row' }}>
        <Text style={[caption, { flex: 1, minWidth: 90, color: c.textMuted }]}>{fmt(labels, t.target, { n: state.target })}</Text>
        <Text style={[caption, num, { color: c.textMuted }]}>{t.thisHand}</Text>
        <Text style={[caption, num, { color: c.textMuted }]}>{t.total}</Text>
      </View>
      {[0, 1, 2, 3].map((p) => (
        <View key={p} style={{ flexDirection: 'row' }}>
          <Text style={[caption, { flex: 1, minWidth: 90, color: c.text, fontWeight: p === 0 ? '700' : '400' }]}>{seatName(p)}</Text>
          <Text style={[caption, num, { color: c.text }]}>{state.handPoints[p]}</Text>
          <Text style={[caption, num, { color: c.text, fontWeight: p === 0 ? '700' : '400' }]}>{state.scores[p]}</Text>
        </View>
      ))}
    </View>
  );
  const align = room.wide ? 'flex-start' : 'center';
  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={labels.score} value={state.scores[0]} align={align} icon="star" />
      <Stat label={t.thisHand} value={state.handPoints[0]} align={align} />
      <Stat label={t.hand} value={state.handNo + 1} align={align} />
      <Stat label={labels.optionNames?.level ?? 'Level'} value={level} align={align} />
    </View>
  );

  const tableEl = (
    <CardSkin.Provider value={skin}>
      <View
        testID="hearts-table"
        onLayout={room.onBoardLayout}
        style={[{ width: room.width, gap: theme.spacing.md, padding: theme.spacing.md, borderRadius: theme.radii.lg, backgroundColor: skin ? 'transparent' : mix(accent, c.surface, 0.88), alignItems: 'center' }, skin ? null : shadowStyle(theme, 'md')]}
      >
        {top}
        {middle}
        {table.passing ? (
          <Button label={fmt(labels, t.passButton, { who: seatName(heartsPassTarget(0, state.passDir)) })} onPress={table.pass} disabled={!table.canPass} compact testID="hearts-pass" />
        ) : null}
        {hand}
        <FloatUp trigger={lost ? seq : null} text={lost ? `+${lost.points}` : ''} color={c.warning} style={{ bottom: '20%', left: '46%' }} />
        <Confetti fire={state.over && state.outcome === 'win' ? 'won' : null} />
      </View>
    </CardSkin.Provider>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {tableEl}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {scoreTable}
          {statusEl}
          {newsEl}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {statusEl}
      {tableEl}
      {newsEl}
      {scoreTable}
    </View>
  );
}
