/** Things several games have: dice and pawns. */
import { mix, Shades } from '@sagegames/react-headless';
import { at, Brush, disc, oval, rect, shape, words } from '../brush';
import type { DrawPart } from '../parts';

const PIPS: Record<number, ReadonlyArray<readonly [number, number]>> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

/** Where the pips of a number go, in a square `reach` from its centre. */
export const pips = (n: number, cx: number, cy: number, reach: number, r: number, color: string): string => (PIPS[n] ?? []).map(([x, y]) => disc(cx + x * reach, cy + y * reach, r, color)).join('');

/** A die: `n` is the number showing, 0 for one not thrown yet. Takes the colours `die` and `pip`. */
export const die: DrawPart = (p, w, h, o) => {
  const s = p.c.die;
  const rx = p.r(w * 0.22);
  const deep = w * 0.09;
  return (
    p.shadow(w * 0.56, h * 0.96 + deep * 0.5, w * 0.5, h * 0.17, 0.6) +
    rect(0, deep, w, h, rx, s.dark) +
    rect(0, 0, w, h, rx, p.face(s)) +
    p.rim(0, 0, w, h, rx, 0.9) +
    (PIPS[Number(o.n)] ?? []).map(([x, y]) => disc(w / 2 + x * w * 0.26, h / 2 + y * h * 0.26 + w * 0.012, w * 0.092, mix(s.base, '#ffffff', 0.5)) + disc(w / 2 + x * w * 0.26, h / 2 + y * h * 0.26, w * 0.088, p.hollow(p.c.pip))).join('')
  );
};

/** A turned pawn that stands in a square, its head above it. */
export const pawn = (p: Brush, w: number, h: number, s: Shades, mark = ''): string =>
  p.shadow(w * 0.62, h * 0.88, w * 0.52, h * 0.22, 0.65) +
  oval(w / 2, h * 0.84, w * 0.5, h * 0.21, mix(s.dark, '#000000', 0.2)) +
  oval(w / 2, h * 0.78, w * 0.5, h * 0.2, p.ball(s)) +
  shape(`M${at(w * 0.06, h * 0.78)}Q${at(w * 0.36, h * 0.52, w * 0.35, h * 0.1)}L${at(w * 0.65, h * 0.1)}Q${at(w * 0.64, h * 0.52, w * 0.94, h * 0.78)}Q${at(w / 2, h * 0.98, w * 0.06, h * 0.78)}z`, p.fade([[0, s.light], [0.45, s.base], [1, s.dark]], { x2: 1, y2: 0.3 })) +
  oval(w / 2, h * 0.14, w * 0.27, h * 0.08, s.dark) +
  disc(w / 2, -h * 0.08, w * 0.31, p.ball(s)) +
  p.glint(w * 0.4, -h * 0.2, w * 0.1, h * 0.06, 0.9) +
  (mark ? words(w / 2, h * 0.76, mark, w * 0.42, '#ffffff', { stroke: s.dark, 'stroke-width': w * 0.08, 'paint-order': 'stroke' }) : '');
