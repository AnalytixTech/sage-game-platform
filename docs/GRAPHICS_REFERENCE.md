# Rich graphics: colours and parts

The names each game takes in `graphics.games`. The [design guide](DESIGN_GUIDE.md#11-rich-graphics) explains the setting, and has the names for Ayo, Draughts and Naija Whot.

```tsx
graphics={{ level: 'rich', art: richArt, games: { chess: { colors: { darkSquare: '#2f5d50' }, show: { frame: false } } } }}
```

A colour marked *accent* takes the `accent` setting, and one marked *board* takes `boards`. The third column is the designed colour. Each also has a `light` and a `dark` shade you can set.

This page is written by `tools/docs/graphics-reference.mjs`.

## Backgammon

**`backgammon`**: a leather case lined with felt.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#7f6542` |
| `ink` | Text on the ground. | `#fff6e4` |
| `board` | The leather. *board* | `#52290f` |
| `stitch` | The stitching. | `#e6b566` |
| `felt` | The lining. | `#154234` |
| `lightPoint` | The light points. | `#d9b577` |
| `darkPoint` | The dark points. | `#9c3b24` |
| `yours` | The player's pieces. | `#f1e6cf` |
| `theirs` | The other player's pieces. | `#33271f` |
| `die` | The dice. | `#f3ead4` |
| `pip` | The spots. | `#2a1a10` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffd166` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `stitch` | The stitching. |
| `rings` | The rings turned into each piece. |
| `numbers` | The numbers of the points. |

## Chess

**`chess`**: a marble board in a brass frame.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#3a352f` |
| `ink` | Text on the ground. | `#fbf5e8` |
| `frame` | The frame round the board. *board* | `#94702f` |
| `lightSquare` | The light squares. | `#f1ede4` |
| `darkSquare` | The dark squares. | `#5e6e68` |
| `vein` | The veins in the marble. | `#73737f` |
| `white` | The white pieces. | `#e5dfd2` |
| `black` | The black pieces. | `#23262e` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffd54a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `grain` | The veins in the marble. |
| `gloss` | Highlights where the light catches. |
| `frame` | The frame. |
| `outline` | The line round each piece. |

## Chinese Checkers

**`chineseCheckers`**: a lacquer star and glass marbles.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#07222e` |
| `ink` | Text on the ground. | `#fff3df` |
| `board` | The board. *board* | `#6d0a1a` |
| `inlay` | The gold edge. | `#d9a640` |
| `hole` | The holes. | `#5c0a17` |
| `yours` | The player's marbles, and their goal. *accent* | `#e0621a` |
| `theirs` | The other player's marbles. | `#159a50` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffd27a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `gloss` | Highlights where the light catches. |
| `inlay` | The gold edge. |
| `goal` | The tint on your goal. |

## Code Breaker

**`codeBreaker`**: a steel vault and cut gems.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#20262e` |
| `ink` | Text on the ground. | `#f0f4f8` |
| `board` | The board. *board* | `#5b6573` |
| `slot` | The empty places. | `#1c2129` |
| `gem1` | The first gem. | `#ee2f45` |
| `gem2` | The second gem. | `#f6bd17` |
| `gem3` | The third gem. | `#18b45c` |
| `gem4` | The fourth gem. | `#2a72ee` |
| `gem5` | The fifth gem. | `#a03fe0` |
| `gem6` | The sixth gem. | `#f57a22` |
| `gem7` | The seventh gem. | `#d8c08a` |
| `gem8` | The eighth gem. | `#3b4878` |
| `exact` | The mark for the right gem in the right place. | `#ffffff` |
| `near` | The mark for the right gem in the wrong place. *accent* | `#ffb02e` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffcf6b` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `bolts` | The bolts. |
| `facets` | The cut faces of the gems. |

## Crazy Eights

**`crazyEights`**: pop art, with cards that shout.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#ff4c94` |
| `ink` | Text on the ground. | `#1b0512` |
| `rays` | The rays behind the table. | `#ffd21f` |
| `disc` | The disc under the piles. | `#19c8d8` |
| `card` | The cards. | `#ffffff` |
| `red` | Hearts and diamonds. | `#ff2d55` |
| `black` | Spades and clubs. | `#111111` |
| `back` | The backs of the cards. *accent* | `#6a2cff` |
| `backPattern` | The pattern on the backs. | `#ffe14a` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#5a1bf0` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The rays and dots. |
| `gloss` | Highlights where the light catches. |
| `backPattern` | The pattern on the backs. |
| `disc` | The disc under the piles. |

## Crossword

**`crossword`**: the morning paper.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#f1e9d3` |
| `ink` | Text on the ground. | `#22201b` |
| `column` | The columns printed on the paper. | `#8d8265` |
| `ring` | The coffee ring. | `#7a4a26` |
| `square` | The empty squares. | `#fffdf5` |
| `block` | The black squares and lines. | `#1c1a16` |
| `word` | The word you are in. | `#fde9a6` |
| `chosen` | The square you are in. | `#ffcf4d` |
| `pen` | The letters you write. | `#2c3f70` |
| `number` | The clue numbers. | `#5a5445` |
| `key` | The keys. | `#eae0c6` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#8f2f22` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The printed columns and the coffee ring. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `ring` | The coffee ring. |

## Cryptogram

**`cryptogram`**: a spy's desk at night.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#263128` |
| `ink` | Text on the ground. | `#f3ecd4` |
| `lamp` | The light of the lamp. | `#ffe9a8` |
| `paper` | The message. | `#e6d5a8` |
| `print` | The letters you find. | `#1f1a10` |
| `code` | The letters of the code. | `#76591f` |
| `solved` | Letters that are given. | `#a3241c` |
| `stamp` | The stamp. | `#b3261e` |
| `chosen` | The letter you are on. | `#ffc93a` |
| `key` | The faces of the keys. | `#ddd2b2` |
| `keyRim` | The rims of the keys. | `#9b9b92` |
| `keyPrint` | The letters on the keys. | `#23211a` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffc93a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The desk and the light of the lamp. |
| `gloss` | Highlights where the light catches. |
| `stamp` | The stamp. |
| `lamp` | The light of the lamp. |
| `grain` | The texture of the materials. |

## Dara

**`dara`**: a sand tray on indigo cloth, sticks against stones.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#1a2c70` |
| `ink` | Text on the ground. | `#ffffff` |
| `cloth` | The pattern dyed on the cloth. | `#9fb4f0` |
| `frame` | The tray. *board* | `#8a5628` |
| `board` | The sand. | `#dcb876` |
| `hole` | The holes. | `#c89d5a` |
| `yours` | The player's sticks. | `#9a5f2e` |
| `theirs` | The other player's stones. | `#8a979c` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffd27a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The dyed pattern. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `frame` | The edge of the tray. |

## Dominoes

**`dominoes`**: ivory tiles on a table by the sea.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#174659` |
| `ink` | Text on the ground. | `#fff7e0` |
| `table` | The table. *board* | `#2f87a5` |
| `tile` | The tiles. | `#f3e9d0` |
| `pip` | The spots. | `#1d2a33` |
| `pin` | The brass pin. | `#c79a3c` |
| `back` | The backs. | `#d8c49a` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffb703` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The pattern on the ground. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `pin` | The brass pin. |

## Dots and Boxes

**`dotsBoxes`**: crayons in an exercise book.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#c0854d` |
| `ink` | Text on the ground. | `#21180d` |
| `paper` | The page. | `#fdfbf2` |
| `ruling` | The squares printed on the page. | `#a9cbe8` |
| `margin` | The margin line. | `#ef8b8b` |
| `dots` | The dots. | `#232836` |
| `yours` | The player's crayon. *accent* | `#e23d28` |
| `theirs` | The other player's crayon. | `#2f78d0` |
| `highlight` | What you can play, what is chosen, and buttons. | `#8f1d10` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `grain` | Paper texture, and gaps in the crayon. |
| `ruling` | The printed squares. |
| `margin` | The margin line. |

## Drop Four

**`dropFour`**: an enamel frame and resin discs.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#ffb59a` |
| `ink` | Text on the ground. | `#4a1230` |
| `board` | The frame. *accent* | `#1c55c9` |
| `hole` | Behind the empty holes. | `#0c2a6e` |
| `yours` | The player's pieces. | `#ffc928` |
| `theirs` | The other player's pieces. | `#e8332f` |
| `highlight` | What you can play, what is chosen, and buttons. | `#a01650` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `gloss` | Highlights where the light catches. |
| `rims` | The lit rim of each hole. |
| `feet` | The feet the frame stands on. |

## Fanorona

**`fanorona`**: rosewood with brass lines, marble against onyx.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#17433f` |
| `ink` | Text on the ground. | `#fff6df` |
| `board` | The board. *board* | `#54150f` |
| `inlay` | The inlaid lines. | `#e2b04e` |
| `yours` | The player's pieces. | `#e4e6ea` |
| `theirs` | The other player's pieces. | `#1c1e26` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffd77a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `border` | The inlaid border. |
| `veins` | The veins in the stones. |

## Five Dice

**`fiveDice`**: a stitched leather tray and a paper score card.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#1f2a25` |
| `ink` | Text on the ground. | `#fdf3dc` |
| `tray` | The leather. *accent* | `#7a1b1a` |
| `stitch` | The stitching. | `#d8a35f` |
| `paper` | The score card. | `#fbf4e0` |
| `print` | Text on the score card. | `#3f3020` |
| `die` | The dice. | `#f6ebd2` |
| `pip` | The spots. | `#3a0d0c` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ff8a72` |
| `held` | The dice you keep. | `#ffd98a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `stitch` | The stitching. |

## Five in a Row

**`fiveInARow`**: drops of ink on rice paper.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#e9e0ca` |
| `ink` | Text on the ground. | `#1f2733` |
| `wash` | The painted hills behind the paper. | `#4c5a66` |
| `board` | The paper. *board* | `#f1e9d3` |
| `line` | The lines. | `#3d4450` |
| `yours` | The player's ink. | `#1b2230` |
| `theirs` | The other player's ink. *accent* | `#c8371f` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#c8371f` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The painted hills. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `stars` | The dots that mark points on the board. |

## Fleet Hunt

**`fleetHunt`**: a brass-framed sea chart at night.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#071e30` |
| `ink` | Text on the ground. | `#eafaff` |
| `frame` | The frame round the board. *board* | `#a87424` |
| `board` | The sea. | `#0c3d58` |
| `chart` | The lines of the chart. | `#9fdcec` |
| `ship` | The ships. | `#8b98a1` |
| `fire` | Hits. | `#ff8a1f` |
| `miss` | Misses. | `#d6f4fb` |
| `highlight` | Where you are aiming, and buttons. *accent* | `#ffd24a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `frame` | The frame. |
| `compass` | The compass rose. |
| `grid` | The lines between squares. |

## FreeCell

**`freecell`**: cut glass among mountains of ice.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#abdaec` |
| `ink` | Text on the ground. | `#0b2c42` |
| `ice` | The mountains and cracks. | `#ffffff` |
| `card` | The cards. | `#fafdff` |
| `red` | Hearts and diamonds. | `#d2263f` |
| `black` | Spades and clubs. | `#163a55` |
| `back` | The backs of the cards. | `#3d9cc4` |
| `backPattern` | The pattern on the backs. | `#e8f8ff` |
| `slot` | The empty places. | `#ffffff` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#0f6f9c` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The mountains and cracks. |
| `gloss` | Highlights where the light catches. |
| `backPattern` | The pattern on the backs. |

## Go

**`go`**: a kaya board, slate and shell.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#c9c3b4` |
| `ink` | Text on the ground. | `#241e10` |
| `mat` | The seams of the mat. | `#8d8570` |
| `board` | The board. *board* | `#dcae5c` |
| `line` | The lines. | `#4a2f0c` |
| `black` | The black stones. | `#22252a` |
| `white` | The white stones. | `#f0ece2` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#7a4a12` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The seams of the mat. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `stars` | The dots that mark points on the board. |
| `shell` | The lines in the white stones. |

## Guess Five

**`guessFive`**: a station's departure board.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#2b333d` |
| `ink` | Text on the ground. | `#f4f6f8` |
| `frame` | The metal frame. *board* | `#5f6973` |
| `board` | Behind the flaps. | `#0c0e11` |
| `flap` | The flaps and keys. | `#31363e` |
| `print` | The letters. | `#ffffff` |
| `right` | The right letter in the right place. | `#17733f` |
| `near` | The right letter in the wrong place. | `#f0b41e` |
| `nearPrint` | Letters in the wrong place. | `#241a00` |
| `wrong` | Letters that are not in the word. | `#171a1f` |
| `wrongPrint` | Their print. | `#a7b0ba` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffd23f` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The poles the board hangs from. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `frame` | The metal frame. |
| `split` | The line across each flap. |

## Hangman

**`hangman`**: lanterns by the river.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#16224d` |
| `ink` | Text on the ground. | `#fff6df` |
| `star` | The stars. | `#ffffff` |
| `dusk` | The last light behind the hills. | `#d9705a` |
| `hills` | The hills. | `#101634` |
| `river` | The river. | `#1f2d5c` |
| `lantern` | The lanterns still lit. | `#ffc24d` |
| `out` | The lanterns that are out. | `#414964` |
| `wood` | The ends of the lanterns. | `#2c1710` |
| `tassel` | The tassels. | `#d1502f` |
| `line` | The lines under the word. | `#ffe3b0` |
| `key` | The keys. | `#2a386e` |
| `keyHit` | Keys for letters in the word. | `#ff9d3a` |
| `keyMiss` | Keys for letters not in the word. | `#111838` |
| `print` | The letters on the keys. | `#ffffff` |
| `hitPrint` | The letters on the keys that were right. | `#2b1300` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffb84a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The river, the hills and the sky. |
| `gloss` | Highlights where the light catches. |
| `glow` | The glow of the lanterns. |
| `stars` | The stars. |

## Hearts

**`hearts`**: rose velvet and gold.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#6f0f2e` |
| `ink` | Text on the ground. | `#fff3ea` |
| `gilt` | The gold heart. | `#d9a94f` |
| `card` | The cards. | `#fff5ea` |
| `red` | Hearts and diamonds. | `#b3123c` |
| `black` | Spades and clubs. | `#2c1420` |
| `back` | The backs of the cards. *accent* | `#7d0f33` |
| `backPattern` | The pattern on the backs. | `#f1c879` |
| `edging` | The thin line round each card. | `#e4c9a6` |
| `highlight` | What you can play, what is chosen, and buttons. | `#ffcf6b` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The hearts in the velvet. |
| `gloss` | Highlights where the light catches. |
| `backPattern` | The pattern on the backs. |
| `cardFrame` | The thin line round each card. |

## Hex

**`hex`**: glazed ceramic tiles.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#33284d` |
| `ink` | Text on the ground. | `#ffffff` |
| `tile` | The empty tiles. | `#e9dfcd` |
| `yours` | The player's tiles and sides. *accent* | `#ee8527` |
| `theirs` | The other player's tiles and sides. | `#2b77c4` |
| `highlight` | What you can play, what is chosen, and buttons. | `#fff0b8` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `sides` | The coloured sides to join. |
| `glaze` | The lit edge on each tile. |

## Kakuro

**`kakuro`**: slate and gold leaf.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#1b2325` |
| `ink` | Text on the ground. | `#fbe9bd` |
| `gold` | The frame, the veins in the ground and the lines across the clues. | `#e2ae3c` |
| `slate` | The clue squares. | `#30383d` |
| `clue` | The sums. | `#ffd978` |
| `tile` | The squares to fill. | `#ece2c9` |
| `printed` | The numbers. | `#26231c` |
| `mistake` | Wrong numbers. | `#b92a18` |
| `chosen` | The square you are on and its runs. *accent* | `#2f8f83` |
| `pad` | The number buttons. | `#e8ddc2` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#e8b64c` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The gold veins in the ground. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `frame` | The gold frame. |

## Letter Hive

**`letterHive`**: honeycomb in the sun.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#ffce5c` |
| `ink` | Text on the ground. | `#3d1f00` |
| `comb` | The comb on the ground. | `#c97a10` |
| `drip` | The honey running down. | `#ee9410` |
| `wax` | The cells. | `#f8bf47` |
| `print` | The letters. | `#4a2600` |
| `honey` | The middle cell. *accent* | `#b25500` |
| `honeyPrint` | The middle letter. | `#fff8dc` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#7a3f08` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The comb and the honey. |
| `gloss` | Highlights where the light catches. |
| `drips` | The honey running down. |

## Ludo

**`ludo`**: a painted board on teal cloth.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#0e6b73` |
| `ink` | Text on the ground. | `#ffffff` |
| `board` | The wooden edge. *board* | `#e2a84e` |
| `paper` | The painted middle. | `#fff6e2` |
| `square` | The empty squares. | `#ecdcb6` |
| `star` | The stars on the safe squares. | `#a87c34` |
| `yours` | The player's pawns. *accent* | `#d92b2b` |
| `player2` | The second player's pawns. | `#1f9d48` |
| `player3` | The third player's pawns. | `#f4b400` |
| `player4` | The fourth player's pawns. | `#1f6fe0` |
| `die` | The dice. | `#f3ead4` |
| `pip` | The spots. | `#2a1a10` |
| `highlight` | What you can play, what is chosen, and buttons. | `#ffd447` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The pattern on the ground. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `stars` | The stars on the safe squares. |
| `numbers` | The numbers on the pawns. |

## Mahjong Solitaire

**`mahjongSolitaire`**: jade-backed tiles in a bamboo garden.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#8fb89a` |
| `ink` | Text on the ground. | `#0d2c21` |
| `bamboo` | The bamboo. | `#4c7a62` |
| `tile` | The faces of the tiles. | `#f4eedb` |
| `back` | The backs, seen at the edges. *accent* | `#1c8262` |
| `pebbles` | The pebble tiles. | `#0f8a7c` |
| `pebbles2` | The second colour on the pebble tiles. | `#1c6fb0` |
| `reeds` | The reed tiles. | `#1f8a4d` |
| `stars` | The star tiles. | `#c0392b` |
| `arrows` | The arrow tiles. | `#28469e` |
| `gem1` | The first gem. | `#d3303f` |
| `gem2` | The second gem. | `#1c9a55` |
| `gem3` | The third gem. | `#2a6fe0` |
| `blossom1` | The first blossom. | `#e0508c` |
| `blossom2` | The second blossom. | `#ec7a2c` |
| `blossom3` | The third blossom. | `#8a55e0` |
| `blossom4` | The fourth blossom. | `#1296b4` |
| `moon` | The night behind the moons. | `#2f3f86` |
| `gold` | The moons. | `#e8a918` |
| `highlight` | What you can play, what is chosen, and buttons. | `#ff9d00` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The bamboo. |
| `gloss` | Highlights where the light catches. |

## Math Cage

**`mathCage`**: an engineer's blueprint.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#144a90` |
| `ink` | Text on the ground. | `#ffffff` |
| `grid` | The lines on the ground. | `#bfe0ff` |
| `line` | The lines of the board. | `#eaf5ff` |
| `cage1` | The first colour of cage. | `#ffb3a7` |
| `cage2` | The second colour of cage. | `#a8e6c4` |
| `cage3` | The third colour of cage. | `#ffe08a` |
| `cage4` | The fourth colour of cage. | `#d3c4ff` |
| `print` | The numbers. | `#ffffff` |
| `chosen` | The square you are on. *accent* | `#ffe08a` |
| `pad` | The number buttons. | `#ffe9a8` |
| `padPrint` | The print on the number buttons. | `#0b2f61` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffd257` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The squared paper. |
| `gloss` | Highlights where the light catches. |
| `measure` | The measuring lines round the board. |
| `tint` | The colour inside the cages. |

## Memory Match

**`memoryMatch`**: bright wax-print cards.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#ffd79a` |
| `ink` | Text on the ground. | `#4a2403` |
| `dots` | The suns on the ground. | `#f28c1c` |
| `card` | The cards. | `#fff4df` |
| `cloth` | The cloth on the backs. *accent* | `#0f5c6e` |
| `print1` | The first colour printed on the backs. | `#f4a51c` |
| `print2` | The second colour printed on the backs. | `#e8432e` |
| `found` | Pairs you found. | `#2c9a52` |
| `missed` | Cards that did not match. | `#d13a26` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#0f5c6e` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The suns on the ground. |
| `gloss` | Highlights where the light catches. |
| `backPattern` | The pattern on the backs. |

## Mine Field

**`mineField`**: a real field under a wide sky.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#a9dcf0` |
| `ink` | Text on the ground. | `#13300a` |
| `hill` | The hills. | `#83bd40` |
| `turf` | Squares still under grass. | `#74b32e` |
| `turf2` | Every other square of grass. | `#67a428` |
| `blade` | The blades of grass. | `#d3f28a` |
| `soil` | The soil under the grass. | `#6f4526` |
| `one` | The number 1. | `#d4f0ff` |
| `two` | The number 2. | `#d8f7a0` |
| `three` | The number 3. | `#ffd2a8` |
| `four` | The number 4. | `#ffc9de` |
| `more` | The numbers from 5 up. | `#fff1b8` |
| `flag` | The flags. *accent* | `#d92b20` |
| `pole` | The flag poles. | `#4a2d12` |
| `mine` | The mines. | `#2b3038` |
| `blast` | The mine you set off. | `#ff8a2b` |
| `highlight` | What you can play, what is chosen, and buttons. | `#ffd35a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The hills and clouds. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `blades` | The blades of grass. |

## Morabaraba

**`morabaraba`**: a cowhide on grass, and two herds.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#4d6327` |
| `ink` | Text on the ground. | `#fffbe9` |
| `grass` | The blades of grass. | `#c0d17c` |
| `board` | The hide. *board* | `#efe2cb` |
| `patch` | The patches on the hide. | `#5d3a22` |
| `line` | The lines. | `#2b1609` |
| `yours` | The player's cows. | `#a2531f` |
| `theirs` | The other player's cows. | `#25211e` |
| `horn` | The horns. | `#f6ecd6` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffd54a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The blades of grass. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `patches` | The patches on the hide. |

## Nine Men's Morris

**`nineMensMorris`**: engraved slate, copper against pewter.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#33251a` |
| `ink` | Text on the ground. | `#fbeccd` |
| `board` | The board. *board* | `#3f4954` |
| `inlay` | The inlaid lines. | `#d9a640` |
| `yours` | The player's pieces. | `#c8713a` |
| `theirs` | The other player's pieces. | `#aab4bf` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffb066` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `border` | The inlaid border. |
| `rings` | The rings turned into each piece. |

## Nonogram

**`nonogram`**: cross-stitch in a hoop.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#8f404c` |
| `ink` | Text on the ground. | `#fff3ec` |
| `hoop` | The wooden hoop. *board* | `#b98146` |
| `linen` | The cloth. | `#f3ebd9` |
| `line` | The lines on the cloth. | `#9a8053` |
| `clue` | The clues. | `#5f2836` |
| `thread` | The stitches. *accent* | `#c22f4a` |
| `mistake` | Wrong stitches. | `#38383f` |
| `highlight` | What you can play, what is chosen, and buttons. | `#ffe3b0` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The stitches on the ground. |
| `grain` | The weave of the cloth and the grain of the wood. |
| `gloss` | Highlights where the light catches. |
| `hoop` | The wooden hoop. |

## Number Merge

**`numberMerge`**: jelly cubes on a sweet tray.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#ffdcee` |
| `ink` | Text on the ground. | `#5b1240` |
| `bubble` | The bubbles on the ground. | `#ffffff` |
| `number` | The numbers. | `#ffffff` |
| `tray` | The tray. | `#ffeaf5` |
| `slot` | The empty places. | `#f5bfdb` |
| `jelly1` | The 2 jelly. | `#ffcf7a` |
| `jelly2` | The 4 jelly. | `#ff9d4f` |
| `jelly3` | The 8 jelly. | `#ff7070` |
| `jelly4` | The 16 jelly. | `#f165b6` |
| `jelly5` | The 32 jelly. | `#8f50ee` |
| `jelly6` | The 64 jelly. | `#3169e6` |
| `jelly7` | The 128 jelly. | `#1fc0cc` |
| `jelly8` | The 256 jelly. | `#30c763` |
| `jelly9` | The 512 jelly. | `#b7d92a` |
| `jelly10` | The 1024 jelly. | `#f5b400` |
| `jelly11` | The 2048 jelly and every one after it. | `#3c1a66` |
| `pad` | The arrow buttons. | `#ffe3f1` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#c4287f` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The bubbles. |
| `gloss` | Highlights where the light catches. |
| `smile` | The light at the foot of each jelly. |

## Number Tiles

**`numberTiles`**: cream tiles on a wooden rack.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#e4d7c0` |
| `ink` | Text on the ground. | `#33240f` |
| `weave` | The weave of the cloth. | `#a8946d` |
| `tile` | The tiles. | `#f6f0e1` |
| `sun` | The first colour of number. | `#c96f00` |
| `sea` | The second colour of number. | `#0f6db8` |
| `leaf` | The third colour of number. | `#1f7d37` |
| `plum` | The fourth colour of number. | `#8f2585` |
| `star` | The star tile. | `#1f2937` |
| `rack` | The wooden rack. *board* | `#a1622f` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#8a2580` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The weave of the cloth. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |

## Peg Solitaire

**`pegSolitaire`**: a round walnut board with brass pegs.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#3c5d53` |
| `ink` | Text on the ground. | `#f3fbf6` |
| `board` | The board. *board* | `#7a4421` |
| `hole` | The holes. | `#3d1d09` |
| `peg` | The pegs. *accent* | `#d79d2c` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffe49a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `groove` | The groove round the edge. |

## Property Trade

**`propertyTrade`**: a night market under string lights.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#33205a` |
| `ink` | Text on the ground. | `#fff3d6` |
| `board` | The wooden edge. *board* | `#6a4a2a` |
| `street` | The middle of the board. | `#352c50` |
| `stall` | The spaces. | `#f6e6c6` |
| `corner` | The corner spaces. | `#2c235a` |
| `print` | Text on the spaces. | `#3a2412` |
| `lamp` | The string lights. | `#ffcf5a` |
| `clay` | The first group of awnings. | `#c85a1e` |
| `teal` | The second group of awnings. | `#0f9d90` |
| `lilac` | The third group of awnings. | `#8b5cf6` |
| `lime` | The fourth group of awnings. | `#6fa816` |
| `rose` | The fifth group of awnings. | `#db2777` |
| `sky` | The sixth group of awnings. | `#1487cf` |
| `gold` | The seventh group of awnings. | `#d99a10` |
| `house` | The houses. | `#1f7a45` |
| `tower` | The towers. | `#a3241f` |
| `yours` | The player's pawns. *accent* | `#17a589` |
| `player2` | The second player's pawns. | `#ef5b2b` |
| `player3` | The third player's pawns. | `#e0a800` |
| `player4` | The fourth player's pawns. | `#d63a94` |
| `die` | The dice. | `#f1ebfb` |
| `pip` | The spots. | `#40246b` |
| `highlight` | What you can play, what is chosen, and buttons. | `#ffc94d` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The rooftops and lights behind the board. |
| `gloss` | Highlights where the light catches. |
| `grain` | The texture of the materials. |
| `lamps` | The string lights. |
| `awnings` | The awnings over the spaces. |

## Quiz Master

**`quizMaster`**: centre stage.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#3a0a78` |
| `ink` | Text on the ground. | `#ffffff` |
| `beam` | The beams of light. | `#ffffff` |
| `curtain` | The curtain. | `#a31640` |
| `frame` | The frame round the board. | `#f0b429` |
| `screen` | Behind the question. | `#24064f` |
| `bulb` | The light bulbs. | `#ffd24a` |
| `answer` | The answers. *accent* | `#4323b8` |
| `print` | The words. | `#ffffff` |
| `badge` | The letter of each answer. | `#ffd24a` |
| `badgePrint` | The print on those letters. | `#2b1300` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffd24a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The lights and the curtain. |
| `gloss` | Highlights where the light catches. |
| `bulbs` | The light bulbs. |
| `curtain` | The curtain. |

## Reversi

**`reversi`**: emerald leather and two-faced discs.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#1d2430` |
| `ink` | Text on the ground. | `#ffffff` |
| `frame` | The frame round the board. *board* | `#2a313c` |
| `board` | The leather. | `#0f5f3e` |
| `yours` | The player's pieces. | `#1b1f26` |
| `theirs` | The other player's pieces. | `#eceff3` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#5fd6a0` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `lines` | The stitched lines. |

## Rummy

**`rummy`**: a raffia mat in the sun.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#f0cd8e` |
| `ink` | Text on the ground. | `#3c2206` |
| `mat` | The mat. | `#dba85c` |
| `band` | The rings round the mat. | `#b23a24` |
| `band2` | The ring between them. | `#1f6f5c` |
| `card` | The cards. | `#fffbf0` |
| `red` | Hearts and diamonds. | `#cf3a23` |
| `black` | Spades and clubs. | `#214238` |
| `back` | The backs of the cards. *accent* | `#1f6f5c` |
| `backPattern` | The pattern on the backs. | `#d7f2d0` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#1f7f68` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The mat. |
| `gloss` | Highlights where the light catches. |
| `backPattern` | The pattern on the backs. |

## Sliding Puzzle

**`slidingPuzzle`**: a picture in a brass frame.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#33425a` |
| `ink` | Text on the ground. | `#fff2d2` |
| `paper` | The pattern on the wall. | `#8fa3bd` |
| `frame` | The frame round the board. | `#c99437` |
| `tray` | Inside the frame. | `#1a1310` |
| `tile` | The blocks of a number puzzle. *board* | `#93562a` |
| `print` | Their numbers. | `#fff4dc` |
| `home` | The line round a block that is in its place. | `#ffe08a` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#f0c15a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The pattern on the wall. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `screws` | The screws in the frame. |

## Snakes and Ladders

**`snakesLadders`**: a sunny garden, glossy snakes and wooden ladders.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#a8dc7c` |
| `ink` | Text on the ground. | `#12331a` |
| `leaf` | The leaves. | `#1f7a47` |
| `board` | The wooden edge. *board* | `#7a4a1c` |
| `square1` | The first colour of square. | `#ffe1a6` |
| `square2` | The second colour of square. | `#ffc9a3` |
| `square3` | The third colour of square. | `#cfeab0` |
| `square4` | The fourth colour of square. | `#b9e3e6` |
| `square5` | The fifth colour of square. | `#f7c6d9` |
| `number` | The numbers. | `#5a3818` |
| `ladder` | The ladders. | `#dd9a3c` |
| `snake1` | The first colour of snake. | `#d8452f` |
| `snake2` | The second colour of snake. | `#7f46d6` |
| `snake3` | The third colour of snake. | `#23985a` |
| `yours` | The player's pawns. *accent* | `#e0368f` |
| `player2` | The second player's pawns. | `#1c7fd6` |
| `player3` | The third player's pawns. | `#ee8a12` |
| `player4` | The fourth player's pawns. | `#0f8f63` |
| `die` | The dice. | `#f4ecdb` |
| `pip` | The spots. | `#c4312e` |
| `highlight` | What you can play, what is chosen, and buttons. | `#ffb347` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The leaves. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `numbers` | The numbers. |
| `scales` | The marks on the snakes. |

## Solitaire

**`solitaire`**: a writing desk under a lamp.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#432818` |
| `ink` | Text on the ground. | `#fdf0d5` |
| `lamp` | The light of the lamp. | `#ffc36b` |
| `card` | The cards. | `#fbf2dd` |
| `red` | Hearts and diamonds. | `#a8322a` |
| `black` | Spades and clubs. | `#2b2a33` |
| `back` | The backs of the cards. *accent* | `#33507a` |
| `backPattern` | The pattern on the backs. | `#f0ddb8` |
| `edging` | The thin line round each card. | `#d9c496` |
| `slot` | The empty places. | `#d9b27a` |
| `highlight` | What you can play, what is chosen, and buttons. | `#ffc766` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The wood and the light of the lamp. |
| `grain` | The grain of the wood. |
| `gloss` | Highlights where the light catches. |
| `backPattern` | The pattern on the backs. |
| `cardFrame` | The thin line round each card. |

## Spades

**`spades`**: a jazz club at midnight.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#0d1648` |
| `ink` | Text on the ground. | `#fbeecb` |
| `gilt` | The gold lines. | `#d9ab50` |
| `beam` | The spotlights. | `#8d9fff` |
| `card` | The cards. | `#faf8f1` |
| `red` | Hearts and diamonds. | `#b9222b` |
| `black` | Spades and clubs. | `#0d1440` |
| `back` | The backs of the cards. *accent* | `#0f1850` |
| `backPattern` | The pattern on the backs. | `#d9ab50` |
| `edging` | The thin line round each card. | `#c9a65a` |
| `highlight` | What you can play, what is chosen, and buttons. | `#ffd36e` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The spotlights and gold lines. |
| `gloss` | Highlights where the light catches. |
| `backPattern` | The pattern on the backs. |
| `cardFrame` | The thin line round each card. |

## Spider Solitaire

**`spiderSolitaire`**: a web in the moonlight.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#1f1a3c` |
| `ink` | Text on the ground. | `#f1eeff` |
| `web` | The web. | `#d6d0ff` |
| `moon` | The moon. | `#efe8c6` |
| `card` | The cards. | `#f0ecff` |
| `red` | Hearts and diamonds. | `#b81a3e` |
| `black` | Spades and clubs. | `#1b1735` |
| `back` | The backs of the cards. *accent* | `#2a2350` |
| `backPattern` | The pattern on the backs. | `#c9c2f2` |
| `slot` | The empty places. | `#8f86c9` |
| `highlight` | What you can play, what is chosen, and buttons. | `#ffd76a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The web and the moon. |
| `gloss` | Highlights where the light catches. |
| `backPattern` | The pattern on the backs. |
| `moon` | The moon. |

## Sudoku

**`sudoku`**: blue and white porcelain.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#cfdbea` |
| `ink` | Text on the ground. | `#0f2c5c` |
| `flower` | The flowers on the ground. | `#2f5fae` |
| `frame` | The frame round the board. *accent* | `#1d4c97` |
| `line` | The lines. | `#a9c8f2` |
| `tile` | The squares. | `#eef3f9` |
| `printed` | The numbers you start with. | `#102f66` |
| `written` | The numbers and notes you write. | `#2b63bd` |
| `mistake` | Wrong numbers. | `#c22f1c` |
| `pad` | The number buttons. | `#e4ecf6` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#1d4c97` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The flowers on the ground. |
| `gloss` | Highlights where the light catches. |
| `line` | The fine line round the frame. |

## Tangram

**`tangram`**: folded paper.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#eadfca` |
| `ink` | Text on the ground. | `#33270f` |
| `fold` | The folds in the paper. | `#a8946a` |
| `mat` | The sheet the shape is on. | `#f6eedd` |
| `outline` | The shape to fill. | `#54431f` |
| `tray` | The tray of pieces. | `#e2d3b2` |
| `piece1` | The first large triangle. | `#e04e2f` |
| `piece2` | The second large triangle. | `#1f8a83` |
| `piece3` | The medium triangle. | `#eea21c` |
| `piece4` | The first small triangle. | `#2f62b3` |
| `piece5` | The second small triangle. | `#cf4f80` |
| `piece6` | The square. | `#5d9c40` |
| `piece7` | The slanted piece. | `#6a48b4` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#17716b` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The folds in the paper on the ground. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `folds` | The folds in the sheet and the pieces. |

## Tic-Tac-Toe

**`ticTacToe`**: chalk on a school board.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#7c4f22` |
| `ink` | Text on the ground. | `#fff6e2` |
| `frame` | The frame round the board. *board* | `#9a6431` |
| `board` | The blackboard. | `#294238` |
| `chalk` | The chalk lines. | `#f3f6ef` |
| `yours` | The crosses. *accent* | `#ffe37a` |
| `theirs` | The rings. | `#8fd6ff` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffe37a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `frame` | The frame. |
| `dust` | The gaps and dust in the chalk. |

## Tsoro

**`tsoro`**: holes scooped in red earth, played with pebbles.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#702d17` |
| `ink` | Text on the ground. | `#fff1e6` |
| `board` | The earth. *board* | `#a04524` |
| `hole` | The holes. | `#5e2210` |
| `yours` | The player's pebbles. | `#cfc4b2` |
| `theirs` | The other player's pebbles. | `#8d979c` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffc98a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `line` | The line between the two sides. |

## Tsoro Yematatu

**`tsoroYematatu`**: lines scratched in sandstone, and river stones.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#4a6c73` |
| `ink` | Text on the ground. | `#ffffff` |
| `board` | The slab. *board* | `#ddbd86` |
| `line` | The scratched lines. | `#80562a` |
| `yours` | The player's pieces. | `#e9e4d8` |
| `theirs` | The other player's pieces. | `#36434b` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffcf5a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `holes` | The hollows at each point. |

## Unscramble

**`unscramble`**: magnets on the fridge.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#dbe8e6` |
| `ink` | Text on the ground. | `#1f3a38` |
| `steel` | The handles and the seam of the door. | `#8fa5a3` |
| `magnet1` | The first colour of magnet. | `#d92f2a` |
| `magnet2` | The second colour of magnet. | `#e08a00` |
| `magnet3` | The third colour of magnet. | `#178246` |
| `magnet4` | The fourth colour of magnet. | `#1869c9` |
| `magnet5` | The fifth colour of magnet. | `#7434cf` |
| `magnet6` | The sixth colour of magnet. | `#d9318c` |
| `given` | The places of letters from a hint. | `#1869c9` |
| `solved` | The places when you solve it. | `#1d9450` |
| `missed` | The places when you miss it. | `#d97a00` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#1869c9` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The shine and handles of the door. |
| `gloss` | Highlights where the light catches. |
| `handle` | The handles. |

## Word Grid

**`wordGrid`**: maple tiles on a woven board.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#4a2539` |
| `ink` | Text on the ground. | `#fff0e2` |
| `frame` | The frame round the board. | `#7d4662` |
| `square` | The empty squares. | `#e6ddc8` |
| `tripleWord` | Triple word squares. | `#e2574c` |
| `doubleWord` | Double word squares. | `#f29ab0` |
| `tripleLetter` | Triple letter squares. | `#3f9ec9` |
| `doubleLetter` | Double letter squares. | `#9ad0e8` |
| `squarePrint` | The print on the squares. | `#3a2430` |
| `tile` | The tiles. *board* | `#e8bd7c` |
| `print` | The letters. | `#3b1f0a` |
| `yours` | The edge of tiles you just played. | `#ffd95a` |
| `theirs` | The edge of tiles the computer just played. | `#ff8a5c` |
| `rack` | The rack. | `#6d3a1c` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ffd95a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The pattern on the ground. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `frame` | The frame. |
| `weave` | The weave of the board. |

## Word Ladder

**`wordLadder`**: a rope ladder into the clouds.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#7cc0ee` |
| `ink` | Text on the ground. | `#0d2c4a` |
| `cloud` | The clouds. | `#ffffff` |
| `dawn` | The warm light low in the sky. | `#ffe2c0` |
| `rope` | The ropes. | `#d8b06c` |
| `rung` | The rungs. *board* | `#b0763c` |
| `tile` | The letter tiles. | `#fff3da` |
| `changed` | The letter that changed. | `#ffd24a` |
| `target` | The word to reach. | `#ffb185` |
| `print` | The letters. | `#4a2a0c` |
| `placed` | The mark under letters already in place. | `#1d8f4e` |
| `key` | The keys. | `#eaf5fd` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#c2333a` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The clouds. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `rope` | The ropes. |

## Word Rush

**`wordRush`**: letter cubes in a neon tray.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#150836` |
| `ink` | Text on the ground. | `#ffffff` |
| `grid` | The lines on the ground. | `#6a3df0` |
| `tray` | The tray. | `#1a0b40` |
| `neon` | The light round the tray. *accent* | `#ff3fb8` |
| `cube` | The cubes. | `#dcd7f4` |
| `print` | The letters. | `#1d0f45` |
| `picked` | The cubes in your word. | `#ffc93a` |
| `pickedPrint` | The letters in your word. | `#2b1600` |
| `trail` | The line joining your word. | `#2ff3ff` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ff5cc4` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The lines on the ground. |
| `gloss` | Highlights where the light catches. |
| `glow` | The glow of the tray. |

## Word Search

**`wordSearch`**: a page from a field guide, and highlighters.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#436340` |
| `ink` | Text on the ground. | `#fffbe8` |
| `fern` | The ferns round the page. | `#c9dfb4` |
| `paper` | The page. | `#f3e8cb` |
| `print` | The letters. | `#2c3a26` |
| `marker1` | The first highlighter. | `#ffd84a` |
| `marker2` | The second highlighter. | `#ff9ec0` |
| `marker3` | The third highlighter. | `#9fdc7a` |
| `marker4` | The fourth highlighter. | `#8fd0f5` |
| `marker5` | The fifth highlighter. | `#ffa36b` |
| `highlight` | What you can play, what is chosen, and buttons. *accent* | `#ff8a3d` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The ferns. |
| `grain` | The texture of the paper. |
| `sheet` | The second sheet under the page. |

## Xiangqi

**`xiangqi`**: a silk scroll and wooden discs.

| `colors` | | Designed |
| --- | --- | --- |
| `ground` | What the game stands on. The header, stats and messages take their colours from it. | `#7c1c16` |
| `ink` | Text on the ground. | `#fff0cf` |
| `cloud` | The clouds on the ground. | `#e7a54f` |
| `board` | The silk. | `#e8cf9f` |
| `rod` | The rods of the scroll. *board* | `#5b2c12` |
| `line` | The lines. | `#6b3b18` |
| `river` | The river. | `#4e7f8d` |
| `piece` | The wood of the pieces. | `#d9a761` |
| `red` | The red characters. | `#b3201a` |
| `black` | The black characters. | `#1d2522` |
| `highlight` | What you can play, the ends of the rods, and buttons. *accent* | `#ffc46b` |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the game stands on your own background, with your theme's text. |
| `pattern` | The clouds. |
| `grain` | The texture of the materials. |
| `gloss` | Highlights where the light catches. |
| `rods` | The rods. |
| `river` | The waves in the river. |
