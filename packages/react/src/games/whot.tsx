import React, { CSSProperties, memo } from 'react';
import { WHOT_DECK, WHOT_SUITS, WhotShape, WhotState } from '@sagegames/game-whot';
import {
  alpha,
  defaultLabels,
  fmt,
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
} from '@sagegames/react-headless';
import { FloatUp, Pop, row, shadowCss, Shake, stack, Stat, typeStyle, useLand, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';

const WHOT_ID = 'game_whot_001';
const TABLE_MAX = 640;
/** Card faces are cream with the shape in the game's colour, like a printed Whot pack. */
const CREAM = '#fbf7ef';

/**
 * Cards are buttons: no double-tap zoom on phones, and the lift on hover only on devices that
 * really hover (so it doesn't stick after a tap on a touch screen).
 */
const CARD_CSS = `
.sg-wh-card { touch-action: manipulation; -webkit-tap-highlight-color: transparent; transition: transform 140ms cubic-bezier(.2,.8,.3,1.2), opacity 140ms, box-shadow 140ms; }
@media (hover: hover) and (pointer: fine) { .sg-wh-card[data-playable="true"]:not(:disabled):hover { transform: translateY(-8px); } }
.sg-wh-card:focus-visible { outline: none; }
`;

/** A Whot shape drawn in a 100x100 box. */
export function WhotShapeIcon({ shape, size, color }: { shape: WhotShape; size: number; color: string }) {
  let body: React.ReactNode;
  switch (shape) {
    case 'circle':
      body = <circle cx="50" cy="50" r="40" fill={color} />;
      break;
    case 'triangle':
      body = <polygon points="50,10 92,86 8,86" fill={color} />;
      break;
    case 'cross':
      body = <path d="M38 8h24v30h30v24H62v30H38V62H8V38h30z" fill={color} />;
      break;
    case 'square':
      body = <rect x="12" y="12" width="76" height="76" fill={color} />;
      break;
    case 'star':
      body = <polygon points="50,6 61,38 95,38 67,58 78,92 50,72 22,92 33,58 5,38 39,38" fill={color} />;
      break;
    default:
      body = (
        <text x="50" y="62" textAnchor="middle" fontSize="34" fontWeight="800" fill={color} fontFamily="Georgia, serif">
          Whot
        </text>
      );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden focusable="false">
      {body}
    </svg>
  );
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
  cursor: boolean;
  disabled: boolean;
  onTap?: (id: number) => void;
  testId?: string;
}

/** One card face. Memoised so a move only redraws the cards that changed. */
const Card = memo(function Card({ canPlay = defaultLabels.a11yCanPlay, id, name, width, theme, ink, playable, dim, cursor, disabled, onTap, testId }: CardProps) {
  const c = theme.colors;
  const card = WHOT_DECK[id];
  const height = Math.round(width * 1.4);
  const corner = Math.max(11, Math.round(width * 0.24));
  const style: CSSProperties = {
    width,
    height,
    flex: 'none',
    padding: 0,
    position: 'relative',
    borderRadius: Math.round(width * 0.12),
    border: `2px solid ${playable ? c.primary : alpha('#000000', 0.12)}`,
    background: CREAM,
    color: ink,
    boxShadow: `${cursor ? `0 0 0 3px ${c.primary}, ` : ''}0 4px 0 ${alpha('#000000', 0.28)}`,
    transform: playable ? 'translateY(-4px)' : 'none',
    opacity: dim ? 0.55 : 1,
    display: 'grid',
    placeItems: 'center',
    cursor: onTap && !disabled && playable ? 'pointer' : 'default',
  };
  const number = (
    <span style={{ position: 'absolute', top: 3, left: 5, fontSize: corner, fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{card.number}</span>
  );
  const face = (
    <>
      {number}
      <WhotShapeIcon shape={card.shape} size={Math.round(width * (card.shape === 'whot' ? 0.78 : 0.55))} color={ink} />
      <span style={{ position: 'absolute', bottom: 3, right: 5, fontSize: corner, fontWeight: 800, lineHeight: 1, transform: 'rotate(180deg)' }}>{card.number}</span>
    </>
  );
  if (!onTap) {
    return (
      <div role="img" aria-label={name} data-testid={testId} style={style}>
        {face}
      </div>
    );
  }
  return (
    <button
      type="button"
      className="sg-wh-card"
      data-testid={testId}
      data-playable={playable}
      aria-label={`${name}${playable ? `, ${canPlay}` : ''}`}
      tabIndex={-1}
      disabled={disabled}
      onClick={() => onTap(id)}
      style={style}
    >
      {face}
    </button>
  );
});

/** The back of a card, for the market and the other players' hands. */
function CardBack({ width, accent }: { width: number; accent: string }) {
  return (
    <div
      aria-hidden
      style={{
        width,
        height: Math.round(width * 1.4),
        flex: 'none',
        borderRadius: Math.round(width * 0.12),
        border: `2px solid ${alpha('#ffffff', 0.7)}`,
        background: `repeating-linear-gradient(45deg, ${accent}, ${accent} 6px, ${mix(accent, '#000000', 0.25)} 6px, ${mix(accent, '#000000', 0.25)} 12px)`,
        boxShadow: `0 3px 0 ${alpha('#000000', 0.3)}`,
      }}
    />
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
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(TABLE_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, WHOT_ID);
  const ink = mix(accent, '#000000', 0.15);

  useGameKeys((e) => table.onKey(e.key), !paused && !ended);

  const width = room.width || 320;
  const gap = 8;
  // Up to seven cards across before the hand wraps; cards stay big enough to tap.
  const across = Math.min(7, Math.max(4, table.hand.length));
  const cardW = Math.max(46, Math.min(84, Math.floor((width - gap * (across - 1)) / across)));
  const pileW = Math.max(64, Math.min(104, Math.round(cardW * 1.25)));
  const backW = Math.max(14, Math.round(cardW * 0.32));

  const top = state.pile[state.pile.length - 1];
  const pileRef = useLand<HTMLDivElement>(state.pile.length);
  const disabled = paused || ended || table.locked || state.over || state.turn !== 0 || pb.busy;
  const status = pb.busy ? labels.computerMoving : whotStatus(state, table, labels);
  const picked = findEvent(events, 'cardsPicked');
  const lastCard = findEvent(events, 'lastCard');
  const marketLabel = state.pending ? fmt(labels, labels.whotPickCards, { n: state.pending.count }) : labels.whotGoToMarket;
  const news = table.since
    .map((e) => (e.kind === 'tender' ? labels.whotTender : whotEntryText(state, e, labels)))
    .filter((t): t is string => !!t)
    .slice(-3);

  const opponents = (
    <div style={row(gap, { justifyContent: 'center', flexWrap: 'wrap', alignSelf: 'stretch' })}>
      {state.hands.slice(1).map((h, i) => {
        const p = i + 1;
        const onLast = h.length === 1 && !state.over;
        return (
          <div
            key={p}
            data-testid={`whot-opponent-${p}`}
            style={stack(4, {
              alignItems: 'center',
              padding: `${theme.spacing.sm}px ${theme.spacing.md}px`,
              borderRadius: theme.radii.md,
              background: c.surface,
              border: `1px solid ${onLast ? c.warning : c.border}`,
              minWidth: 96,
            })}
          >
            <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{whotPlayerName(state, p, labels)}</div>
            <div aria-hidden style={row(0, { height: Math.round(backW * 1.4) })}>
              {h.slice(0, 8).map((_, k) => (
                <div key={k} style={{ marginLeft: k ? -Math.round(backW * 0.55) : 0 }}>
                  <CardBack width={backW} accent={accent} />
                </div>
              ))}
            </div>
            <div aria-label={fmt(labels, labels.a11yCardCount, { n: h.length })} style={{ ...typeStyle(theme, theme.typography.body), color: onLast ? c.warning : c.text, fontWeight: 700 }}>
              {onLast ? labels.whotLastCard.replace('{who}', '').trim() : fmt(labels, labels.a11yCardCount, { n: h.length })}
            </div>
          </div>
        );
      })}
    </div>
  );

  const centre = (
    <div style={row(theme.spacing.lg, { justifyContent: 'center', alignItems: 'center' })}>
      <div style={stack(6, { alignItems: 'center' })}>
        <button
          type="button"
          className="sg-wh-card"
          data-testid="whot-market"
          aria-label={`${marketLabel}, ${fmt(labels, labels.a11yCardCount, { n: state.stock.length })}`}
          disabled={disabled || table.calling !== null}
          onClick={table.goToMarket}
          style={{
            padding: 0,
            border: 'none',
            background: 'none',
            position: 'relative',
            cursor: disabled ? 'default' : 'pointer',
            borderRadius: Math.round(pileW * 0.12),
            boxShadow: !disabled && table.cursor === table.hand.length ? `0 0 0 3px ${c.primary}` : 'none',
          }}
        >
          <div style={{ position: 'absolute', top: -4, left: 4 }}>
            <CardBack width={pileW} accent={accent} />
          </div>
          <CardBack width={pileW} accent={accent} />
        </button>
        <div style={{ ...typeStyle(theme, theme.typography.caption), color: state.pending ? c.warning : c.textMuted, fontWeight: 700 }}>
          {marketLabel} · {state.stock.length}
        </div>
      </div>
      <div style={stack(6, { alignItems: 'center' })}>
        <div ref={pileRef}>
          <Card id={top} name={whotCardName(top, labels)} width={pileW} theme={theme} ink={ink} playable={false} dim={false} cursor={false} disabled testId="whot-pile" />
        </div>
        <div style={row(4, { ...typeStyle(theme, theme.typography.caption), color: c.textMuted, fontWeight: 700, minHeight: 18, alignItems: 'center' })}>
          {state.call ? (
            <>
              <WhotShapeIcon shape={state.call} size={14} color={ink} />
              {labels.whotShapes[state.call]}
            </>
          ) : (
            whotCardName(top, labels)
          )}
        </div>
      </div>
    </div>
  );

  const picker =
    table.calling !== null ? (
      <div role="group" aria-label={labels.whotChooseShape} data-testid="whot-shapes" style={row(gap, { justifyContent: 'center', flexWrap: 'wrap' })}>
        {WHOT_SUITS.map((suit, k) => (
          <button
            key={suit}
            type="button"
            className="sg-wh-card"
            data-testid={`whot-call-${suit}`}
            aria-label={`${k + 1}: ${labels.whotShapes[suit]}`}
            onClick={() => table.chooseCall(suit)}
            style={{
              width: 56,
              height: 56,
              borderRadius: theme.radii.md,
              border: `2px solid ${table.callCursor === k ? c.primary : c.border}`,
              background: CREAM,
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
            }}
          >
            <WhotShapeIcon shape={suit} size={32} color={ink} />
          </button>
        ))}
        <button type="button" onClick={table.cancel} style={{ ...typeStyle(theme, theme.typography.caption), background: 'none', border: 'none', color: c.textMuted, cursor: 'pointer' }}>
          {labels.whotPutBack}
        </button>
      </div>
    ) : null;

  const hand = (
    <Shake trigger={picked ? seq : null}>
      <div
        data-testid="whot-hand"
        role="group"
        aria-label={labels.cards}
        style={row(gap, { justifyContent: 'center', flexWrap: 'wrap', rowGap: gap + 4, paddingTop: 8, userSelect: 'none', width: '100%' })}
      >
        {table.hand.map((id, k) => (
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
            cursor={!disabled && table.cursor === k}
            disabled={disabled}
            onTap={table.tapCard}
            testId={`whot-card-${id}`}
          />
        ))}
      </div>
    </Shake>
  );

  const statusEl = status ? (
    <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: state.pending ? c.warning : c.textMuted, textAlign: room.wide ? 'left' : 'center' }}>
      {lastCard ? `${labels.whotLastCard.replace('{who}', whotPlayerName(state, lastCard.player, labels))} ` : ''}
      {status}
    </div>
  ) : null;
  const newsEl = news.length ? (
    <div data-testid="whot-news" style={stack(2, { ...typeStyle(theme, theme.typography.caption), color: c.textMuted, textAlign: room.wide ? 'left' : 'center' })}>
      {news.map((t, k) => (
        <div key={`${state.logCount}-${k}`}>{t}</div>
      ))}
    </div>
  ) : null;
  const stats = (
    <div style={room.wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={labels.cards} value={state.hands[0].length} align={room.wide ? 'left' : 'center'} icon="star" />
      <Stat label={labels.whotMarket} value={state.stock.length} align={room.wide ? 'left' : 'center'} />
      <Stat label={labels.moves} value={state.moves} align={room.wide ? 'left' : 'center'} />
    </div>
  );

  const tableEl = graphics && RichBoard ? (
    <div ref={room.board} style={{ position: 'relative', maxWidth: '100%' }}>
      <RichBoard state={state} model={table} playback={pb} look={graphics.look} animation={graphics.animation} motion={motion} theme={theme} labels={labels} width={room.width} height={room.height} wide={room.wide} disabled={disabled} marketLabel={marketLabel} />
      <FloatUp trigger={picked ? seq : null} text={picked ? `+${picked.cards}` : ''} color={c.warning} style={{ bottom: '18%', right: '12%' }} />
    </div>
  ) : (
    <div
      ref={room.board}
      data-testid="whot-table"
      style={stack(theme.spacing.md, {
        position: 'relative',
        width: room.wide ? width : '100%',
        maxWidth: TABLE_MAX,
        boxSizing: 'border-box',
        padding: theme.spacing.md,
        borderRadius: theme.radii.lg,
        background: mix(accent, c.surface, 0.88),
        boxShadow: shadowCss(theme, 'md'),
        alignItems: 'center',
      })}
    >
      {opponents}
      {centre}
      {picker}
      {hand}
      <FloatUp trigger={picked ? seq : null} text={picked ? `+${picked.cards}` : ''} color={c.warning} style={{ bottom: '18%', right: '12%' }} />
    </div>
  );

  if (room.wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        <style>{CARD_CSS}</style>
        {tableEl}
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          {stats}
          {statusEl}
          {newsEl}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{labels.whotKeysHint}</div>
        </div>
      </div>
    );
  }

  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      <style>{CARD_CSS}</style>
      {stats}
      {statusEl}
      {newsEl}
      {tableEl}
    </div>
  );
}
