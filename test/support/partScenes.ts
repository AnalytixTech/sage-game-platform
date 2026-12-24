/** The parts each game asks its design for, as its views ask for them: [part, width, height, options]. */
import type { PartOptions } from '@sagegames/react-headless';

export type Scene = [part: string, w: number, h: number, o?: PartOptions][];

const points = { lines: 'M30 30L320 30M30 30L30 320M30 320L320 320', spots: '30 30;320 30;30 320;320 320', cell: 60 };
const board: Scene[number] = ['board', 350, 350, points];
const pieces: Scene = [['piece', 40, 40, { mine: true }], ['piece', 40, 40, { mine: false }]];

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
};
