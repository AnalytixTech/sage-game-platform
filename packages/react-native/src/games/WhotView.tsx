import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { WHOT_DECK, WHOT_SUITS, WhotShape, WhotState } from '@sagegames/game-whot';
import {
  alpha,
  findEvent,
  gameAccent,
  GameViewProps,
  mix,
  SageTheme,
  useGameEvents,
  useGraphics,
  usePlayback,
  useWhot,
  whotFrames,
  whotCardName,
  whotEntryText,
  whotEvents,
  whotPlayerName,
  whotStatus,
  defaultLabels,
  fmt,
} from '@sagegames/react-headless';
import { FloatUp, Land, Pop, shadowStyle, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';

const WHOT_ID = 'game_whot_001';
const TABLE_MAX = 640;
/** Card faces are cream with the shape in the game's colour, like a printed Whot pack. */
const CREAM = '#fbf7ef';

/** A Whot shape drawn with plain views, so no SVG library is needed. */
export function WhotShapeMark({ shape, size, color }: { shape: WhotShape; size: number; color: string }) {
  const s = Math.round(size);
  switch (shape) {
    case 'circle':
      return <View style={{ width: s * 0.8, height: s * 0.8, borderRadius: s, backgroundColor: color }} />;
    case 'square':
      return <View style={{ width: s * 0.76, height: s * 0.76, backgroundColor: color }} />;
    case 'cross': {
      const bar = Math.round(s * 0.26);
      return (
        <View style={{ width: s * 0.84, height: s * 0.84, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ position: 'absolute', width: bar, height: s * 0.84, backgroundColor: color }} />
          <View style={{ position: 'absolute', width: s * 0.84, height: bar, backgroundColor: color }} />
        </View>
      );
    }
    case 'triangle': {
      const half = Math.round(s * 0.42);
      return (
        <View
          style={{
            width: 0,
            height: 0,
            borderLeftWidth: half,
            borderRightWidth: half,
            borderBottomWidth: Math.round(s * 0.76),
            borderLeftColor: 'transparent',
            borderRightColor: 'transparent',
            borderBottomColor: color,
          }}
        />
      );
    }
    case 'star':
      return <Text style={{ color, fontSize: Math.round(s * 0.95), lineHeight: Math.round(s * 1.05) }}>★</Text>;
    default:
      return <Text style={{ color, fontSize: Math.round(s * 0.36), fontWeight: '800', fontFamily: 'Georgia' }}>Whot</Text>;
  }
}

interface CardProps {
  /** Added to the name of a card that can be played. */
  canPlay?: string;
  id: number;
  name: string;
  width: number;
  theme: SageTheme;
  ink: string;
  playable: boolean;
  dim: boolean;
  disabled: boolean;
  onTap?: (id: number) => void;
  testID?: string;
}

/** One card face. Memoised so a move only redraws the cards that changed. */
const Card = memo(function Card({ canPlay = defaultLabels.a11yCanPlay, id, name, width, theme, ink, playable, dim, disabled, onTap, testID }: CardProps) {
  const c = theme.colors;
  const card = WHOT_DECK[id];
  const height = Math.round(width * 1.4);
  const corner = Math.max(11, Math.round(width * 0.24));
  const face = (
    <>
      <Text style={{ position: 'absolute', top: 3, left: 5, fontSize: corner, fontWeight: '800', color: ink }}>{card.number}</Text>
      <WhotShapeMark shape={card.shape} size={Math.round(width * (card.shape === 'whot' ? 0.78 : 0.55))} color={ink} />
      <Text style={{ position: 'absolute', bottom: 3, right: 5, fontSize: corner, fontWeight: '800', color: ink, transform: [{ rotate: '180deg' }] }}>{card.number}</Text>
    </>
  );
  const style = [
    {
      width,
      height,
      borderRadius: Math.round(width * 0.12),
      borderWidth: 2,
      borderColor: playable ? c.primary : alpha('#000000', 0.12),
      backgroundColor: CREAM,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      opacity: dim ? 0.55 : 1,
      transform: [{ translateY: playable ? -4 : 0 }],
    },
    shadowStyle(theme, 'sm'),
  ];
  if (!onTap) {
    return (
      <View testID={testID} accessibilityRole="image" accessibilityLabel={name} style={style}>
        {face}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${name}${playable ? `, ${canPlay}` : ''}`}
      accessibilityState={{ disabled: disabled || !playable }}
      disabled={disabled}
      onPress={() => onTap(id)}
      style={style}
    >
      {face}
    </Pressable>
  );
});

function CardBack({ width, accent }: { width: number; accent: string }) {
  return (
    <View
      style={{
        width,
        height: Math.round(width * 1.4),
        borderRadius: Math.round(width * 0.12),
        borderWidth: 2,
        borderColor: alpha('#ffffff', 0.7),
        backgroundColor: accent,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View style={{ width: '55%', height: '55%', borderRadius: width, borderWidth: 2, borderColor: alpha('#ffffff', 0.45) }} />
    </View>
  );
}

export function WhotView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<WhotState>) {
  const motion = useMotion();
  const graphics = useGraphics(WHOT_ID);
  const RichBoard = graphics?.art.Board;

  // Your card and each computer turn after it, played back one at a time.
  const pb = usePlayback(real, whotFrames, motion.reduced);
  const state = pb.state;
  const table = useWhot(state, dispatch, { paused: paused || pb.busy, ended });
  const { events, seq } = useGameEvents(state, whotEvents, 'card');
  const room = useBoardFit(TABLE_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const accent = gameAccent(theme, WHOT_ID);
  const ink = mix(accent, '#000000', 0.15);

  const gap = 8;
  const inner = room.width - theme.spacing.md * 2;
  const across = Math.min(7, Math.max(4, table.hand.length));
  const cardW = Math.max(46, Math.min(84, Math.floor((inner - gap * (across - 1)) / across)));
  const pileW = Math.max(64, Math.min(104, Math.round(cardW * 1.25)));
  const backW = Math.max(14, Math.round(cardW * 0.32));

  const top = state.pile[state.pile.length - 1];
  const disabled = paused || ended || table.locked || state.over || state.turn !== 0 || pb.busy;
  const status = pb.busy ? labels.computerMoving : whotStatus(state, table, labels);
  const picked = findEvent(events, 'cardsPicked');
  const lastCard = findEvent(events, 'lastCard');
  const marketLabel = state.pending ? labels.whotPickCards.replace('{n}', String(state.pending.count)) : labels.whotGoToMarket;
  const news = table.since
    .map((e) => (e.kind === 'tender' ? labels.whotTender : whotEntryText(state, e, labels)))
    .filter((t): t is string => !!t)
    .slice(-3);
  const caption = typeStyle(theme, theme.typography.caption);

  const opponents = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap }}>
      {state.hands.slice(1).map((h, i) => {
        const p = i + 1;
        const onLast = h.length === 1 && !state.over;
        return (
          <View
            key={p}
            testID={`whot-opponent-${p}`}
            style={{ alignItems: 'center', gap: 4, padding: theme.spacing.sm, borderRadius: theme.radii.md, backgroundColor: c.surface, borderWidth: 1, borderColor: onLast ? c.warning : c.border, minWidth: 96 }}
          >
            <Text style={[caption, { color: c.textMuted }]}>{whotPlayerName(state, p, labels)}</Text>
            <View style={{ flexDirection: 'row' }}>
              {h.slice(0, 8).map((_, k) => (
                <View key={k} style={{ marginLeft: k ? -Math.round(backW * 0.55) : 0 }}>
                  <CardBack width={backW} accent={accent} />
                </View>
              ))}
            </View>
            <Text style={[typeStyle(theme, theme.typography.body), { color: onLast ? c.warning : c.text, fontWeight: '700' }]}>
              {onLast ? labels.whotLastCard.replace('{who}', '').trim() : `${h.length} ${labels.cards.toLowerCase()}`}
            </Text>
          </View>
        );
      })}
    </View>
  );

  const centre = (
    <View style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Pressable
          testID="whot-market"
          accessibilityRole="button"
          accessibilityLabel={`${marketLabel}, ${fmt(labels, labels.a11yCardCount, { n: state.stock.length })}`}
          accessibilityState={{ disabled: disabled || table.calling !== null }}
          disabled={disabled || table.calling !== null}
          onPress={table.goToMarket}
        >
          <View style={{ position: 'absolute', top: -4, left: 4 }}>
            <CardBack width={pileW} accent={accent} />
          </View>
          <CardBack width={pileW} accent={accent} />
        </Pressable>
        <Text style={[caption, { color: state.pending ? c.warning : c.textMuted, fontWeight: '700' }]}>
          {marketLabel} · {state.stock.length}
        </Text>
      </View>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Pop trigger={state.pile.length}>
          <Land present={state.pile.length}>
          <Card id={top} name={whotCardName(top, labels)} width={pileW} theme={theme} ink={ink} playable={false} dim={false} disabled testID="whot-pile" />
          </Land>
        </Pop>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 18 }}>
          {state.call && <WhotShapeMark shape={state.call} size={14} color={ink} />}
          <Text style={[caption, { color: c.textMuted, fontWeight: '700' }]}>{state.call ? labels.whotShapes[state.call] : whotCardName(top, labels)}</Text>
        </View>
      </View>
    </View>
  );

  const picker =
    table.calling !== null ? (
      <View testID="whot-shapes" accessibilityLabel={labels.whotChooseShape} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap }}>
        {WHOT_SUITS.map((suit) => (
          <Pressable
            key={suit}
            testID={`whot-call-${suit}`}
            accessibilityRole="button"
            accessibilityLabel={labels.whotShapes[suit]}
            onPress={() => table.chooseCall(suit)}
            style={{ width: 56, height: 56, borderRadius: theme.radii.md, borderWidth: 2, borderColor: c.border, backgroundColor: CREAM, alignItems: 'center', justifyContent: 'center' }}
          >
            <WhotShapeMark shape={suit} size={32} color={ink} />
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" onPress={table.cancel} style={{ padding: theme.spacing.sm }}>
          <Text style={[caption, { color: c.textMuted }]}>{labels.whotPutBack}</Text>
        </Pressable>
      </View>
    ) : null;

  const hand = (
    <Shake trigger={picked ? seq : null}>
      <View testID="whot-hand" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap, rowGap: gap + 4, paddingTop: 8 }}>
        {table.hand.map((id) => (
          <Card
            canPlay={labels.a11yCanPlay}
            key={id}
            id={id}
            name={whotCardName(id, labels)}
            width={cardW}
            theme={theme}
            ink={ink}
            playable={!disabled && table.playable.has(id)}
            dim={!disabled && !table.playable.has(id)}
            disabled={disabled}
            onTap={table.tapCard}
            testID={`whot-card-${id}`}
          />
        ))}
      </View>
    </Shake>
  );

  const statusEl = status ? (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: state.pending ? c.warning : c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
      {lastCard ? `${labels.whotLastCard.replace('{who}', whotPlayerName(state, lastCard.player, labels))} ` : ''}
      {status}
    </Text>
  ) : null;
  const newsEl = news.length ? (
    <View testID="whot-news" style={{ gap: 2 }}>
      {news.map((t, k) => (
        <Text key={`${state.logCount}-${k}`} style={[caption, { color: c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
          {t}
        </Text>
      ))}
    </View>
  ) : null;
  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={labels.cards} value={state.hands[0].length} align={room.wide ? 'flex-start' : 'center'} icon="star" />
      <Stat label={labels.whotMarket} value={state.stock.length} align={room.wide ? 'flex-start' : 'center'} />
      <Stat label={labels.moves} value={state.moves} align={room.wide ? 'flex-start' : 'center'} />
    </View>
  );

  const tableEl = graphics && RichBoard ? (
    <View onLayout={room.onBoardLayout}>
      <RichBoard state={state} model={table} playback={pb} look={graphics.look} animation={graphics.animation} motion={motion} theme={theme} labels={labels} width={room.width} height={room.height} wide={room.wide} disabled={disabled} marketLabel={marketLabel} />
      <FloatUp trigger={picked ? seq : null} text={picked ? `+${picked.cards}` : ''} color={c.warning} style={{ bottom: '18%', right: '12%' }} />
    </View>
  ) : (
    <View
      testID="whot-table"
      onLayout={room.onBoardLayout}
      style={[
        { width: room.width, gap: theme.spacing.md, padding: theme.spacing.md, borderRadius: theme.radii.lg, backgroundColor: mix(accent, c.surface, 0.88), alignItems: 'center' },
        shadowStyle(theme, 'md'),
      ]}
    >
      {opponents}
      {centre}
      {picker}
      {hand}
      <FloatUp trigger={picked ? seq : null} text={picked ? `+${picked.cards}` : ''} color={c.warning} style={{ bottom: '18%', right: '12%' }} />
    </View>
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
