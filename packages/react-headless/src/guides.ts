/**
 * How-to-play guides for the two-player games: a few short steps read beside a practice board,
 * then a note on what the chosen rule set changes. Hosts and language packs can replace any part
 * through `labels.guides` (by game id); whatever they leave out stays in English.
 */
import type { SageLabels } from './labels';
import { MODERN_GUIDES } from './modern/guides';

export interface GuideStep {
  title: string;
  text: string;
}

export interface GameGuide {
  /** One line: how you win. */
  goal: string;
  steps: GuideStep[];
  /** The config key of the rule set ('variant' or 'rules'), when the game has more than one. */
  ruleKey?: string;
  /** What each rule set changes, by its value. */
  ruleSets?: Record<string, GuideStep>;
  /**
   * What a rule switch changes when the player flips it from its usual position, by "key=value"
   * (for example "mustCapture=false"). Shown after the rule set's note.
   */
  switches?: Record<string, GuideStep>;
}

const AFRICAN_GUIDES: Record<string, GameGuide> = {
  game_ayo_001: {
    goal: 'Capture more than half of the 48 seeds.',
    steps: [
      { title: 'The board', text: 'You own the six pits on your side and the other player owns the six facing you. Every pit starts with four seeds.' },
      { title: 'Sowing', text: 'Tap one of your pits. Its seeds are dropped one by one into the next pits, going round the board anticlockwise. A pit with 12 or more seeds skips the pit it came from.' },
      { title: 'Capturing', text: 'If your last seed lands in the other player’s pit and makes it 2 or 3, you take those seeds. Then look at the pit before it: if that one also has 2 or 3, you take it too, and so on along their row.' },
      { title: 'Keep them playing', text: 'If the other player’s row is empty, you must play a pit that sends seeds over to them. If you can’t, you take the seeds left on the board.' },
      { title: 'Your first game', text: 'Try a few moves on the practice board below. Count the seeds in a pit to see where your last one will land.' },
    ],
    switches: {
      'mustFeed=false': { title: 'Feeding is off', text: 'In this game you don’t have to send seeds to an empty row. A player with no seeds and no move ends the game, and the other player takes the seeds left.' },
      'skipStart=false': { title: 'No skipping', text: 'In this game a pit with 12 or more seeds drops a seed back into the pit it came from too.' },
      'chainCapture=false': { title: 'One pit only', text: 'In this game you take only the pit your last seed lands in. The pits before it stay where they are.' },
    },
    ruleKey: 'variant',
    ruleSets: {
      ayo: { title: 'Ayo Olopon', text: 'The Yoruba rules: a move may capture every seed the other player has left.' },
      oware: { title: 'Oware (Abapa)', text: 'The Akan rules: a move that would take every seed from the other player’s row captures nothing, so you leave them something to play.' },
      store: { title: 'Six-pit store', text: 'Each player also has a store: yours is at your right-hand end. Sowing drops a seed in your own store as it passes and skips the other player’s. If your last seed lands in your store, play again. If it lands in an empty pit on your side, take it and every seed in the pit facing it. When either row runs out, each player banks the seeds left on their own row and the bigger store wins. The feeding, skipping and row-capture switches don’t apply here.' },
    },
  },
  game_draughts_001: {
    goal: 'Take all the other player’s pieces, or leave them with no move.',
    steps: [
      { title: 'Moving', text: 'Your pieces stand on the dark squares. A piece (a man) moves one square diagonally forward to an empty square.' },
      { title: 'Capturing', text: 'Jump diagonally over a piece next to you onto the empty square just behind it to take it. If you can capture, you must. After a jump, keep jumping with the same piece while you can.' },
      { title: 'Kings', text: 'A man that reaches the far row becomes a king. A king moves any number of squares along a diagonal, forwards or backwards, and captures from a distance.' },
      { title: 'Draws', text: 'If only kings move for a long time with nothing taken, the game is a draw.' },
      { title: 'Your first game', text: 'Play a few moves on the practice board below. Tap a piece, then the square it goes to.' },
    ],
    switches: {
      'mustCapture=false': { title: 'Capturing is optional', text: 'In this game you may make a plain move even when a capture is open. Once you start a capture, finish it.' },
      'flyingKings=false': { title: 'Short kings', text: 'In this game a king moves one square at a time, forwards or backwards, and jumps only a piece right next to it.' },
    },
    ruleKey: 'rules',
    ruleSets: {
      african: { title: 'African 10×10', text: '50 squares a side. Men may capture backwards too, and you may choose any capture sequence.' },
      ghanaian: { title: 'Ghanaian 10×10', text: 'As African 10×10, but a player left with a single piece loses.' },
      tanzanian: { title: 'Tanzanian 8×8', text: 'A smaller board. Men capture forwards only, and you may choose any capture sequence.' },
      kenyan: { title: 'Kenyan 8×8', text: 'Men capture forwards only, and a capturing king must land on the square just past the piece it takes.' },
      mozambican: { title: 'Mozambican 8×8', text: 'Men capture backwards too. You must take the capture worth most, a king counting as two. With only kings against a lone king, the stronger side must win within 13 moves.' },
      international: { title: 'International 10×10', text: 'Men capture backwards too, and you must take the capture that takes the most pieces. A man passing the far row during a capture only becomes a king if it ends its move there.' },
      english: { title: 'English Checkers 8×8', text: 'Twelve pieces each on a small board. Men move and capture forwards only, and you may choose any capture sequence. A king moves and jumps one square at a time, forwards or backwards, so the Flying kings switch changes nothing here. A man that reaches the far row during a capture is crowned and its move ends.' },
    },
  },
  game_whot_001: {
    goal: 'Be the first to play all the cards in your hand.',
    steps: [
      { title: 'Matching', text: 'Play a card with the same shape or the same number as the card on top of the pile. If nothing matches, go to market and pick one card.' },
      { title: 'Whot cards', text: 'A Whot card (20) can be played on anything. You then call the shape the next player must play.' },
      { title: 'Special cards', text: '1 Hold on: play again. 2 Pick two and 5 Pick three: the next player picks from the market, unless they pass it on with the same number. 8 Suspension: the next player misses a turn. 14 General market: everyone else picks one.' },
      { title: 'Last card', text: 'When someone is down to one card, everyone is told. If the market runs out, hands are counted and the lowest wins.' },
      { title: 'Your first game', text: 'Try a hand on the practice table below. Tap a card to play it.' },
    ],
    switches: {
      'stackPicks=false': { title: 'No adding up', text: 'In this game a Pick Two or Pick Three passed on with the same number stays at two or three cards. It doesn’t add up.' },
      'holdOn=false': { title: 'No Hold On', text: 'In this game a 1 is an ordinary card. Your turn ends after you play it.' },
      'pickTwo=false': { title: 'No Pick Two', text: 'In this game a 2 is an ordinary card. Nobody has to pick up after it.' },
      'pickThree=false': { title: 'No Pick Three', text: 'In this game a 5 is an ordinary card. Nobody has to pick up after it.' },
      'suspension=false': { title: 'No Suspension', text: 'In this game an 8 is an ordinary card. The next player still gets their turn.' },
      'generalMarket=false': { title: 'No General Market', text: 'In this game a 14 is an ordinary card. Nobody goes to market because of it.' },
    },
  },
  game_dara_001: {
    goal: 'Leave the other player with fewer than three pieces, or with no move.',
    steps: [
      { title: 'Placing', text: 'Each side has 12 pieces. Take turns placing one on an empty point. You may not place a piece where it makes three in a row.' },
      { title: 'Moving', text: 'Once all pieces are down, move one piece one step up, down, left or right to an empty point.' },
      { title: 'Taking', text: 'A move that makes exactly three of your pieces in a row, across or down, lets you take any one of the other player’s pieces. Four in a row takes nothing.' },
      { title: 'Your first game', text: 'Place a few pieces on the practice board below. Plan rows you can open and close later.' },
    ],
    switches: {
      'placeRows=true': { title: 'Rows while placing', text: 'In this game you may place a piece that makes three in a row. A row made while placing takes nothing.' },
      'rowsOfFour=false': { title: 'No rows of four', text: 'In this game no move may make four or more of your pieces in a line.' },
    },
  },
  game_fanorona_001: {
    goal: 'Take all the other player’s pieces, or leave them with no move.',
    steps: [
      { title: 'The board', text: 'Pieces move along the lines to the next empty point. Every point has straight lines, and every other point has diagonals too.' },
      { title: 'Approach', text: 'Move towards an enemy piece so that it sits right after the point you land on. You take it and every enemy piece in an unbroken line behind it.' },
      { title: 'Withdrawal', text: 'Move straight away from an enemy piece next to you. You take it and the unbroken line behind it. If a move could do both, you choose which.' },
      { title: 'Capture runs', text: 'Capturing is compulsory. After a capture the same piece may capture again, changing direction each time and never returning to a point it has visited. You may stop when you like. On the very first turn, only one capture is allowed.' },
      { title: 'Your first game', text: 'Try the opening on the practice board below: only the centre point is empty.' },
    ],
    switches: {
      'mustCapture=false': { title: 'Capturing is optional', text: 'In this game you may make a plain move even when a capture is open.' },
      'captureRuns=false': { title: 'One capture a turn', text: 'In this game your turn ends after one capture. You can’t carry on with the same piece.' },
      'firstTurnSingle=false': { title: 'Full first turn', text: 'In this game the very first turn may carry on capturing like any other turn.' },
    },
  },
  game_morabaraba_001: {
    goal: 'Leave the other player with two pieces, or with no move.',
    steps: [
      { title: 'Placing', text: 'Each side has 12 pieces (cows). Take turns placing one on an empty point of the three squares.' },
      { title: 'Mills', text: 'Three of your pieces along one line make a mill. Making a mill lets you take one of the other player’s pieces, but not one in a mill unless all of theirs are.' },
      { title: 'Moving', text: 'Once all pieces are down, move a piece along a line to the next empty point. Open a mill and close it again to take another piece.' },
      { title: 'Flying', text: 'A side down to three pieces may fly: move a piece to any empty point.' },
      { title: 'Your first game', text: 'Place a few pieces on the practice board below. Corners join the diagonals too.' },
    ],
    switches: {
      'flying=false': { title: 'No flying', text: 'In this game nobody flies. A side down to three pieces still moves along the lines.' },
      'millsSafe=false': { title: 'Mills aren’t safe', text: 'In this game you may shoot any of the other player’s pieces, even one standing in a mill.' },
    },
  },
  game_tsoro_001: {
    goal: 'Capture all the other player’s seeds.',
    steps: [
      { title: 'The board', text: 'Four rows of 8 holes. You own the two rows nearest you, the inner one and the outer one. Every hole starts with 2 seeds.' },
      { title: 'Sowing', text: 'Pick a hole with two or more seeds. Its seeds go one by one round your own two rows, anticlockwise. You may move a single seed only when no hole has two.' },
      { title: 'Keep going', text: 'If your last seed lands in a hole that already had seeds, pick them all up and keep sowing. If it lands in an empty hole, your turn ends.' },
      { title: 'Capturing', text: 'If your last seed lands in a full hole of your inner row and both of the other player’s holes in that column have seeds, you take both and your turn ends.' },
      { title: 'Your first game', text: 'Try a few moves on the practice board below. After 100 moves each, whoever has more seeds wins.' },
    ],
    switches: {
      'relay=false': { title: 'No relays', text: 'In this game your turn ends where your last seed lands, after any capture there. You don’t pick up and keep sowing.' },
      'singlesLast=false': { title: 'Singles any time', text: 'In this game you may move a single seed whenever you like, even when a hole has two or more.' },
    },
  },
  game_tsoro_yematatu_001: {
    goal: 'Get your three pieces in a line.',
    steps: [
      { title: 'The board', text: 'A triangle of seven points joined by five lines of three.' },
      { title: 'Placing', text: 'Take turns placing your three pieces on empty points.' },
      { title: 'Moving', text: 'Then move a piece along a line to the next point, or jump over one piece of either colour to the empty point beyond. Nothing is captured.' },
      { title: 'Your first game', text: 'Try it on the practice board below. Keep the centre point if you can.' },
    ],
    switches: {
      'jumping=false': { title: 'No jumping', text: 'In this game pieces only step along a line to the next empty point. A side that can’t move loses.' },
    },
  },
};

/** Every game's how-to-play guide, by game id: the African games, then the modern set. */
export const defaultGuides: Record<string, GameGuide> = { ...AFRICAN_GUIDES, ...MODERN_GUIDES };

/** Games with a how-to-play guide. */
export function hasGuide(gameId: string): boolean {
  return gameId in defaultGuides;
}

/**
 * The guide for a game in the labels' language, with the chosen rule set's note after the goal.
 * Returns null for a game with no guide.
 */
export function guideFor(labels: Pick<SageLabels, 'guides'>, gameId: string, config?: Record<string, unknown> | null): { goal: string; steps: GuideStep[] } | null {
  const base = defaultGuides[gameId];
  if (!base) return null;
  const local = labels.guides?.[gameId] ?? {};
  const guide: GameGuide = {
    ...base,
    ...local,
    ruleSets: { ...base.ruleSets, ...local.ruleSets },
    switches: { ...base.switches, ...local.switches },
    steps: local.steps?.length === base.steps.length ? local.steps : base.steps,
  };
  const steps = [...guide.steps];
  const ruleValue = guide.ruleKey ? config?.[guide.ruleKey] : undefined;
  const chosen = guide.ruleSets && (typeof ruleValue === 'string' ? guide.ruleSets[ruleValue] : guide.ruleSets[Object.keys(guide.ruleSets)[0]]);
  if (chosen) steps.splice(steps.length - 1, 0, chosen);
  // Rule switches the player flipped from their usual position.
  for (const [when, step] of Object.entries(guide.switches ?? {})) {
    const [key, value] = when.split('=');
    if (config && key in config && String(config[key]) === value) steps.splice(steps.length - 1, 0, step);
  }
  return { goal: guide.goal, steps };
}
