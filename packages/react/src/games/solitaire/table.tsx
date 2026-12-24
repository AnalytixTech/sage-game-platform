/**
 * The card table shared by the patience games on the web: piles along the top (stock, waste, free
 * cells, foundations) and fanned columns below. Cards are tapped (pick up, then put down) or
 * dragged. Animations come from the motion settings, so they stop with the animations switch
 * and reduced motion.
 */
import React, { CSSProperties, ReactNode, useContext, useLayoutEffect, useRef, useState } from 'react';
import { alpha, PatiencePick, PatiencePile, PatienceRules, PatienceTable, SageTheme } from '@sagegames/react-headless';
import { font, useMotion } from '../../ui';
import { CARD_ASPECT, PlayingCard, CardSkin } from '../cards';

export interface PatienceMoving {
  from: number;
  to: number;
  /** Cards that arrived on top of `to`. */
  count: number;
  key: string;
}

export interface PatienceHintMark {
  from: number;
  index: number;
  to: number;
}

export interface PatienceTableProps {
  table: PatienceTable;
  pick: PatiencePick;
  rules: PatienceRules;
  theme: SageTheme;
  accent: string;
  width: number;
  /** Height the whole table may take before columns squeeze their cards closer. */
  maxHeight: number;
  disabled: boolean;
  /** The cards that just arrived, to slide in: one move, or several at once (a deal). */
  moving: PatienceMoving | PatienceMoving[] | null;
  hint: PatienceHintMark | null;
  /** Show where the keyboard cursor is. */
  showFocus: boolean;
  /** Called after a drag ends over a pile that takes the cards. */
  onDrop(from: number, index: number, to: number): void;
  testId: string;
  boardRef?: React.Ref<HTMLDivElement>;
  /** Overlays (confetti) drawn over the table. */
  children?: ReactNode;
}

interface Drag {
  pile: number;
  index: number;
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  active: boolean;
}

export function PatienceTableView({ table, pick, rules, theme, accent, width, maxHeight, disabled, moving, hint, showFocus, onDrop, testId, boardRef, children }: PatienceTableProps) {
  const motion = useMotion();
  const root = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const dropped = useRef(false);
  const c = theme.colors;

  const skin = useContext(CardSkin);
  const n = table.columns;
  const gap = Math.max(4, Math.round(width * 0.012));
  const cardW = Math.max(24, Math.floor((width - gap * (n - 1)) / n));
  const cardH = Math.round(cardW * CARD_ASPECT);
  const pitch = cardW + gap;
  const topH = table.top.length ? cardH + gap * 2 : 0;
  const room = Math.max(cardH * 2, maxHeight - topH);

  // Offsets down each column, squeezed when the column would not fit.
  const fan = (pile: PatiencePile) => {
    const downs = pile.cards.filter((x) => x === null).length;
    const ups = pile.cards.length - downs;
    let downOff = cardH * 0.12;
    let upOff = cardH * 0.27;
    const need = downs * downOff + Math.max(0, ups - 1) * upOff;
    const have = room - cardH;
    if (need > have && need > 0) {
      const f = Math.max(0, have) / need;
      downOff = Math.max(cardH * 0.05, downOff * f);
      upOff = Math.max(cardH * 0.17, upOff * f);
    }
    const tops: number[] = [];
    let y = 0;
    pile.cards.forEach((card, i) => {
      tops.push(Math.round(y));
      y += card === null && i < pile.cards.length - 1 && pile.cards[i + 1] === null ? downOff : card === null ? downOff : upOff;
    });
    return { tops, height: pile.cards.length ? tops[tops.length - 1] + cardH : cardH };
  };
  const fans = new Map(table.rows.map((p) => [p.id, fan(p)]));
  const rowsH = Math.max(cardH, ...[...fans.values()].map((f) => f.height));
  const height = topH + rowsH;

  // Slide the cards that just arrived from the pile they left (a deal moves one card to each column).
  const moves = !moving ? [] : Array.isArray(moving) ? moving : [moving];
  const movingKey = moves.length ? moves[0].key : null;
  useLayoutEffect(() => {
    if (!moves.length || motion.reduced || !root.current) return;
    if (dropped.current) {
      dropped.current = false;
      return;
    }
    const box = root.current;
    moves.forEach((m, k) => {
      const src = box.querySelector(`[data-slot="${m.from}"]`) as HTMLElement | null;
      const dest = box.querySelector(`[data-slot="${m.to}"]`) as HTMLElement | null;
      if (!src || !dest) return;
      const cards = Array.from(dest.querySelectorAll('[data-index]')) as HTMLElement[];
      const arrived = cards.slice(-m.count);
      const s = src.getBoundingClientRect();
      const srcCards = src.querySelectorAll('[data-index]');
      const anchor = srcCards.length ? (srcCards[srcCards.length - 1] as HTMLElement).getBoundingClientRect() : s;
      // A deal comes off the top of the stock, not from below a fanned card.
      const fanned = srcCards.length > 0 && moves.length === 1;
      arrived.forEach((el, i) => {
        const r = el.getBoundingClientRect();
        const dx = anchor.left - r.left;
        const dy = anchor.top + (fanned ? cardH * 0.27 : 0) + i * cardH * 0.2 - r.top;
        el.animate?.([{ transform: `translate(${dx}px, ${dy}px)`, zIndex: 50 }, { transform: 'translate(0, 0)', zIndex: 50 }], {
          duration: Math.max(1, motion.ms('base')),
          delay: k * Math.round(motion.ms('base') * 0.15),
          easing: 'cubic-bezier(.25,.8,.3,1)',
          fill: 'backwards',
        });
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movingKey]);

  // ------------------------------------------------------------ dragging

  const findCard = (target: EventTarget | null) => {
    const el = (target as HTMLElement | null)?.closest?.('[data-index]') as HTMLElement | null;
    if (!el) return null;
    return { pile: Number(el.dataset.pile), index: Number(el.dataset.index) };
  };
  const pileOf = (id: number) => [...table.top.map((t) => t.pile), ...table.rows].find((p) => p.id === id);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    const hit = findCard(e.target);
    if (!hit) return;
    const pile = pileOf(hit.pile);
    if (!pile || pile.pressable || hit.index < pile.pickFrom) return;
    dragRef.current = { ...hit, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, active: false };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    if (!d.active && Math.hypot(dx, dy) < 8) return;
    if (!d.active) root.current?.setPointerCapture?.(e.pointerId);
    const next = { ...d, dx, dy, active: true };
    dragRef.current = next;
    setDrag(next);
  };
  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    if (!d.active) return;
    setDrag(null);
    suppressClick.current = true;
    const box = root.current;
    const card = box?.querySelector(`[data-pile="${d.pile}"][data-index="${d.index}"]`) as HTMLElement | null;
    if (!box || !card) return;
    const r = card.getBoundingClientRect();
    const cx = r.left + d.dx + r.width / 2;
    const cy = r.top + d.dy + Math.min(r.height, cardH) / 2;
    const bottom = box.getBoundingClientRect().bottom;
    let best: { id: number; dist: number } | null = null;
    for (const slot of Array.from(box.querySelectorAll('[data-slot]')) as HTMLElement[]) {
      const id = Number(slot.dataset.slot);
      if (id === d.pile || !rules.canDrop(d.pile, d.index, id)) continue;
      const s = slot.getBoundingClientRect();
      const isColumn = table.rows.some((p) => p.id === id);
      const sb = isColumn ? bottom : s.bottom;
      const ex = Math.max(s.left - cx, 0, cx - s.right);
      const ey = Math.max(s.top - cy, 0, cy - sb);
      const dist = Math.hypot(ex, ey);
      if (dist < cardW * 0.9 && (!best || dist < best.dist)) best = { id, dist };
    }
    if (best) {
      dropped.current = true;
      onDrop(d.pile, d.index, best.id);
    }
    void e;
  };
  const onClickCapture = (e: React.MouseEvent) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      e.stopPropagation();
      e.preventDefault();
    }
  };

  // ------------------------------------------------------------ drawing

  const sel = pick.sel;
  const ring = (pile: PatiencePile): CSSProperties | undefined => {
    if (showFocus && pick.focus === pile.id) return { outline: `2px dashed ${c.text}`, outlineOffset: 3, borderRadius: 8 };
    return undefined;
  };

  const renderCard = (pile: PatiencePile, i: number, style: CSSProperties) => {
    const card = pile.cards[i];
    const lifted = sel && sel.pile === pile.id && i >= sel.index;
    const dragging = drag && drag.active && drag.pile === pile.id && i >= drag.index;
    const hinted = hint && ((hint.from === pile.id && i >= hint.index) || (hint.to === pile.id && i === pile.cards.length - 1));
    const target = !!sel && pick.targets.has(pile.id) && i === pile.cards.length - 1;
    return (
      <div
        key={i}
        data-pile={pile.id}
        data-index={i}
        style={{
          position: 'absolute',
          ...style,
          zIndex: dragging ? 100 + i : i + 1,
          transform: dragging ? `translate(${drag!.dx}px, ${drag!.dy}px)` : undefined,
          pointerEvents: dragging ? 'none' : undefined,
          touchAction: i >= pile.pickFrom && !pile.pressable ? 'none' : undefined,
        }}
      >
        <PlayingCard
          card={card}
          width={cardW}
          theme={theme}
          accent={accent}
          selected={!!lifted && !dragging}
          highlight={!!hinted || target}
          onPress={() => pick.onCard(pile.id, i)}
          disabled={disabled}
          label={card === null ? (pile.pressable ? pile.label : undefined) : undefined}
          testId={`${testId}-card-${pile.id}-${i}`}
          style={dragging ? { boxShadow: `0 10px 22px ${alpha('#000000', 0.35)}` } : undefined}
        />
      </div>
    );
  };

  const slotFace = (pile: PatiencePile, w: number, h: number) => {
    const target = !!sel && pick.targets.has(pile.id);
    const hinted = hint?.to === pile.id && !pile.cards.length;
    return (
      <button
        type="button"
        aria-label={pile.label}
        disabled={disabled}
        onClick={() => pick.onPile(pile.id)}
        tabIndex={pile.cards.length ? -1 : 0}
        data-testid={`${testId}-pile-${pile.id}`}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: w,
          height: h,
          padding: 0,
          borderRadius: Math.max(4, Math.round(cardW * 0.09)),
          isolation: 'isolate',
          border: skin ? 'none' : `1.5px dashed ${target || hinted ? accent : alpha(c.text, 0.25)}`,
          background: skin ? 'none' : target ? alpha(accent, 0.16) : alpha(c.text, 0.04),
          color: alpha(c.text, 0.35),
          fontSize: Math.round(cardW * 0.42),
          lineHeight: 1,
          cursor: disabled ? 'default' : 'pointer',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'center',
          paddingTop: Math.round(cardH * 0.3),
          ...font(theme, 'bold'),
        }}
      >
        {skin?.behind('slot', cardW, cardH, { on: target || hinted })}
        <span aria-hidden>{pile.cards.length ? '' : pile.mark ?? ''}</span>
      </button>
    );
  };

  const renderTopPile = (pile: PatiencePile, col: number, span: number) => {
    const left = col * pitch;
    const w = span * cardW + (span - 1) * gap;
    const shown = pile.layout === 'spread' ? Math.min(pile.spread ?? 1, pile.cards.length) : Math.min(2, pile.cards.length);
    const first = pile.cards.length - shown;
    const step = pile.layout === 'spread' ? Math.min(cardW * 0.3, (w - cardW) / Math.max(1, (pile.spread ?? 1) - 1)) : 0;
    return (
      <div key={pile.id} data-slot={pile.id} data-testid={`${testId}-slot-${pile.id}`} style={{ position: 'absolute', left, top: gap, width: w, height: cardH, ...ring(pile) }}>
        {slotFace(pile, cardW, cardH)}
        {pile.cards.map((_, i) => (i < first ? null : renderCard(pile, i, { left: (i - first) * step, top: 0 })))}
        {pile.badge ? (
          <span
            aria-hidden
            style={{
              position: 'absolute',
              left: cardW - 6,
              top: -6,
              transform: 'translateX(-100%)',
              zIndex: 60,
              minWidth: 20,
              padding: '1px 6px',
              borderRadius: 10,
              background: c.surface,
              color: c.text,
              border: `1px solid ${c.border}`,
              fontSize: 11,
              textAlign: 'center',
              ...font(theme, 'bold'),
            }}
          >
            {pile.badge}
          </span>
        ) : null}
      </div>
    );
  };

  const renderColumn = (pile: PatiencePile, col: number) => {
    const f = fans.get(pile.id)!;
    return (
      <div key={pile.id} data-slot={pile.id} data-testid={`${testId}-slot-${pile.id}`} style={{ position: 'absolute', left: col * pitch, top: topH, width: cardW, height: rowsH, ...ring(pile) }}>
        {slotFace(pile, cardW, pile.cards.length ? rowsH : cardH)}
        {pile.cards.map((_, i) => renderCard(pile, i, { left: 0, top: f.tops[i] }))}
      </div>
    );
  };

  return (
    <div
      ref={(el) => {
        root.current = el;
        if (typeof boardRef === 'function') boardRef(el);
        else if (boardRef) (boardRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
      }}
      data-testid={testId}
      role="group"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={() => {
        dragRef.current = null;
        setDrag(null);
      }}
      onClickCapture={onClickCapture}
      style={{ position: 'relative', width: n * cardW + (n - 1) * gap, height, flex: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
    >
      {table.top.map((t) => renderTopPile(t.pile, t.col, t.span ?? 1))}
      {table.rows.map((p, col) => renderColumn(p, col))}
      {children}
    </div>
  );
}
