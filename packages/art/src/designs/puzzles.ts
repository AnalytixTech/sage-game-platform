/** Number and picture puzzles, Memory and the quiz. A grid is one drawing, however many squares it has. */
import { mix, Shades } from '@sagegames/react-headless';
import { dice } from '../svg';
import { at, Brush, disc, layer, oval, put, rect, shape, stroke } from '../brush';
import type { DrawPart, PartsDesign } from '../parts';

const list = (o: unknown): string[] => String(o ?? '').split(' ').filter(Boolean);
/** A rounded box as part of a path, so that a whole board of them is one shape. */
const box = (x: number, y: number, w: number, h: number, r: number): string => {
  const c = Math.max(0, Math.min(r, w / 2, h / 2));
  return c ? `M${at(x + c, y)}h${at(w - c * 2)}a${at(c, c)} 0 0 1 ${at(c, c)}v${at(h - c * 2)}a${at(c, c)} 0 0 1 ${at(-c, c)}h${at(c * 2 - w)}a${at(c, c)} 0 0 1 ${at(-c, -c)}v${at(c * 2 - h)}a${at(c, c)} 0 0 1 ${at(c, -c)}z` : `M${at(x, y)}h${at(w)}v${at(h)}h${at(-w)}z`;
};
/** A button of the number pad. */
const pad: DrawPart = (p, w, h) => {
  const s = p.c.pad;
  const rx = p.r(Math.min(w, h) * 0.2);
  const deep = 4;
  return p.shadow(w / 2, h, w * 0.46, h * 0.07, 0.35) + rect(0, deep, w, h - deep, rx, mix(s.dark, '#000000', 0.15)) + rect(0, 0, w, h - deep, rx, p.face(s)) + p.rim(0, 0, w, h - deep, rx, 0.5, 1.3);
};

// ---------------------------------------------------------------- Sudoku: blue and white porcelain
export const sudoku: PartsDesign<'sudoku'> = {
  gameId: 'game_sudoku_001',
  key: 'sudoku',
  colors: {
    ground: { light: '#eef3f9', base: '#cfdbea', dark: '#9fb5d1' },
    ink: '#0f2c5c',
    flower: '#2f5fae',
    frame: { light: '#3d70bf', base: '#1d4c97', dark: '#0e2f66' },
    line: '#a9c8f2',
    tile: { light: '#ffffff', base: '#eef3f9', dark: '#8fa9cd' },
    printed: '#102f66',
    written: '#2b63bd',
    mistake: '#c22f1c',
    pad: { light: '#ffffff', base: '#e4ecf6', dark: '#7f9cc6' },
    highlight: '#1d4c97',
  },
  accents: ['frame', 'highlight'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, line: true },
  pattern: (p) => {
    let d = '';
    for (let r = 0; r < 12; r++) for (let c = 0; c < 12; c++) d += `M${c * 92} ${r * 92 + (c % 2) * 46 - 24}q16 9 0 24-16-15 0-24m0 48q16-9 0-24-16 15 0 24m-24-24q9-16 24 0-15 16-24 0m48 0q-9-16-24 0 15 16 24 0`;
    return stroke(d, p.c.flower.base, 2.4, { opacity: 0.16 });
  },
  parts: {
    // n: squares in a row; bw, bh: the size of a box; pad: the frame's width.
    board: (p, w, h, o) => {
      const [n, bw, bh, f] = [Number(o.n), Number(o.bw), Number(o.bh), Number(o.pad)];
      const step = (w - f * 2) / n;
      const gap = Math.max(0.6, step * 0.03);
      const [side, face] = [[], []] as string[][];
      const r = p.r(step * 0.14);
      for (let k = 0; k < n * n; k++) {
        const [c, y] = [k % n, Math.floor(k / n)];
        const more = (v: number, size: number, first: boolean) => (v % size === (first ? 0 : size - 1) ? gap * 1.6 : 0);
        const [x0, y0] = [f + c * step + gap + more(c, bw, true), f + y * step + gap + more(y, bh, true)];
        const [x1, y1] = [f + (c + 1) * step - gap - more(c, bw, false), f + (y + 1) * step - gap - more(y, bh, false)];
        side.push(box(x0, y0 + step * 0.05, x1 - x0, y1 - y0, r));
        face.push(box(x0, y0, x1 - x0, y1 - y0 - step * 0.02, r));
      }
      const rx = p.r(14);
      return p.slab(0, 0, w, h, rx, p.c.frame, { depth: 5 }) + (p.on('line') ? rect(f * 0.45, f * 0.45, w - f * 0.9, h - f * 0.9, rx * 0.7, 'none', { stroke: p.c.line.base, 'stroke-width': 1.3 }) : '') + shape(side.join(''), p.c.tile.dark) + shape(face.join(''), p.down({ ...p.c.tile, dark: p.c.tile.base }));
    },
    pad,
  },
};

// ---------------------------------------------------------------- Kakuro: slate and gold leaf
export const kakuro: PartsDesign<'kakuro'> = {
  gameId: 'game_kakuro_001',
  key: 'kakuro',
  colors: {
    ground: { light: '#364346', base: '#1b2325', dark: '#070a0b' },
    ink: '#fbe9bd',
    gold: { light: '#fff2b8', base: '#e2ae3c', dark: '#a3701a' },
    slate: { light: '#4b565c', base: '#30383d', dark: '#1c2226' },
    clue: '#ffd978',
    tile: { light: '#fdf9ee', base: '#ece2c9', dark: '#8d8063' },
    printed: '#26231c',
    mistake: '#b92a18',
    chosen: '#2f8f83',
    pad: { light: '#fdf9ee', base: '#e8ddc2', dark: '#8d8063' },
    highlight: '#e8b64c',
  },
  accents: ['chosen', 'highlight'],
  boards: [],
  show: { ground: true, pattern: true, grain: true, gloss: true, frame: true },
  pattern: (p) => {
    let d = '';
    const roll = dice(4);
    for (let k = 0; k < 26; k++) {
      const [x, y] = [roll() * 1000, roll() * 1000];
      d += `M${at(x, y)}l${at(30 + roll() * 90, (roll() - 0.5) * 60)}l${at(20 + roll() * 60, (roll() - 0.5) * 60)}`;
    }
    return stroke(d, p.c.gold.base, 1.8, { opacity: 0.22 });
  },
  parts: {
    // n: squares in a row; walls: the slate squares' numbers; clues: those that carry sums.
    board: (p, w, h, o) => {
      const [n, f] = [Number(o.n), Number(o.pad)];
      const step = (w - f * 2) / n;
      const rows = Math.round((h - f * 2) / step);
      const walls = new Set(list(o.walls).map(Number));
      let [side, face, wall, cut] = ['', '', '', ''];
      const r = p.r(step * 0.09);
      for (let k = 0; k < n * rows; k++) {
        const [x, y] = [f + (k % n) * step + 1, f + Math.floor(k / n) * step + 1];
        const s = step - 2;
        if (walls.has(k)) wall += box(x, y, s, s, r * 0.7);
        else {
          side += box(x, y + step * 0.05, s, s - step * 0.03, r);
          face += box(x, y, s, s - step * 0.05, r);
        }
      }
      for (const k of list(o.clues).map(Number)) cut += `M${at(f + (k % n) * step + step * 0.08, f + Math.floor(k / n) * step + step * 0.08)}l${at(step * 0.84, step * 0.84)}`;
      const rx = p.r(8);
      return (
        (p.on('frame') ? p.slab(0, 0, w, h, rx, p.c.gold, { depth: 4 }) : '') +
        rect(f * 0.6, f * 0.6, w - f * 1.2, h - f * 1.2, rx * 0.5, p.c.slate.dark) +
        shape(wall, p.across({ ...p.c.slate, dark: mix(p.c.slate.base, p.c.slate.dark, 0.5) })) +
        p.grain('stone', f, f, w - f * 2, h - f * 2, 0, p.c.slate, 0.5) +
        stroke(cut, p.c.gold.base, 1.3, { opacity: 0.85 }) +
        shape(side, p.c.tile.dark) + shape(face, p.down({ ...p.c.tile, dark: p.c.tile.base }))
      );
    },
    pad,
  },
};

// ---------------------------------------------------------------- Math Cage: an engineer's blueprint
export const mathCage: PartsDesign<'mathCage'> = {
  gameId: 'game_math_cage_001',
  key: 'mathCage',
  colors: {
    ground: { light: '#2468b8', base: '#144a90', dark: '#0a2c5c' },
    ink: '#ffffff',
    grid: '#bfe0ff',
    line: '#eaf5ff',
    cage1: '#ffb3a7',
    cage2: '#a8e6c4',
    cage3: '#ffe08a',
    cage4: '#d3c4ff',
    print: '#ffffff',
    chosen: '#ffe08a',
    pad: { light: '#fffbe8', base: '#ffe9a8', dark: '#a8851f' },
    padPrint: '#0b2f61',
    highlight: '#ffd257',
  },
  accents: ['chosen', 'highlight'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, measure: true, tint: true },
  pattern: (p) => {
    let [thin, wide] = ['', ''];
    for (let v = 0; v <= 1000; v += 25) if (v % 125) thin += `M${v} 0V1000M0 ${v}H1000`;
    for (let v = 0; v <= 1000; v += 125) wide += `M${v} 0V1000M0 ${v}H1000`;
    return stroke(thin, p.c.grid.base, 0.8, { opacity: 0.2 }) + stroke(wide, p.c.grid.base, 1.5, { opacity: 0.28 });
  },
  parts: {
    // cells: for each square its cage's colour (1 to 4) and its walls (top, right, bottom, left as 0 or 1).
    board: (p, w, h, o) => {
      const [n, f] = [Number(o.n), Number(o.pad)];
      const step = (w - f * 2) / n;
      const q = Math.max(2.5, step * 0.07);
      const [walls, fills] = [['', '', '', ''], ['', '', '', '']];
      list(o.cells).forEach((code, k) => {
        const tone = Number(code[0]) - 1;
        const [top, right, bottom, left] = [1, 2, 3, 4].map((i) => code[i] === '1');
        const [x, y] = [f + (k % n) * step, f + Math.floor(k / n) * step];
        const [x0, x1, y0, y1] = [left ? x + q : x, right ? x + step - q : x + step, top ? y + q : y, bottom ? y + step - q : y + step];
        fills[tone] += `M${at(x0, y0)}H${at(x1)}V${at(y1)}H${at(x0)}z`;
        if (top) walls[tone] += `M${at(x0, y0)}H${at(x1)}`;
        if (bottom) walls[tone] += `M${at(x0, y1)}H${at(x1)}`;
        if (left) walls[tone] += `M${at(x0, y0)}V${at(y1)}`;
        if (right) walls[tone] += `M${at(x1, y0)}V${at(y1)}`;
      });
      let lines = `M${at(f, f)}h${at(w - f * 2)}v${at(h - f * 2)}h${at(f * 2 - w)}z`;
      for (let i = 1; i < n; i++) lines += `M${at(f + i * step, f)}V${at(h - f)}M${at(f, f + i * step)}H${at(w - f)}`;
      const tones = [p.c.cage1, p.c.cage2, p.c.cage3, p.c.cage4];
      return (
        rect(f, f, w - f * 2, h - f * 2, 0, p.c.ground.dark, { opacity: 0.35 }) +
        (p.on('tint') ? tones.map((t, i) => shape(fills[i], t.base, { opacity: 0.16 })).join('') : '') +
        stroke(lines, p.c.line.base, 1.1, { opacity: 0.5 }) +
        tones.map((t, i) => stroke(walls[i], t.base, 2.2, { 'stroke-dasharray': '7 4', 'stroke-linecap': 'butt' })).join('') +
        (p.on('measure') ? stroke(`M${at(f, f * 0.35)}H${at(w - f)}M${at(f, 0)}v${at(f * 0.7)}M${at(w - f, 0)}v${at(f * 0.7)}M${at(f * 0.35, f)}V${at(h - f)}M0 ${at(f)}h${at(f * 0.7)}M0 ${at(h - f)}h${at(f * 0.7)}`, p.c.grid.base, 1.2, { opacity: 0.85 }) : '')
      );
    },
    pad: (p, w, h, o) => p.under(0, 0, w, h, p.r(6), 3, 2) + pad(p, w, h, o),
  },
};

// ---------------------------------------------------------------- Nonogram: cross-stitch
export const nonogram: PartsDesign<'nonogram'> = {
  gameId: 'game_nonogram_001',
  key: 'nonogram',
  colors: {
    ground: { light: '#c9747c', base: '#8f404c', dark: '#5c2531' },
    ink: '#fff3ec',
    hoop: { light: '#e7b877', base: '#b98146', dark: '#6f4520' },
    linen: { light: '#fbf6ea', base: '#f3ebd9', dark: '#d3c4a3' },
    line: '#9a8053',
    clue: '#5f2836',
    thread: { light: '#e2536c', base: '#c22f4a', dark: '#7d1428' },
    mistake: { light: '#5a5a62', base: '#38383f', dark: '#16161a' },
    highlight: '#ffe3b0',
  },
  accents: ['thread'],
  boards: ['hoop'],
  show: { ground: true, pattern: true, grain: true, gloss: true, hoop: true },
  pattern: (p) => {
    let d = '';
    for (let y = 0; y < 1000; y += 60) for (let x = (y / 60) % 2 ? 30 : 0; x < 1000; x += 60) d += `M${x} ${y}l12 12m0-12l-12 12`;
    return stroke(d, p.c.ground.light, 3.4, { opacity: 0.35 });
  },
  parts: {
    // cols and rows of squares of a given size, starting at left and top.
    board: (p, w, h, o) => {
      const [cols, rows, left, top, size] = [Number(o.cols), Number(o.rows), Number(o.left), Number(o.top), Number(o.size)];
      let [thin, wide, weave] = ['', '', ''];
      for (let i = 0; i <= cols; i++) if (i % 5 && i < cols) thin += `M${at(left + i * size, top)}v${at(rows * size)}`; else wide += `M${at(left + i * size, top)}v${at(rows * size)}`;
      for (let i = 0; i <= rows; i++) if (i % 5 && i < rows) thin += `M${at(left, top + i * size)}h${at(cols * size)}`; else wide += `M${at(left, top + i * size)}h${at(cols * size)}`;
      for (let y = 3; y < h; y += 4) weave += `M2 ${y}H${at(w - 2)}`;
      const f = 8;
      return (
        (p.on('hoop') ? p.slab(-f, -f, w + f * 2, h + f * 2, p.r(18), p.c.hoop, { depth: 5, texture: 'plank', strength: 0.8 }) : p.under(0, 0, w, h, p.r(10))) +
        rect(0, 0, w, h, p.r(11), p.face(p.c.linen)) +
        (p.on('grain') && p.look.grain > 0 ? stroke(weave, p.c.linen.dark, 1, { 'stroke-dasharray': '3 2', 'stroke-linecap': 'butt', opacity: Math.min(1, 0.4 * p.look.grain) }) : '') +
        stroke(thin, p.c.line.base, 0.8, { opacity: 0.65, 'stroke-linecap': 'butt' }) +
        stroke(wide, p.c.line.base, 1.8, { opacity: 0.85 })
      );
    },
    stitch: (p, w, h, o) => {
      const s = o.wrong ? p.c.mistake : p.c.thread;
      const [a, b] = [w * 0.2, w * 0.8];
      const [one, two] = [`M${at(a, a)}L${at(b, b)}`, `M${at(b, a)}L${at(a, b)}`];
      const t = w * 0.24;
      return stroke(one, s.dark, t) + stroke(one, s.base, t * 0.68) + stroke(two, s.dark, t) + stroke(two, s.light, t * 0.68) + (p.on('gloss') && p.look.shine > 0 ? stroke(`M${at(b - w * 0.03, a + w * 0.07)}l${at(-w * 0.16, w * 0.16)}`, '#ffffff', w * 0.05, { opacity: Math.min(1, 0.6 * p.look.shine) }) : '');
    },
  },
};

// ---------------------------------------------------------------- Mine Field: a real field
export const mineField: PartsDesign<'mineField'> = {
  gameId: 'game_mine_field_001',
  key: 'mineField',
  colors: {
    ground: { light: '#d3eef6', base: '#a9dcf0', dark: '#6fae4a' },
    ink: '#13300a',
    hill: { light: '#a5d45a', base: '#83bd40', dark: '#4f8a22' },
    turf: { light: '#a7d84e', base: '#74b32e', dark: '#2c5a0d' },
    turf2: '#67a428',
    blade: '#d3f28a',
    soil: { light: '#8d5c37', base: '#6f4526', dark: '#4a2b14' },
    one: '#d4f0ff',
    two: '#d8f7a0',
    three: '#ffd2a8',
    four: '#ffc9de',
    more: '#fff1b8',
    flag: { light: '#ff6a5b', base: '#d92b20', dark: '#8c120b' },
    pole: '#4a2d12',
    mine: { light: '#6b7280', base: '#2b3038', dark: '#0b0d10' },
    blast: '#ff8a2b',
    highlight: '#ffd35a',
  },
  accents: ['flag'],
  boards: [],
  show: { ground: true, pattern: true, grain: true, gloss: true, blades: true },
  pattern: (p) => shape('M0 330q220-110 480-40t520-60V1000H0z', p.c.hill.light) + shape('M0 470q260-90 540-20t460-50V1000H0z', p.c.hill.base) + oval(230, 120, 80, 26, '#ffffff', { opacity: 0.7 }) + oval(290, 104, 56, 24, '#ffffff', { opacity: 0.7 }) + oval(760, 200, 90, 24, '#ffffff', { opacity: 0.6 }),
  parts: {
    // n: squares in a row, of a given size; shut: a 1 for each square still under grass, 0 for one dug up.
    field: (p, w, h, o) => {
      const [n, f, z] = [Number(o.n), Number(o.pad), Number(o.size)];
      const shut = String(o.shut);
      const g = Math.max(0.6, z * 0.03);
      const r = p.r(z * 0.17);
      const roll = dice(7);
      let [side, one, two, blades, holes] = ['', '', '', '', ''];
      for (let k = 0; k < shut.length; k++) {
        const [c, y] = [k % n, Math.floor(k / n)];
        const [x0, y0] = [f + c * z + g, f + y * z + g];
        const s = z - g * 2;
        const [a, b] = [roll(), roll()];
        if (shut[k] === '0') {
          holes += `M${at(x0, y0 + g)}h${at(s)}`;
          continue;
        }
        side += box(x0, y0 + z * 0.07, s, s, r);
        const face = box(x0, y0, s, s - z * 0.03, r);
        if ((c + y) % 2) one += face; else two += face;
        for (const [i, j] of [[a * 0.35 + 0.18, b * 0.3 + 0.35], [b * 0.35 + 0.5, a * 0.3 + 0.55]]) blades += `M${at(x0 + i * s, y0 + j * s)}l${at(-z * 0.05, -z * 0.15)}m${at(z * 0.05, z * 0.15)}l${at(z * 0.05, -z * 0.15)}`;
      }
      const rx = p.r(8);
      return (
        p.slab(0, 0, w, h, rx, p.c.soil, { depth: 5, texture: 'sand', fill: p.c.soil.base }) +
        stroke(holes, p.c.soil.dark, Math.max(1, z * 0.07), { opacity: 0.7 }) +
        shape(side, p.c.turf.dark) + shape(one, p.down({ ...p.c.turf, dark: p.c.turf.base })) + shape(two, p.down({ light: mix(p.c.turf.light, p.c.turf2.base, 0.35), base: p.c.turf2.base, dark: p.c.turf2.base })) +
        (p.on('blades') ? stroke(blades, p.c.blade.base, Math.max(0.8, z * 0.035), { opacity: 0.65 }) : '')
      );
    },
    flag: (p, w, h, o) =>
      put(w / 2, h / 2, oval(-6, 15, 8, 3, '#000000', { opacity: 0.3 }) + stroke('M-6 14V-15', p.c.pole.base, 3.2) + shape('M-5-15q10-5 19 1-7 5 0 11-10-4-19 1z', p.down(p.c.flag)) + (o.wrong ? stroke('M-12-12L12 12M12-12L-12 12', p.c.mine.base, 4) : ''), w / 40),
    mine: (p, w, h, o) => {
      let d = '';
      for (let k = 0; k < 8; k++) d += `M${at(Math.cos((k * Math.PI) / 4) * 9, Math.sin((k * Math.PI) / 4) * 9)}L${at(Math.cos((k * Math.PI) / 4) * 15, Math.sin((k * Math.PI) / 4) * 15)}`;
      const blast = o.hit ? disc(0, 0, 20, p.defs.radial([[0, '#fff3b0', 1], [0.5, p.c.blast.base, 0.95], [1, p.c.blast.base, 0]])) : '';
      return put(w / 2, h / 2, blast + stroke(d, p.c.mine.base, 3.4) + disc(0, 0, 10, p.ball(p.c.mine)) + p.glint(-3.5, -4, 3, 1.9, 0.8), w / 40);
    },
  },
};

// ---------------------------------------------------------------- Number Merge: jelly cubes
export const numberMerge: PartsDesign<'numberMerge'> = {
  gameId: 'game_number_merge_001',
  key: 'numberMerge',
  colors: {
    ground: { light: '#fff4fb', base: '#ffdcee', dark: '#f2a5cb' },
    ink: '#5b1240',
    bubble: '#ffffff',
    number: '#ffffff',
    tray: { light: '#ffffff', base: '#ffeaf5', dark: '#dd82b4' },
    slot: { light: '#fbd9ea', base: '#f5bfdb', dark: '#dd8fb8' },
    jelly1: { light: '#ffefc9', base: '#ffcf7a', dark: '#b97a12' },
    jelly2: { light: '#ffd3a8', base: '#ff9d4f', dark: '#b1530c' },
    jelly3: { light: '#ffb3b3', base: '#ff7070', dark: '#a81c1c' },
    jelly4: { light: '#ffb0de', base: '#f165b6', dark: '#8f1262' },
    jelly5: { light: '#d9bcff', base: '#8f50ee', dark: '#4c1a9e' },
    jelly6: { light: '#a9c8ff', base: '#3169e6', dark: '#123f9e' },
    jelly7: { light: '#a9f0f2', base: '#1fc0cc', dark: '#06636b' },
    jelly8: { light: '#b4f5c4', base: '#30c763', dark: '#0a6129' },
    jelly9: { light: '#e9f7a0', base: '#b7d92a', dark: '#647a08' },
    jelly10: { light: '#ffe98a', base: '#f5b400', dark: '#8f5f00' },
    jelly11: { light: '#7a4aa8', base: '#3c1a66', dark: '#1a0733' },
    pad: { light: '#ffffff', base: '#ffe3f1', dark: '#dd82b4' },
    highlight: '#c4287f',
  },
  accents: ['highlight'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, smile: true },
  pattern: (p) => [[90, 130, 44], [890, 90, 62], [60, 640, 70], [930, 720, 50], [700, 930, 34], [250, 900, 40], [480, 60, 26], [820, 420, 24]].map(([x, y, r]) => disc(x, y, r, p.c.bubble.base, { opacity: 0.5 }) + disc(x - r * 0.35, y - r * 0.35, r * 0.18, p.c.bubble.base, { opacity: 0.9 })).join(''),
  parts: {
    tray: (p, w, h, o) => {
      const [n, gap, z] = [Number(o.n), Number(o.gap), Number(o.size)];
      const r = p.r(z * 0.24);
      let [slots, edge] = ['', ''];
      for (let k = 0; k < n * n; k++) {
        const [x, y] = [gap + (k % n) * (z + gap), gap + Math.floor(k / n) * (z + gap)];
        slots += box(x, y, z, z, r);
        edge += `M${at(x + r * 0.8, y + 2)}h${at(z - r * 1.6)}`;
      }
      return p.slab(0, 0, w, h, p.r(z * 0.32), p.c.tray, { depth: 6, fill: p.face(p.c.tray), rim: 0 }) + shape(slots, p.down({ light: p.c.slot.base, base: p.c.slot.light, dark: p.c.slot.light })) + stroke(edge, p.c.slot.dark, 2.4, { opacity: 0.5 });
    },
    // k: 1 for a 2, 2 for a 4, and so on.
    jelly: (p, w, h, o) => {
      const s: Shades = p.c[`jelly${Math.max(1, Math.min(11, Number(o.k)))}`];
      const r = p.r(w * 0.28);
      const deep = w * 0.06;
      const { shine } = p.look;
      return (
        p.shadow(w / 2, h * 0.98, w * 0.42, h * 0.08, 0.35) +
        rect(0, deep, w, h - deep, r, s.dark) +
        rect(0, 0, w, h - deep, r, p.defs.radial([[0, s.light], [0.6, s.base], [1, s.base]], { cx: 0.35, cy: 0.2, r: 0.95 })) +
        (p.on('smile') ? stroke(`M${at(w * 0.18, h * 0.76)}q${at(w * 0.32, h * 0.14, w * 0.64, 0)}`, '#ffffff', w * 0.035, { opacity: 0.35 }) : '') +
        (p.on('gloss') && shine > 0 ? rect(w * 0.13, h * 0.07, w * 0.52, h * 0.15, h * 0.075, '#ffffff', { opacity: Math.min(1, 0.55 * shine) }) + disc(w * 0.8, h * 0.17, w * 0.045, '#ffffff', { opacity: Math.min(1, 0.55 * shine) }) : '')
      );
    },
    pad,
  },
};

// ---------------------------------------------------------------- Sliding Puzzle: a picture in a brass frame
export const slidingPuzzle: PartsDesign<'slidingPuzzle'> = {
  gameId: 'game_sliding_puzzle_001',
  key: 'slidingPuzzle',
  colors: {
    ground: { light: '#5d6f86', base: '#33425a', dark: '#141d2c' },
    ink: '#fff2d2',
    paper: '#8fa3bd',
    frame: { light: '#ffeab0', base: '#c99437', dark: '#7a5213' },
    tray: { light: '#2b211a', base: '#1a1310', dark: '#0c0806' },
    tile: { light: '#c4824a', base: '#93562a', dark: '#4a270e' },
    print: '#fff4dc',
    home: '#ffe08a',
    highlight: '#f0c15a',
  },
  accents: ['highlight'],
  boards: ['tile'],
  show: { ground: true, pattern: true, grain: true, gloss: true, screws: true },
  pattern: (p) => {
    let d = '';
    for (let y = 0; y < 1100; y += 110) for (let x = (y / 110) % 2 ? 55 : 0; x < 1100; x += 110) d += `M${x} ${y - 40}q26 40 0 80-26-40 0-80zM${x} ${y + 40}q14 14 26 8M${x} ${y + 40}q-14 14-26 8`;
    return stroke(d, p.c.paper.base, 2, { opacity: 0.2 });
  },
  parts: {
    frame: (p, w, h) => {
      const f = 8;
      const rx = p.r(14);
      const screws = p.on('screws') ? [-f / 2, w + f / 2].flatMap((x) => [-f / 2, h + f / 2].map((y) => disc(x, y, 2.6, p.c.frame.dark) + stroke(`M${at(x - 1.4, y - 1.4)}l2.8 2.8`, p.c.frame.light, 0.9))).join('') : '';
      return p.slab(-f, -f, w + f * 2, h + f * 2, rx, p.c.frame, { depth: 5, texture: 'brushed', strength: 0.4 }) + rect(0, 0, w, h, rx * 0.4, p.down(p.c.tray)) + screws;
    },
    // A wooden block for a puzzle of numbers; home: it is where it belongs.
    tile: (p, w, h, o) => {
      const rx = p.r(w * 0.1);
      const deep = w * 0.05;
      return rect(0, deep, w, h - deep, rx, p.c.tile.dark) + rect(0, 0, w, h - deep, rx, p.across({ ...p.c.tile, dark: mix(p.c.tile.base, p.c.tile.dark, 0.4) })) + p.grain('plank', 0, 0, w, h - deep, rx, p.c.tile, 0.9) + p.rim(0, 0, w, h - deep, rx, 0.5) + (o.home ? rect(w * 0.06, w * 0.06, w * 0.88, h * 0.88 - deep, rx * 0.7, 'none', { stroke: p.c.home.base, 'stroke-width': 1.8, opacity: 0.8 }) : '');
    },
    // The lit and shaded edges of a piece of the picture.
    edge: (p, w, h) => {
      const k = Math.min(1, 0.55 * p.look.shine);
      return stroke(`M2 ${at(h - 2)}V2H${at(w - 2)}`, '#ffffff', 3, { opacity: p.on('gloss') ? k : 0, 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter' }) + stroke(`M2 ${at(h - 1.5)}H${at(w - 1.5)}V2`, p.c.tray.dark, 3, { opacity: 0.45, 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter' });
    },
  },
};

// ---------------------------------------------------------------- Tangram: folded paper
export const tangram: PartsDesign<'tangram'> = {
  gameId: 'game_tangram_001',
  key: 'tangram',
  colors: {
    ground: { light: '#f7f1e6', base: '#eadfca', dark: '#c4b08a' },
    ink: '#33270f',
    fold: '#a8946a',
    mat: { light: '#fffcf4', base: '#f6eedd', dark: '#c2ad83' },
    outline: '#54431f',
    tray: { light: '#efe4cc', base: '#e2d3b2', dark: '#b39c6c' },
    piece1: '#e04e2f',
    piece2: '#1f8a83',
    piece3: '#eea21c',
    piece4: '#2f62b3',
    piece5: '#cf4f80',
    piece6: '#5d9c40',
    piece7: '#6a48b4',
    highlight: '#17716b',
  },
  accents: ['highlight'],
  boards: [],
  show: { ground: true, pattern: true, grain: true, gloss: true, folds: true },
  pattern: (p) => {
    let d = '';
    for (let v = -1000; v < 1000; v += 125) d += `M${v} 0L${v + 1000} 1000M${v + 1000} 0L${v} 1000`;
    return stroke(d, p.c.fold.base, 1.6, { opacity: 0.2 });
  },
  parts: {
    // top: where the tray starts, down the sheet.
    mat: (p, w, h, o) => {
      const top = Number(o.top);
      const rx = p.r(10);
      return p.slab(0, 0, w, h, rx, p.c.mat, { depth: 3, texture: 'paper', strength: 0.22, fill: p.face(p.c.mat), rim: 0.6 }) + rect(5, top, w - 10, h - top - 5, rx * 0.7, p.down({ light: p.c.tray.base, base: p.c.tray.light, dark: p.c.tray.light })) + stroke(`M${at(10, top + 1)}H${at(w - 10)}`, p.c.tray.dark, 1.6, { opacity: 0.6 }) + (p.on('folds') ? stroke(`M0 0L${at(top, top)}M${at(w, 0)}L${at(w - top, top)}M${at(w / 2)} 0V${at(top)}`, p.c.fold.base, 1, { opacity: 0.22 }) : '');
    },
  },
};

// ---------------------------------------------------------------- Memory Match: bright wax-print cards
export const memoryMatch: PartsDesign<'memoryMatch'> = {
  gameId: 'game_memory_001',
  key: 'memoryMatch',
  colors: {
    ground: { light: '#fff0d6', base: '#ffd79a', dark: '#eba247' },
    ink: '#4a2403',
    dots: '#f28c1c',
    card: { light: '#fffdf7', base: '#fff4df', dark: '#c79f63' },
    cloth: { light: '#1c8ea5', base: '#0f5c6e', dark: '#083640' },
    print1: '#f4a51c',
    print2: '#e8432e',
    found: '#2c9a52',
    missed: '#d13a26',
    highlight: '#0f5c6e',
  },
  accents: ['cloth', 'highlight'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, backPattern: true },
  pattern: (p) => {
    let [d, rays] = ['', ''];
    for (let y = 0; y < 1100; y += 130) for (let x = (y / 130) % 2 ? 65 : 0; x < 1100; x += 130) {
      d += `M${x} ${y}h0`;
      for (let k = 0; k < 8; k++) rays += `M${at(x + 24 * Math.cos((k * Math.PI) / 4), y + 24 * Math.sin((k * Math.PI) / 4))}L${at(x + 36 * Math.cos((k * Math.PI) / 4), y + 36 * Math.sin((k * Math.PI) / 4))}`;
    }
    return layer(stroke(d, p.c.dots.base, 26) + stroke(rays, p.c.dots.base, 6), { opacity: 0.16 });
  },
  parts: {
    back: (p, w, h) => {
      const rx = p.r(w * 0.16);
      const m = w * 0.065;
      const [bw, bh] = [w - m * 2, h - m * 2];
      let art = '';
      if (p.on('backPattern')) {
        const s = bw / 2;
        let [dots, ticks] = ['', ''];
        for (let y = bh / 2 - s * 2; y < bh + s; y += s) for (let x = bw / 2 - s * 2; x < bw + s; x += s) {
          dots += `M${at(x, y)}h0`;
          for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) ticks += `M${at(x + i * s * 0.5, y + j * s * 0.5)}l${at(-i * s * 0.16, -j * s * 0.16)}`;
        }
        art = layer(stroke(dots, p.c.print1.base, s * 0.74) + stroke(dots, p.c.cloth.base, s * 0.5) + stroke(dots, p.c.print2.base, s * 0.27) + stroke(ticks, p.c.print2.base, s * 0.09), { 'clip-path': p.defs.clipRect(0, 0, bw, bh - 2, rx * 0.7) });
      }
      return p.shadow(w * 0.52, h, w * 0.44, h * 0.07, 0.4) + rect(0, 4, w, h - 2, rx, p.c.cloth.dark) + rect(0, 0, w, h - 2, rx, p.c.card.light) + rect(m, m, bw, bh - 2, rx * 0.7, p.across(p.c.cloth)) + put(m, m, art) + p.rim(m, m, bw, bh - 2, rx * 0.7, 0.4);
    },
    face: (p, w, h, o) => {
      const rx = p.r(w * 0.16);
      const c = o.state === 'found' ? p.c.found.base : o.state === 'missed' ? p.c.missed.base : '';
      return p.shadow(w * 0.52, h, w * 0.44, h * 0.07, 0.35) + rect(0, 4, w, h - 2, rx, p.c.card.dark) + rect(0, 0, w, h - 2, rx, p.face(p.c.card)) + (c ? rect(w * 0.045, w * 0.045, w * 0.91, h - 2 - w * 0.09, rx * 0.8, c, { opacity: 0.14 }) + rect(w * 0.045, w * 0.045, w * 0.91, h - 2 - w * 0.09, rx * 0.8, 'none', { stroke: c, 'stroke-width': Math.max(2.5, w * 0.045) }) : '');
    },
  },
};

// ---------------------------------------------------------------- Quiz Master: centre stage
export const quizMaster: PartsDesign<'quizMaster'> = {
  gameId: 'game_quiz_001',
  key: 'quizMaster',
  colors: {
    ground: { light: '#7a1fd1', base: '#3a0a78', dark: '#12022c' },
    ink: '#ffffff',
    beam: '#ffffff',
    curtain: { light: '#d11f4f', base: '#a31640', dark: '#64082a' },
    frame: { light: '#ffe27a', base: '#f0b429', dark: '#9a6508' },
    screen: { light: '#350c6e', base: '#24064f', dark: '#160333' },
    bulb: { light: '#fffbd0', base: '#ffd24a', dark: '#e08a00' },
    answer: { light: '#6a46e6', base: '#4323b8', dark: '#1a0a5c' },
    print: '#ffffff',
    badge: '#ffd24a',
    badgePrint: '#2b1300',
    highlight: '#ffd24a',
  },
  accents: ['answer', 'highlight'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, bulbs: true, curtain: true },
  pattern: (p) => {
    let [swag, fold] = ['M0 0', ''];
    for (let k = 0; k < 8; k++) {
      swag += `V46q62.500 60 125 0`;
      fold += `M${k * 125 + 30} 0q6 40 26 66M${k * 125 + 95} 0q-6 40-26 66M${k * 125 + 62} 0v72`;
      swag += `V0M${(k + 1) * 125} 0`;
    }
    return shape('M250 0L60 1000H520z', p.c.beam.base, { opacity: 0.07 }) + shape('M750 0L480 1000H940z', p.c.beam.base, { opacity: 0.07 }) + oval(500, 1000, 480, 90, p.c.beam.base, { opacity: 0.08 }) + (p.on('curtain') ? shape(swag, p.down(p.c.curtain)) + stroke(fold, p.c.curtain.dark, 4, { opacity: 0.5 }) : '');
  },
  parts: {
    screen: (p, w, h) => {
      const f = 9;
      const rx = p.r(18);
      let bulbs = '';
      if (p.on('bulbs')) {
        const row = Math.max(4, Math.round(w / 26));
        for (let k = 0; k <= row; k++) for (const y of [f / 2, h - f / 2]) bulbs += disc(rx * 0.6 + ((w - rx * 1.2) * k) / row, y, 3, p.c.bulb.light);
        const col = Math.max(1, Math.round(h / 26));
        for (let k = 1; k < col; k++) for (const x of [f / 2, w - f / 2]) bulbs += disc(x, (h * k) / col, 3, p.c.bulb.light);
      }
      return p.slab(0, 0, w, h, rx, p.c.frame, { depth: 4 }) + rect(f, f, w - f * 2, h - f * 2, rx * 0.65, p.down(p.c.screen)) + (bulbs ? layer(bulbs, { stroke: p.c.bulb.dark, 'stroke-width': 1 }) : '');
    },
    answer: (p, w, h) => {
      const rx = p.r(Math.min(26, h / 2));
      const s = p.c.answer;
      return p.shadow(w / 2, h, w * 0.46, h * 0.08, 0.35) + rect(0, 5, w, h - 3, rx, s.dark) + rect(0, 0, w, h - 3, rx, p.face(s)) + p.rim(0, 0, w, h - 3, rx, 0.6, 1.6);
    },
  },
};
