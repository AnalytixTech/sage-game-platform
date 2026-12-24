import React, { memo } from 'react';
import { StyleProp, TextStyle, View, ViewStyle } from 'react-native';
import type { ResolvedLook, SageTheme } from '@sagegames/react-headless';
import { litGround } from '../svg';
import type { Drawing, Paint } from '../svg';
import { SvgXml } from './svgXml';

/** react-native-svg has no texture filters, so grain is drawn as lines. */
export const PAINT: Paint = { filters: false };

export const problem = SvgXml ? undefined : 'react-native-svg is not installed. Add it to the app (npx expo install react-native-svg) and build the app again.';

const FILL: ViewStyle = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 };

/** A drawing at its own size (or `size`), or filling its parent: stretched (`fill`) or cropped (`cover`). */
export const Art = memo(function Art({ d, fill, cover, behind, size, style }: { d: Drawing; fill?: boolean; cover?: boolean; behind?: boolean; size?: number; style?: StyleProp<ViewStyle> }) {
  if (!SvgXml) return null;
  const whole = fill || cover;
  const [w, h] = [d.w + d.pad * 2, d.h + d.pad * 2];
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-d.pad} ${-d.pad} ${w} ${h}"${fill ? ' preserveAspectRatio="none"' : cover ? ' preserveAspectRatio="xMidYMid slice"' : ''}>${d.body}</svg>`;
  return (
    <View pointerEvents="none" style={[whole ? FILL : behind ? { position: 'absolute', left: -d.pad, top: -d.pad, width: w, height: h } : { width: size ?? w, height: size ?? h, margin: d.pad ? -d.pad : 0 }, style]}>
      <SvgXml xml={xml} width={whole ? '100%' : (size ?? w)} height={whole ? '100%' : (size ?? h)} />
    </View>
  );
}, (a, b) => a.d.body === b.d.body && a.d.w === b.d.w && a.d.h === b.d.h && a.size === b.size && a.cover === b.cover && a.behind === b.behind && JSON.stringify(a.style) === JSON.stringify(b.style));

/** What a board stands on, filling its parent. */
export function Ground({ look }: { look: ResolvedLook }) {
  return <Art d={litGround(look.colors.ground)} fill />;
}

/** Text on wood or cloth, readable whatever is under it. */
export const engraved = (theme: SageTheme, color: string, under: string, size: number): TextStyle => ({
  color,
  fontSize: size,
  ...(theme.fonts.bold ? { fontFamily: theme.fonts.bold } : { fontWeight: '800' }),
  fontVariant: ['tabular-nums'],
  textShadowColor: under,
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 4,
});
