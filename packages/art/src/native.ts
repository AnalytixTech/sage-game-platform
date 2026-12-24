/**
 * Richer graphics for SageGames, in React Native (needs react-native-svg). Apps import it from
 * '@sagegames/art': Metro picks this file by itself.
 */
import type { ArtPack } from '@sagegames/react-headless';
import { makePack } from './pack';
import { Art, Ground, PAINT, problem } from './native/Art';
import { AyoBoard } from './native/ayo';
import { DraughtsBoard } from './native/draughts';
import { WhotTable } from './native/whot';

export const richArt: ArtPack = /* @__PURE__ */ makePack({ ayo: { Board: AyoBoard, Ground }, draughts: { Board: DraughtsBoard, Ground }, whot: { Board: WhotTable, Ground } }, { Art, paint: PAINT, problem });

export { materials } from './materials';
