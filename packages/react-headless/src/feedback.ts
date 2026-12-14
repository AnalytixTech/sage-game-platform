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

/**
 * Board game moments, for a sound pack: a sowing move, a plain move, a capture, a crowning, a
 * card played and cards drawn. Only adapters that implement gameSound hear them.
 */
export type GameSound = 'sow' | 'move' | 'capture' | 'crown' | 'card' | 'deal';

export const GAME_SOUNDS: readonly GameSound[] = ['sow', 'move', 'capture', 'crown', 'card', 'deal'];

export interface FeedbackAdapter {
  haptic?(kind: FeedbackKind): void;
  sound?(kind: FeedbackKind): void;
  /** A board moment (sowing, capturing, crowning). Optional: adapters without it stay as they were. */
  gameSound?(sound: GameSound): void;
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

/** Play a board moment through an adapter safely. */
export function emitGameSound(adapter: FeedbackAdapter | undefined, sound: GameSound): void {
  if (!adapter?.gameSound) return;
  try {
    adapter.gameSound(sound);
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

/**
 * Board moments as short synthesised sounds: [frequency Hz, start s, length s, wave, end frequency].
 * Seeds dropping are quick wooden ticks; a capture is a falling pair; crowning rises.
 */
const GAME_TONES: Record<GameSound, Array<[number, number, number, string, number?]>> = {
  sow: [
    [1400, 0, 0.025, 'triangle', 900],
    [1250, 0.06, 0.025, 'triangle', 800],
    [1500, 0.12, 0.025, 'triangle', 950],
  ],
  move: [[520, 0, 0.06, 'triangle', 380]],
  capture: [
    [740, 0, 0.07, 'triangle'],
    [494, 0.07, 0.12, 'triangle', 420],
  ],
  crown: [
    [523, 0, 0.09, 'sine'],
    [784, 0.08, 0.09, 'sine'],
    [1047, 0.16, 0.22, 'sine'],
  ],
  card: [[2200, 0, 0.03, 'triangle', 1200]],
  deal: [
    [2000, 0, 0.025, 'triangle', 1100],
    [2000, 0.07, 0.025, 'triangle', 1100],
  ],
};

type AudioContextLike = {
  currentTime: number;
  state: string;
  destination: unknown;
  resume(): Promise<void>;
  createOscillator(): {
    type: string;
    frequency: { value: number; setValueAtTime?(v: number, t: number): void; exponentialRampToValueAtTime?(v: number, t: number): void };
    connect(n: unknown): void;
    start(t: number): void;
    stop(t: number): void;
  };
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
 * `boardSounds: true` adds the board sound pack: seeds dropping, captures and crowning.
 */
export function webSoundFeedback(options: { volume?: number; enabled?: () => boolean; boardSounds?: boolean } = {}): FeedbackAdapter {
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
    gameSound(sound) {
      if (!options.boardSounds || volume === 0 || (options.enabled && !options.enabled())) return;
      const audio = context();
      if (!audio) return;
      if (audio.state === 'suspended') audio.resume().catch(() => undefined);
      const now = audio.currentTime;
      for (const [freq, start, length, wave, to] of GAME_TONES[sound]) {
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = wave;
        osc.frequency.value = freq;
        if (to && osc.frequency.setValueAtTime && osc.frequency.exponentialRampToValueAtTime) {
          osc.frequency.setValueAtTime(freq, now + start);
          osc.frequency.exponentialRampToValueAtTime(to, now + start + length);
        }
        gain.gain.setValueAtTime(volume * 0.8, now + start);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + length);
        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(now + start);
        osc.stop(now + start + length + 0.02);
      }
    },
  };
}

/** Something that plays one sound file: expo-audio's player, an expo-av Sound, or your own. */
export interface SoundPlayerLike {
  play(): unknown;
  /** Rewind before playing again (expo-audio's seekTo, expo-av's setPositionAsync). */
  seekTo?(seconds: number): unknown;
  setPositionAsync?(ms: number): unknown;
  replayAsync?(): unknown;
  volume?: number;
  setVolumeAsync?(v: number): unknown;
}

/**
 * Sounds from audio files, for React Native or any host with its own audio player. Give it the
 * files for each moment and a way to make a player; players are made the first time a sound
 * plays and reused. React Native apps can use the files shipped in @sagegames/react-native/sounds:
 *
 *   import { createAudioPlayer } from 'expo-audio';
 *   import { SAGE_SOUND_PACK } from '@sagegames/react-native/sounds';
 *   const feedback = soundPackFeedback({ sounds: SAGE_SOUND_PACK, createPlayer: createAudioPlayer });
 *
 * `enabled` is read on every sound, so a mute switch works straight away.
 */
export function soundPackFeedback<Source>(options: {
  sounds: Partial<Record<FeedbackKind | GameSound, Source>>;
  createPlayer: (source: Source) => SoundPlayerLike | Promise<SoundPlayerLike>;
  volume?: number;
  enabled?: () => boolean;
}): FeedbackAdapter {
  const volume = Math.max(0, Math.min(1, options.volume ?? 0.6));
  const players = new Map<string, Promise<SoundPlayerLike | null>>();
  const play = (name: FeedbackKind | GameSound) => {
    if (volume === 0 || (options.enabled && !options.enabled())) return;
    const source = options.sounds[name];
    if (source === undefined) return;
    let player = players.get(name);
    if (!player) {
      player = Promise.resolve()
        .then(() => options.createPlayer(source))
        .then((p) => {
          if (p.setVolumeAsync) Promise.resolve(p.setVolumeAsync(volume)).catch(() => undefined);
          else if ('volume' in p) p.volume = volume;
          return p;
        })
        .catch(() => null);
      players.set(name, player);
    }
    player
      .then((p) => {
        if (!p) return;
        if (p.replayAsync) return p.replayAsync();
        if (p.seekTo) p.seekTo(0);
        else if (p.setPositionAsync) p.setPositionAsync(0);
        return p.play();
      })
      .catch(() => undefined);
  };
  return { sound: play, gameSound: play };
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
    gameSound(sound) {
      for (const a of list) emitGameSound(a, sound);
    },
  };
}
