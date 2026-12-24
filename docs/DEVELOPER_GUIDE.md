# SageGames developer guide (SDK 2.3)

This guide covers adding SageGames to a React Native / Expo or React web app. You get five playable games — Quiz Master, Memory Match, Sudoku Arena, Word Search and Word Rush — with scores the server verifies, leaderboards, webhooks and [online battles](BATTLES.md) between two or more players.

New here? The [quickstart](QUICKSTART.md) gets a verified game running in about 10 minutes.

Every page of these docs is also published as plain Markdown, with no sign-in, for you and your tools (coding assistants, search): `https://<api-host>/portal/docs/llms.txt` lists them, and `https://<api-host>/portal/docs/<page>.md` serves each one (for example `sdk.md`).

## How it fits together

```text
 Your app                     Your backend                    SageGames API
 ─────────                    ────────────                    ─────────────
 GameLauncher ── getSession ─▶ POST /your/games/session ──────▶ POST /v2/sessions  (API key)
      │                        ◀── { sessionId, sessionToken } ◀──┘
      │
      ├── GET  /v2/sessions/:id/play      (session token) → seed + config
      ├── POST /v2/sessions/:id/start
      │      … the player plays locally; every move is recorded …
      └── POST /v2/sessions/:id/complete  { log } → server replays the moves → verified score
                                                        │
 Your backend ◀── webhook: session.completed (signed) ──┘
```

- The **API key** stays on your backend. Your app only ever holds a **session token**, which covers one game and lasts one hour.
- The app **never reports a score**. It sends the list of moves, and the server replays them with the same game code to compute the score. See [ARCHITECTURE.md](ARCHITECTURE.md).

## 1. Get an API key

Sign up at `https://<api-host>/portal/`, create an app, choose its games and create a key. See [KEYS_SETUP.md](KEYS_SETUP.md) for key handling and rotation.

## 2. Add a session endpoint to your backend

```ts
app.post('/api/games/session', requireUser, async (req, res) => {
  const r = await fetch(`${process.env.SAGEGAMES_API_URL}/v2/sessions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.SAGEGAMES_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      gameId: req.body.gameId,
      externalUserId: req.user.id,      // your user id
      displayName: req.user.name,       // shown on leaderboards
      contextId: req.body.contextId,    // optional: "group:42", "dm:7"… one leaderboard per context
      config: {},                       // optional per-game settings (see "Game configuration")
    }),
  });
  const body = await r.json();
  if (!r.ok) return res.status(502).json({ error: 'Could not start the game' });
  res.json({ sessionId: body.sessionId, sessionToken: body.sessionToken });
});
```

A complete runnable version, including webhook verification, is in [examples/host-backend/server.ts](../examples/host-backend/server.ts).

## 3a. React Native / Expo

```bash
npm install @sagegames/react-native
```

No native modules and no Expo config plugin are needed. It works with React Native 0.72+ and React 18/19.

```tsx
import AsyncStorage from '@react-native-async-storage/async-storage';
import { allGames, darkNavyTheme, GameLauncher, SageGameProvider } from '@sagegames/react-native';

export function Root() {
  return (
    <SageGameProvider games={allGames} baseUrl="https://sagegames.sageanalytix.cloud" theme={darkNavyTheme} pendingStore={AsyncStorage}>
      <Navigation />
    </SageGameProvider>
  );
}

export function PlayScreen({ gameId, onDone }: { gameId: string; onDone: () => void }) {
  return (
    <GameLauncher
      getSession={() => api.post('/api/games/session', { gameId }).then((r) => r.data)}
      onComplete={(result) => console.log('verified', result.score, result.rank)}
      onClose={onDone}
    />
  );
}
```

## 3b. React (web)

```bash
npm install @sagegames/react
```

```tsx
import { allGames, GameLauncher, lightTheme, SageGameProvider } from '@sagegames/react';

<SageGameProvider games={allGames} baseUrl="https://sagegames.sageanalytix.cloud" theme={lightTheme} pendingStore={window.localStorage}>
  <GameLauncher getSession={() => startSession('game_sudoku_001')} onClose={close} />
</SageGameProvider>
```

### Letting players pick the level or rules

Games with choices (the level in the African games, Ayo or Oware rules, the Draughts rule set, the number of Whot players) list them as the plugin's `options`. The intro card always offers easy, medium and hard for games against the computer; pass `gameOptions` to `GameLauncher` to show the other choices too, or `gameOptions={false}` to hide them all. A pick asks your `getSession` for a new session with `{ config }`; send that `config` to `POST /v2/sessions`. Play again keeps the pick.

```tsx
<GameLauncher
  gameOptions
  getSession={(request) => api.post('/api/games/session', { gameId, config: request?.config }).then((r) => r.data)}
/>
```

Your backend decides what to allow: it can pass the config through, check it, or ignore it. The server checks every pick against the game's rules and the choices you allow in the portal's **Games** tab, and rejects anything else with `400 invalid_config`.

The web views use the DOM, not react-native-web. Grids use CSS grid, drags use pointer events, and Sudoku can be played with the keyboard (arrow keys, digits, Backspace, and N for notes).

## Components and hooks

The same API is exported by `@sagegames/react-native` and `@sagegames/react`.

| Export | What it does |
| --- | --- |
| `SageGameProvider` | Required at the root. Props: `games` (usually `allGames`), `lazyGames`, `baseUrl`, `theme`, `themeOverrides`, `labels`, `pendingStore`, `playerKey`, `reduceMotion`, `graphics` ([rich graphics](DESIGN_GUIDE.md#11-rich-graphics)), `fetch`, `onWordDefinition`. |
| `GameLauncher` | The whole flow: intro → game → review of the finished board → verified result + leaderboard, with pause, quit, retries and "Play again". Props: `getSession` (preferred) or `session`, `onComplete`, `onError`, `onEvent`, `onCrash`, `onClose`, `autoStart`, `showLeaderboard`, `reviewBeforeResult`, `gameOptions`, `practiceMode`, `share`, `howToPlay`, `renderHeader`, `renderReview`, `hideChrome`. |
| `TurnGame` / `useTurnGame` | Play a friend: two people on one board. See [Play a friend](BATTLES.md#play-a-friend). |
| `HowToPlay` | A two-player game's guide beside a practice board (also on the launcher's intro card). |
| `GameCatalog` | List of games the app can play. `onSelectGame(game)`. |
| `GamePreview` | Plays a game locally with no session, for demos and tutorials. Scores aren't submitted. |
| `LeaderboardList` / `useLeaderboard(session, { scope })` | Leaderboard for a session's context (`scope: 'context'`, the default) or the whole app (`'game'`). `LeaderboardList` also shows boards [outside a game](SDK_REFERENCE.md#a-leaderboard-outside-a-game-27). |
| `useLauncher(options)` | Build your own launcher UI on top of the same flow. |
| `useGames()` | Catalog data. |
| `allGames`, `quizMaster`, `memoryMatch`, `sudoku`, `wordSearch`, `wordRush` | Game plugins (rules + view). Pass a subset to `games` to offer fewer games. |

`GameLauncher` calls `onComplete` **once**, with the server's result:

```ts
{
  sessionId, gameId,
  status: 'verified' | 'rejected',
  valid: boolean,          // counts on leaderboards
  score, durationMs, rank, // rank within the session's context
  result,                  // game-specific stats (e.g. { wordsFound, totalWords })
  flags,                   // plausibility flags, if any
}
```

`onEvent` also reports `loaded`, `started`, `paused`, `resumed`, `ended`, `completed` and `error` for analytics.

### Reliability

- A crash inside a game is caught: the player gets Try again and Close, and your screen stays. Pass [`onCrash`](SDK_REFERENCE.md#if-a-game-crashes-261) to hear about it.
- **Network drops at the end of a game.** The result is retried with backoff. With a `pendingStore` (AsyncStorage or localStorage), an unsent result survives the app closing and is submitted when the provider next mounts.
- **App backgrounded or tab hidden.** Games that allow pausing (Memory, Sudoku, Word Search) pause. Timed games (Quiz, Word Rush) keep running, and if time runs out while away, the game ends normally and the result still verifies.
- **App backgrounded during the review.** The result is already being submitted (or saved to the `pendingStore`), so leaving the app on the review screen loses nothing.
- **Outdated app.** If the server has newer game rules than the SDK, the launcher shows "Please update the app" instead of a broken game.

## Design, theming and labels

The default look is the **arcade** theme. Pick a preset, or build a theme from your brand colour, and override anything:

```tsx
import { createTheme, expoHapticsFeedback } from '@sagegames/react-native';
import * as Haptics from 'expo-haptics';

const theme = createTheme({ brand: '#BA8109', mode: 'dark', font: { regular: 'Montserrat-Regular', medium: 'Montserrat-SemiBold', bold: 'Montserrat-Bold' } });
const feedback = expoHapticsFeedback(Haptics);

<SageGameProvider games={allGames} theme={theme} feedback={feedback} labels={{ play: 'Start' }} />
```

- **Presets:** `arcadeTheme` (default), `darkNavyTheme`, `lightTheme`, `minimalTheme`.
- **`createTheme({ brand })`** builds a complete theme with WCAG AA contrast guaranteed.
- **Tokens** (colours, gradients, shadows, radii, type, motion, density) can all be overridden with `themeOverrides`.
- **Parts** can be restyled (`slotStyles`) or replaced (`components`: Button, IntroCard, ResultHero, LeaderboardRow, Countdown), and whole screens wrapped with `renderIntro`, `renderResult`, `renderSubmitting` and `renderError`.
- **Motion** respects the OS "reduce motion" setting; **haptics and sounds** come from a `feedback` adapter.
- **Custom game views** are built on the same headless hooks and the exported `ui` building blocks.

The full reference is the [design guide](DESIGN_GUIDE.md), and the portal's **Design** tab previews any theme live. Keep themes, overrides and labels outside render, or memoise them.

## Game configuration

Send `config` when creating a session, or set per-app defaults on the platform. The server validates it and answers `400 invalid_config` with the offending field.

| Game (`gameId`) | Config |
| --- | --- |
| Quiz Master (`game_quiz_001`) | `questionCount` (1–50, default 10), `timePerQuestionSec` (5–120, default 20), `difficulty` (`easy`/`medium`/`hard`/`mixed`), `categories` (`general`, `science`, `geography`, `history`, `technology`, `sports`, `travel`, `maths`, `culture`), `questions` (your own, see below), `includeDefaultQuestions`, `bankId` |
| Memory Match (`game_memory_001`) | `pairCount` (2–12, default 6) |
| Sudoku Arena (`game_sudoku_001`) | `variant` (`4x4`, `4x4_irregular`, `5x5_irregular`, `6x6`, `6x6_irregular`, `7x7_irregular`, `8x8`, `8x8_irregular`, `9x9`), `difficulty`, `timeLimitSeconds` (0 = none) |
| Word Search (`game_word_search_001`) | `words: [{ token, display?, definition? }]` (up to 30), `wordSelectionMode` (`custom_only`/`default_only`/`combine`), `categoryName`, `gridSize` (6–15; grows to fit the longest word), `difficulty` (hard adds backwards and diagonal words) |
| Word Rush (`game_word_001`) | `size` (4 or 5), `durationSeconds` (30–300, default 90) |

**Custom quiz questions.** Send them inline:

```json
{ "questions": [{ "question": "What does BRP stand for?", "answer": "Biometric Residence Permit", "wrong": ["British Rail Pass", "Border Return Paper"] }] }
```

Or store a bank once and refer to it by id. The easiest way is the portal's **Quiz banks** tab, where you can type questions in or paste them straight from a spreadsheet (columns: Question, Correct answer, Wrong 1, Wrong 2, Wrong 3). Your backend can do the same through the API:

```bash
curl -X PUT $API/v2/quiz-banks/relocation -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"name":"Relocation","questions":[…]}'
# then create sessions with  "config": { "bankId": "relocation" }
```

## Server API for your backend (API key)

| Endpoint | Purpose |
| --- | --- |
| `POST /v2/sessions` | Start a game (see above). |
| `GET /v2/sessions/:id` | Session status, metadata and verified result. |
| `GET /v2/results?externalUserId=&gameId=&contextId=&since=&limit=` | Recent results, for rewards and history. |
| `GET /v2/leaderboards/:gameId?contextId=&period=&limit=&offset=&externalUserId=` | Best verified score per player, with their latest `displayName` and `avatarUrl`. With `externalUserId`, that player's own row comes back as `you`, even outside the page. `period`: `all_time`, `today`, `this_week` and `this_month` (in the app's time zone, set in the portal), or the rolling `daily`, `weekly` and `monthly`. |
| `GET /v2/users/:externalUserId/stats` | Totals and per-game stats. |
| `GET /v2/users/:externalUserId/progress` | Streak, XP level, personal bests and badges. |
| `GET /v2/challenges/daily/:gameId`, `GET /v2/challenges/:challengeId/leaderboard` | Today's daily challenge and a challenge's board. |
| `/v2/matches` (`kind: "turns"`), `/v2/tournaments` | Play a friend and tournaments. See [Play a friend](BATTLES.md#play-a-friend). |
| `PUT/GET/DELETE /v2/quiz-banks/:bankId`, `GET /v2/quiz-banks` | Custom question banks. |
| `GET`, `PATCH /v2/users/:externalUserId` | A player's name and picture. See [Names and pictures](#names-and-pictures). |
| `GET /v2/users/:externalUserId/export`, `DELETE /v2/users/:externalUserId` | Everything held about a player, and deleting it. See [Exporting and deleting a player](#exporting-and-deleting-a-player). |
| `GET /v2/games`, `GET /v2/games/:gameId` | The catalogue (public; with a key, only your app's games and settings). See [The catalogue](#the-catalogue). |

### Names and pictures

Send `displayName` and `avatarUrl` when you create a session, a match or a tournament, and the newest one is used everywhere: leaderboards, lobbies, standings, brackets and Play a friend. When a player changes them in your app, tell the platform:

```ts
await fetch(`${SAGE_URL}/v2/users/${encodeURIComponent(user.id)}`, {
  method: 'PATCH',
  headers: { Authorization: `Bearer ${process.env.SAGEGAMES_API_KEY}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ displayName: 'Ada', avatarUrl: 'https://cdn.myapp.ng/ada.jpg' }),
});
```

A field you leave out stays as it is, and `null` clears it. `avatarUrl` must be an `https` address that other players' devices can load, so don't send one that needs a sign-in or expires. A player with no picture gets their initials, and one with no name is shown as "Player".

### Exporting and deleting a player

`GET /v2/users/:externalUserId/export` returns one JSON file with the player's profile, sessions, results, moves, stats, progress, challenges, matches, tournaments and queued webhooks.

`DELETE /v2/users/:externalUserId` removes all of that. It can't be undone.

- **Shared games stay for the other player.** In matches and tournaments the deleted player's id is replaced by a random `deleted_...` one, with no name or picture. The answer gives you that id as `replacedWith`.
- **Games in progress:** they resign their Play a friend games first, so opponents aren't left waiting. In a league, their remaining games end at the round's deadline.
- **During a battle** the answer is `409` with the code `player_busy`. Try again when it has ended.
- **`contextId` is kept as you sent it.** If you put a user id in it (`dm:ada:ben`), it stays in the other player's match. Use an id of your own chat instead.
- A test key only touches test data, and a live key only live data. Webhooks already delivered to your server are yours to delete.

If you create a session for the same id later, they start again as a new player.

### The catalogue

Each game in `GET /v2/games` says what it can do, so your app can build its own menus:

| Field | |
| --- | --- |
| `friendPlay` | Two people can play it on one board (Play a friend, tournaments). |
| `battles` | It can be raced in an online battle. |
| `soloRanking` | `yes`, `casual` or `no`: whether solo scores reach leaderboards. With your key it follows your casual scores setting. |
| `options` | The levels, rules and switches players can choose. With your key, only what your app allows. |
| `minSdkVersion` | The oldest SDK that has the game. Hide games newer than the SDK in your app. |

### Daily challenges, practice and progress

- **Daily challenge:** create the session with `{ gameId, externalUserId, challenge: 'daily' }`. Everyone gets the same game until midnight in the app's time zone, and the board keeps each player's first finished attempt.
- **Beat my score:** set your app's **Challenge a friend links** address in the portal (Settings), e.g. `https://myapp.ng/play?challenge={challengeId}`, and `GameLauncher` adds "Challenge a friend" to the result screen by itself. Players share a short link on this server (`/c/<challengeId>`) that shows a preview card in chat apps, then opens your address with the challenge id filled in (or added as `?challenge=` when the address has no `{challengeId}`). When a friend opens it, create their session with `{ challengeId }`. To build the link yourself instead, pass ``share={{ url: (c) => `https://myapp.ng/play?challenge=${c.challengeId}` }}``. Challenges last 14 days.
- **Practice:** `practiceMode` adds a switch to the intro card. Switching it on calls `getSession({ practice: true })`; create that session with `ranked: false`. Practice games are checked but never ranked and earn no progress.
- **Progress:** every ranked game updates the player's streak, XP and badges. The result screen shows them, and `session.completed` carries them as `progress`.

### Which scores reach a leaderboard

Every score is checked by replaying the moves. A result counts on its game's board when it has `ranked: true`; otherwise `unrankedReason` says why. Both come with `/play` (before the game), `/complete`, `GET /v2/sessions/:id` and `session.completed`, and the result screen tells the player.

| `unrankedReason` | Why |
| --- | --- |
| `practice` | The session was created with `ranked: false`. |
| `hidden_information` | A solo game that keeps hidden information on the device, in an app that doesn't show casual scores (below). |
| `challenge` | A daily or "beat my score" game: it counts on that challenge's own board. |
| `flagged` | Accepted, but the timing or play looked implausible. |
| `late` | It arrived too late for its play time to be checked, usually because the phone was offline (below). |
| `rejected` | The moves didn't replay, so the result was not accepted. |
| `test` | Played with a test key. |

**Casual scores.** In 34 games (Hangman, Naija Whot, Solitaire, Crossword and others; `soloRanking` on a board tells you which) a solo game keeps the word, the other hands or the next cards on the player's device. Nobody can make up a score, but someone with a modified app could read what is hidden and play perfectly. These solo results stay off leaderboards by default. To show them, turn on **Show casual scores on leaderboards** in the portal (Settings). They then get a rank and `casual: true`, and the board is marked as casual. If you give out rewards, check `casual` as well as `valid`. Battles and Play a friend games are always ranked, since the server holds the hidden part.

The setting applies to stored results at once, so earlier scores appear when you turn it on and go when you turn it off. One limit: for these 34 games, practice games played before the platform's December 2026 update weren't recorded as practice, so they appear too.

**Late results.** The server only sees when a game started and when its result arrived, so a game finished offline looks the same as one where the player took far longer than they claim. A result is late when the wait is longer than both a minute and the game's own play time, or when it arrives more than 10 minutes after the session expired. It is accepted for 7 days after the session expires, with `valid: false`, `unrankedReason: "late"` and the flag `received_late`. It earns XP and counts toward the streak for the day the game started, but gets no rank, personal best or game badges, and doesn't count in a challenge. If you give out rewards, keep checking `valid`.

Boards return `soloRanking` (`yes`, `casual` or `no`) and `casual`. With `no`, the SDK says that solo scores don't go on the board instead of inviting the player to be first.

Webhooks (`session.completed`, `match.finished`, `tournament.round_started`, `tournament.finished`, and the [ones you turn on](WEBHOOKS.md#events-you-turn-on) such as `match.turn`) are signed with `Sage-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">`. Verify the signature against the raw body. The example backend has a ready-made verifier.

**v1:** `/v1/*` still works for SDK 1.x apps, but its client-reported scores are stored as unverified and never ranked. Move to v2.

## Online battles

Two to sixteen players race the same puzzle live, and the server applies every move. Two people can also play one board game against each other (Play a friend), live or a move at a time, and in knockout or league tournaments. See the [battles guide](BATTLES.md).

## Local development

```bash
pnpm install
pnpm run build            # all packages, the API and the portal
pnpm test                 # engine, games, API (on PGlite) and SDK↔API tests — offline
pnpm run playground       # http://localhost:5199 — the real game screens in a browser
pnpm run test:ui          # with the playground running: plays every game with clicks/drags/taps
```

Playground URLs:

- `?view=memory|quiz|sudoku|wordsearch|wordrush` shows one game.
- `?view=launcher&game=game_memory_001` runs the full launcher against a mock server that replays moves with the real engine.
- `?view=battle` shows every player of a real battle side by side. It needs the dev battle server (`pnpm run battle-server`: the real API on in-memory Postgres). Add `&game=<gameId>` and `&players=3` to change the game or the number of players. `pnpm run test:battle` plays a two-player battle with clicks.
- Add `&sdk=web` for the web SDK and `&theme=light` for the light theme.

The React Native views run in the playground through react-native-web, so you can check a layout change without a phone.

## Upgrading from 1.x

- Replace `<Game>` and the old `<GameLauncher sessionToken>` with `<GameLauncher getSession={…}>`.
- Pass `games={allGames}` to the provider. The game packages are bundled, so you no longer install them separately.
- Stop sending a host secret from the app. Create sessions on your backend.
- The old hooks `useGameSession`, `useGameState` and `useGameResult` and the old `GameModule` contract are gone.
