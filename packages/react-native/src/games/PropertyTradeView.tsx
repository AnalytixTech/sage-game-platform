import React, { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View, ViewStyle } from 'react-native';
import { PT_BOARD, PT_FINE, PT_GROUPS, PropertyTradeState, ptOptions } from '@sagegames/game-property-trade';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  PT_MARKS,
  PT_TOKEN_COLOURS,
  ptCardText,
  ptCell,
  ptFirstOffer,
  ptLastCard,
  ptMoney,
  ptPlayerInside, ptPlayerName,
  ptSide,
  ptSpaceActions,
  ptSpaceDetails,
  ptSpaceLabel,
  ptWorths,
  propertyTradeEvents,
  propertyTradeFrames,
  propertyTradeStatus,
  propertyTradeWords,
  SageLabels,
  SageTheme,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { BOARD_MIN, Button, FloatUp, Pop, Shake, SIDE_PANEL, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { Die } from './Dice';

const PROPERTY_TRADE_ID = 'game_property_trade_001';
const BOARD_MAX = 660;
const N = 10;
/** The rich design's names for the players' colours. */
const PLAYER_SHADES = ['yours', 'player2', 'player3', 'player4'];
const HOUSE = '#14532d';
const TOWER = '#7f1d1d';

/** One space of the ring: a colour band toward the middle with its buildings, the owner's mark, and the name when there is room. */
const Space = memo(function Space({ i, state, size, theme, labels, selected, bump, onPick }: { i: number; state: PropertyTradeState; size: number; theme: SageTheme; labels: SageLabels; selected: boolean; bump: number | null; onPick: (i: number) => void }) {
  const c = theme.colors;
  const sp = PT_BOARD[i];
  const [col, r] = ptCell(i);
  const side = ptSide(i);
  const band = Math.max(5, Math.round(size * 0.2));
  const owner = state.owner[i];
  const h = state.houses[i];
  const skin = useSkin(PROPERTY_TRADE_ID);
  const print = skin ? skin.color('print') : c.text;
  const ownerColour = owner < 0 ? '' : skin ? skin.color(PLAYER_SHADES[owner]) : PT_TOKEN_COLOURS[owner];
  const colour = sp.group !== undefined ? PT_GROUPS[sp.group].color : null;
  const vertical = side === 'left' || side === 'right';
  const bandStyle: ViewStyle =
    side === 'top' ? { left: 0, right: 0, bottom: 0, height: band } : side === 'bottom' ? { left: 0, right: 0, top: 0, height: band } : side === 'left' ? { top: 0, bottom: 0, right: 0, width: band } : { top: 0, bottom: 0, left: 0, width: band };
  const showName = size >= 52;
  return (
    <Pressable
      testID={`pt-space-${i}`}
      accessibilityRole="button"
      accessibilityLabel={ptSpaceLabel(state, i, labels)}
      accessibilityState={{ selected }}
      onPress={() => onPick(i)}
      style={{
        position: 'absolute',
        left: col * size,
        top: r * size,
        width: size,
        height: size,
        borderWidth: selected ? 3 : skin ? 0 : 1,
        borderColor: selected ? c.focus : alpha(c.text, 0.18),
        backgroundColor: skin ? 'transparent' : state.mortgaged[i] ? c.surfaceAlt : side === 'corner' ? c.surfaceAlt : c.surface,
        opacity: state.mortgaged[i] ? 0.6 : 1,
        overflow: skin ? 'visible' : 'hidden',
      }}
    >
      {skin ? <View style={{ position: 'absolute', left: selected ? -3 : 0, top: selected ? -3 : 0 }}>{skin.draw('space', size, size, { corner: side === 'corner', side, group: sp.group, closed: !!state.mortgaged[i] })}</View> : null}
      <Pop trigger={bump} style={{ flex: 1 }}>
        {colour ? (
          <View style={{ position: 'absolute', backgroundColor: skin ? 'transparent' : colour, flexDirection: vertical ? 'column' : 'row', alignItems: 'center', justifyContent: 'center', gap: 2, ...bandStyle }}>
            {h === 5 && skin ? (
              skin.draw('house', band * 1.1, band * 1.1, { tower: true })
            ) : h === 5 ? (
              <View style={{ width: vertical ? band * 0.6 : band * 1.6, height: vertical ? band * 1.6 : band * 0.6, backgroundColor: TOWER, borderWidth: 1, borderColor: '#ffffff', borderRadius: 2 }} />
            ) : (
              Array.from({ length: h }, (_, k) => skin ? <View key={k}>{skin.draw('house', band * 0.6, band * 0.6)}</View> : <View key={k} style={{ width: band * 0.45, height: band * 0.45, backgroundColor: HOUSE, borderWidth: 1, borderColor: '#ffffff' }} />)
            )}
          </View>
        ) : null}
        {owner >= 0 ? <View style={{ position: 'absolute', left: side === 'right' ? band + 1 : 1, top: side === 'bottom' ? band + 1 : 1, width: Math.round(size * 0.18), height: Math.round(size * 0.18), borderRadius: size, backgroundColor: ownerColour }} /> : null}
        <View
          style={{
            position: 'absolute',
            left: side === 'right' ? band : 0,
            right: side === 'left' ? band : 0,
            top: side === 'bottom' ? band : 0,
            bottom: side === 'top' ? band : 0,
            alignItems: 'center',
            justifyContent: 'center',
            padding: 2,
          }}
        >
          {PT_MARKS[sp.kind] ? <Text style={{ fontSize: Math.round(size * (showName ? 0.24 : 0.36)), color: print, opacity: 0.8 }}>{PT_MARKS[sp.kind]}</Text> : null}
          {showName ? (
            <Text numberOfLines={2} style={{ fontSize: Math.max(8, Math.round(size * 0.13)), fontWeight: '600', color: print, textAlign: 'center' }}>
              {sp.name}
            </Text>
          ) : null}
        </View>
      </Pop>
    </Pressable>
  );
});

export function PropertyTradeView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<PropertyTradeState>) {
  const motion = useMotion();
  // Your roll and the computers' turns, played back a moment at a time.
  const pb = usePlayback(real, propertyTradeFrames, motion.reduced);
  const state = pb.state;
  const w = propertyTradeWords(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const o = useMemo(() => (off ? null : ptOptions(state, 0)), [state, off]);
  const { events, seq } = useGameEvents(state, propertyTradeEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const skin = useSkin(PROPERTY_TRADE_ID);
  const accent = skin ? c.primary : gameAccent(theme, PROPERTY_TRADE_ID);
  const colourOf = (p: number) => (skin ? skin.color(PLAYER_SHADES[p]) : PT_TOKEN_COLOURS[p]);
  const [picked, setPicked] = useState<number | null>(null);
  const [offerAmount, setOfferAmount] = useState(0);
  useEffect(() => {
    if (picked !== null) setOfferAmount(ptFirstOffer(real, picked));
    // A new first offer only when another space is picked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked]);
  const act = (type: string, payload: unknown = {}) => {
    if (!off) dispatch(type, payload);
  };

  const side = Math.max(BOARD_MIN, Math.min(room.width, room.height));
  const cell = side / N;
  const worths = ptWorths(state);
  const status = pb.busy ? labels.computerMoving : propertyTradeStatus(state, labels);
  const scored = findEvent(events, 'scored');
  const lost = findEvent(events, 'pointsLost');
  const card = ptLastCard(state);
  const lastRoll = [...state.log].reverse().find((e) => e.kind === 'roll');
  const caption = [typeStyle(theme, theme.typography.caption), { color: c.textMuted }];
  const bumps = useMemo(() => {
    const m = new Map<number, number>();
    for (const e of state.log) for (const ch of e.changes ?? []) m.set(ch[0], e.n);
    return m;
  }, [state.log]);

  const crowd = new Map<number, number>();
  const t = Math.max(10, Math.round(cell * (skin ? 0.36 : 0.3)));
  const tokens = state.players.map((p, q) => {
    if (p.out) return null;
    const k = crowd.get(p.pos) ?? 0;
    crowd.set(p.pos, k + 1);
    const [col, r] = ptCell(p.pos);
    return (
      <View
        key={q}
        testID={`pt-token-${q}`}
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: col * cell + cell / 2 + (k % 2) * (t * 0.9) - t * 0.45 - t / 2,
          top: r * cell + cell / 2 + Math.floor(k / 2) * (t * 0.9) - t * 0.2 - t / 2,
          width: t,
          height: t,
          borderRadius: t / 2,
          backgroundColor: skin ? 'transparent' : PT_TOKEN_COLOURS[q],
          borderWidth: skin ? 0 : 2,
          borderColor: '#ffffff',
          opacity: p.jail > 0 ? 0.75 : 1,
        }}
      >
        {skin?.behind('pawn', t, t, { who: q })}
      </View>
    );
  });

  const die = Math.max(26, Math.min(52, Math.round(side * 0.11)));
  const board = (
    <View testID="pt-board" accessibilityLabel={w.board} onLayout={room.onBoardLayout} style={{ width: side, height: side, borderRadius: theme.radii.md, backgroundColor: skin ? 'transparent' : mix(accent, c.surface, 0.88) }}>
      {skin?.behind('board', side, side)}
      {PT_BOARD.map((_, i) => (
        <Space key={i} i={i} state={state} size={cell} theme={theme} labels={labels} selected={picked === i} bump={bumps.get(i) ?? null} onPick={(x) => setPicked((p) => (p === x ? null : x))} />
      ))}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: cell + 6, top: cell + 6, right: cell + 6, bottom: cell + 6, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[0, 1].map((k) => (
            <Die key={k} skin={skin} value={state.dice ? state.dice[k] : null} size={die} theme={theme} rollKey={lastRoll?.n} accent={accent} label={state.dice ? `${state.dice[0]}, ${state.dice[1]}` : w.roll} testID={`pt-die-${k}`} />
          ))}
        </View>
        <Text style={caption}>
          {state.rounds > 0 ? fmt(labels, w.roundOf, { n: state.round, of: state.rounds }) : fmt(labels, w.round, { n: state.round })}
          {state.shadePot ? ` · ${fmt(labels, w.pot, { n: state.pot })}` : ''}
        </Text>
        {card ? (
          <Pop trigger={card.n}>
            <View testID="pt-card" style={{ maxWidth: Math.max(150, side * 0.56), padding: 8, borderRadius: theme.radii.md, backgroundColor: card.deck === 'lucky' ? mix(accent, c.surface, 0.78) : mix('#0284c7', c.surface, 0.8) }}>
              <Text style={[typeStyle(theme, theme.typography.caption), { color: c.text, fontWeight: '700', textAlign: 'center' }]}>{card.deck === 'lucky' ? w.luckyDeck : w.hallDeck}</Text>
              <Text style={[typeStyle(theme, theme.typography.caption), { color: c.text, textAlign: 'center' }]}>{ptCardText(labels, card.deck!, card.card!)}</Text>
            </View>
          </Pop>
        ) : null}
      </View>
      {tokens}
    </View>
  );

  const players = (
    <View style={{ gap: 6, alignSelf: 'stretch' }}>
      {state.players.map((p, q) => {
        const active = !state.over && (state.auction ? state.auction.toAct === q : state.turn === q);
        const money = <Text style={[typeStyle(theme, theme.typography.body), { color: c.text, fontWeight: '700' }]}>{p.out ? w.out : ptMoney(labels, p.cash)}</Text>;
        return (
          <View
            key={q}
            testID={`pt-player-${q}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: theme.radii.md, backgroundColor: active ? alpha(colourOf(q), 0.14) : c.surfaceAlt, borderWidth: 1, borderColor: active ? colourOf(q) : 'transparent', opacity: p.out ? 0.5 : 1 }}
          >
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colourOf(q) }} />
            <View style={{ flex: 1 }}>
              <Text style={caption}>
                {ptPlayerName(state, q, labels)}
                {p.jail > 0 ? ` · ${w.held}` : ''}
                {p.passes.length ? ` · ${fmt(labels, w.passes, { n: p.passes.length })}` : ''}
              </Text>
              {q === 0 ? <Shake trigger={lost ? seq : null}>{money}</Shake> : money}
            </View>
            <Text style={caption}>{p.out ? '' : fmt(labels, w.worth, { n: worths[q] })}</Text>
            {q === 0 ? <FloatUp trigger={scored ? seq : null} text={scored ? `+${scored.points}` : ''} color={c.success} style={{ top: -4, right: 8 }} /> : null}
          </View>
        );
      })}
    </View>
  );

  const buttons: React.ReactNode[] = [];
  if (o) {
    if (o.fold) {
      const bid = state.auction?.bid ?? 0;
      const steps = [o.minBid, bid + 50, bid + 100].filter((v, k, all) => v >= o.minBid && v <= o.maxBid && all.indexOf(v) === k);
      for (const v of o.bid ? steps : []) buttons.push(<Button key={`bid${v}`} compact label={fmt(labels, w.bid, { n: v })} onPress={() => act('BID', { amount: v })} testID={`pt-bid-${v}`} />);
      buttons.push(<Button key="fold" compact variant="secondary" label={w.fold} onPress={() => act('FOLD')} testID="pt-fold" />);
    }
    if (o.roll) buttons.push(<Button key="roll" compact label={w.roll} onPress={() => act('ROLL')} testID="pt-roll" />);
    if (o.fine) buttons.push(<Button key="fine" compact variant="secondary" label={fmt(labels, w.fine, { n: PT_FINE })} onPress={() => act('FINE')} testID="pt-fine" />);
    if (o.usePass) buttons.push(<Button key="pass" compact variant="secondary" label={w.usePass} onPress={() => act('USEPASS')} testID="pt-pass" />);
    if (o.decline) {
      buttons.push(<Button key="buy" compact disabled={!o.buy} label={fmt(labels, w.buy, { n: PT_BOARD[state.pending].price! })} onPress={() => act('BUY')} testID="pt-buy" />);
      buttons.push(<Button key="decline" compact variant="secondary" label={state.auctions ? w.toAuction : w.decline} onPress={() => act('DECLINE')} testID="pt-decline" />);
    }
    if (o.pay && state.debt) buttons.push(<Button key="pay" compact label={fmt(labels, w.pay, { n: state.debt.amount })} onPress={() => act('PAY')} testID="pt-pay" />);
    if (o.raise) buttons.push(<Button key="raise" compact label={w.raise} onPress={() => act('RAISE')} testID="pt-raise" />);
    if (o.bankrupt) buttons.push(<Button key="bankrupt" compact variant="danger" label={w.bankrupt} onPress={() => act('BANKRUPT')} testID="pt-bankrupt" />);
    if (o.end) buttons.push(<Button key="end" compact label={w.end} onPress={() => act('END')} testID="pt-end" />);
  }
  const actions = buttons.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: room.wide ? 'flex-start' : 'center' }}>{buttons}</View> : null;

  let panel: React.ReactNode = null;
  if (picked !== null) {
    const sp = PT_BOARD[picked];
    const owner = state.owner[picked];
    const acts = off ? [] : ptSpaceActions(state, picked);
    const offerable = !!o && o.offer.includes(picked);
    panel = (
      <View testID="pt-panel" style={{ alignSelf: 'stretch', gap: 6, padding: 12, borderRadius: theme.radii.md, backgroundColor: c.surfaceAlt, borderLeftWidth: 6, borderLeftColor: sp.group !== undefined ? PT_GROUPS[sp.group].color : alpha(c.text, 0.2) }}>
        <Text style={[typeStyle(theme, theme.typography.body), { color: c.text, fontWeight: '700' }]}>{sp.name}</Text>
        {sp.price !== undefined ? (
          <Text style={caption}>
            {owner >= 0 ? fmt(labels, w.ownedBy, { name: ptPlayerInside(state, owner, labels) }) : w.forSale}
            {state.mortgaged[picked] ? ` · ${w.mortgaged}` : ''}
          </Text>
        ) : null}
        {ptSpaceDetails(picked, labels).map((line) => (
          <Text key={line} style={caption}>
            {line}
          </Text>
        ))}
        {acts.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {acts.map((a) => (
              <Button
                key={a.type}
                compact
                variant={a.type === 'BUILD' ? 'primary' : 'secondary'}
                label={fmt(labels, a.type === 'BUILD' ? (a.tower ? w.buildTower : w.build) : a.type === 'SELL' ? w.sell : a.type === 'MORTGAGE' ? w.mortgage : w.unmortgage, { n: a.amount })}
                onPress={() => act(a.type, { space: picked })}
                testID={`pt-${a.type.toLowerCase()}`}
              />
            ))}
          </View>
        ) : null}
        {offerable ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <Button compact variant="ghost" label="−" accessibilityLabel={w.offerLess} onPress={() => setOfferAmount((v) => Math.max(10, v - 10))} testID="pt-offer-less" />
            <Button compact label={fmt(labels, w.offer, { n: offerAmount })} disabled={offerAmount > state.players[0].cash} onPress={() => act('OFFER', { space: picked, amount: offerAmount })} testID="pt-offer" />
            <Button compact variant="ghost" label="+" accessibilityLabel={w.offerMore} onPress={() => setOfferAmount((v) => Math.min(state.players[0].cash, v + 10))} testID="pt-offer-more" />
            <Text style={caption}>{fmt(labels, w.offersLeft, { n: state.offersLeft })}</Text>
          </View>
        ) : null}
        <Button compact variant="ghost" label={w.close} onPress={() => setPicked(null)} testID="pt-close" />
      </View>
    );
  }

  const statusEl = status ? (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: c.text, textAlign: room.wide ? 'left' : 'center' }]}>
      {status}
    </Text>
  ) : null;

  if (room.wide) {
    return (
      <View testID="property-trade" onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'flex-start' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {players}
          {statusEl}
          {actions}
          {panel}
        </View>
      </View>
    );
  }
  return (
    <View testID="property-trade" onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {statusEl}
      {actions}
      {board}
      {panel}
      {players}
    </View>
  );
}
