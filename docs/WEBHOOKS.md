# Webhooks

SageGames can POST every verified result, and every finished battle, to your server. Use them to award rewards, post results into a chat, or keep your own history.

## Set up

1. In the portal, open your app's **Webhook** section and enter an HTTPS URL on your server.
2. Copy the **signing secret** (`whsec_…`) into your server's environment, for example `SAGEGAMES_WEBHOOK_SECRET`.
3. Verify every request's signature (below) before trusting it.

Test keys never send webhooks, so staging traffic can't trigger real rewards.

## Events

| Event | When | `data` |
| --- | --- | --- |
| `session.completed` | A game (solo or a battle seat) was verified or rejected | `sessionId`, `gameId`, `externalUserId`, `displayName`, `contextId`, `status`, `valid`, `score`, `durationMs`, `result`, `flags`, `rejectCode`, `endedBy` (`completed`, `quit` or `timeout`; `null` when rejected), `completedAt`, `matchId` (for battle seats), `challengeId` (daily or beat my score), `ranked` (counts on the game's leaderboard), `casual` (it counts, but as a [casual score](DEVELOPER_GUIDE.md#which-scores-reach-a-leaderboard)), `unrankedReason` (`practice`, `hidden_information`, `flagged`, `late`, `challenge`, `rejected`, or `null` when ranked), `progress` (XP, level, streak and new badges; `null` for practice, flagged and rejected games) |
| `match.finished` | A battle ended | `matchId`, `gameId`, `contextId`, `standings[]` (`rank`, `externalUserId`, `displayName`, `status`, `score`, `completed`, `finishedMs`), `finishedAt` |
| `tournament.round_started` | A tournament round began | `tournamentId`, `round`, `dueAt` (when the round's games end on time), `games[]` (`matchId`, `players`: the first moves first) |
| `tournament.finished` | A tournament ended | `tournamentId`, `gameId`, `name`, `format`, `winner`, `standings[]` (as in GET /v2/tournaments/{tournamentId}), `finishedAt` |

### Events you turn on

These are off until you tick them in your app's **Webhook** section, so a receiver written before they existed never gets a type it doesn't know.

| Event | When | `data` |
| --- | --- | --- |
| `match.turn` | A Play a friend game is waiting for a player's move: when the game starts, after each move, and once more as a reminder if you ask for one | `matchId`, `kind`, `gameId`, `contextId`, `tournamentId`, `turn` (`externalUserId`, `displayName`, `seat`), `opponent` (`externalUserId`, `displayName`), `seq` (moves so far), `deadline` (when the player to move loses on time, or `null`), `reminder` |
| `match.created` | A match your backend didn't create: a player asked for a rematch, or a drawn knockout game is played again | `matchId`, `kind`, `gameId`, `contextId` (the same as the first game's), `tournamentId`, `rematchOf` (the earlier match), `requestedBy` (`externalUserId` of the player who asked for the rematch; `null` when a drawn knockout game is played again), `players[]` (`externalUserId`, `displayName`, `seat`; the first moves first), `turnTimeoutSec`, `createdAt` |
| `match.cancelled` | A battle's lobby ran out before enough players were ready | `matchId`, `kind`, `gameId`, `contextId`, `tournamentId`, `rematchOf`, `players[]` (`externalUserId`, `displayName`, `status`), `reason` (`lobby_expired`), `cancelledAt` |
| `match.aborted` | A match was cut off part way and has no result | The same, with `abortedAt` and `reason`: `server_restart`, `rules_changed` (the game's rules were updated while it was being played) or `tournament_cancelled` |

**Reminders.** Set **Remind players before time runs out** in the same section to a number of minutes. When a player still hasn't moved that long before their `deadline`, `match.turn` is sent again with `reminder: true`, once per move. Reminders are checked every 30 seconds. If the whole time for a move is shorter than the reminder, none is sent.

**Good to know**

- `match.turn` is for telling the player it's their move, for example with a push notification. By the time it arrives they may have moved: treat a higher `seq` for the same `matchId` as newer, and ignore older ones.
- A tournament round's deadline isn't in `match.turn` when the game itself has no turn limit. It comes as `dueAt` in `tournament.round_started`.
- A game that ends (someone wins, resigns or runs out of time) sends `match.finished`, not one of these.

Every request body is an envelope:

```json
{
  "id": "evt_42",
  "type": "session.completed",
  "tenantId": "app_…",
  "createdAt": "2026-09-24T12:00:05.000Z",
  "data": {
    "sessionId": "sess_…", "gameId": "game_word_search_001",
    "externalUserId": "user_1", "displayName": "Ada", "contextId": "group:abc",
    "status": "verified", "valid": true, "score": 1250, "durationMs": 84000,
    "result": { "wordsFound": 5, "totalWords": 5 }, "flags": [], "rejectCode": null, "endedBy": "completed",
    "completedAt": "2026-09-24T12:00:04.000Z", "matchId": null,
    "ranked": true, "casual": false, "unrankedReason": null
  }
}
```

Only act on `valid: true`. Results that were flagged as implausible, sent too late to be timed (`unrankedReason: "late"`), rejected, or made with a test key arrive with `valid: false`. For rewards worth cheating for, also leave out `casual: true` and `unrankedReason: "hidden_information"`: a modified app could have read the hidden part of those games.

Headers: `Sage-Event` (the event type), `Sage-Delivery` (a delivery id, the same on retries), `Sage-Signature`, and `User-Agent: SageGames-Webhooks/1`.

## Verify the signature

`Sage-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>" with your secret>`

Compute the HMAC over the **raw** request body (before JSON parsing), compare in constant time, and reject timestamps more than 5 minutes old.

<!-- tabs -->

```ts Node (Express)
import crypto from 'crypto';

// Register before express.json(), so the raw body is available.
app.post('/webhooks/sagegames', express.raw({ type: 'application/json' }), (req, res) => {
  const raw = req.body.toString('utf8');
  if (!verify(process.env.SAGEGAMES_WEBHOOK_SECRET!, raw, req.header('Sage-Signature') ?? '')) {
    return res.status(400).send('invalid signature');
  }
  res.sendStatus(200); // acknowledge quickly; do the work afterwards
  const event = JSON.parse(raw);
  if (event.type === 'session.completed' && event.data.valid) {
    // award points, post to the chat named by event.data.contextId, …
  }
});

function verify(secret: string, body: string, header: string): boolean {
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]));
  const t = Number(parts.t);
  if (!Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > 300 || !parts.v1) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest();
  const given = Buffer.from(parts.v1, 'hex');
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}
```

```python Python (Flask)
import hashlib, hmac, os, time
from flask import Flask, request, abort

app = Flask(__name__)

@app.post("/webhooks/sagegames")
def sagegames():
    raw = request.get_data()  # raw bytes, before any JSON parsing
    parts = dict(p.split("=", 1) for p in request.headers.get("Sage-Signature", "").split(",") if "=" in p)
    t = int(parts.get("t", "0"))
    expected = hmac.new(os.environ["SAGEGAMES_WEBHOOK_SECRET"].encode(), f"{t}.".encode() + raw, hashlib.sha256).hexdigest()
    if abs(time.time() - t) > 300 or not hmac.compare_digest(expected, parts.get("v1", "")):
        abort(400)
    event = request.get_json()
    if event["type"] == "session.completed" and event["data"]["valid"]:
        pass  # award points, …
    return "", 200
```

<!-- /tabs -->

## Delivery and retries

- A delivery succeeds when your endpoint answers **2xx** within 10 seconds.
- Failures are retried with backoff: after 30 seconds, then 1, 2, 4 minutes… up to 6 hours between tries, for up to 10 attempts.
- Deliveries can arrive more than once and out of order. Use the `Sage-Delivery` header, which stays the same on every retry, to make your handler idempotent.
- The portal's **Webhook** section lists recent deliveries with their status, attempts and last error.

## Rotate the secret

Click **Rotate** in the portal. Deploy the new secret to your server straight away: deliveries are signed with the new secret from then on.
