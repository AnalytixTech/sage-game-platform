/** The names each game's design uses, for `graphics.games` (see docs/DESIGN_GUIDE.md). */
export interface GameLookNames {
  ayo: {
    colors: 'ground' | 'ink' | 'board' | 'pit' | 'inlay' | 'seed' | 'highlight' | 'capture';
    show: 'ground' | 'grain' | 'inlay' | 'numbers' | 'storeSeeds' | 'hand';
  };
  draughts: {
    colors: 'ground' | 'ink' | 'board' | 'lightSquare' | 'darkSquare' | 'yours' | 'theirs' | 'tray' | 'crown' | 'highlight';
    show: 'ground' | 'grain' | 'gloss' | 'rings' | 'trays' | 'lastMove';
  };
  whot: {
    colors: 'ground' | 'ink' | 'line' | 'card' | 'shape' | 'back' | 'backPattern' | 'highlight';
    show: 'ground' | 'grain' | 'line' | 'cardFrame' | 'backPattern' | 'fan';
  };
  ticTacToe: { colors: 'ground' | 'ink' | 'frame' | 'board' | 'chalk' | 'yours' | 'theirs' | 'highlight'; show: 'ground' | 'grain' | 'gloss' | 'frame' | 'dust' };
  fiveInARow: { colors: 'ground' | 'ink' | 'wash' | 'board' | 'line' | 'yours' | 'theirs' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'stars' };
  dropFour: { colors: 'ground' | 'ink' | 'board' | 'hole' | 'yours' | 'theirs' | 'highlight'; show: 'ground' | 'gloss' | 'rims' | 'feet' };
  reversi: { colors: 'ground' | 'ink' | 'frame' | 'board' | 'yours' | 'theirs' | 'highlight'; show: 'ground' | 'grain' | 'gloss' | 'lines' };
  go: { colors: 'ground' | 'ink' | 'mat' | 'board' | 'line' | 'black' | 'white' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'stars' | 'shell' };
  hex: { colors: 'ground' | 'ink' | 'tile' | 'yours' | 'theirs' | 'highlight'; show: 'ground' | 'sides' | 'glaze' };
  dotsBoxes: { colors: 'ground' | 'ink' | 'paper' | 'ruling' | 'margin' | 'dots' | 'yours' | 'theirs' | 'highlight'; show: 'ground' | 'grain' | 'ruling' | 'margin' };
  tsoroYematatu: { colors: 'ground' | 'ink' | 'board' | 'line' | 'yours' | 'theirs' | 'highlight'; show: 'ground' | 'grain' | 'gloss' | 'holes' };
  dara: { colors: 'ground' | 'ink' | 'cloth' | 'frame' | 'board' | 'hole' | 'yours' | 'theirs' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'frame' };
  morabaraba: { colors: 'ground' | 'ink' | 'grass' | 'board' | 'patch' | 'line' | 'yours' | 'theirs' | 'horn' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'patches' };
  fanorona: { colors: 'ground' | 'ink' | 'board' | 'inlay' | 'yours' | 'theirs' | 'highlight'; show: 'ground' | 'grain' | 'gloss' | 'border' | 'veins' };
  nineMensMorris: { colors: 'ground' | 'ink' | 'board' | 'inlay' | 'yours' | 'theirs' | 'highlight'; show: 'ground' | 'grain' | 'gloss' | 'border' | 'rings' };
  tsoro: { colors: 'ground' | 'ink' | 'board' | 'hole' | 'yours' | 'theirs' | 'highlight'; show: 'ground' | 'grain' | 'gloss' | 'line' };
  chess: { colors: 'ground' | 'ink' | 'frame' | 'lightSquare' | 'darkSquare' | 'vein' | 'white' | 'black' | 'highlight'; show: 'ground' | 'grain' | 'gloss' | 'frame' | 'outline' };
  xiangqi: { colors: 'ground' | 'ink' | 'cloud' | 'board' | 'rod' | 'line' | 'river' | 'piece' | 'red' | 'black' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'rods' | 'river' };
  chineseCheckers: { colors: 'ground' | 'ink' | 'board' | 'inlay' | 'hole' | 'yours' | 'theirs' | 'highlight'; show: 'ground' | 'gloss' | 'inlay' | 'goal' };
  fleetHunt: { colors: 'ground' | 'ink' | 'frame' | 'board' | 'chart' | 'ship' | 'fire' | 'miss' | 'highlight'; show: 'ground' | 'grain' | 'gloss' | 'frame' | 'compass' | 'grid' };
  codeBreaker: { colors: 'ground' | 'ink' | 'board' | 'slot' | 'gem1' | 'gem2' | 'gem3' | 'gem4' | 'gem5' | 'gem6' | 'gem7' | 'gem8' | 'exact' | 'near' | 'highlight'; show: 'ground' | 'grain' | 'gloss' | 'bolts' | 'facets' };
  pegSolitaire: { colors: 'ground' | 'ink' | 'board' | 'hole' | 'peg' | 'highlight'; show: 'ground' | 'grain' | 'gloss' | 'groove' };
}
