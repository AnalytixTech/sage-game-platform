import React, { CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { AyoBoardProps, fmt, ResolvedLook } from '@sagegames/react-headless';
import { AYO_FOOT, ayoBoard, AyoLayout, ayoLayout, AyoRing, ayoRing, ayoSeeds, Sowing, sowingStep, stillBoard } from '../designs/ayo';
import { Art, engraved, PAINT } from './Art';

const CSS = `
.sga-pit { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
.sga-pit:focus-visible { outline: none; }
.sga-pit > span { transition: transform 140ms cubic-bezier(.2,.8,.3,1.2); display: block; }
.sga-pit:not(:disabled):active > span { transform: scale(0.95); }
`;

const HAND = 96;

export function AyoBoard({ state, model, playback, look, animation, motion, theme, labels, width, height, wide, disabled }: AyoBoardProps) {
  const l = useMemo(() => ayoLayout(width, height, !wide), [width, height, wide]);
  const wood = useMemo(() => ayoBoard(l, look, PAINT), [l, look]);

  // What is moving, worked out while drawing so the seeds never blink out between frames.
  const [seen, setSeen] = useState(state);
  const [sowing, setSowing] = useState<Sowing>(() => stillBoard(state));
  if (seen !== state) {
    setSeen(state);
    setSowing(sowingStep(seen, state, sowing));
  }
  if (!width) return <div style={{ height: 240 }} />;

  const under = look.colors.pit.dark;
  const words = { fontFamily: theme.fonts.bold || undefined };
  const lastOf = (p: number) => model.lastCpu?.pit === p || model.lastYou?.pit === p;
  const ringOf = (p: number): AyoRing | null =>
    playback.doomed.has(p) ? 'capture' : !disabled && p === model.focus && model.playable.has(p) ? 'focus' : !disabled && model.playable.has(p) ? 'play' : lastOf(p) ? 'last' : null;

  return (
    <div data-testid="ayo-board" style={{ position: 'relative', width: l.w, height: l.h + AYO_FOOT, margin: '0 auto', userSelect: 'none', ...words }}>
      <style>{CSS}</style>
      <Art d={wood} style={{ position: 'absolute', left: 0, top: 0 }} />
      {[1, 0].map((side) => {
        const p = l.spots[12 + side];
        const n = state.stores[side];
        const name = side ? labels.computer : labels.you;
        const box: CSSProperties = { position: 'absolute', left: p.x - p.w / 2, top: p.y - p.h / 2, width: p.w, height: p.h };
        return (
          <div key={side} role="img" aria-label={`${name}: ${n}`} style={box}>
            {look.show.storeSeeds && n > 0 && <Art d={ayoSeeds(n, p.w, p.h, 12 + side, true, l.scale, look)} />}
            <div style={{ position: 'absolute', ...(l.upright ? { right: 14 * l.scale, top: 0, bottom: 0, display: 'grid', placeItems: 'center' } : { left: 0, right: 0, bottom: 14 * l.scale, textAlign: 'center' }), ...engraved(look.colors.ink.base, under, Math.max(15, 24 * l.scale)) }} aria-hidden>
              {n}
            </div>
          </div>
        );
      })}
      {state.pits.map((n, p) => {
        const s = l.spots[p];
        const mine = p < 6;
        const label = fmt(labels, mine ? labels.a11yYourPit : labels.a11yComputerPit, { pit: mine ? p + 1 : p - 5, n });
        const ring = ringOf(p);
        const box: CSSProperties = { position: 'absolute', left: s.x - s.w / 2, top: s.y - s.h / 2, width: s.w, height: s.h, padding: 0, border: 0, background: 'none', borderRadius: '50%' };
        const inside = (
          <span>
            {ring && <Art d={ayoRing(ring, s.w, s.h, look)} style={{ position: 'absolute', left: -8, top: -8 }} />}
            <Heap n={n} p={p} l={l} look={look} bounce={animation === 'full' && !motion.reduced} ms={motion.ms('base')} />
          </span>
        );
        return mine ? (
          <button key={p} type="button" className="sga-pit" data-testid={`ayo-pit-${p}`} aria-label={label} tabIndex={-1} disabled={disabled || !model.playable.has(p)} onClick={() => model.sow(p)} style={{ ...box, cursor: !disabled && model.playable.has(p) ? 'pointer' : 'default' }}>
            {inside}
          </button>
        ) : (
          <div key={p} role="img" aria-label={label} style={box}>
            {inside}
          </div>
        );
      })}
      {look.show.numbers &&
        state.pits.map((n, p) => (
          <div key={p} aria-hidden style={{ position: 'absolute', left: l.numbers[p].x - 16, top: l.numbers[p].y - 11, width: 32, height: 22, display: 'grid', placeItems: 'center', ...engraved(look.colors.ink.base, under, Math.max(13, 18 * l.scale)) }}>
            {n}
          </div>
        ))}
      {look.show.hand && sowing.hand && !motion.reduced && <Hand l={l} look={look} at={sowing.hand.at} seeds={sowing.hand.seeds} />}
      {sowing.flight && !motion.reduced && <Flight key={sowing.flight.key} l={l} look={look} flight={sowing.flight} ms={motion.ms('slow')} arc={animation === 'full'} />}
    </div>
  );
}

/** The seeds in one pit. A seed that has just landed gives the heap a small bump. */
function Heap({ n, p, l, look, bounce, ms }: { n: number; p: number; l: AyoLayout; look: ResolvedLook; bounce: boolean; ms: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const was = useRef(n);
  useEffect(() => {
    const up = n > was.current;
    was.current = n;
    if (up && bounce) ref.current?.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.1)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: Math.max(1, ms), easing: 'ease-out' });
  }, [n, bounce, ms]);
  const s = l.spots[p];
  const seeds = useMemo(() => ayoSeeds(n, s.w, s.h, p, false, l.scale, look), [n, s, p, l, look]);
  return (
    <span ref={ref} style={{ position: 'absolute', inset: 0 }}>
      {n > 0 && <Art d={seeds} />}
    </span>
  );
}

/** Seeds still to be dropped, held over the pit being sown. */
function Hand({ l, look, at, seeds }: { l: AyoLayout; look: ResolvedLook; at: number; seeds: number }) {
  const s = l.spots[at];
  const size = HAND * l.scale;
  return (
    <div aria-hidden style={{ position: 'absolute', left: 0, top: 0, zIndex: 4, pointerEvents: 'none', transform: `translate(${s.x - size / 2}px, ${s.y - size / 2 - 16 * l.scale}px)`, transition: 'transform 130ms cubic-bezier(.35,.05,.3,1)' }}>
      <Art d={ayoSeeds(seeds, size, size, 3, false, l.scale * 1.12, look, true)} />
    </div>
  );
}

/** Captured seeds lifting out of their pits and into the store. */
function Flight({ l, look, flight, ms, arc }: { l: AyoLayout; look: ResolvedLook; flight: NonNullable<Sowing['flight']>; ms: number; arc: boolean }) {
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const to = l.spots[flight.to];
  const size = HAND * l.scale;
  useEffect(() => {
    flight.from.forEach((p, i) => {
      const s = l.spots[p];
      const at = (x: number, y: number, z: number) => `translate(${x - size / 2}px, ${y - size / 2}px) scale(${z})`;
      refs.current[i]?.animate?.(
        [
          { transform: at(s.x, s.y, 1), opacity: 1 },
          { transform: at((s.x + to.x) / 2, (s.y + to.y) / 2 - (arc ? 34 * l.scale : 0), arc ? 1.25 : 1), opacity: 1, offset: 0.5 },
          { transform: at(to.x, to.y, 0.9), opacity: 1, offset: 0.92 },
          { transform: at(to.x, to.y, 0.9), opacity: 0 },
        ],
        { duration: Math.max(1, ms), delay: i * 70, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'both' }
      );
    });
    // One flight per capture (the key remounts it).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const each = Math.max(1, Math.round(flight.seeds / flight.from.length));
  return (
    <>
      {flight.from.map((p, i) => (
        <div key={p} ref={(el) => void (refs.current[i] = el)} aria-hidden style={{ position: 'absolute', left: 0, top: 0, opacity: 0, zIndex: 5, pointerEvents: 'none' }}>
          <Art d={ayoSeeds(each, size, size, p, false, l.scale, look, true)} />
        </div>
      ))}
    </>
  );
}
