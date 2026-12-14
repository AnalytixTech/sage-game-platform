/**
 * Picking moves on boards of points joined by lines (Tsoro Yematatu, Dara, Morabaraba, Fanorona).
 * A move is the list of points tapped to make it: [to] to place a piece, [from, to] to move one,
 * with an extra point where a move then takes a piece. The hook matches taps against the legal
 * moves, so each game only has to list them. Shared by the web and React Native views.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** Ignore taps briefly after each move, so a double tap can't play a second move by accident. */
export const POINT_INPUT_LOCK_MS = 450;

const startsWith = (path: readonly number[], prefix: readonly number[]) => prefix.every((p, i) => path[i] === p);

/** The point nearest to `from` in the direction of (dx, dy), for arrow keys on irregular boards. */
export function nearestPoint(layout: ReadonlyArray<readonly [number, number]>, from: number, dx: number, dy: number): number {
  const [x0, y0] = layout[from];
  let best = from;
  let bestScore = Infinity;
  layout.forEach(([x, y], i) => {
    if (i === from) return;
    const ax = x - x0;
    const ay = y - y0;
    const along = ax * dx + ay * dy;
    if (along <= 1e-6) return;
    const across = Math.abs(ax * dy - ay * dx);
    const score = along + across * 2;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

export interface PointPickModel {
  /** Points tapped so far for the move being made. */
  path: readonly number[];
  /** Points that start a move now (before anything is tapped). */
  sources: ReadonlySet<number>;
  /** Points that can be tapped next. */
  targets: ReadonlySet<number>;
  /** Point under the keyboard cursor. */
  cursor: number;
  tap: (point: number) => void;
  /** Drop the move being made. */
  cancel: () => void;
  /** Handle a key; returns true when it was used (so the view can preventDefault). */
  onKey: (key: string) => boolean;
  /** True briefly after each move while the reply is shown. */
  locked: boolean;
}

/**
 * @param moves every legal move as a tap path (empty when it isn't your turn)
 * @param play called with a whole move
 * @param turnKey changes whenever a move has been played (the move count), to start afresh
 */
export function usePointPick(
  moves: readonly (readonly number[])[],
  play: (path: number[]) => void,
  turnKey: number,
  layout: ReadonlyArray<readonly [number, number]>,
  disabled = false
): PointPickModel {
  const [path, setPath] = useState<number[]>([]);
  const [cursor, setCursor] = useState(() => moves[0]?.[0] ?? 0);

  // Lock input briefly whenever a move has been played, and start the next move afresh.
  const [locked, setLocked] = useState(false);
  const lockedUntil = useRef(0);
  const seen = useRef(turnKey);
  useEffect(() => {
    if (turnKey === seen.current) return;
    seen.current = turnKey;
    lockedUntil.current = Date.now() + POINT_INPUT_LOCK_MS;
    setLocked(true);
    setPath([]);
    const t = setTimeout(() => setLocked(false), POINT_INPUT_LOCK_MS);
    return () => clearTimeout(t);
  }, [turnKey]);

  const live = disabled ? [] : moves;
  const open = useMemo(() => live.filter((m) => startsWith(m, path)), [live, path]);
  const sources = useMemo(() => new Set(live.map((m) => m[0])), [live]);
  const targets = useMemo(() => new Set(open.map((m) => m[path.length]).filter((p): p is number => p !== undefined)), [open, path]);

  // With only one piece able to move, pick it up straight away.
  useEffect(() => {
    if (path.length === 0 && sources.size === 1 && live.length > 0 && live.every((m) => m.length > 1)) setPath([[...sources][0]]);
  }, [sources, live, path.length]);

  // Keep the keyboard cursor on something you can play: after a move its point is often empty.
  useEffect(() => {
    if (path.length === 0 && sources.size > 0) setCursor((c) => (sources.has(c) ? c : [...sources][0]));
  }, [sources, path.length]);

  const latest = useRef({ live, path, sources });
  latest.current = { live, path, sources };

  const commit = useCallback(
    (m: readonly number[]) => {
      lockedUntil.current = Date.now() + POINT_INPUT_LOCK_MS;
      setPath([]);
      play(m.slice());
    },
    [play]
  );

  const tap = useCallback(
    (point: number) => {
      const { live: all, path: sel, sources: from } = latest.current;
      if (!all.length || Date.now() < lockedUntil.current) return;
      setCursor(point);
      const k = sel.length;
      const viaNext = all.filter((m) => startsWith(m, sel) && m[k] === point);
      if (viaNext.length) {
        const next = [...sel, point];
        const done = viaNext.find((m) => m.length === next.length);
        if (done) commit(done);
        else if (viaNext.length === 1) commit(viaNext[0]);
        else setPath(next);
        return;
      }
      // Tapping the picked piece again puts it down; tapping another piece picks that one instead.
      if (k === 1 && point === sel[0]) {
        if (from.size > 1) setPath([]);
        return;
      }
      if (k >= 1 && from.has(point)) setPath(all.some((m) => m[0] === point && m.length === 1) ? [] : [point]);
    },
    [commit]
  );

  const cancel = useCallback(() => {
    // With one piece able to move it stays picked up; only the rest of the move is dropped.
    if (latest.current.sources.size === 1) setPath((p) => (p.length > 1 ? [p[0]] : p));
    else setPath([]);
  }, []);

  const cursorRef = useRef(cursor);
  cursorRef.current = cursor;
  const onKey = useCallback(
    (key: string) => {
      if (!latest.current.live.length) return false;
      const dir: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      if (dir[key]) {
        setCursor(nearestPoint(layout, cursorRef.current, dir[key][0], dir[key][1]));
        return true;
      }
      if (key === 'Enter' || key === ' ') {
        tap(cursorRef.current);
        return true;
      }
      if (key === 'Escape') {
        cancel();
        return true;
      }
      return false;
    },
    [layout, tap, cancel]
  );

  return { path, sources, targets, cursor, tap, cancel, onKey, locked };
}

/**
 * How big to draw each point's tap target on a board `width` by `height` px: most of the gap
 * between the two closest points, and never under 36 px or over 64 px.
 */
export function pointSize(layout: ReadonlyArray<readonly [number, number]>, width: number, height: number): number {
  // The points sit inside a margin of about half a target, so measure on the inner area.
  const w = Math.max(1, width - 48);
  const h = Math.max(1, height - 48);
  let closest = Infinity;
  for (let i = 0; i < layout.length; i++)
    for (let j = i + 1; j < layout.length; j++) closest = Math.min(closest, Math.hypot((layout[i][0] - layout[j][0]) * w, (layout[i][1] - layout[j][1]) * h));
  return Math.max(36, Math.min(64, Math.round(closest * 0.8)));
}
