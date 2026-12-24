/** Draughts: a framed inlaid board, turned wooden pieces, and trays for the ones taken. */
import { mix, ResolvedLook } from '@sagegames/react-headless';
import type { Design } from '../design';
import { Defs, drawing, Drawing, el, Paint, softShadow, woodGrain } from '../svg';

export const draughtsDesign = {
  gameId: 'game_draughts_001',
  key: 'draughts',
  colors: {
    ground: { light: '#53606b', base: '#2a333c', dark: '#11161c' },
    ink: '#f4efe6',
    board: { light: '#7a4a28', base: '#5a3219', dark: '#3f2210' },
    lightSquare: '#ecd0a0',
    darkSquare: '#5b3018',
    yours: { light: '#d9503f', base: '#a3241c', dark: '#5c0f0b' },
    theirs: { light: '#fdf5e4', base: '#e3d2b1', dark: '#a68b61' },
    tray: (part) => mix(part('board').dark, '#000000', 0.55),
    crown: '#ffd77a',
    highlight: '#ffd27a',
  },
  accents: ['yours'],
  boards: ['board'],
  show: { ground: true, grain: true, gloss: true, rings: true, trays: true, lastMove: true },
} satisfies Design<'draughts'>;

export interface DraughtsLayout {
  cell: number;
  /** Width of the frame round the squares. */
  frame: number;
  /** Side of the whole board. */
  side: number;
  /** Height of a tray, or 0 when there is no room for them. */
  tray: number;
}

export const DRAUGHTS_FOOT = 16;
const MIN_CELL = 30;

export function draughtsLayout(n: number, width: number, height: number, trays: boolean): DraughtsLayout {
  const frameOf = (side: number) => Math.max(7, Math.round(side * 0.035));
  const fit = (room: number) => {
    const side = Math.min(width, Math.max(n * MIN_CELL + 14, room));
    const frame = frameOf(side);
    return { frame, cell: Math.max(24, Math.floor((side - frame * 2) / n)) };
  };
  const tray = 38;
  const roomy = trays && height - DRAUGHTS_FOOT - (tray + 10) * 2 >= Math.min(width, n * MIN_CELL + 14) * 0.98;
  const { frame, cell } = fit(height - DRAUGHTS_FOOT - (roomy ? (tray + 10) * 2 : 0));
  return { cell, frame, side: cell * n + frame * 2, tray: roomy ? tray : 0 };
}

export function draughtsBoard(n: number, l: DraughtsLayout, look: ResolvedLook, paint: Paint): Drawing {
  const defs = new Defs();
  const { board, lightSquare, darkSquare } = look.colors;
  const { side, frame, cell } = l;
  const rx = 16 * look.corners * (side / 366);
  const inner = cell * n;
  let out = softShadow({ x: 6, y: 0, w: side - 12, h: side - 4 }, rx, look, 10, 7);
  out += el('rect', { y: 7, width: side, height: side, rx, fill: mix(board.dark, '#000000', 0.4) });
  out += el('rect', { width: side, height: side, rx, fill: defs.linear([[0, board.light], [0.5, board.base], [1, board.dark]], { x2: 1 }) });
  out += woodGrain(defs, { x: 0, y: 0, w: side, h: side }, board, look, paint, defs.clipRect(0, 0, side, side, rx), 5);
  out += el('rect', { x: 1, y: 1, width: side - 2, height: side - 2, rx: Math.max(0, rx - 1), fill: 'none', 'stroke-width': 1.6, stroke: defs.linear([[0, mix(board.light, '#ffffff', 0.5), 0.75], [0.4, board.light, 0.1], [1, '#000000', 0.5]]) });
  out += el('rect', { x: frame - 2, y: frame - 2, width: inner + 4, height: inner + 4, fill: mix(board.dark, '#000000', 0.6) });
  out += el('rect', { x: frame, y: frame, width: inner, height: inner, fill: lightSquare.base });
  let dark = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if ((r + c) % 2) dark += `M${frame + c * cell} ${frame + r * cell}h${cell}v${cell}h${-cell}z`;
  out += el('path', { d: dark, fill: darkSquare.base });
  out += woodGrain(defs, { x: frame, y: frame, w: inner, h: inner }, { light: lightSquare.light, base: lightSquare.base, dark: mix(darkSquare.dark, lightSquare.dark, 0.4) }, { ...look, grain: look.grain * (paint.filters ? 0.6 : 0.5) }, paint, defs.clipRect(frame, frame, inner, inner, 0), 3);
  if (look.show.gloss && look.shine > 0) out += el('rect', { x: frame, y: frame, width: inner, height: inner, fill: defs.linear([[0, '#ffffff', 0.24 * look.shine], [0.45, '#ffffff', 0], [1, '#000000', 0.3]], { x2: 1 }) });
  return drawing(side, side, out, defs, 24);
}

const CROWN = 'M-9 6L-11-5L-5.5-0.5L0-8L5.5-0.5L11-5L9 6z';

/** A turned piece, `size` across; a crowned one is two pieces high. */
export function draughtsPiece(mine: boolean, king: boolean, size: number, look: ResolvedLook): Drawing {
  const defs = new Defs();
  const c = mine ? look.colors.yours : look.colors.theirs;
  const r = size * 0.44;
  const cx = size / 2;
  const edge = mix(c.dark, '#000000', 0.28);
  const thick = size * 0.09;
  const face = defs.radial([[0, c.light], [0.62, c.base], [1, c.dark]], { cx: 0.4, cy: 0.32, r: 0.78 });
  const disc = (cy: number) => {
    let d = el('circle', { cx, cy: cy + thick, r, fill: edge }) + el('circle', { cx, cy, r, fill: face });
    if (look.show.rings) for (const k of [0.82, 0.6, 0.38]) d += el('circle', { cx, cy, r: r * k, fill: 'none', stroke: c.dark, 'stroke-width': Math.max(0.8, size * 0.024), opacity: 0.42 }) + el('circle', { cx, cy: cy + 0.8, r: r * k, fill: 'none', stroke: c.light, 'stroke-width': 0.7, opacity: 0.45 });
    d += el('circle', { cx, cy, r: r - 0.6, fill: 'none', 'stroke-width': 1.1, stroke: defs.linear([[0, mix(c.light, '#ffffff', 0.55), 0.9], [0.45, c.light, 0]]) });
    return d;
  };
  const cy = size * 0.45;
  const top = king ? cy - thick * 1.5 : cy;
  let out = '';
  if (look.shadow > 0) out += el('ellipse', { cx: cx + 1, cy: cy + thick * 2, rx: r * 1.05, ry: r * 0.98, fill: '#000000', opacity: 0.34 * Math.min(1.6, look.shadow) });
  out += disc(cy);
  if (king) {
    out += disc(top);
    out += el('path', { d: CROWN, fill: defs.linear([[0, look.colors.crown.light], [1, look.colors.crown.base]]), stroke: look.colors.crown.dark, 'stroke-width': 1.2, 'stroke-linejoin': 'round', transform: `translate(${cx} ${Math.round(top * 100) / 100}) scale(${Math.round((size / 38) * 1000) / 1000})` });
  } else if (look.shine > 0) {
    out += el('ellipse', { cx: cx - r * 0.36, cy: top - r * 0.46, rx: r * 0.3, ry: r * 0.17, fill: '#ffffff', opacity: Math.min(1, 0.5 * look.shine), transform: `rotate(-28 ${Math.round((cx - r * 0.36) * 100) / 100} ${Math.round((top - r * 0.46) * 100) / 100})` });
  }
  return drawing(size, size, out, defs, Math.ceil(size * 0.15));
}

/** The slot that holds one side's taken pieces. */
export function draughtsTray(w: number, h: number, look: ResolvedLook): Drawing {
  const defs = new Defs();
  const t = look.colors.tray;
  const rx = Math.min(h / 2, 13 * look.corners);
  return drawing(
    w,
    h,
    el('rect', { y: 1.2, width: w, height: h - 1.2, rx, fill: look.colors.board.light, opacity: 0.45 }) +
      el('rect', { width: w, height: h - 1.2, rx, fill: defs.linear([[0, t.dark], [1, t.base]]) }) +
      el('rect', { width: w, height: h - 1.2, rx, fill: defs.linear([[0, '#000000', 0.55], [0.4, '#000000', 0]]) }),
    defs
  );
}
