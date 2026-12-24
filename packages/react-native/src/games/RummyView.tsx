import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { RummyState } from '@sagegames/game-rummy';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  rummyCardName,
  rummyEntryText,
  rummyEvents,
  rummyFrames,
  rummyMeldName,
  rummySeatName,
  rummyStatus,
  rummyWords,
  rummyYourDeadwood,
  useGameEvents,
  usePlayback,
  useRummy,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, FloatUp, shadowStyle, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { CARD_ASPECT, PlayingCard, CardSkin } from './Cards';
import { CardHand, Seat } from './CrazyEights/Table';

const ID = 'game_rummy_001';
const TABLE_MAX = 640;

export function RummyView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<RummyState>) {
  const motion = useMotion();
  const pb = usePlayback(real, rummyFrames, motion.reduced);
  const state = pb.state;
  const table = useRummy(state, dispatch, { paused: paused || pb.busy, ended });
  const { events, seq } = useGameEvents(state, rummyEvents, 'card');
  const room = useBoardFit(TABLE_MAX, theme.spacing.lg, { sidePanel: true });
  const t = rummyWords(labels);
  const c = theme.colors;
  const skin = useSkin(ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, ID);
  const caption = typeStyle(theme, theme.typography.caption);

  const inner = room.width - theme.spacing.md * 2;
  const cardW = Math.max(42, Math.min(70, Math.floor(inner / 6)));
  const pileW = Math.max(50, Math.min(78, Math.round(cardW * 1.1)));
  const meldW = Math.max(28, Math.min(42, Math.floor(inner / 12)));
  const disabled = !!paused || !!ended || table.locked || state.over || state.turn !== 0 || pb.busy;
  const status = pb.busy ? labels.computerMoving : rummyStatus(state, table.selected, labels);
  const gained = findEvent(events, 'scored');
  const lost = findEvent(events, 'pointsLost');
  const cardName = (card: number) => rummyCardName(card, t);
  const top = state.discard[state.discard.length - 1];
  const news = table.since
    .map((e) => rummyEntryText(e, labels))
    .filter((x): x is string => !!x)
    .slice(-4);
  const level = labels.choiceNames?.[`level.${state.level}`] ?? state.level;
  const otherActive = pb.busy ? state.log[state.log.length - 1]?.by === 1 : !state.over && state.turn === 1;
  const deadwood = rummyYourDeadwood(state);
  const wentRummy = !!gained && state.lastRound?.winner === 0 && state.lastRound.rummy;

  const piles = (
    <View style={{ flexDirection: 'row', gap: theme.spacing.md, justifyContent: 'center', alignItems: 'flex-end' }}>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <PlayingCard
          card={null}
          width={pileW}
          theme={theme}
          accent={accent}
          highlight={!disabled && table.drawing}
          onPress={table.drawStock}
          disabled={disabled || !table.drawing}
          label={`${t.stock}, ${fmt(labels, labels.a11yCardCount, { n: state.stock.length })}`}
          testID="rummy-stock"
        />
        <Text style={[caption, { color: c.textMuted }]}>
          {t.stock} · {state.stock.length}
        </Text>
      </View>
      <View style={{ alignItems: 'center', gap: 4 }}>
        {top === undefined ? (
          <View
            testID="rummy-pile"
            accessibilityLabel={`${t.pile}: ${t.pileEmpty}`}
            style={{ width: pileW, height: Math.round(pileW * CARD_ASPECT), borderRadius: 6, borderWidth: 2, borderStyle: 'dashed', borderColor: alpha(c.text, 0.25) }}
          />
        ) : (
          <PlayingCard
            card={top}
            width={pileW}
            theme={theme}
            accent={accent}
            highlight={!disabled && table.canTake}
            onPress={table.takeDiscard}
            disabled={disabled || !table.canTake}
            label={`${t.pile}: ${cardName(top)}`}
            testID="rummy-pile"
          />
        )}
        <Text style={[caption, { color: c.textMuted }]}>
          {t.pile} · {state.discard.length}
        </Text>
      </View>
    </View>
  );

  const meldsEl = (
    <View testID="rummy-melds" accessibilityLabel={t.table} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, justifyContent: 'center', alignSelf: 'stretch', minHeight: Math.round(meldW * CARD_ASPECT) + 12 }}>
      {state.melds.length === 0 ? (
        <Text style={[caption, { color: c.textMuted, alignSelf: 'center' }]}>{t.noMelds}</Text>
      ) : (
        state.melds.map((m, i) => {
          const target = !disabled && table.layoffTargets.includes(i);
          const name = rummyMeldName(m, labels);
          return (
            <Pressable
              key={i}
              testID={`rummy-meld-${i}`}
              accessibilityRole="button"
              accessibilityLabel={`${name}: ${m.cards.map(cardName).join(', ')}${target ? `, ${t.layOffHere}` : ''}`}
              accessibilityState={{ disabled: !target }}
              onPress={() => table.tapMeld(i)}
              disabled={!target}
              style={{
                flexDirection: 'row',
                padding: 4,
                borderRadius: theme.radii.md,
                borderWidth: 2,
                borderColor: target ? accent : m.owner === 0 ? alpha(accent, 0.35) : 'transparent',
                backgroundColor: target ? alpha(accent, 0.15) : 'transparent',
              }}
            >
              {m.cards.map((card, k) => (
                <View key={card} style={{ marginLeft: k ? -Math.round(meldW * 0.45) : 0 }}>
                  <PlayingCard card={card} width={meldW} theme={theme} />
                </View>
              ))}
            </Pressable>
          );
        })
      )}
    </View>
  );

  const pickedSet = new Set(table.selected);
  const hand = (
    <Shake trigger={lost ? seq : null}>
      <CardHand
        testID="rummy-hand"
        items={table.hand}
        width={inner}
        cardW={cardW}
        render={(card) => (
          <PlayingCard
            card={card}
            width={cardW}
            theme={theme}
            accent={accent}
            selected={pickedSet.has(card)}
            onPress={() => table.tapCard(card)}
            disabled={disabled || !table.playing}
            label={cardName(card)}
            testID={`rummy-card-${card}`}
          />
        )}
      />
    </Shake>
  );

  const buttons =
    table.playing && !disabled ? (
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm, justifyContent: 'center', flexWrap: 'wrap' }}>
        <Button label={t.meld} onPress={table.meld} disabled={!table.canMeld} compact testID="rummy-meld" />
        <Button label={t.discard} onPress={table.discard} disabled={!table.canDiscard} variant="secondary" compact testID="rummy-discard" />
        {table.selected.length > 0 ? <Button label={t.clear} onPress={table.clear} variant="ghost" compact testID="rummy-clear" /> : null}
      </View>
    ) : null;

  const statusEl = status ? (
    <Text testID="rummy-status" accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
      {status}
    </Text>
  ) : null;
  const newsEl = news.length ? (
    <View testID="rummy-news" style={{ gap: 2 }}>
      {news.map((line, k) => (
        <Text key={`${state.logCount}-${k}`} style={[caption, { color: c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
          {line}
        </Text>
      ))}
    </View>
  ) : null;
  const facts = (
    <Text style={[caption, { color: c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
      {fmt(labels, t.target, { n: state.target })} · {labels.optionNames?.level ?? 'Level'}: {level}
    </Text>
  );
  const align = room.wide ? 'flex-start' : 'center';
  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={labels.you} value={state.scores[0]} align={align} icon="star" />
      <Stat label={rummySeatName(1, labels)} value={state.scores[1]} align={align} />
      <Stat label={t.round} value={state.roundNo + 1} align={align} />
      <Stat label={t.deadwood} value={deadwood} align={align} />
    </View>
  );

  const tableEl = (
    <CardSkin.Provider value={skin}>
      <View
        testID="rummy-table"
        onLayout={room.onBoardLayout}
        style={[{ width: room.width, gap: theme.spacing.md, padding: theme.spacing.md, borderRadius: theme.radii.lg, backgroundColor: skin ? 'transparent' : mix(accent, c.surface, 0.88), alignItems: 'center' }, skin ? null : shadowStyle(theme, 'md')]}
      >
        <Seat
          testID="rummy-seat"
          name={rummySeatName(1, labels)}
          count={state.hands[1].length}
          countLabel={fmt(labels, labels.a11yCardCount, { n: state.hands[1].length })}
          active={otherActive}
          warn={state.hands[1].length <= 2}
          theme={theme}
          accent={accent}
        />
        {meldsEl}
        {piles}
        {hand}
        {buttons}
        <FloatUp trigger={gained ? seq : null} text={gained ? `+${gained.points}` : ''} color={c.success} style={{ top: '40%', left: '45%' }} />
        <FloatUp trigger={lost ? seq : null} text={lost ? `−${lost.points}` : ''} color={c.danger} style={{ top: '30%', left: '45%' }} />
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
          {facts}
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
      {facts}
    </View>
  );
}
