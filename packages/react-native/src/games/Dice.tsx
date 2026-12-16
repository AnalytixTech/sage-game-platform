/** A six-sided die for React Native, shared by the dice games of the modern set. */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleProp, View, ViewStyle } from 'react-native';
import { alpha, SageTheme } from '@sagegames/react-headless';
import { useMotion } from '../ui/primitives';

/** Where the pips sit on each face, as [column, row] from 0 to 2. */
export const PIPS: Record<number, ReadonlyArray<readonly [number, number]>> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
};

export interface DieProps {
  value: number | null;
  size: number;
  theme: SageTheme;
  /** Changes on every roll, so the die tumbles even when the number repeats. */
  rollKey?: unknown;
  held?: boolean;
  used?: boolean;
  accent?: string;
  onPress?: () => void;
  disabled?: boolean;
  label?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function Die({ value, size, theme, rollKey, held, used, accent, onPress, disabled, label, testID, style }: DieProps) {
  const motion = useMotion();
  const spin = useRef(new Animated.Value(0)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (motion.reduced) return;
    spin.setValue(0);
    Animated.timing(spin, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [rollKey, motion.reduced, spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const scale = spin.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.82, 1] });
  const ring = accent ?? theme.colors.primary;
  const pip = Math.max(3, Math.round(size * 0.17));
  const name = label ?? (value ? `Die showing ${value}` : 'Die');
  const body = (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.2),
        backgroundColor: '#ffffff',
        borderWidth: held ? 3 : 1,
        borderColor: held ? ring : alpha('#111827', 0.2),
        opacity: used ? 0.45 : 1,
        transform: [{ rotate }, { scale }],
      }}
    >
      {(value ? PIPS[value] ?? [] : []).map(([c, r], i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            width: pip,
            height: pip,
            borderRadius: pip / 2,
            backgroundColor: '#111827',
            left: Math.round(size * (0.25 + c * 0.25) - pip / 2),
            top: Math.round(size * (0.25 + r * 0.25) - pip / 2),
          }}
        />
      ))}
    </Animated.View>
  );
  if (onPress) {
    return (
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ disabled: !!disabled, selected: !!held }} disabled={disabled} onPress={onPress} style={style}>
        {body}
      </Pressable>
    );
  }
  return (
    <View testID={testID} accessible accessibilityRole="image" accessibilityLabel={name} style={style}>
      {body}
    </View>
  );
}
