/** Property Trade: how to play, events, the status line, a line for each thing that happened, playback frames and the board's layout, for the web and React Native views. */
import {
  PT_BOARD,
  PT_FINE,
  PT_GROUPS,
  PtLogEntry,
  PropertyTradeState,
  ptOptions,
  ptRent,
  ptWorth,
  unmortgageCost,
  mortgageValue,
} from '@sagegames/game-property-trade';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PlaybackFrame } from '../playback';

export const PROPERTY_TRADE_ID = 'game_property_trade_001';

export const propertyTradeGuide: GameGuide = {
  goal: 'Buy streets, collect rent and be the last player standing, or the richest when the rounds run out.',
  steps: [
    { title: 'Round the ring', text: 'Roll two dice and move round the 36 spaces. Every time you pass Motor Park you collect 200 cowries. Roll a double and you go again, but three doubles in a row send you to the Checkpoint.' },
    { title: 'Buying', text: 'Stop on a street, station or utility nobody owns and you may buy it at its price. If you don’t, it goes up for auction and anyone may bid for it.' },
    { title: 'Rent', text: 'Anyone who stops on your property pays you rent. Own a whole colour group and the rent on its empty streets doubles. Stations pay more the more of them you own; utilities charge four or ten times the roll.' },
    { title: 'Building', text: 'With a whole colour group you can build houses, evenly across the group, up to four on each street and then a tower. Each one raises the rent a lot. Sell buildings back for half, or mortgage property for half its price when cash runs short.' },
    { title: 'Cards and the Checkpoint', text: 'Lucky Stall and Town Hall cards move you or move money. At the Checkpoint, roll a double to leave, pay 50, or show a free pass. Owe more than you can raise and you are bankrupt.' },
    { title: 'Your first game', text: 'Buy most of what you stop on early, aim to complete a colour group (offer a computer cowries for the street you are missing), then build three houses on it. Keep some cash back for rent.' },
  ],
  switches: {
    'auctions=false': { title: 'No auctions', text: 'In this game a property nobody buys stays with the bank until someone stops on it again and buys it.' },
    'jailRent=false': { title: 'No rent from the Checkpoint', text: 'While a player waits at the Checkpoint, nobody pays them rent.' },
    'shadePot=true': { title: 'Shade Tree pot', text: 'Taxes, fines and card payments go into a pot in the middle. Stop on the Shade Tree and the pot is yours.' },
    'doubleStart=true': { title: 'Double pay on Motor Park', text: 'Stop exactly on Motor Park and you collect 400 cowries instead of 200.' },
  },
};

/** Words used by Property Trade only; a language pack can replace any of them (labels.gameText). */
export const propertyTradeText = {
  money: '{n, plural, one {# cowrie} other {# cowries}}',
  board: 'The board: 36 spaces round a square, starting at Motor Park in the top-left corner',
  cash: 'Cash',
  worth: 'Worth {n}',
  round: 'Round {n}',
  roundOf: 'Round {n} of {of}',
  pot: 'Pot: {n}',
  computerN: 'Computer {n}',
  /** You, inside a sentence: "Computer paid you 20". */
  youInside: 'you',
  held: 'At the Checkpoint',
  out: 'Bankrupt',
  passes: '{n, plural, one {# free pass} other {# free passes}}',
  roll: 'Roll the dice',
  buy: 'Buy for {n}',
  decline: 'Don’t buy',
  toAuction: 'Auction it',
  bid: 'Bid {n}',
  fold: 'Drop out',
  end: 'End turn',
  pay: 'Pay {n}',
  raise: 'Raise the money',
  bankrupt: 'Declare bankrupt',
  fine: 'Pay {n} to leave',
  usePass: 'Use a free pass',
  build: 'Build a house ({n})',
  buildTower: 'Build a tower ({n})',
  sell: 'Sell a building (+{n})',
  mortgage: 'Mortgage (+{n})',
  unmortgage: 'Pay off mortgage ({n})',
  offer: 'Offer {n}',
  offerMore: 'More',
  offerLess: 'Less',
  offersLeft: '{n, plural, one {# offer left this turn} other {# offers left this turn}}',
  close: 'Close',
  price: 'Price {n}',
  rent: 'Rent {n}',
  rents: 'Rent {base}; with houses {h1}, {h2}, {h3}, {h4}; with a tower {h5}',
  stationRent: 'Rent 25, 50, 100 or 200 for 1 to 4 stations',
  utilityRent: 'Rent 4 times the roll, or 10 times with both utilities',
  houseCost: 'Each house {n}',
  ownedBy: 'Owned by {name}',
  forSale: 'For sale',
  mortgaged: 'Mortgaged',
  houses: '{n, plural, one {# house} other {# houses}}',
  tower: 'A tower',
  group: '{name} group',
  tokens: 'Here: {names}',
  yourTurn: 'Your turn: roll the dice.',
  rollAgain: 'A double! Roll again.',
  inJail: 'You are held at the Checkpoint: roll a double, pay {n} or use a free pass.',
  forSalePrompt: '{name} is for sale at {n}.',
  cantAfford: 'You can’t afford {name} ({n}) unless you raise cash first.',
  buyOrAuction: 'Buy it or put it up for auction.',
  buyOrPass: 'Buy it or leave it with the bank.',
  auctionPrompt: 'Auction for {name}: {top}. Bid or drop out.',
  noBids: 'no bids yet',
  topBid: 'top bid {n} by {name}',
  inDebt: 'You owe {n} and have {cash}. Sell buildings or mortgage property to raise it.',
  broke: 'You owe {n} and can’t raise it: you are bankrupt.',
  endPrompt: 'Build, mortgage or make an offer, then end your turn.',
  keysHint: 'R roll, B buy, D don’t buy, E end turn, arrows to look round the board',
  logRoll: '{who} rolled {a} and {b}',
  logJump: '{who} moved to {space}',
  logSalary: '{who} collected {n} at Motor Park',
  logBuy: '{who} bought {space} for {n}',
  logAuction: '{who} won {space} at auction for {n}',
  logUnsold: '{space} stays with the bank',
  logRent: '{who} paid {owner} {n} rent on {space}',
  logTax: '{who} paid {n} at the {space}',
  logCard: '{who} drew a card: {text}',
  logCollect: '{who} collected {n}',
  logPay: '{who} paid {n}',
  logPayTo: '{who} paid {owner} {n}',
  logJail: '{who} went to the Checkpoint',
  logHeld: '{who} stayed at the Checkpoint',
  logFreeDouble: '{who} rolled a double and left the Checkpoint',
  logFreeFine: '{who} paid {n} and left the Checkpoint',
  logFreePass: '{who} used a free pass to leave the Checkpoint',
  logBuild: '{who} built a house on {space}',
  logTower: '{who} built a tower on {space}',
  logSell: '{who} sold a building on {space}',
  logMortgage: '{who} mortgaged {space}',
  logUnmortgage: '{who} paid off the mortgage on {space}',
  logTrade: '{who} bought {space} from {owner} for {n}',
  logRefused: '{owner} turned down {n} for {space}',
  logBankrupt: '{who} went bankrupt',
  logPot: '{who} collected the Shade Tree pot of {n}',
  logWorth: 'The rounds are up: the richest player wins',
  lucky0: 'Advance to Motor Park and collect your 200.',
  lucky1: 'Catch a ride to the nearest station. If someone owns it, pay them double.',
  lucky2: 'Treat yourself to a day on Banana Island Drive. Go there.',
  lucky3: 'Head to Ojuelegba Road. Collect 200 if you pass Motor Park.',
  lucky4: 'Wrong turning! Go back 3 spaces.',
  lucky5: 'Stopped at a roadblock. Go straight to the Checkpoint.',
  lucky6: 'Your stall sells out early. Collect 150.',
  lucky7: 'Diesel for the generator. Pay 40.',
  lucky8: 'You win the market cooking contest. Collect 100.',
  lucky9: 'Repairs on your buildings: pay 25 for each house and 100 for each tower.',
  lucky10: 'Free pass: leave the Checkpoint free. Keep it until you need it.',
  lucky11: 'Take a motorbike taxi to the nearest utility. If someone owns it, pay them ten times your roll.',
  lucky12: 'You are made chair of the traders’ union. Pay each player 50.',
  lucky13: 'Take the train from the Rail Terminus. Collect 200 if you pass Motor Park.',
  hall0: 'Advance to Motor Park and collect your 200.',
  hall1: 'Your savings group pays out. Collect 200.',
  hall2: 'Clinic bill. Pay 100.',
  hall3: 'School fees are due. Pay 50.',
  hall4: 'Your tailor refunds an overcharge. Collect 20.',
  hall5: 'Rent from your boys’ quarters. Collect 100.',
  hall6: 'An uncle leaves you something in his will. Collect 100.',
  hall7: 'Free pass: leave the Checkpoint free. Keep it until you need it.',
  hall8: 'Caught driving against the traffic. Go straight to the Checkpoint.',
  hall9: 'You sell the fabric left over from a wedding. Collect 50.',
  hall10: 'Estate dues: pay 40 for each house and 115 for each tower.',
  hall11: 'A consultancy fee comes in. Collect 25.',
  hall12: 'Your share for a friend’s party. Pay 50.',
  hall13: 'Your phone repair stand has a good month. Collect 60.',
  luckyDeck: 'Lucky Stall',
  hallDeck: 'Town Hall',
} as const;
export type PropertyTradeText = { [K in keyof typeof propertyTradeText]: string };

export const propertyTradeWords = (labels: SageLabels): PropertyTradeText => gameText(labels, PROPERTY_TRADE_ID, propertyTradeText as PropertyTradeText);

/** Token colours by seat: you first. */
export const PT_TOKEN_COLOURS = ['#2563eb', '#dc2626', '#16a34a', '#d97706'] as const;

/** A player's name: You, Computer, or Computer 1 to 3. */
/** A player inside a sentence, where "You" would be a capital in the middle. */
export const ptPlayerInside = (state: Pick<PropertyTradeState, 'players'>, p: number, labels: SageLabels): string =>
  p === 0 ? propertyTradeWords(labels).youInside : ptPlayerName(state, p, labels);

export function ptPlayerName(state: Pick<PropertyTradeState, 'players'>, p: number, labels: SageLabels): string {
  if (p === 0) return labels.you;
  return state.players.length > 2 ? fmt(labels, propertyTradeWords(labels).computerN, { n: p }) : labels.computer;
}

export const ptMoney = (labels: SageLabels, n: number) => fmt(labels, propertyTradeWords(labels).money, { n });

/** A card's words. */
export function ptCardText(labels: SageLabels, deck: 'lucky' | 'hall', card: number): string {
  return propertyTradeWords(labels)[`${deck}${card}` as 'lucky0'] ?? '';
}

/** One line for a log entry (null for a plain walk round the board). */
export function ptDescribe(state: Pick<PropertyTradeState, 'players'>, e: PtLogEntry, labels: SageLabels): string | null {
  const w = propertyTradeWords(labels);
  const who = ptPlayerName(state, e.by, labels);
  const space = e.space !== undefined && e.space >= 0 ? PT_BOARD[e.space].name : '';
  const n = ptMoney(labels, e.amount ?? 0);
  const owner = e.to !== undefined && e.to >= 0 ? (e.kind === 'refused' ? ptPlayerName : ptPlayerInside)(state, e.to, labels) : '';
  const v = { who, space, n, owner };
  switch (e.kind) {
    case 'roll':
      return fmt(labels, w.logRoll, { who, a: e.dice![0], b: e.dice![1] });
    case 'jump':
      return fmt(labels, w.logJump, v);
    case 'salary':
      return fmt(labels, w.logSalary, v);
    case 'buy':
      return fmt(labels, w.logBuy, v);
    case 'auction':
      return fmt(labels, w.logAuction, v);
    case 'unsold':
      return fmt(labels, w.logUnsold, v);
    case 'rent':
      return fmt(labels, w.logRent, v);
    case 'tax':
      return fmt(labels, w.logTax, v);
    case 'card':
      return fmt(labels, w.logCard, { who, text: ptCardText(labels, e.deck!, e.card!) });
    case 'collect':
      return fmt(labels, w.logCollect, v);
    case 'pay':
      return fmt(labels, e.to !== undefined && e.to >= 0 ? w.logPayTo : w.logPay, v);
    case 'jail':
      return fmt(labels, w.logJail, v);
    case 'held':
      return fmt(labels, w.logHeld, v);
    case 'free':
      return fmt(labels, e.how === 'double' ? w.logFreeDouble : e.how === 'pass' ? w.logFreePass : w.logFreeFine, v);
    case 'build':
      return fmt(labels, e.changes?.[0]?.[2] === 5 ? w.logTower : w.logBuild, v);
    case 'sell':
      return fmt(labels, w.logSell, v);
    case 'mortgage':
      return fmt(labels, w.logMortgage, v);
    case 'unmortgage':
      return fmt(labels, w.logUnmortgage, v);
    case 'trade':
      return fmt(labels, w.logTrade, v);
    case 'refused':
      return fmt(labels, w.logRefused, v);
    case 'bankrupt':
      return fmt(labels, w.logBankrupt, v);
    case 'pot':
      return fmt(labels, w.logPot, v);
    case 'worth':
      return w.logWorth;
    default:
      return null;
  }
}

/** The latest lines worth reading, newest last. */
export function ptFeed(state: PropertyTradeState, labels: SageLabels, count = 6): Array<{ n: number; by: number; text: string }> {
  const out: Array<{ n: number; by: number; text: string }> = [];
  for (let i = state.log.length - 1; i >= 0 && out.length < count; i--) {
    const text = ptDescribe(state, state.log[i], labels);
    if (text) out.unshift({ n: state.log[i].n, by: state.log[i].by, text });
  }
  return out;
}

/** The card drawn in the turn on show, if any. */
export function ptLastCard(state: PropertyTradeState): PtLogEntry | null {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i];
    if (e.by !== state.turn) return null;
    if (e.kind === 'card') return e;
  }
  return null;
}

const fresh = (prev: PropertyTradeState, next: PropertyTradeState) => next.log.filter((e) => e.n > prev.logCount);

/** Your dice, rent you took and paid, and the end of the game. */
export const propertyTradeEvents: EventDetector<PropertyTradeState> = (prev, next) => {
  if (next.logCount === prev.logCount && next.over === prev.over) return [];
  const events: GameEvent[] = [];
  const entries = fresh(prev, next);
  const roll = [...entries].reverse().find((e) => e.kind === 'roll' && e.by === 0);
  if (roll) events.push({ kind: 'diceRolled', dice: roll.dice!.slice() });
  const took = entries.filter((e) => e.kind === 'rent' && e.to === 0).reduce((n, e) => n + (e.amount ?? 0), 0);
  const paid = entries.filter((e) => e.kind === 'rent' && e.by === 0).reduce((n, e) => n + (e.amount ?? 0), 0);
  if (took > 0) events.push({ kind: 'scored', points: took });
  if (paid > 0) events.push({ kind: 'pointsLost', points: paid });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line under the board: what to do now (null while the computers play, and at the end). */
export function propertyTradeStatus(state: PropertyTradeState, labels: SageLabels): string | null {
  if (state.over) return null;
  const w = propertyTradeWords(labels);
  if (state.auction) {
    if (state.auction.toAct !== 0) return null;
    const a = state.auction;
    const top = a.leader < 0 ? w.noBids : fmt(labels, w.topBid, { n: ptMoney(labels, a.bid), name: ptPlayerInside(state, a.leader, labels) });
    return fmt(labels, w.auctionPrompt, { name: PT_BOARD[a.space].name, top });
  }
  if (state.turn !== 0) return null;
  const o = ptOptions(state, 0);
  const me = state.players[0];
  switch (state.phase) {
    case 'debt':
      return o.bankrupt ? fmt(labels, w.broke, { n: ptMoney(labels, state.debt!.amount) }) : fmt(labels, w.inDebt, { n: ptMoney(labels, state.debt!.amount), cash: ptMoney(labels, me.cash) });
    case 'buy': {
      const sp = PT_BOARD[state.pending];
      const head = fmt(labels, o.buy ? w.forSalePrompt : w.cantAfford, { name: sp.name, n: ptMoney(labels, sp.price!) });
      return `${head} ${state.auctions ? w.buyOrAuction : w.buyOrPass}`;
    }
    case 'roll':
      if (me.jail > 0) return fmt(labels, w.inJail, { n: PT_FINE });
      return state.rollAgain ? w.rollAgain : w.yourTurn;
    case 'end': {
      const mine = [...state.log].reverse().find((e) => e.by === 0 && e.kind !== 'move' && e.kind !== 'roll');
      const said = mine ? ptDescribe(state, mine, labels) : null;
      return said ? `${said}. ${w.endPrompt}` : w.endPrompt;
    }
    default:
      return null;
  }
}

/** One space, read aloud: its name, price or owner, buildings and who is standing on it. */
export function ptSpaceLabel(state: PropertyTradeState, i: number, labels: SageLabels): string {
  const w = propertyTradeWords(labels);
  const sp = PT_BOARD[i];
  const parts = [sp.name];
  if (sp.group !== undefined) parts.push(fmt(labels, w.group, { name: PT_GROUPS[sp.group].name }));
  if (sp.price !== undefined) {
    const o = state.owner[i];
    if (o < 0) parts.push(`${w.forSale}, ${fmt(labels, w.price, { n: ptMoney(labels, sp.price) })}`);
    else {
      parts.push(fmt(labels, w.ownedBy, { name: ptPlayerName(state, o, labels) }));
      if (state.mortgaged[i]) parts.push(w.mortgaged);
      else if (state.houses[i] === 5) parts.push(w.tower);
      else if (state.houses[i] > 0) parts.push(fmt(labels, w.houses, { n: state.houses[i] }));
      const rent = ptRent(state, i, 7);
      if (rent > 0 && sp.kind !== 'utility') parts.push(fmt(labels, w.rent, { n: ptMoney(labels, rent) }));
    }
  } else if (sp.tax) parts.push(ptMoney(labels, sp.tax));
  const here = state.players.map((p, q) => (!p.out && p.pos === i ? ptPlayerName(state, q, labels) : null)).filter((x): x is string => !!x);
  if (here.length) parts.push(fmt(labels, w.tokens, { names: here.join(', ') }));
  return parts.join(', ');
}

/** Lines for the space panel: price and rents. */
export function ptSpaceDetails(i: number, labels: SageLabels): string[] {
  const w = propertyTradeWords(labels);
  const sp = PT_BOARD[i];
  const price = sp.price !== undefined ? fmt(labels, w.price, { n: ptMoney(labels, sp.price) }) : '';
  if (sp.kind === 'street') {
    const r = sp.rents!;
    return [price, fmt(labels, w.rents, { base: r[0], h1: r[1], h2: r[2], h3: r[3], h4: r[4], h5: r[5] }), fmt(labels, w.houseCost, { n: ptMoney(labels, sp.house!) })];
  }
  if (sp.kind === 'station') return [price, w.stationRent];
  if (sp.kind === 'utility') return [price, w.utilityRent];
  if (sp.tax) return [ptMoney(labels, sp.tax)];
  return [];
}

export type PtSpaceAction = { type: 'BUILD' | 'SELL' | 'MORTGAGE' | 'UNMORTGAGE'; amount: number; tower?: boolean };

/** What you may do with a space now from the space panel. */
export function ptSpaceActions(state: PropertyTradeState, i: number): PtSpaceAction[] {
  const o = ptOptions(state, 0);
  const out: PtSpaceAction[] = [];
  if (o.build.includes(i)) out.push({ type: 'BUILD', amount: PT_BOARD[i].house!, tower: state.houses[i] === 4 });
  if (o.sell.includes(i)) out.push({ type: 'SELL', amount: Math.floor(PT_BOARD[i].house! / 2) });
  if (o.mortgage.includes(i)) out.push({ type: 'MORTGAGE', amount: mortgageValue(i) });
  if (o.unmortgage.includes(i)) out.push({ type: 'UNMORTGAGE', amount: unmortgageCost(i) });
  return out;
}

/** Everyone's worth, for the player list. */
export const ptWorths = (state: PropertyTradeState) => state.players.map((_, p) => ptWorth(state, p));

/** A first offer for a computer's property: a little over its price, in fives, within your cash. */
export function ptFirstOffer(state: PropertyTradeState, i: number): number {
  return Math.max(1, Math.min(state.players[0].cash, Math.round(((PT_BOARD[i].price ?? 0) * 1.3) / 5) * 5));
}

// ---------------------------------------------------------------- Board layout

/** Where space `i` sits on a 10 by 10 ring: [column, row]. Motor Park is the top-left corner. */
export function ptCell(i: number): [number, number] {
  if (i <= 9) return [i, 0];
  if (i <= 18) return [9, i - 9];
  if (i <= 27) return [27 - i, 9];
  return [0, 36 - i];
}

/** Which side a space is on, so its colour band faces the middle. */
export function ptSide(i: number): 'top' | 'right' | 'bottom' | 'left' | 'corner' {
  if (i % 9 === 0) return 'corner';
  if (i < 9) return 'top';
  if (i < 18) return 'right';
  if (i < 27) return 'bottom';
  return 'left';
}

/** A short mark for spaces that aren't streets. */
export const PT_MARKS: Partial<Record<string, string>> = {
  start: '➜',
  station: '⛟',
  utility: '⚡',
  lucky: '?',
  hall: '✉',
  tax: '¤',
  checkpoint: '▦',
  rest: '♣',
  roadblock: '⛔',
};

// ---------------------------------------------------------------- Playback

/** Time per space as a token walks, and the pause to read the other moments (ms at scale 1). */
export const PT_MS = { step: 110, roll: 450, jump: 450, card: 1500, money: 650, small: 350, reply: 300 } as const;

const msFor = (e: PtLogEntry): number => {
  switch (e.kind) {
    case 'roll':
      return PT_MS.roll;
    case 'card':
      return PT_MS.card;
    case 'jump':
    case 'jail':
      return PT_MS.jump;
    case 'build':
    case 'sell':
    case 'mortgage':
    case 'unmortgage':
    case 'unsold':
    case 'held':
      return PT_MS.small;
    case 'worth':
      return 0;
    default:
      return PT_MS.money;
  }
};

/**
 * Everything since `prev`, played back: dice, tokens walking a space at a time, cards, rent and
 * purchases, one moment after another. Null when there is nothing worth replaying, or when the
 * entries don't lead to `next`'s board.
 */
export function propertyTradeFrames(prev: PropertyTradeState, next: PropertyTradeState): PlaybackFrame<PropertyTradeState>[] | null {
  const entries = fresh(prev, next);
  if (!entries.length || entries[0].n !== prev.logCount + 1) return null;
  if (!entries.some((e) => e.kind === 'roll' || e.kind === 'card' || e.by !== 0)) return null;
  const owner = prev.owner.slice();
  const houses = prev.houses.slice();
  const mortgaged = prev.mortgaged.slice();
  const out = prev.players.map((p) => p.out);
  let dice = prev.dice;
  const frames: PlaybackFrame<PropertyTradeState>[] = [];
  const shown = (e: PtLogEntry, pos: number[], upTo: number): PropertyTradeState => ({
    ...next,
    players: next.players.map((p, q) => ({ ...p, pos: pos[q], cash: e.cash[q], jail: e.jail[q], out: out[q] })),
    owner: owner.slice(),
    houses: houses.slice(),
    mortgaged: mortgaged.slice(),
    dice,
    pot: e.pot,
    turn: e.by,
    phase: 'roll',
    auction: null,
    debt: null,
    log: [...prev.log, ...entries.slice(0, upTo + 1)],
    logCount: e.n,
    over: false,
    outcome: undefined,
    place: undefined,
    finalWorth: undefined,
  });
  entries.forEach((e, k) => {
    for (const [i, o, h, m] of e.changes ?? []) {
      owner[i] = o;
      houses[i] = h;
      mortgaged[i] = m === 1;
    }
    if (e.kind === 'roll') dice = e.dice!;
    if (e.kind === 'bankrupt') out[e.by] = true;
    const by = e.by === 0 ? ('you' as const) : ('cpu' as const);
    if (e.kind === 'move' && e.steps) {
      const dir = Math.sign(e.steps);
      for (let s = 1; s <= Math.abs(e.steps); s++) {
        const pos = e.pos.slice();
        pos[e.by] = (e.from! + dir * s + PT_BOARD.length) % PT_BOARD.length;
        frames.push({ state: shown(e, pos, k), ms: PT_MS.step, by });
      }
    } else frames.push({ state: shown(e, e.pos, k), ms: msFor(e), by });
    if (entries[k + 1] && entries[k + 1].by !== e.by) frames[frames.length - 1].ms += PT_MS.reply;
  });
  const same = owner.every((o, i) => o === next.owner[i] && houses[i] === next.houses[i] && mortgaged[i] === next.mortgaged[i]);
  if (!same || frames.length < 2) return null;
  frames.push({ state: next, ms: 0, by: entries[entries.length - 1].by === 0 ? 'you' : 'cpu' });
  return frames;
}
