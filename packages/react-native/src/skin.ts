import { createElement, useState } from 'react';
import { LayoutChangeEvent, View } from 'react-native';
import type { PartOptions, Skin } from '@sagegames/react-headless';

/** The box of a part that a skin draws: no paint of its own. */
export const bare = { backgroundColor: 'transparent', borderWidth: 0 } as const;

/** One part drawn under a box whose size only the layout knows, such as a button around a sentence. Put it first in the box. */
export function Backing({ skin, name, o }: { skin: Skin; name: string; o?: PartOptions }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => setBox((b) => (b.w === layout.width && b.h === layout.height ? b : { w: layout.width, h: layout.height }));
  return createElement(View, { onLayout, pointerEvents: 'none', style: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } }, box.w && box.h ? skin.behind(name, box.w, box.h, o) : null);
}
