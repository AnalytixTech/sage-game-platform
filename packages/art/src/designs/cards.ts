/** Games played with a pack of cards. Every game has its own pack and table. */
import { mix, PartOptions, Shades } from '@sagegames/react-headless';
import { at, Brush, disc, layer, oval, put, rect, ring, shape, stroke, words } from '../brush';
import type { DrawPart, PartsDesign } from '../parts';

/** Suits, about 22 tall, centred. */
const SUIT: Record<string, string> = {
  H: 'M0 9C-12 0-10-10-5-10-2-10 0-7 0-5 0-7 2-10 5-10 10-10 12 0 0 9z',
  D: 'M0-11L8 0 0 11-8 0z',
  S: 'M0-11C-4-5-11-2-9 4-8 8-2 7-1 4L-3 11H3L1 4C2 7 8 8 9 4 11-2 4-5 0-11z',
  C: 'M0-11a5 5 0 0 1 4 8 5 5 0 1 1-3 8L3 11H-3L-1 5a5 5 0 1 1-3-8 5 5 0 0 1 4-8z',
};
const CROWN = 'M-13 12V-6l7 6 6-12 6 12 7-6v18z';

interface Pack {
  /** Corner radius as a share of the width. */
  round?: number;
  font?: string;
  /** The back's pattern, over a box w by h. */
  back: (p: Brush, w: number, h: number) => string;
  /** Instead of the big suit in the middle, for a card that needs its own. */
  special?: (p: Brush, w: number, h: number, rank: string) => string;
  /** A solid outline, for a printed look. */
  outline?: boolean;
}

/** Lines repeated across a box, cut to it. */
const tiled = (p: Brush, w: number, h: number, rx: number, step: number, draw: (x: number, y: number) => string, color: string, width: number, opacity = 0.9): string => {
  let d = '';
  for (let y = step / 2; y < h + step / 2; y += step) for (let x = step / 2; x < w + step / 2; x += step) d += draw(x, y);
  return layer(stroke(d, color, width, { opacity }), { 'clip-path': p.defs.clipRect(0, 0, w, h, rx) });
};

/** The parts of a pack: `card` ({ rank, suit, dim }), `back` ({ dim }) and `slot` ({ on }). Colours: card, red, black, back, backPattern, edging. */
function pack({ round = 0.1, font, back, special, outline }: Pack): Record<'card' | 'back' | 'slot', DrawPart> {
  const stock = (p: Brush, w: number, h: number, rx: number, face: string) => {
    const s = p.c.card;
    const deep = Math.max(1, w * 0.035);
    return (
      p.shadow(w * 0.53, h * 0.97, w * 0.47, w * 0.09, 0.5) +
      rect(0, deep, w, h, rx, s.dark) +
      rect(0, 0, w, h, rx, face) +
      (outline ? rect(0.8, 0.8, w - 1.6, h - 1.6, rx, 'none', { stroke: p.c.black.base, 'stroke-width': Math.max(1, w * 0.035) }) : rect(0.4, 0.4, w - 0.8, h - 0.8, rx, 'none', { stroke: s.dark, 'stroke-width': 0.8, opacity: 0.8 }))
    );
  };
  const dimmed = (p: Brush, w: number, h: number, rx: number, o: PartOptions) => (o.dim ? rect(0, 0, w, h, rx, p.c.ground.dark, { opacity: 0.42 }) : '');
  return {
    card: (p, w, h, o) => {
      const rx = p.r(w * round);
      const [rank, suit] = [String(o.rank), String(o.suit)];
      const c = suit === 'H' || suit === 'D' ? p.c.red : p.c.black;
      const size = w * (rank.length > 1 ? 0.29 : 0.34);
      const face = { 'font-weight': 800, ...(font ? { 'font-family': font } : null) };
      const corner = words(w * 0.19, h * 0.225, rank, size, c.base, { ...face, 'letter-spacing': rank.length > 1 ? -w * 0.02 : 0 }) + put(w * 0.19, h * 0.36, shape(SUIT[suit], c.base), w / 92);
      const own = special?.(p, w, h, rank);
      const court = 'JQK'.includes(rank);
      const z = w / 50;
      const middle = own
        ? own
        : court
          ? put(w * 0.6, h * 0.64, shape(CROWN, p.across(c)) + rect(-13, 14, 26, 3.6, 1, c.base) + [-13, 0, 13].map((x) => disc(x, x ? -7.500 : -13.500, 2.1, c.light)).join('') + layer(shape(SUIT[suit], p.c.card.light), { transform: 'translate(0 5.5) scale(0.5)' }), z * 0.92)
          : put(w * 0.6, h * 0.65, shape(SUIT[suit], p.across(c)), z * (rank === 'A' ? 1.5 : 1.22));
      return stock(p, w, h, rx, p.face(p.c.card)) + (p.c.edging && p.on('cardFrame') && w > 34 ? rect(w * 0.05, w * 0.05, w * 0.9, h - w * 0.1, rx * 0.7, 'none', { stroke: p.c.edging.base, 'stroke-width': 0.9 }) : '') + corner + middle + dimmed(p, w, h, rx, o);
    },
    back: (p, w, h, o) => {
      const rx = p.r(w * round);
      const m = Math.max(1.5, w * 0.07);
      const [bw, bh] = [w - m * 2, h - m * 2];
      return stock(p, w, h, rx, p.c.card.base) + put(m, m, rect(0, 0, bw, bh, rx * 0.7, p.across(p.c.back)) + (p.on('backPattern') && w > 12 ? back(p, bw, bh) : '')) + p.rim(m, m, bw, bh, rx * 0.7, 0.35, 1) + dimmed(p, w, h, rx, o);
    },
    slot: (p, w, h, o) => {
      const rx = p.r(w * round);
      const c = o.on ? p.c.highlight.base : p.c.slot.base;
      return rect(0, 0, w, h, rx, o.on ? c : p.c.slot.dark, { opacity: 0.22 }) + rect(0.8, 0.8, w - 1.6, h - 1.6, rx, 'none', { stroke: c, 'stroke-width': o.on ? 2.4 : 1.4, opacity: o.on ? 1 : 0.7 });
    },
  };
}
/** A pack for games without places on the table. */
const hand = (o: Pack): Record<'card' | 'back', DrawPart> => {
  const { card, back } = pack(o);
  return { card, back };
};
const SERIF = "Georgia,'Times New Roman',serif";
const small = (w: number) => Math.max(5, w * 0.26);

// ---------------------------------------------------------------- Crazy Eights: pop art
export const crazyEights: PartsDesign<'crazyEights'> = {
  gameId: 'game_crazy_eights_001',
  key: 'crazyEights',
  colors: {
    ground: { light: '#ff70a9', base: '#ff4c94', dark: '#b30f55' },
    ink: '#1b0512',
    rays: '#ffd21f',
    disc: { light: '#7cecf5', base: '#19c8d8', dark: '#0b7f8c' },
    card: { light: '#ffffff', base: '#ffffff', dark: '#111111' },
    red: { light: '#ff7a90', base: '#ff2d55', dark: '#a80a2c' },
    black: { light: '#444444', base: '#111111', dark: '#000000' },
    back: { light: '#9a6cff', base: '#6a2cff', dark: '#3b0fb0' },
    backPattern: '#ffe14a',
    highlight: '#5a1bf0',
  },
  accents: ['back', 'highlight'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, backPattern: true, disc: true },
  pattern: (p) => {
    let d = '';
    for (let k = 0; k < 360; k += 18) {
      const [a, b] = [(k * Math.PI) / 180, ((k + 9) * Math.PI) / 180];
      d += `M500 470L${at(500 + 900 * Math.cos(a), 470 + 900 * Math.sin(a))}L${at(500 + 900 * Math.cos(b), 470 + 900 * Math.sin(b))}z`;
    }
    let dots = '';
    for (let y = 0; y < 1000; y += 22) for (let x = (y / 22) % 2 ? 11 : 0; x < 1000; x += 22) dots += `M${x} ${y}h0`;
    return shape(d, p.c.rays.base, { opacity: 0.85 }) + stroke(dots, p.c.ground.light, 9, { opacity: 0.35 });
  },
  parts: {
    ...hand({
      round: 0.13,
      outline: true,
      back: (p, w, h) => tiled(p, w, h, w * 0.08, small(w), (x, y) => `M${at(x - small(w) / 2, y + small(w) * 0.22)}l${at(small(w) / 2, -small(w) * 0.44)}l${at(small(w) / 2, small(w) * 0.44)}`, p.c.backPattern.base, Math.max(1, w * 0.045)),
      special: (p, w, h, rank) => (rank === '8' ? words(w * 0.62, h * 0.88, '8', w * 0.78, p.c.back.base, { 'font-weight': 900 }) + words(w * 0.58, h * 0.86, '8', w * 0.78, p.c.red.base, { 'font-weight': 900 }) : ''),
    }),
    disc: (p, w, h) => (p.on('disc') ? disc(w / 2, h / 2 + 5, w / 2, p.c.black.base) + disc(w / 2, h / 2, w / 2, p.c.black.base) + disc(w / 2, h / 2, w / 2 - 3, p.lit(p.c.disc)) : ''),
  },
};

// ---------------------------------------------------------------- Hearts: rose velvet
export const hearts: PartsDesign<'hearts'> = {
  gameId: 'game_hearts_001',
  key: 'hearts',
  colors: {
    ground: { light: '#b3274f', base: '#6f0f2e', dark: '#2c0312' },
    ink: '#fff3ea',
    gilt: { light: '#ffe9b0', base: '#d9a94f', dark: '#8f641c' },
    card: { light: '#fffcf7', base: '#fff5ea', dark: '#cdb6a4' },
    red: { light: '#e8557a', base: '#b3123c', dark: '#6e0522' },
    black: { light: '#5c4250', base: '#2c1420', dark: '#12060c' },
    back: { light: '#a3224c', base: '#7d0f33', dark: '#4a041b' },
    backPattern: '#f1c879',
    edging: '#e4c9a6',
    highlight: '#ffcf6b',
  },
  accents: ['back'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, backPattern: true, cardFrame: true },
  pattern: (p) => {
    const heart = 'M0 9C-12 0-10-10-5-10-2-10 0-7 0-5 0-7 2-10 5-10 10-10 12 0 0 9z';
    let small = '';
    for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) small += put(x * 100 + (y % 2) * 50, y * 95 + 20, shape(heart, p.c.ground.light), 1.15);
    return layer(small, { opacity: 0.22 }) + layer(shape(heart, 'none', { stroke: p.c.gilt.base, 'stroke-width': 0.14 }) + layer(shape(heart, 'none', { stroke: p.c.gilt.base, 'stroke-width': 0.08 }), { transform: 'scale(0.94)' }), { transform: 'translate(500 540) scale(21 26)', opacity: 0.5 });
  },
  parts: hand({ round: 0.11, font: SERIF, back: (p, w, h) => { const s = small(w); return tiled(p, w, h, w * 0.07, s, (x, y) => `M${at(x, y - s / 2)}l${at(s / 2, s / 2)}l${at(-s / 2, s / 2)}l${at(-s / 2, -s / 2)}zM${at(x, y)}h0.1`, p.c.backPattern.base, Math.max(0.7, w * 0.022)); } }),
};

// ---------------------------------------------------------------- Spades: midnight jazz club
export const spades: PartsDesign<'spades'> = {
  gameId: 'game_spades_001',
  key: 'spades',
  colors: {
    ground: { light: '#22338a', base: '#0d1648', dark: '#050719' },
    ink: '#fbeecb',
    gilt: { light: '#ffe7a6', base: '#d9ab50', dark: '#8a621c' },
    beam: '#8d9fff',
    card: { light: '#ffffff', base: '#faf8f1', dark: '#a9aecb' },
    red: { light: '#e8606a', base: '#b9222b', dark: '#6d0b12' },
    black: { light: '#3d4a9a', base: '#0d1440', dark: '#040720' },
    back: { light: '#22307a', base: '#0f1850', dark: '#060a2a' },
    backPattern: '#d9ab50',
    edging: '#c9a65a',
    highlight: '#ffd36e',
  },
  accents: ['back'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, backPattern: true, cardFrame: true },
  pattern: (p) => {
    let arches = '';
    for (let k = 0; k < 13; k++) for (const r of [40, 27, 14]) arches += `M${k * 80 + 40 - r} 1000v-62a${r} ${r} 0 0 1 ${r * 2} 0v62`;
    return (
      shape('M420-20h160l210 900H210z', p.c.beam.base, { opacity: 0.12 }) +
      shape('M465-20h70l110 900H355z', p.c.beam.light, { opacity: 0.1 }) +
      oval(500, 520, 225, 330, 'none', { stroke: p.c.gilt.base, 'stroke-width': 3, opacity: 0.6 }) +
      oval(500, 520, 213, 316, 'none', { stroke: p.c.gilt.base, 'stroke-width': 1.2, opacity: 0.5 }) +
      stroke(arches, p.c.gilt.base, 1.8, { opacity: 0.35 })
    );
  },
  parts: hand({ round: 0.06, font: SERIF, back: (p, w, h) => { const s = small(w) * 1.15; return tiled(p, w, h, w * 0.04, s, (x, y) => `M${at(x - s / 2, y + s / 2)}v${at(-s * 0.35)}a${at(s / 2, s / 2)} 0 0 1 ${at(s, 0)}v${at(s * 0.35)}M${at(x - s / 4, y + s / 2)}v${at(-s * 0.35)}a${at(s / 4, s / 4)} 0 0 1 ${at(s / 2, 0)}v${at(s * 0.35)}`, p.c.backPattern.base, Math.max(0.7, w * 0.024)); } }),
};

// ---------------------------------------------------------------- Rummy: raffia mat in the sun
export const rummy: PartsDesign<'rummy'> = {
  gameId: 'game_rummy_001',
  key: 'rummy',
  colors: {
    ground: { light: '#fbeac2', base: '#f0cd8e', dark: '#c4924a' },
    ink: '#3c2206',
    mat: { light: '#e8bd78', base: '#dba85c', dark: '#a86f27' },
    band: { light: '#d9604a', base: '#b23a24', dark: '#6e1c0d' },
    band2: '#1f6f5c',
    card: { light: '#ffffff', base: '#fffbf0', dark: '#cbb78f' },
    red: { light: '#f07860', base: '#cf3a23', dark: '#82180a' },
    black: { light: '#4a7566', base: '#214238', dark: '#0b1c17' },
    back: { light: '#3f9c84', base: '#1f6f5c', dark: '#0c3d31' },
    backPattern: '#d7f2d0',
    highlight: '#1f7f68',
  },
  accents: ['back', 'highlight'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, backPattern: true },
  pattern: (p) => {
    const [cx, cy, rx, ry] = [500, 560, 262, 305];
    let weave = '';
    for (let y = cy - ry; y < cy + ry; y += 14) {
      const half = rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2));
      weave += `M${at(cx - half, y)}H${at(cx + half)}`;
    }
    return (
      oval(cx, cy + 10, rx + 6, ry + 6, p.c.mat.dark, { opacity: 0.4 }) +
      oval(cx, cy, rx, ry, p.lit(p.c.mat)) +
      stroke(weave, p.c.mat.dark, 5, { 'stroke-dasharray': '9 9', 'stroke-linecap': 'butt', opacity: 0.3 }) +
      stroke(weave, p.c.mat.light, 5, { 'stroke-dasharray': '9 9', 'stroke-dashoffset': 9, 'stroke-linecap': 'butt', opacity: 0.45 }) +
      oval(cx, cy, rx - 5, ry - 5, 'none', { stroke: p.c.band.base, 'stroke-width': 9 }) +
      oval(cx, cy, rx - 17, ry - 17, 'none', { stroke: p.c.band2.base, 'stroke-width': 5 }) +
      oval(cx, cy, rx - 25, ry - 25, 'none', { stroke: p.c.band.base, 'stroke-width': 2.5 })
    );
  },
  parts: hand({ round: 0.14, back: (p, w, h) => { const s = small(w) * 1.1; return tiled(p, w, h, w * 0.09, s, (x, y) => `M${at(x, y - s * 0.46)}q${at(s * 0.4, s * 0.46, 0, s * 0.92)}q${at(-s * 0.4, -s * 0.46, 0, -s * 0.92)}zv${at(s * 0.92)}`, p.c.backPattern.base, Math.max(0.7, w * 0.024)); } }),
};

// ---------------------------------------------------------------- Solitaire: writing desk under a lamp
export const solitaire: PartsDesign<'solitaire'> = {
  gameId: 'game_solitaire_001',
  key: 'solitaire',
  colors: {
    ground: { light: '#6b4430', base: '#432818', dark: '#24140b' },
    ink: '#fdf0d5',
    lamp: '#ffc36b',
    card: { light: '#fffaec', base: '#fbf2dd', dark: '#bfab7e' },
    red: { light: '#dc6a5c', base: '#a8322a', dark: '#64120c' },
    black: { light: '#5b5a68', base: '#2b2a33', dark: '#111016' },
    back: { light: '#5578ab', base: '#33507a', dark: '#1a2c49' },
    backPattern: '#f0ddb8',
    edging: '#d9c496',
    slot: { base: '#d9b27a', dark: '#120803' },
    highlight: '#ffc766',
  },
  accents: ['back'],
  boards: [],
  show: { ground: true, pattern: true, grain: true, gloss: true, backPattern: true, cardFrame: true },
  pattern: (p) => p.grain('plank', 0, 0, 1000, 1000, 0, p.c.ground, 0.9) + disc(690, 200, 480, p.defs.radial([[0, p.c.lamp.light, 0.42], [0.5, p.c.lamp.base, 0.18], [1, p.c.lamp.base, 0]])),
  parts: pack({ round: 0.1, font: SERIF, back: (p, w, h) => { const s = small(w) * 1.1; return tiled(p, w, h, w * 0.07, s, (x, y) => `M${at(x, y - s * 0.4)}q${at(s * 0.28, s * 0.26, 0, s * 0.52)}q${at(-s * 0.28, -s * 0.26, 0, -s * 0.52)}zM${at(x, y + s * 0.12)}v${at(s * 0.26)}M${at(x - s * 0.42, y)}h${at(s * 0.18)}M${at(x + s * 0.24, y)}h${at(s * 0.18)}`, p.c.backPattern.base, Math.max(0.7, w * 0.022)); } }),
};

// ---------------------------------------------------------------- Spider Solitaire: moonlit web
export const spiderSolitaire: PartsDesign<'spiderSolitaire'> = {
  gameId: 'game_spider_solitaire_001',
  key: 'spiderSolitaire',
  colors: {
    ground: { light: '#3c3560', base: '#1f1a3c', dark: '#08060f' },
    ink: '#f1eeff',
    web: '#d6d0ff',
    moon: { light: '#fffbe6', base: '#efe8c6', dark: '#b9b28f' },
    card: { light: '#fbfaff', base: '#f0ecff', dark: '#9d94c9' },
    red: { light: '#e8607a', base: '#b81a3e', dark: '#660620' },
    black: { light: '#544a92', base: '#1b1735', dark: '#080614' },
    back: { light: '#4a3f88', base: '#2a2350', dark: '#130f2a' },
    backPattern: '#c9c2f2',
    slot: { base: '#8f86c9', dark: '#08060f' },
    highlight: '#ffd76a',
  },
  accents: ['back'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, backPattern: true, moon: true },
  pattern: (p) => {
    const [x0, y0] = [225, 985];
    const spoke = (t: number, r: number) => at(x0 + r * Math.cos((t * Math.PI) / 180), y0 - r * Math.sin((t * Math.PI) / 180));
    let d = '';
    for (let t = -15; t <= 120; t += 15) d += `M${x0} ${y0}L${spoke(t, 720)}`;
    for (let r = 60; r < 700; r += 58) {
      d += `M${spoke(-15, r)}`;
      for (let t = 0; t <= 120; t += 15) d += `Q${spoke(t - 7.5, r * 0.92)} ${spoke(t, r)}`;
    }
    const moon = p.on('moon') ? disc(705, 175, 78, p.c.moon.base, { opacity: 0.14 }) + disc(705, 175, 46, p.lit(p.c.moon)) + [[-14, -8, 9], [12, 10, 7], [4, -22, 5]].map(([x, y, r]) => disc(705 + x, 175 + y, r, p.c.moon.dark, { opacity: 0.35 })).join('') : '';
    return moon + stroke(d, p.c.web.base, 1.5, { opacity: 0.3 });
  },
  parts: pack({ round: 0.1, back: (p, w, h) => { const s = small(w) * 1.3; return tiled(p, w, h, w * 0.07, s, (x, y) => `M${at(x - s / 2, y)}h${at(s)}M${at(x, y - s / 2)}v${at(s)}M${at(x, y - s * 0.3)}L${at(x + s * 0.3, y)}L${at(x, y + s * 0.3)}L${at(x - s * 0.3, y)}z`, p.c.backPattern.base, Math.max(0.6, w * 0.018), 0.75); } }),
};

// ---------------------------------------------------------------- FreeCell: cut glass and ice
export const freecell: PartsDesign<'freecell'> = {
  gameId: 'game_freecell_001',
  key: 'freecell',
  colors: {
    ground: { light: '#e2f5fb', base: '#abdaec', dark: '#5fa6c8' },
    ink: '#0b2c42',
    ice: '#ffffff',
    card: { light: '#ffffff', base: '#fafdff', dark: '#8fb9ce' },
    red: { light: '#f0708a', base: '#d2263f', dark: '#84081c' },
    black: { light: '#4a7a9c', base: '#163a55', dark: '#061a2a' },
    back: { light: '#7fc4e2', base: '#3d9cc4', dark: '#0d405a' },
    backPattern: '#e8f8ff',
    slot: { light: '#ffffff', base: '#ffffff', dark: '#ffffff' },
    highlight: '#0f6f9c',
  },
  accents: ['highlight'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, backPattern: true },
  pattern: (p) =>
    shape('M0 1000V790L120 640 215 760 320 600 420 770 520 640 640 790 740 610 830 740 930 620 1000 720V1000z', p.c.ice.base, { opacity: 0.28 }) +
    shape('M120 640L215 760 160 1000zM320 600L420 770 330 1000zM520 640L640 790 560 1000zM740 610L830 740 760 1000z', p.c.ice.base, { opacity: 0.28 }) +
    stroke('M250 90l90 60M340 150l70-20M340 150l20 80M640 60l60 100M700 160l90-10M700 160l-20 90', p.c.ice.base, 2, { opacity: 0.55 }),
  parts: {
    ...pack({ round: 0.13, back: (p, w, h) => { const s = small(w) * 1.3; return tiled(p, w, h, w * 0.08, s, (x, y) => `M${at(x, y - s * 0.4)}v${at(s * 0.8)}M${at(x - s * 0.35, y - s * 0.2)}l${at(s * 0.7, s * 0.4)}M${at(x + s * 0.35, y - s * 0.2)}l${at(-s * 0.7, s * 0.4)}`, p.c.backPattern.base, Math.max(0.6, w * 0.02)); } }),
    slot: (p, w, h, o) => {
      const rx = p.r(w * 0.13);
      const c = o.on ? p.c.highlight.base : p.c.slot.base;
      const { shine } = p.look;
      return rect(0, 0, w, h, rx, c, { opacity: o.on ? 0.25 : 0.4 }) + rect(1, 1, w - 2, h - 2, rx, 'none', { stroke: c, 'stroke-width': 2 }) + (p.on('gloss') && shine > 0 ? stroke(`M${at(w * 0.13, h * 0.14)}L${at(w * 0.38, h * 0.07)}M${at(w * 0.13, h * 0.32)}L${at(w * 0.72, h * 0.09)}`, '#ffffff', Math.max(1.5, w * 0.05), { opacity: 0.8 * Math.min(1, shine) }) : '');
    },
  },
};
