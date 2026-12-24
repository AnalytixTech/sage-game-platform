import { useCallback } from 'react';
import { emitFeedback, FeedbackKind } from './feedback';
import { useSage } from './provider';
import { motionMs, SageTheme } from './theme';

export interface MotionSettings {
  /** No animation at all (OS setting, provider `reduceMotion`, or theme motion.scale = 0). */
  reduced: boolean;
  /** Confetti and victory effects. */
  celebrations: boolean;
  /** Duration in ms for a token, already scaled (0 when reduced). */
  ms: (key: keyof SageTheme['motion']['durations']) => number;
  spring: SageTheme['motion']['spring'];
  /** Rich graphics at full animation: pieces lift off the board as they move, and settle as they land. */
  lively?: boolean;
}

/**
 * Whether to animate: the host's `reduceMotion` wins, then the player's own Animations switch,
 * then the device's "reduce motion" setting. A theme with motion.scale 0 never animates.
 */
export function motionReduced(opts: { reduceMotion?: boolean; animations: boolean | null; osReduced: boolean; scale: number }): boolean {
  if (opts.reduceMotion !== undefined) return opts.reduceMotion;
  if (opts.scale <= 0) return true;
  if (opts.animations !== null) return !opts.animations;
  return opts.osReduced;
}

/**
 * Motion settings for views. The UI packages pass the OS "reduce motion" setting (React Native's
 * AccessibilityInfo, the browser's prefers-reduced-motion); see motionReduced for the order.
 */
export function useMotionSettings(osReduced: boolean): MotionSettings {
  const { theme, reduceMotion, animations, lively } = useSage();
  const reduced = motionReduced({ reduceMotion, animations, osReduced, scale: theme.motion.scale });
  return {
    reduced,
    celebrations: !reduced && theme.motion.celebrations,
    ms: (key) => motionMs(theme, key, reduced),
    spring: theme.motion.spring,
    lively: !reduced && !!lively,
  };
}

/** Play haptics/sound for a moment through the provider's `feedback` adapter (no-op without one). */
export function useFeedback(): (kind: FeedbackKind) => void {
  const { feedback } = useSage();
  return useCallback((kind: FeedbackKind) => emitFeedback(feedback, kind), [feedback]);
}
