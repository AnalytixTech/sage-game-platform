/**
 * Ayo Olopon / Oware: event detection and the interaction hook shared by the web and React Native
 * views. Kept in its own file so the other games' controllers stay untouched.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyMove as applyAyoMove, AYO_GAME_ID, ayoPlayablePits, AyoMove, AyoState, positionOf, sowStore } from '@sagegames/game-ayo';
import type { EventDetector, GameEvent } from './events';
import { ayoFrames } from './frames';
import { gameText, type SageLabels } from './labels';
import { PLAYBACK_MS, PlaybackFrame, seedMs } from './playback';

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

// ---------------------------------------------------------------- Six-pit store rules

/** Words used only by the store rule set (language packs replace them through labels.gameText). */
export const AYO_STORE_TEXT = {
  extraTurn: 'Your last seed reached your store: play again.',
  computerExtra: '{cpu} reached the store and played again.',
};

/** The store rule set's own words, with any the labels replace. */
export const ayoStoreText = (labels: Pick<SageLabels, 'gameText'>) => gameText(labels, AYO_GAME_ID, AYO_STORE_TEXT);

/**
 * The line under the board for the store rule set, or null to use the usual one: your extra turn,
 * or the computer's run of extra turns.
 */
export function ayoStoreStatus(state: AyoState, labels: Pick<SageLabels, 'gameText' | 'computer'>): string | null {
  if (state.variant !== 'store' || state.over) return null;
  const text = ayoStoreText(labels);
  const last = state.lastMoves[state.lastMoves.length - 1];
  if (last?.by === 'you' && last.extra) return text.extraTurn;
  const before = state.lastMoves[state.lastMoves.length - 2];
  if (last?.by === 'cpu' && before?.by === 'cpu' && before.extra) return text.computerExtra.replace('{cpu}', labels.computer);
  return null;
}

/**
 * Store rules: seeds lifted, dropped one place at a time (pits and the mover's own store), then a
 * capture of the facing pit; every extra turn plays out as its own move.
 */
export function ayoStoreFrames(prev: AyoState, next: AyoState): PlaybackFrame<AyoState>[] | null {
  const k = next.plies - prev.plies;
  if (k <= 0 || k > next.lastMoves.length) return null;
  const moves = next.lastMoves.slice(next.lastMoves.length - k);
  const frames: PlaybackFrame<AyoState>[] = [];
  const running = { over: false, outcome: undefined, endReason: undefined } as const;
  let pits = prev.pits.slice();
  let stores: [number, number] = [prev.stores[0], prev.stores[1]];
  let lastMoves = prev.lastMoves.slice();
  let plies = prev.plies;
  let yourMoves = prev.moves;
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    const side = m.by === 'you' ? 0 : 1;
    plies += 1;
    if (m.by === 'you') yourMoves += 1;
    lastMoves = [...lastMoves, m];
    const frame = (p: number[], s: [number, number], ms: number, doomed?: number[]): PlaybackFrame<AyoState> => ({
      state: { ...prev, ...running, pits: p, stores: s, lastMoves, plies, moves: yourMoves },
      ms,
      by: m.by,
      doomed,
    });
    if (pits[m.pit] <= 0) return null;
    const sown = sowStore(pits, m.pit, side);
    const per = seedMs(sown.steps.length);
    const work = pits.slice();
    const banked: [number, number] = [stores[0], stores[1]];
    work[m.pit] = 0;
    frames.push(frame(work.slice(), [banked[0], banked[1]], per));
    for (const at of sown.steps) {
      if (at < 0) banked[side] += 1;
      else work[at] += 1;
      frames.push(frame(work.slice(), [banked[0], banked[1]], per));
    }
    const after = applyAyoMove({ ...positionOf(prev, side), pits, stores }, m.pit, 'store');
    if (after.captured > 0) {
      const taken = after.pos.pits.map((n, p) => (n === 0 && work[p] > 0 ? p : -1)).filter((p) => p >= 0);
      frames[frames.length - 1].doomed = taken;
      frames[frames.length - 1].ms += PLAYBACK_MS.capture;
      frames.push(frame(after.pos.pits.slice(), after.pos.stores, PLAYBACK_MS.capture));
    }
    pits = after.pos.pits;
    stores = after.pos.stores;
    const nextBy = moves[i + 1]?.by;
    if (frames.length && nextBy && nextBy !== m.by) frames[frames.length - 1].ms += PLAYBACK_MS.reply;
  }
  // The end of the game sweeps each row into its own store: the real last state shows that.
  const swept = next.over && next.pits.every((n) => n === 0);
  if (!swept && (pits.some((n, i) => n !== next.pits[i]) || stores[0] !== next.stores[0] || stores[1] !== next.stores[1])) return null;
  frames.push({ state: next, ms: 0, by: moves[moves.length - 1].by });
  return frames;
}

/** The playback frames for any Ayo rule set. */
export function ayoBoardFrames(prev: AyoState, next: AyoState): PlaybackFrame<AyoState>[] | null {
  return next.variant === 'store' ? ayoStoreFrames(prev, next) : ayoFrames(prev, next);
}
