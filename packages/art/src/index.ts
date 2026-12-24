/**
 * Richer graphics for SageGames, on the web. React Native apps get src/native.ts under the same name.
 *
 *   import { richArt } from '@sagegames/art';
 *   <SageGameProvider graphics={{ level: 'rich', art: richArt }} />
 */
import type { ArtPack } from '@sagegames/react-headless';
import { makePack } from './pack';
import { Art, Ground, PAINT } from './web/Art';
import { AyoBoard } from './web/ayo';
import { DraughtsBoard } from './web/draughts';
import { WhotGround, WhotTable } from './web/whot';

export const richArt: ArtPack = /* @__PURE__ */ makePack({
  ayo: { Board: AyoBoard, Ground },
  draughts: { Board: DraughtsBoard, Ground },
  whot: { Board: WhotTable, Ground: WhotGround },
}, { Art, paint: PAINT });

export { materials } from './materials';
