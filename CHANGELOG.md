# Changelog

All public packages share one version. Platform (server) releases are listed with them; a platform release that needs no SDK change, like 3.0, leaves the packages' version alone.

## 2.8.1

A fix for React Native. Nothing to migrate.

- **React Native: the "End game?" and pause boxes can be tapped again in every game.** On a phone, the pieces could show over them and take the taps in Chess, Xiangqi, Backgammon, Solitaire, Spider Solitaire, FreeCell and Spades, and in Naija Whot with rich graphics. The board now stays under them. The web version never had this.

## 2.8.0

Rich graphics, for apps that want them. Nothing changes until you turn them on.

- **A design of its own for each of the 57 games.** A carved iroko board for Ayo, blue and white porcelain for Sudoku, a brass-framed picture for Sliding Puzzle, a night river of lanterns for Hangman. Set `graphics={{ level: 'rich', art: richArt }}` on `SageGameProvider`, with `richArt` from the new `@sagegames/art` package. It works on the web and in React Native.
- **New animation to go with them.** In Ayo the seeds are sown from a hand that moves round the board, and captured seeds fly to the store. In Draughts pieces lift as they jump, and taken ones drop into trays. In Whot cards are dealt, drawn and slapped on the pile. In other games pieces are picked up and set down instead of slid, dice tumble and bounce, and cards are thrown on the table. Choose `animation: 'full'`, `'calm'` or `'off'`.
- **Everything can be changed**, for all games or one at a time: the accent, the board's material, every colour and its lit and shaded sides, how strong the shading, grain, shine, shadows and corners are, and which parts show. See [Rich graphics](docs/DESIGN_GUIDE.md#11-rich-graphics), and [every colour and part by game](docs/GRAPHICS_REFERENCE.md).
- **`level: 'auto'`** goes back to the classic look on a device that can't draw the rich one smoothly.
- React Native apps need `react-native-svg` for rich graphics. Without it they stay classic.

## 2.7.2

Clearer words at the end of a game, and confetti only for a win. Nothing to migrate.

- **The end of a game says who won.** It used to say "Finished!" whether the player won, lost or drew. Games against someone now say "You won!", "Computer won" or "It's a draw". Puzzles say "You did it!" or "Not this time". Quiz and Word Rush only have a score, so they still say "Finished!". New labels: `reviewWon`, `reviewLost` and `youLost`.
- **Confetti only falls when the player wins.** It used to fall on every result that counted, losses included. Shooting the moon in Hearts and going rummy in Rummy no longer set it off either.
- **Your own end screens** get `outcome` (`win`, `loss`, `draw` or `null`) in `renderReview` and the `ResultHero` slot. `gameOutcome` and `outcomeTitle` are new exports. See [Review before the result](docs/SDK_REFERENCE.md#review-before-the-result-23).
- **Play a friend uses the friend's name everywhere.** Dominoes, Nine Men's Morris, Word Grid, Ayo and Backgammon still said "Computer" or "Opponent" in places, and so did the screen reader text in Dots and Boxes, Drop Four and Hex.
- **Watching a game:** the board names both players and says who won. Chess, Xiangqi, Chinese Checkers, Hangman and Dominoes used to tell watchers "you" had won or lost.
- **Counts of one read properly:** "1 square to fill", not "1 squares to fill", in 21 games.
- **Number Tiles and Property Trade** no longer say "You has the lightest rack" or "Computer paid You 20".
- **Web: Naija Whot.** The Whot card no longer cuts off the ends of its own name.

If you replace a game's own words with `labels.gameText`, your versions still work. Where a line names the other player, `{cpu}` is now filled in with their name.

## 2.7.1

**Games crashed on phones. If your React Native app is on any version from 2.4.0 to 2.7.0, including 2.6, update.** Players saw "Something went wrong and this game stopped." on both iPhone and Android. The web SDK was not affected.

- **What crashed:** the SDK worded counts ("1 seed", "3 days in a row") with `Intl.PluralRules`, which React Native's engine, Hermes, doesn't have.
  - Ayo, Tsoro, Naija Whot, Dominoes, Crazy Eights, Hearts, Spades, Rummy and Number Tiles stopped on opening or within the first moves.
  - Every other game stopped on its results screen, taking the leaderboard with it, when the result showed the player's streak.
- **The fix:** the SDK now has its own plural rules for English and its 18 language packs, and uses them when the engine has none. On phones, other languages use the `other` form unless your app adds an `Intl.PluralRules` polyfill. Browsers work as before. See [Labels](docs/SDK_REFERENCE.md#labels).
- **Leaving a Play a friend game:** when you pass `onClose`, `TurnGame` now shows Close throughout the game, for players and watchers. Before, it only showed once the game was over. Closing doesn't resign, and the player can come back. If your screen has its own close button, pass `closeButton={false}`.
- **The resign question** now offers "Keep playing" instead of a second "Close" (new label `keepPlaying`; `turnSaved` is the new line beside Close).
- **Waiting for the other player:** the line under the board no longer says "Your turn" while you wait. All 27 two-player games now say whose move it is, for watchers too.
- **Web: ending or pausing Mahjong Solitaire.** The tiles covered the "End game?" and pause messages, so their buttons couldn't be clicked. The message now always sits on top, in every game.
- **Who asked for a rematch:** the `match.created` webhook now has `requestedBy`, the `externalUserId` of the player who asked, so you can write "Ada wants a rematch". It's `null` when a drawn knockout game is played again, because nobody asked. This one is on the server, so it works with any SDK version.

Nothing to migrate. Saved games carry on, and webhook receivers keep working as they are.

## 2.7.0

For chat apps and apps with their own profiles. Additive: apps on older SDKs, saved games and webhook receivers keep working as they are.

- **New webhooks, off until you turn them on** in the portal: `match.turn` (whose move it is, the deadline, and a reminder before time runs out if you want one), `match.created` (rematches, with `rematchOf` and `contextId`), `match.cancelled` (a lobby that ran out) and `match.aborted` (a match cut off by a restart). `session.completed` now has `endedBy`: `completed`, `quit` or `timeout`. See [Events you turn on](docs/WEBHOOKS.md#events-you-turn-on).
- **Lobbies nobody opens** are now closed when they run out. They used to stay in the lobby state until someone connected.
- **Names and pictures:** send `avatarUrl` with `displayName`, or update both with `PATCH /v2/users/:externalUserId`. Pictures show on leaderboards, lobbies, standings, brackets and Play a friend, with initials when there is none. A player with no name is "Player" on all of these, never an id. See [Names and pictures](docs/DEVELOPER_GUIDE.md#names-and-pictures).
- **Export or delete a player:** `GET /v2/users/:externalUserId/export` and `DELETE /v2/users/:externalUserId`. Opponents keep their match history, with the deleted player anonymised. See [Exporting and deleting a player](docs/DEVELOPER_GUIDE.md#exporting-and-deleting-a-player).
- **Leaderboards outside a game:** `LeaderboardList` takes a `board` your backend fetched, or a `loadBoard` function with tabs for today, this week and all time. `GET /v2/leaderboards/:gameId` accepts `externalUserId` and returns that player's row as `you`. New `useBoard`, `playerName` and `pictureOf`, and the `boardToday`, `boardThisWeek`, `boardThisMonth`, `boardAllTime` and `boardPeriod` labels. See [A leaderboard outside a game](docs/SDK_REFERENCE.md#a-leaderboard-outside-a-game-27).
- **The catalogue says more:** each game in `GET /v2/games` has `friendPlay`, `battles`, `soloRanking`, `options` and `minSdkVersion`. See [The catalogue](docs/DEVELOPER_GUIDE.md#the-catalogue).
- **No `baseUrl`:** the SDK warns once in development when `SageGameProvider` has none.
- **Database:** migration `0005_chat_apps` (player profiles, webhook choices and turn deadlines), for Postgres, MySQL and SQLite.

## 2.6.1

- **Colours never crash a game:** theme colours can be hex, `rgb()` or `rgba()`. With `textMuted` or `border` set to `rgba()`, Hangman, Ayo, Guess Five, Code Breaker, Word Ladder, Cryptogram, Math Cage, Fanorona, Mine Field, Nonogram, Morabaraba and Tsoro Yematatu used to crash. See-through colours are now respected: `alpha` multiplies the opacity a colour has, `mix` blends it and `contrast` measures the colour as it looks on the background (`#rrggbbaa` used to lose its opacity). A colour that can't be read is drawn as grey with one warning in development. `createTheme` still refuses a brand or accent colour that isn't hex. New `parseColor` and `isColor`.
- **A crash stays inside the game:** `GameLauncher`, `MatchLauncher` and `TurnGame` catch a crash and show a plain message with Try again and Close, so your own screen and its Back button keep working. Try again redraws the game where it was; if it crashes straight away again, it starts over. New `onCrash({ gameId, error })` on all three for your error reporting, and the `gameCrashed` label.
- **Casual scores on leaderboards:** solo results of the 34 games that keep hidden information on the device (Hangman, Naija Whot, Solitaire, Crossword and others) never reached a leaderboard, yet the result screen said "No scores yet. Be the first!". A new portal setting, **Show casual scores on leaderboards** (off by default), shows them, with a rank and a casual mark. Stored results follow the setting at once. With it off, the player is told that solo scores don't go on the board. See [Which scores reach a leaderboard](docs/DEVELOPER_GUIDE.md#which-scores-reach-a-leaderboard).
- **Why a score isn't ranked:** `/play`, `/complete` and `session.completed` return `ranked`, `casual` and `unrankedReason` (`practice`, `hidden_information`, `flagged`, `late`, `challenge`, `rejected`, `test`); boards return `soloRanking` and `casual`. `ranked` now means "counts on the game's leaderboard", so it is also false for flagged and rejected results (it used to stay true for those).
- **Practice in those 34 games** no longer earns XP, streaks or badges, and is stored as practice. Practice games in them from before this release can't be told apart, so they count as casual scores.
- **Results sent late are no longer lost:** a game finished offline is accepted for 7 days after its session expires (it was refused after about 70 minutes, and the saved copy deleted). A result too late for its play time to be checked earns XP and counts toward the streak for the day the game started, but gets no rank, personal best or game badges. It has `valid: false`, `unrankedReason: "late"` and the flag `received_late`, and the result screen says why (new `lateNotOnBoard` label). The check for faked play time is unchanged. Works with older SDKs too.
- **A leaderboard that fails to load** says so, with Try again, instead of "No scores yet". `useLeaderboard` also returns `reload`.
- **Leaderboard rows:** only the player's own row is marked, not everyone tied with them. A player outside the top 10 sees their row below it (session boards return it as `you`). Names follow the latest `displayName` your backend sent, not the one from the day of the best score. A player with no name is shown as "Player" (new `player` label), never as your user id.
- **The result screen** no longer shows a rank from an earlier game after a practice or challenge game.
- **Server address:** the SDK's default `baseUrl`, the API reference, the guides and the examples now use the live server, `https://sagegames.sageanalytix.cloud`. The old `sage-game-platform.onrender.com` address no longer answers, so an app that sets no `baseUrl`, or still sets the old one, must update.
- **Database:** migration `0004_casual_boards` (new columns, and a label on stored unranked results), for Postgres, MySQL and SQLite.

## 2.6.0

Additive: a game started without the new options plays exactly as before, and saved games and replays are unchanged.

- **Rule switches:** players can turn house rules on or off on the intro card before a game starts; once play begins they're locked. 21 switches across 8 games: in Naija Whot, each special card (Hold On, Pick Two, Pick Three, Suspension, General Market) and adding up picks; in Draughts, compulsory capture and flying kings; in Ayo and Oware, must feed, skipping the starting pit on a big sowing, and captures along the row; in Morabaraba, flying and safe mills; in Fanorona, compulsory capture, capture runs and one capture on the first turn; in Dara, rows while placing and rows of four; in Tsoro, relay sowing and single seeds last; in Tsoro Yematatu, jumping. Each starts the way the game is played today. New `ruleSwitch`, `isRuleSwitch`, `readBool`, `isSwitchOption`, `changedRules`, the `ruleOn` and `ruleOff` labels, and how-to-play notes for every switch. Play a friend shows the rules that differ from usual. See [Rule switches](docs/SDK_REFERENCE.md#rule-switches).

- **44 new games:** board games (Tic-Tac-Toe, Five in a Row, Drop Four, Reversi, Dots and Boxes, Hex, Chess, Xiangqi, Go, Chinese Checkers, Nine Men's Morris, Fleet Hunt, Ludo, Snakes and Ladders, Backgammon, Five Dice, Property Trade, Dominoes, Number Tiles), card games (Solitaire, FreeCell, Spider Solitaire, Crazy Eights, Hearts, Spades, Rummy), word games (Word Grid, Guess Five, Letter Hive, Unscramble, Hangman, Crossword, Word Ladder, Cryptogram) and puzzles (Code Breaker, Number Merge, Mine Field, Math Cage, Kakuro, Nonogram, Mahjong Solitaire, Sliding Puzzle, Peg Solitaire, Tangram). Each has easy, medium and hard levels, web and React Native views with animations that follow the animations setting, how-to-play guides, and rule switches where the game has well-known variants; two-player games can be played against the computer or a friend. New shared `PlayingCard` and `Die` pieces, the engine's `cards` helpers, the `gameText` labels hook and new feedback events (`scored`, `diceRolled`, `check`, `trickWon` and more). The catalogue gains a Board games group. See [More games](docs/GAMES.md#more-games).
- **New rule sets:** English Checkers in Draughts (`rules: "english"`) and six-pit store rules in Ayo (`variant: "store"`).

## 2.5.0

- **Moves play step by step:** in Ayo, Tsoro, Draughts, Dara, Morabaraba, Tsoro Yematatu, Fanorona and Naija Whot, your move and the computer's reply now play out one step at a time (seeds pit by pit, pieces sliding square by square, taken pieces fading out, Whot cards one turn at a time) instead of jumping straight to the board after the reply. The board waits while a move plays, and the last move of a game finishes before the review shows. Animations off still shows moves at once. New `usePlayback`, frame builders per game, `useFinishHold` and `PlaybackTrackerContext`, the `slide` option on `useLand` and `Land`, and the `computerMoving` label. See [Moves played step by step](docs/SDK_REFERENCE.md#moves-played-step-by-step-25).

## Unreleased (platform)

Run `npm run db:migrate` before starting the new server: migration `0002_play_and_progress` adds the tables for Play a friend, challenges, progress and tournaments, and `0003_challenge_links` adds each app's challenge link address.

- **Play a friend:** `POST /v2/matches` with `kind: "turns"`. Every move is stored, so these games survive restarts and run on any instance. Turn clocks, rematch, watch tokens and rate-limited reactions; results are ranked and send `match.finished`.
- **Tournaments:** `/v2/tournaments` (knockout or league, round deadlines, byes, replayed draws) and the `tournament.round_started` and `tournament.finished` webhooks.
- **Challenges and progress:** `GET /v2/challenges/daily/:gameId`, `GET /v2/challenges/:id/leaderboard`, `GET/POST /v2/sessions/:id/challenge` and `GET /v2/users/:id/progress`. `POST /v2/sessions` takes `challenge`, `challengeId` and `ranked: false` for practice. `session.completed` adds `challengeId`, `ranked` and `progress`.
- **Leaderboards:** new periods `today`, `this_week` and `this_month` follow the app's time zone (set in the portal). Boards are cached briefly and the cache is cleared by new results.
- **Speed:** replays and battle moves are checked in a pool of worker threads (`REPLAY_WORKERS`), so a hard Draughts move no longer holds up other players.
- **Player choices:** games declare their choices in their rules; the server checks each pick and apps can narrow them in the portal. Stats count games started per game. Solo Naija Whot results stay off public boards.
- **Deploys:** the server waits for running battles before it stops (`SHUTDOWN_GRACE_SEC`) and refuses new ones meanwhile.
- **Portal:** a Team tab with invites, a time zone setting, per-game player choices, and usage by game and choice with the remaining v1 calls.
- **Play a friend and tournament fixes:** a move or resignation after the clock ran out now keeps the timeout (409 `game_over`) instead of losing it, and can no longer hand the win to the player who timed out. A game whose moves no longer replay after a rules change ends cleanly with 409 `rules_changed` instead of failing on every call; in a tournament it counts as a draw. A replayed knockout draw gets a full round of time. The tournament clock handles each tournament and game on its own, cancels a tournament that can no longer start, and skips games of cancelled tournaments; cancelling closes a tournament's open games. Test keys can no longer join, leave, start, cancel or watch live tournaments and games. A battle whose replay worker fails is checked inline, so its results are still saved.
- **Challenge a friend links:** each app sets its own web address in the portal (Settings). `POST /v2/sessions/:id/challenge` then returns `shareUrl`, a short link (`/c/<challengeId>`) that shows a preview card in chat apps and opens the app on the challenge; ended challenges say so. `/play` adds `challengeLinks`, and the SDK shows "Challenge a friend" by itself when it's true (`share.url` is now optional).
- **v1:** a `Sunset` header from `V1_SUNSET_DATE`, and a log of who still calls it.
- `GET /v2/games/:gameId/thumbnail.svg` serves the Game Tiles pictures; the catalogue no longer links outside pictures.
- CI: a new push to a pull request cancels its older runs, changes to only the README, CHANGELOG or LICENSE skip CI and Docker, and npm packages publish from version tags.

## 2.4.0

Additive: nothing breaks, and the game rules and replays are unchanged.

**Play a friend and tournaments**

- Two people can play Ayo, Draughts, Naija Whot, Tsoro Yematatu, Dara, Morabaraba, Tsoro and Fanorona against each other, live or one move at a time. New `TurnGame`, `useTurnGame` and `TurnController` (web and React Native): the board is turned so each player's side is at the bottom, takes taps only on their move, and offers resign, rematch, emoji reactions and a watching mode. Whot hides each hand from the other player and from watchers. See [Play a friend](docs/BATTLES.md#play-a-friend).
- Tournaments: a knockout or a league of Play a friend games with round deadlines. New `client.tournament(sessionId)` reads the tournament a game belongs to. See [Tournaments](docs/BATTLES.md#tournaments).

**Come back tomorrow**

- Daily challenge and "beat my score": a launcher started with a challenge shows its board and the outcome on the result screen. `GameLauncher` `share` adds "Challenge a friend", which makes a challenge and opens the share sheet with the link your app builds (clipboard on the web).
- The result screen shows the player's streak, XP level, personal best and new badges.
- `GameLauncher` `practiceMode` adds a Practice switch to the intro card; practice games say "Practice, not ranked" and skip boards and progress.
- "How to play" on the intro card of the eight two-player games: a few steps beside a practice board (`howToPlay`, default true). New `HowToPlay`, `guideFor` and `labels.guides` for your own wording.

**Animation and sound**

- Pieces drop in, kings get their crown with a bounce, cards slide onto the Whot pile and seeds ripple round Ayo and Tsoro (web and phone). Players turn animations on or off from the intro card or the pause screen; the choice is kept per player (provider `playerKey`), and until a player chooses, the device's reduce motion setting decides. A host's `reduceMotion` still wins.
- Optional board sounds (sowing, a move, a capture, a crowning, a card played, cards drawn): `webSoundFeedback({ boardSounds: true })` on the web and the WAV files in `@sagegames/react-native/sounds` with `soundPackFeedback`. Off unless you turn them on.

**Choices and languages**

- The intro card shows easy, medium and hard for every game against the computer unless you pass `gameOptions={false}`; `gameOptions` true adds the rule set and other choices.
- 18 African language packs: French, Portuguese, Arabic, Swahili, Hausa, Yoruba, Igbo, Nigerian Pidgin, Amharic, Somali, Oromo, Kinyarwanda, Zulu, Xhosa, Shona, Akan (Twi), Wolof and Lingala. Each is hidden until a native speaker has checked it: `availableLanguages()` lists reviewed packs, and `labelsFor(locale, { preview: true })` returns an unreviewed one. Arabic lays the screens out right to left while boards stay left to right, and the font stack covers Ge'ez and Arabic script. See [Languages](docs/SDK_REFERENCE.md#languages).
- The remaining English screen reader text (pits, pieces, squares, cells, cards) moved into labels, and labels can hold plural forms for counts.
- Two new quiz packs, Africa and Nigeria, 36 questions each, picked with `config.pack`. The world bank stays the default.

**Smaller and steadier**

- Every package also builds as ES modules with `sideEffects: false`, so bundlers drop the games an app doesn't import. Each game has its own entry (`@sagegames/react/plugins/<game>`), and the provider's `lazyGames` loads a game's code when a player opens it.
- Results saved while offline are all sent when the provider mounts, not only when that game is reopened.
- The catalogue can be narrowed to African board games, cards, word, puzzle or quiz games. React Native draws the Game Tiles pictures when the app has `react-native-svg`.

**Plays well on every screen**

- Boards fit both the width and the height of the screen, so the buttons stay visible on phones in landscape and short split screens. Sudoku, Word Search and Word Rush move their controls beside the board on wide, short screens (web and React Native).
- Memory Match picks its columns from the shape of the space, and quiz answers sit two by two on short screens.
- Word Search snaps a wobbly drag to the nearest straight line, and the second tap of tap-tap selection snaps too.
- A touch the system takes over (an edge swipe, a notification) no longer leaves a half-built Word Rush word behind.
- React Native launchers keep scrolling on for tap games, so a short screen can still reach Sudoku's buttons; drag games still lock it.
- Web: no double-tap zoom or tap highlight on boards, and hover effects only on devices with a mouse.

**New look**

- Web: the catalogue, intro, top bar, results and battle lobby show each game's drawing (the "Game Tiles" set) in place of its emoji. Games without one, such as your own, keep their emoji. New `gameArt(gameId)` and `ui.GameArt`. React Native keeps the emoji for now.
- The developer portal is redesigned: a new sidebar with the Game Tiles logo, game tiles across the app pages, a game picker with category filters, password rules that tick off as you type, a confirm field on every new password, and layouts made for phones. Its fonts are bundled, so nothing loads from another site.

**Faster**

- Board cells redraw only when they change, not on every 250ms clock tick or battle update. New `useRuntimeDispatch(runtime)`.
- Word Rush decodes its dictionary while the intro is showing, not on the first submit. New optional plugin fields `prepare()` and `input: 'drag'`.

**Keyboard and sound**

- Web: keyboard play for all five games (see the SDK reference).
- Quiz ignores a tap within 350ms of a new question appearing, so a double tap can't answer the next one.
- New `webSoundFeedback()` (Web Audio tones, off unless passed in) and `combineFeedback(...)`.

## Platform 3.0.0

Self-host anywhere, on any SQL database, with no Supabase. **SDK 2.x apps work unchanged:** the HTTP API, the battle WebSocket protocol, webhooks and their signatures are the same. The SDK packages stay at 2.3.

**Any database**

- `DATABASE_URL` chooses Postgres (`postgres://`), MySQL 8 / MariaDB 10.6+ (`mysql://`) or SQLite (`sqlite:./data/sagegames.db`, built into Node: no native module).
- Every query moved to Kysely, written once for all three. Tables are named `sagegames_*`, with no schema or `search_path`, so transaction poolers work.
- Migrations are TypeScript, one set for every dialect, applied under a lock: `npm run db:migrate`, the Railway pre-deploy command, or `server.js --migrate`. The server refuses to start while migrations are pending.
- `/healthz` reports the database and whether migrations are current.
- The full API suite runs on SQLite, Postgres, MySQL and MariaDB in CI, covering leaderboard ties and the webhook claim with concurrent workers.

**Portal accounts, built in**

- Sign-up with email confirmation, sign-in, forgot and reset password, change password, change email (with re-confirmation), sign out everywhere, and delete account, all at `/portal/api/auth/*`.
- Passwords are hashed with scrypt.
- Sessions use a short-lived access token plus a rotating refresh token in an `httpOnly` cookie; reusing a spent token signs the session out.
- Rate limits apply per IP and per email, and sign-up and password reset answer the same whether or not an account exists.
- Emails are sent by the API through Brevo (`BREVO_API_KEY`, `EMAIL_FROM`), with the same templates. Without a key, development logs the links.
- `create-user` creates the first owner without email; `claim-tenant` gives an account an existing app.

**Deploy anywhere**

- A production `Dockerfile`: multi-stage, non-root, with a health check, migrations on start and a volume for SQLite.
- A `railway.json` with pre-deploy migrations, a health check, restart on failure and one replica.
- Docker on a shared VPS: `compose.yml` with the following, documented in [Docker deployment](docs/DOCKER.md):
  - no published ports, the shared `proxy` network, an optional bundled Postgres profile and a one-off migrate service
  - resource and PID limits, a read-only root filesystem, no capabilities and rotated logs
  - Caddy and nginx examples (WebSockets included)
- A Docker CI workflow that builds and runs the image on SQLite and Postgres, then pushes it to GHCR from `main`.
- The image's default command no longer migrates on start: run migrations as a separate step, or add `--migrate`.
- A new self-hosting guide covering Docker, Railway step by step, choosing a database, configuration, custom domains, email, backups per database and the one-instance rule.
- Battles keep running on the platform's own WebSocket server, now with a 25-second heartbeat (inside proxy idle timeouts) and a `MatchBus` seam for multi-instance support later. The server warns when a second instance shares the database.
- New settings: `DATABASE_URL` (any scheme), `DATABASE_POOL_SIZE`, `AUTH_JWT_SECRET`, `BREVO_API_KEY`, `EMAIL_FROM`, `RELEASE`. Removed: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_JWT_SECRET`.

**Moving from 2.x**

- `export-supabase` reads the old deployment (the `sagegames` schema, plus portal accounts' emails), and `import` loads it into a fresh database of any dialect.
- API keys keep working with the same `API_KEY_PEPPER`; accounts set a new password from an emailed link on first sign-in.
- See [Moving a 2.x deployment](docs/MOVING_TO_3.md).

## 2.3.0

Additive: nothing breaks, and `reviewBeforeResult={false}` restores the 2.2 flow exactly.

**Review before the result**

- When a game ends (completed, time up or quit), the finished board stays on screen, read-only, with the score, the time, a key stat and a **Continue** button. Verification starts immediately in the background and shows its status inline ("Checking your score…", "Retrying…"); Continue shows the result, or the checking screen first if it's still running. "Play again" starts fresh.
- Battles too: your finished board → Continue → waiting or standings.
- New props on `GameLauncher` and `MatchLauncher` (both SDKs): `reviewBeforeResult` (default `true`) and `renderReview`. New label `continue`, slot style `review`. `useLauncher` and `useMatch` return `view` and `review`.
- The submitted moves and end time are unchanged; `onComplete` fires as soon as the server answers.

**Word Search definitions**

- Tap a found word's letters, or its chip, to see its `definition` and `note` in a themed popup (dismiss with **Got it**, the backdrop, Escape or Android back). Works during play and on the review board. Unfound words give no hint.
- The tap rule keeps selection intact: with a selection started, a tap still completes or cancels it; drags are unchanged. No new moves reach the replay and the clock is not paused.
- New `WordDefinition` slot, `wordDefinition` slot style, labels `gotIt` and `definitionHint`, and the provider's `onWordDefinition({ gameId, word })` callback. Found chips are buttons with an accessibility hint; the popup is announced and keeps focus.

**Docs**

- `@sagegames/react-native` and `@sagegames/react` now ship a README and this changelog.
- The documentation is public as plain Markdown for people and tools: `/portal/docs/llms.txt` lists every page and `/portal/docs/<page>.md` serves it (e.g. `/portal/docs/sdk.md`). The portal's docs pages stay readable without signing in.

## 2.2.0

**Design and UX**

- New default look, the **arcade** theme: depth, gradients, springy motion and celebrations. `darkNavyTheme` and `lightTheme` keep their colours with the new depth; `minimalTheme` is flat and calm. **Visible change:** apps that didn't pass `theme` now get the arcade look; pass `theme={darkNavyTheme}` to keep the 2.x navy look.
- `createTheme({ brand })` builds a complete theme from one colour with WCAG AA contrast guaranteed.
- New theme tokens: elevation, gradients, typography, motion, density, game accents, found-word palette. Themes are deep-merged; tokens derived from colours follow them. 2.1-style themes keep working.
- Every game redesigned with motion: 3D card flips, pops and shakes, word capsules, a Word Rush path line, Sudoku row/column/box sweeps, floating points, confetti. The OS "reduce motion" setting is respected.
- Launcher: intro hero, 3-2-1 before timed games, animated header, pause and quit sheets, a new results screen with count-up, rank chips, medals and confetti. Battles: avatars, a live standings strip and a podium.
- Haptics and sounds through a `feedback` adapter (`expoHapticsFeedback`, `webVibrationFeedback`).
- Developer control: `slotStyles`, slot `components` (Button, IntroCard, ResultHero, LeaderboardRow, Countdown), `renderIntro`/`renderResult`/`renderSubmitting`/`renderError`, `useGameEvents`, and the `ui` building blocks for custom views.

**Developer portal**

- Redesigned portal with a sidebar, an app overview (setup checklist, usage sparklines, recent results), toasts and modals, and dark/light themes.
- **Theme Studio** (Design): preview every game live with any preset or brand colour, and copy the code.
- **Documentation** built into the portal, with search, an API reference and code you can copy.

## 2.1.0

- **Battles**: 2 to 16 players race the same puzzle live over WebSockets; the server applies every move. `MatchLauncher`, `useMatch`, `match.finished` webhooks.
- Hidden information in battles: Memory card faces and Quiz answers stay on the server until revealed.
- Quiz banks in the portal (paste from a spreadsheet).
- Structured logs with secret redaction, request ids, and optional Sentry reporting.

## 2.0.0

- Scores are computed by the server from a replay of the player's moves (no more client-reported scores).
- Playable React Native and web SDKs for all five games; `GameLauncher` with retries and a pending-result store.
- Postgres-backed v2 API, developer portal with self-service API keys, per-context leaderboards, signed webhooks.
