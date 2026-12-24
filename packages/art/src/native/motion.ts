import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing } from 'react-native';

/** Goes from 0 to 1 over `ms` each time `key` changes, starting at 0 on the very first frame drawn. Null rests at 1. */
export function usePass(key: string | number | null, ms: number, delay = 0): Animated.Value {
  const value = useMemo(
    () => new Animated.Value(key === null || ms <= 0 ? 1 : 0),
    // A new value per pass: resetting the old one would show the finished frame first.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key]
  );
  useEffect(() => {
    if (key === null || ms <= 0) return;
    const run = Animated.timing(value, { toValue: 1, duration: ms, delay, easing: Easing.bezier(0.4, 0, 0.3, 1), useNativeDriver: true });
    run.start();
    return () => {
      run.stop();
      value.setValue(1);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return value;
}

/** A number that moves smoothly to wherever it is set. */
export function useGlide(to: number, ms: number): Animated.Value {
  const value = useRef(new Animated.Value(to)).current;
  useEffect(() => {
    if (ms <= 0) {
      value.setValue(to);
      return;
    }
    const run = Animated.timing(value, { toValue: to, duration: ms, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [to, ms, value]);
  return value;
}

export const degrees = (v: Animated.Value) => v.interpolate({ inputRange: [-360, 360], outputRange: ['-360deg', '360deg'] });

export interface Slide {
  dx: number;
  dy: number;
  key: number;
}

/** A piece moving in from `slide`, lifted on the way when `lift` is 1. */
export function useSlideStyle(slide: Slide | null, ms: number, lift: number) {
  const pass = usePass(slide?.key ?? null, ms);
  const { dx, dy } = slide ?? { dx: 0, dy: 0 };
  const far = Math.max(Math.abs(dx), Math.abs(dy));
  const at = (from: number, mid: number, to: number) => pass.interpolate({ inputRange: [0, 0.5, 1], outputRange: [from, mid, to] });
  return { transform: [{ translateX: at(dx, dx * 0.5, 0) }, { translateY: at(dy, dy * 0.5 - far * 0.2 * lift, 0) }, { scale: at(1, 1 + 0.2 * lift, 1) }] };
}
