# Games

Thirteen games, the same on React Native and the web. Every game is deterministic: the server gives each session a seed, the app records moves, and the server replays them to compute the score. Send options in `config` when you create a session or match; invalid config is rejected with `400 invalid_config`.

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
| `variant` | `ayo` | `ayo`, or `oware` (Akan rules: a move that would capture every seed the opponent has captures nothing) |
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

Local rules vary from town to town. Where the written sources are silent (the Kenyan men's backward capture, and the Mozambican capture and crowning details), the closest well-documented neighbouring rules are used.

**Scoring.** Up to 400 for the share of the computer's pieces you take, +500 for a win or +200 for a draw, multiplied by 1 (easy), 1.5 (medium) or 2 (hard).

| Config | Default | |
| --- | --- | --- |
| `rules` | `african` | `african`, `ghanaian`, `tanzanian`, `kenyan`, `mozambican`, `international` |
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
