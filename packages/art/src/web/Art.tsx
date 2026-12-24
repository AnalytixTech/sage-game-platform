import React, { CSSProperties, memo } from 'react';
import type { ResolvedLook } from '@sagegames/react-headless';
import { litGround } from '../svg';
import type { Drawing, Paint } from '../svg';

export const PAINT: Paint = { filters: true };

/** A drawing at its own size, or stretched to `fill` its parent. */
export const Art = memo(function Art({ d, fill, style }: { d: Drawing; fill?: boolean; style?: CSSProperties }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={fill ? '100%' : (style?.width ?? d.w + d.pad * 2)}
      height={fill ? '100%' : (style?.height ?? d.h + d.pad * 2)}
      viewBox={`${-d.pad} ${-d.pad} ${d.w + d.pad * 2} ${d.h + d.pad * 2}`}
      preserveAspectRatio={fill ? 'none' : undefined}
      style={{ display: 'block', flex: 'none', margin: d.pad ? -d.pad : undefined, pointerEvents: 'none', overflow: 'visible', ...(fill ? { position: 'absolute', inset: 0 } : null), ...style }}
      dangerouslySetInnerHTML={{ __html: d.body }}
    />
  );
}, (a, b) => a.d.body === b.d.body && a.d.w === b.d.w && a.d.h === b.d.h && a.fill === b.fill && JSON.stringify(a.style) === JSON.stringify(b.style));

/** What a board stands on, filling its parent. */
export function Ground({ look }: { look: ResolvedLook }) {
  return <Art d={litGround(look.colors.ground)} fill />;
}

/** Text on wood or cloth, readable whatever is under it. */
export const engraved = (color: string, under: string, size: number): CSSProperties => ({
  color,
  fontSize: size,
  fontWeight: 800,
  lineHeight: 1,
  fontVariantNumeric: 'tabular-nums',
  textShadow: `0 1px 2px ${under}, 0 0 5px ${under}`,
  pointerEvents: 'none',
});
