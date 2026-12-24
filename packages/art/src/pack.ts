import type { ArtPack, GameDesign } from '@sagegames/react-headless';
import { ayoDesign } from './designs/ayo';
import { draughtsDesign } from './designs/draughts';
import { whotDesign } from './designs/whot';
import { partsDesigns } from './games';
import { materials } from './materials';
import { ArtView, partsGame } from './parts';
import type { Paint } from './svg';

type Drawn = Pick<GameDesign, 'Board' | 'Ground'>;

/** The designs, with one platform's boards, and its way of showing the parts of the other games. */
export function makePack(drawn: { ayo: Drawn; draughts: Drawn; whot: Drawn }, platform: { Art: ArtView; paint: Paint; problem?: string }): ArtPack {
  const games: GameDesign[] = [
    { ...ayoDesign, ...drawn.ayo },
    { ...draughtsDesign, ...drawn.draughts },
    { ...whotDesign, ...drawn.whot },
    ...partsDesigns.map((design) => partsGame(design, platform.Art, platform.paint)),
  ];
  return { games: Object.fromEntries(games.map((g) => [g.gameId, g])), materials, problem: platform.problem };
}
