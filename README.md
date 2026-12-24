<img src="services/portal/public/logo-mark.svg" width="64" height="64" alt="SageGames logo">

# SageGames

Casual games for your app (Quiz Master, Memory Match, Sudoku Arena, Word Search and Word Rush, plus eight African classics: Ayo Olopon, Draughts, Naija Whot, Tsoro Yematatu, Dara, Morabaraba, Tsoro and Fanorona), with scores the server verifies, live battles, per-chat leaderboards, webhooks and a theme that matches your app. Works in React Native / Expo and on the web.

The same docs are built into the developer portal at `/portal/docs`, with search and an API reference.

- **Start here:** [docs/QUICKSTART.md](docs/QUICKSTART.md)
- **Add games to an app:** [docs/DEVELOPER_GUIDE.md](docs/DEVELOPER_GUIDE.md)
- **Make it look like your app:** [docs/DESIGN_GUIDE.md](docs/DESIGN_GUIDE.md)
- **Battles, webhooks, quiz banks:** [docs/BATTLES.md](docs/BATTLES.md), [docs/WEBHOOKS.md](docs/WEBHOOKS.md), [docs/QUIZ_BANKS.md](docs/QUIZ_BANKS.md)
- **API keys and the developer portal:** [docs/KEYS_SETUP.md](docs/KEYS_SETUP.md)
- **API reference:** [docs/openapi.yaml](docs/openapi.yaml)
- **What changed:** [CHANGELOG.md](CHANGELOG.md)
- **Self-hosting (Docker, Railway, any SQL database):** [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- **Docker on a shared VPS (Compose, reverse proxy, backups):** [docs/DOCKER.md](docs/DOCKER.md)
- **Moving a 2.x deployment:** [docs/MOVING_TO_3.md](docs/MOVING_TO_3.md)
- **How it works:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **Logo files:** [services/portal/public](services/portal/public) (`logo-mark.svg`, `logo-512.png`, `favicon.ico`, `apple-touch-icon.png`, `og-image.png`)

```bash
pnpm install
pnpm run build        # packages, API and portal
pnpm test             # all tests, offline
pnpm run playground   # the real game screens in a browser: http://localhost:5199
```

| Package | |
| --- | --- |
| `@sagegames/react-native` | React Native / Expo SDK |
| `@sagegames/react` | React web SDK |
| `@sagegames/react-headless` | Shared provider, launcher and game hooks |
| `@sagegames/art` | Rich graphics for the web and React Native (optional) |
| `@sagegames/core` | API client and game runtime |
| `@sagegames/engine` | Deterministic engine and server-side replay |
| `@sagegames/game-*` | The 57 games' rules |
