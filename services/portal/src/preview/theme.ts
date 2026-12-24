import { createTheme, mergeTheme, presets, SageTheme } from '@sagegames/react';
import { createThemeOptions, StudioState, themeOverrides } from '../themeExport';

/** The theme the studio settings describe (same maths the SDK does). */
export function buildTheme(s: StudioState): SageTheme {
  const base = s.base === 'brand' ? createTheme(createThemeOptions(s) as unknown as Parameters<typeof createTheme>[0]) : presets[s.preset];
  return mergeTheme(base, themeOverrides(s));
}
