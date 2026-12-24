# SDK reference

`@sagegames/react-native` and `@sagegames/react` export the same API. Everything below is available from either package.

## Provider

```tsx
<SageGameProvider games={allGames} baseUrl="https://sagegames.sageanalytix.cloud" theme={arcadeTheme}>…</SageGameProvider>
```

| Prop | Type | |
| --- | --- | --- |
| `games` | `GamePlugin[]` | Usually `allGames`. Pass a subset to offer fewer games, or replace a game's `View`. |
| `baseUrl` | `string` | The SageGames API origin. Always set it: without one the SDK uses the live SageGames server and warns once in development. |
| `theme` | `SageTheme \| PartialTheme` | A preset, `createTheme(...)`, or a partial theme. Default `arcadeTheme`. |
| `themeOverrides` | `PartialTheme` | Deep overrides on top of `theme`. |
| `labels` | `Partial<SageLabels>` | Rewording and translations. |
| `feedback` | `FeedbackAdapter` | Haptics and sounds, e.g. `expoHapticsFeedback(Haptics)`. |
| `reduceMotion` | `boolean` | Force motion off (`true`) or on (`false`) for everyone. Without it, each player's own choice applies, then the OS setting. |
| `graphics` | `GraphicsConfig` | How games are drawn: `{ level: 'rich', art: richArt }`, with `richArt` from `@sagegames/art`. Without it they keep the classic look. Every colour, finish and part can be changed. See [Rich graphics](DESIGN_GUIDE.md#11-rich-graphics) and the names for [each game](GRAPHICS_REFERENCE.md). |
| `playerKey` | `string` | Who is playing on this device (your user id), so each player's animations choice is kept apart in `pendingStore`. |
| `lazyGames` | `Record<string, () => Promise<GamePlugin>>` | Games whose code loads when a player opens them, e.g. `{ game_draughts_001: () => import('@sagegames/react/plugins/draughts').then((m) => m.default) }`. |
| `components` | `Partial<SlotComponents>` | Replace `Button`, `IntroCard`, `ResultHero`, `LeaderboardRow`, `Countdown`, `WordDefinition`. |
| `slotStyles` | `SlotStyles` | Extra styles for named parts. |
| `pendingStore` | `PendingStore` | AsyncStorage / localStorage, keeps unsent results across restarts. |
| `fetch` | `typeof fetch` | Custom fetch (tests, proxies). |
| `onWordDefinition` | `(info: { gameId, word }) => void` | Called when a player opens a Word Search definition (analytics). |

## Components

| Component | Props |
| --- | --- |
| `GameLauncher` | `getSession` or `session`, `onComplete`, `onError`, `onEvent`, `onCrash`, `onClose`, `autoStart`, `showLeaderboard`, `showCountdown`, `gameOptions` (level picker on by default; `true` adds every choice, `false` hides them), `practiceMode`, `share` (`{ url?(challenge), text? }`: "Challenge a friend" on the result screen; it shows by itself once the app's challenge link address is set in the portal, and `url` builds your own link instead of the short link `challenge.shareUrl`), `howToPlay` (default `true`), `hideChrome`, `reviewBeforeResult`, `renderHeader`, `renderIntro`, `renderReview`, `renderResult`, `renderSubmitting`, `renderError`, `style` (and `className` on the web) |
| `TurnGame` | Play a friend: `seat` or `getSeat`, or `watchToken` to watch; `onFinished`, `onRematch(seat)`, `onCrash`, `onClose`, `closeButton` (`false` hides the Close button shown during the game), `style`. See [Play a friend](BATTLES.md#play-a-friend) |
| `TournamentBracket` | A tournament for players to follow: the knockout bracket or the league table, standings and the player's game. `seat`, `load` or `tournament`, `you`, `refreshMs`, `onPlay(game)`, `onOpenGame(game)`, `onClose`, `style`. See [Bracket screen](BATTLES.md#bracket-screen) |
| `HowToPlay` | A two-player game's guide beside a practice board: `plugin`, `config`, `onDone` |
| `AnimationToggle` | The player's animations switch, as on the intro card and pause screen |
| `MatchLauncher` | `seat` or `getSeat`, `onFinished`, `onCrash`, `onClose`, `reviewBeforeResult`, `renderReview`, `style` |
| `ReviewView` | The review screen on its own: `board`, `score`, `elapsedMs`, `reason`, `game` (`{ gameId, state }`, so the heading can say who won), `stat`, `status`, `verifying`, `onContinue`, `render` |
| `WordDefinitionPopup` | The default Word Search definition popup (`WordDefinitionSlotProps`) |
| `GameCatalog` | `onSelectGame`, `category` |
| `GamePreview` | `plugin`, `seed`, `config`: plays locally, not verified (demos, tutorials) |
| `LeaderboardList` | `session`, or `board` / `loadBoard` for a board [outside a game](#a-leaderboard-outside-a-game-27); `periods`, `period`, `you`, `refreshKey`. Also `highlightUserRank` (React Native) or `highlightRank` (web), only needed with a server older than 2.6.1. It shows the top 10, marks the player's row and adds it below when they are further down; `unrankedReason` (from the result) says why this player's score isn't there |
| `ResultView` | Result screen on its own: `result`, `title`, `gameId`, `session`, `showLeaderboard`, `onPlayAgain`, `onClose`, and `outcome` and `headline` (2.7.2) to say how the game went. Confetti only falls when `outcome` is `'win'` |

`GameLauncher` calls `onComplete` once, with the server's result: `sessionId`, `gameId`, `status` (`verified`/`rejected`), `valid`, `score`, `durationMs`, `rank`, `result`, `flags`.

### A leaderboard outside a game (2.7)

A session only exists while someone plays. To show a board on a profile, a home screen or in a chat, let your backend fetch `GET /v2/leaderboards/:gameId` with its API key and pass it on. With `loadBoard`, the list shows tabs for today, this week and all time, and asks for each one when the player opens it:

```tsx
<LeaderboardList
  loadBoard={(period) => fetch(`/api/leaderboard/game_ayo_001?period=${period}`).then((r) => {
    if (!r.ok) throw new Error('No leaderboard');
    return r.json();
  })}
  you={me.id}
/>
```

- `board`: a board you already have. Alone, it is drawn as it is, with no tabs; with `loadBoard`, it is shown first while a fresh one loads.
- `periods`: the tabs and their order, for example `['this_month', 'all_time']`. `[]` hides them.
- `period`: the tab to start on. All time unless you say otherwise.
- `you`: the player's own `externalUserId`, to mark their row. To show it when they are outside the page too, add `?externalUserId=` to the request on your backend.
- `refreshKey`: change it to fetch again.

If `loadBoard` throws or rejects, the player sees that the board couldn't be loaded, with Try again. Never call the SageGames API with your key from the app itself.

### Names and pictures (2.7)

Leaderboards, lobbies, standings, brackets and Play a friend show each player's `avatarUrl` when [your backend sent one](DEVELOPER_GUIDE.md#names-and-pictures), and their initials when it didn't or the picture can't load. A player with no name is "Player" (the `player` label), never their id. In your own `LeaderboardRow`, use `entry.avatarUrl` or `ui.Avatar` with `name` and `url`.

### If a game crashes (2.6.1)

`GameLauncher`, `MatchLauncher` and `TurnGame` catch a crash in the game and show a short message with **Try again** and, when you pass `onClose`, **Close**. Your own screen around them keeps working. Try again draws the game where the player left it; if it crashes again straight away, it starts over (a solo game asks `getSession` for a new session; a battle or friend game reconnects to the same match).

`onCrash({ gameId, error })` tells you about it, for your error reporting. `gameId` is null if the game hadn't loaded yet. Components you place yourself (`GameView`, `GamePreview`, `LeaderboardList`) aren't wrapped.

```tsx
<GameLauncher getSession={getSession} onClose={close} onCrash={({ gameId, error }) => reportError(error, { gameId })} />
```

### Review before the result (2.3)

When a game ends (completed, time up or quit) the finished board stays on screen, read-only, with the score, the time, one key stat and a **Continue** button. Verification starts at once in the background, exactly as before, and its status shows next to the button ("Checking your score…", "Connection trouble, retrying…"). Continue shows the result, or "Checking your score…" first if verification is still running. In a battle, Continue leads to the waiting screen or the standings.

`onComplete` is not delayed by the review: it fires as soon as the server answers. The review never changes the submitted moves or the end time.

`reviewBeforeResult={false}` turns it off (2.2 behaviour). `renderReview` wraps or replaces it:

```tsx
<GameLauncher
  getSession={getSession}
  renderReview={({ score, verifying, continue: next }, review) => (
    <>
      <MyShareBar score={score} />
      {review}
    </>
  )}
/>
```

`renderReview` receives `{ board, score, elapsedMs, reason: 'completed' | 'quit' | 'timeout', outcome, verifying, continue }` and the default element.

**Won, lost or drawn (2.7.2).** The review and the result say how the game went, and confetti only falls when the player wins. `outcome` is `'win'`, `'loss'`, `'draw'` or `null`. It's `null` for a game stopped early, and for Quiz and Word Rush, which only have a score. `gameOutcome(gameId, state)` and `outcomeTitle(gameId, state, labels)` give the same answers for your own screens.

| | Against someone | Puzzles and solo games |
| --- | --- | --- |
| Won | "You won!" (`turnYouWon`) | "You did it!" (`reviewWon`) |
| Lost | "Computer won" (`turnYouLost`), or "You lost this one" (`youLost`) in Hearts, Spades and Property Trade | "Not this time" (`reviewLost`) |
| Drawn | "It's a draw" (`turnDraw`) | |
| Only a score | | "Finished!" (`reviewFinished`) |

In a battle the review always says "Finished!", with `outcome` `null`: the standings say who won.

### Moves played step by step (2.5)

In the board and card games (Ayo, Tsoro, Draughts, Dara, Morabaraba, Tsoro Yematatu, Fanorona and Naija Whot), your move and the computer's reply are played back one step at a time: seeds are sown pit by pit, pieces slide from square to square, each piece taken fades before it goes, and in Whot each player's card or draw lands in turn. While a move plays, the board takes no taps and the status reads "Computer is moving…" (`labels.computerMoving`). When the last move ends the game, `GameLauncher` keeps the board up until that move has played, plus a short pause, before the review or the result.

With animations off (the player's switch, `reduceMotion`, or the device's reduce-motion setting) moves show at once, as before. The game rules, the moves sent and the scores are unchanged; playback only changes what is drawn.

For your own game views: `usePlayback(state, frames, reduced)` returns `{ state, busy, by, slide, doomed, key }`. Draw `state`, ignore taps while `busy`, slide the piece at `slide.to` in from `slide.from`, and dim the `doomed` squares. The frame builders are `ayoFrames`, `tsoroFrames`, `draughtsFrames`, `daraFrames`, `morabarabaFrames`, `tsoroYematatuFrames`, `fanoronaFrames` and `whotFrames`; each returns `null` when it can't replay a change, and the view then shows the new state at once. A custom launcher can wait for the last move with `createPlaybackTracker()`, `PlaybackTrackerContext` and `useFinishHold(phase, runtime, tracker, reduced)`. The `useLand` hook (web) and `Land` (React Native) take a `slide` option for the sliding piece.

## Hooks

| Hook | Returns |
| --- | --- |
| `useSage()` | `{ theme, labels, plugins, client, feedback, … }` |
| `useLauncher(options)` | The launcher's state machine, for a fully custom launcher UI. Also returns `view` (the phase, or `'review'`) and `review { reason, verifying, continue }` |
| `useTurnGame({ seat \| getSeat \| watchToken, onFinished })` | Play a friend: `{ state, plugin, me, opponent, … }` with moves, resign, rematch and reactions, for your own screen |
| `useTournament({ seat \| load \| tournament, you, refreshMs })` | `{ tournament, you, loading, error, refresh }`; draw it with `knockoutBracket` or `leagueRounds` |
| `useMatch({ seat \| getSeat })` | `{ state, me, plugin, view, review, secondsToStart, ready, forfeit, retry }` |
| `useLeaderboard(session, { scope, limit })` | `{ board, loading, error, reload }`; call `reload()` to ask again after an error |
| `useGames({ category })` | The catalog |
| `useLocalGame(rules, seed, config)` | A local runtime and its snapshot |
| `useRuntimeSnapshot(runtime)` | Live state of a runtime |
| `useRuntimeDispatch(runtime)` | A stable `dispatch` for a game view, so memoised board cells don't redraw on every clock tick |
| `useGameEvents(state, detector)` | `{ events, seq }`: matches, misses, words found, rows completed… (also plays feedback) |
| `useFeedback()` | `(kind) => void` through the provider's adapter |
| `useMotionSettings(osReduced)` | `{ reduced, celebrations, ms, spring }` |
| `useSlot(name)`, `useSlotStyle(name)` | The host's slot component / style |
| Game controllers | `useQuiz`, `useMemoryBoard`, `useSudoku`, `useWordSearch`, `useWordRush` |

Event detectors for `useGameEvents`: `quizEvents`, `memoryEvents`, `sudokuEvents`, `wordSearchEvents`, `wordRushEvents`.

`useWordSearch(state, dispatch, { readOnly })` also returns `definition` (the open one, or `null`), `showDefinition(index)`, `closeDefinition()`, `canDefine(index)` and `hasDefinitions`. The pure pieces behind the review and the tap rule are exported too: `reviewReducer`, `launcherView`, `reviewStat`, `reviewTitle`, `selectionStep`, `definedWordAt`.

## Theme

| Export | |
| --- | --- |
| `arcadeTheme`, `darkNavyTheme`, `lightTheme`, `minimalTheme`, `presets` | Presets |
| `createTheme(options)` | A full theme from a brand colour (WCAG AA) |
| `mergeTheme(theme, overrides)` | Deep merge; derived tokens follow their colours |
| `resolveTheme(partial, fallback)` | Fill the missing tokens of a partial theme |
| `gameAccent(theme, gameId)`, `gameGlyph(gameId)` | A game's accent colour and emoji |
| `contrast`, `mix`, `alpha`, `ensureContrast`, `readableOn` | Colour helpers for hex, `rgb()` and `rgba()`; they never throw |
| `parseColor(value)`, `isColor(value)` | Read a colour as `{ r, g, b, a }` (null if it can't be read), or check it can be |

See the [design guide](DESIGN_GUIDE.md) for every token.

## Feedback

| Export | |
| --- | --- |
| `FeedbackAdapter` | `{ haptic?(kind), sound?(kind) }` |
| `expoHapticsFeedback(Haptics)` | Adapter for `expo-haptics` |
| `webVibrationFeedback()` | Adapter for the browser vibration API |
| `webSoundFeedback({ volume, enabled, boardSounds })` | Short tones made with Web Audio, no files to load. Off unless you pass it; `enabled()` is read on every sound, so a mute switch works at once. `boardSounds: true` adds the board game sounds |
| `soundPackFeedback({ sounds, createPlayer, volume })` | Plays your own sound files. On React Native, `@sagegames/react-native/sounds` has a WAV for each board sound, made by a script, so there is nothing to license |
| `combineFeedback(...adapters)` | Use several adapters together, e.g. `combineFeedback(webVibrationFeedback(), webSoundFeedback())` |

Kinds: `tap`, `success`, `warning`, `error`, `celebrate`. Board games also name their moments: `sow`, `move`, `capture`, `crown`, `card`, `deal`.

On React Native, play sounds from your own adapter's `sound(kind)` with any audio library (for example `expo-audio`), and pass it with `combineFeedback(expoHapticsFeedback(Haptics), yourSoundAdapter)`. Browsers only start audio after the player's first tap, so the very first web sound may be skipped.

## UI building blocks (`ui`)

For custom game views and slots: `ui.Button`, `ui.IconButton`, `ui.Surface`, `ui.Card`, `ui.Chip`, `ui.Badge`, `ui.Avatar`, `ui.Icon`, `ui.Stat`, `ui.ProgressBar`, `ui.Loading`, `ui.Heading`, `ui.Body`, motion (`ui.Pop`, `ui.Shake`, `ui.Pulse`, `ui.FadeSlide`, `ui.CountUp`, `ui.FloatUp`, `ui.Confetti`, `ui.useMotion`, `ui.usePressScale`), and style helpers (`ui.gradientStyle`/`ui.shadowStyle`/`ui.typeStyle` on React Native, `ui.gradientCss`/`ui.shadowCss`/`ui.typeStyle` on the web).

## Game plugins

`allGames`, `quizMaster`, `memoryMatch`, `sudoku`, `wordSearch`, `wordRush`, `ayo`, `draughts`, `whot`, `tsoroYematatu`, `dara`, `morabaraba`, `tsoro`, `fanorona`. A plugin is `{ rules, title, instructions, View, input?, prepare?, options? }`; `options` lists the choices `GameLauncher` shows on the intro card when given `gameOptions`; replace `View` to draw a game your own way (see the design guide). `input: 'drag'` tells the React Native launchers to lock scrolling during play so a drag across the board doesn't move the screen; tap games leave scrolling on, so a short screen can still reach the buttons. `prepare()` runs once, while the intro or a battle's lobby is showing, for heavy set-up such as Word Rush's dictionary.

### Rule switches

A game's house rules are `options` with `kind: 'switch'` and the values `true` and `false`, the usual position first. The intro card shows the level and every switch by default (`gameOptions: true` adds the other choices, `false` hides them all). Flipping a switch starts a new session with that config, so the rules are fixed once play starts; the server checks each switch like any other choice, and the portal's Player choices page can lock one on or off for your app.

| Game | Switches (usual position) |
| --- | --- |
| Naija Whot | `holdOn`, `pickTwo`, `pickThree`, `suspension`, `generalMarket` (on: a card switched off plays as an ordinary card), `stackPicks` (on) |
| Draughts | `mustCapture`, `flyingKings` (on) |
| Ayo | `mustFeed`, `skipStart`, `chainCapture` (on) |
| Morabaraba | `flying`, `millsSafe` (on) |
| Fanorona | `mustCapture`, `captureRuns`, `firstTurnSingle` (on) |
| Dara | `placeRows` (off), `rowsOfFour` (on) |
| Tsoro | `relay`, `singlesLast` (on) |
| Tsoro Yematatu | `jumping` (on) |

| Export | What it does |
| --- | --- |
| `ruleSwitch(key, label, on?)` | Declare a switch in a game's rules (`@sagegames/engine`) |
| `isRuleSwitch(option)`, `isSwitchOption(option)` | True for a switch |
| `readBool(config, key, fallback)` | Read a switch in `parseConfig`; anything but `true` or `false` is refused |
| `changedRules(plugin, config)` | The switches a game was set up with away from their usual position, for showing the rules of a game someone else set up |

`guideFor` adds a note for each switch away from its usual position. A game state saved before the switches existed reads every switch as its usual position.

### Every screen size and keyboard

The built-in boards fit both the width and the height of the space they're given, so the controls stay on screen on phones in landscape and short split screens. On wide, short screens Sudoku, Word Search and Word Rush put their controls beside the board. On the web, the games also take a keyboard:

- **Quiz:** `1`–`4` or `A`–`D` answer.
- **Sudoku:** arrows move, digits enter, Backspace erases, `N` toggles notes.
- **Word Search:** arrows move a cursor, Enter or Space picks the first and last letter, Escape cancels.
- **Word Rush:** type a word along touching tiles, Backspace removes a letter, Enter submits, Escape clears.
- **Ayo:** `1`–`6` sow that pit, or arrows and Enter.
- **Draughts, Tsoro Yematatu, Dara, Morabaraba:** arrows move between squares or points, Enter picks and places, Escape cancels.
- **Fanorona:** as above, and `S` stops a capture run.
- **Tsoro:** arrows move between your holes, Enter sows.
- **Naija Whot:** arrows choose a card, Enter plays it, `M` goes to market, `1`–`5` call a shape.

Keys are ignored while the player types in a field or a dialog is open. A tap on a new quiz question within 350ms of it appearing is ignored, so a double tap can't answer the next question by accident.

## Labels

Every user-facing string is in `defaultLabels`. Override any of them with the provider's `labels` prop.

Labels with a count can hold plural forms, picked by `labels.locale`: `'{n, plural, one {# piece} other {# pieces}}'`. `labels.guides` rewords the How to play guides per game.

**Plural forms on phones (2.7.1).** Browsers pick the form with `Intl.PluralRules`. Hermes, the engine React Native uses on iPhone and Android, doesn't have it, so there the SDK uses rules of its own:

| `labels.locale` | On phones |
| --- | --- |
| English and the 18 language packs below | The right form, the same as in a browser |
| Any other language | Always the `other` form, so write `other` to read well for every count. Exact forms such as `=0 {…}` and `=1 {…}` still work |

For the full rules in another language, add an `Intl.PluralRules` polyfill to your app, for example [`@formatjs/intl-pluralrules`](https://formatjs.github.io/docs/polyfills/intl-pluralrules) with that language's data. The SDK uses it as soon as it's there.

### Languages

The SDK ships 18 African language packs: French (`fr`), Portuguese (`pt`), Arabic (`ar`), Swahili (`sw`), Hausa (`ha`), Yoruba (`yo`), Igbo (`ig`), Nigerian Pidgin (`pcm`), Amharic (`am`), Somali (`so`), Oromo (`om`), Kinyarwanda (`rw`), Zulu (`zu`), Xhosa (`xh`), Shona (`sn`), Akan (`ak`), Wolof (`wo`) and Lingala (`ln`).

```tsx
import { availableLanguages, labelsFor } from '@sagegames/react';

availableLanguages();                    // packs a native speaker has checked
availableLanguages({ preview: true });   // every pack, with reviewed true or false
<SageGameProvider labels={labelsFor('yo', { preview: true })} … />
```

- Each pack is hidden until a native speaker has checked it: `labelsFor` returns an unreviewed pack only with `{ preview: true }`, and `{}` otherwise. Packs translate the core labels; anything a pack doesn't cover, such as the How to play steps, stays in English. `missingLabels(locale, defaultLabels)` lists what is left.
- Arabic lays the screens out right to left, while the game boards stay left to right.
- The built-in font stack covers Arabic script and Ge'ez (Amharic). With your own theme font, the script fonts are added after it; `scriptFontsFor(locale)` names them.
