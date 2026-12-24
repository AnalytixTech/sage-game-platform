import React, { CSSProperties, memo, ReactNode, useEffect, useMemo, useRef } from 'react';
import { WHOT_DECK, WHOT_SUITS } from '@sagegames/game-whot';
import { fmt, ResolvedLook, WhotBoardProps, whotCardName, whotPlayerName } from '@sagegames/react-headless';
import { CARD_RATIO, CARD_ROOM, whotBack, whotFace, whotFan, whotFelt, whotGround, whotLine, whotShape, whotSizes } from '../designs/whot';
import { Art, engraved, PAINT } from './Art';

const CSS = `
.sga-card { touch-action: manipulation; -webkit-tap-highlight-color: transparent; padding: 0; border: 0; background: none; }
.sga-card:focus-visible { outline: none; }
.sga-fan { transition: transform 260ms cubic-bezier(.22,.9,.3,1); }
@media (hover: hover) and (pointer: fine) { .sga-card[data-playable="true"]:not(:disabled):hover > span { transform: translateY(-8px); } }
.sga-card > span { display: block; transition: transform 140ms cubic-bezier(.2,.8,.3,1.2); }
`;

export function WhotGround({ look }: { look: ResolvedLook }) {
  const felt = whotFelt(look, PAINT);
  return (
    <>
      <Art d={whotGround(look)} fill />
      {felt && <svg aria-hidden="true" width="100%" height="100%" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} dangerouslySetInnerHTML={{ __html: felt.body }} />}
    </>
  );
}

const Face = memo(function Face({ id, w, look, raised, ring, dim, font }: { id: number; w: number; look: ResolvedLook; raised?: boolean; ring?: boolean; dim?: boolean; font?: string }) {
  const card = WHOT_DECK[id];
  const face = useMemo(() => whotFace(w, look, { raised, ring, dim }), [w, look, raised, ring, dim]);
  const mark = Math.round(w * 0.6);
  const number: CSSProperties = { position: 'absolute', fontSize: Math.max(12, w * 0.23), fontWeight: 800, lineHeight: 1, color: look.colors.shape.base };
  return (
    <span aria-hidden style={{ position: 'relative', display: 'block', width: w, height: Math.round(w * CARD_RATIO), fontFamily: font, opacity: 1 }}>
      <Art d={face} style={{ position: 'absolute', left: -CARD_ROOM, top: -CARD_ROOM }} />
      <span style={{ ...number, left: w * 0.1, top: w * 0.08 }}>{card.number}</span>
      <span style={{ ...number, right: w * 0.1, bottom: w * 0.08, transform: 'rotate(180deg)' }}>{card.number}</span>
      <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', opacity: dim ? 0.6 : 1 }}>
        {card.shape === 'whot' ? (
          <span style={{ fontSize: w * 0.28, fontWeight: 800, letterSpacing: '-0.02em', color: look.colors.shape.base }}>Whot</span>
        ) : (
          <Art d={whotShape(card.shape, mark, look)} style={{ width: mark, height: mark }} />
        )}
      </span>
    </span>
  );
});

function Back({ w, look }: { w: number; look: ResolvedLook }) {
  const back = useMemo(() => whotBack(w, look), [w, look]);
  return (
    <span aria-hidden style={{ position: 'relative', display: 'block', width: w, height: Math.round(w * CARD_RATIO) }}>
      <Art d={back} style={{ position: 'absolute', left: -CARD_ROOM, top: -CARD_ROOM }} />
    </span>
  );
}

/** A card arriving from `dx, dy`, turning as it comes, with a thump when it lands on the pile. */
function Arrive({ on, dx, dy, turn = 0, ms, slam, delay = 0, first, children, style }: { on: unknown; dx: number; dy: number; turn?: number; ms: number; slam?: boolean; delay?: number; first?: boolean; children: ReactNode; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const was = useRef<unknown>(first ? undefined : on);
  useEffect(() => {
    if (was.current === on) return;
    was.current = on;
    if (ms <= 0) return;
    const end = { transform: 'translate(0, 0) rotate(0) scale(1)' };
    ref.current?.animate?.(
      [{ transform: `translate(${dx}px, ${dy}px) rotate(${turn}deg) scale(1.02)` }, ...(slam ? [{ transform: 'translate(0, -10px) rotate(0) scale(1.14)', offset: 0.7 }, { transform: 'translate(0, 3px) rotate(0) scale(0.97)', offset: 0.88 }] : []), end],
      { duration: ms, delay, easing: 'cubic-bezier(.22,.9,.3,1)', fill: 'backwards' }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  return (
    <div ref={ref} style={style}>
      {children}
    </div>
  );
}

export function WhotTable({ state, model, playback, look, animation, motion, theme, labels, width, height, wide, disabled, marketLabel }: WhotBoardProps) {
  const hand = model.hand;
  const { pile: pileW, card: cardW } = whotSizes(width, height, wide);
  const fan = useMemo(() => whotFan(hand.length, width, cardW, look.show.fan), [hand.length, width, cardW, look]);
  if (!width) return <div style={{ height: 240 }} />;

  const full = animation === 'full';
  const ms = motion.reduced ? 0 : motion.ms('slow');
  const pileH = Math.round(pileW * CARD_RATIO);
  const backW = Math.round(pileW * 0.5);
  const font = theme.fonts.bold || undefined;
  const ink = look.colors.ink.base;
  const under = look.colors.ground.dark;
  const caption: CSSProperties = { ...engraved(ink, under, 13), fontWeight: 700, lineHeight: 1.3, textAlign: 'center' };
  const top = state.pile[state.pile.length - 1];
  const earlier = state.pile.slice(-4, -1);
  const lean = (id: number) => ((id * 37) % 13) - 6;
  const canDraw = !disabled && model.calling === null;
  const last = state.log[state.log.length - 1];
  const byYou = last ? last.by === 0 : true;

  return (
    <div data-testid="whot-table" style={{ position: 'relative', width, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14, fontFamily: font, userSelect: 'none' }}>
      <style>{CSS}</style>
      <div style={wide ? { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 28 } : { display: 'contents' }}>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 18, flexWrap: 'wrap' }}>
          {state.hands.slice(1).map((h, i) => {
            const p = i + 1;
            const onLast = h.length === 1 && !state.over;
            const shown = Math.min(8, h.length);
            const w = state.hands.length > 2 ? Math.round(backW * 0.75) : backW;
            const step = w * 0.42;
            return (
              <div key={p} data-testid={`whot-opponent-${p}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                <div aria-hidden style={{ position: 'relative', width: w + step * Math.max(0, shown - 1), height: Math.round(w * CARD_RATIO) + 6 }}>
                  {h.slice(0, shown).map((_, k) => {
                    const o = k - (shown - 1) / 2;
                    return (
                      <div key={k} style={{ position: 'absolute', left: k * step, top: look.show.fan ? 6 - o * o * 0.7 : 0, transform: look.show.fan ? `rotate(${-o * 4}deg)` : undefined }}>
                        <Back w={w} look={look} />
                      </div>
                    );
                  })}
                </div>
                <div style={{ ...caption, color: onLast ? look.colors.highlight.base : ink }}>
                  {onLast ? labels.whotLastCard.replace('{who}', whotPlayerName(state, p, labels)) : `${whotPlayerName(state, p, labels)}: ${fmt(labels, labels.a11yCardCount, { n: h.length })}`}
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', gap: Math.round(pileW * 0.34), padding: '16px 0 6px' }}>
          {look.show.line && !wide && <Art d={whotLine(Math.min(width, pileW * 3.3), pileH + 74, look)} style={{ position: 'absolute', left: '50%', top: -8, transform: 'translateX(-50%)' }} />}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, position: 'relative' }}>
            <button
              type="button"
              className="sga-card"
              data-testid="whot-market"
              data-playable={canDraw}
              aria-label={`${marketLabel}, ${fmt(labels, labels.a11yCardCount, { n: state.stock.length })}`}
              disabled={!canDraw}
              onClick={model.goToMarket}
              style={{ position: 'relative', cursor: canDraw ? 'pointer' : 'default', borderRadius: pileW * 0.12, boxShadow: canDraw && (model.cursor === hand.length || !model.playable.size) ? `0 0 0 3px ${look.colors.highlight.base}` : 'none' }}
            >
              <span>
                {[3, 2, 1].filter((k) => state.stock.length > k).map((k) => (
                  <span key={k} style={{ position: 'absolute', left: -k * 1.2, top: k * 2 }}>
                    <Back w={pileW} look={look} />
                  </span>
                ))}
                <Back w={pileW} look={look} />
              </span>
            </button>
            <div style={caption}>
              {marketLabel} · {state.stock.length}
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, position: 'relative' }}>
            <div style={{ position: 'relative', width: pileW, height: pileH }}>
              {earlier.map((id) => (
                <div key={id} style={{ position: 'absolute', inset: 0, transform: `rotate(${lean(id)}deg)` }}>
                  <Face id={id} w={pileW} look={look} font={font} />
                </div>
              ))}
              <Arrive on={top} dx={byYou ? 0 : -20} dy={byYou ? pileH * 1.3 : -pileH * 1.1} turn={byYou ? -10 : 24} ms={ms} slam={full} style={{ position: 'absolute', inset: 0, zIndex: 3 }}>
                <div role="img" aria-label={whotCardName(top, labels)} data-testid="whot-pile" style={{ transform: `rotate(${lean(top)}deg)` }}>
                  <Face id={top} w={pileW} look={look} font={font} />
                </div>
              </Arrive>
            </div>
            <div style={{ ...caption, display: 'flex', gap: 5, alignItems: 'center' }}>
              {state.call ? (
                <>
                  <Art d={whotShape(state.call, 16, look)} style={{ width: 16, height: 16 }} /> {labels.whotShapes[state.call]}
                </>
              ) : (
                whotCardName(top, labels)
              )}
            </div>
          </div>
        </div>
      </div>

      {model.calling !== null && (
        <div role="group" aria-label={labels.whotChooseShape} data-testid="whot-shapes" style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
          {WHOT_SUITS.map((suit, k) => (
            <button
              key={suit}
              type="button"
              className="sga-card"
              data-testid={`whot-call-${suit}`}
              aria-label={`${k + 1}: ${labels.whotShapes[suit]}`}
              onClick={() => model.chooseCall(suit)}
              style={{ width: 56, height: 56, borderRadius: 12 * look.corners, background: `linear-gradient(155deg, ${look.colors.card.light}, ${look.colors.card.base})`, boxShadow: `0 3px 0 ${look.colors.card.dark}${model.callCursor === k ? `, 0 0 0 3px ${look.colors.highlight.base}` : ''}`, cursor: 'pointer', display: 'grid', placeItems: 'center' }}
            >
              <Art d={whotShape(suit, 34, look)} style={{ width: 34, height: 34 }} />
            </button>
          ))}
          <button type="button" className="sga-card" onClick={model.cancel} style={{ ...caption, pointerEvents: 'auto', cursor: 'pointer', minHeight: 44, padding: '0 10px' }}>
            {labels.whotPutBack}
          </button>
        </div>
      )}

      <div data-testid="whot-hand" role="group" aria-label={labels.cards} style={{ position: 'relative', width, height: fan.height }}>
        {hand.map((id, k) => {
          const c = fan.cards[k];
          const can = !disabled && model.playable.has(id);
          const dim = !disabled && !can;
          const name = whotCardName(id, labels);
          return (
            <div key={id} className="sga-fan" style={{ position: 'absolute', left: 0, top: 0, zIndex: k, transform: `translate(${c.x}px, ${c.y - (can ? 20 : 0)}px) rotate(${c.turn}deg)` }}>
              <Arrive on={id} first dx={width * 0.36 - c.x} dy={-pileH * 1.3} turn={-14} ms={ms} delay={playback.busy || state.moves > 0 ? 0 : k * 90}>
                <button type="button" className="sga-card" data-testid={`whot-card-${id}`} data-playable={can} aria-label={`${name}${can ? `, ${labels.a11yCanPlay}` : ''}`} tabIndex={-1} disabled={disabled} onClick={() => model.tapCard(id)} style={{ cursor: can ? 'pointer' : 'default' }}>
                  <span>
                    <Face id={id} w={cardW} look={look} raised={can} ring={can && (model.cursor === k || model.calling === id)} dim={dim} font={font} />
                  </span>
                </button>
              </Arrive>
            </div>
          );
        })}
      </div>
    </div>
  );
}
