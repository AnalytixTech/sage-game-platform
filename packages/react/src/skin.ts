import type { CSSProperties } from 'react';

/** The box of a part that a skin draws: no paint of its own, and holding what lies behind its content. */
export const bare: CSSProperties = { background: 'none', border: 'none', boxShadow: 'none', position: 'relative', isolation: 'isolate' };
