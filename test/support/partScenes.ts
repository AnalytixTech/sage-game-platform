/** The parts each game asks its design for, as its views ask for them: [part, width, height, options]. */
import type { PartOptions } from '@sagegames/react-headless';

export type Scene = [part: string, w: number, h: number, o?: PartOptions][];

const points = { lines: 'M30 30L320 30M30 30L30 320M30 320L320 320', spots: '30 30;320 30;30 320;320 320', cell: 60 };
const board: Scene[number] = ['board', 350, 350, points];
const pieces: Scene = [['piece', 40, 40, { mine: true }], ['piece', 40, 40, { mine: false }]];

const cards: Scene = [...['AS', '8H', '10D', 'QC', 'KH'].map((c): Scene[number] => ['card', 60, 84, { rank: c.slice(0, -1), suit: c.slice(-1) }]), ['card', 60, 84, { rank: '4', suit: 'S', dim: true }], ['back', 60, 84]];
const slots: Scene = [['slot', 60, 84, { on: false }], ['slot', 60, 84, { on: true }]];

/** Colours that a game's view uses itself, for text and panels, so no drawing shows them. */
export const VIEW_COLORS: Record<string, string[]> = { fiveDice: ['paper', 'print', 'held'], propertyTrade: ['print'], wordSearch: ['print', 'marker1', 'marker2', 'marker3', 'marker4', 'marker5'], wordRush: ['print', 'pickedPrint', 'trail'], crossword: ['word', 'chosen', 'pen', 'number'], cryptogram: ['paper', 'print', 'code', 'solved', 'chosen', 'keyPrint'], guessFive: ['print', 'nearPrint', 'wrongPrint'], hangman: ['print', 'hitPrint', 'line'], letterHive: ['print', 'honeyPrint'], wordGrid: ['squarePrint', 'print'], wordLadder: ['print'], sudoku: ['printed', 'written', 'mistake'], kakuro: ['clue', 'printed', 'mistake', 'chosen'], mathCage: ['print', 'padPrint', 'chosen'], nonogram: ['clue'], mineField: ['one', 'two', 'three', 'four', 'more'], numberMerge: ['number'], slidingPuzzle: ['print'], tangram: ['outline', 'piece1', 'piece2', 'piece3', 'piece4', 'piece5', 'piece6', 'piece7'], quizMaster: ['print', 'badge', 'badgePrint'] };

export const PART_SCENES: Record<string, Scene> = {
  tsoroYematatu: [board, ...pieces],
  dara: [board, ...pieces],
  morabaraba: [board, ...pieces],
  fanorona: [board, ...pieces],
  nineMensMorris: [board, ...pieces],
  tsoro: [['board', 350, 180], ['hole', 40, 40], ['pebbles', 40, 40, { n: 5, mine: true, seed: 1 }], ['pebbles', 40, 40, { n: 9, mine: false, seed: 2 }]],
  pegSolitaire: [board, pieces[0]],
  ticTacToe: [['board', 340, 340], ['mark', 80, 80, { mine: true }], ['mark', 80, 80, { mine: false }]],
  fiveInARow: [['board', 350, 350, { n: 15 }], ...[0, 1, 2].map((seed): Scene[number] => ['piece', 24, 24, { mine: seed > 0, seed }])],
  dropFour: [['board', 350, 300], ['hole', 40, 40], ...pieces],
  reversi: [['board', 350, 350, { pad: 9 }], ...pieces],
  go: [['board', 350, 350, { n: 9, stars: '20 24 40' }], ['piece', 36, 36, { black: true }], ['piece', 36, 36, { black: false }]],
  hex: [['board', 350, 240, { n: 11, cell: 20, pad: 12 }], ['tile', 30, 35], ['tile', 30, 35, { who: 'you', glow: true }], ['tile', 30, 35, { who: 'cpu' }]],
  dotsBoxes: [['board', 350, 350], ['line', 90, 7, { mine: true, seed: 1 }], ['line', 7, 90, { mine: false, seed: 2 }], ['box', 60, 60, { mine: true, seed: 0 }], ['dot', 12, 12]],
  chess: [['board', 350, 350], ...[1, 2, 3, 4, 5, 6].map((kind): Scene[number] => ['piece', 40, 40, { kind, white: kind % 2 === 0 }])],
  xiangqi: [['board', 350, 389], ['piece', 36, 36, { face: '車', red: true }], ['piece', 36, 36, { face: '將', red: false }]],
  chineseCheckers: [['board', 350, 400, points], ...pieces],
  fleetHunt: [['board', 350, 350], ['ship', 140, 35, { down: false, sunk: false }], ['ship', 35, 105, { down: true, sunk: true }], ['miss', 30, 30], ['hit', 30, 30, { sunk: false }], ['hit', 30, 30, { sunk: true }], ['aim', 25, 25]],
  codeBreaker: [['board', 200, 350], ['row', 180, 30], ['hole', 28, 28], ...Array.from({ length: 8 }, (_, i): Scene[number] => ['gem', 30, 30, { i }]), ...['exact', 'near', 'none'].map((kind): Scene[number] => ['mark', 9, 9, { kind }])],
  backgammon: [['board', 350, 300], ['piece', 26, 26, { mine: true }], ['piece', 26, 26, { mine: false }], ['piece', 26, 8, { mine: true, side: true }], ['die', 40, 40, { n: 5 }]],
  ludo: [['board', 350, 350, { playing: '0 2' }], ...[0, 1, 2, 3].map((who): Scene[number] => ['pawn', 24, 30, { who, n: who + 1 }]), ['die', 40, 40, { n: 5 }]],
  snakesLadders: [['board', 350, 350, { ladders: '6 25;40 59;63 81', snakes: '17 4;54 34;87 24' }], ...[0, 1, 2, 3].map((who): Scene[number] => ['pawn', 24, 30, { who }]), ['die', 40, 40, { n: 5 }]],
  fiveDice: [['tray', 350, 120], ['die', 50, 50, { n: 5 }], ['die', 50, 50, { n: 6 }]],
  propertyTrade: [['board', 350, 350], ...[0, 1, 2, 3, 4, 5, 6, 7].map((group): Scene[number] => ['space', 50, 40, { side: group % 4, group, closed: group === 3 }]), ['space', 50, 50, { corner: true }], ['house', 12, 12], ['house', 14, 16, { tower: true }], ...[0, 1, 2, 3].map((who): Scene[number] => ['pawn', 20, 26, { who }]), ['die', 40, 40, { n: 5 }]],
  dominoes: [['table', 350, 200], ['tile', 40, 80, { a: 6, b: 3 }], ['tile', 80, 40, { a: 5, b: 0, glow: true }], ['back', 20, 40]],
  numberTiles: [...[0, 1, 2, 3, 4].map((suit): Scene[number] => ['tile', 36, 48, { suit, n: suit + 3 }]), ['tile', 36, 48, { suit: 4, n: 0, star: true }], ['rack', 350, 120, { rows: 2, step: 58, top: 8 }]],
  mahjongSolitaire: [...['pebbles', 'reeds', 'stars', 'arrows'].flatMap((kind): Scene => [1, 5, 9].map((rank) => ['tile', 40, 54, { kind, rank, depth: 4 }])), ...[1, 2, 3].map((rank): Scene[number] => ['tile', 40, 54, { kind: 'gems', rank, depth: 4 }]), ...[1, 2, 3, 4].flatMap((rank): Scene => ['blossoms', 'moons'].map((kind) => ['tile', 40, 54, { kind, rank, depth: 4, blocked: rank === 4, ring: rank === 3 }]))],
  crazyEights: [...cards, ['disc', 200, 200]],
  hearts: cards,
  spades: cards,
  rummy: cards,
  solitaire: [...cards, ...slots],
  spiderSolitaire: [...cards, ...slots],
  freecell: [...cards, ...slots],
  wordSearch: [['page', 350, 350]],
  wordRush: [['tray', 350, 350], ['cube', 70, 70, { on: false }], ['cube', 70, 70, { on: true }]],
  crossword: [['grid', 350, 350, { n: 9, blocks: '4 13 40 67 76' }], ['key', 32, 38]],
  cryptogram: [['stamp', 46, 46], ['key', 32, 38], ['key', 48, 38]],
  guessFive: [['board', 330, 390], ...['', 'place', 'elsewhere', 'absent'].flatMap((mark): Scene => [['flap', 56, 56, { mark, now: !mark }], ['key', 32, 38, { mark }]])],
  hangman: [['lantern', 44, 79, { lit: true }], ['lantern', 44, 79, { lit: false }], ...['', 'hit', 'miss'].map((state): Scene[number] => ['key', 32, 38, { state }])],
  letterHive: [['cell', 90, 104, { middle: true }], ['cell', 90, 104, { middle: false }]],
  unscramble: [...[0, 1, 2, 3, 4, 5].map((i): Scene[number] => ['magnet', 56, 56, { letter: 'ABCMEF'[i], i, used: i === 5 }]), ...['empty', 'typed', 'given', 'solved', 'missed'].map((look): Scene[number] => ['slot', 56, 56, { look }])],
  wordGrid: [['board', 340, 340, { n: 15, w3: '0 7 14', w2: '16 28', l3: '20 24', l2: '3 11' }], ...['', 'you', 'cpu', 'chosen', 'swap'].map((edge): Scene[number] => ['tile', 44, 44, { edge }]), ['rack', 340, 18]],
  wordLadder: [['rope', 14, 300], ['rung', 260, 52], ['rung', 260, 52, { ghost: true }], ...['plain', 'changed', 'placed', 'target', 'draft', 'empty'].map((tone): Scene[number] => ['tile', 44, 44, { tone }]), ['key', 32, 38], ['key', 48, 38, { go: true }]],
  sudoku: [['board', 350, 350, { n: 9, bw: 3, bh: 3, pad: 10 }], ['pad', 60, 56]],
  kakuro: [['board', 350, 350, { n: 5, pad: 9, walls: '0 1 2 5 10', clues: '1 2 5 10' }], ['pad', 60, 48]],
  mathCage: [['board', 350, 350, { n: 4, pad: 12, cells: '11001 11110 21011 31101 10011 20101 20010 41101 31111 40001 41010 10111 21011 20110 31011 31110' }], ['pad', 60, 54]],
  nonogram: [['board', 340, 340, { cols: 10, rows: 10, left: 90, top: 90, size: 24 }], ['stitch', 24, 24, { wrong: false }], ['stitch', 24, 24, { wrong: true }]],
  mineField: [['field', 350, 350, { n: 5, pad: 7, size: 67, shut: '1110011000111111000011111' }], ['flag', 30, 30, { wrong: false }], ['flag', 30, 30, { wrong: true }], ['mine', 30, 30, { hit: false }], ['mine', 30, 30, { hit: true }]],
  numberMerge: [['tray', 350, 350, { n: 4, gap: 9, size: 76 }], ...Array.from({ length: 11 }, (_, i): Scene[number] => ['jelly', 76, 76, { k: i + 1 }]), ['pad', 44, 44]],
  slidingPuzzle: [['frame', 350, 350], ['tile', 80, 80, { home: false }], ['tile', 80, 80, { home: true }], ['edge', 80, 80]],
  tangram: [['mat', 350, 357, { top: 292 }]],
  memoryMatch: [['back', 80, 96], ...['', 'found', 'missed'].map((state): Scene[number] => ['face', 80, 96, { state }])],
  quizMaster: [['screen', 350, 120], ['answer', 350, 60]],
};
