import React, { CSSProperties, memo, useEffect, useMemo, useState } from 'react';
import { PT_BOARD, PT_FINE, PT_GROUPS, PT_SPACES, PropertyTradeState, ptOptions } from '@sagegames/game-property-trade';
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
  ptFeed,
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
  Skin,
} from '@sagegames/react-headless';
import { Button, FloatUp, Pop, row, Shake, stack, typeStyle, useMotion } from '../ui';
import { Die } from './dice';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';

const PROPERTY_TRADE_ID = 'game_property_trade_001';
const BOARD_MAX = 660;
const N = 10;
/** The rich design's names for the players' colours. */
const PLAYER_SHADES = ['yours', 'player2', 'player3', 'player4'];
const HOUSE = '#14532d';
const TOWER = '#7f1d1d';

interface SpaceProps {
  i: number;
  state: PropertyTradeState;
  size: number;
  theme: SageTheme;
  labels: SageLabels;
  selected: boolean;
  focus: boolean;
  /** Changes when something happens on this space, so it pops. */
  bump: number | null;
  onPick: (i: number) => void;
}

/** One space of the ring: a colour band toward the middle with its buildings, the owner's corner, and the name when there is room. */
const Space = memo(function Space({ i, state, size, theme, labels, selected, focus, bump, onPick }: SpaceProps) {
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
  const bandStyle: CSSProperties =
    side === 'top'
      ? { left: 0, right: 0, bottom: 0, height: band }
      : side === 'bottom'
        ? { left: 0, right: 0, top: 0, height: band }
        : side === 'left'
          ? { top: 0, bottom: 0, right: 0, width: band }
          : { top: 0, bottom: 0, left: 0, width: band };
  const vertical = side === 'left' || side === 'right';
  const showName = size >= 52;
  const corner = side === 'corner';
  const flag = Math.round(size * 0.24);
  return (
    <button
      type="button"
      data-testid={`pt-space-${i}`}
      aria-label={ptSpaceLabel(state, i, labels)}
      aria-pressed={selected}
      onClick={() => onPick(i)}
      style={{
        position: 'absolute',
        left: col * size,
        top: r * size,
        width: size,
        height: size,
        padding: 0,
        boxSizing: 'border-box',
        isolation: 'isolate',
        border: skin ? 'none' : `1px solid ${alpha(c.text, 0.18)}`,
        background: skin ? 'none' : state.mortgaged[i] ? `repeating-linear-gradient(135deg, ${c.surfaceAlt}, ${c.surfaceAlt} 4px, ${c.surface} 4px, ${c.surface} 8px)` : corner ? c.surfaceAlt : c.surface,
        color: print,
        cursor: 'pointer',
        overflow: skin ? 'visible' : 'hidden',
        outline: selected || focus ? `3px solid ${c.focus}` : 'none',
        outlineOffset: -3,
        zIndex: selected ? 2 : undefined,
        touchAction: 'manipulation',
      }}
    >
      {skin?.behind('space', size, size, { corner: side === 'corner', side, group: sp.group, closed: !!state.mortgaged[i] })}
      <Pop trigger={bump} style={{ position: 'absolute', inset: 0 }}>
        {colour ? (
          <span aria-hidden style={{ position: 'absolute', background: skin ? 'none' : colour, display: 'flex', flexDirection: vertical ? 'column' : 'row', alignItems: 'center', justifyContent: 'center', gap: 2, ...bandStyle }}>
            {h === 5 && skin ? (
              skin.draw('house', band * 1.1, band * 1.1, { tower: true })
            ) : h === 5 ? (
              <span style={{ width: vertical ? band * 0.6 : band * 1.6, height: vertical ? band * 1.6 : band * 0.6, background: TOWER, border: '1px solid #ffffff', borderRadius: 2 }} />
            ) : (
              Array.from({ length: h }, (_, k) => skin ? <span key={k} style={{ display: 'flex' }}>{skin.draw('house', band * 0.6, band * 0.6)}</span> : <span key={k} style={{ width: band * 0.45, height: band * 0.45, background: HOUSE, border: '1px solid #ffffff', borderRadius: 1 }} />)
            )}
          </span>
        ) : null}
        {owner >= 0 ? (
          <span aria-hidden style={{ position: 'absolute', left: side === 'right' ? band : 0, top: side === 'bottom' ? band : 0, width: 0, height: 0, borderStyle: 'solid', borderWidth: `${flag}px ${flag}px 0 0`, borderColor: `${ownerColour} transparent transparent transparent` }} />
        ) : null}
        <span
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            padding: Math.max(2, Math.round(size * 0.06)),
            paddingTop: side === 'bottom' ? band + 1 : undefined,
            paddingBottom: side === 'top' ? band + 1 : undefined,
            paddingLeft: side === 'right' ? band + 2 : undefined,
            paddingRight: side === 'left' ? band + 2 : undefined,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            lineHeight: 1.1,
          }}
        >
          {PT_MARKS[sp.kind] ? <span style={{ fontSize: Math.round(size * (showName ? 0.26 : 0.4)), opacity: 0.8 }}>{PT_MARKS[sp.kind]}</span> : null}
          {showName ? <span style={{ fontSize: Math.max(8, Math.round(size * 0.13)), fontWeight: 600, overflow: 'hidden', maxHeight: '2.3em', wordBreak: 'break-word' }}>{sp.name}</span> : null}
          {showName && sp.price !== undefined && owner < 0 ? <span style={{ fontSize: Math.max(8, Math.round(size * 0.12)), color: skin ? print : c.textMuted }}>{sp.price}</span> : null}
        </span>
      </Pop>
    </button>
  );
});

/** The dice, the card just drawn, the round and the latest news, in the middle of the ring. */
function Middle({ state, size, theme, labels, accent, skin, colourOf }: { state: PropertyTradeState; size: number; theme: SageTheme; labels: SageLabels; accent: string; skin: Skin | null; colourOf: (p: number) => string }) {
  const c = theme.colors;
  const w = propertyTradeWords(labels);
  const card = ptLastCard(state);
  const lastRoll = [...state.log].reverse().find((e) => e.kind === 'roll');
  const die = Math.max(26, Math.min(56, Math.round(size * 0.11)));
  const feed = size >= 420 ? ptFeed(state, labels, 4) : [];
  const inset = size / N + 6;
  return (
    <div style={{ position: 'absolute', left: inset, top: inset, right: inset, bottom: inset, ...stack(8, { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }) }}>
      <div style={row(10)}>
        {[0, 1].map((k) => (
          <Die
            key={k}
            skin={skin}
            value={state.dice ? state.dice[k] : null}
            size={die}
            theme={theme}
            rollKey={lastRoll?.n}
            accent={accent}
            label={state.dice ? `${fmt(labels, w.logRoll, { who: ptPlayerName(state, lastRoll?.by ?? 0, labels), a: state.dice[0], b: state.dice[1] })}` : w.roll}
            testId={`pt-die-${k}`}
          />
        ))}
      </div>
      <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>
        {state.rounds > 0 ? fmt(labels, w.roundOf, { n: state.round, of: state.rounds }) : fmt(labels, w.round, { n: state.round })}
        {state.shadePot ? ` · ${fmt(labels, w.pot, { n: state.pot })}` : ''}
      </div>
      {card ? (
        <Pop trigger={card.n}>
          <div
            data-testid="pt-card"
            style={{
              maxWidth: Math.max(150, size * 0.56),
              padding: '8px 12px',
              borderRadius: theme.radii.md,
              background: card.deck === 'lucky' ? mix(accent, c.surface, 0.78) : mix('#0284c7', c.surface, 0.8),
              border: `1px solid ${alpha(c.text, 0.2)}`,
              ...typeStyle(theme, theme.typography.caption),
              color: c.text,
              textAlign: 'center',
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: 2 }}>{card.deck === 'lucky' ? w.luckyDeck : w.hallDeck}</div>
            {ptCardText(labels, card.deck!, card.card!)}
          </div>
        </Pop>
      ) : null}
      {feed.length ? (
        <div aria-hidden style={{ ...stack(2), width: '100%', maxWidth: size * 0.66 }}>
          {feed.map((f) => (
            <div key={f.n} style={{ ...typeStyle(theme, theme.typography.caption), color: f.by === 0 ? c.text : c.textMuted, display: 'flex', gap: 6, alignItems: 'baseline' }}>
              <span style={{ width: 7, height: 7, borderRadius: 4, flex: 'none', background: colourOf(f.by) }} />
              <span>{f.text}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function PropertyTradeView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<PropertyTradeState>) {
  const motion = useMotion();
  // Your roll and the computers' turns, played back a moment at a time.
  const pb = usePlayback(real, propertyTradeFrames, motion.reduced);
  const state = pb.state;
  const w = propertyTradeWords(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const o = useMemo(() => (off ? null : ptOptions(state, 0)), [state, off]);
  const { events, seq } = useGameEvents(state, propertyTradeEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const skin = useSkin(PROPERTY_TRADE_ID);
  const accent = skin ? c.primary : gameAccent(theme, PROPERTY_TRADE_ID);
  const colourOf = (p: number) => (skin ? skin.color(PLAYER_SHADES[p]) : PT_TOKEN_COLOURS[p]);
  const [picked, setPicked] = useState<number | null>(null);
  const [cursor, setCursor] = useState(0);
  const [offerAmount, setOfferAmount] = useState(0);
  useEffect(() => {
    if (picked !== null) setOfferAmount(ptFirstOffer(real, picked));
    // A new first offer only when another space is picked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked]);

  const act = (type: string, payload: unknown = {}) => {
    if (!off) dispatch(type, payload);
  };

  useGameKeys((e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowright' || k === 'arrowdown') setCursor((i) => (i + 1) % PT_SPACES);
    else if (k === 'arrowleft' || k === 'arrowup') setCursor((i) => (i + PT_SPACES - 1) % PT_SPACES);
    else if (k === 'enter') setPicked((p) => (p === cursor ? null : cursor));
    else if (k === 'escape') setPicked(null);
    else if (!o) return false;
    else if ((k === 'r' || k === ' ') && o.roll) act('ROLL');
    else if (k === 'b' && o.buy) act('BUY');
    else if (k === 'd' && o.decline) act('DECLINE');
    else if (k === 'e' && o.end) act('END');
    else if (k === 'f' && o.fine) act('FINE');
    else if (k === 'p' && o.usePass) act('USEPASS');
    else if (k === 'x' && o.fold) act('FOLD');
    else return false;
    return true;
  }, !paused && !ended);

  const side = room.width ? Math.max(BOARD_MIN, Math.min(room.width, Math.max(BOARD_MIN, room.height || room.width))) : 360;
  const cell = side / N;
  const worths = ptWorths(state);
  const status = pb.busy ? labels.computerMoving : propertyTradeStatus(state, labels);
  const scored = findEvent(events, 'scored');
  const lost = findEvent(events, 'pointsLost');
  const wide = room.wide;

  // The latest change on each space, so it pops when bought or built on.
  const bumps = useMemo(() => {
    const m = new Map<number, number>();
    for (const e of state.log) for (const ch of e.changes ?? []) m.set(ch[0], e.n);
    return m;
  }, [state.log]);
  const lastN = state.log.length ? state.log[state.log.length - 1].n : 0;

  // Tokens, fanned out when several share a space.
  const tokens: React.ReactNode[] = [];
  const crowd = new Map<number, number>();
  const t = Math.max(10, Math.round(cell * (skin ? 0.36 : 0.3)));
  state.players.forEach((p, q) => {
    if (p.out) return;
    const k = crowd.get(p.pos) ?? 0;
    crowd.set(p.pos, k + 1);
    const [col, r] = ptCell(p.pos);
    const dx = (k % 2) * (t * 0.9) - t * 0.45;
    const dy = Math.floor(k / 2) * (t * 0.9) - t * 0.2;
    tokens.push(
      <span
        key={q}
        data-testid={`pt-token-${q}`}
        aria-hidden
        style={{
          position: 'absolute',
          left: col * cell + cell / 2 + dx - t / 2,
          top: r * cell + cell / 2 + dy - t / 2,
          width: t,
          height: t,
          borderRadius: '50%',
          isolation: 'isolate',
          background: skin ? 'none' : PT_TOKEN_COLOURS[q],
          border: skin ? 'none' : '2px solid #ffffff',
          boxSizing: 'border-box',
          boxShadow: skin ? 'none' : `0 1px 3px ${alpha('#000000', 0.4)}`,
          transition: motion.reduced ? undefined : 'left 100ms linear, top 100ms linear',
          pointerEvents: 'none',
          zIndex: 3,
          opacity: p.jail > 0 ? 0.75 : 1,
        }}
      >
        {skin?.behind('pawn', t, t, { who: q })}
      </span>
    );
  });

  const pick = (x: number) => {
    setCursor(x);
    setPicked((p) => (p === x ? null : x));
  };

  const board = (
    <div ref={room.board} data-testid="pt-board" role="group" aria-label={w.board} style={{ position: 'relative', width: side, height: side, flex: 'none', borderRadius: theme.radii.md, isolation: 'isolate', ...(skin ? null : { background: mix(accent, c.surface, 0.88), boxShadow: `inset 0 0 0 1px ${alpha(c.text, 0.15)}` }) }}>
      {skin?.behind('board', side, side)}
      {PT_BOARD.map((_, i) => (
        <Space key={i} i={i} state={state} size={cell} theme={theme} labels={labels} selected={picked === i} focus={!off && cursor === i && picked !== i} bump={bumps.get(i) ?? null} onPick={pick} />
      ))}
      <Middle state={state} size={side} theme={theme} labels={labels} accent={accent} skin={skin} colourOf={colourOf} />
      {tokens}
    </div>
  );

  const players = (
    <div role="list" style={stack(6, { alignSelf: 'stretch' })}>
      {state.players.map((p, q) => {
        const active = !state.over && (state.auction ? state.auction.toAct === q : state.turn === q);
        const money = <span style={{ ...typeStyle(theme, theme.typography.body), fontWeight: 700 }}>{p.out ? w.out : ptMoney(labels, p.cash)}</span>;
        return (
          <div
            key={q}
            role="listitem"
            data-testid={`pt-player-${q}`}
            style={{
              ...row(8, { alignItems: 'center' }),
              position: 'relative',
              padding: '6px 10px',
              borderRadius: theme.radii.md,
              background: active ? alpha(colourOf(q), 0.14) : c.surfaceAlt,
              border: `1px solid ${active ? colourOf(q) : 'transparent'}`,
              opacity: p.out ? 0.5 : 1,
            }}
          >
            <span aria-hidden style={{ width: 12, height: 12, borderRadius: 6, background: colourOf(q), flex: 'none' }} />
            <div style={stack(0, { flex: 1, minWidth: 0 })}>
              <span style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>
                {ptPlayerName(state, q, labels)}
                {p.jail > 0 ? ` · ${w.held}` : ''}
                {p.passes.length ? ` · ${fmt(labels, w.passes, { n: p.passes.length })}` : ''}
              </span>
              {q === 0 ? <Shake trigger={lost ? seq : null}>{money}</Shake> : money}
            </div>
            <span style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{p.out ? '' : fmt(labels, w.worth, { n: worths[q] })}</span>
            {q === 0 ? <FloatUp trigger={scored ? seq : null} text={scored ? `+${scored.points}` : ''} color={c.success} style={{ top: -4, right: 8 }} /> : null}
          </div>
        );
      })}
    </div>
  );

  const buttons: React.ReactNode[] = [];
  if (o) {
    if (o.fold) {
      const bid = state.auction?.bid ?? 0;
      const steps = [o.minBid, bid + 50, bid + 100].filter((v, k, all) => v >= o.minBid && v <= o.maxBid && all.indexOf(v) === k);
      for (const v of o.bid ? steps : []) buttons.push(<Button key={`bid${v}`} compact label={fmt(labels, w.bid, { n: v })} onClick={() => act('BID', { amount: v })} testId={`pt-bid-${v}`} />);
      buttons.push(<Button key="fold" compact variant="secondary" label={w.fold} onClick={() => act('FOLD')} testId="pt-fold" />);
    }
    if (o.roll) buttons.push(<Button key="roll" compact label={w.roll} onClick={() => act('ROLL')} testId="pt-roll" />);
    if (o.fine) buttons.push(<Button key="fine" compact variant="secondary" label={fmt(labels, w.fine, { n: PT_FINE })} onClick={() => act('FINE')} testId="pt-fine" />);
    if (o.usePass) buttons.push(<Button key="pass" compact variant="secondary" label={w.usePass} onClick={() => act('USEPASS')} testId="pt-pass" />);
    if (o.decline) {
      buttons.push(<Button key="buy" compact disabled={!o.buy} label={fmt(labels, w.buy, { n: PT_BOARD[state.pending].price! })} onClick={() => act('BUY')} testId="pt-buy" />);
      buttons.push(<Button key="decline" compact variant="secondary" label={state.auctions ? w.toAuction : w.decline} onClick={() => act('DECLINE')} testId="pt-decline" />);
    }
    if (o.pay && state.debt) buttons.push(<Button key="pay" compact label={fmt(labels, w.pay, { n: state.debt.amount })} onClick={() => act('PAY')} testId="pt-pay" />);
    if (o.raise) buttons.push(<Button key="raise" compact label={w.raise} onClick={() => act('RAISE')} testId="pt-raise" />);
    if (o.bankrupt) buttons.push(<Button key="bankrupt" compact variant="danger" label={w.bankrupt} onClick={() => act('BANKRUPT')} testId="pt-bankrupt" />);
    if (o.end) buttons.push(<Button key="end" compact label={w.end} onClick={() => act('END')} testId="pt-end" />);
  }
  const actions = buttons.length ? <div style={row(8, { flexWrap: 'wrap', justifyContent: wide ? 'flex-start' : 'center' })}>{buttons}</div> : null;

  let panel: React.ReactNode = null;
  if (picked !== null) {
    const sp = PT_BOARD[picked];
    const owner = state.owner[picked];
    const acts = off ? [] : ptSpaceActions(state, picked);
    const offerable = !!o && o.offer.includes(picked);
    const caption = { ...typeStyle(theme, theme.typography.caption), color: c.textMuted };
    panel = (
      <div data-testid="pt-panel" style={{ ...stack(6), alignSelf: 'stretch', padding: 12, borderRadius: theme.radii.md, background: c.surfaceAlt, borderLeft: `6px solid ${sp.group !== undefined ? PT_GROUPS[sp.group].color : alpha(c.text, 0.2)}` }}>
        <div style={row(8, { justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap' })}>
          <strong style={typeStyle(theme, theme.typography.body)}>{sp.name}</strong>
          <span style={caption}>
            {sp.price === undefined ? '' : owner >= 0 ? fmt(labels, w.ownedBy, { name: ptPlayerInside(state, owner, labels) }) : w.forSale}
            {state.mortgaged[picked] ? ` · ${w.mortgaged}` : ''}
          </span>
        </div>
        {ptSpaceDetails(picked, labels).map((line) => (
          <div key={line} style={caption}>
            {line}
          </div>
        ))}
        {acts.length ? (
          <div style={row(6, { flexWrap: 'wrap' })}>
            {acts.map((a) => (
              <Button
                key={a.type}
                compact
                variant={a.type === 'BUILD' ? 'primary' : 'secondary'}
                label={fmt(labels, a.type === 'BUILD' ? (a.tower ? w.buildTower : w.build) : a.type === 'SELL' ? w.sell : a.type === 'MORTGAGE' ? w.mortgage : w.unmortgage, { n: a.amount })}
                onClick={() => act(a.type, { space: picked })}
                testId={`pt-${a.type.toLowerCase()}`}
              />
            ))}
          </div>
        ) : null}
        {offerable ? (
          <div style={row(6, { flexWrap: 'wrap', alignItems: 'center' })}>
            <Button compact variant="ghost" label="−" ariaLabel={w.offerLess} onClick={() => setOfferAmount((v) => Math.max(10, v - 10))} testId="pt-offer-less" />
            <Button compact label={fmt(labels, w.offer, { n: offerAmount })} disabled={offerAmount > state.players[0].cash} onClick={() => act('OFFER', { space: picked, amount: offerAmount })} testId="pt-offer" />
            <Button compact variant="ghost" label="+" ariaLabel={w.offerMore} onClick={() => setOfferAmount((v) => Math.min(state.players[0].cash, v + 10))} testId="pt-offer-more" />
            <span style={caption}>{fmt(labels, w.offersLeft, { n: state.offersLeft })}</span>
          </div>
        ) : null}
        <div>
          <Button compact variant="ghost" label={w.close} onClick={() => setPicked(null)} testId="pt-close" />
        </div>
      </div>
    );
  }

  const statusEl = status ? (
    <Pop trigger={lastN}>
      <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: c.text, textAlign: wide ? 'left' : 'center' }}>
        {status}
      </div>
    </Pop>
  ) : null;

  if (wide) {
    return (
      <div ref={room.area} data-testid="property-trade" style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center', width: '100%' })}>
        {board}
        <div style={stack(theme.spacing.md, { width: 260, flex: 'none' })}>
          {players}
          {statusEl}
          {actions}
          {panel}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{w.keysHint}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} data-testid="property-trade" style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {statusEl}
      {actions}
      {board}
      {panel}
      {players}
    </div>
  );
}
