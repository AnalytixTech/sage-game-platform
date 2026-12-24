import React, { CSSProperties, memo } from 'react';
import type { ResolvedLook } from '@sagegames/react-headless';
import { litGround } from '../svg';
import type { Drawing, Paint } from '../svg';

export const PAINT: Paint = { filters: true };

/** A drawing at its own size, or filling its parent: stretched (`fill`) or cropped (`cover`). */
export const Art = memo(function Art({ d, fill, cover, behind, style }: { d: Drawing; fill?: boolean; cover?: boolean; behind?: boolean; style?: CSSProperties }) {
  const whole = fill || cover;
  // A margin would collapse through the parent and move it, so the drawing reaches past its box instead.
  const pad = style ? d.pad : 0;
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={whole ? '100%' : (style?.width ?? d.w + pad * 2)}
      height={whole ? '100%' : (style?.height ?? d.h + pad * 2)}
      viewBox={`${-pad} ${-pad} ${d.w + pad * 2} ${d.h + pad * 2}`}
      preserveAspectRatio={fill ? 'none' : cover ? 'xMidYMid slice' : undefined}
      style={{ display: 'block', flex: 'none', margin: pad ? -pad : undefined, pointerEvents: 'none', overflow: 'visible', ...(whole ? { position: 'absolute', inset: 0 } : behind ? { position: 'absolute', left: 0, top: 0, zIndex: -1 } : null), ...style }}
      dangerouslySetInnerHTML={{ __html: d.body }}
    />
  );
}, (a, b) => a.d.body === b.d.body && a.d.w === b.d.w && a.d.h === b.d.h && a.fill === b.fill && a.cover === b.cover && a.behind === b.behind && JSON.stringify(a.style) === JSON.stringify(b.style));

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
