# Rich graphics: colours and parts

The names each game takes in `graphics.games`. The [design guide](DESIGN_GUIDE.md#11-rich-graphics) explains the setting, and lists Ayo, Draughts and Naija Whot.

```tsx
graphics={{ level: 'rich', art: richArt, games: { chess: { colors: { darkSquare: '#2f5d50' }, show: { frame: false } } } }}
```

A colour marked *accent* takes the `accent` setting, and one marked *board* takes `boards`. The third column is the designed colour. Each also has a `light` and a `dark` shade you can set.

This page is written by `tools/docs/graphics-reference.mjs`.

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
