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
  crazyEights: { colors: 'ground' | 'ink' | 'rays' | 'disc' | 'card' | 'red' | 'black' | 'back' | 'backPattern' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'backPattern' | 'disc' };
  hearts: { colors: 'ground' | 'ink' | 'gilt' | 'card' | 'red' | 'black' | 'back' | 'backPattern' | 'edging' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'backPattern' | 'cardFrame' };
  spades: { colors: 'ground' | 'ink' | 'gilt' | 'beam' | 'card' | 'red' | 'black' | 'back' | 'backPattern' | 'edging' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'backPattern' | 'cardFrame' };
  rummy: { colors: 'ground' | 'ink' | 'mat' | 'band' | 'band2' | 'card' | 'red' | 'black' | 'back' | 'backPattern' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'backPattern' };
  solitaire: { colors: 'ground' | 'ink' | 'lamp' | 'card' | 'red' | 'black' | 'back' | 'backPattern' | 'edging' | 'slot' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'backPattern' | 'cardFrame' };
  spiderSolitaire: { colors: 'ground' | 'ink' | 'web' | 'moon' | 'card' | 'red' | 'black' | 'back' | 'backPattern' | 'slot' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'backPattern' | 'moon' };
  freecell: { colors: 'ground' | 'ink' | 'ice' | 'card' | 'red' | 'black' | 'back' | 'backPattern' | 'slot' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'backPattern' };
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
  sudoku: { colors: 'ground' | 'ink' | 'flower' | 'frame' | 'line' | 'tile' | 'printed' | 'written' | 'mistake' | 'pad' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'line' };
  kakuro: { colors: 'ground' | 'ink' | 'gold' | 'slate' | 'clue' | 'tile' | 'printed' | 'mistake' | 'chosen' | 'pad' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'frame' };
  mathCage: { colors: 'ground' | 'ink' | 'grid' | 'line' | 'cage1' | 'cage2' | 'cage3' | 'cage4' | 'print' | 'chosen' | 'pad' | 'padPrint' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'measure' | 'tint' };
  nonogram: { colors: 'ground' | 'ink' | 'hoop' | 'linen' | 'line' | 'clue' | 'thread' | 'mistake' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'hoop' };
  mineField: { colors: 'ground' | 'ink' | 'hill' | 'turf' | 'turf2' | 'blade' | 'soil' | 'one' | 'two' | 'three' | 'four' | 'more' | 'flag' | 'pole' | 'mine' | 'blast' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'blades' };
  numberMerge: { colors: 'ground' | 'ink' | 'bubble' | 'number' | 'tray' | 'slot' | 'jelly1' | 'jelly2' | 'jelly3' | 'jelly4' | 'jelly5' | 'jelly6' | 'jelly7' | 'jelly8' | 'jelly9' | 'jelly10' | 'jelly11' | 'pad' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'smile' };
  slidingPuzzle: { colors: 'ground' | 'ink' | 'paper' | 'frame' | 'tray' | 'tile' | 'print' | 'home' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'screws' };
  tangram: { colors: 'ground' | 'ink' | 'fold' | 'mat' | 'outline' | 'tray' | 'piece1' | 'piece2' | 'piece3' | 'piece4' | 'piece5' | 'piece6' | 'piece7' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'folds' };
  memoryMatch: { colors: 'ground' | 'ink' | 'dots' | 'card' | 'cloth' | 'print1' | 'print2' | 'found' | 'missed' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'backPattern' };
  quizMaster: { colors: 'ground' | 'ink' | 'beam' | 'curtain' | 'frame' | 'screen' | 'bulb' | 'answer' | 'print' | 'badge' | 'badgePrint' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'bulbs' | 'curtain' };
  backgammon: { colors: 'ground' | 'ink' | 'board' | 'stitch' | 'felt' | 'lightPoint' | 'darkPoint' | 'yours' | 'theirs' | 'die' | 'pip' | 'highlight'; show: 'ground' | 'grain' | 'gloss' | 'stitch' | 'rings' | 'numbers' };
  ludo: { colors: 'ground' | 'ink' | 'board' | 'paper' | 'square' | 'star' | 'yours' | 'player2' | 'player3' | 'player4' | 'die' | 'pip' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'stars' | 'numbers' };
  snakesLadders: { colors: 'ground' | 'ink' | 'leaf' | 'board' | 'square1' | 'square2' | 'square3' | 'square4' | 'square5' | 'number' | 'ladder' | 'snake1' | 'snake2' | 'snake3' | 'yours' | 'player2' | 'player3' | 'player4' | 'die' | 'pip' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'numbers' | 'scales' };
  fiveDice: { colors: 'ground' | 'ink' | 'tray' | 'stitch' | 'paper' | 'print' | 'die' | 'pip' | 'highlight' | 'held'; show: 'ground' | 'grain' | 'gloss' | 'stitch' };
  propertyTrade: { colors: 'ground' | 'ink' | 'board' | 'street' | 'stall' | 'corner' | 'print' | 'lamp' | 'clay' | 'teal' | 'lilac' | 'lime' | 'rose' | 'sky' | 'gold' | 'house' | 'tower' | 'yours' | 'player2' | 'player3' | 'player4' | 'die' | 'pip' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'grain' | 'lamps' | 'awnings' };
  chess: { colors: 'ground' | 'ink' | 'frame' | 'lightSquare' | 'darkSquare' | 'vein' | 'white' | 'black' | 'highlight'; show: 'ground' | 'grain' | 'gloss' | 'frame' | 'outline' };
  xiangqi: { colors: 'ground' | 'ink' | 'cloud' | 'board' | 'rod' | 'line' | 'river' | 'piece' | 'red' | 'black' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'rods' | 'river' };
  chineseCheckers: { colors: 'ground' | 'ink' | 'board' | 'inlay' | 'hole' | 'yours' | 'theirs' | 'highlight'; show: 'ground' | 'gloss' | 'inlay' | 'goal' };
  fleetHunt: { colors: 'ground' | 'ink' | 'frame' | 'board' | 'chart' | 'ship' | 'fire' | 'miss' | 'highlight'; show: 'ground' | 'grain' | 'gloss' | 'frame' | 'compass' | 'grid' };
  codeBreaker: { colors: 'ground' | 'ink' | 'board' | 'slot' | 'gem1' | 'gem2' | 'gem3' | 'gem4' | 'gem5' | 'gem6' | 'gem7' | 'gem8' | 'exact' | 'near' | 'highlight'; show: 'ground' | 'grain' | 'gloss' | 'bolts' | 'facets' };
  pegSolitaire: { colors: 'ground' | 'ink' | 'board' | 'hole' | 'peg' | 'highlight'; show: 'ground' | 'grain' | 'gloss' | 'groove' };
  dominoes: { colors: 'ground' | 'ink' | 'table' | 'tile' | 'pip' | 'pin' | 'back' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'pin' };
  numberTiles: { colors: 'ground' | 'ink' | 'weave' | 'tile' | 'sun' | 'sea' | 'leaf' | 'plum' | 'star' | 'rack' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' };
  mahjongSolitaire: { colors: 'ground' | 'ink' | 'bamboo' | 'tile' | 'back' | 'pebbles' | 'pebbles2' | 'reeds' | 'stars' | 'arrows' | 'gem1' | 'gem2' | 'gem3' | 'blossom1' | 'blossom2' | 'blossom3' | 'blossom4' | 'moon' | 'gold' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' };
  wordSearch: { colors: 'ground' | 'ink' | 'fern' | 'paper' | 'print' | 'marker1' | 'marker2' | 'marker3' | 'marker4' | 'marker5' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'sheet' };
  wordRush: { colors: 'ground' | 'ink' | 'grid' | 'tray' | 'neon' | 'cube' | 'print' | 'picked' | 'pickedPrint' | 'trail' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'glow' };
  crossword: { colors: 'ground' | 'ink' | 'column' | 'ring' | 'square' | 'block' | 'word' | 'chosen' | 'pen' | 'number' | 'key' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'ring' };
  cryptogram: { colors: 'ground' | 'ink' | 'lamp' | 'paper' | 'print' | 'code' | 'solved' | 'stamp' | 'chosen' | 'key' | 'keyRim' | 'keyPrint' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'stamp' | 'lamp' | 'grain' };
  guessFive: { colors: 'ground' | 'ink' | 'frame' | 'board' | 'flap' | 'print' | 'right' | 'near' | 'nearPrint' | 'wrong' | 'wrongPrint' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'frame' | 'split' };
  hangman: { colors: 'ground' | 'ink' | 'star' | 'dusk' | 'hills' | 'river' | 'lantern' | 'out' | 'wood' | 'tassel' | 'line' | 'key' | 'keyHit' | 'keyMiss' | 'print' | 'hitPrint' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'glow' | 'stars' };
  letterHive: { colors: 'ground' | 'ink' | 'comb' | 'drip' | 'wax' | 'print' | 'honey' | 'honeyPrint' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'drips' };
  unscramble: { colors: 'ground' | 'ink' | 'steel' | 'magnet1' | 'magnet2' | 'magnet3' | 'magnet4' | 'magnet5' | 'magnet6' | 'given' | 'solved' | 'missed' | 'highlight'; show: 'ground' | 'pattern' | 'gloss' | 'handle' };
  wordGrid: { colors: 'ground' | 'ink' | 'frame' | 'square' | 'tripleWord' | 'doubleWord' | 'tripleLetter' | 'doubleLetter' | 'squarePrint' | 'tile' | 'print' | 'yours' | 'theirs' | 'rack' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'frame' | 'weave' };
  wordLadder: { colors: 'ground' | 'ink' | 'cloud' | 'dawn' | 'rope' | 'rung' | 'tile' | 'changed' | 'target' | 'print' | 'placed' | 'key' | 'highlight'; show: 'ground' | 'pattern' | 'grain' | 'gloss' | 'rope' };
}
