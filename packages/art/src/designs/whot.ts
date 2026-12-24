/** Whot: card stock on a felt table, the hand held in a fan, and cards that land on the pile. */
import { mix, ResolvedLook } from '@sagegames/react-headless';
import type { Design } from '../design';
import { Defs, drawing, Drawing, el, litGround, Paint } from '../svg';

export const whotDesign = {
  gameId: 'game_whot_001',
  key: 'whot',
  colors: {
    ground: { light: '#2c8a76', base: '#135347', dark: '#06211d' },
    ink: '#fff3e6',
    line: '#e9c27c',
    card: { light: '#fffdf6', base: '#f9f1e0', dark: '#cdb996' },
    shape: { light: '#d8284a', base: '#9c1430', dark: '#8a0f29' },
    back: (part) => {
      const s = part('shape');
      return { light: s.light, base: mix(s.light, s.dark, 0.5), dark: s.dark };
    },
    backPattern: '#ffd696',
    highlight: '#ffd27a',
  },
  accents: ['shape'],
  boards: [],
  show: { ground: true, grain: true, line: true, cardFrame: true, backPattern: true, fan: true },
} satisfies Design<'whot'>;

export const CARD_RATIO = 1.44;

const SHAPES: Record<string, string> = {
  circle: 'M30 6a24 24 0 1 0 0.01 0z',
  triangle: 'M30 6l27 47H3z',
  square: 'M8 8h44v44H8z',
  cross: 'M21 5h18v16h16v18H39v16H21V39H5V21h16z',
  star: 'M30 3l8 18 19 2-14 13 4 19-17-10-17 10 4-19L3 23l19-2z',
};

/** One of the five shapes, in a square. */
export function whotShape(shape: string, size: number, look: ResolvedLook): Drawing {
  const defs = new Defs();
  const s = look.colors.shape;
  const path = SHAPES[shape];
  if (!path) return drawing(size, size, '');
  return drawing(60, 60, el('path', { d: path, transform: 'translate(0 1.2)', fill: mix(look.colors.card.light, '#ffffff', 0.6) }) + el('path', { d: path, fill: defs.linear([[0, s.light], [1, s.dark]], { x2: 1 }) }), defs);
}

/** A card without its number and shape. `room` is the space round it for its shadow. */
export const CARD_ROOM = 8;

function cardEdge(w: number, h: number, rx: number, look: ResolvedLook, raised: boolean): string {
  let out = '';
  if (look.shadow > 0) {
    const drop = raised ? 11 : 4;
    for (const s of [6, 4, 2]) out += el('rect', { x: CARD_ROOM - s / 2, y: CARD_ROOM - s / 2 + drop, width: w + s, height: h + s - (raised ? 6 : 2), rx: rx + s / 2, fill: '#000000', opacity: 0.15 * Math.min(1.6, look.shadow) });
  }
  return out + el('rect', { x: CARD_ROOM, y: CARD_ROOM + 2, width: w, height: h, rx, fill: look.colors.card.dark });
}

const cardCorner = (w: number, look: ResolvedLook) => w * 0.125 * look.corners;

export function whotFace(w: number, look: ResolvedLook, state: { raised?: boolean; ring?: boolean; dim?: boolean } = {}): Drawing {
  const defs = new Defs();
  const h = Math.round(w * CARD_RATIO);
  const rx = cardCorner(w, look);
  const card = look.colors.card;
  const x = CARD_ROOM;
  let out = cardEdge(w, h, rx, look, !!state.raised);
  if (state.ring) out += el('rect', { x: x - 2, y: x - 2, width: w + 4, height: h + 5, rx: rx + 2, fill: look.colors.highlight.base });
  out += el('rect', { x, y: x, width: w, height: h, rx, fill: defs.linear([[0, card.light], [1, mix(card.base, card.dark, 0.18 * look.shading)]], { x2: 0.6 }) });
  if (look.show.cardFrame) out += el('rect', { x: x + w * 0.052, y: x + w * 0.052, width: w * 0.896, height: h - w * 0.104, rx: rx * 0.66, fill: 'none', stroke: look.colors.shape.base, 'stroke-width': 1, opacity: 0.3 });
  if (state.dim) out += el('rect', { x, y: x, width: w, height: h, rx, fill: look.colors.ground.dark, opacity: 0.26 });
  return drawing(w + CARD_ROOM * 2, h + CARD_ROOM * 2 + 6, out, defs);
}

export function whotBack(w: number, look: ResolvedLook): Drawing {
  const defs = new Defs();
  const h = Math.round(w * CARD_RATIO);
  const rx = cardCorner(w, look);
  const { back, backPattern, card } = look.colors;
  const x = CARD_ROOM;
  const b = w * 0.055;
  const [iw, ih] = [w - b * 2, h - b * 2];
  let out = cardEdge(w, h, rx, look, false);
  out += el('rect', { x, y: x, width: w, height: h, rx, fill: card.base });
  out += el('rect', { x: x + b, y: x + b, width: iw, height: ih, rx: rx * 0.7, fill: defs.radial([[0, back.light], [1, back.dark]], { r: 0.7 }) });
  if (look.show.backPattern && w > 26) {
    // Woven diagonals, kept inside the border.
    const step = w * 0.125;
    let d = '';
    for (let k = step; k < iw + ih; k += step) {
      const [x1, y1] = k <= ih ? [0, k] : [k - ih, ih];
      const [x2, y2] = k <= iw ? [k, 0] : [iw, k - iw];
      const p = (px: number, py: number) => `${Math.round((x + b + px) * 100) / 100} ${Math.round((x + b + py) * 100) / 100}`;
      d += `M${p(x1, y1)}L${p(x2, y2)}M${p(iw - x1, y1)}L${p(iw - x2, y2)}`;
    }
    out += el('path', { d, stroke: backPattern.base, 'stroke-width': Math.max(0.8, w * 0.018), opacity: 0.42, fill: 'none', 'clip-path': defs.clipRect(x + b, x + b, iw, ih, rx * 0.7) });
  }
  return drawing(w + CARD_ROOM * 2, h + CARD_ROOM * 2 + 6, out, defs);
}

export const whotGround = (look: ResolvedLook): Drawing => litGround(look.colors.ground);

/** Felt over the ground (browsers only: it needs a filter). */
export function whotFelt(look: ResolvedLook, paint: Paint): Drawing | null {
  if (!paint.filters || !look.show.grain || look.grain <= 0) return null;
  const defs = new Defs();
  const filter = defs.noise(mix(look.colors.ground.dark, '#000000', 0.5), '0.85 0.85', 1.5 * Math.max(1, look.grain), 0.5, 3, 8);
  return drawing(0, 0, el('rect', { width: '100%', height: '100%', filter, opacity: 0.75 * Math.min(1, look.grain) }), defs);
}

/** The gold diamond printed on the cloth behind the piles. */
export function whotLine(w: number, h: number, look: ResolvedLook): Drawing {
  const d = `M${w / 2} 2L${w - 2} ${h / 2}L${w / 2} ${h - 2}L2 ${h / 2}z`;
  return drawing(w, h, el('path', { d, fill: 'none', stroke: look.colors.line.base, 'stroke-width': 1.5, opacity: 0.4 }));
}

export interface FanCard {
  x: number;
  y: number;
  turn: number;
}

/** Narrowest slice of a card left to tap in a fan. */
const MIN_STEP = 44;

/** Card sizes that fit the table in the room. Beside the stats (`wide`), the other hands stand next to the piles. */
export function whotSizes(width: number, height: number, wide: boolean): { pile: number; card: number } {
  const pile = Math.min(108, Math.max(72, width * 0.27));
  const card = Math.min(96, Math.max(58, width * 0.235));
  const tall = (pile * (wide ? 1 : 1.5) + card) * CARD_RATIO;
  const captions = wide ? 120 : 160;
  const fit = height > 0 ? Math.min(1, (height - captions) / tall) : 1;
  return { pile: Math.round(Math.max(60, pile * fit)), card: Math.round(Math.max(54, card * fit)) };
}

/** Lay a hand out as one or more fans, at most `width` across. */
export function whotFan(n: number, width: number, card: number, fan: boolean): { height: number; cards: FanCard[] } {
  const h = Math.round(card * CARD_RATIO);
  const room = width - 16;
  const perRow = Math.max(1, Math.floor((room - card) / MIN_STEP) + 1);
  const rows = Math.max(1, Math.ceil(n / perRow));
  const lift = 22;
  const rowGap = Math.round(h * 0.74);
  const cards: FanCard[] = [];
  let left = n;
  for (let r = 0; r < rows; r++) {
    const here = Math.ceil(left / (rows - r));
    left -= here;
    const step = here > 1 ? Math.min(card * 0.68, (room - card) / (here - 1)) : 0;
    const bend = fan ? Math.min(6, 30 / Math.max(1, here)) : 0;
    for (let i = 0; i < here; i++) {
      const o = i - (here - 1) / 2;
      cards.push({ x: width / 2 + o * step - card / 2, y: lift + r * rowGap + (fan ? o * o * bend * 0.55 : 0), turn: o * bend });
    }
  }
  return { height: lift + (rows - 1) * rowGap + h + (fan ? 26 : 10), cards };
}
