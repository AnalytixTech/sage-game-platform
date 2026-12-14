/**
 * A standard 52-card deck for the card games of the modern set (Solitaire, Hearts, Rummy…).
 * A card is a number from 0 to 51, so states and logs stay small: suit * 13 + rank - 1, with
 * suits in the order spades, hearts, diamonds, clubs and ranks from 1 (ace) to 13 (king).
 */
import type { Rng } from './prng';

export type CardSuit = 'S' | 'H' | 'D' | 'C';
export const CARD_SUITS: readonly CardSuit[] = ['S', 'H', 'D', 'C'];
/** A card: 0 to 51. */
export type PlayingCardId = number;

export const cardSuit = (card: PlayingCardId): CardSuit => CARD_SUITS[Math.floor(card / 13)];
/** 1 (ace) to 13 (king). */
export const cardRank = (card: PlayingCardId): number => (card % 13) + 1;
export const makeCard = (suit: CardSuit, rank: number): PlayingCardId => CARD_SUITS.indexOf(suit) * 13 + rank - 1;
export const isRedCard = (card: PlayingCardId): boolean => cardSuit(card) === 'H' || cardSuit(card) === 'D';
export const isPlayingCard = (v: unknown): v is PlayingCardId => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 52;

const RANK_NAMES = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
/** Short name: "AS", "10H", "QD". */
export const cardName = (card: PlayingCardId): string => `${RANK_NAMES[cardRank(card)]}${cardSuit(card)}`;
/** The rank as printed on the card's corner: A, 2 … 10, J, Q, K. */
export const cardRankName = (card: PlayingCardId): string => RANK_NAMES[cardRank(card)];

/** `decks` full decks in order (cards repeat when there is more than one). */
export function standardDeck(decks = 1): PlayingCardId[] {
  const out: PlayingCardId[] = [];
  for (let d = 0; d < decks; d++) for (let c = 0; c < 52; c++) out.push(c);
  return out;
}

/** A shuffled deck from the seed's generator. */
export function shuffledDeck(rng: Rng, decks = 1): PlayingCardId[] {
  return rng.shuffle(standardDeck(decks));
}
