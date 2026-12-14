/**
 * Ayo Olopon / Oware: event detection and the interaction hook shared by the web and React Native
 * views. Kept in its own file so the other games' controllers stay untouched.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ayoPlayablePits, AyoMove, AyoState } from '@sagegames/game-ayo';
import type { EventDetector, GameEvent } from './events';

type Dispatch = (type: string, payload?: unknown) => void;

/** Captures made since the previous state, the player's first. */
export const ayoEvents: EventDetector<AyoState> = (prev, next) => {
  if (next.plies === prev.plies && next.over === prev.over && next.stores[0] === prev.stores[0] && next.stores[1] === prev.stores[1]) return [];
  const events: GameEvent[] = [];
  const gained = next.stores[0] - prev.stores[0];
  const lost = next.stores[1] - prev.stores[1];
  if (gained > 0) events.push({ kind: 'seedsCaptured', seeds: gained });
  if (lost > 0) events.push({ kind: 'seedsLost', seeds: lost });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/**
 * After the player sows, the computer's reply arrives in the same state. Ignore taps for a moment
 * so a double tap, or a tap meant for the old board, doesn't play a second move by accident.
 */
export const AYO_INPUT_LOCK_MS = 450;

/** Board pits in drawing order: the computer's row on top (right to left), the player's below. */
export const AYO_ROWS: readonly [readonly number[], readonly number[]] = [
  [11, 10, 9, 8, 7, 6],
  [0, 1, 2, 3, 4, 5],
];

export interface AyoBoardModel {
  playable: ReadonlySet<number>;
  /** The player's last move and the computer's reply, from the latest step. */
  lastYou: AyoMove | null;
  lastCpu: AyoMove | null;
  /** Player pit (0..5) under keyboard focus. */
  focus: number;
  setFocus: (pit: number) => void;
  sow: (pit: number) => void;
  /** Handle a key; returns true when it was used (so the view can preventDefault). */
  onKey: (key: string) => boolean;
  /** True briefly after each move while the computer's reply is shown. */
  locked: boolean;
}

export function useAyo(state: AyoState, dispatch: Dispatch, options: { paused?: boolean; ended?: boolean } = {}): AyoBoardModel {
  const disabled = !!options.paused || !!options.ended || state.over;
  const playableList = useMemo(() => (disabled ? [] : ayoPlayablePits(state)), [state, disabled]);
  const playable = useMemo(() => new Set(playableList), [playableList]);

  const last = state.lastMoves;
  const lastCpu = last.length && last[last.length - 1].by === 'cpu' ? last[last.length - 1] : null;
  const youEntry = lastCpu ? last[last.length - 2] : last[last.length - 1];
  const lastYou = youEntry && youEntry.by === 'you' ? youEntry : null;

  // Lock input briefly whenever the board changes because of a move.
  const [locked, setLocked] = useState(false);
  const lockedUntil = useRef(0);
  const seenPlies = useRef(state.plies);
  useEffect(() => {
    if (state.plies === seenPlies.current) return;
    seenPlies.current = state.plies;
    lockedUntil.current = Date.now() + AYO_INPUT_LOCK_MS;
    setLocked(true);
    const t = setTimeout(() => setLocked(false), AYO_INPUT_LOCK_MS);
    return () => clearTimeout(t);
  }, [state.plies]);

  const [focus, setFocusRaw] = useState(() => playableList[0] ?? 0);
  // Keep keyboard focus on a pit that can be played.
  useEffect(() => {
    if (playableList.length && !playableList.includes(focus)) setFocusRaw(playableList[0]);
  }, [playableList, focus]);
  const setFocus = useCallback((pit: number) => setFocusRaw(Math.max(0, Math.min(5, pit))), []);

  const latest = useRef({ playable, disabled });
  latest.current = { playable, disabled };

  const sow = useCallback(
    (pit: number) => {
      const { playable: p, disabled: d } = latest.current;
      if (d || !p.has(pit) || Date.now() < lockedUntil.current) return;
      // Lock straight away too, before the new state arrives, so a quick second tap is ignored.
      lockedUntil.current = Date.now() + AYO_INPUT_LOCK_MS;
      dispatch('SOW', { pit });
    },
    [dispatch]
  );

  const focusRef = useRef(focus);
  focusRef.current = focus;

  const onKey = useCallback(
    (key: string) => {
      if (latest.current.disabled) return false;
      if (key >= '1' && key <= '6') {
        const pit = Number(key) - 1;
        setFocusRaw(pit);
        sow(pit);
        return true;
      }
      if (key === 'ArrowRight' || key === 'ArrowLeft') {
        const dir = key === 'ArrowRight' ? 1 : -1;
        const p = latest.current.playable;
        for (let i = 1; i <= 6; i++) {
          const next = (focusRef.current + dir * i + 6) % 6;
          if (p.has(next)) {
            setFocusRaw(next);
            break;
          }
        }
        return true;
      }
      if (key === 'Enter' || key === ' ') {
        sow(focusRef.current);
        return true;
      }
      return false;
    },
    [sow]
  );

  return { playable, lastYou, lastCpu, focus, setFocus, sow, onKey, locked };
}
