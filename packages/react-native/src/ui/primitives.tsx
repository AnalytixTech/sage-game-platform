import React, { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, LayoutChangeEvent, Pressable, StyleProp, Text, TextStyle, useWindowDimensions, View, ViewStyle } from 'react-native';
import { SageTheme, touchTarget, useSage, useSlot, useSlotStyle } from '@sagegames/react-headless';
import { Icon, IconName } from './icons';
import { FadeSlide, Pop, Pulse, useMotion, usePressScale } from './motion';
import { gradientStyle, shadowStyle, Surface, SurfaceProps, typeStyle } from './surfaces';

export * from './surfaces';
export * from './icons';
export * from './motion';

/**
 * Width available to a game board: the measured width of the view it's laid out in (so it fits
 * modals, sheets and split screens), estimated from the window until the first layout.
 * Put `onLayout` on the view that fills the space.
 */
export function useBoardWidth(max: number, padding: number) {
  const window = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    setMeasured((prev) => (prev === w ? prev : w));
  }, []);
  const available = measured ?? window.width - padding * 2;
  return { width: Math.max(0, Math.min(available, max)), onLayout };
}

/** Boards never shrink below this; on a smaller space the screen scrolls instead (tap games only). */
export const BOARD_MIN = 240;
/** Width of the panel beside a board in landscape. */
export const SIDE_PANEL = 260;
/** Room the launcher's own header and padding take above a board, plus a little for safe areas. */
const LAUNCHER_CHROME = 180;

/**
 * Space for a game board that fits both the width and the height of the screen, so a phone in
 * landscape or a short tablet split doesn't push the controls off the bottom.
 *
 * Put `onLayout` on the view that holds the whole game, and `onBoardLayout` on the board itself:
 * the difference is the room the stats and buttons need. With `sidePanel`, a wide, short screen
 * (landscape) gets `wide: true`, and the view should put its controls beside the board.
 */
export function useBoardFit(max: number, padding: number, options: { sidePanel?: boolean } = {}) {
  const window = useWindowDimensions();
  const [areaWidth, setAreaWidth] = useState<number | null>(null);
  const [areaHeight, setAreaHeight] = useState(0);
  const [boardHeight, setBoardHeight] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setAreaWidth((prev) => (prev === Math.floor(width) ? prev : Math.floor(width)));
    setAreaHeight((prev) => (Math.abs(prev - height) < 2 ? prev : Math.round(height)));
  }, []);
  const onBoardLayout = useCallback((e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    setBoardHeight((prev) => (Math.abs(prev - h) < 2 ? prev : h));
  }, []);

  const width = areaWidth ?? window.width - padding * 2;
  const wide = !!options.sidePanel && width >= 560 && window.height < window.width * 0.8;
  const extras = wide ? 0 : Math.max(0, areaHeight - boardHeight);
  const boardWidth = Math.max(0, Math.min(max, wide ? width - SIDE_PANEL - padding : width));
  const boardHeightRoom = Math.max(0, window.height - LAUNCHER_CHROME - extras);
  return {
    /** Widest the board may be. */
    width: boardWidth,
    /** Tallest the board may be before the controls go off screen. */
    height: Math.max(Math.min(BOARD_MIN, boardWidth), boardHeightRoom),
    wide,
    onLayout,
    onBoardLayout,
  };
}

/** Side of a square board that fits the room. */
export function squareFit(room: { width: number; height: number }) {
  return Math.floor(Math.min(room.width, room.height));
}

/** Text style for a theme font, falling back to fontWeight when no custom family is set. */
export function font(theme: SageTheme, weight: 'regular' | 'medium' | 'bold'): TextStyle {
  const family = theme.fonts[weight];
  if (family) return { fontFamily: family };
  return { fontWeight: weight === 'bold' ? '700' : weight === 'medium' ? '600' : '400' };
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  style,
  compact,
  icon,
  accessibilityLabel,
  testID,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  /** Shows a spinner and ignores presses. */
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
  icon?: IconName;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const { theme } = useSage();
  const Custom = useSlot('Button');
  const slotStyle = useSlotStyle<StyleProp<ViewStyle>>('button');
  const press = usePressScale();
  if (Custom) {
    return (
      <View style={style}>
        <Custom label={label} onPress={onPress} variant={variant} disabled={disabled} loading={loading} compact={compact} icon={icon} accessibilityLabel={accessibilityLabel} />
      </View>
    );
  }
  const c = theme.colors;
  const fg = { primary: c.onPrimary, secondary: c.text, ghost: c.text, danger: c.danger }[variant];
  const fill: ViewStyle =
    variant === 'primary'
      ? { ...gradientStyle(theme.gradients.primary), ...shadowStyle(theme, 'sm') }
      : { backgroundColor: variant === 'secondary' ? c.surfaceAlt : 'transparent', borderWidth: 1, borderColor: variant === 'danger' ? c.danger : c.border };
  const inactive = disabled || loading;
  const minHeight = compact ? 40 : touchTarget(theme) + 4;
  return (
    <Animated.View style={[press.style, { opacity: disabled ? 0.45 : 1 }, style]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled: !!inactive, busy: !!loading }}
        onPress={onPress}
        disabled={inactive}
        {...press.handlers}
        style={[
          fill,
          {
            minHeight,
            borderRadius: theme.radii.md,
            paddingHorizontal: compact ? 14 : 22,
            flexDirection: 'row',
            gap: 8,
            alignItems: 'center',
            justifyContent: 'center',
          },
          slotStyle,
        ]}
      >
        {loading ? <ActivityIndicator color={fg} size="small" /> : icon ? <Icon name={icon} size={compact ? 14 : 16} color={fg} /> : null}
        <Text style={[{ color: fg, fontSize: compact ? 14 : 16, letterSpacing: 0.2 }, font(theme, 'bold')]}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

/** Round icon-only button (pause, close). */
export function IconButton({ icon, onPress, label, disabled }: { icon: IconName; onPress: () => void; label: string; disabled?: boolean }) {
  const { theme } = useSage();
  const press = usePressScale(0.9);
  return (
    <Animated.View style={press.style}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        disabled={disabled}
        hitSlop={6}
        {...press.handlers}
        style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.surfaceAlt, borderWidth: 1, borderColor: theme.colors.border }}
      >
        <Icon name={icon} size={15} color={theme.colors.text} />
      </Pressable>
    </Animated.View>
  );
}

/** A themed card (see Surface for elevation and gradients). */
export function Card({
  children,
  style,
  elevation = 'md',
  gradient,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  elevation?: SurfaceProps['elevation'];
  gradient?: SurfaceProps['gradient'];
}) {
  return (
    <Surface style={style} elevation={elevation} gradient={gradient}>
      {children}
    </Surface>
  );
}

export function Stat({ label, value, align = 'flex-start', icon }: { label: string; value: string | number; align?: 'flex-start' | 'center' | 'flex-end'; icon?: IconName }) {
  const { theme } = useSage();
  return (
    <View style={{ alignItems: align }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {icon && <Icon name={icon} size={11} color={theme.colors.textMuted} />}
        <Text style={[typeStyle(theme, theme.typography.caption), { color: theme.colors.textMuted, textTransform: 'uppercase' }]}>{label}</Text>
      </View>
      <Pop trigger={value}>
        <Text style={[typeStyle(theme, theme.typography.numeric), { color: theme.colors.text, fontVariant: ['tabular-nums'] }]}>{value}</Text>
      </Pop>
    </View>
  );
}

/** Animated bar; uses the primary gradient unless given a colour. */
export function ProgressBar({ fraction, color, height = 8 }: { fraction: number; color?: string; height?: number }) {
  const { theme } = useSage();
  const motion = useMotion();
  const target = Math.min(1, Math.max(0, fraction));
  const width = useRef(new Animated.Value(target)).current;
  const { reduced } = motion;
  const fast = motion.ms('fast');
  useEffect(() => {
    if (reduced) width.setValue(target);
    else Animated.timing(width, { toValue: target, duration: fast, useNativeDriver: false }).start();
  }, [target, reduced, fast, width]);
  const fill = color ? { backgroundColor: color } : gradientStyle(theme.gradients.primary, 90);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(target * 100) }}
      style={{ height, borderRadius: height / 2, backgroundColor: theme.colors.surfaceAlt, overflow: 'hidden' }}
    >
      <Animated.View style={[fill, { height, borderRadius: height / 2, width: width.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
    </View>
  );
}

export function Loading({ label }: { label: string }) {
  const { theme } = useSage();
  return (
    <FadeSlide from="none" style={{ alignItems: 'center', justifyContent: 'center', padding: theme.spacing.xl, gap: theme.spacing.md }}>
      <Pulse active>
        <View style={[{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' }, gradientStyle(theme.gradients.primary), shadowStyle(theme, 'md')]}>
          <ActivityIndicator color={theme.colors.onPrimary} />
        </View>
      </Pulse>
      <Text style={[typeStyle(theme, theme.typography.body), { color: theme.colors.textMuted }]}>{label}</Text>
    </FadeSlide>
  );
}

export function Heading({ children, size }: { children: ReactNode; size?: number }) {
  const { theme } = useSage();
  const token = size && size >= 22 ? theme.typography.title : theme.typography.heading;
  return (
    <Text style={[typeStyle(theme, token), { color: theme.colors.text }, size ? { fontSize: size, lineHeight: Math.round(size * token.lineHeight) } : null]}>
      {children}
    </Text>
  );
}

export function Body({ children, muted, center, style }: { children: ReactNode; muted?: boolean; center?: boolean; style?: StyleProp<TextStyle> }) {
  const { theme } = useSage();
  return (
    <Text style={[typeStyle(theme, theme.typography.body), { color: muted ? theme.colors.textMuted : theme.colors.text, textAlign: center ? 'center' : 'left' }, style]}>
      {children}
    </Text>
  );
}

/**
 * Keeps a game board laid out left to right in a right-to-left language (Arabic), so pits, rows
 * and sowing directions stay where the rules put them.
 */
export function BoardDirection({ children }: { children: ReactNode }) {
  const { labels } = useSage();
  if (labels.direction !== 'rtl') return <>{children}</>;
  return <View style={{ direction: 'ltr', alignSelf: 'stretch' }}>{children}</View>;
}

/** The writing direction of the labels, for a screen's outer view. */
export function directionStyle(direction: 'ltr' | 'rtl'): ViewStyle | undefined {
  return direction === 'rtl' ? { direction: 'rtl' } : undefined;
}
