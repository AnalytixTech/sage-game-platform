/**
 * Tangram: how to play, events, the status line, and the geometry the views share: the play
 * field (board and tray), snapping a dragged piece to the grid and to 45° turns, and hit tests.
 */
import {
  TANGRAM_BOARD,
  TANGRAM_GAME_ID,
  TANGRAM_KINDS,
  tangramCentre,
  TangramCoord,
  tangramInside,
  TangramKind,
  tangramPiecePolygon,
  tangramPolygon,
  TangramPiece,
  TangramPoint,
  TangramState,
} from '@sagegames/game-tangram';
import { useRef, useState } from 'react';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';

export const tangramGuide: GameGuide = {
  goal: 'Fill the dark outline with all seven pieces, with no gaps and no overlaps.',
  steps: [
    { title: 'The pieces', text: 'Two large triangles, a medium triangle, two small triangles, a square and a parallelogram. Together they always fill the shape exactly.' },
    { title: 'Moving pieces', text: 'Drag a piece from the tray onto the board. It snaps to the grid as you let go. Drag it back to the tray to put it away.' },
    { title: 'Turning and flipping', text: 'Tap a piece to pick it, then turn it in steps of 45° or flip it over with the buttons. On a keyboard, keys 1 to 7 pick a piece, the arrow keys move it, R and Q turn it, F flips it and Delete puts it back.' },
    { title: 'Tilted shapes', text: 'Hard shapes stand on a corner: every piece in them is turned by 45°. A turned piece snaps to a diagonal grid that lines up with the outline.' },
    { title: 'Help', text: 'Hint puts one piece where it belongs, moving any piece that is in the way. Each hint costs points. Give up shows one way to build the shape.' },
  ],
  switches: {
    'pieceHints=true': { title: 'Show piece hints', text: 'Faint lines inside the outline show where every piece goes.' },
    'pieceHints=false': { title: 'Outline only', text: 'Only the outer outline is shown: work out where the pieces go yourself.' },
  },
};

/** The game's own words; a language pack can replace any of them (labels.gameText). */
export const tangramText = {
  start: 'Shape: {name}. Drag all seven pieces from the tray to fill it.',
  picked: 'Drag the piece onto the shape, or turn and flip it.',
  placedCount: '{n} of 7 pieces placed.',
  allPlaced: 'All pieces are down, but the shape is not filled exactly yet.',
  solved: '{name}: built!',
  gaveUp: 'Here is one way to build {name}.',
  turnLeft: 'Turn left',
  turnRight: 'Turn right',
  flip: 'Flip',
  toTray: 'Back to tray',
  giveUp: 'Give up',
  shape: 'Shape',
  board: 'Tangram board: {name}',
  tray: 'Piece tray',
  keysHint: '1–7 pick · arrows move · R / Q turn · F flip · Delete back to tray · H hint',
  large: 'Large triangle',
  medium: 'Medium triangle',
  square: 'Square',
  parallelogram: 'Parallelogram',
  small: 'Small triangle',
  inTray: '{piece}, in the tray',
  onBoard: '{piece}, on the board',
  inPlace: '{piece}, in place',
};

export type TangramText = typeof tangramText;

export const tangramWords = (labels: Pick<SageLabels, 'gameText'>) => gameText(labels, TANGRAM_GAME_ID, tangramText);

/** Our colours for the seven pieces, in state order. */
export const TANGRAM_PIECE_COLORS: readonly string[] = ['#e4572e', '#2e86de', '#3bb273', '#f2c14e', '#8e5bd6', '#ef7b45', '#17a2a2'];

/** How a piece lies: its turn (0–7, 45° each) and whether it is flipped. */
export interface TangramPose {
  rot: number;
  flip: boolean;
}

export type TangramPlacement = { x: TangramCoord; y: TangramCoord; rot: number; flip: boolean };

/** The play field in board units: the board on top, the tray in a strip below it. */
export const TANGRAM_FIELD = { width: TANGRAM_BOARD.width, height: 10.2, trayTop: 8.35, trayHeight: 1.7 } as const;

const TRAY_SCALE = 0.75;
const TRAY_GAP = 0.25;
const SLOT_UNITS: Record<TangramKind, number> = { large: 2, medium: 2, square: 1, parallelogram: 2, small: 1 };

/** Each tray slot's box (centre, width and height) in field units. */
export const TANGRAM_TRAY: ReadonlyArray<{ cx: number; cy: number; w: number; h: number }> = (() => {
  const widths = TANGRAM_KINDS.map((k) => SLOT_UNITS[k] * TRAY_SCALE);
  const total = widths.reduce((a, b) => a + b, 0) + TRAY_GAP * (widths.length - 1);
  let x = (TANGRAM_FIELD.width - total) / 2;
  const cy = TANGRAM_FIELD.trayTop + TANGRAM_FIELD.trayHeight / 2;
  return widths.map((w) => {
    const slot = { cx: x + w / 2, cy, w, h: 2 * TRAY_SCALE };
    x += w + TRAY_GAP;
    return slot;
  });
})();

const span = (pts: readonly TangramPoint[], axis: 0 | 1) => {
  const vals = pts.map((p) => p[axis]);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  return { size: hi - lo, mid: (hi + lo) / 2 };
};

/** A piece's corners relative to its centre, in a pose. */
export function tangramShapeAround(kind: TangramKind, pose: TangramPose): TangramPoint[] {
  const poly = tangramPolygon(kind, pose.rot, pose.flip, [0, 0], [0, 0]);
  const [cx, cy] = tangramCentre(poly);
  return poly.map(([x, y]) => [x - cx, y - cy] as const);
}

/** A piece waiting in the tray, drawn in its pose and shrunk to fit its slot (field units). */
export function tangramTrayPolygon(index: number, kind: TangramKind, pose: TangramPose): TangramPoint[] {
  const slot = TANGRAM_TRAY[index];
  const shape = tangramShapeAround(kind, pose);
  const sx = span(shape, 0);
  const sy = span(shape, 1);
  const s = Math.min(TRAY_SCALE, slot.w / sx.size, slot.h / sy.size);
  return shape.map(([x, y]) => [slot.cx + (x - sx.mid) * s, slot.cy + (y - sy.mid) * s] as const);
}

/** Where every piece is drawn: on the board where placed, else in its tray slot (in its pose there). */
export function tangramPiecePolygons(state: Pick<TangramState, 'pieces'>, poses: ReadonlyArray<TangramPose | undefined> = []): TangramPoint[][] {
  return state.pieces.map((p, i) => (p.placed ? tangramPiecePolygon(p) : tangramTrayPolygon(i, p.kind, poses[i] ?? { rot: p.rot, flip: p.flip })));
}

const onBoard = (poly: readonly TangramPoint[]) => poly.every(([x, y]) => x >= -1e-9 && y >= -1e-9 && x <= TANGRAM_BOARD.width + 1e-9 && y <= TANGRAM_BOARD.height + 1e-9);
const DIAG = Math.SQRT2 / 2;

/**
 * The nearest place on the grid for a piece whose centre should be at (cx, cy). Square-turned
 * pieces snap to whole units; diagonal ones to a 45° grid that runs through the shape's origin,
 * so they line up with tilted outlines. Null when the piece cannot lie on the board near there.
 */
export function tangramSnap(kind: TangramKind, pose: TangramPose, cx: number, cy: number, origin: readonly [number, number]): TangramPlacement | null {
  const at0 = tangramCentre(tangramPolygon(kind, pose.rot, pose.flip, [0, 0], [0, 0]));
  // Aim inside the board, so a piece pushed past an edge stops at it.
  const fx = Math.min(TANGRAM_BOARD.width - 0.5, Math.max(0.5, cx)) - at0[0];
  const fy = Math.min(TANGRAM_BOARD.height - 0.5, Math.max(0.5, cy)) - at0[1];
  const options: { d: number; x: TangramCoord; y: TangramCoord }[] = [];
  if (pose.rot % 2 === 0) {
    const i0 = Math.round(fx);
    const j0 = Math.round(fy);
    for (let i = i0 - 4; i <= i0 + 4; i++) for (let j = j0 - 4; j <= j0 + 4; j++) options.push({ d: (i - fx) ** 2 + (j - fy) ** 2, x: [2 * i, 0], y: [2 * j, 0] });
  } else {
    const m0 = Math.round((fx - origin[0]) / DIAG);
    const n0 = Math.round((fy - origin[1]) / DIAG);
    for (let m = m0 - 6; m <= m0 + 6; m++)
      for (let n = n0 - 6; n <= n0 + 6; n++) {
        if ((m - n) % 2 !== 0) continue;
        const px = origin[0] + m * DIAG;
        const py = origin[1] + n * DIAG;
        options.push({ d: (px - fx) ** 2 + (py - fy) ** 2, x: [2 * origin[0], 2 * m], y: [2 * origin[1], 2 * n] });
      }
  }
  options.sort((a, b) => a.d - b.d);
  for (const o of options) if (onBoard(tangramPolygon(kind, pose.rot, pose.flip, o.x, o.y))) return { x: o.x, y: o.y, rot: pose.rot, flip: pose.flip };
  return null;
}

/** The centre of a piece on the board. */
export const tangramPieceCentre = (p: Pick<TangramPiece, 'kind' | 'rot' | 'flip' | 'x' | 'y'>) => tangramCentre(tangramPiecePolygon(p));

/** A placed piece turned by 45° (by = 1 clockwise, -1 the other way) about its centre, snapped. */
export function tangramTurned(p: TangramPiece, by: 1 | -1, origin: readonly [number, number]): TangramPlacement | null {
  const [cx, cy] = tangramPieceCentre(p);
  return tangramSnap(p.kind, { rot: (p.rot + by + 8) % 8, flip: p.flip }, cx, cy, origin);
}

/** A placed piece flipped over about its centre, snapped. */
export function tangramFlipped(p: TangramPiece, origin: readonly [number, number]): TangramPlacement | null {
  const [cx, cy] = tangramPieceCentre(p);
  return tangramSnap(p.kind, { rot: p.rot, flip: !p.flip }, cx, cy, origin);
}

const samePlace = (a: TangramPlacement, p: TangramPiece) => a.x[0] === p.x[0] && a.x[1] === p.x[1] && a.y[0] === p.y[0] && a.y[1] === p.y[1];

/** A placed piece nudged one grid step (dx, dy are -1, 0 or 1), or null if it cannot go there. */
export function tangramNudged(p: TangramPiece, dx: number, dy: number, origin: readonly [number, number]): TangramPlacement | null {
  const [cx, cy] = tangramPieceCentre(p);
  for (const step of [1, 1.5, 2]) {
    const out = tangramSnap(p.kind, { rot: p.rot, flip: p.flip }, cx + dx * step, cy + dy * step, origin);
    if (out && !samePlace(out, p)) return out;
  }
  return null;
}

/** The piece under a field point: the topmost board piece (last in `order`), else a tray slot. -1 for none. */
export function tangramPieceAt(state: Pick<TangramState, 'pieces'>, x: number, y: number, order: readonly number[] = [0, 1, 2, 3, 4, 5, 6]): number {
  for (let k = order.length - 1; k >= 0; k--) {
    const i = order[k];
    const p = state.pieces[i];
    if (p.placed && tangramInside(x, y, tangramPiecePolygon(p))) return i;
  }
  if (y < TANGRAM_FIELD.trayTop) return -1;
  return TANGRAM_TRAY.findIndex((s, i) => !state.pieces[i].placed && Math.abs(x - s.cx) <= s.w / 2 + TRAY_GAP / 2 && Math.abs(y - s.cy) <= TANGRAM_FIELD.trayHeight / 2);
}

/** True when a field point is over the tray (a piece dropped there goes back). */
export const tangramOverTray = (y: number) => y > TANGRAM_FIELD.trayTop - 0.15;

/** Each piece's spot, when piece hints are on or the game is over; empty otherwise. */
export function tangramHintPolygons(state: Pick<TangramState, 'solution' | 'pieceHints' | 'completed' | 'gaveUp'>): TangramPoint[][] {
  if (!state.pieceHints && !state.completed && !state.gaveUp) return [];
  return state.solution.map(tangramPiecePolygon);
}

/** SVG path data for loops of points (closed; fill with the even-odd rule). */
export const tangramPath = (loops: ReadonlyArray<readonly TangramPoint[]>, scale = 1) =>
  loops.map((loop) => 'M' + loop.map(([x, y]) => `${+(x * scale).toFixed(3)} ${+(y * scale).toFixed(3)}`).join('L') + 'Z').join('');

/** A piece's name for screen readers. */
export function tangramPieceName(state: Pick<TangramState, 'pieces'>, index: number, inPlace: readonly boolean[], words: TangramText, locale = 'en'): string {
  const p = state.pieces[index];
  return fmt(locale, p.placed ? (inPlace[index] ? words.inPlace : words.onBoard) : words.inTray, { piece: words[p.kind] });
}

const changed = (a: TangramPiece, b: TangramPiece) => a.placed !== b.placed || a.rot !== b.rot || a.flip !== b.flip || a.x[0] !== b.x[0] || a.x[1] !== b.x[1] || a.y[0] !== b.y[0] || a.y[1] !== b.y[1];

/** Placing a piece, a hint (with the piece it placed), and the finish. */
export const tangramEvents: EventDetector<TangramState> = (prev, next) => {
  const events: GameEvent[] = [];
  const moved = next.pieces.findIndex((p, i) => p.placed && changed(prev.pieces[i], p));
  if (next.hintsUsed > prev.hintsUsed) events.push({ kind: 'hint', cell: moved });
  else if (next.moves > prev.moves && moved >= 0) events.push({ kind: 'placed', cell: moved });
  if (next.completed && !prev.completed) events.push({ kind: 'solved' }, { kind: 'scored', points: next.score }, { kind: 'complete' });
  else if (next.gaveUp && !prev.gaveUp) events.push({ kind: 'complete' });
  return events;
};

/** The line under the board; `picked` is true while a piece is picked. */
export function tangramStatus(state: TangramState, picked: boolean, labels: Pick<SageLabels, 'gameText' | 'locale'>): string {
  const words = tangramWords(labels);
  const name = state.targetName;
  if (state.completed) return fmt(labels, words.solved, { name });
  if (state.gaveUp) return fmt(labels, words.gaveUp, { name });
  if (picked) return words.picked;
  const placed = state.pieces.filter((p) => p.placed).length;
  if (placed === 0) return fmt(labels, words.start, { name });
  if (placed === TANGRAM_KINDS.length) return words.allPlaced;
  return fmt(labels, words.placedCount, { n: placed });
}

/** A piece being dragged: its pose, where it was grabbed (relative to its centre) and where the pointer is. */
export interface TangramDrag {
  piece: number;
  pose: TangramPose;
  gx: number;
  gy: number;
  x: number;
  y: number;
  sx: number;
  sy: number;
  moved: boolean;
}

/**
 * What letting go of a dragged piece does: PLACE it on the snapped spot, LIFT it back to the tray
 * when dropped there, nothing for a tap or a tray piece dropped back on the tray, and 'bad' when
 * it cannot lie on the board there.
 */
export function tangramDrop(
  state: Pick<TangramState, 'pieces' | 'origin'>,
  d: TangramDrag
): { type: 'PLACE'; payload: TangramPlacement & { piece: number } } | { type: 'LIFT'; payload: { piece: number } } | 'bad' | null {
  if (!d.moved) return null;
  if (tangramOverTray(d.y)) return state.pieces[d.piece].placed ? { type: 'LIFT', payload: { piece: d.piece } } : null;
  const at = tangramSnap(state.pieces[d.piece].kind, d.pose, d.x - d.gx, d.y - d.gy, state.origin);
  return at ? { type: 'PLACE', payload: { piece: d.piece, ...at } } : 'bad';
}

/** A press that moves less than this (in units) is a tap, which only picks the piece. */
const TAP = 0.15;
const ORDER = [0, 1, 2, 3, 4, 5, 6];

/**
 * Picking, dragging, turning and flipping pieces, shared by the web and React Native views. The
 * views turn pointer positions into field units and call `down`, `move` and `up`; the hook works
 * out the snapped spot and dispatches PLACE or LIFT. Tray pieces keep a pose of their own until
 * they are put down. `bump` counts moves that could not be made (for a shake).
 */
export function useTangramPlay(state: TangramState, dispatch: (type: string, payload: unknown) => void, off: boolean) {
  const [selected, setSelected] = useState<number | null>(null);
  const [drag, setDrag] = useState<TangramDrag | null>(null);
  const [poses, setPoses] = useState<(TangramPose | undefined)[]>([]);
  const [order, setOrder] = useState<number[]>(ORDER);
  const [bump, setBump] = useState(0);
  const pick = off ? null : selected;
  const dragRef = useRef(drag);
  dragRef.current = drag;

  const poseOf = (i: number): TangramPose => {
    const p = state.pieces[i];
    return p.placed ? { rot: p.rot, flip: p.flip } : (poses[i] ?? { rot: p.rot, flip: p.flip });
  };
  const toTop = (i: number) => setOrder((o) => [...o.filter((k) => k !== i), i]);
  const place = (i: number, at: TangramPlacement | null) => {
    if (!at) return setBump((b) => b + 1);
    toTop(i);
    dispatch('PLACE', { piece: i, x: at.x, y: at.y, rot: at.rot, flip: at.flip });
  };
  const setPose = (i: number, pose: TangramPose) => setPoses((ps) => Object.assign(ps.slice(), { [i]: pose }));
  const snapOf = (d: TangramDrag) => (tangramOverTray(d.y) ? null : tangramSnap(state.pieces[d.piece].kind, d.pose, d.x - d.gx, d.y - d.gy, state.origin));
  const putDown = (i: number) => place(i, tangramSnap(state.pieces[i].kind, poseOf(i), TANGRAM_BOARD.width / 2, TANGRAM_BOARD.height / 2, state.origin));

  const actions = {
    select: (i: number | null) => setSelected(i),
    turn(by: 1 | -1) {
      if (pick === null) return;
      const p = state.pieces[pick];
      if (p.placed) place(pick, tangramTurned(p, by, state.origin));
      else setPose(pick, { ...poseOf(pick), rot: (poseOf(pick).rot + by + 8) % 8 });
    },
    flip() {
      if (pick === null) return;
      const p = state.pieces[pick];
      if (p.placed) place(pick, tangramFlipped(p, state.origin));
      else setPose(pick, { ...poseOf(pick), flip: !poseOf(pick).flip });
    },
    toTray() {
      if (pick !== null && state.pieces[pick].placed) dispatch('LIFT', { piece: pick });
    },
    /** Arrow keys: nudge a board piece one step, or bring a tray piece onto the board. */
    nudge(dx: number, dy: number) {
      if (pick === null) return;
      const p = state.pieces[pick];
      if (p.placed) place(pick, tangramNudged(p, dx, dy, state.origin));
      else putDown(pick);
    },
    putDown() {
      if (pick !== null && !state.pieces[pick].placed) putDown(pick);
    },
    /** Pointer down at a field point: picks the piece there and starts dragging it. */
    down(x: number, y: number): boolean {
      if (off) return false;
      const i = tangramPieceAt(state, x, y, order);
      setSelected(i < 0 ? null : i);
      if (i < 0) return false;
      const p = state.pieces[i];
      // A board piece keeps its grab point; a tray piece comes up centred under the finger.
      const [cx, cy] = p.placed ? tangramPieceCentre(p) : [x, y];
      setDrag({ piece: i, pose: poseOf(i), gx: x - cx, gy: y - cy, x, y, sx: x, sy: y, moved: false });
      toTop(i);
      return true;
    },
    move(x: number, y: number) {
      const d = dragRef.current;
      if (d) setDrag({ ...d, x, y, moved: d.moved || Math.hypot(x - d.sx, y - d.sy) > TAP });
    },
    up() {
      const d = dragRef.current;
      setDrag(null);
      if (!d || off) return;
      const drop = tangramDrop(state, d);
      if (drop === 'bad') setBump((b) => b + 1);
      else if (drop) {
        if (drop.type === 'PLACE') toTop(d.piece);
        dispatch(drop.type, drop.payload);
      }
    },
    cancel: () => setDrag(null),
  };

  const dragging = drag?.moved ? drag : null;
  return {
    pick,
    order,
    bump,
    poses,
    /** The piece following the pointer (centred where it is drawn), once it has moved. */
    dragging,
    /** Where the dragged piece would land, or null. */
    ghost: dragging ? snapOf(dragging) : null,
    /** The dragged piece's corners where it is drawn under the pointer. */
    dragPolygon: dragging ? tangramShapeAround(state.pieces[dragging.piece].kind, dragging.pose).map(([x, y]) => [x + dragging.x - dragging.gx, y + dragging.y - dragging.gy] as const) : null,
    ...actions,
  };
}

/** Keyboard keys for the views: returns true when the key was used. */
export function tangramKey(play: ReturnType<typeof useTangramPlay>, key: string, shift: boolean, hint: () => void): boolean {
  const k = key.toLowerCase();
  const dirs: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
  if (/^[1-7]$/.test(k)) play.select(Number(k) - 1);
  else if (k === 'h') hint();
  else if (k === 'escape') play.select(null);
  else if (play.pick === null) return false;
  else if (k === 'r' || k === 'e') play.turn(shift ? -1 : 1);
  else if (k === 'q') play.turn(-1);
  else if (k === 'f') play.flip();
  else if (k === 'delete' || k === 'backspace') play.toTray();
  else if (dirs[k]) play.nudge(dirs[k][0], dirs[k][1]);
  else if (k === 'enter' || k === ' ') play.putDown();
  else return false;
  return true;
}

/** The half of a piece that catches the light, as if it had been folded once and opened again. */
export function tangramFold(poly: readonly TangramPoint[]): TangramPoint[] {
  const [a, b, c] = poly;
  return poly.length === 3 ? [a, b, [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2]] : [a, b, c];
}
