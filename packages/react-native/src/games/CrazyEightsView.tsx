import React from 'react';
import { Text, View } from 'react-native';
import { CardSuit } from '@sagegames/engine';
import { CrazyEightsState } from '@sagegames/game-crazy-eights';
import {
  crazyEightsCardName,
  crazyEightsEntryText,
  crazyEightsEvents,
  crazyEightsFrames,
  crazyEightsPlayerName,
  crazyEightsStatus,
  crazyEightsSuitName,
  crazyEightsWords,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  useCrazyEights,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, Land, Pop, shadowStyle, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { PlayingCard, CardSkin } from './Cards';
import { CardHand, Seat, SuitMark, SuitPicker } from './CrazyEights/Table';

const ID = 'game_crazy_eights_001';
const TABLE_MAX = 640;

export function CrazyEightsView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<CrazyEightsState>) {
  const motion = useMotion();
  const pb = usePlayback(real, crazyEightsFrames, motion.reduced);
  const state = pb.state;
  const table = useCrazyEights(state, dispatch, { paused: paused || pb.busy, ended });
  const { events, seq } = useGameEvents(state, crazyEightsEvents, 'card');
  const room = useBoardFit(TABLE_MAX, theme.spacing.lg, { sidePanel: true });
  const t = crazyEightsWords(labels);
  const c = theme.colors;
  const skin = useSkin(ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, ID);
  const caption = typeStyle(theme, theme.typography.caption);

  const inner = room.width - theme.spacing.md * 2;
  const cardW = Math.max(46, Math.min(76, Math.floor(inner / 6)));
  const pileW = Math.max(58, Math.min(92, Math.round(cardW * 1.2)));
  const top = state.pile[state.pile.length - 1];
  const disabled = !!paused || !!ended || table.locked || state.over || state.turn !== 0 || pb.busy;
  const status = pb.busy ? labels.computerMoving : crazyEightsStatus(state, table.choosing !== null, labels);
  const picked = findEvent(events, 'cardsPicked');
  const scored = findEvent(events, 'scored');
  const suitNames: Record<CardSuit, string> = { S: t.suitS, H: t.suitH, D: t.suitD, C: t.suitC };
  const news = table.since
    .map((e) => crazyEightsEntryText(state, e, labels))
    .filter((x): x is string => !!x)
    .slice(-3);
  const level = labels.choiceNames?.[`level.${state.level}`] ?? state.level;

  const opponents = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
      {state.hands.slice(1).map((h, i) => {
        const p = i + 1;
        const onLast = h.length === 1 && !state.over;
        return (
          <Seat
            key={p}
            testID={`crazy-eights-opponent-${p}`}
            name={crazyEightsPlayerName(state, p, labels)}
            count={h.length}
            countLabel={fmt(labels, labels.a11yCardCount, { n: h.length })}
            detail={onLast ? t.lastCardShort : undefined}
            warn={onLast}
            theme={theme}
            accent={accent}
          />
        );
      })}
    </View>
  );

  const centre = (
    <View style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
      {skin ? <View style={{ position: 'absolute', left: '50%', top: '50%', marginLeft: -pileW * 1.45, marginTop: -pileW * 1.45 }}>{skin.draw('disc', pileW * 2.9, pileW * 2.9)}</View> : null}
      <View style={{ alignItems: 'center', gap: 6 }}>
        <PlayingCard
          card={null}
          width={pileW}
          theme={theme}
          accent={accent}
          highlight={!disabled && table.canDraw}
          onPress={table.draw}
          disabled={disabled || !table.canDraw || table.choosing !== null}
          label={`${state.pending > 0 ? fmt(labels, t.mustPick, { n: state.pending }) : t.draw}, ${fmt(labels, labels.a11yCardCount, { n: state.stock.length })}`}
          testID="crazy-eights-stock"
        />
        <Text style={[caption, { color: state.pending ? c.warning : c.textMuted, fontWeight: '700' }]}>
          {t.stock} · {state.stock.length}
        </Text>
      </View>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Pop trigger={state.pile.length}>
          <Land present={top}>
            <PlayingCard card={top} width={pileW} theme={theme} label={`${t.pile}: ${crazyEightsCardName(top, t)}`} testID="crazy-eights-pile" />
          </Land>
        </Pop>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 22 }}>
          {state.suit && <SuitMark suit={state.suit} />}
          <Text style={[caption, { color: c.textMuted, fontWeight: '700' }]}>{state.suit ? crazyEightsSuitName(state.suit, t) : crazyEightsCardName(top, t)}</Text>
        </View>
      </View>
    </View>
  );

  const picker =
    table.choosing !== null ? (
      <SuitPicker theme={theme} label={t.chooseSuit} names={suitNames} onPick={table.chooseSuit} cancel={{ label: t.putBack, onPress: table.cancel }} testID="crazy-eights-suits" />
    ) : null;

  const hand = (
    <Shake trigger={picked ? seq : null}>
      <CardHand
        testID="crazy-eights-hand"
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
              selected={table.choosing === card}
              dimmed={!disabled && !can}
              onPress={() => table.tapCard(card)}
              disabled={disabled}
              label={`${crazyEightsCardName(card, t)}${can ? `, ${labels.a11yCanPlay}` : ''}`}
              testID={`crazy-eights-card-${card}`}
            />
          );
        }}
      />
    </Shake>
  );

  const statusEl = status ? (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: state.pending ? c.warning : c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
      {status}
    </Text>
  ) : null;
  const newsEl = news.length ? (
    <View testID="crazy-eights-news" style={{ gap: 2 }}>
      {news.map((line, k) => (
        <Text key={`${state.logCount}-${k}`} style={[caption, { color: c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
          {line}
        </Text>
      ))}
    </View>
  ) : null;
  const align = room.wide ? 'flex-start' : 'center';
  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={labels.cards} value={state.hands[0].length} align={align} icon="star" />
      <Stat label={t.stock} value={state.stock.length} align={align} />
      <Stat label={labels.moves} value={state.moves} align={align} />
      <Stat label={labels.optionNames?.level ?? 'Level'} value={level} align={align} />
    </View>
  );

  const tableEl = (
    <CardSkin.Provider value={skin}>
      <View
        testID="crazy-eights-table"
        onLayout={room.onBoardLayout}
        style={[{ width: room.width, gap: theme.spacing.md, padding: theme.spacing.md, borderRadius: theme.radii.lg, backgroundColor: skin ? 'transparent' : mix(accent, c.surface, 0.88), alignItems: 'center' }, skin ? null : shadowStyle(theme, 'md')]}
      >
        {opponents}
        {centre}
        {picker}
        {table.canPass && !disabled ? <Button label={t.pass} onPress={table.pass} variant="secondary" compact testID="crazy-eights-pass" /> : null}
        {hand}
        <FloatUp trigger={picked ? seq : null} text={picked ? `+${picked.cards}` : ''} color={c.warning} style={{ bottom: '18%', right: '12%' }} />
        <FloatUp trigger={scored ? seq : null} text={scored ? `+${scored.points}` : ''} color={c.success} style={{ top: '40%', left: '45%' }} />
      </View>
    </CardSkin.Provider>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {tableEl}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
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
      {newsEl}
      {tableEl}
    </View>
  );
}
