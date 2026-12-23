# Games

57 games, the same on React Native and the web: the 13 below, and 44 board, card, word and puzzle games listed in [More games](#more-games). Every game is deterministic: the server gives each session a seed, the app records moves, and the server replays them to compute the score. Send options in `config` when you create a session or match; invalid config is rejected with `400 invalid_config`.

| Game | `gameId` | Pause | Battle winner |
| --- | --- | --- | --- |
| [Quiz Master](#quiz-master) | `game_quiz_001` | No (timed) | Highest score, then fastest |
| [Memory Match](#memory-match) | `game_memory_001` | Yes | First to finish, then score |
| [Sudoku Arena](#sudoku-arena) | `game_sudoku_001` | Yes | First to finish, then score |
| [Word Search](#word-search) | `game_word_search_001` | Yes | First to finish, then score |
| [Word Rush](#word-rush) | `game_word_001` | No (timed) | Highest score, then fastest |
| [Ayo Olopon](#ayo-olopon) | `game_ayo_001` | Yes | Highest score, then fastest |
| [Draughts](#draughts) | `game_draughts_001` | Yes | Highest score, then fastest |
| [Naija Whot](#naija-whot) | `game_whot_001` | Yes | Highest score, then fastest |
| [Tsoro Yematatu](#tsoro-yematatu) | `game_tsoro_yematatu_001` | Yes | Highest score, then fastest |
| [Dara](#dara) | `game_dara_001` | Yes | Highest score, then fastest |
| [Morabaraba](#morabaraba) | `game_morabaraba_001` | Yes | Highest score, then fastest |
| [Tsoro](#tsoro) | `game_tsoro_001` | Yes | Highest score, then fastest |
| [Fanorona](#fanorona) | `game_fanorona_001` | Yes | Highest score, then fastest |

## Quiz Master

<!-- preview:game_quiz_001 -->

Multiple-choice questions against a per-question timer.

**Scoring.** A correct answer scores 100, plus up to 50 for answering quickly (the full 50 when answered instantly, falling to 0 as the timer runs out), plus 10 per question of an ongoing streak (up to +50). Wrong or timed-out answers score 0 and reset the streak.

| Config | Default | |
| --- | --- | --- |
| `questionCount` | 10 | 1–50 |
| `timePerQuestionSec` | 20 | 5–120 |
| `difficulty` | `mixed` | `easy`, `medium`, `hard`, `mixed` |
| `categories` | all | `general`, `science`, `geography`, `history`, `technology`, `sports`, `travel`, `maths`, `culture` |
| `bankId` | | One of your [quiz banks](QUIZ_BANKS.md) |
| `questions` | | Inline questions: `[{ question, answer, wrong: [...], category?, difficulty? }]` |
| `includeDefaultQuestions` | `false` | Mix your questions with the built-in bank |

`result`: `correctAnswers`, `totalQuestions`, `accuracy`, `timePerQuestionMs`.

## Memory Match

<!-- preview:game_memory_001 -->

Flip two cards at a time and find every pair.

**Scoring.** 100 per pair, +50 when neither card had been seen in a missed attempt ("flawless"). A miss costs 5 only when one of its cards had been seen before (a memory lapse); missing two unseen cards is free. The final score is never below 0.

| Config | Default | |
| --- | --- | --- |
| `pairCount` | 6 | 2–12 |

`result`: `totalMoves`, `matchedPairs`, `flawlessMatches`.

In battles, card faces stay on the server until a player turns them over.

## Sudoku Arena

<!-- preview:game_sudoku_001 -->

Classic and irregular-region Sudoku, generated per seed with exactly one solution.

**Scoring.** 25 the first time a cell is filled correctly, −50 per wrong digit, −100 per hint, +500 for completing the grid. Notes are free. The final score is never below 0.

| Config | Default | |
| --- | --- | --- |
| `variant` | `9x9` | `4x4`, `4x4_irregular`, `5x5_irregular`, `6x6`, `6x6_irregular`, `7x7_irregular`, `8x8`, `8x8_irregular`, `9x9` |
| `difficulty` | `medium` | `easy`, `medium`, `hard` |
| `timeLimitSeconds` | 0 | 0 = no limit |

On the web, Sudoku can be played with the keyboard: arrow keys, digits, Backspace, and N for notes.

## Word Search

<!-- preview:game_word_search_001 -->

Find hidden words by dragging across them, or by tapping the first and last letters.

**Scoring.** 100 per letter of each word found, +500 for finding them all, −10 for a selection that isn't a word. The final score is never below 0.

| Config | Default | |
| --- | --- | --- |
| `words` | built-in list | Up to 30: `[{ token, display?, definition?, note? }]` |
| `wordSelectionMode` | | `custom_only`, `default_only` or `combine` (your words plus the built-in list) |
| `categoryName` | | Shown to players |
| `gridSize` | 12 (10 easy, 14 hard) | 6–15; grows to fit the longest word |
| `difficulty` | `medium` | `hard` adds backwards and diagonal words |

Words that can't fit are listed in `skippedWords` instead of being dropped silently.

**Definitions.** Once a word is found, tapping any of its letters in the grid, or its chip in the list, opens a popup with its `definition` (and `note`, if given). It works during play and on the review board after the game. Unfound words, and words without a definition, open nothing, so the list never gives answers away. The rule for taps:

- a tap (press and release on the same letter) on a found word, with no selection started, opens its definition and makes no move;
- with a selection started (the first letter already tapped), a tap finishes or cancels the selection as usual;
- drags work as before, even when they start on a found word;
- a letter shared by two found words shows the one found last.

The clock keeps running while a definition is open (opening one never adds a pause to the replay). The hint "Tap a found word to see its meaning" appears once a found word has a definition. Replace the popup with the `WordDefinition` slot, and track opens with the provider's `onWordDefinition`.

## Word Rush

<!-- preview:game_word_001 -->

Make as many words as possible from a grid of letter tiles before time runs out. Tiles must touch (including diagonally) and each tile is used once per word.

**Scoring.** By word length: 3 letters 100, 4 → 150, 5 → 250, 6 → 400, 7 → 600, 8+ → 1000. Invalid and repeated words score nothing.

| Config | Default | |
| --- | --- | --- |
| `size` | 4 | 4 or 5 |
| `durationSeconds` | 90 | 30–300 |

`result`: `wordsFound`, `longestWord`, `bonusPoints`, `invalidAttempts`.

## Ayo Olopon

<!-- preview:game_ayo_001 -->

The Yoruba two-row seed-sowing game (mancala), played against a computer opponent. Twelve pits hold four seeds each. The player picks one of their six pits and sows its seeds one by one, counter-clockwise; a lap of 12 or more skips the pit it started from. If the last seed lands in the computer's row and makes 2 or 3, those seeds are captured, along with the computer's pits just before it that also hold 2 or 3. A player whose opponent has no seeds must give them some if they can. More than 24 captured seeds wins.

The computer answers inside the same move, so the server's replay reproduces it.

**Scoring.** 10 per seed you capture, +500 for a win or +200 for a draw, multiplied by 1 (easy), 1.5 (medium) or 2 (hard).

| Config | Default | |
| --- | --- | --- |
| `variant` | `ayo` | `ayo`; `oware` (Akan rules: a move that would capture every seed the opponent has captures nothing); or `store` (six pits a side and a store each: you sow into your own store and skip the computer's, a last seed in your store gives another turn, and a last seed in your own empty pit takes it and the seeds opposite) |
| `level` | `medium` | `easy`, `medium`, `hard` |

`result`: `outcome` (`win`, `loss`, `draw`), `seedsCaptured`, `opponentSeeds`, `moves`, `variant`, `level`.

On the web, keys 1 to 6 sow a pit, or use the arrow keys and Enter.

## Draughts

<!-- preview:game_draughts_001 -->

Draughts (checkers) with the rule sets played across Africa, against a computer opponent. Pieces move diagonally forward on the dark squares; a piece that reaches the far row becomes a king, which flies any distance along a diagonal. Captures are compulsory, and a capture continues for as long as there is another piece to jump. You win by taking all the computer's pieces or leaving it no move. Fifty plies with only kings moving and nothing taken is a draw.

The computer answers inside the same move, so the server's replay reproduces it. You always move first, from the bottom of the board.

| `rules` | Board | Men capture backwards | Which capture | Other rules |
| --- | --- | --- | --- | --- |
| `african` (default) | 10x10, 20 each | Yes | Any | A man crowned mid-capture stops there |
| `ghanaian` | 10x10, 20 each | Yes | Any | A player left with one piece loses |
| `tanzanian` | 8x8, 12 each | No | Any | |
| `kenyan` | 8x8, 12 each | No | Any | A king lands on the square right after the piece it takes |
| `mozambican` | 8x8, 12 each | Yes | Most, a king counting two | Three kings against one must win within 13 moves |
| `international` | 10x10, 20 each | Yes | Most | A man that reaches the far row mid-capture carries on as a man |
| `english` | 8x8, 12 each | No | Any | Kings move and capture one square at a time |

Local rules vary from town to town. Where the written sources are silent (the Kenyan men's backward capture, and the Mozambican capture and crowning details), the closest well-documented neighbouring rules are used.

**Scoring.** Up to 400 for the share of the computer's pieces you take, +500 for a win or +200 for a draw, multiplied by 1 (easy), 1.5 (medium) or 2 (hard).

| Config | Default | |
| --- | --- | --- |
| `rules` | `african` | `african`, `ghanaian`, `tanzanian`, `kenyan`, `mozambican`, `international`, `english` |
| `level` | `medium` | `easy`, `medium`, `hard` |

`result`: `outcome` (`win`, `loss`, `draw`), `piecesCaptured`, `piecesLost`, `moves`, `rules`, `level`.

Tap a piece, then where it goes; for a capture with several jumps, tap each landing square in turn, or just the last one when there is only one way there. On the web, the arrow keys move a cursor, Enter picks up and puts down, and Esc drops the piece.

## Naija Whot

<!-- preview:game_whot_001 -->

The Nigerian shedding card game, against one to three computer players. Play a card that matches the top card of the pile by shape or by number. When nothing matches, go to market and take one card. The first player to empty their hand wins.

The pack has 54 cards in six shapes: circles and triangles (1 to 5, 7, 8 and 10 to 14), crosses and squares (1, 2, 3, 5, 7, 10, 11, 13, 14), stars (1 to 5, 7, 8) and five Whot cards numbered 20.

| Card | Effect |
| --- | --- |
| 1, Hold On | You play again |
| 2, Pick Two | The next player picks 2, unless they play a 2 to pass it on |
| 5, Pick Three | The next player picks 3, unless they play a 5 to pass it on |
| 8, Suspension | The next player misses a turn |
| 14, General Market | Every other player picks 1, and you play again |
| 20, Whot | Goes on anything; you ask for the shape the next player must play |

A Whot card can't be used to dodge a Pick Two or Pick Three. When picks are passed on they add up (2, then 4, then 6) unless `stackPicks` is off. When the market runs out, the pile is shuffled back into it. When there is nothing left to draw, or after 200 of your moves, the round is settled by counting the cards in hand (stars count double, a Whot card counts 20), and the lowest total wins.

The computer players answer inside the same move, so the server's replay reproduces them.

**Scoring.** A win scores 500, plus the points left in the other hands, plus up to 300 for a quick win (10 less for each of your moves). A draw scores 200. A loss scores 100 less the points left in your hand. The total is multiplied by 1 (easy), 1.5 (medium) or 2 (hard).

| Config | Default | |
| --- | --- | --- |
| `opponents` | `1` | `1` to `3` computer players |
| `handSize` | `5` | `4` to `7` cards each |
| `level` | `medium` | `easy`, `medium`, `hard` |
| `stackPicks` | `true` | Pick Two and Pick Three add up when passed on |

`result`: `outcome` (`win`, `loss`, `draw`), `cardsPlayed`, `cardsLeft`, `opponentPoints`, `moves`, `opponents`, `level`.

Tap a card to play it, or the market to draw. For a Whot card, pick the shape you want. On the web, the arrow keys move along your hand and the market, Enter plays, M goes to market, and keys 1 to 5 pick a shape.

## Tsoro Yematatu

<!-- preview:game_tsoro_yematatu_001 -->

A three-in-a-row game from Zimbabwe, played on a triangle of seven points against the computer. You go first. Each side places its three pieces on empty points, one at a time. After that, each turn moves one of your pieces along a line to the next empty point, or jumps it over any one piece to the empty point beyond. The first to get three pieces in a straight line wins. A side that can't move loses.

The game is a draw when the same position comes up a third time after both sides have placed, or after 60 of your moves.

The computer answers inside the same move, so the server's replay reproduces it. It never misses a winning move. On hard it plays perfectly and can't be beaten, only held to a draw. On medium and easy it looks less far ahead and sometimes plays a random move.

**Scoring.** A win scores 700, plus up to 300 for a quick win (20 less for each of your moves). A draw scores 250. A loss scores 0. The total is multiplied by 1 (easy), 1.5 (medium) or 2 (hard).

| Config | Default | |
| --- | --- | --- |
| `level` | `medium` | `easy`, `medium`, `hard` |

`result`: `outcome` (`win`, `loss`, `draw`), `moves`, `level`.

Tap an empty point to place a piece. Once all six pieces are down, tap one of yours and then where it should go; when only one of your pieces can move, it is picked for you. On the web, the arrow keys move between points, Enter taps, and Esc puts a picked piece back.

## Dara

<!-- preview:game_dara_001 -->

The three-in-a-row capture game of the Dakarkari people of north-west Nigeria and Niger, played against the computer on a board of 5 rows of 6 points. You go first. Each side places its 12 pieces on empty points, one at a time, and may not place a piece where it makes three or more in a row. After that, each turn moves one piece one step up, down, left or right to an empty point. A move that makes exactly three of your pieces in a row, across or down, takes any one of the computer's pieces. A row of four or more takes nothing, and diagonals don't count.

A side left with fewer than three pieces, or with no move, loses. The game is a draw when the same position comes up a third time after both sides have placed, or after 120 of your moves.

The computer answers inside the same move, so the server's replay reproduces it. It looks 1, 2 or 3 moves ahead on easy, medium and hard, and on easy and medium it sometimes plays a random move. Checking a whole hard game on the server takes about a quarter of a second.

**Scoring.** A win scores 800, plus up to 400 for a quick win (5 less for each of your moves), plus 20 for each of your pieces left. A draw scores 250 plus 10 for each piece you took. A loss scores 10 for each piece you took. The total is multiplied by 1 (easy), 1.5 (medium) or 2 (hard).

| Config | Default | |
| --- | --- | --- |
| `level` | `medium` | `easy`, `medium`, `hard` |

`result`: `outcome` (`win`, `loss`, `draw`), `moves`, `captured`, `lost`, `level`.

Tap an empty point to place a piece. Once all pieces are down, tap one of yours and then where it should go. When the move makes a row of three, tap the computer piece to take. On the web, the arrow keys move between points, Enter taps, and Esc puts a picked piece back.

## Morabaraba

<!-- preview:game_morabaraba_001 -->

The South African mill game, played against the computer under the Mind Sports South Africa rules. The board is three squares, one inside the other, with 24 points joined by lines along the sides, across the middles and across the corners. You go first. Each side places its 12 pieces ("cows") on empty points, one at a time. After that, each turn moves one piece along a line to the next empty point. A side down to three pieces may fly: move a piece to any empty point.

Three of your pieces along one line make a mill. A placement or move that makes a mill shoots one of the computer's pieces, but not one that is in a mill unless every one of them is. A side left with two pieces, or with no move, loses. The game is a draw when all 24 points fill up with nothing shot, when the same position comes up a third time after both sides have placed, when both sides have three pieces and ten of your moves pass with nothing shot, or after 150 of your moves.

The computer answers inside the same move, so the server's replay reproduces it. It looks 1, 2 or 4 moves ahead on easy, medium and hard, and on easy and medium it sometimes plays a random move. Checking a whole hard game on the server takes about a quarter of a second.

**Scoring.** A win scores 800, plus up to 400 for a quick win (5 less for each of your moves), plus 20 for each of your pieces left. A draw scores 250 plus 10 for each piece you shot. A loss scores 10 for each piece you shot. The total is multiplied by 1 (easy), 1.5 (medium) or 2 (hard).

| Config | Default | |
| --- | --- | --- |
| `level` | `medium` | `easy`, `medium`, `hard` |

`result`: `outcome` (`win`, `loss`, `draw`), `moves`, `captured`, `lost`, `level`.

Tap an empty point to place a piece. Once all pieces are down, tap one of yours and then where it should go. When you make a mill, tap the computer piece to shoot. On the web, the arrow keys move between points, Enter taps, and Esc puts a picked piece back.

## Tsoro

<!-- preview:game_tsoro_001 -->

The four-row sowing game of Zimbabwe, a cousin of Ayo, played against the computer. Each side owns two rows of eight holes, the outer row nearest the player and the inner row facing the other side, and every hole starts with two seeds. You go first. A turn picks one of your holes, lifts its seeds and sows them one by one anticlockwise around your own two rows. A sowing that goes all the way round skips the hole it started from. You must sow from a hole with two or more seeds while you have one; only when you don't may you move a single seed.

If the last seed lands in a hole that already had seeds, you lift that hole too and keep sowing. If it lands in one of your inner holes and both of the computer's holes in that column hold seeds, you capture them: those seeds leave the game and your turn ends. A side with no seeds left to move loses. After 100 of your moves the game is settled by counting the seeds each side still holds.

The computer answers inside the same move, so the server's replay reproduces it. It looks 1, 2 or 6 moves ahead on easy, medium and hard, and on easy and medium it sometimes plays a random move. Checking a whole hard game on the server takes well under a tenth of a second.

**Scoring.** A win scores 800, plus up to 400 for a quick win (5 less for each of your moves), plus 5 for each seed you still hold. A draw scores 250 plus 2 for each seed you captured. A loss scores 5 for each seed you captured. The total is multiplied by 1 (easy), 1.5 (medium) or 2 (hard).

| Config | Default | |
| --- | --- | --- |
| `level` | `medium` | `easy`, `medium`, `hard` |

`result`: `outcome` (`win`, `loss`, `draw`), `moves`, `captured`, `lost`, `level`.

Tap one of your holes to sow from it. Your two rows are at the bottom. On the web, the arrow keys move between your holes and Enter sows.

## Fanorona

<!-- preview:game_fanorona_001 -->

The capturing game of Madagascar, played against the computer. The board is 9 points across and 5 down, joined along every row and column and along the diagonals through every other point. Each side has 22 pieces: the computer fills the top two rows, you fill the bottom two, and the middle row alternates with the centre left empty. You go first. Each turn moves one piece along a line to the next empty point.

A move captures in one of two ways. By approach: the point just beyond where the piece lands, in the same direction, holds a computer piece, so that piece is taken along with every computer piece straight behind it until a gap. By withdrawal: the point just behind where the piece started holds a computer piece, so that line is taken. When one move could do both, you choose which line to take. Capturing is compulsory: a move that takes nothing is only allowed when no move takes anything.

After a capture the same piece may capture again, and again, as long as each step changes direction and never lands on a point it has already visited that turn. You may stop at any point. On the first turn of the game only one capture is allowed. A side with no pieces, or none that can move, loses. The game is a draw after 40 of your moves with nothing taken by either side, or after 120 of your moves.

The computer plays its whole turn, every capture in its run, inside the same action, so the server's replay reproduces it. It looks 1, 2 or 3 turns ahead on easy, medium and hard, and on easy and medium it sometimes plays a random move. Checking a whole hard game on the server takes about a fifth of a second.

**Scoring.** A win scores 800, plus up to 400 for a quick win (5 less for each of your moves), plus 10 for each of your pieces left. A draw scores 250 plus 5 for each piece you took. A loss scores 5 for each piece you took. The total is multiplied by 1 (easy), 1.5 (medium) or 2 (hard).

| Config | Default | |
| --- | --- | --- |
| `level` | `medium` | `easy`, `medium`, `hard` |

Actions: `MOVE` with `path` `[from, to]`, or `[from, to, first]` when the step could take by approach or by withdrawal and `first` is the nearest piece of the line you take; `STOP` ends a capture run early.

`result`: `outcome` (`win`, `loss`, `draw`), `moves`, `captured`, `lost`, `level`.

Tap one of your pieces and then where it goes. When a move could take two ways, tap the computer piece that starts the line you want. During a capture run your piece stays picked up: tap its next landing point, or press Stop here. On the web, the arrow keys move between points, Enter taps, Esc puts a picked piece back and S stops a run.

## More games

These 44 games follow the same rules as the 13 above: a seed from the server, moves replayed to score, and `config` checked on create. Every one takes `level` (`easy`, `medium`, `hard`, default `medium`); against the computer it sets how well the computer plays, and in a puzzle it sets the size or how hard the deal is. Switches are on/off house rules, set before the game starts and locked once play begins. Games marked "Two people" can be played as Play a friend matches. Card and puzzle games hide hands, decks and answers from the app until the game ends, so their solo results stay off public boards unless your app [shows casual scores](DEVELOPER_GUIDE.md#which-scores-reach-a-leaderboard).

### Board games

| Game | `gameId` | What it is | Options | Two people | Pause |
| --- | --- | --- | --- | --- | --- |
| Tic-Tac-Toe | `game_tic_tac_toe_001` | Take turns marking a 3 by 3 grid and line up three of your crosses before the computer lines up its rings. | `level`, `misere` (switch) | Yes | Yes |
| Five in a Row | `game_five_in_a_row_001` | Place stones on a 15 by 15 board and be the first to make an unbroken line of five, across, down or diagonally. | `level`, `exactFive` (switch) | Yes | Yes |
| Drop Four | `game_drop_four_001` | Drop discs into an upright frame of seven columns and be the first to line up four across, down or diagonally. | `level`, `popOut` (switch) | Yes | Yes |
| Reversi | `game_reversi_001` | Place discs to trap lines of the other colour and turn them over; whoever has more discs when neither side can move wins. | `level`, `anti` (switch) | Yes | Yes |
| Dots and Boxes | `game_dots_boxes_001` | Take turns joining dots with lines; close the fourth side of a box to claim it and go again, and hold the most boxes at the end. | `level`, `size` | Yes | Yes |
| Hex | `game_hex_001` | Join your two edges of a diamond of six-sided cells before the computer joins the other two. Every game has a winner, with an optional swap rule. | `level`, `size`, `swapRule` (switch) | Yes | Yes |
| Chess | `game_chess_001` | The classic game of kings: move your pieces, guard your king and checkmate the computer or a friend, with an optional shuffled back row. | `level`, `colour`, `shuffled` (switch) | Yes | Yes |
| Xiangqi | `game_xiangqi_001` | The classic game of generals across the river: cannons jump, horses can be blocked, and you trap the other general inside its palace. | `level`, `colour` | Yes | Yes |
| Go | `game_go_001` | Place black stones on a 9, 13 or 19 line board, surround empty points and capture stones with no liberties left. Two passes end the game and the bigger area wins. | `level`, `size`, `komi` (switch), `superko` (switch) | Yes | Yes |
| Chinese Checkers | `game_chinese_checkers_001` | Race your ten pieces across a six-pointed star into the far point, stepping or jumping in long chains over any piece, before the computer gets its own across. | `level`, `longJumps` (switch) | Yes | Yes |
| Nine Men's Morris | `game_nine_mens_morris_001` | The old mill game: place nine pieces, slide them along the lines and make rows of three to remove the other side's pieces. | `level`, `flying` (switch), `millsSafe` (switch) | Yes | Yes |
| Fleet Hunt | `game_fleet_hunt_001` | Hide your five ships on a 10 by 10 sea, then trade shots with the computer to sink its hidden fleet before it sinks yours. | `level`, `salvo` (switch), `touching` (switch) | Yes | Yes |
| Ludo | `game_ludo_001` | Race your four tokens round the cross-shaped board and home to the centre, sending rival tokens back to their yards on the way. | `opponents`, `level`, `sixToLeave` (switch), `sixAgain` (switch), `safeSquares` (switch), `exactFinish` (switch), `captureBonus` (switch) | No | Yes |
| Snakes and Ladders | `game_snakes_ladders_001` | Race your token up a hundred numbered squares, climbing ladders and sliding down snakes, against up to three computer players. | `opponents`, `level`, `exactFinish` (switch), `sixAgain` (switch) | No | Yes |
| Backgammon | `game_backgammon_001` | Race your fifteen checkers round the board and bear them off first, hitting lone rival checkers and building closed points to block them. | `level`, `gammons` (switch), `backgammons` (switch), `nackgammon` (switch) | Yes | Yes |
| Five Dice | `game_five_dice_001` | Roll five dice up to three times a turn, hold the ones you like and fill thirteen scoring boxes, alone against a target or against the computer. | `opponent`, `level`, `fiveBonus` (switch), `inOrder` (switch) | Yes | Yes |
| Property Trade | `game_property_trade_001` | Roll round a ring of West African streets against one to three computers, buying, building houses and towers, and collecting rent in cowries until one player is left or the richest wins. | `level`, `opponents`, `rounds`, `auctions` (switch), `jailRent` (switch), `shadePot` (switch), `doubleStart` (switch) | No | Yes |
| Dominoes | `game_dominoes_001` | Match the ends of a double-six line against the computer or a friend, in the draw game or the block game, with optional All fives scoring. | `level`, `target`, `draw` (switch), `allFives` (switch) | Yes | Yes |
| Number Tiles | `game_number_tiles_001` | Lay runs and groups of numbered tiles against one to three computers, rebuilding the sets on the table to fit your own, until someone empties their rack. | `level`, `opponents`, `opening` (switch), `stars` (switch) | No | Yes |

### Card games

| Game | `gameId` | What it is | Options | Two people | Pause |
| --- | --- | --- | --- | --- | --- |
| Solitaire | `game_solitaire_001` | Classic seven-column patience: build the foundations up by suit from ace to king, stacking the columns down in alternating colours, on a deal that can always be won. | `level`, `drawThree` (switch), `unlimitedPasses` (switch) | No | Yes |
| FreeCell | `game_freecell_001` | Every card is dealt face up: use four free cells and empty columns to untangle eight columns and build each suit from ace to king, on a deal that can always be won. | `level`, `sameSuit` (switch), `autoPlay` (switch) | No | Yes |
| Spider Solitaire | `game_spider_solitaire_001` | Two packs, ten columns, eight runs to build: stack cards down from king to ace in one suit and clear the table, with one, two or four suits by level and a deal that can always be won. | `level`, `noEmptyDeal` (switch) | No | Yes |
| Crazy Eights | `game_crazy_eights_001` | Match the top card by suit or rank, play an eight to name a new suit, and be first to empty your hand against up to three computer players. | `opponents`, `level`, `drawUntil` (switch), `twosDrawTwo` (switch), `queenSkips` (switch) | Yes | Yes |
| Hearts | `game_hearts_001` | Pass three cards, follow suit and dodge every heart and the queen of spades against three computer players; the lowest score wins. | `level`, `target`, `passing` (switch), `moon` (switch), `jackMinusTen` (switch) | No | Yes |
| Spades | `game_spades_001` | Bid your tricks with a computer partner, follow suit and trump with spades to reach the target score before the other pair. | `level`, `target`, `nil` (switch), `bagPenalty` (switch) | No | Yes |
| Rummy | `game_rummy_001` | Draw, lay down sets and runs, add to melds on the table and discard, racing a computer or a friend to empty your hand and reach the target score. | `level`, `target`, `aceHigh` (switch), `rummyDouble` (switch) | Yes | Yes |

### Word games

| Game | `gameId` | What it is | Options | Two people | Pause |
| --- | --- | --- | --- | --- | --- |
| Word Grid | `game_word_grid_001` | Lay letter tiles on a crossword board, hit the tinted squares and outscore the computer word by word. | `level`, `wildTiles` (switch), `openRacks` (switch) | Yes | Yes |
| Guess Five | `game_guess_five_001` | Find a hidden five-letter word in six guesses, using the blue and pink marks each guess earns. | `level`, `useHints` (switch) | No | Yes |
| Letter Hive | `game_letter_hive_001` | Make words from seven honeycomb letters, always using the centre one, and climb the ranks to your goal. | `level`, `rareWords` (switch) | No | Yes |
| Unscramble | `game_unscramble_001` | Put jumbled letters back in order to find each hidden word before the round's clock runs out. | `level`, `anyWord` (switch), `hints` (switch) | No | Yes |
| Hangman | `game_hangman_001` | Guess a hidden word one letter at a time before the lantern's light runs out. | `level`, `showCategory` (switch), `revealEnds` (switch) | Yes | Yes |
| Crossword | `game_crossword_001` | Fill a small grid with the answers to across and down clues, with a fresh grid every game. | `level`, `showMistakes` (switch) | No | Yes |
| Word Ladder | `game_word_ladder_001` | Climb from one word to another by changing a single letter at a time, through real words only. | `level`, `addRemove` (switch) | No | Yes |
| Cryptogram | `game_cryptogram_001` | Crack a secret alphabet, one letter at a time, to read an old proverb. | `level`, `showCounts` (switch), `hideSpaces` (switch) | No | Yes |

### Puzzles

| Game | `gameId` | What it is | Options | Two people | Pause |
| --- | --- | --- | --- | --- | --- |
| Code Breaker | `game_code_breaker_001` | Work out a hidden row of coloured gems from the clues each guess gives back, before your guesses run out. | `level`, `repeats` (switch) | No | Yes |
| Number Merge | `game_number_merge_001` | Slide numbered tiles around a grid so equal numbers merge and double, and build up to the target tile before the grid fills. | `level`, `undo` (switch), `fours` (switch) | No | Yes |
| Mine Field | `game_mine_field_001` | Open every safe cell of a hidden mine field, using the numbers that count the mines around each cell, and flag the mines you find. | `level`, `noGuess` (switch) | No | Yes |
| Math Cage | `game_math_cage_001` | Fill the grid so each number appears once in every row and column, while the numbers in each cage reach its target by adding, taking away, multiplying or dividing. | `level`, `showOps` (switch) | No | Yes |
| Kakuro | `game_kakuro_001` | Fill the white cells with digits 1 to 9 so each run across and down adds up to its clue, without repeating a digit in a run. | `level`, `showCombos` (switch) | No | Yes |
| Nonogram | `game_nonogram_001` | Use the number clues beside each row and above each column to fill in the right cells and reveal a hidden picture. | `level`, `showMistakes` (switch) | No | Yes |
| Mahjong Solitaire | `game_mahjong_solitaire_001` | Clear a stacked table of picture tiles by taking matching pairs of free tiles. | `level`, `shuffles` (switch) | No | Yes |
| Sliding Puzzle | `game_sliding_puzzle_001` | Slide numbered or picture tiles through one empty gap until they are back in order. | `level`, `pictureTiles` (switch) | No | Yes |
| Peg Solitaire | `game_peg_solitaire_001` | Jump pegs over one another on a cross-shaped board until a single peg is left. | `level`, `board`, `onMark` (switch) | No | Yes |
| Tangram | `game_tangram_001` | Fill a silhouette with the seven classic pieces: two large triangles, a medium one, two small ones, a square and a parallelogram. | `level`, `pieceHints` (switch) | No | Yes |
