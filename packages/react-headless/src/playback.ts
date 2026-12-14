/**
 * Move playback: board games against the computer apply your move and the computer's reply in one
 * deterministic step, so the state jumps straight from before your move to after the reply. A
 * playback replays that step as frames (seeds dropping one pit at a time, a piece sliding from its
 * square, a taken piece fading, the computer's reply after a short pause), then shows the real
 * state. Views draw whatever frame is showing and take no input until it ends.
 *
 * Each game has a frame builder (see frames.ts) that rebuilds the frames from the two states and
 * checks they end on the real board; when anything doesn't match it returns null and the view
 * simply shows the new state, as before.
 */
import { createContext, useContext, useEffect, useState } from 'react';
import { useSage } from './provider';

/** Base timings in ms at motion scale 1 (the theme's motion.scale stretches or shrinks them). */
export const PLAYBACK_MS = {
  /** One seed dropping into a pit (shortened for big sowings, see seedMs). */
  seed: 150,
  /** A piece sliding to its next point or square. */
  step: 420,
  /** A piece about to be taken, before it goes. */
  capture: 320,
  /** The pause between your move and the computer's reply. */
  reply: 450,
  /** A card played or drawn in Whot. */
  card: 700,
  /** A smaller moment, such as a player skipped. */
  note: 450,
} as const;

/** Time per seed so a sowing of `seeds` takes at most about `budget` ms (at scale 1). */
export function seedMs(seeds: number, budget = 1800): number {
  return Math.max(60, Math.min(PLAYBACK_MS.seed, Math.floor(budget / Math.max(1, seeds))));
}

export interface PlaybackFrame<S> {
  /** The board to draw for this frame. The last frame of a playback is the real new state. */
  state: S;
  /** How long to show this frame before the next, in ms at motion scale 1. */
  ms: number;
  /** Whose move the frame shows. */
  by?: 'you' | 'cpu';
  /** A piece moving in this frame, from one point or square to another. */
  slide?: { from: number; to: number };
  /** Points or squares whose piece is about to be taken. */
  doomed?: readonly number[];
}

/** Frames from `prev` to `next`, ending on `next` itself; null when there is nothing to replay. */
export type FrameBuilder<S> = (prev: S, next: S) => PlaybackFrame<S>[] | null;

export interface PlaybackView<S> {
  /** The state to draw: a frame while the playback runs, then the real state. */
  state: S;
  /** True while frames are showing (views take no input). */
  busy: boolean;
  /** Whose move is showing, during and after a playback. */
  by: 'you' | 'cpu' | null;
  /** The piece moving in the frame on screen; `key` changes with every frame. */
  slide: { from: number; to: number; key: number } | null;
  /** Pieces about to be taken in the frame on screen. */
  doomed: ReadonlySet<number>;
  /** Changes with every frame shown. */
  key: number;
}

const NONE: ReadonlySet<number> = new Set();

/**
 * Lets the launcher know a board is replaying a move, so the last move of a game plays out before
 * the review screen. Each view's playback registers with the nearest tracker, if there is one.
 */
export interface PlaybackTracker {
  /** A view that plays moves back is on screen; returns the unregister function. */
  register(): () => void;
  /** Views with a playback on screen. */
  registered(): number;
  /** Mark one view's playback as running or not. */
  set(owner: object, busy: boolean): void;
  /** Any playback running now. */
  busy(): boolean;
  subscribe(listener: () => void): () => void;
}

export function createPlaybackTracker(): PlaybackTracker {
  let views = 0;
  const running = new Set<object>();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  return {
    register() {
      views++;
      let done = false;
      return () => {
        if (done) return;
        done = true;
        views--;
      };
    },
    registered: () => views,
    set(owner, busy) {
      const had = running.has(owner);
      if (busy === had) return;
      if (busy) running.add(owner);
      else running.delete(owner);
      emit();
    },
    busy: () => running.size > 0,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const PlaybackTrackerContext = createContext<PlaybackTracker | null>(null);

interface Run<S> {
  id: number;
  frames: PlaybackFrame<S>[];
}

/**
 * Play each move back frame by frame. `reduced` is the view's motion setting (animations off or
 * reduce motion): then nothing is replayed and the new state shows at once.
 */
export function usePlayback<S>(state: S, build: FrameBuilder<S>, reduced: boolean): PlaybackView<S> {
  const { theme } = useSage();
  const tracker = useContext(PlaybackTrackerContext);
  const scale = theme.motion.scale > 0 ? theme.motion.scale : 1;
  const [seen, setSeen] = useState(state);
  const [run, setRun] = useState<Run<S> | null>(null);
  const [step, setStep] = useState(0);
  const [owner] = useState(() => ({}));

  // A new state: work out its frames while rendering, so the new board never flashes up before
  // the first frame.
  if (seen !== state) {
    setSeen(state);
    const frames = reduced ? null : safeBuild(build, seen, state);
    if (frames && frames.length) {
      setRun({ id: (run?.id ?? 0) + 1, frames });
      setStep(0);
    }
  }

  const playing = !!run && !reduced && step < run.frames.length - 1;

  useEffect(() => {
    if (!run || reduced || step >= run.frames.length - 1) return;
    const id = setTimeout(() => setStep(step + 1), Math.max(1, Math.round(run.frames[step].ms * scale)));
    return () => clearTimeout(id);
  }, [run, step, reduced, scale]);

  useEffect(() => {
    if (!tracker) return;
    return tracker.register();
  }, [tracker]);

  useEffect(() => {
    tracker?.set(owner, playing);
  }, [tracker, owner, playing]);

  useEffect(() => () => tracker?.set(owner, false), [tracker, owner]);

  if (!run || reduced) return { state, busy: false, by: null, slide: null, doomed: NONE, key: 0 };
  const at = Math.min(step, run.frames.length - 1);
  const frame = run.frames[at];
  const key = run.id * 10_000 + at;
  return {
    // The last frame is the real state; draw the latest one (the clock may have moved on).
    state: playing ? frame.state : state,
    busy: playing,
    by: frame.by ?? null,
    slide: frame.slide ? { ...frame.slide, key } : null,
    doomed: playing && frame.doomed?.length ? new Set(frame.doomed) : NONE,
    key,
  };
}

function safeBuild<S>(build: FrameBuilder<S>, prev: S, next: S): PlaybackFrame<S>[] | null {
  try {
    return build(prev, next);
  } catch {
    return null;
  }
}

/** How long the final board stays up after the last move has played, before the review (ms). */
export const FINISH_PAUSE_MS = 900;
/** The longest the launcher waits for a last move to play out (ms). */
export const FINISH_MAX_MS = 15_000;

/**
 * Keep the board on screen while the last move of a game plays out: true from the moment a
 * finished game leaves 'playing' until its playback has ended and the board has stayed up for
 * FINISH_PAUSE_MS. Only for games whose view plays moves back, and never with motion reduced.
 */
export function useFinishHold(
  phase: string,
  runtime: { getSnapshot(): { over: boolean } } | null | undefined,
  tracker: PlaybackTracker,
  reduced: boolean
): boolean {
  const [lastPhase, setLastPhase] = useState(phase);
  const [hold, setHold] = useState(false);
  if (phase !== lastPhase) {
    setLastPhase(phase);
    const finished = lastPhase === 'playing' && (phase === 'submitting' || phase === 'result' || phase === 'error') && !!runtime?.getSnapshot().over;
    if (finished && !reduced && tracker.registered() > 0) setHold(true);
    else if (hold && (phase === 'loading' || phase === 'ready' || phase === 'playing')) setHold(false);
  }

  useEffect(() => {
    if (!hold) return;
    let pause: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      if (pause) clearTimeout(pause);
      pause = tracker.busy() ? undefined : setTimeout(() => setHold(false), FINISH_PAUSE_MS);
    };
    const unsubscribe = tracker.subscribe(check);
    check();
    const cap = setTimeout(() => setHold(false), FINISH_MAX_MS);
    return () => {
      unsubscribe();
      if (pause) clearTimeout(pause);
      clearTimeout(cap);
    };
  }, [hold, tracker]);

  return hold;
}
