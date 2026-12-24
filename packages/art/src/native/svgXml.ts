import type { ComponentType } from 'react';

export type SvgXmlType = ComponentType<{ xml: string; width: number | string; height: number | string }>;

/** react-native-svg, when the app has it (Expo apps do). Metro treats a require inside try as optional. */
export const SvgXml: SvgXmlType | null = (() => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('react-native-svg').SvgXml ?? null;
  } catch {
    return null;
  }
})();
