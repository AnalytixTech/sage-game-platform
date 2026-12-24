import type { ArtPack, GameDesign } from '@sagegames/react-headless';
import { ayoDesign } from './designs/ayo';
import { draughtsDesign } from './designs/draughts';
import { whotDesign } from './designs/whot';
import { materials } from './materials';

type Drawn = Pick<GameDesign, 'Board' | 'Ground'>;

/** The designs, with one platform's boards. */
export function makePack(drawn: { ayo: Drawn; draughts: Drawn; whot: Drawn }, problem?: string): ArtPack {
  const games: GameDesign[] = [
    { ...ayoDesign, ...drawn.ayo },
    { ...draughtsDesign, ...drawn.draughts },
    { ...whotDesign, ...drawn.whot },
  ];
  return { games: Object.fromEntries(games.map((g) => [g.gameId, g])), materials, problem };
}
