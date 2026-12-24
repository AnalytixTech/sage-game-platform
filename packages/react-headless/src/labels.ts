/**
 * Every user-facing string, so hosts can translate or reword them. A label can hold values in
 * braces, {n}, and plural forms for counts, {n, plural, one {# seed} other {# seeds}}, with the
 * forms of the labels' `locale` (zero, one, two, few, many, other; see plural.ts). Fill them
 * with fmt(labels, labels.key, { n: 3 }).
 */
import type { GameGuide } from './guides';
import { pluralForm } from './plural';

export const defaultLabels = {
  /** The language of these labels (BCP 47), for plural forms and number formats. */
  locale: 'en',
  /** 'rtl' for right-to-left languages such as Arabic. */
  direction: 'ltr' as 'ltr' | 'rtl',
  loading: 'Loading game…',
  play: 'Play',
  // Catalog filter
  catalogAll: 'All',
  catalogAfrican: 'African board games',
  catalogBoard: 'Board games',
  catalogCards: 'Cards',
  catalogWord: 'Word',
  catalogPuzzle: 'Puzzles',
  catalogQuiz: 'Quiz',
  catalogFilter: 'Show games',
  playAgain: 'Play again',
  pause: 'Pause',
  resume: 'Resume',
  paused: 'Paused',
  quit: 'End game',
  quitConfirm: 'End this game? Your current score will be submitted.',
  submitting: 'Checking your score…',
  retrying: 'Connection trouble, retrying…',
  tryAgain: 'Try again',
  /** Shown in place of a game that stopped working. */
  gameCrashed: 'Something went wrong and this game stopped.',
  close: 'Close',
  score: 'Score',
  time: 'Time',
  yourScore: 'Your score',
  rank: 'Rank',
  leaderboard: 'Leaderboard',
  verified: 'Verified score',
  notRanked: 'This score is not ranked.',
  rejected: "We couldn't verify this game, so it doesn't count.",
  you: 'You',
  /** A leaderboard row for someone whose name your backend didn't send. */
  player: 'Player',
  noScoresYet: 'No scores yet. Be the first!',
  boardFailed: "Couldn't load the leaderboard.",
  /** Tabs of a leaderboard outside a game. */
  boardPeriod: 'Leaderboard period',
  boardToday: 'Today',
  boardThisWeek: 'This week',
  boardThisMonth: 'This month',
  boardAllTime: 'All time',
  /** An empty board, for a player whose score didn't count. */
  noScores: 'No scores yet.',
  /** Boards that count solo scores a modified app could have cheated at. */
  casualBoard: 'Casual scores',
  soloNotOnBoard: "Solo scores in this game don't go on the leaderboard.",
  lateNotOnBoard: 'This score arrived too late for the leaderboard, but it counts toward your streak and XP.',
  challengeNotOnBoard: "Challenge scores count on the challenge's own board.",
  getReady: 'Get ready',
  timed: 'Timed',
  pauseAnytime: 'Pause anytime',
  newBest: 'Top of the board!',
  battleChip: 'Battle',
  // Practice
  practice: 'Practice',
  practiceHint: "Practice games aren't ranked and don't count toward streaks or badges.",
  practiceChip: 'Practice, not ranked',
  // Progress on the result screen
  streakDays: '{n, plural, one {# day in a row} other {# days in a row}}',
  levelN: 'Level {n}',
  xpGained: '+{n} XP',
  xpToNext: '{n} XP to level {level}',
  levelUp: 'Level up!',
  personalBest: 'Personal best!',
  newBadges: '{n, plural, one {New badge} other {# new badges}}',
  // Challenges and sharing
  dailyChallenge: 'Daily challenge',
  beatScoreOf: 'Beat {name}’s {score}',
  challengeBeaten: 'You beat {name}’s {score}!',
  challengeMissed: '{name} scored {score}. Try again?',
  challengeFriend: 'Challenge a friend',
  shareText: 'I scored {score} in {game}. Can you beat it?',
  shareCopied: 'Link copied',
  yourPlace: 'You placed #{n}',
  // Review (after a game ends)
  continue: 'Continue',
  reviewFinished: 'Finished!',
  reviewQuit: 'Game over',
  /** A puzzle solved, or not. Games against someone say who won instead (turnYouWon, turnYouLost, turnDraw). */
  reviewWon: 'You did it!',
  reviewLost: 'Not this time',
  /** Lost to a table of players, when there is no one winner to name. */
  youLost: 'You lost this one',
  // Word search definitions
  gotIt: 'Got it',
  definitionHint: 'Tap a found word to see its meaning',
  definitionA11yHint: 'Shows the meaning',
  // Quiz
  question: 'Question',
  correct: 'Correct!',
  wrongAnswerWas: 'The answer was',
  timeUp: "Time's up",
  // Sudoku
  notes: 'Notes',
  erase: 'Erase',
  hint: 'Hint',
  hints: 'Hints',
  mistakes: 'Mistakes',
  // Memory
  moves: 'Moves',
  pairs: 'Pairs',
  // Word search / rush
  found: 'Found',
  words: 'Words',
  submitWord: 'Submit',
  clear: 'Clear',
  notAWord: 'Not a word',
  alreadyFound: 'Already found',
  tooShort: 'Too short',
  notAdjacent: 'Tiles must touch',
  skippedWords: "Some words didn't fit the grid",
  // Ayo
  seeds: 'Seeds',
  computer: 'Computer',
  yourTurn: 'Your turn: pick a pit',
  youCaptured: 'You captured {n}',
  computerCaptured: 'Computer captured {n}. Your turn.',
  computerPlayed: 'Computer moved. Your turn.',
  computerMoving: 'Computer is moving…',
  ayoKeysHint: 'Keys 1 to 6, or arrows and Enter',
  // Board games with pieces
  pieces: 'Pieces',
  pickPiece: 'Your turn: pick a piece',
  pickLanding: 'Now tap where it goes',
  keepJumping: 'Keep jumping',
  mustCapture: 'You must capture',
  crowned: 'Crowned!',
  computerTook: 'Computer took {n}. Your turn.',
  boardKeysHint: 'Arrows to move, Enter to pick and place, Esc to cancel',
  placePiece: 'Your turn: place a piece ({n} left)',
  threeInLine: 'Three in a line!',
  pickCapture: 'Three in a row! Tap a computer piece to take',
  flyAnywhere: 'Down to three: tap any empty point',
  tsoroKeysHint: 'Arrows to move between your holes, Enter to sow',
  fanoChoose: 'It takes both ways: tap the piece to start the line you take',
  fanoContinue: 'Keep taking with the same piece, or stop here',
  fanoStop: 'Stop here',
  fanoKeysHint: 'Arrows to move, Enter to tap, S to stop a capture run',
  // Whot
  cards: 'Cards',
  whotShapes: { circle: 'Circle', triangle: 'Triangle', cross: 'Cross', square: 'Square', star: 'Star', whot: 'Whot' },
  whotMarket: 'Market',
  whotGoToMarket: 'Go to market',
  whotPickCards: 'Pick {n}',
  whotYourTurn: 'Your turn: play a matching card',
  whotNoMatch: 'Nothing matches. Go to market.',
  whotCalled: 'Play a {shape}, or a Whot card',
  whotMustPick: 'Pick {n} from the market',
  whotPickOrDefend: 'Play a {number} to pass it on, or pick {n}',
  whotChooseShape: 'Which shape do you want?',
  whotPutBack: 'Put it back',
  whotLastCard: '{who} is on last card!',
  whotPlayed: '{who} played {card}',
  whotPlayedWhot: '{who} played Whot and wants {shape}',
  whotWentToMarket: '{who} went to market',
  whotPicked: '{who} picked {n}',
  whotSkipped: '{who} was suspended',
  whotTender: 'No cards left to draw, so hands were counted',
  whotKeysHint: 'Arrows to choose, Enter to play, M for market, 1 to 5 for a shape',
  // Battles
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting…',
  battle: 'Battle',
  waitingForPlayers: 'Waiting for players',
  readyUp: "I'm ready",
  youAreReady: "You're ready. Waiting for the others…",
  statusReady: 'Ready',
  statusInvited: 'Not ready',
  statusOffline: 'Offline',
  leave: 'Leave',
  startsIn: 'Starting in',
  go: 'Go!',
  youFinished: 'You finished! Waiting for the others…',
  youForfeited: 'You left this race. Waiting for the others…',
  standings: 'Standings',
  winner: 'Winner',
  youWon: 'You won!',
  youPlaced: 'You placed',
  forfeited: 'Left',
  matchCancelled: 'Not enough players were ready, so this battle was cancelled.',
  needMorePlayers: 'Needs at least {n} players',
  playersJoinedOf: '{n} of {max} players',
  // Play a friend
  playFriend: 'Play a friend',
  turnYours: 'Your move',
  turnTheirs: "{name}'s move",
  turnWaiting: 'Waiting for {name}…',
  turnDeadline: 'Move within {time}',
  turnYouWon: 'You won!',
  turnYouLost: '{name} won',
  turnDraw: "It's a draw",
  turnResigned: '{name} resigned',
  turnTimedOut: '{name} ran out of time',
  resign: 'Resign',
  resignConfirm: 'Give up this game? {name} will win.',
  /** Backs out of the resign question. */
  keepPlaying: 'Keep playing',
  /** Beside Close during a Play a friend game: closing is not resigning. */
  turnSaved: 'Your game is saved',
  rematch: 'Rematch',
  rematchWaiting: '{name} wants a rematch',
  watchingLabel: 'Watching',
  watchersCount: '{n, plural, one {# watching} other {# watching}}',
  moveRefused: "That move isn't allowed",
  opponent: 'Opponent',
  // Tournament bracket
  tournamentKnockout: 'Knockout',
  tournamentLeague: 'League',
  tournamentBracket: 'Bracket',
  tournamentGames: 'Games',
  tournamentRound: 'Round {n}',
  tournamentRoundOf: 'Round {n} of {total}',
  tournamentFinal: 'Final',
  tournamentSemiFinals: 'Semi-finals',
  tournamentQuarterFinals: 'Quarter-finals',
  tournamentOpen: 'Not started yet',
  tournamentStartsAt: 'Starts {time}',
  tournamentPlayersIn: '{n, plural, one {# player} other {# players}} in',
  tournamentFinished: 'Finished',
  tournamentCancelled: 'Cancelled',
  tournamentRunning: 'In progress',
  tournamentWinner: '{name} won the tournament',
  tournamentYouWon: 'You won the tournament!',
  tournamentLive: 'Live',
  tournamentTimeLeft: '{time} left',
  tournamentBye: 'Bye',
  tournamentTbd: 'To be decided',
  tournamentDraw: 'Draw',
  tournamentWalkover: 'Walkover',
  tournamentYourGame: 'Your game is ready',
  tournamentPlayYourGame: 'Play your game',
  tournamentWatch: 'Watch',
  tournamentOut: 'Out in {round}',
  tournamentSeed: 'Seed {n}',
  tournamentMoreRounds: '{n, plural, one {# more round to come} other {# more rounds to come}}',
  tournamentRefresh: 'Refresh',
  /** Column heads of the league table, short, then in full for screen readers. */
  tournamentPlayedShort: 'P',
  tournamentWonShort: 'W',
  tournamentDrawnShort: 'D',
  tournamentLostShort: 'L',
  tournamentPointsShort: 'Pts',
  tournamentPlayed: 'Played',
  tournamentWon: 'Won',
  tournamentDrawn: 'Drawn',
  tournamentLost: 'Lost',
  tournamentPoints: 'Points',
  // How to play (two-player games)
  howToPlay: 'How to play',
  guideGoal: 'Goal',
  guideStepOf: 'Step {n} of {total}',
  guideNext: 'Next',
  guideBack: 'Back',
  guideDone: 'Got it, play',
  guidePracticeBoard: 'Practice board: not ranked',
  /** Translations of the guides, by game id; anything left out stays in English (see guides.ts). */
  guides: {} as Record<string, Partial<GameGuide>>,
  /**
   * Words used by one game only, by game id then key (see gameText). Each game keeps its English
   * words beside its view; a language pack can replace any of them here.
   */
  gameText: {} as Record<string, Record<string, string>>,
  // Choices on the intro card: names by option key, and choice names by "key.value".
  // A key or choice with no entry here keeps the game's own wording.
  optionNames: {
    level: 'Level',
    difficulty: 'Level',
    rules: 'Rules',
    opponents: 'Computer players',
    pairCount: 'Pairs',
    size: 'Board',
    durationSeconds: 'Time',
  } as Record<string, string>,
  choiceNames: {
    'level.easy': 'Easy',
    'level.medium': 'Medium',
    'level.hard': 'Hard',
    'difficulty.easy': 'Easy',
    'difficulty.medium': 'Medium',
    'difficulty.hard': 'Hard',
    'difficulty.mixed': 'Mixed',
    'variant.ayo': 'Ayo Olopon',
    'variant.oware': 'Oware (Abapa)',
    'rules.african': 'African 10×10',
    'rules.ghanaian': 'Ghanaian 10×10',
    'rules.tanzanian': 'Tanzanian 8×8',
    'rules.kenyan': 'Kenyan 8×8',
    'rules.mozambican': 'Mozambican 8×8',
    'rules.international': 'International 10×10',
  } as Record<string, string>,
  // Animations switch (intro card and pause screen)
  animations: 'Animations',
  /** A rule switch on the intro card (Must capture, Flying kings…). */
  ruleOn: 'On',
  ruleOff: 'Off',
  animationsOn: 'On',
  animationsOff: 'Off',
  // Screen reader descriptions of boards and cards
  a11yYourPit: 'Your pit {pit}, {n, plural, one {# seed} other {# seeds}}',
  a11yComputerPit: 'Computer pit {pit}, {n, plural, one {# seed} other {# seeds}}',
  a11yEmpty: 'empty',
  a11yYourPiece: 'your piece',
  a11yComputerPiece: 'computer piece',
  a11yYourKing: 'your king',
  a11yComputerKing: 'computer king',
  a11yMoveHere: 'move here',
  a11yTakePiece: 'take this piece',
  a11yCanPlay: 'can play',
  a11yBoardSize: '{n} by {n} board',
  a11yCell: 'Row {row} column {col}',
  a11yNoteDigit: 'Note {digit}',
  a11yEnterDigit: 'Enter {digit}',
  a11yOn: 'on',
  a11yOff: 'off',
  a11ySudokuBoard: 'Sudoku board',
  a11yWordSearchGrid: '{name} word search grid',
  a11yHiddenCard: 'Hidden card',
  a11yTsoroYourPit: 'Your {row} row, pit {pit}, {n, plural, one {# seed} other {# seeds}}',
  a11yTsoroComputerPit: 'Computer {row} row, pit {pit}, {n, plural, one {# seed} other {# seeds}}',
  a11yInnerRow: 'inner',
  a11yOuterRow: 'outer',
  a11yCardCount: '{n, plural, one {# card} other {# cards}}',
};

export type SageLabels = typeof defaultLabels & {
  /**
   * Play a friend sets this while it isn't the player's move ("Waiting for Ada…"), and the games
   * show it in place of "Your turn". Leave it unset in your own labels.
   */
  boardWaiting?: string;
  /** Play a friend: how a finished game is told to someone watching ("Ada won"). */
  boardOver?: string;
  /** Play a friend: the other player's name. Someone watching has neither side, so "you" is named too. */
  friendName?: string;
};

/**
 * Fill a label's values. `{name}` takes the value; `{n, plural, one {# seed} other {# seeds}}`
 * picks the form for n in the labels' locale (an exact `=0 {…}` wins), with # as the number.
 */
export function fmt(labels: Pick<SageLabels, 'locale'> | string, template: string, values: Record<string, string | number> = {}): string {
  const locale = typeof labels === 'string' ? labels : labels.locale || 'en';
  let out = '';
  let i = 0;
  while (i < template.length) {
    const open = template.indexOf('{', i);
    if (open < 0) {
      out += template.slice(i);
      break;
    }
    out += template.slice(i, open);
    // Find the matching close brace (plural forms nest one level).
    let depth = 0;
    let close = open;
    for (; close < template.length; close++) {
      if (template[close] === '{') depth++;
      else if (template[close] === '}' && --depth === 0) break;
    }
    const inner = template.slice(open + 1, close);
    const plural = /^\s*(\w+)\s*,\s*plural\s*,(.*)$/s.exec(inner);
    if (plural) {
      const n = Number(values[plural[1]] ?? 0);
      const forms: Record<string, string> = {};
      const re = /(=\d+|zero|one|two|few|many|other)\s*\{([^{}]*)\}/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(plural[2]))) forms[m[1]] = m[2];
      const form = forms[`=${n}`] ?? forms[pluralForm(locale, n)] ?? forms.other ?? '';
      out += form.replace(/#/g, String(n));
    } else {
      const key = inner.trim();
      out += key in values ? String(values[key]) : `{${inner}}`;
    }
    i = close + 1;
  }
  return out;
}

/** The name of an intro-card option and of one of its choices, from the labels when they have one. */
/**
 * One game's own words: its English defaults with any the labels replace (labels.gameText[gameId]).
 * Fill values with fmt, like any label.
 */
export function gameText<T extends Record<string, string>>(labels: Pick<SageLabels, 'gameText'>, gameId: string, defaults: T): T {
  const local = labels.gameText?.[gameId];
  return local ? ({ ...defaults, ...local } as T) : defaults;
}

export function optionName(labels: SageLabels, option: { key: string; label: string }): string {
  return labels.optionNames?.[option.key] ?? option.label;
}

export function choiceName(labels: SageLabels, key: string, choice: { value: string | number | boolean; label: string }): string {
  return labels.choiceNames?.[`${key}.${choice.value}`] ?? choice.label;
}

const COMPUTER_KEYS = [
  'computer',
  'computerCaptured',
  'computerPlayed',
  'computerMoving',
  'computerTook',
  'pickCapture',
  'a11yComputerPit',
  'a11yComputerPiece',
  'a11yComputerKing',
  'a11yTsoroComputerPit',
] as const;

/**
 * Labels for Play a friend: the game views speak of "the computer" for the other side, so these
 * name the other player instead (their display name, or "Opponent"). `waiting` is the line to show
 * under the board while it isn't the player's move. `watching` is for someone with no seat: the
 * name of the first player, whose side the board shows, and how the game ended.
 */
export function friendLabels(labels: SageLabels, name: string | null | undefined, waiting?: string | null, watching?: { you: string; over: string | null } | null): SageLabels {
  const who = name?.trim() || labels.opponent;
  const next = { ...labels } as Record<string, unknown>;
  const computer = labels.computer;
  for (const key of COMPUTER_KEYS) {
    const value = next[key];
    if (typeof value !== 'string') continue;
    next[key] = key === 'computer' ? who : value.split(computer).join(who).split(computer.toLowerCase()).join(who);
  }
  next.boardWaiting = waiting || undefined;
  next.friendName = who;
  if (watching) {
    next.you = watching.you;
    next.boardOver = watching.over ?? '';
  }
  return next as SageLabels;
}
