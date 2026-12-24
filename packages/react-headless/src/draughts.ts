/**
 * Draughts: event detection and the interaction hook shared by the web and React Native views.
 * Kept in its own file so the other games' controllers stay untouched.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { draughtsPlayerMoves, DraughtsMove, DraughtsPlayed, DraughtsState } from '@sagegames/game-draughts';
import type { EventDetector, GameEvent } from './events';
import type { SageLabels } from './labels';

type Dispatch = (type: string, payload?: unknown) => void;

/** Pieces taken by each side since the previous state, a man crowned, and the end of the game. */
export const draughtsEvents: EventDetector<DraughtsState> = (prev, next) => {
  // Captures count too: a move played back step by step takes pieces before it lands.
  if (next.plies === prev.plies && next.over === prev.over && next.captured[0] === prev.captured[0] && next.captured[1] === prev.captured[1]) return [];
  const events: GameEvent[] = [];
  const gained = next.captured[0] - prev.captured[0];
  const lost = next.captured[1] - prev.captured[1];
  if (gained > 0) events.push({ kind: 'piecesCaptured', pieces: gained });
  if (lost > 0) events.push({ kind: 'piecesLost', pieces: lost });
  const fresh = next.lastMoves.slice(Math.max(0, next.lastMoves.length - (next.plies - prev.plies)));
  if (fresh.some((m) => m.by === 'you' && m.crowned)) events.push({ kind: 'crowned' });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** Ignore taps briefly after each move, so a double tap can't play a second move by accident. */
export const DRAUGHTS_INPUT_LOCK_MS = 450;

const FILES = 'abcdefghij';
/** A square's name, with files a.. from the left and ranks 1.. from the player's side: "c3". */
export const draughtsSquareName = (size: number, sq: number) => `${FILES[sq % size]}${size - Math.floor(sq / size)}`;

export interface DraughtsBoardModel {
  /** Squares of the player's pieces that can move now. */
  movable: ReadonlySet<number>;
  /** True when the player has to capture. */
  mustCapture: boolean;
  /** The selected piece, and the landing squares tapped so far in a multi-jump. */
  selected: number | null;
  path: readonly number[];
  /** Where the selected piece can land next. */
  targets: ReadonlySet<number>;
  /** Pieces already jumped in the part of the move tapped so far. */
  jumped: ReadonlySet<number>;
  lastYou: DraughtsPlayed | null;
  lastCpu: DraughtsPlayed | null;
  /** Square under the keyboard cursor. */
  cursor: number;
  /** Tap or click a square. */
  tap: (sq: number) => void;
  /** Drop the selection. */
  cancel: () => void;
  /** Handle a key; returns true when it was used (so the view can preventDefault). */
  onKey: (key: string) => boolean;
  /** True briefly after each move while the computer's reply is shown. */
  locked: boolean;
}

const startsWith = (path: number[], prefix: readonly number[]) => prefix.every((sq, i) => path[i] === sq);

export function useDraughts(state: DraughtsState, dispatch: Dispatch, options: { paused?: boolean; ended?: boolean } = {}): DraughtsBoardModel {
  const disabled = !!options.paused || !!options.ended || state.over;
  const moves = useMemo(() => (disabled ? [] : draughtsPlayerMoves(state)), [state, disabled]);
  const movable = useMemo(() => new Set(moves.map((m) => m.from)), [moves]);
  const mustCapture = moves.length > 0 && moves.every((m) => m.captured.length > 0);

  const last = state.lastMoves;
  const lastCpu = last.length && last[last.length - 1].by === 'cpu' ? last[last.length - 1] : null;
  const youEntry = lastCpu ? last[last.length - 2] : last[last.length - 1];
  const lastYou = youEntry && youEntry.by === 'you' ? youEntry : null;

  const [selection, setSelection] = useState<{ from: number; path: number[] } | null>(null);
  const [cursor, setCursor] = useState(() => moves[0]?.from ?? 0);

  // Lock input briefly whenever the board changes because of a move, and start the next move afresh.
  const [locked, setLocked] = useState(false);
  const lockedUntil = useRef(0);
  const seenPlies = useRef(state.plies);
  useEffect(() => {
    if (state.plies === seenPlies.current) return;
    seenPlies.current = state.plies;
    lockedUntil.current = Date.now() + DRAUGHTS_INPUT_LOCK_MS;
    setLocked(true);
    setSelection(null);
    const t = setTimeout(() => setLocked(false), DRAUGHTS_INPUT_LOCK_MS);
    return () => clearTimeout(t);
  }, [state.plies]);

  // With only one piece able to move, pick it up straight away.
  useEffect(() => {
    if (movable.size === 1 && !selection) {
      const only = [...movable][0];
      setSelection({ from: only, path: [] });
      setCursor(only);
    }
  }, [movable, selection]);

  const candidates = useMemo(
    () => (selection ? moves.filter((m) => m.from === selection.from && startsWith(m.path, selection.path)) : []),
    [moves, selection]
  );
  const targets = useMemo(() => new Set(selection ? candidates.map((m) => m.path[selection.path.length]).filter((sq) => sq !== undefined) : []), [candidates, selection]);
  const jumped = useMemo(() => {
    if (!selection || !selection.path.length || !candidates.length) return new Set<number>();
    return new Set(candidates[0].captured.slice(0, selection.path.length));
  }, [candidates, selection]);

  const latest = useRef({ moves, movable, selection, disabled });
  latest.current = { moves, movable, selection, disabled };

  const play = useCallback(
    (m: DraughtsMove) => {
      lockedUntil.current = Date.now() + DRAUGHTS_INPUT_LOCK_MS;
      setSelection(null);
      dispatch('MOVE', { from: m.from, path: m.path });
    },
    [dispatch]
  );

  const tap = useCallback(
    (sq: number) => {
      const { moves: all, movable: can, selection: sel, disabled: off } = latest.current;
      if (off || Date.now() < lockedUntil.current) return;
      setCursor(sq);
      if (!sel || (sel.path.length === 0 && can.has(sq) && sq !== sel.from)) {
        if (can.has(sq)) setSelection({ from: sq, path: [] });
        return;
      }
      if (sq === sel.from && sel.path.length === 0) {
        // Tapping the selected piece again puts it down (unless it is the only one that can move).
        if (can.size > 1) setSelection(null);
        return;
      }
      const open = all.filter((m) => m.from === sel.from && startsWith(m.path, sel.path));
      const k = sel.path.length;
      const viaNext = open.filter((m) => m.path[k] === sq);
      if (viaNext.length) {
        const next = [...sel.path, sq];
        const done = viaNext.find((m) => m.path.length === next.length);
        // A move that is now the only way on plays at once: no need to tap every jump.
        if (done) play(done);
        else if (viaNext.length === 1) play(viaNext[0]);
        else setSelection({ from: sel.from, path: next });
        return;
      }
      // Tapping the final square of a single route plays it too.
      const viaEnd = open.filter((m) => m.path[m.path.length - 1] === sq);
      if (viaEnd.length === 1) play(viaEnd[0]);
    },
    [play]
  );

  const cancel = useCallback(() => {
    if (latest.current.movable.size > 1) setSelection(null);
    else setSelection((s) => (s ? { from: s.from, path: [] } : s));
  }, []);

  const cursorRef = useRef(cursor);
  cursorRef.current = cursor;
  const size = state.size;

  const onKey = useCallback(
    (key: string) => {
      if (latest.current.disabled) return false;
      const step: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
      if (step[key]) {
        const [dr, dc] = step[key];
        const r = Math.min(size - 1, Math.max(0, Math.floor(cursorRef.current / size) + dr));
        const c = Math.min(size - 1, Math.max(0, (cursorRef.current % size) + dc));
        setCursor(r * size + c);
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
    [size, tap, cancel]
  );

  return {
    movable,
    mustCapture,
    selected: selection?.from ?? null,
    path: selection?.path ?? [],
    targets,
    jumped,
    lastYou,
    lastCpu,
    cursor,
    tap,
    cancel,
    onKey,
    locked,
  };
}

/** The line under the stats: whose turn it is and what to do next (null once the game is over). */
export function draughtsStatus(state: DraughtsState, board: DraughtsBoardModel, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  if (board.selected !== null) return board.path.length ? labels.keepJumping : labels.pickLanding;
  if (board.lastCpu && board.lastCpu.captured.length) return labels.computerTook.replace('{n}', String(board.lastCpu.captured.length));
  if (board.mustCapture) return labels.mustCapture;
  return board.lastCpu ? labels.computerPlayed : labels.pickPiece;
}
