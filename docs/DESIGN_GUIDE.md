# Design guide: make SageGames look like your app

SageGames ships with a polished game look (the **arcade** theme). You can:

- pick another **preset** or build a theme from **your brand colour**;
- change any **token** (colours, gradients, shadows, radii, type, motion);
- restyle or replace individual **parts** (buttons, the intro card, the result hero…);
- write **your own game views** on top of the same game logic;
- add **haptics and sounds**;
- switch to **[rich graphics](#11-rich-graphics)**: carved boards, turned pieces and real cards, in your colours.

Everything here works the same in `@sagegames/react-native` and `@sagegames/react`. The quickest way to experiment is the portal's **Design** tab (Theme Studio), which previews every game live and gives you the code to paste.

## 1. Presets

```tsx
import { SageGameProvider, allGames, arcadeTheme, darkNavyTheme, lightTheme, minimalTheme } from '@sagegames/react-native';

<SageGameProvider games={allGames} theme={darkNavyTheme}>…</SageGameProvider>
```

| Preset | Look |
| --- | --- |
| `arcadeTheme` (default) | Dark indigo, violet→magenta gradients, springy motion, confetti |
| `darkNavyTheme` | Navy and gold (the SDK 2.0 colours), with depth and motion |
| `lightTheme` | Bright and clean |
| `minimalTheme` | Flat, calm, subtle motion, no confetti. Blends into most apps |

## 2. A theme from your brand colour

```tsx
import { createTheme } from '@sagegames/react-native';

const theme = createTheme({
  brand: '#ba8109',           // your primary colour (hex)
  mode: 'dark',               // or 'light'
  accent: '#e0a526',          // optional second gradient colour
  radius: 'rounded',          // 'sharp' | 'rounded' | 'round'
  font: { regular: 'Montserrat-Regular', medium: 'Montserrat-SemiBold', bold: 'Montserrat-Bold' },
  motion: 'full',             // 'full' | 'reduced' | 'none'
});
```

`createTheme` derives backgrounds, surfaces, text, borders, board cells, gradients and shadows from the brand colour, and **guarantees WCAG AA contrast**: body text is at least 4.5:1 on every surface, and text on buttons is at least 4.5:1. If your brand colour can't carry readable button text, it's nudged lighter or darker until it can.

Define themes outside your components (or memoise them) so they aren't rebuilt on every render.

## 3. Tokens

Override any token with `themeOverrides` (a deep partial; arrays are replaced):

```tsx
<SageGameProvider
  games={allGames}
  theme={arcadeTheme}
  themeOverrides={{
    colors: { primary: '#10b981' },
    radii: { md: 8 },
    motion: { celebrations: false },
  }}
/>
```

Tokens that are derived from colours (the primary gradient, `primaryAlt`, the focus ring, raised surfaces, shadows) **follow the colours they come from**: overriding `colors.primary` above also updates `gradients.primary`, unless you override the gradient too.

**Colour formats.** Tokens can be hex (`#rgb`, `#rrggbb`, `#rrggbbaa`), `rgb()` or `rgba()`; `brand` and `accent` in `createTheme` must be hex. Games fade and blend your colours, and a see-through one keeps its transparency when they do. A colour in any other format (a name such as `tomato`, `hsl()`, `PlatformColor`) never breaks a game: it's drawn as you gave it where it's used directly and as grey where it has to be blended, with one console warning in development. Keep `background` solid, since games choose dark or light details from it.

| Group | Tokens |
| --- | --- |
| `colors` | `background`, `surface`, `surfaceAlt`, `surfaceRaised`, `border`, `text`, `textMuted`, `primary`, `primaryAlt`, `onPrimary`, `success`, `danger`, `warning`, `highlight`, `cellSelected`, `cellPeer`, `cellConflict`, `overlay`, `focus`, `gameAccents` (`quiz`, `memory`, `sudoku`, `wordSearch`, `wordRush`), `foundPalette` |
| `gradients` | `primary`, `surface`, `hero`: two colours each, drawn at 135° |
| `elevation` | `sm`, `md`, `lg`: `{ color, opacity, radius, offsetY, elevation }` |
| `radii` | `sm`, `md`, `lg`, `xl`, `pill` |
| `spacing` | `xs`, `sm`, `md`, `lg`, `xl` |
| `fonts` | `regular`, `medium`, `bold` (font family names; empty = system font) |
| `typography` | `display`, `title`, `heading`, `body`, `caption`, `numeric`: `{ size, weight, letterSpacing, lineHeight }` |
| `motion` | `scale` (0 = off, 1 = default, >1 slower), `spring`, `durations` (`fast`, `base`, `slow`), `celebrations` |
| `density` | `comfortable` or `compact` (touch targets never go below 44 px) |

**Gradients and shadows on React Native.** They use React Native's CSS-style `boxShadow` and `experimental_backgroundImage`, available from React Native 0.76 with the New Architecture (Expo SDK 52+). On older versions surfaces fall back to classic shadows and the first gradient colour. Nothing else changes.

A 2.1-style theme object (colours only) still works: missing tokens are filled in from its colours.

## 4. Motion and accessibility

- Flips, pops, shakes, count-ups, confetti and screen transitions all run on the native driver (React Native) or CSS transforms (web).
- The OS **reduce motion** setting is respected automatically. Force it either way with `reduceMotion`:

```tsx
<SageGameProvider reduceMotion={true} …/>   // no motion at all
<SageGameProvider reduceMotion={false} …/>  // animate even if the OS asks not to
```

- `theme.motion.scale` slows everything down or (at 0) switches it off; `theme.motion.celebrations = false` keeps motion but drops confetti.
- Motion never affects scoring: it only reacts to state the game already has.

## 5. Haptics and sounds

The SDK ships no native modules, so you pass an adapter. With Expo:

```tsx
import * as Haptics from 'expo-haptics';
import { expoHapticsFeedback } from '@sagegames/react-native';

const feedback = expoHapticsFeedback(Haptics);   // define once, outside render

<SageGameProvider feedback={feedback} …/>
```

Or write your own (for sounds too):

```ts
const feedback = {
  haptic: (kind) => { /* 'tap' | 'success' | 'warning' | 'error' | 'celebrate' */ },
  sound: (kind) => sounds[kind]?.replayAsync(),
};
```

| Kind | When |
| --- | --- |
| `tap` | A countdown second, placing a Sudoku digit |
| `success` | Pair matched, word found, correct answer |
| `warning` | Mismatched pair, a question timed out |
| `error` | Invalid word, wrong answer, wrong digit |
| `celebrate` | Row/column/box completed, game won, battle won |

On the web, `webVibrationFeedback()` uses the browser's vibration API where available.

## 6. Restyle a part (`slotStyles`)

Add styles to named parts without replacing them. Values are React Native styles in the native SDK and CSS properties on the web; they're applied after the SDK's own styles.

```tsx
<SageGameProvider
  slotStyles={{
    button: { borderRadius: 999 },
    card: { borderWidth: 0 },
    chip: { paddingHorizontal: 14 },
    header: { paddingHorizontal: 4 },
  }}
/>
```

Parts: `button`, `card`, `chip`, `header`, `intro`, `resultHero`, `leaderboardRow`, `lobbyRow`, `countdown`, `gameBoard`, `review`, `wordDefinition`.

## 7. Replace a part (`components`)

Replace a piece everywhere it appears. Slot props are the same on both platforms (buttons get `onPress` on the web too).

```tsx
import type { ButtonSlotProps, LeaderboardRowSlotProps } from '@sagegames/react-native';

function BrandButton({ label, onPress, variant, disabled, loading }: ButtonSlotProps) {
  return <MyAppButton title={label} onPress={onPress} kind={variant} disabled={disabled} busy={loading} />;
}

<SageGameProvider components={{ Button: BrandButton, LeaderboardRow: MyRow }} …/>
```

| Slot | Props |
| --- | --- |
| `Button` | `label`, `onPress`, `variant` (`primary`/`secondary`/`ghost`/`danger`), `disabled`, `loading`, `compact`, `icon`, `accessibilityLabel` |
| `IntroCard` | `gameId`, `title`, `instructions`, `timed`, `onPlay` |
| `ResultHero` | `gameId`, `title`, `score`, `rank`, `durationMs`, `valid`, `outcome` (`win`/`loss`/`draw`, or `null` for games that only have a score) |
| `LeaderboardRow` | `rank`, `name`, `score`, `isYou`, `index` |
| `Countdown` | `value` (seconds, or `null` for "Go!"), `kind` (`getReady` / `battle`) |
| `WordDefinition` | `word`, `definition`, `note?`, `color` (the word's found colour), `onDismiss`. Rendered only while a definition is open; your component presents itself (a modal, a bottom sheet…). |

## 8. Wrap or replace whole screens

`GameLauncher` takes render overrides. Each one also receives the default element, so you can wrap it instead of rebuilding it:

```tsx
<GameLauncher
  getSession={getSession}
  renderIntro={({ plugin, play }, intro) => (
    <>
      <MyChatBanner />
      {intro}
    </>
  )}
  renderResult={({ result, playAgain }, defaultResult) => (result.valid ? defaultResult : <MyNotRankedScreen onRetry={playAgain} />)}
  renderReview={({ score, continue: next }, review) => review}
  renderSubmitting={({ attempt }, spinner) => spinner}
  renderError={({ message, retry }) => <MyError message={message} onRetry={retry} />}
  renderHeader={({ title, score, elapsedMs }) => <MyHeader title={title} score={score} />}
/>
```

`hideChrome` hides the top bar entirely, `showCountdown={false}` skips the 3-2-1 before timed games, and `reviewBeforeResult={false}` goes straight from the game to the result (no review of the finished board). `MatchLauncher` takes `reviewBeforeResult` and `renderReview` too.

## 9. Your own game view

Every game's logic (selection, timers, scoring feedback) lives in headless hooks, so a custom view only draws. Swap the view in the plugin list:

```tsx
import { allGames, GameViewProps, memoryEvents, ui, useGameEvents, useMemoryBoard } from '@sagegames/react-native';
import type { MemoryMatchState } from '@sagegames/game-memory-match';
import { Pressable, Text, View } from 'react-native';

function MyMemoryView({ state, dispatch, elapsedMs, theme, paused, ended }: GameViewProps<MemoryMatchState>) {
  const board = useMemoryBoard(state, elapsedMs, dispatch);   // flips, mismatch timing
  const { events, seq } = useGameEvents(state, memoryEvents);  // 'match' | 'miss' | 'complete' (+ haptics)
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {state.cards.map((card, i) => (
        <ui.Pop key={i} trigger={events.some((e) => e.kind === 'match' && e.cells.includes(i)) ? seq : null}>
          <Pressable disabled={paused || ended} onPress={() => board.flip(i)} style={{ width: 72, height: 88, borderRadius: 12, backgroundColor: theme.colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 36 }}>{board.isFaceUp(i) ? card.face : '?'}</Text>
          </Pressable>
        </ui.Pop>
      ))}
    </View>
  );
}

const games = allGames.map((g) => (g.rules.gameId === 'game_memory_001' ? { ...g, View: MyMemoryView } : g));
<SageGameProvider games={games} …/>
```

- The hooks are `useQuiz`, `useMemoryBoard`, `useSudoku`, `useWordSearch` and `useWordRush`.
- The event detectors are `quizEvents`, `memoryEvents`, `sudokuEvents`, `wordSearchEvents` and `wordRushEvents`.
- The `ui` namespace exports the SDK's own building blocks: `Button`, `Surface`, `Chip`, `Badge`, `Avatar`, `Icon`, `ProgressBar`, `Pop`, `Shake`, `Pulse`, `FadeSlide`, `CountUp`, `FloatUp`, `Confetti`, `useMotion`, `usePressScale`, `gradientStyle`, `shadowStyle` and `typeStyle`.
- Your view is played and scored exactly like the built-in one. The server replays the same moves, so how a view looks can't change a score.

## 10. Labels

Every string is in `labels` (see `defaultLabels`), for translations or tone of voice:

```tsx
<SageGameProvider labels={{ play: 'Start', youWon: 'Champion!', getReady: 'Ready?' }} …/>
```

## 11. Rich graphics

Games are drawn in a flat style that follows your theme. Turn on **rich graphics** and they are drawn as real things instead: a carved wooden Ayo board with seeds you sow by hand, turned Draughts pieces that drop into trays, Whot cards held in a fan and slapped on the pile. The rules, moves and scores are the same.

All 57 games have a design of their own, such as blue and white porcelain for Sudoku and a leather case for Backgammon. The [graphics reference](GRAPHICS_REFERENCE.md) lists the colours and parts of each one.

The drawings are in a package of their own, so apps that stay classic download nothing extra:

```bash
npm install @sagegames/art
npx expo install react-native-svg   # React Native only, if your app doesn't have it yet
```

```tsx
import { richArt } from '@sagegames/art';

<SageGameProvider games={allGames} graphics={{ level: 'rich', art: richArt }} …/>
```

| Setting | Values | |
| --- | --- | --- |
| `level` | `classic`, `rich`, `auto` | Default `classic`. `auto` is rich, but goes back to classic for the rest of the visit on a device that can't draw it smoothly. |
| `art` | `richArt` | The drawings. |
| `animation` | `full`, `calm`, `off` | Default `full`. `calm` keeps the moves but makes them shorter, with no bounce. The player's Animations switch and the device's reduce motion setting still win. |
| `accent` | a colour | One accent for every game: highlights in Ayo, your pieces in Draughts, the print on Whot cards. The reference marks what takes it in each game. |
| `boards` | `iroko`, `ebony`, `stone`, `night`, or your own shades | What wooden boards are made of. |
| `shading` | 0 to 2 | Difference between lit and shaded sides. 0 is flat colour. |
| `grain` | 0 to 2 | Wood grain, felt and paper texture. |
| `shine` | 0 to 2 | Highlights on seeds and pieces. |
| `shadow` | 0 to 2 | Drop shadows. |
| `corners` | 0 to 2 | Roundness of boards and cards. 0 is square. |
| `games` | by game | Any of the above for one game, plus every colour and part of its design. |

For the strengths, 1 is as designed.

### Change one game

`games` takes the game's name and wins over the settings for every game. `colors` changes any colour in the design, and `show` hides or shows any part:

```tsx
<SageGameProvider
  graphics={{
    level: 'rich',
    art: richArt,
    accent: '#1d8f6d',
    boards: 'ebony',
    games: {
      ayo: { board: 'night', colors: { seed: '#e0b04a' }, show: { numbers: false } },
      draughts: { colors: { yours: { base: '#a3241c', light: '#d9503f', dark: '#5c0f0b' } }, corners: 0 },
      whot: { level: 'classic' },
    },
  }}
  …
/>
```

A colour is one value (hex, `rgb()` or `rgba()`), or an object with `base` and, if you want to choose them, `light` (the lit edge) and `dark` (the shaded edge). Shades you leave out are worked out from `base`. The most specific setting wins: a colour by name, then the game's `accent` or `board`, then `accent` or `boards` for every game, then the design.

In development, a name or colour the SDK doesn't recognise is reported in the console.

The names for Ayo, Draughts and Naija Whot are below. The other 54 games are in the [graphics reference](GRAPHICS_REFERENCE.md).

**`ayo`**

| `colors` | |
| --- | --- |
| `ground` | What the board stands on. The header, stats and messages take their colours from it. |
| `ink` | Numbers and text. |
| `board` | The wood. |
| `pit` | Inside the pits and stores. Follows `board`. |
| `inlay` | The carved line down the middle. Follows `board`. |
| `seed` | The seeds. |
| `highlight` | Pits you can play, and buttons. Takes `accent`. |
| `capture` | Pits being captured. Follows `highlight`. |

| `show` | |
| --- | --- |
| `ground` | The ground. Without it the board stands on your own background, with your theme's text. |
| `grain` | Wood grain. |
| `inlay` | The carved line. |
| `numbers` | How many seeds are in each pit. |
| `storeSeeds` | Seeds lying in the stores. |
| `hand` | The seeds still to be sown, moving from pit to pit. |

**`draughts`**

| `colors` | |
| --- | --- |
| `ground` | What the board stands on. |
| `ink` | Text. |
| `board` | The frame. |
| `lightSquare` | The light squares. |
| `darkSquare` | The dark squares. |
| `yours` | The player's pieces. Takes `accent`. |
| `theirs` | The other player's pieces. |
| `tray` | Where taken pieces go. Follows `board`. |
| `crown` | The crown on a king. |
| `highlight` | Pieces you can move, where they can go, and buttons. |

| `show` | |
| --- | --- |
| `ground` | The ground. |
| `grain` | Wood grain. |
| `gloss` | Light across the squares. |
| `rings` | The turned rings on each piece. |
| `trays` | The trays. They also go when there isn't room for them. |
| `lastMove` | The squares of the last move. |

**`whot`**

| `colors` | |
| --- | --- |
| `ground` | The cloth. |
| `ink` | Text. |
| `line` | The diamond printed on the cloth. |
| `card` | The card stock. |
| `shape` | The shapes and numbers. Takes `accent`. |
| `back` | The back of the cards. Follows `shape`. |
| `backPattern` | The pattern on the back. |
| `highlight` | The chosen card, a player on their last card, and buttons. |

| `show` | |
| --- | --- |
| `ground` | The cloth. |
| `grain` | The weave of the cloth (web only). |
| `line` | The printed diamond. |
| `cardFrame` | The thin frame inside each card. |
| `backPattern` | The pattern on the back. |
| `fan` | Cards held in a curved fan. Without it they lie in a straight row. |

Without `react-native-svg`, a React Native app keeps the classic look and says why in the console.
