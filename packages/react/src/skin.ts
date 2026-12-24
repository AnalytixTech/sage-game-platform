import { createElement, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { PartOptions, Skin } from '@sagegames/react-headless';

/** The box of a part that a skin draws: no paint of its own, and holding what lies behind its content. */
export const bare: CSSProperties = { background: 'none', border: 'none', boxShadow: 'none', position: 'relative', isolation: 'isolate' };

/** One part drawn under a box whose size only the page knows, such as a button around a sentence. The box needs `bare`. */
export function Backing({ skin, name, o }: { skin: Skin; name: string; o?: PartOptions }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setBox((b) => (b.w === el.offsetWidth && b.h === el.offsetHeight ? b : { w: el.offsetWidth, h: el.offsetHeight }));
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return createElement('span', { ref, 'aria-hidden': true, style: { position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none' } }, box.w && box.h ? skin.draw(name, box.w, box.h, o) : null);
}
