/** Mahjong Solitaire: how to play, events, the status line and playback, for the web and React Native views. */
import { MAHJONG_SOLITAIRE_GAME_ID, mahjongCanShuffle, mahjongFace, mahjongFacesMatch, mahjongIsFree, MahjongSolitaireState } from '@sagegames/game-mahjong-solitaire';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, type FrameBuilder } from '../playback';

export const mahjongSolitaireGuide: GameGuide = {
  goal: 'Clear every tile from the table by taking matching pairs.',
  steps: [
    { title: 'Free tiles', text: 'A tile is free when nothing lies on top of it and its left or right side is open. Only free tiles can be taken.' },
    { title: 'Pairs', text: 'Tap two free tiles with the same picture to take them both. Every blossom matches every other blossom, and every moon matches every other moon.' },
    { title: 'Plan ahead', text: 'Take tiles that free others first: the top of a stack and the ends of long rows. Taking two of a kind too early can leave the other two blocked.' },
    { title: 'Help', text: 'Hint shows a pair you can take, Undo puts the last pair back, and Shuffle mixes the tiles left on the table. Each costs a few points.' },
    { title: 'Your first game', text: 'Look for the free tiles: they show bright, the blocked ones are dimmed. Easy tables have about fifty tiles, hard ones 144.' },
  ],
  switches: {
    'shuffles=true': { title: 'Shuffles allowed', text: 'When no pair is left, or whenever you like, you may mix the tiles left on the table, up to three times a game.' },
    'shuffles=false': { title: 'No shuffles', text: 'In this game you can’t mix the tiles. If no pair is left, the game ends, so think before each pair (Undo still works until then).' },
  },
};

/** The game's own words; a language pack can replace any of them (labels.gameText). */
export const mahjongSolitaireText = {
  pickTile: 'Tap a free tile.',
  pickMatch: 'Now tap a free tile with the same picture.',
  hintShown: 'Hint: the two glowing tiles make a pair.',
  stuck: 'No pairs left. Shuffle the tiles, or undo a pair.',
  stuckNoShuffle: 'No pairs left.',
  lost: 'No pairs left and no shuffles: the game is over.',
  cleared: 'Table cleared!',
  shuffle: 'Shuffle',
  shufflesLeft: 'Shuffles left',
  undo: 'Undo',
  pairsLeft: 'Pairs left',
  board: 'Tile table',
  tile: '{name}, layer {layer}',
  free: 'free',
  blocked: 'blocked',
  selectedTile: 'selected',
  pebbles: 'Pebbles {n}',
  reeds: 'Reeds {n}',
  stars: 'Stars {n}',
  arrow1: 'North arrow',
  arrow2: 'East arrow',
  arrow3: 'South arrow',
  arrow4: 'West arrow',
  gem1: 'Ruby',
  gem2: 'Emerald',
  gem3: 'Sapphire',
  blossom: 'Blossom {n}',
  moon: 'Moon {n}',
};

export type MahjongSolitaireText = typeof mahjongSolitaireText;

export const mahjongSolitaireWords = (labels: Pick<SageLabels, 'gameText'>) => gameText(labels, MAHJONG_SOLITAIRE_GAME_ID, mahjongSolitaireText);

/** A tile's name for screen readers ("Reeds 4", "Ruby"). */
export function mahjongFaceName(face: number, words: MahjongSolitaireText, locale = 'en'): string {
  const { suit, rank } = mahjongFace(face);
  switch (suit) {
    case 'pebbles':
    case 'reeds':
    case 'stars':
      return fmt(locale, words[suit], { n: rank });
    case 'arrows':
      return words[`arrow${rank}` as 'arrow1'];
    case 'gems':
      return words[`gem${rank}` as 'gem1'];
    case 'blossoms':
      return fmt(locale, words.blossom, { n: rank });
    case 'moons':
      return fmt(locale, words.moon, { n: rank });
  }
}

/** Pairs taken (cleared and scored), a hint, and the end of the game. */
export const mahjongSolitaireEvents: EventDetector<MahjongSolitaireState> = (prev, next) => {
  const events: GameEvent[] = [];
  if (next.history.length > prev.history.length) {
    const last = next.history[next.history.length - 1];
    events.push({ kind: 'cleared', cells: [last.a, last.b] }, { kind: 'scored', points: next.score - prev.score });
  }
  if (next.hint && next.hintsUsed > prev.hintsUsed) events.push({ kind: 'hint', cell: next.hint[0] });
  if (next.completed && !prev.completed) events.push({ kind: 'solved' }, { kind: 'complete' });
  else if (next.lost && !prev.lost) events.push({ kind: 'badGuess' }, { kind: 'complete' });
  return events;
};

/** The line under the table: what to do now. `selected` is the tile the player has tapped, if any. */
export function mahjongSolitaireStatus(state: MahjongSolitaireState, selected: number | null, labels: Pick<SageLabels, 'gameText'>): string {
  const words = mahjongSolitaireWords(labels);
  if (state.completed) return words.cleared;
  if (state.lost) return words.lost;
  if (state.stuck) return mahjongCanShuffle(state) ? words.stuck : words.stuckNoShuffle;
  if (selected !== null) return words.pickMatch;
  if (state.hint) return words.hintShown;
  return words.pickTile;
}

/** A pair being taken: both tiles shown going, then the table without them. */
export const mahjongSolitaireFrames: FrameBuilder<MahjongSolitaireState> = (prev, next) => {
  if (next.history.length !== prev.history.length + 1) return null;
  const last = next.history[next.history.length - 1];
  if (prev.faces[last.a] !== last.fa || prev.faces[last.b] !== last.fb) return null;
  return [
    { state: prev, ms: PLAYBACK_MS.capture, by: 'you', doomed: [last.a, last.b] },
    { state: next, ms: 0, by: 'you' },
  ];
};

// ---------------------------------------------------------------- tile art

/** A tile face is drawn in a 40 × 52 box. */
export const MAHJONG_FACE_BOX = { width: 40, height: 52 } as const;
/** Tile height over width, for the views. */
export const MAHJONG_TILE_ASPECT = 1.3;

const PIPS: Record<number, Array<[number, number]>> = {
  1: [[20, 26]],
  2: [[20, 15], [20, 37]],
  3: [[11, 12], [20, 26], [29, 40]],
  4: [[12, 15], [28, 15], [12, 37], [28, 37]],
  5: [[11, 12], [29, 12], [20, 26], [11, 40], [29, 40]],
  6: [[12, 11], [28, 11], [12, 26], [28, 26], [12, 41], [28, 41]],
  7: [[10, 10], [20, 10], [30, 10], [12, 27], [28, 27], [12, 42], [28, 42]],
  8: [[12, 9], [28, 9], [12, 20], [28, 20], [12, 32], [28, 32], [12, 43], [28, 43]],
  9: [[10, 11], [20, 11], [30, 11], [10, 26], [20, 26], [30, 26], [10, 41], [20, 41], [30, 41]],
};

const INK = { teal: '#0f766e', green: '#15803d', red: '#b91c1c', blue: '#1d4ed8', navy: '#1e3a8a', gold: '#b45309', plum: '#7e22ce' } as const;
const GEMS = ['#dc2626', '#16a34a', '#2563eb'];
const PETALS = ['#db2777', '#ea580c', '#7c3aed', '#0891b2'];

/** Fixed SVG markup for a tile face (no data from outside goes in), for a 0 0 40 52 view box. */
export function mahjongFaceSvg(face: number): string {
  const { suit, rank } = mahjongFace(face);
  const corner = (n: number | string, color: string) => `<text x="35" y="10" font-size="8" font-weight="700" text-anchor="middle" fill="${color}" font-family="sans-serif">${n}</text>`;
  switch (suit) {
    case 'pebbles': {
      const r = rank <= 2 ? 6.5 : rank <= 6 ? 5 : 4.2;
      return PIPS[rank].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${i % 2 ? INK.blue : INK.teal}" stroke-width="2.2"/><circle cx="${x}" cy="${y}" r="${(r / 2.6).toFixed(1)}" fill="${INK.red}"/>`).join('');
    }
    case 'reeds': {
      const h = rank <= 3 ? 12 : 9;
      return PIPS[rank].map(([x, y]) => `<rect x="${x - 2.5}" y="${y - h / 2}" width="5" height="${h}" rx="2.5" fill="${INK.green}"/><path d="M${x - 2.5} ${y}h5" stroke="#fbf7ec" stroke-width="1"/>`).join('');
    }
    case 'stars':
      return `<text x="20" y="38" font-size="26" font-weight="700" text-anchor="middle" fill="${INK.red}" font-family="sans-serif">${rank}</text><path d="M20 6l2 4.2 4.6.6-3.4 3.2.9 4.6-4.1-2.3-4.1 2.3.9-4.6-3.4-3.2 4.6-.6z" fill="${INK.gold}"/>`;
    case 'arrows': {
      const angle = (rank - 1) * 90;
      return `<circle cx="20" cy="27" r="14" fill="none" stroke="${INK.navy}" stroke-width="2.2"/><path d="M20 37V17M13 24l7-7 7 7" fill="none" stroke="${INK.navy}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" transform="rotate(${angle} 20 27)"/>`;
    }
    case 'gems':
      return `<path d="M20 10L32 24 20 44 8 24z" fill="${GEMS[rank - 1]}"/><path d="M8 24h24M20 10l-5 14 5 20 5-20z" fill="none" stroke="#ffffff" stroke-opacity="0.7" stroke-width="1.2"/>`;
    case 'blossoms': {
      const color = PETALS[rank - 1];
      const petals = [0, 72, 144, 216, 288]
        .map((a) => `<ellipse cx="20" cy="17" rx="5" ry="8" fill="${color}" transform="rotate(${a} 20 27)"/>`)
        .join('');
      return `${petals}<circle cx="20" cy="27" r="4" fill="${INK.gold}"/>${corner(rank, color)}`;
    }
    case 'moons': {
      // Crescent, half, gibbous and full, lit from the right.
      const lit = [
        'M20 15A12 12 0 0 1 20 39A8 12 0 0 0 20 15Z',
        'M20 15A12 12 0 0 1 20 39Z',
        'M20 15A12 12 0 0 1 20 39A6 12 0 0 1 20 15Z',
        'M20 15A12 12 0 0 1 20 39A12 12 0 0 1 20 15Z',
      ][rank - 1];
      return `<circle cx="20" cy="27" r="12" fill="${INK.navy}"/><path d="${lit}" fill="${INK.gold}"/><circle cx="20" cy="27" r="12" fill="none" stroke="${INK.navy}" stroke-width="1.5"/>${corner(rank, INK.plum)}`;
    }
  }
}

/** A short text stand-in for a face (React Native without react-native-svg): symbol and number. */
export function mahjongFaceShort(face: number): { text: string; color: string } {
  const { suit, rank } = mahjongFace(face);
  switch (suit) {
    case 'pebbles':
      return { text: `●${rank}`, color: INK.teal };
    case 'reeds':
      return { text: `┃${rank}`, color: INK.green };
    case 'stars':
      return { text: `★${rank}`, color: INK.red };
    case 'arrows':
      return { text: ['↑', '→', '↓', '←'][rank - 1], color: INK.navy };
    case 'gems':
      return { text: '◆', color: GEMS[rank - 1] };
    case 'blossoms':
      return { text: `✿${rank}`, color: PETALS[rank - 1] };
    case 'moons':
      return { text: `☾${rank}`, color: INK.gold };
  }
}

/** Where each tile sits on screen, from its slot: half-tile steps, with upper layers raised up and left. */
export function mahjongTileBoxes(slots: ReadonlyArray<{ x: number; y: number; z: number }>, tileWidth: number) {
  const hw = tileWidth / 2;
  const hh = (tileWidth * MAHJONG_TILE_ASPECT) / 2;
  const depth = Math.max(2, Math.round(tileWidth * 0.12));
  const maxZ = slots.reduce((m, s) => Math.max(m, s.z), 0);
  const boxes = slots.map((s) => ({ left: s.x * hw + (maxZ - s.z) * depth, top: s.y * hh + (maxZ - s.z) * depth, order: s.z * 10000 + s.y * 100 + s.x }));
  const width = Math.max(...slots.map((s) => s.x + 2)) * hw + maxZ * depth + depth;
  const height = Math.max(...slots.map((s) => s.y + 2)) * hh + maxZ * depth + depth;
  return { boxes, width, height, depth, tileHeight: hh * 2 };
}

/** The widest tile that fits a table of these slots in `width` × `height` px. */
export function mahjongTileWidth(slots: ReadonlyArray<{ x: number; y: number; z: number }>, width: number, height: number): number {
  const cols = Math.max(...slots.map((s) => s.x + 2)) / 2;
  const rows = Math.max(...slots.map((s) => s.y + 2)) / 2;
  const maxZ = slots.reduce((m, s) => Math.max(m, s.z), 0);
  const byWidth = width / (cols + 0.12 * (maxZ + 1));
  const byHeight = height / (rows * MAHJONG_TILE_ASPECT + 0.12 * (maxZ + 1));
  return Math.max(12, Math.floor(Math.min(byWidth, byHeight)));
}

/**
 * What a tap on a tile does: select it, drop the selection (same tile again), take a pair (a free
 * match of the selected tile), or nothing for a blocked tile (`rejected`, so the view can shake it).
 */
export function mahjongTap(
  state: MahjongSolitaireState,
  selected: number | null,
  slot: number
): { selected: number | null; match: [number, number] | null; rejected: boolean } {
  if (!mahjongIsFree(state, slot)) return { selected, match: null, rejected: true };
  if (selected === slot) return { selected: null, match: null, rejected: false };
  if (selected !== null && mahjongIsFree(state, selected) && mahjongFacesMatch(state.faces[selected], state.faces[slot])) {
    return { selected: null, match: [selected, slot], rejected: false };
  }
  return { selected: slot, match: null, rejected: false };
}
