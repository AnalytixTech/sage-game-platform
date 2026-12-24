import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { SpadesState, spadesTrickWinner } from '@sagegames/game-spades';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  spadesBidName,
  spadesCardName,
  spadesEntryText,
  spadesEvents,
  spadesFrames,
  spadesSeatLine,
  spadesSeatName,
  spadesStatus,
  spadesTeamContract,
  spadesWords,
  useGameEvents,
  usePlayback,
  useSpades,
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, shadowStyle, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { PlayingCard, CardSkin } from './Cards';
import { CardHand, Seat, SuitMark, TrickArea } from './CrazyEights/Table';

const ID = 'game_spades_001';
const TABLE_MAX = 660;

export function SpadesView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<SpadesState>) {
  const motion = useMotion();
  const pb = usePlayback(real, spadesFrames, motion.reduced);
  const state = pb.state;
  const table = useSpades(state, dispatch, { paused: paused || pb.busy, ended });
  const { events, seq } = useGameEvents(state, spadesEvents, 'card');
  const room = useBoardFit(TABLE_MAX, theme.spacing.lg, { sidePanel: true });
  const t = spadesWords(labels);
  const c = theme.colors;
  const skin = useSkin(ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, ID);
  const caption = typeStyle(theme, theme.typography.caption);

  const inner = room.width - theme.spacing.md * 2;
  const cardW = Math.max(42, Math.min(72, Math.floor(inner / 6.5)));
  const trickW = Math.max(40, Math.min(68, Math.floor(inner / 7)));
  const cross = inner >= 520;
  const disabled = !!paused || !!ended || table.locked || state.over || state.turn !== 0 || pb.busy;
  const status = pb.busy ? labels.computerMoving : spadesStatus(state, labels);
  const gained = findEvent(events, 'scored');
  const lost = findEvent(events, 'pointsLost');
  const cardName = (card: number) => spadesCardName(card, t);
  const seatName = (p: number) => spadesSeatName(p, labels);
  const news = table.since
    .map((e) => spadesEntryText(e, labels))
    .filter((x): x is string => !!x)
    .slice(-4);
  const level = labels.choiceNames?.[`level.${state.level}`] ?? state.level;
  const lastBy = pb.busy ? state.log[state.log.length - 1]?.by : undefined;
  const winner = state.trick.length === 4 ? spadesTrickWinner(state.trick) : null;
  const teams = [spadesTeamContract(state, 0), spadesTeamContract(state, 1)];

  const seat = (p: number, narrow = false) => {
    const line = spadesSeatLine(state, p, labels);
    return (
      <Seat
        key={p}
        testID={`spades-seat-${p}`}
        name={seatName(p)}
        count={state.hands[p].length}
        countLabel={`${fmt(labels, labels.a11yCardCount, { n: state.hands[p].length })}, ${line}`}
        detail={line}
        active={lastBy === p || (!pb.busy && !state.over && state.turn === p)}
        theme={theme}
        accent={accent}
        style={[narrow ? { flex: 1, minWidth: 0 } : null, p === 2 ? { borderStyle: 'dashed' } : null]}
      />
    );
  };

  const centreNote = (
    <View style={{ alignItems: 'center', gap: 4 }}>
      <SuitMark suit="S" />
      <Text style={[caption, { color: c.textMuted, fontWeight: '700', textAlign: 'center' }]}>{state.spadesBroken ? t.spadesBroken : t.spadesWhole}</Text>
    </View>
  );
  const trickEl = <TrickArea trick={state.trick} cardW={trickW} theme={theme} seatName={seatName} cardName={cardName} winner={winner} testID="spades-trick" label={t.trick} center={centreNote} />;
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

  const bidPicker = table.bidding ? (
    <View testID="spades-bids" accessibilityLabel={t.yourBid} style={{ alignItems: 'center', gap: 8 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, maxWidth: inner }}>
        {table.bidChoices.map((b) => {
          const on = table.bid === b;
          return (
            <Pressable
              key={b}
              testID={`spades-bid-${b}`}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={b === 0 ? t.nil : `${t.bid} ${b}`}
              onPress={() => table.pickBid(b)}
              style={{ minWidth: b === 0 ? 48 : 36, height: 36, paddingHorizontal: 4, borderRadius: theme.radii.md, borderWidth: 2, borderColor: on ? accent : alpha(c.text, 0.18), backgroundColor: on ? accent : c.surface, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={[typeStyle(theme, theme.typography.body), { color: on ? (skin ? c.onPrimary : '#ffffff') : c.text, fontWeight: '700' }]}>{spadesBidName(b, t)}</Text>
            </Pressable>
          );
        })}
      </View>
      <Button label={table.bid === 0 ? t.bidNil : fmt(labels, t.bidButton, { n: table.bid })} onPress={table.confirmBid} disabled={disabled} compact testID="spades-bid" />
    </View>
  ) : null;

  const hand = (
    <Shake trigger={lost ? seq : null}>
      <CardHand
        testID="spades-hand"
        items={table.hand}
        width={inner}
        cardW={cardW}
        render={(card) => {
          const can = !disabled && table.playable.has(card);
          return (
            <PlayingCard
              card={card}
              width={cardW}
              theme={theme}
              accent={accent}
              highlight={can}
              dimmed={!disabled && !table.bidding && !can}
              onPress={() => table.tapCard(card)}
              disabled={disabled || table.bidding}
              label={`${cardName(card)}${can ? `, ${labels.a11yCanPlay}` : ''}`}
              testID={`spades-card-${card}`}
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
    <View testID="spades-news" style={{ gap: 2 }}>
      {news.map((line, k) => (
        <Text key={`${state.logCount}-${k}`} style={[caption, { color: c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
          {line}
        </Text>
      ))}
    </View>
  ) : null;
  const num = { minWidth: 52, textAlign: 'right' as const };
  const rows = [t.yourTeam, t.theirTeam];
  const scoreTable = (
    <View testID="spades-scores" accessible accessibilityLabel={rows.map((name, i) => `${name}: ${state.scores[i]}, ${t.bags} ${state.bagCount[i]}`).join('; ')} style={{ gap: 2, alignSelf: room.wide ? 'stretch' : 'center' }}>
      <View style={{ flexDirection: 'row' }}>
        <Text style={[caption, { flex: 1, minWidth: 90, color: c.textMuted }]}>{fmt(labels, t.target, { n: state.target })}</Text>
        <Text style={[caption, num, { color: c.textMuted }]}>{t.tricks}</Text>
        <Text style={[caption, num, { color: c.textMuted }]}>{t.bags}</Text>
        <Text style={[caption, num, { color: c.textMuted }]}>{labels.score}</Text>
      </View>
      {rows.map((name, i) => (
        <View key={i} style={{ flexDirection: 'row' }}>
          <Text style={[caption, { flex: 1, minWidth: 90, color: c.text, fontWeight: i === 0 ? '700' : '400' }]}>{name}</Text>
          <Text style={[caption, num, { color: c.text }]}>{state.phase === 'play' ? `${teams[i].took} / ${teams[i].bid}` : '–'}</Text>
          <Text style={[caption, num, { color: c.text }]}>{state.bagCount[i]}</Text>
          <Text style={[caption, num, { color: c.text, fontWeight: i === 0 ? '700' : '400' }]}>{state.scores[i]}</Text>
        </View>
      ))}
    </View>
  );
  const align = room.wide ? 'flex-start' : 'center';
  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={t.yourTeam} value={state.scores[0]} align={align} icon="star" />
      <Stat label={t.theirTeam} value={state.scores[1]} align={align} />
      <Stat label={t.hand} value={state.handNo + 1} align={align} />
      <Stat label={labels.optionNames?.level ?? 'Level'} value={level} align={align} />
    </View>
  );

  const tableEl = (
    <CardSkin.Provider value={skin}>
      <View
        testID="spades-table"
        onLayout={room.onBoardLayout}
        style={[{ width: room.width, gap: theme.spacing.md, padding: theme.spacing.md, borderRadius: theme.radii.lg, backgroundColor: skin ? 'transparent' : mix(accent, c.surface, 0.88), alignItems: 'center' }, skin ? null : shadowStyle(theme, 'md')]}
      >
        {top}
        {middle}
        {bidPicker}
        {hand}
        <FloatUp trigger={gained ? seq : null} text={gained ? `+${gained.points}` : ''} color={c.success} style={{ top: '40%', left: '45%' }} />
        <FloatUp trigger={lost ? seq : null} text={lost ? `−${lost.points}` : ''} color={c.danger} style={{ top: '40%', left: '45%' }} />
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
