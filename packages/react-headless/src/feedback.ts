/**
 * Haptics and sounds. The SDK ships no native modules: the host passes an adapter, e.g.
 *
 *   import * as Haptics from 'expo-haptics';
 *   <SageGameProvider feedback={expoHapticsFeedback(Haptics)} … />
 *
 * Game views call `useFeedback()` at meaningful moments; with no adapter nothing happens.
 */

export type FeedbackKind =
  /** Light tick: selecting a tile, flipping a card, a countdown second. */
  | 'tap'
  /** Something good: pair matched, word found, correct answer. */
  | 'success'
  /** A miss that isn't an error: mismatched pair, timed-out question. */
  | 'warning'
  /** Rejected: invalid word, wrong answer, wrong digit. */
  | 'error'
  /** Game won or a big moment (row completed, streak). */
  | 'celebrate';

export interface FeedbackAdapter {
  haptic?(kind: FeedbackKind): void;
  sound?(kind: FeedbackKind): void;
}

/** The subset of expo-haptics this uses (so the SDK doesn't depend on it). */
export interface ExpoHapticsLike {
  selectionAsync(): Promise<void>;
  impactAsync(style: unknown): Promise<void>;
  notificationAsync(type: unknown): Promise<void>;
  ImpactFeedbackStyle: { Light: unknown; Medium: unknown; Heavy: unknown };
  NotificationFeedbackType: { Success: unknown; Warning: unknown; Error: unknown };
}

/** Map feedback kinds onto expo-haptics. */
export function expoHapticsFeedback(h: ExpoHapticsLike): FeedbackAdapter {
  return {
    haptic(kind) {
      const run = (): Promise<void> => {
        switch (kind) {
          case 'tap':
            return h.selectionAsync();
          case 'success':
            return h.notificationAsync(h.NotificationFeedbackType.Success);
          case 'warning':
            return h.notificationAsync(h.NotificationFeedbackType.Warning);
          case 'error':
            return h.notificationAsync(h.NotificationFeedbackType.Error);
          case 'celebrate':
            return h.impactAsync(h.ImpactFeedbackStyle.Heavy);
        }
      };
      run().catch(() => undefined);
    },
  };
}

/** Vibration patterns for the browser's navigator.vibrate (where supported). */
export function webVibrationFeedback(): FeedbackAdapter {
  const patterns: Record<FeedbackKind, number | number[]> = { tap: 8, success: [12, 40, 18], warning: 30, error: [30, 40, 30], celebrate: [20, 50, 20, 50, 40] };
  return {
    haptic(kind) {
      const nav = (globalThis as { navigator?: { vibrate?: (p: number | number[]) => boolean } }).navigator;
      nav?.vibrate?.(patterns[kind]);
    },
  };
}

/** Run an adapter safely: a failing host adapter must never break the game. */
export function emitFeedback(adapter: FeedbackAdapter | undefined, kind: FeedbackKind): void {
  if (!adapter) return;
  try {
    adapter.haptic?.(kind);
  } catch {
    /* ignore */
  }
  try {
    adapter.sound?.(kind);
  } catch {
    /* ignore */
  }
}

/** Short synthesised tones for each moment: [frequency Hz, start s, length s]. */
const TONES: Record<FeedbackKind, Array<[number, number, number]>> = {
  tap: [[880, 0, 0.04]],
  success: [
    [660, 0, 0.08],
    [990, 0.07, 0.12],
  ],
  warning: [[330, 0, 0.12]],
  error: [
    [220, 0, 0.09],
    [180, 0.09, 0.12],
  ],
  celebrate: [
    [523, 0, 0.1],
    [659, 0.09, 0.1],
    [784, 0.18, 0.1],
    [1047, 0.27, 0.2],
  ],
};

type AudioContextLike = {
  currentTime: number;
  state: string;
  destination: unknown;
  resume(): Promise<void>;
  createOscillator(): { type: string; frequency: { value: number }; connect(n: unknown): void; start(t: number): void; stop(t: number): void };
  createGain(): { gain: { setValueAtTime(v: number, t: number): void; exponentialRampToValueAtTime(v: number, t: number): void }; connect(n: unknown): void };
};

/**
 * Sounds for the browser with no audio files: short tones made with Web Audio. Off unless the
 * host passes it in, so a game is silent by default; the browser only starts audio after the
 * player's first tap, so the very first sound may be skipped.
 *
 *   <SageGameProvider feedback={combineFeedback(webVibrationFeedback(), webSoundFeedback({ volume: 0.3 }))} … />
 *
 * `enabled` is read on every sound, so a mute switch in the host's settings works straight away.
 */
export function webSoundFeedback(options: { volume?: number; enabled?: () => boolean } = {}): FeedbackAdapter {
  const volume = Math.max(0, Math.min(1, options.volume ?? 0.25));
  let ctx: AudioContextLike | null = null;
  let unavailable = false;
  const context = (): AudioContextLike | null => {
    if (ctx || unavailable) return ctx;
    const g = globalThis as { AudioContext?: new () => AudioContextLike; webkitAudioContext?: new () => AudioContextLike };
    const Ctor = g.AudioContext ?? g.webkitAudioContext;
    if (!Ctor) {
      unavailable = true;
      return null;
    }
    try {
      ctx = new Ctor();
    } catch {
      unavailable = true;
    }
    return ctx;
  };
  return {
    sound(kind) {
      if (volume === 0 || (options.enabled && !options.enabled())) return;
      const audio = context();
      if (!audio) return;
      if (audio.state === 'suspended') audio.resume().catch(() => undefined);
      const now = audio.currentTime;
      for (const [freq, start, length] of TONES[kind]) {
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = kind === 'error' ? 'square' : 'sine';
        osc.frequency.value = freq;
        const peak = kind === 'error' ? volume * 0.4 : volume;
        gain.gain.setValueAtTime(peak, now + start);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + length);
        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(now + start);
        osc.stop(now + start + length + 0.02);
      }
    },
  };
}

/** Use several adapters together, e.g. vibration and sound. Each runs safely on its own. */
export function combineFeedback(...adapters: Array<FeedbackAdapter | undefined>): FeedbackAdapter {
  const list = adapters.filter((a): a is FeedbackAdapter => !!a);
  return {
    haptic(kind) {
      for (const a of list) {
        try {
          a.haptic?.(kind);
        } catch {
          /* ignore */
        }
      }
    },
    sound(kind) {
      for (const a of list) {
        try {
          a.sound?.(kind);
        } catch {
          /* ignore */
        }
      }
    },
  };
}
