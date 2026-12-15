import { GameRules, RulesAction, RulesOption } from '@sagegames/types';
import { asConfigRecord, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const PROPERTY_TRADE_GAME_ID = 'game_property_trade_001';

/**
 * Property Trade: a street-trading board game on a ring of 36 spaces, you against one to three
 * computer players, paid in cowries.
 *
 * Roll two dice and move round the ring. Buy the street, station or utility you stop on (or, with
 * auctions on, let it go to the highest bidder). Anyone stopping on your property pays you rent,
 * doubled on an unbuilt street when you own its whole colour group. With a full group you can
 * build up to four houses and then a tower on each street, evenly across the group. Mortgage
 * property to the bank for half its price when you need cash. Two card decks (Lucky Stall and
 * Town Hall) move you or move money. Three doubles in a row, the Roadblock corner or a card send
 * you to the Checkpoint, where you wait until you roll a double, pay 50 or show a free pass.
 * A player who owes more than they can raise is bankrupt. The last player standing wins; in a
 * game with a round limit, the richest player when it runs out wins.
 *
 * Trading is kept simple: on your turn you may offer cowries for one of a computer's unbuilt
 * streets, stations or utilities, and it says yes or no. A computer may buy the street it
 * needs for a group from another computer the same way, but never makes you an offer.
 *
 * The computers play their turns inside the same deterministic step as your action.
 */

export type PropertyTradeLevel = 'easy' | 'medium' | 'hard';
export type PtKind = 'start' | 'street' | 'station' | 'utility' | 'lucky' | 'hall' | 'tax' | 'checkpoint' | 'rest' | 'roadblock';
export type PtDeck = 'lucky' | 'hall';

export interface PtSpace {
  name: string;
  kind: PtKind;
  /** Colour group, for streets. */
  group?: number;
  price?: number;
  /** Cost of one house (or of the tower), for streets. */
  house?: number;
  /** Rent unbuilt, then with 1 to 4 houses, then with a tower. */
  rents?: number[];
  /** What a tax space charges. */
  tax?: number;
}

export interface PtGroup {
  name: string;
  color: string;
  house: number;
}

/** The seven colour groups, cheapest first. */
export const PT_GROUPS: readonly PtGroup[] = [
  { name: 'Clay', color: '#b45309', house: 50 },
  { name: 'Teal', color: '#0d9488', house: 50 },
  { name: 'Lilac', color: '#8b5cf6', house: 100 },
  { name: 'Lime', color: '#65a30d', house: 100 },
  { name: 'Rose', color: '#db2777', house: 150 },
  { name: 'Sky', color: '#0284c7', house: 150 },
  { name: 'Gold', color: '#ca8a04', house: 200 },
];

const to5 = (n: number) => Math.round(n / 5) * 5;
/** Rents for a street of this price: unbuilt, 1 to 4 houses, tower. */
export function streetRents(price: number): number[] {
  const base = Math.max(2, Math.round(price / 12));
  return [base, to5(base * 5), to5(base * 14), to5(base * 38), to5(base * 50), to5(base * 62)];
}

const street = (name: string, group: number, price: number): PtSpace => ({ name, kind: 'street', group, price, house: PT_GROUPS[group].house, rents: streetRents(price) });
const station = (name: string): PtSpace => ({ name, kind: 'station', price: 200 });
const utility = (name: string): PtSpace => ({ name, kind: 'utility', price: 150 });

/** The board, starting at Motor Park and going round clockwise. */
export const PT_BOARD: readonly PtSpace[] = [
  { name: 'Motor Park', kind: 'start' },
  street('Oko Lane', 0, 60),
  { name: 'Lucky Stall', kind: 'lucky' },
  street('Ita Close', 0, 80),
  { name: 'Market Levy', kind: 'tax', tax: 150 },
  station('Ferry Jetty'),
  street('Ojuelegba Road', 1, 100),
  { name: 'Town Hall', kind: 'hall' },
  street('Bariga Street', 1, 100),
  { name: 'Checkpoint', kind: 'checkpoint' },
  street('Idumota Way', 1, 120),
  utility('Power Plant'),
  street('Sabon Gari Street', 2, 140),
  street('Kurmi Market Lane', 2, 140),
  station('Rail Terminus'),
  street('Kano Gate Road', 2, 160),
  { name: 'Lucky Stall', kind: 'lucky' },
  street('Oshodi Crescent', 3, 180),
  { name: 'Shade Tree', kind: 'rest' },
  street('Agege Avenue', 3, 180),
  { name: 'Town Hall', kind: 'hall' },
  street('Allen Avenue', 3, 200),
  street('Bodija Avenue', 4, 220),
  station('Danfo Park'),
  street('Dugbe Market Road', 4, 220),
  street('Mokola Hill', 4, 240),
  utility('Borehole Works'),
  { name: 'Roadblock', kind: 'roadblock' },
  street('Makola Way', 5, 260),
  street('Osu Avenue', 5, 260),
  street('Labone Close', 5, 280),
  station('Airstrip'),
  street('Lekki Avenue', 6, 300),
  { name: 'Toll Gate', kind: 'tax', tax: 100 },
  street('Ikoyi Crescent', 6, 320),
  street('Banana Island Drive', 6, 360),
];
export const PT_SPACES = PT_BOARD.length;
export const PT_CHECKPOINT = PT_BOARD.findIndex((s) => s.kind === 'checkpoint');
export const PT_START_CASH = 1500;
export const PT_SALARY = 200;
export const PT_FINE = 50;
export const PT_MIN_RAISE = 10;
/** Rounds before a game with no limit is settled on worth anyway. */
export const PT_MAX_ROUNDS = 150;
const STATION_RENT = 25;
export const PT_STATIONS = PT_BOARD.map((s, i) => (s.kind === 'station' ? i : -1)).filter((i) => i >= 0);
export const PT_UTILITIES = PT_BOARD.map((s, i) => (s.kind === 'utility' ? i : -1)).filter((i) => i >= 0);
export const isProperty = (i: number) => PT_BOARD[i]?.price !== undefined;
/** The streets of a colour group. */
export const groupSpaces = (g: number): number[] => PT_BOARD.map((s, i) => (s.kind === 'street' && s.group === g ? i : -1)).filter((i) => i >= 0);
export const mortgageValue = (i: number) => Math.floor((PT_BOARD[i].price ?? 0) / 2);
export const unmortgageCost = (i: number) => Math.ceil(mortgageValue(i) * 1.1);

/** What a card does. */
export type PtCardEffect =
  | { kind: 'move'; to: number }
  | { kind: 'back'; n: number }
  | { kind: 'nearest'; what: 'station' | 'utility' }
  | { kind: 'cash'; amount: number }
  | { kind: 'jail' }
  | { kind: 'pass' }
  | { kind: 'repairs'; house: number; tower: number }
  | { kind: 'payEach'; amount: number };

/** The two decks; the views hold each card's words (by deck and index). */
export const PT_CARDS: Record<PtDeck, readonly PtCardEffect[]> = {
  lucky: [
    { kind: 'move', to: 0 },
    { kind: 'nearest', what: 'station' },
    { kind: 'move', to: 35 },
    { kind: 'move', to: 6 },
    { kind: 'back', n: 3 },
    { kind: 'jail' },
    { kind: 'cash', amount: 150 },
    { kind: 'cash', amount: -40 },
    { kind: 'cash', amount: 100 },
    { kind: 'repairs', house: 25, tower: 100 },
    { kind: 'pass' },
    { kind: 'nearest', what: 'utility' },
    { kind: 'payEach', amount: 50 },
    { kind: 'move', to: 14 },
  ],
  hall: [
    { kind: 'move', to: 0 },
    { kind: 'cash', amount: 200 },
    { kind: 'cash', amount: -100 },
    { kind: 'cash', amount: -50 },
    { kind: 'cash', amount: 20 },
    { kind: 'cash', amount: 100 },
    { kind: 'cash', amount: 100 },
    { kind: 'pass' },
    { kind: 'jail' },
    { kind: 'cash', amount: 50 },
    { kind: 'repairs', house: 40, tower: 115 },
    { kind: 'cash', amount: 25 },
    { kind: 'cash', amount: -50 },
    { kind: 'cash', amount: 60 },
  ],
};

export interface PropertyTradeConfig {
  level: PropertyTradeLevel;
  /** Computer players, 1 to 3. */
  opponents: number;
  /** Rounds before the richest player wins; 0 plays until one player is left. */
  rounds: number;
  /** Property nobody buys goes to the highest bidder. */
  auctions: boolean;
  /** Taxes, fines and card payments go into a pot that whoever stops at the Shade Tree collects. */
  shadePot: boolean;
  /** Stopping exactly on Motor Park pays the salary twice. */
  doubleStart: boolean;
  /** Owners waiting at the Checkpoint still collect rent. */
  jailRent: boolean;
}

export interface PtPlayer {
  cash: number;
  pos: number;
  /** 0 when free; at the Checkpoint, 1 + the failed tries for a double so far. */
  jail: number;
  /** Free passes held, by the deck they came from. */
  passes: PtDeck[];
  /** Bankrupt and out of the game. */
  out: boolean;
}

export interface PtAuction {
  space: number;
  /** Highest bid so far (0 before the first). */
  bid: number;
  /** Who holds the highest bid, -1 before the first. */
  leader: number;
  /** Players still bidding. */
  bidders: number[];
  /** Whose call it is: bid higher or drop out. */
  toAct: number;
}

export interface PtDebt {
  amount: number;
  /** A player, -1 the bank, -2 every other player in equal shares. */
  to: number;
  /** After paying: carry on the turn, or move by the dice (the third failed try at the Checkpoint). */
  then: 'after' | 'move';
}

export type PtPhase = 'roll' | 'buy' | 'auction' | 'end' | 'debt';

export type PtLogKind =
  | 'roll'
  | 'move'
  | 'jump'
  | 'salary'
  | 'buy'
  | 'auction'
  | 'unsold'
  | 'rent'
  | 'tax'
  | 'card'
  | 'collect'
  | 'pay'
  | 'jail'
  | 'held'
  | 'free'
  | 'build'
  | 'sell'
  | 'mortgage'
  | 'unmortgage'
  | 'trade'
  | 'refused'
  | 'bankrupt'
  | 'pot'
  | 'worth';

/** A space as it stands: [space, owner, houses, mortgaged 0 or 1]. */
export type PtChange = [number, number, number, number];

/** One thing that happened, for the views, with everyone's position and cash just after it. */
export interface PtLogEntry {
  /** Running number, so views can tell which entries are new. */
  n: number;
  by: number;
  kind: PtLogKind;
  space?: number;
  amount?: number;
  /** Who was paid (rent, trade, a debt): a player, -1 the bank, -2 everyone else. */
  to?: number;
  dice?: [number, number];
  /** Spaces moved: forward when positive. */
  steps?: number;
  from?: number;
  deck?: PtDeck;
  card?: number;
  /** How the Checkpoint was left: a double, the fine or a pass. */
  how?: 'double' | 'fine' | 'pass';
  pos: number[];
  cash: number[];
  jail: number[];
  pot: number;
  /** Spaces whose owner, houses or mortgage changed. */
  changes?: PtChange[];
}

export interface PropertyTradeState {
  level: PropertyTradeLevel;
  opponents: number;
  rounds: number;
  auctions: boolean;
  shadePot: boolean;
  doubleStart: boolean;
  jailRent: boolean;
  seed: string;
  /** players[0] is you. */
  players: PtPlayer[];
  /** Owner of each space (-1 the bank, or not for sale). */
  owner: number[];
  /** Houses on each street, 5 for a tower. */
  houses: number[];
  mortgaged: boolean[];
  /** Cards left in each deck, top first (hidden in views). */
  decks: Record<PtDeck, number[]>;
  /** Whose turn it is. */
  turn: number;
  phase: PtPhase;
  /** The last roll. */
  dice: [number, number] | null;
  /** Doubles rolled in a row this turn. */
  doubles: number;
  /** The turn's player rolls again (they threw a double). */
  rollAgain: boolean;
  /** Rolls made, every player. */
  rolls: number;
  /** The property for sale (buy and auction phases), else -1. */
  pending: number;
  auction: PtAuction | null;
  debt: PtDebt | null;
  /** The Shade Tree pot. */
  pot: number;
  /** Round number, from 1; a round ends when your turn comes round again. */
  round: number;
  /** Offers you may still make this turn. */
  offersLeft: number;
  /** Houses the turn's player built this turn. */
  builtTurn: number;
  /** Computer decisions made (seeds their choices). */
  ticks: number;
  /** Your actions. */
  moves: number;
  log: PtLogEntry[];
  logCount: number;
  /** For your achievements: most towers you held, rent you took and paid. */
  stats: { towers: number; rentIn: number; rentOut: number };
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  /** Your place at the end, 1 the best. */
  place?: number;
  /** Worth of each player when the game ended. */
  finalWorth?: number[];
  elapsedMs: number;
}

export interface PropertyTradeResult {
  outcome: 'win' | 'loss' | 'draw';
  place: number;
  worth: number;
  cash: number;
  properties: number;
  towers: number;
  rentIn: number;
  bankrupted: number;
  opponents: number;
  rounds: number;
  level: PropertyTradeLevel;
}

type NoPayload = Record<string, never>;
export type PropertyTradeAction =
  | RulesAction<'ROLL', NoPayload>
  | RulesAction<'FINE', NoPayload>
  | RulesAction<'USEPASS', NoPayload>
  | RulesAction<'BUY', NoPayload>
  | RulesAction<'DECLINE', NoPayload>
  | RulesAction<'BID', { amount: number }>
  | RulesAction<'FOLD', NoPayload>
  | RulesAction<'END', NoPayload>
  | RulesAction<'PAY', NoPayload>
  | RulesAction<'RAISE', NoPayload>
  | RulesAction<'BANKRUPT', NoPayload>
  | RulesAction<'BUILD', { space: number }>
  | RulesAction<'SELL', { space: number }>
  | RulesAction<'MORTGAGE', { space: number }>
  | RulesAction<'UNMORTGAGE', { space: number }>
  | RulesAction<'OFFER', { space: number; amount: number }>;

const PLAIN = ['ROLL', 'FINE', 'USEPASS', 'BUY', 'DECLINE', 'FOLD', 'END', 'PAY', 'RAISE', 'BANKRUPT'] as const;
const ON_SPACE = ['BUILD', 'SELL', 'MORTGAGE', 'UNMORTGAGE'] as const;
const NONE = {} as NoPayload;

const ROUND_OPTION: RulesOption = {
  key: 'rounds',
  label: 'Game length',
  presets: true,
  choices: [
    { value: 30, label: 'Quick: 30 rounds' },
    { value: 60, label: '60 rounds' },
    { value: 0, label: 'Until one is left' },
  ],
};
const OPPONENT_OPTION: RulesOption = {
  key: 'opponents',
  label: 'Computer players',
  choices: [
    { value: 2, label: '2' },
    { value: 1, label: '1' },
    { value: 3, label: '3' },
  ],
};
const LOG_SIZE = 80;
export const PT_OFFERS_PER_TURN = 3;
const LEVEL_MULTIPLIER: Record<PropertyTradeLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const ALL = Array.from({ length: PT_SPACES }, (_, i) => i);

// ---------------------------------------------------------------- Reading the board

export const activePlayers = (s: PropertyTradeState) => s.players.map((p, i) => (p.out ? -1 : i)).filter((i) => i >= 0);

/** True when `p` owns every street of the group. */
export function ownsGroup(s: PropertyTradeState, g: number, p: number): boolean {
  return groupSpaces(g).every((i) => s.owner[i] === p);
}

const countOwned = (s: PropertyTradeState, spaces: readonly number[], p: number) => spaces.filter((i) => s.owner[i] === p).length;

/** The rent due on a space now for a roll of `total` (0 when unowned or mortgaged). */
export function ptRent(s: PropertyTradeState, i: number, total: number, card: 'station' | 'utility' | null = null): number {
  const sp = PT_BOARD[i];
  const o = s.owner[i];
  if (o < 0 || s.mortgaged[i]) return 0;
  if (!s.jailRent && s.players[o].jail > 0) return 0;
  if (sp.kind === 'street') {
    const h = s.houses[i];
    if (h > 0) return sp.rents![h];
    return sp.rents![0] * (ownsGroup(s, sp.group!, o) ? 2 : 1);
  }
  if (sp.kind === 'station') return STATION_RENT * 2 ** (countOwned(s, PT_STATIONS, o) - 1) * (card === 'station' ? 2 : 1);
  if (sp.kind === 'utility') return total * (card === 'utility' || countOwned(s, PT_UTILITIES, o) === PT_UTILITIES.length ? 10 : 4);
  return 0;
}

/** Cash plus property (less any mortgage) and buildings at cost. */
export function ptWorth(s: PropertyTradeState, p: number): number {
  const pl = s.players[p];
  if (pl.out) return 0;
  let w = pl.cash;
  for (let i = 0; i < PT_SPACES; i++) {
    if (s.owner[i] !== p) continue;
    w += (PT_BOARD[i].price ?? 0) - (s.mortgaged[i] ? mortgageValue(i) : 0);
    w += s.houses[i] * (PT_BOARD[i].house ?? 0);
  }
  return w;
}

/** What `p` could raise by selling every building and mortgaging everything. */
export function ptRaisable(s: PropertyTradeState, p: number): number {
  let n = 0;
  for (let i = 0; i < PT_SPACES; i++) {
    if (s.owner[i] !== p) continue;
    if (!s.mortgaged[i]) n += mortgageValue(i);
    n += Math.floor((s.houses[i] * (PT_BOARD[i].house ?? 0)) / 2);
  }
  return n;
}

const groupHouses = (s: PropertyTradeState, g: number) => groupSpaces(g).map((i) => s.houses[i]);
const groupBuilt = (s: PropertyTradeState, i: number) => PT_BOARD[i].kind === 'street' && groupHouses(s, PT_BOARD[i].group!).some((h) => h > 0);

export function canBuild(s: PropertyTradeState, p: number, i: number): boolean {
  const sp = PT_BOARD[i];
  if (sp.kind !== 'street' || s.owner[i] !== p || !ownsGroup(s, sp.group!, p)) return false;
  const g = groupSpaces(sp.group!);
  if (g.some((j) => s.mortgaged[j])) return false;
  return s.houses[i] < 5 && s.houses[i] <= Math.min(...g.map((j) => s.houses[j])) && s.players[p].cash >= sp.house!;
}
export function canSell(s: PropertyTradeState, p: number, i: number): boolean {
  const sp = PT_BOARD[i];
  if (sp.kind !== 'street' || s.owner[i] !== p || s.houses[i] === 0) return false;
  return s.houses[i] >= Math.max(...groupHouses(s, sp.group!));
}
export const canMortgage = (s: PropertyTradeState, p: number, i: number) => isProperty(i) && s.owner[i] === p && !s.mortgaged[i] && !groupBuilt(s, i);
export const canUnmortgage = (s: PropertyTradeState, p: number, i: number) => s.owner[i] === p && s.mortgaged[i] && s.players[p].cash >= unmortgageCost(i);
/**
 * Property `buyer` may make an offer for: a computer's (not the buyer's own), unmortgaged, in a
 * group without buildings. Computers only make offers to each other.
 */
export const canOffer = (s: PropertyTradeState, i: number, buyer = 0) =>
  isProperty(i) && s.owner[i] > 0 && s.owner[i] !== buyer && !s.players[s.owner[i]].out && !s.mortgaged[i] && !groupBuilt(s, i);

export interface PtOptions {
  roll: boolean;
  fine: boolean;
  usePass: boolean;
  buy: boolean;
  decline: boolean;
  /** Bidding: the lowest and highest bid allowed now (bid false when you can't afford one). */
  bid: boolean;
  minBid: number;
  maxBid: number;
  fold: boolean;
  end: boolean;
  pay: boolean;
  raise: boolean;
  bankrupt: boolean;
  build: number[];
  sell: number[];
  mortgage: number[];
  unmortgage: number[];
  /** Spaces you may make an offer for. */
  offer: number[];
}

const NO_OPTIONS: PtOptions = { roll: false, fine: false, usePass: false, buy: false, decline: false, bid: false, minBid: 0, maxBid: 0, fold: false, end: false, pay: false, raise: false, bankrupt: false, build: [], sell: [], mortgage: [], unmortgage: [], offer: [] };

/** What player `p` may do now. */
export function ptOptions(s: PropertyTradeState, p: number): PtOptions {
  if (s.over) return NO_OPTIONS;
  const pl = s.players[p];
  if (s.auction) {
    if (s.auction.toAct !== p) return NO_OPTIONS;
    const minBid = s.auction.bid + PT_MIN_RAISE;
    return { ...NO_OPTIONS, bid: pl.cash >= minBid, minBid, maxBid: pl.cash, fold: true };
  }
  if (s.turn !== p) return NO_OPTIONS;
  const sells = ALL.filter((i) => canSell(s, p, i));
  const mortgages = ALL.filter((i) => canMortgage(s, p, i));
  const manage = {
    build: ALL.filter((i) => canBuild(s, p, i)),
    sell: sells,
    mortgage: mortgages,
    unmortgage: ALL.filter((i) => canUnmortgage(s, p, i)),
    offer: s.offersLeft > 0 && pl.cash > 0 ? ALL.filter((i) => canOffer(s, i, p)) : [],
  };
  if (s.phase === 'roll') return { ...NO_OPTIONS, ...manage, roll: true, fine: pl.jail > 0 && pl.cash >= PT_FINE, usePass: pl.jail > 0 && pl.passes.length > 0 };
  if (s.phase === 'end') return { ...NO_OPTIONS, ...manage, end: true };
  if (s.phase === 'buy') return { ...NO_OPTIONS, sell: sells, mortgage: mortgages, buy: pl.cash >= (PT_BOARD[s.pending].price ?? 0), decline: true };
  if (s.phase === 'debt' && s.debt) {
    const pay = pl.cash >= s.debt.amount;
    const enough = pl.cash + ptRaisable(s, p) >= s.debt.amount;
    return { ...NO_OPTIONS, sell: sells, mortgage: mortgages, pay, raise: !pay && enough, bankrupt: !enough };
  }
  return NO_OPTIONS;
}

/** Who must act now: the bidder in an auction, else the turn's player. */
export const ptActor = (s: PropertyTradeState) => (s.auction ? s.auction.toAct : s.turn);

// ---------------------------------------------------------------- Changing the game

type Entry = Omit<PtLogEntry, 'n' | 'pos' | 'cash' | 'jail' | 'pot' | 'changes'>;
const clonePlayers = (s: PropertyTradeState) => s.players.map((p) => ({ ...p, passes: p.passes.slice() }));

function pushLog(s: PropertyTradeState, entry: Entry, spaces: number[] = []): PropertyTradeState {
  const n = s.logCount + 1;
  const full: PtLogEntry = { ...entry, n, pos: s.players.map((p) => p.pos), cash: s.players.map((p) => p.cash), jail: s.players.map((p) => p.jail), pot: s.pot };
  if (spaces.length) full.changes = spaces.map((i) => [i, s.owner[i], s.houses[i], s.mortgaged[i] ? 1 : 0]);
  return { ...s, log: [...s.log, full].slice(-LOG_SIZE), logCount: n };
}

function addCash(s: PropertyTradeState, p: number, amount: number): PropertyTradeState {
  const players = clonePlayers(s);
  players[p].cash += amount;
  return { ...s, players };
}

/** Money to the bank, or into the pot when the Shade Tree pot is on. */
const toBank = (s: PropertyTradeState, amount: number): PropertyTradeState => (s.shadePot ? { ...s, pot: s.pot + amount } : s);

function setSpace(s: PropertyTradeState, i: number, owner: number, houses: number, mortgaged: boolean): PropertyTradeState {
  const o = s.owner.slice();
  const h = s.houses.slice();
  const m = s.mortgaged.slice();
  o[i] = owner;
  h[i] = houses;
  m[i] = mortgaged;
  return { ...s, owner: o, houses: h, mortgaged: m };
}

function trackTowers(s: PropertyTradeState): PropertyTradeState {
  const towers = s.houses.filter((h, i) => h === 5 && s.owner[i] === 0).length;
  return towers > s.stats.towers ? { ...s, stats: { ...s.stats, towers } } : s;
}

/** Move `p` to space `to`; a forward move past Motor Park pays the salary. */
function moveTo(s: PropertyTradeState, p: number, to: number, kind: 'move' | 'jump', forward = true): PropertyTradeState {
  const from = s.players[p].pos;
  const steps = forward ? (to - from + PT_SPACES) % PT_SPACES : -((from - to + PT_SPACES) % PT_SPACES);
  const players = clonePlayers(s);
  players[p].pos = to;
  let next = pushLog({ ...s, players }, { by: p, kind, from, steps, space: to });
  if (forward && steps > 0 && from + steps >= PT_SPACES) {
    const pay = to === 0 && s.doubleStart ? PT_SALARY * 2 : PT_SALARY;
    next = pushLog(addCash(next, p, pay), { by: p, kind: 'salary', amount: pay });
  }
  return next;
}

function sendToJail(s: PropertyTradeState, p: number): PropertyTradeState {
  const players = clonePlayers(s);
  const from = players[p].pos;
  players[p].pos = PT_CHECKPOINT;
  players[p].jail = 1;
  return pushLog({ ...s, players, rollAgain: false, doubles: 0 }, { by: p, kind: 'jail', from, space: PT_CHECKPOINT });
}

const halted = (s: PropertyTradeState) => s.over || s.phase === 'buy' || s.phase === 'auction' || s.phase === 'debt';

function settle(s: PropertyTradeState, p: number, to: number, amount: number): PropertyTradeState {
  let next = addCash(s, p, -amount);
  if (to >= 0) next = addCash(next, to, amount);
  else if (to === -2) {
    const others = activePlayers(next).filter((q) => q !== p);
    const share = Math.floor(amount / Math.max(1, others.length));
    for (const q of others) next = addCash(next, q, share);
  } else next = toBank(next, amount);
  return next;
}

/**
 * `p` pays `amount` (to a player, the bank, or everyone else) and the entry is logged; short of
 * cash, the entry is logged and the payer goes into debt until they raise it or go bankrupt.
 */
function charge(s: PropertyTradeState, p: number, to: number, amount: number, entry: Entry | null, then: PtDebt['then'] = 'after'): PropertyTradeState {
  if (amount <= 0) return s;
  if (s.players[p].cash < amount) {
    const logged = entry ? pushLog(s, entry) : s;
    return { ...logged, phase: 'debt', debt: { amount, to, then } };
  }
  const paid = settle(s, p, to, amount);
  return entry ? pushLog(paid, entry) : paid;
}

/** Whatever comes after a landing: roll again after a double, else the end of the turn. */
function afterLanding(s: PropertyTradeState): PropertyTradeState {
  if (halted(s)) return s;
  const pl = s.players[s.turn];
  return { ...s, phase: s.rollAgain && pl.jail === 0 && !pl.out ? 'roll' : 'end' };
}

/** Resolve stopping on the space the player is on. */
function land(s: PropertyTradeState, p: number, card: 'station' | 'utility' | null = null): PropertyTradeState {
  const i = s.players[p].pos;
  const sp = PT_BOARD[i];
  if (isProperty(i)) {
    const o = s.owner[i];
    if (o < 0) return { ...s, phase: 'buy', pending: i };
    if (o === p) return s;
    const rent = ptRent(s, i, s.dice ? s.dice[0] + s.dice[1] : 7, card);
    if (rent <= 0) return s;
    let next = s;
    if (p === 0) next = { ...next, stats: { ...next.stats, rentOut: next.stats.rentOut + rent } };
    if (o === 0) next = { ...next, stats: { ...next.stats, rentIn: next.stats.rentIn + rent } };
    return charge(next, p, o, rent, { by: p, kind: 'rent', space: i, amount: rent, to: o });
  }
  switch (sp.kind) {
    case 'tax':
      return charge(s, p, -1, sp.tax!, { by: p, kind: 'tax', space: i, amount: sp.tax, to: -1 });
    case 'lucky':
    case 'hall':
      return drawCard(s, p, sp.kind);
    case 'roadblock':
      return sendToJail(s, p);
    case 'rest':
      if (s.shadePot && s.pot > 0) {
        const pot = s.pot;
        return pushLog({ ...addCash(s, p, pot), pot: 0 }, { by: p, kind: 'pot', amount: pot });
      }
      return s;
    default:
      return s;
  }
}

function drawCard(s: PropertyTradeState, p: number, deck: PtDeck): PropertyTradeState {
  const cards = s.decks[deck].slice();
  const card = cards.shift()!;
  const effect = PT_CARDS[deck][card];
  const players = clonePlayers(s);
  if (effect.kind === 'pass') players[p].passes.push(deck);
  else cards.push(card);
  const next = pushLog({ ...s, players, decks: { ...s.decks, [deck]: cards } }, { by: p, kind: 'card', deck, card });
  switch (effect.kind) {
    case 'move':
      return land(moveTo(next, p, effect.to, 'jump'), p);
    case 'back':
      return land(moveTo(next, p, (next.players[p].pos - effect.n + PT_SPACES) % PT_SPACES, 'jump', false), p);
    case 'nearest': {
      const list = effect.what === 'station' ? PT_STATIONS : PT_UTILITIES;
      const pos = next.players[p].pos;
      return land(moveTo(next, p, list.find((x) => x > pos) ?? list[0], 'jump'), p, effect.what);
    }
    case 'cash':
      if (effect.amount > 0) return pushLog(addCash(next, p, effect.amount), { by: p, kind: 'collect', amount: effect.amount });
      return charge(next, p, -1, -effect.amount, { by: p, kind: 'pay', amount: -effect.amount, to: -1 });
    case 'jail':
      return sendToJail(next, p);
    case 'repairs': {
      let cost = 0;
      for (let i = 0; i < PT_SPACES; i++) if (next.owner[i] === p) cost += next.houses[i] === 5 ? effect.tower : next.houses[i] * effect.house;
      return charge(next, p, -1, cost, { by: p, kind: 'pay', amount: cost, to: -1 });
    }
    case 'payEach': {
      const cost = effect.amount * activePlayers(next).filter((q) => q !== p).length;
      return charge(next, p, -2, cost, { by: p, kind: 'pay', amount: cost, to: -2 });
    }
    default:
      return next;
  }
}

/** The dice of roll number `rolls` in a game with this seed. */
export function ptDice(seed: string, rolls: number): [number, number] {
  const rng = createRng(`${seed}|${rolls}`).fork('property-trade-dice');
  return [rng.int(6) + 1, rng.int(6) + 1];
}
const rollDice = (s: PropertyTradeState) => ptDice(s.seed, s.rolls);

const ahead = (s: PropertyTradeState, p: number, n: number) => (s.players[p].pos + n) % PT_SPACES;

function roll(s: PropertyTradeState): PropertyTradeState {
  const p = s.turn;
  const dice = rollDice(s);
  const total = dice[0] + dice[1];
  const double = dice[0] === dice[1];
  let next = pushLog({ ...s, dice, rolls: s.rolls + 1 }, { by: p, kind: 'roll', dice });
  if (next.players[p].jail > 0) {
    const tries = next.players[p].jail;
    const players = clonePlayers(next);
    if (double || tries >= 3) {
      // A double sets you free; after the third miss you pay the fine and move anyway.
      players[p].jail = 0;
      next = pushLog({ ...next, players, rollAgain: false }, { by: p, kind: 'free', how: double ? 'double' : 'fine', amount: double ? undefined : PT_FINE });
      if (!double) next = charge(next, p, -1, PT_FINE, null, 'move');
      if (next.phase === 'debt') return next;
      return afterLanding(land(moveTo(next, p, ahead(next, p, total), 'move'), p));
    }
    players[p].jail += 1;
    return pushLog({ ...next, players, phase: 'end', rollAgain: false }, { by: p, kind: 'held' });
  }
  const doubles = double ? s.doubles + 1 : 0;
  if (doubles >= 3) return { ...sendToJail({ ...next, doubles }, p), phase: 'end' };
  next = { ...next, doubles, rollAgain: double };
  return afterLanding(land(moveTo(next, p, ahead(next, p, total), 'move'), p));
}

function leaveJail(s: PropertyTradeState, p: number, how: 'fine' | 'pass'): PropertyTradeState {
  const players = clonePlayers(s);
  players[p].jail = 0;
  let next: PropertyTradeState;
  if (how === 'pass') {
    const deck = players[p].passes.shift()!;
    const card = PT_CARDS[deck].findIndex((c) => c.kind === 'pass');
    next = { ...s, players, decks: { ...s.decks, [deck]: [...s.decks[deck], card] } };
  } else {
    players[p].cash -= PT_FINE;
    next = toBank({ ...s, players }, PT_FINE);
  }
  return pushLog(next, { by: p, kind: 'free', how, amount: how === 'fine' ? PT_FINE : undefined });
}

function buy(s: PropertyTradeState, p: number, i: number, price: number, kind: 'buy' | 'auction'): PropertyTradeState {
  return pushLog(setSpace(addCash(s, p, -price), i, p, 0, false), { by: p, kind, space: i, amount: price }, [i]);
}

function startAuction(s: PropertyTradeState): PropertyTradeState {
  const p = s.turn;
  const n = s.players.length;
  const bidders: number[] = [];
  for (let k = 0; k < n; k++) if (!s.players[(p + k) % n].out) bidders.push((p + k) % n);
  return { ...s, phase: 'auction', auction: { space: s.pending, bid: 0, leader: -1, bidders, toAct: p } };
}

/** Next to call in the auction after `after`, or null when it is settled. */
function nextBidder(s: PropertyTradeState, a: PtAuction, after: number): number | null {
  const rest = a.bidders.filter((b) => b !== a.leader);
  const n = s.players.length;
  for (let k = 1; k <= n; k++) if (rest.includes((after + k) % n)) return (after + k) % n;
  return null;
}

function auctionStep(s: PropertyTradeState, a: PtAuction, actor: number): PropertyTradeState {
  const toAct = nextBidder(s, a, actor);
  if (toAct !== null) return { ...s, auction: { ...a, toAct } };
  let next: PropertyTradeState = { ...s, auction: null, phase: 'roll', pending: -1 };
  next = a.leader >= 0 ? buy(next, a.leader, a.space, a.bid, 'auction') : pushLog(next, { by: s.turn, kind: 'unsold', space: a.space });
  return afterLanding(next);
}

function build(s: PropertyTradeState, p: number, i: number): PropertyTradeState {
  const next = setSpace(addCash(s, p, -PT_BOARD[i].house!), i, p, s.houses[i] + 1, false);
  return trackTowers(pushLog({ ...next, builtTurn: s.builtTurn + 1 }, { by: p, kind: 'build', space: i, amount: PT_BOARD[i].house }, [i]));
}

function sell(s: PropertyTradeState, p: number, i: number): PropertyTradeState {
  const back = Math.floor(PT_BOARD[i].house! / 2);
  return pushLog(setSpace(addCash(s, p, back), i, p, s.houses[i] - 1, false), { by: p, kind: 'sell', space: i, amount: back }, [i]);
}

function mortgage(s: PropertyTradeState, p: number, i: number): PropertyTradeState {
  return pushLog(setSpace(addCash(s, p, mortgageValue(i)), i, p, 0, true), { by: p, kind: 'mortgage', space: i, amount: mortgageValue(i) }, [i]);
}

function unmortgage(s: PropertyTradeState, p: number, i: number): PropertyTradeState {
  return pushLog(setSpace(addCash(s, p, -unmortgageCost(i)), i, p, 0, false), { by: p, kind: 'unmortgage', space: i, amount: unmortgageCost(i) }, [i]);
}

const inGroup = (s: PropertyTradeState, p: number, i: number) => PT_BOARD[i].kind === 'street' && ownsGroup(s, PT_BOARD[i].group!, p);

/** Sell and mortgage, least useful first, until `p` has `amount` in cash or nothing is left. */
export function raiseCash(s: PropertyTradeState, p: number, amount: number): PropertyTradeState {
  let next = s;
  for (let guard = 0; guard < 200 && next.players[p].cash < amount; guard++) {
    // Loose property first (not part of a full group), cheapest first; then buildings; then the rest.
    const loose = ALL.filter((i) => canMortgage(next, p, i) && !inGroup(next, p, i)).sort((x, y) => mortgageValue(x) - mortgageValue(y));
    if (loose.length) {
      next = mortgage(next, p, loose[0]);
      continue;
    }
    const sells = ALL.filter((i) => canSell(next, p, i)).sort((x, y) => PT_BOARD[x].house! - PT_BOARD[y].house!);
    if (sells.length) {
      next = sell(next, p, sells[0]);
      continue;
    }
    const rest = ALL.filter((i) => canMortgage(next, p, i)).sort((x, y) => mortgageValue(x) - mortgageValue(y));
    if (!rest.length) break;
    next = mortgage(next, p, rest[0]);
  }
  return next;
}

function payDebt(s: PropertyTradeState, p: number): PropertyTradeState {
  const d = s.debt!;
  const next = pushLog(settle({ ...s, debt: null, phase: 'roll' }, p, d.to, d.amount), { by: p, kind: 'pay', amount: d.amount, to: d.to });
  if (d.then === 'move') {
    const total = s.dice ? s.dice[0] + s.dice[1] : 0;
    return afterLanding(land(moveTo(next, p, ahead(next, p, total), 'move'), p));
  }
  return afterLanding(next);
}

/** The game ends: everyone's worth, and your result. */
function finish(s: PropertyTradeState, reason: 'worth' | 'last'): PropertyTradeState {
  const worth = s.players.map((_, p) => ptWorth(s, p));
  const mine = worth[0];
  const better = worth.filter((w, p) => p > 0 && w > mine).length;
  const tied = worth.filter((w, p) => p > 0 && w === mine).length;
  const out = s.players[0].out;
  const outcome = out || better > 0 ? 'loss' : tied > 0 ? 'draw' : 'win';
  const next: PropertyTradeState = { ...s, over: true, outcome, place: out ? activePlayers(s).length + 1 : better + 1, finalWorth: worth, auction: null, debt: null };
  return reason === 'worth' ? pushLog(next, { by: 0, kind: 'worth', amount: mine }) : next;
}

function bankrupt(s: PropertyTradeState, p: number): PropertyTradeState {
  const creditor = s.debt && s.debt.to >= 0 ? s.debt.to : -1;
  let next: PropertyTradeState = { ...s, debt: null };
  // Buildings go back to the bank for half their cost first.
  for (let i = 0; i < PT_SPACES; i++) {
    if (next.owner[i] !== p || next.houses[i] === 0) continue;
    next = setSpace(addCash(next, p, Math.floor((next.houses[i] * PT_BOARD[i].house!) / 2)), i, p, 0, next.mortgaged[i]);
  }
  const spaces = ALL.filter((i) => next.owner[i] === p);
  const players = clonePlayers(next);
  const decks = { lucky: next.decks.lucky.slice(), hall: next.decks.hall.slice() };
  for (const deck of players[p].passes) decks[deck].push(PT_CARDS[deck].findIndex((c) => c.kind === 'pass'));
  if (creditor >= 0) players[creditor].cash += Math.max(0, players[p].cash);
  players[p] = { ...players[p], cash: 0, out: true, jail: 0, passes: [] };
  next = { ...next, players, decks };
  for (const i of spaces) next = creditor >= 0 ? setSpace(next, i, creditor, 0, next.mortgaged[i]) : setSpace(next, i, -1, 0, false);
  next = pushLog(next, { by: p, kind: 'bankrupt', to: creditor }, spaces);
  if (p === 0 || activePlayers(next).length === 1) return finish(next, 'last');
  // A player who goes bankrupt on their own turn ends it.
  return p === next.turn ? endTurn(next) : next;
}

function startTurn(s: PropertyTradeState, p: number): PropertyTradeState {
  return { ...s, turn: p, phase: 'roll', doubles: 0, rollAgain: false, pending: -1, offersLeft: PT_OFFERS_PER_TURN, builtTurn: 0 };
}

function endTurn(s: PropertyTradeState): PropertyTradeState {
  const n = s.players.length;
  let q = s.turn;
  for (let k = 1; k <= n; k++) {
    q = (s.turn + k) % n;
    if (!s.players[q].out) break;
  }
  const round = q <= s.turn ? s.round + 1 : s.round;
  const limit = s.rounds > 0 ? s.rounds : PT_MAX_ROUNDS;
  if (round > limit) return finish({ ...s, round: limit, phase: 'end' }, 'worth');
  return startTurn({ ...s, round }, q);
}

function offer(s: PropertyTradeState, buyer: number, i: number, amount: number): PropertyTradeState {
  const seller = s.owner[i];
  const next = { ...s, offersLeft: s.offersLeft - 1 };
  if (amount < cpuAsk(s, seller, i, buyer)) return pushLog(next, { by: buyer, kind: 'refused', space: i, amount, to: seller });
  return pushLog(setSpace(addCash(addCash(next, buyer, -amount), seller, amount), i, buyer, 0, false), { by: buyer, kind: 'trade', space: i, amount, to: seller }, [i]);
}

/** Apply one action for player `p`; null when it isn't legal now. */
function act(s: PropertyTradeState, p: number, a: PropertyTradeAction): PropertyTradeState | null {
  const o = ptOptions(s, p);
  const space = (a.payload as { space?: number }).space ?? -1;
  switch (a.type) {
    case 'ROLL':
      return o.roll ? roll(s) : null;
    case 'FINE':
      return o.fine ? leaveJail(s, p, 'fine') : null;
    case 'USEPASS':
      return o.usePass ? leaveJail(s, p, 'pass') : null;
    case 'BUY':
      return o.buy ? afterLanding({ ...buy(s, p, s.pending, PT_BOARD[s.pending].price!, 'buy'), phase: 'roll', pending: -1 }) : null;
    case 'DECLINE':
      if (!o.decline) return null;
      return s.auctions ? startAuction(s) : afterLanding({ ...pushLog(s, { by: p, kind: 'unsold', space: s.pending }), phase: 'roll', pending: -1 });
    case 'BID': {
      if (!o.bid || a.payload.amount < o.minBid || a.payload.amount > o.maxBid) return null;
      const auction = { ...s.auction!, bid: a.payload.amount, leader: p };
      return auctionStep({ ...s, auction }, auction, p);
    }
    case 'FOLD': {
      if (!o.fold) return null;
      const auction = { ...s.auction!, bidders: s.auction!.bidders.filter((b) => b !== p) };
      return auctionStep({ ...s, auction }, auction, p);
    }
    case 'END':
      return o.end ? endTurn(s) : null;
    case 'PAY':
      return o.pay ? payDebt(s, p) : null;
    case 'RAISE': {
      if (!o.raise) return null;
      const raised = raiseCash(s, p, s.debt!.amount);
      return raised.players[p].cash >= s.debt!.amount ? payDebt(raised, p) : raised;
    }
    case 'BANKRUPT':
      return o.bankrupt ? bankrupt(s, p) : null;
    case 'BUILD':
      return o.build.includes(space) ? build(s, p, space) : null;
    case 'SELL':
      return o.sell.includes(space) ? sell(s, p, space) : null;
    case 'MORTGAGE':
      return o.mortgage.includes(space) ? mortgage(s, p, space) : null;
    case 'UNMORTGAGE':
      return o.unmortgage.includes(space) ? unmortgage(s, p, space) : null;
    case 'OFFER': {
      const amount = (a.payload as { amount: number }).amount;
      if (!o.offer.includes(space) || amount < 1 || amount > s.players[p].cash) return null;
      return offer(s, p, space, amount);
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------- Computer players

/** Highest rent an opponent of `p` can charge now: what a careful player keeps cash back for. */
function danger(s: PropertyTradeState, p: number): number {
  let worst = 0;
  for (let i = 0; i < PT_SPACES; i++) if (s.owner[i] >= 0 && s.owner[i] !== p) worst = Math.max(worst, ptRent(s, i, 8));
  return worst;
}

/** Cash a computer keeps back from buying and building. */
function reserve(s: PropertyTradeState, p: number, level: PropertyTradeLevel): number {
  if (level === 'easy') return 0;
  if (level === 'medium') return 150;
  return Math.max(80, Math.min(450, Math.round(danger(s, p) * 0.6)));
}

/** How much property `i` is worth to `p`: its price, plus sets it completes or blocks. */
function value(s: PropertyTradeState, p: number, i: number, level: PropertyTradeLevel): number {
  const sp = PT_BOARD[i];
  const price = sp.price ?? 0;
  if (level === 'easy') return price;
  const weight = level === 'hard' ? 1 : 0.5;
  let v = price;
  if (sp.kind === 'street') {
    const others = groupSpaces(sp.group!).filter((j) => j !== i);
    const mine = others.filter((j) => s.owner[j] === p).length;
    if (mine === others.length) v += price * 1.2 * weight;
    else if (mine > 0 && others.every((j) => s.owner[j] === p || s.owner[j] < 0)) v += price * 0.3 * weight;
    const holders = new Set(others.map((j) => s.owner[j]));
    if (holders.size === 1 && !holders.has(-1) && !holders.has(p)) v += price * 0.6 * weight;
  } else if (sp.kind === 'station') v += price * 0.2 * weight * countOwned(s, PT_STATIONS, p);
  return Math.round(v);
}

const unownedCount = (s: PropertyTradeState) => ALL.filter((i) => isProperty(i) && s.owner[i] < 0).length;

/** What a computer wants for its property `i` when `buyer` makes an offer (Infinity: not for sale). */
export function cpuAsk(s: PropertyTradeState, seller: number, i: number, buyer = 0): number {
  const level = s.level;
  const sp = PT_BOARD[i];
  let ask = (sp.price ?? 0) * (level === 'easy' ? 1.25 : level === 'medium' ? 1.5 : 1.75);
  if (sp.kind === 'street') {
    if (ownsGroup(s, sp.group!, seller)) {
      if (level !== 'easy') return Infinity;
      ask *= 3;
    }
    const others = groupSpaces(sp.group!).filter((j) => j !== i);
    // Wary of handing you a full group, and of breaking up its own.
    if (others.every((j) => s.owner[j] === buyer)) ask *= level === 'easy' ? 1.3 : level === 'medium' ? 1.6 : 2.2;
    else if (others.some((j) => s.owner[j] === seller)) ask *= level === 'hard' ? 2 : level === 'medium' ? 1.4 : 1;
  } else if (sp.kind === 'station' && level === 'hard') ask *= 1 + 0.25 * countOwned(s, PT_STATIONS, seller);
  return Math.round(ask);
}

/** The action a computer player at `level` takes for player `p` now (any seat, you included). */
export function cpuAction(s: PropertyTradeState, p: number, level: PropertyTradeLevel = s.level): PropertyTradeAction {
  const o = ptOptions(s, p);
  const rng = createRng(`${s.seed}|${s.ticks}`).fork('property-trade-cpu');
  const pl = s.players[p];
  const keep = reserve(s, p, level);
  if (s.auction) {
    const a = s.auction;
    const price = PT_BOARD[a.space].price ?? 0;
    let max: number;
    if (level === 'easy') max = Math.min(pl.cash - 40, Math.round(price * (0.3 + rng.int(50) / 100)));
    else if (level === 'medium') max = Math.min(pl.cash - keep, value(s, p, a.space, level));
    else max = Math.min(pl.cash - Math.round(keep / 2), value(s, p, a.space, level));
    const bid = Math.min(max, Math.max(o.minBid, a.bid + Math.max(PT_MIN_RAISE, to5(price / 20))));
    if (o.bid && bid >= o.minBid && bid <= o.maxBid) return { type: 'BID', payload: { amount: bid } };
    return { type: 'FOLD', payload: NONE };
  }
  if (s.phase === 'debt') return { type: o.pay ? 'PAY' : o.raise ? 'RAISE' : 'BANKRUPT', payload: NONE };
  if (s.phase === 'buy') {
    const i = s.pending;
    const price = PT_BOARD[i].price!;
    if (!o.buy) return { type: 'DECLINE', payload: NONE };
    if (level === 'easy') return { type: rng.int(100) < 55 ? 'BUY' : 'DECLINE', payload: NONE };
    const extra = value(s, p, i, level) - price;
    // Hard buys almost anything while most of the board is still for sale.
    const floor = level === 'hard' ? (extra > 0 || unownedCount(s) > 12 ? 0 : keep) : extra > 0 ? Math.round(keep / 2) : keep;
    return { type: pl.cash - price >= floor ? 'BUY' : 'DECLINE', payload: NONE };
  }
  // Between rolls: buy back a mortgage, then build.
  if (level !== 'easy') {
    const back = o.unmortgage.filter((i) => pl.cash - unmortgageCost(i) >= keep + 250).sort((x, y) => Number(inGroup(s, p, y)) - Number(inGroup(s, p, x)));
    if (back.length) return { type: 'UNMORTGAGE', payload: { space: back[0] } };
  }
  const spend = level === 'easy' ? (s.builtTurn === 0 && pl.cash > 600 ? pl.cash - 400 : 0) : pl.cash - Math.max(keep, level === 'medium' ? 200 : 0);
  const builds = o.build.filter((i) => PT_BOARD[i].house! <= spend);
  if (builds.length) {
    // Evenly: the street with the fewest houses, then the biggest rise in rent.
    const best = builds.sort((x, y) => s.houses[x] - s.houses[y] || PT_BOARD[y].rents![s.houses[y] + 1] - PT_BOARD[x].rents![s.houses[x] + 1])[0];
    return { type: 'BUILD', payload: { space: best } };
  }
  // Hard mortgages loose property to put a group up to three houses.
  if (level === 'hard' && s.phase === 'roll') {
    const short = ALL.some((i) => s.owner[i] === p && inGroup(s, p, i) && s.houses[i] < 3 && !groupSpaces(PT_BOARD[i].group!).some((j) => s.mortgaged[j]));
    const loose = o.mortgage.filter((i) => !inGroup(s, p, i)).sort((x, y) => mortgageValue(y) - mortgageValue(x));
    if (short && loose.length) return { type: 'MORTGAGE', payload: { space: loose[0] } };
  }
  if (s.phase === 'end') return { type: 'END', payload: NONE };
  // Buy the last street of a group from another computer when it can spare the price.
  if (level !== 'easy') {
    for (const i of o.offer) {
      if (PT_BOARD[i].kind !== 'street' || !groupSpaces(PT_BOARD[i].group!).every((j) => j === i || s.owner[j] === p)) continue;
      const ask = cpuAsk(s, s.owner[i], i, p);
      if (Number.isFinite(ask) && pl.cash - ask >= keep + 150) return { type: 'OFFER', payload: { space: i, amount: ask } };
    }
  }
  if (pl.jail > 0) {
    // Early on, get out to buy; later a wait at the Checkpoint is the safe place to be.
    const early = unownedCount(s) > 6;
    if (o.usePass && (level !== 'hard' || early)) return { type: 'USEPASS', payload: NONE };
    if (o.fine && level !== 'easy' && early && pl.cash - PT_FINE >= keep) return { type: 'FINE', payload: NONE };
  }
  return { type: 'ROLL', payload: NONE };
}

/** The simplest legal step, in case a computer's choice is refused. */
function fallback(s: PropertyTradeState, p: number): PropertyTradeAction {
  const o = ptOptions(s, p);
  const type = o.fold ? 'FOLD' : o.decline ? 'DECLINE' : o.pay ? 'PAY' : o.raise ? 'RAISE' : o.bankrupt ? 'BANKRUPT' : o.end ? 'END' : 'ROLL';
  return { type, payload: NONE } as PropertyTradeAction;
}

/** The computers act until it is your call again (or the game ends). */
function cpuTurns(s: PropertyTradeState): PropertyTradeState {
  let next = s;
  for (let guard = 0; guard < 5000 && !next.over && ptActor(next) !== 0; guard++) {
    const p = ptActor(next);
    const ticked = { ...next, ticks: next.ticks + 1 };
    next = act(ticked, p, cpuAction(next, p)) ?? act(ticked, p, fallback(next, p)) ?? ticked;
  }
  return next;
}

/** Your move as a computer at `level` would make it (for tests and hints). */
export const ptSuggest = (s: PropertyTradeState, level: PropertyTradeLevel = s.level) => cpuAction(s, 0, level);

// ---------------------------------------------------------------- Game

export const propertyTradeRules: GameRules<PropertyTradeConfig, PropertyTradeState, PropertyTradeAction, PropertyTradeResult> = {
  gameId: PROPERTY_TRADE_GAME_ID,
  rulesVersion: 1,
  options: [
    LEVEL_RULES_OPTION,
    OPPONENT_OPTION,
    ROUND_OPTION,
    ruleSwitch('auctions', 'Auctions'),
    ruleSwitch('jailRent', 'Rent while at the Checkpoint'),
    ruleSwitch('shadePot', 'Shade Tree pot', false),
    ruleSwitch('doubleStart', 'Double pay on Motor Park', false),
  ],
  // The device holds the seed (the dice to come) and the order of the cards.
  soloRanked: false,

  parseConfig(input) {
    const config = asConfigRecord(input);
    const opponents = config.opponents ?? 2;
    if (opponents !== 1 && opponents !== 2 && opponents !== 3) throw new Error('opponents must be 1, 2 or 3');
    const rounds = config.rounds ?? 30;
    if (typeof rounds !== 'number' || !Number.isInteger(rounds) || rounds < 0 || rounds > PT_MAX_ROUNDS || (rounds > 0 && rounds < 5)) throw new Error('rounds must be 0 or from 5 to 150');
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      opponents,
      rounds,
      auctions: readBool(config, 'auctions', true),
      shadePot: readBool(config, 'shadePot', false),
      doubleStart: readBool(config, 'doubleStart', false),
      jailRent: readBool(config, 'jailRent', true),
    };
  },

  init(seed, config) {
    const rng = createRng(seed).fork('property-trade-cards');
    return {
      ...config,
      seed,
      players: Array.from({ length: config.opponents + 1 }, () => ({ cash: PT_START_CASH, pos: 0, jail: 0, passes: [], out: false })),
      owner: ALL.map(() => -1),
      houses: ALL.map(() => 0),
      mortgaged: ALL.map(() => false),
      decks: { lucky: rng.shuffle(PT_CARDS.lucky.map((_, i) => i)), hall: rng.shuffle(PT_CARDS.hall.map((_, i) => i)) },
      turn: 0,
      phase: 'roll',
      dice: null,
      doubles: 0,
      rollAgain: false,
      rolls: 0,
      pending: -1,
      auction: null,
      debt: null,
      pot: 0,
      round: 1,
      offersLeft: PT_OFFERS_PER_TURN,
      builtTurn: 0,
      ticks: 0,
      moves: 0,
      log: [],
      logCount: 0,
      stats: { towers: 0, rentIn: 0, rentOut: 0 },
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload): PropertyTradeAction | null {
    if ((PLAIN as readonly string[]).includes(type)) return { type, payload: NONE } as PropertyTradeAction;
    if (!isRecord(payload)) return null;
    if ((ON_SPACE as readonly string[]).includes(type)) {
      if (!isNonNegativeInt(payload.space) || payload.space >= PT_SPACES) return null;
      return { type, payload: { space: payload.space } } as PropertyTradeAction;
    }
    if (type === 'BID') return isNonNegativeInt(payload.amount) && payload.amount > 0 ? { type, payload: { amount: payload.amount } } : null;
    if (type === 'OFFER') {
      if (!isNonNegativeInt(payload.space) || payload.space >= PT_SPACES || !isNonNegativeInt(payload.amount) || payload.amount < 1) return null;
      return { type, payload: { space: payload.space, amount: payload.amount } };
    }
    return null;
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    if (ptActor(state) !== 0) return state;
    const next = act(state, 0, action);
    if (!next) return state;
    return cpuTurns({ ...next, moves: state.moves + 1 });
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    const bonus = state.outcome === 'win' ? 1000 : state.outcome === 'draw' ? 400 : 0;
    const out = state.players.filter((p, i) => i > 0 && p.out).length;
    return Math.round((bonus + ptWorth(state, 0) / 4 + out * 200) * LEVEL_MULTIPLIER[state.level] * (1 + 0.2 * (state.opponents - 1)));
  },

  progress(state) {
    if (state.over) return 1;
    const byRounds = (state.round - 1) / (state.rounds > 0 ? state.rounds : PT_MAX_ROUNDS);
    const byOut = state.players.filter((p, i) => i > 0 && p.out).length / state.opponents;
    return Math.min(0.95, Math.max(byRounds, byOut));
  },

  achievements: [
    { id: 'property_trade_first_win', name: 'Landlord', description: 'Win a game of Property Trade', earned: (r) => r.outcome === 'win' },
    { id: 'property_trade_hard_table', name: 'Tycoon of the coast', description: 'Beat three computer players on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && r.opponents === 3 },
    { id: 'property_trade_tower', name: 'Skyline', description: 'Build a tower on one of your streets', earned: (r) => r.towers > 0 },
    { id: 'property_trade_last_standing', name: 'Last stall open', description: 'Win by sending every computer player bankrupt', earned: (r) => r.outcome === 'win' && r.bankrupted === r.opponents },
  ],

  result: (state) => ({
    outcome: state.outcome ?? 'draw',
    place: state.place ?? 1,
    worth: ptWorth(state, 0),
    cash: state.players[0].cash,
    properties: state.owner.filter((o) => o === 0).length,
    towers: state.stats.towers,
    rentIn: state.stats.rentIn,
    bankrupted: state.players.filter((p, i) => i > 0 && p.out).length,
    opponents: state.opponents,
    rounds: state.round,
    level: state.level,
  }),

  limits: {
    maxActions: 6000,
    maxDurationMs: () => 4 * 60 * 60 * 1000,
    minActionIntervalMs: 150,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  view: hidePropertyTrade,
};

/** What you may see: the order of the cards and the seed (the dice to come) are hidden. */
export function hidePropertyTrade(state: PropertyTradeState): PropertyTradeState {
  return { ...state, seed: '', elapsedMs: 0, decks: { lucky: state.decks.lucky.map(() => -1), hall: state.decks.hall.map(() => -1) } };
}
