# Online battles

In a battle, 2 to 16 players get **the same puzzle** and race it live. Each player sees everyone's progress as it happens, and the final standings at the end. The server applies every move as it arrives, so a battle result can't be faked any more than a solo one.

```text
 Your backend                                 SageGames API
 ────────────                                 ─────────────
 POST /v2/matches { gameId, players } ───────▶ match in "lobby"
 POST /v2/matches/:id/tokens { externalUserId } ─▶ { matchId, playerId, playerToken }   (one per player)

 Each player's app
 ─────────────────
 MatchLauncher seat={{ matchId, playerToken }} ──WebSocket /v2/ws──▶ lobby → countdown → race → standings

 Your backend ◀── webhooks: session.completed (per player, with matchId) + match.finished (standings)
```

## How a battle is decided

| Game | Winner |
| --- | --- |
| Sudoku, Word Search, Memory Match | First to solve the puzzle. Players who haven't solved it when the time runs out rank below everyone who did, ordered by score, then progress. |
| Quiz Master, Word Rush | Highest score. The faster time breaks ties. |

A player who leaves, or stays disconnected for more than **30 seconds**, forfeits and ranks last. Every player's result is also stored as a normal verified result, so it counts on leaderboards and in player stats.

## 1. Create the match on your backend

```ts
// Two people in a DM: an invite-only match.
const match = await sage('POST', '/v2/matches', {
  gameId: 'game_sudoku_001',
  players: [
    { externalUserId: me.id, displayName: me.name },
    { externalUserId: friend.id, displayName: friend.name },
  ],
  contextId: `dm:${conversationId}`,
  config: { variant: '6x6' },       // same options as solo sessions
});

// A group chat: open to members until the lobby closes.
const match = await sage('POST', '/v2/matches', {
  gameId: 'game_word_001',
  players: [{ externalUserId: me.id, displayName: me.name }],
  allowJoin: true,
  minPlayers: 2,
  maxPlayers: 8,
  lobbyTimeoutSec: 120,
  contextId: `group:${groupId}`,
});
```

| Field | Default | Meaning |
| --- | --- | --- |
| `players` | `[]` | Players seated up front. Without `allowJoin` there must be at least `minPlayers`. |
| `allowJoin` | `false` | Anyone you add with `POST /v2/matches/:id/players` can take a seat while the lobby is open. |
| `minPlayers` / `maxPlayers` | 2 / 2 (8 with `allowJoin`) | Between 2 and 16. |
| `lobbyTimeoutSec` | 120 | When the lobby closes: the race starts with whoever is ready (if that's at least `minPlayers`), otherwise the match is cancelled. |

The race starts early, after a 3-second countdown, as soon as every seated player is ready.

## 2. Give each player their seat

A seat token lets one player into one match. Mint it when that player opens the match, and send it only to them:

```ts
app.post('/api/battles/:matchId/seat', requireUser, async (req, res) => {
  // Invite-only: tokens. Open lobby: players (adds the seat if needed, then returns its token).
  const path = openLobby ? 'players' : 'tokens';
  const seat = await sage('POST', `/v2/matches/${req.params.matchId}/${path}`, {
    externalUserId: req.user.id,
    displayName: req.user.name,
  });
  res.json({ matchId: seat.matchId, playerToken: seat.playerToken });
});
```

Minting a new token for a player cancels their previous one, so a player can only be connected from one device at a time.

## 3. Show the battle in the app

```tsx
import { MatchLauncher } from '@sagegames/react-native'; // or '@sagegames/react'

<MatchLauncher
  getSeat={() => api.post(`/api/battles/${matchId}/seat`).then((r) => r.data)}
  onFinished={(standings) => console.log('winner', standings[0].displayName)}
  onClose={close}
/>
```

`MatchLauncher` handles the lobby (with a "ready" button), the countdown, the game with a live progress bar for each player, a "waiting for the others" screen once you finish, and the final standings. If the connection drops, it reconnects and carries on from the last move the server has. For your own UI, `useMatch({ getSeat })` returns the same state (`phase`, `match`, `runtime`, `standings`) with `ready()`, `forfeit()` and `retry()`.

## Match API (API key)

| Endpoint | Purpose |
| --- | --- |
| `POST /v2/matches` | Create a match (above). Returns the match view. |
| `GET /v2/matches/:id` | Status, players (connected, progress, score) and final `standings`. |
| `POST /v2/matches/:id/tokens` | `{ externalUserId }` → a seat token for a seated player. |
| `POST /v2/matches/:id/players` | `{ externalUserId, displayName? }` → take a seat in an open lobby, then return its token. Errors: `invite_only`, `match_full`, `match_started`. |

The `match.finished` webhook carries `{ matchId, gameId, contextId, standings, finishedAt }`. Each standing has `rank`, `externalUserId`, `displayName`, `status` (`finished`, `forfeited`…), `score`, `completed` and `finishedMs`. A lobby that runs out, or a match cut off by a server restart, sends `match.cancelled` or `match.aborted` if you [turn them on](WEBHOOKS.md#events-you-turn-on). Matches created with a test key send no webhooks.

## Limits

- Battles run on a single API instance and live in memory while they're played. A server restart **aborts** any battle in progress (status `aborted`); lobbies survive.
- Use an always-on plan: a host that sleeps when idle drops every open connection. Run one API instance per deployment (rooms live in memory; see [Self-hosting](DEPLOYMENT.md#8-one-instance-per-deployment)).
- The WebSocket accepts at most 40 messages a second per player and 16 KB per message. The seat token goes in the first message, never in the URL.

## Hidden information

In Memory Match and Quiz Master battles the app never holds the answers. There's no seed or config on the device: the server plays the game and sends each player only what they're allowed to see (the cards they've turned over, a question's answer once they've answered it). A modified app can't peek at card faces or quiz answers, including answers from your own quiz banks. Flips and answers appear after one round trip to the server, usually well under a tenth of a second. `MatchLauncher` and `useMatch` handle this for you; nothing changes in your integration.

Solo games still run on the device (with the server replaying every move), so a solo quiz's answers are on the phone. Use battles when the stakes are high.

## Play a friend

In a Play a friend game, two people play **one board** against each other: Ayo, Draughts, Naija Whot, Tsoro Yematatu, Dara, Morabaraba, Tsoro or Fanorona. They can play live, or one move at a time over days. Every move is stored, so these games survive a restart and run on any number of API instances.

```ts
// Your backend: create the game, then give each player their seat.
const match = await sage.post('/v2/matches', {
  gameId: 'game_ayo_001',
  kind: 'turns',
  players: [{ externalUserId: 'ada', displayName: 'Ada' }, { externalUserId: 'tunde', displayName: 'Tunde' }],
  turnTimeoutSec: 86400, // optional: a player who doesn't move within a day loses on time
  allowSpectators: true, // optional: others can watch and send reactions
});
const seat = await sage.post(`/v2/matches/${match.matchId}/tokens`, { externalUserId: 'ada' });
```

```tsx
// The player's app (web or React Native).
<TurnGame seat={seat} onRematch={(next) => setSeat(next)} onClose={close} />
```

- The first player listed moves first. Each player sees their own side at the bottom, and the board only takes taps on their move.
- With `onClose`, a **Close** button stays at the top during the game, for players and watchers (2.7.1). Closing isn't resigning: the game goes on, and mounting `TurnGame` again with the same seat brings the player back to it. If your screen has its own close button, pass `closeButton={false}`; Close still shows once the game is over.
- `TurnGame` has resign, rematch and emoji reactions. A rematch swaps who moves first, and both players get the same rematch.
- Watchers: `POST /v2/matches/:id/watch` gives a watch token for `<TurnGame watchToken={…} />`. Watchers see both players' moves, never their hidden cards. The board names both players and says who won (2.7.2).
- Moves go over the `/v2/ws` socket when it's open and over HTTP otherwise (`POST /v2/sessions/:sessionId/turn/moves` with the seat token). Build your own screen with `useTurnGame`.
- Results are ranked like any other game, and `match.finished` is sent when the game ends.

## Tournaments

A tournament is a knockout or a league of Play a friend games, with a deadline for each round.

```ts
await sage.post('/v2/tournaments', {
  gameId: 'game_draughts_001',
  name: 'Friday draughts',
  format: 'knockout',     // or 'league'
  roundHours: 24,         // 168 for a weekly league
  startsAt: '2027-01-08T18:00:00Z', // or call POST /v2/tournaments/:id/start
  players: [{ externalUserId: 'ada' }, { externalUserId: 'tunde' }, { externalUserId: 'kemi' }],
});
```

- **Knockout:** the draw is shuffled and the bracket filled to the next power of two, so the top seeds get byes. A draw is replayed with the sides swapped, up to twice, and then the higher seed goes through.
- **League:** everyone plays everyone once, a round at a time. A win is 3 points and a draw 1.
- A game not finished by the round's deadline is settled on time: the player who was due to move loses.
- `POST /v2/tournaments/:id/seats { externalUserId }` gives a player's seat token for their current game, for `TurnGame`. In the app, `client.tournament(sessionId)` reads the tournament a game belongs to.
- Webhooks: `tournament.round_started` and `tournament.finished`, and `match.turn` if you [turn it on](WEBHOOKS.md#events-you-turn-on).

### Bracket screen

`TournamentBracket` shows players where a tournament stands, on the web and in React Native. A knockout opens on its bracket: one column per round (Quarter-finals, Semi-finals, Final), with lines joining each game to the next. Places in rounds not drawn yet fill in with each winner as soon as they're known, and read "To be decided" until then. A league opens on its table (played, won, drawn, lost, points), with a Games tab for each round so far. Both have the standings, a status line with the round and the time left, and a winner banner at the end.

```tsx
<TournamentBracket
  seat={seat}                      // the player's seat from POST /v2/tournaments/:id/seats
  onPlay={(game) => openTurnGame()} // shows "Play your game" while the player's game is on
  onOpenGame={(game) => watch(game.matchId)}
/>
```

- Pass `seat` (the player's seat token), `load` (your own fetch, for example from `GET /v2/tournaments/:id` on your backend) or a ready `tournament`.
- It refreshes every 30 seconds while the tournament is open or running (`refreshMs`, `0` to turn it off), and has a refresh button.
- The player is worked out from the seat. Pass `you` (their `externalUserId`) with `load` or `tournament`, to mark their games.
- On a phone the bracket scrolls sideways and opens at the current round. It always runs left to right, also in right-to-left languages.
- `useTournament(options)` returns `{ tournament, you, loading, error, refresh }` for your own screen, and `knockoutBracket(view, labels, you)` and `leagueRounds(view, labels, you)` give each round's games ready to draw.
