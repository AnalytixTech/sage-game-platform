/** A six-sided die, shared by the dice games of the modern set (Ludo, Backgammon, Five Dice…). */
import React, { CSSProperties, useEffect, useRef } from 'react';
import { alpha, SageTheme, Skin } from '@sagegames/react-headless';
import { useMotion } from '../ui';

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
  /** 1 to 6, or null before the first roll. */
  value: number | null;
  size: number;
  theme: SageTheme;
  /** Changes on every roll (a roll count works), so the die tumbles even when the number repeats. */
  rollKey?: unknown;
  /** Kept aside (Five Dice): outlined in the accent. */
  held?: boolean;
  /** Already used this turn (Backgammon): greyed out. */
  used?: boolean;
  accent?: string;
  /** The game's rich drawings, when it has them. */
  skin?: Skin | null;
  onPress?: () => void;
  disabled?: boolean;
  label?: string;
  testId?: string;
  style?: CSSProperties;
}

export function Die({ value, size, theme, rollKey, held, used, accent, skin, onPress, disabled, label, testId, style }: DieProps) {
  const motion = useMotion();
  const ref = useRef<HTMLElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (motion.reduced) return;
    if (motion.lively) {
      // Thrown: it comes down turning, bounces once and settles.
      ref.current?.animate?.(
        [
          { transform: `translateY(${-size * 1.1}px) rotate(-320deg) scale(1.35)`, easing: 'cubic-bezier(.5,0,.9,.6)' },
          { transform: 'translateY(0) rotate(-60deg) scale(0.94)', offset: 0.5, easing: 'cubic-bezier(.1,.6,.4,1)' },
          { transform: `translateY(${-size * 0.22}px) rotate(-18deg) scale(1.06)`, offset: 0.72, easing: 'cubic-bezier(.6,0,.9,.6)' },
          { transform: 'none' },
        ],
        { duration: 560 }
      );
      return;
    }
    ref.current?.animate?.(
      [
        { transform: 'rotate(0deg) scale(1)' },
        { transform: 'rotate(200deg) scale(0.82)', offset: 0.5 },
        { transform: 'rotate(360deg) scale(1)' },
      ],
      { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)' }
    );
  }, [rollKey, motion.reduced, motion.lively]);
  const ring = accent ?? theme.colors.primary;
  const pip = Math.max(3, Math.round(size * 0.17));
  const Tag = onPress ? 'button' : 'div';
  const name = label ?? (value ? `Die showing ${value}` : 'Die');
  return (
    <Tag
      ref={ref as never}
      data-testid={testId}
      aria-label={name}
      {...(onPress ? { type: 'button' as const, onClick: onPress, disabled: !!disabled, 'aria-pressed': held } : { role: 'img' })}
      style={{
        position: 'relative',
        width: size,
        height: size,
        flex: 'none',
        padding: 0,
        borderRadius: Math.round(size * 0.2),
        isolation: 'isolate',
        background: skin ? 'none' : '#ffffff',
        border: skin ? 'none' : `1px solid ${alpha('#111827', 0.2)}`,
        boxShadow: held ? `0 0 0 3px ${ring}` : skin ? 'none' : `0 2px 4px ${alpha('#111827', 0.25)}`,
        opacity: used ? 0.45 : 1,
        cursor: onPress && !disabled ? 'pointer' : 'default',
        ...style,
      }}
    >
      {skin?.behind('die', size, size, { n: value ?? 0 })}
      {(value && !skin ? PIPS[value] ?? [] : []).map(([c, r], i) => (
        <span
          key={i}
          aria-hidden
          style={{
            position: 'absolute',
            width: pip,
            height: pip,
            borderRadius: '50%',
            background: '#111827',
            left: Math.round(size * (0.25 + c * 0.25) - pip / 2),
            top: Math.round(size * (0.25 + r * 0.25) - pip / 2),
          }}
        />
      ))}
    </Tag>
  );
}
