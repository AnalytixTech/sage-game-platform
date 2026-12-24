/**
 * Visual playground for the React Native SDK (rendered with react-native-web).
 *
 *   ?view=memory|quiz|sudoku|wordsearch|wordrush|ayo|draughts|whot|tsoro|dara|mora|tsoro4|fano   a game on its own (local play)
 *   &rules=<rule set>                           draughts rule set (default african)
 *   &wide=1                                     web only: no 480 px column (desktop layouts)
 *   ?view=launcher&game=<gameId>                   the full launcher against a mock server
 *   &preset=arcade|darkNavy|light|minimal       a preset (default arcade; &theme=light still works)
 *   &brand=e11d48&mode=dark|light              createTheme from a brand colour instead
 *   &motion=off                                 reduced motion
 *   &colors=rgba                                see-through text and borders, as many hosts' own themes have
 *   &gfx=rich|auto                               rich graphics; &look={json} adds any other graphics setting
 *   &auto=1                                     launcher and battle: window.autoplay[seat]() plays that seat's next move
 *   ?view=battle&close=<1|own>                  Play a friend with onClose (own: the host draws its own button); &watch=1 adds a watcher
 *   ?view=auto                                  every game plays itself, one after another (robust.mjs)
 *   ?view=launcher&crash=<n|always>             the game's view throws until it has been reported n times
 *   ?view=launcher&board=<casual|hidden|practice|fails|ties|outside> the leaderboard on the result screen, by kind (see mockBoard)
 *   ?view=board&from=<load|given>                a leaderboard outside a game, from a pretend backend (window.boardAsked lists its requests)
 *   ?view=tournament&t=semis|byes|league|finished|open&you=<id>   the tournament bracket screen
 */
import './phoneLayers';
import './svg';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { View } from 'react-native';
import { replay } from '@sagegames/engine';
import { CompletionResult, Leaderboard, LeaderboardPeriod, PlayInfo } from '@sagegames/types';
import {
  allGames,
  arcadeTheme,
  ayo,
  createTheme,
  defaultLabels,
  GamePlugin,
  mergeTheme,
  draughts,
  PresetName,
  presets,
  GameLauncher,
  GamePreview,
  LeaderboardList,
  MatchLauncher,
  memoryMatch,
  quizMaster,
  SageGameProvider,
  sudoku,
  wordRush,
  wordSearch,
  whot,
  tsoroYematatu,
  dara,
  morabaraba,
  tsoro,
  fanorona,
  TournamentBracket,
  TurnGame,
} from '@sagegames/react-native';
import * as Web from '@sagegames/react';
import { richArt } from '@sagegames/art';
import { richArt as nativeArt } from '@sagegames/art/native';
import { sampleTournaments } from '../../../packages/react-headless/test/tournamentFixtures';
import { nextMove, statesDuringPlay } from '../../../test/support/autoplay';

const params = new URLSearchParams(window.location.search);
const brand = params.get('brand');
const presetName = (params.get('preset') ?? (params.get('theme') === 'light' ? 'light' : 'arcade')) as PresetName;
const baseTheme = brand
  ? createTheme({ brand: `#${brand.replace(/^#/, '')}`, mode: params.get('mode') === 'light' ? 'light' : 'dark' })
  : presets[presetName] ?? arcadeTheme;
const theme =
  params.get('colors') === 'rgba'
    ? mergeTheme(baseTheme, { colors: { textMuted: 'rgba(255, 255, 255, 0.6)', border: 'rgba(255, 255, 255, 0.12)', surface: 'rgba(30, 36, 66, 0.92)', primary: 'rgb(124, 92, 255)' } })
    : baseTheme;
const reduceMotion = params.get('motion') === 'off' ? true : undefined;
const view = params.get('view') ?? 'memory';
const gfx = params.get('gfx') as 'rich' | 'auto' | null;
const graphicsWith = (art: typeof richArt) => (gfx ? { level: gfx, art, ...JSON.parse(params.get('look') ?? '{}') } : undefined);
const webGraphics = graphicsWith(richArt);
const nativeGraphics = graphicsWith(nativeArt);
/** sdk=web renders @sagegames/react (DOM) instead of @sagegames/react-native. */
const web = params.get('sdk') === 'web';

const previews = { memory: memoryMatch, quiz: quizMaster, sudoku, wordsearch: wordSearch, wordrush: wordRush, ayo, draughts, whot, tsoro: tsoroYematatu, dara, mora: morabaraba, tsoro4: tsoro, fano: fanorona };

/** Config for a game played on its own: ?variant=, ?rules= and ?level= pass straight through. */
function localConfig(): Record<string, unknown> {
  if (view === 'wordsearch') return JAPABUDZ_WORDS;
  if (view === 'sudoku') return { variant: params.get('variant') ?? '9x9' };
  const config: Record<string, unknown> = {};
  for (const key of ['variant', 'rules', 'level']) {
    const value = params.get(key);
    if (value) config[key] = value;
  }
  const opponents = params.get('opponents');
  if (opponents) config.opponents = Number(opponents);
  return config;
}

const JAPABUDZ_WORDS = {
  categoryName: 'Custom Terms',
  wordSelectionMode: 'combine',
  words: [
    { token: 'PASSPORT', display: 'Passport', definition: 'An official document that proves who you are when you travel abroad' },
    { token: 'VISA', display: 'Visa', definition: 'Permission from a country to enter, stay or study there', note: 'Apply early: processing can take weeks.' },
    { token: 'IMMIGRATION', display: 'Immigration', definition: 'Moving to live permanently in another country' },
    { token: 'CAMPUS', display: 'Campus', definition: 'The grounds and buildings of a university or college' },
    { token: 'SCHOLARSHIP', display: 'Scholarship', definition: 'Money given to a student to help pay for their education' },
  ],
  gridSize: 10,
  difficulty: 'medium',
};

/** ?config= is JSON over the usual options, such as {"pictureTiles":true}. */
const configFor = (gameId: string) => ({
  ...(gameId === 'game_word_search_001' ? JAPABUDZ_WORDS : gameId === 'game_sudoku_001' ? { variant: '6x6' } : {}),
  ...JSON.parse(params.get('config') ?? '{}'),
});

/** ?crash=: the games' views throw until the launcher has reported that many crashes. */
const crashLimit = params.get('crash') === 'always' ? Infinity : Number(params.get('crash') ?? 0);
const reported: { gameId: string | null; message: string }[] = [];
(window as unknown as { reported: typeof reported }).reported = reported;
const onCrash = ({ gameId, error }: { gameId: string | null; error: Error }) => void reported.push({ gameId, message: error.message });
const maybeBroken = (games: GamePlugin[]): GamePlugin[] =>
  crashLimit === 0
    ? games
    : games.map((g) => ({
        ...g,
        View: (props) => {
          if (reported.length < crashLimit) throw new Error('playground crash');
          return <g.View {...props} />;
        },
      }));

(window as unknown as { gameIds: string[] }).gameIds = allGames.map((g) => g.rules.gameId);
(window as unknown as { friendGames: string[] }).friendGames = allGames.filter((g) => g.rules.versus).map((g) => g.rules.gameId);

/** ?auto=1: window.autoplay[seat]() plays the next move there, through the screen's own dispatch. */
const autoplayers: Record<number, () => boolean> = {};
(window as unknown as { autoplay: typeof autoplayers }).autoplay = autoplayers;
const SeatContext = React.createContext(0);
const autoplayed = (games: GamePlugin[]): GamePlugin[] =>
  params.get('auto') !== '1'
    ? games
    : games.map((g) => {
        const View: GamePlugin['View'] = (props) => {
          const seat = React.useContext(SeatContext);
          const n = React.useRef(0);
          autoplayers[seat] = () => {
            // Hangman between friends starts with a word to guess.
            const setting = (props.state as { versus?: { phase: string } }).versus?.phase === 'set';
            let move: readonly [string, unknown?] | null;
            try {
              move = setting ? ['SET_WORD', { word: 'mango' }] : nextMove(g.rules, props.state, n.current++, props.elapsedMs);
            } catch {
              // Trying a card out needs the hands this seat can't see (Naija Whot): go to market.
              move = ['DRAW', {}];
            }
            if (move) (props.dispatch as (type: string, payload?: unknown) => void)(move[0], move[1]);
            return !!move;
          };
          return <g.View {...props} />;
        };
        return { ...g, View };
      });
const launcherGames = autoplayed(maybeBroken(allGames));
const webLauncherGames = autoplayed(maybeBroken(Web.allGames));
/** The host app's own header, which has to outlive a crashed game. */
function HostHeader() {
  const [taps, setTaps] = useState(0);
  return (
    <button data-testid="host-back" onClick={() => setTaps((n) => n + 1)} style={{ minHeight: 40 }}>
      Back ({taps})
    </button>
  );
}

/** How many sessions the host has made. */
let sessionsMade = 0;
/** Game options picked on the launcher's intro card; the mock server's next session uses them. */
let picked: Record<string, unknown> | undefined;
const mockSession = async (request?: { config?: Record<string, unknown> }) => {
  picked = request?.config;
  (window as unknown as { sessionsMade: number }).sessionsMade = ++sessionsMade;
  return { sessionId: 'sess_demo', sessionToken: 'stk_demo' };
};

/** ?board=: what the mock server says about the finished game and its leaderboard. */
const boardKind = params.get('board') ?? 'ranked';
const RANKINGS: Record<string, Pick<CompletionResult, 'ranked' | 'casual' | 'unrankedReason' | 'rank'>> = {
  casual: { ranked: true, casual: true, unrankedReason: null, rank: 2 },
  hidden: { ranked: false, casual: false, unrankedReason: 'hidden_information', rank: null },
  late: { ranked: false, casual: false, unrankedReason: 'late', rank: null },
  practice: { ranked: false, casual: false, unrankedReason: 'practice', rank: 2 },
};
const ranking = RANKINGS[boardKind] ?? { ranked: true, casual: false, unrankedReason: null, rank: 2 };
function mockBoard(gameId: string, score: number): Leaderboard {
  const entry = (rank: number, externalUserId: string, username: string | undefined, points: number) => ({ rank, externalUserId, username, score: points, achievedAt: '', gameId });
  const base = { gameId, period: 'all_time' as const, totalPlayers: 4, soloRanking: 'yes' as 'yes' | 'casual' | 'no', casual: false };
  // Three players on the same score (one of them unnamed), and the player far down the board.
  if (boardKind === 'ties') {
    const entries = [entry(1, 'u_amara', 'Amara', score + 5), entry(2, 'u_ada', 'Ada', score), entry(2, 'u_bayo', 'Bayo', score), entry(2, 'u_7f3a9c', undefined, score)];
    return { ...base, entries, you: entries[1] };
  }
  if (boardKind === 'outside') {
    const entries = Array.from({ length: 10 }, (_, i) => entry(i + 1, `u_${i}`, `Player ${i + 1}`, score + 100 - i));
    return { ...base, totalPlayers: 60, entries, you: entry(47, 'u_ada', 'Ada', score) };
  }
  if (boardKind === 'hidden') return { ...base, totalPlayers: 0, soloRanking: 'no', entries: [] };
  return {
    ...base,
    ...(boardKind === 'casual' ? { soloRanking: 'casual' as const, casual: true } : {}),
    entries: [entry(1, 'u_amara', 'Amara', Math.max(1450, score + 1)), entry(2, 'u_ada', 'Ada', score), entry(3, 'u_bayo', 'Bayo', 610), entry(4, 'u_chidi', 'Chidi', 480)],
  };
}

/** Stand-in for the platform API: /complete replays the log with the real engine, like the server. */
function mockFetch(gameId: string): typeof fetch {
  const plugin = allGames.find((g) => g.rules.gameId === gameId)!;
  let config = plugin.rules.parseConfig(configFor(gameId));
  let lastScore = 0;
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  return async (input, init) => {
    const url = String(input);
    if (url.endsWith('/play') || url.endsWith('/start')) {
      if (url.endsWith('/play')) config = plugin.rules.parseConfig({ ...configFor(gameId), ...picked });
      const play: PlayInfo = {
        sessionId: 'sess_demo',
        gameId,
        rulesVersion: plugin.rules.rulesVersion,
        seed: 'playground',
        config: config as Record<string, unknown>,
        status: 'active',
        displayName: 'Ada',
        contextId: 'group:1',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        startedAt: null,
        serverNow: new Date().toISOString(),
      };
      return json(play);
    }
    if (url.endsWith('/complete')) {
      await new Promise((r) => setTimeout(r, 600));
      const { log } = JSON.parse(String(init?.body));
      const outcome = replay(plugin.rules, { seed: 'playground', config, log });
      lastScore = outcome.score;
      const result: CompletionResult = {
        sessionId: 'sess_demo',
        gameId,
        status: 'verified',
        valid: outcome.flags.length === 0,
        score: outcome.score,
        durationMs: outcome.activeMs,
        result: outcome.result as Record<string, unknown>,
        flags: outcome.flags,
        rejectCode: null,
        ...ranking,
        completedAt: new Date().toISOString(),
        progress: { streak: 1, bestStreak: 4, xp: 130, xpGained: 30, level: 2, levelUp: false, xpToNextLevel: 70, personalBest: true, achievements: [{ id: 'first_game', gameId, name: 'First game', description: 'Finish a game' }] },
      };
      return json(result);
    }
    if (url.includes('/leaderboard') && boardKind === 'fails' && !(window as unknown as { boardWorks?: boolean }).boardWorks) return json({ error: 'Something went wrong' }, 500);
    if (url.includes('/leaderboard')) return json(mockBoard(gameId, lastScore));
    return json({ error: 'not found' }, 404);
  };
}

const sampleTournament = sampleTournaments[(params.get('t') ?? 'semis') as keyof typeof sampleTournaments] ?? sampleTournaments.semis;
const sampleYou = params.get('you') ?? 'chidi';

/** ?view=board: what a host's own backend would pass on. The week fails until window.boardWorks. */
const asked: LeaderboardPeriod[] = [];
(window as unknown as { boardAsked: typeof asked }).boardAsked = asked;
const DOT = (fill: string) => `${window.location.origin}/avatar-${fill}.svg`;
function hostBoard(period: LeaderboardPeriod): Leaderboard {
  const entry = (rank: number, externalUserId: string, username: string | undefined, score: number, avatarUrl: string | null = null) => ({ rank, externalUserId, username, score, avatarUrl, achievedAt: '', gameId: 'game_ayo_001' });
  const base = { gameId: 'game_ayo_001', period, totalPlayers: 60, soloRanking: 'yes' as const, casual: false };
  if (period === 'today') return { ...base, totalPlayers: 0, entries: [] };
  if (period === 'this_week') return { ...base, entries: [entry(1, 'u_bayo', 'Bayo', 320), entry(2, 'u_ada', 'Ada', 300, DOT('ok'))] };
  return { ...base, entries: [entry(1, 'u_amara', 'Amara Okafor-Williams of the very long name', 1450, DOT('ok')), entry(2, 'u_bayo', 'Bayo', 900, DOT('missing')), entry(3, 'u_7f3a9c', undefined, 610)], you: entry(47, 'u_ada', 'Ada', 120, DOT('ok')) };
}
const loadBoard = async (period: LeaderboardPeriod) => {
  asked.push(period);
  await new Promise((r) => setTimeout(r, 150));
  if (period === 'this_week' && !(window as unknown as { boardWorks?: boolean }).boardWorks) throw new Error('Something went wrong');
  return hostBoard(period);
};
const hostBoardProps = params.get('from') === 'given' ? { board: hostBoard('all_time') } : { loadBoard, you: 'u_ada' };

function WebApp() {
  if (view === 'board') {
    return (
      <Web.SageGameProvider games={Web.allGames} theme={theme} reduceMotion={reduceMotion} graphics={webGraphics}>
        <div style={{ maxWidth: 480, margin: '0 auto', padding: 16, boxSizing: 'border-box', minHeight: '100vh', background: theme.colors.background }}>
          <Web.LeaderboardList {...hostBoardProps} />
        </div>
      </Web.SageGameProvider>
    );
  }
  if (view === 'tournament') {
    return (
      <Web.SageGameProvider games={Web.allGames} theme={theme} reduceMotion={reduceMotion} graphics={webGraphics}>
        <div style={{ maxWidth: params.get('wide') ? 'none' : 480, margin: '0 auto', minHeight: '100vh', background: theme.colors.background }}>
          <Web.TournamentBracket tournament={sampleTournament} you={sampleYou} refreshMs={0} onPlay={() => undefined} onOpenGame={() => undefined} />
        </div>
      </Web.SageGameProvider>
    );
  }
  const plugins = { memory: Web.memoryMatch, quiz: Web.quizMaster, sudoku: Web.sudoku, wordsearch: Web.wordSearch, wordrush: Web.wordRush, ayo: Web.ayo, draughts: Web.draughts, whot: Web.whot, tsoro: Web.tsoroYematatu, dara: Web.dara, mora: Web.morabaraba, tsoro4: Web.tsoro, fano: Web.fanorona };
  if (view === 'launcher') {
    const gameId = params.get('game') ?? 'game_memory_001';
    return (
      <Web.SageGameProvider games={webLauncherGames} theme={theme} reduceMotion={reduceMotion} graphics={webGraphics} baseUrl="https://mock" fetch={mockFetch(gameId)}>
        <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: theme.colors.background }}>
          {crashLimit > 0 && <HostHeader />}
          <Web.GameLauncher
            onCrash={onCrash}
            getSession={mockSession}
            gameOptions
            onClose={() => undefined}
            reviewBeforeResult={params.get('review') !== '0'}
          />
        </div>
      </Web.SageGameProvider>
    );
  }
  const plugin = plugins[view as keyof typeof plugins] ?? Web.memoryMatch;
  const config = localConfig();
  return (
    <Web.SageGameProvider games={Web.allGames} theme={theme} reduceMotion={reduceMotion} graphics={webGraphics}>
      <div style={{ maxWidth: params.get('wide') ? 'none' : 480, margin: '0 auto', minHeight: '100vh', background: theme.colors.background }}>
        <Web.GamePreview plugin={plugin} seed={params.get('seed') ?? 'playground'} config={config} />
      </div>
    </Web.SageGameProvider>
  );
}

/**
 * ?view=battle: every player of one match side by side (needs tools/playground/battle-server.mjs).
 * Add &sdk=web for the web launcher, &game=<gameId>, &players=<n>, &kind=turns for Play a friend.
 */
function BattleApp() {
  const [battle, setBattle] = useState<{ seats: { matchId: string; playerToken: string }[]; names: string[]; watchToken?: string } | null>(null);
  const [closed, setClosed] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch('http://127.0.0.1:4100/dev/battle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId: params.get('game') ?? 'game_memory_001', players: Number(params.get('players') ?? 2), kind: params.get('kind') ?? undefined, watch: params.get('watch') === '1' }),
    })
      .then((r) => r.json())
      .then(setBattle)
      .catch(() => setError('Start the battle server: node tools/playground/battle-server.mjs'));
  }, []);
  if (error) return <p style={{ padding: 16 }}>{error}</p>;
  if (!battle) return <p style={{ padding: 16 }}>Setting up battle…</p>;
  const base = 'http://127.0.0.1:4100';
  const turns = params.get('kind') === 'turns';
  return (
    <div style={{ display: 'flex', gap: 2, background: '#333', minHeight: '100vh' }}>
      {[...battle.seats, ...(battle.watchToken ? [null] : [])].map((seat, i) => {
        // The last column, with no seat, is somebody watching.
        const who = {
          ...(seat ? { seat } : { watchToken: battle.watchToken }),
          onCrash,
          ...(params.get('close') ? { onClose: () => setClosed((c) => [...c, i]), closeButton: params.get('close') !== 'own' } : {}),
        };
        return (
          <div key={seat?.playerToken ?? 'watcher'} data-testid={`player-${i}`} style={{ flex: 1, minWidth: 0, height: '100vh', display: 'flex', flexDirection: 'column' }}>
            <SeatContext.Provider value={i}>
              {closed.includes(i) ? (
                <button data-testid={`reopen-${i}`} onClick={() => setClosed((c) => c.filter((x) => x !== i))}>Open the game again</button>
              ) : web ? (
                <Web.SageGameProvider games={webLauncherGames} theme={theme} reduceMotion={reduceMotion} graphics={webGraphics} baseUrl={base}>
                  {turns ? <Web.TurnGame {...who} /> : <Web.MatchLauncher seat={seat!} onCrash={onCrash} style={{ minHeight: '100vh' }} />}
                </Web.SageGameProvider>
              ) : (
                <SageGameProvider games={launcherGames} theme={theme} reduceMotion={reduceMotion} graphics={nativeGraphics} baseUrl={base}>
                  {turns ? <TurnGame {...who} /> : <MatchLauncher seat={seat!} onCrash={onCrash} />}
                </SageGameProvider>
              )}
            </SeatContext.Provider>
          </div>
        );
      })}
    </div>
  );
}

/** Notes a crash (for robust.mjs) and carries on with the next game. */
class NoteCrash extends React.Component<{ name: string; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    ((window as unknown as { crashes?: string[] }).crashes ??= []).push(`${this.props.name}: ${error.message}`);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** ?view=auto: every game plays its first moves at full size, one after another. */
function AutoPlay({ games }: { games: GamePlugin[] }) {
  const [at, setAt] = useState({ game: 0, step: 0 });
  const plugin = games[at.game];
  const states = React.useMemo(() => (plugin ? statesDuringPlay(plugin.rules, 'views', {}, 12) : []), [plugin]);
  useEffect(() => {
    if (!plugin) return;
    const id = setTimeout(() => setAt(at.step < states.length ? { ...at, step: at.step + 1 } : { game: at.game + 1, step: 0 }), 40);
    return () => clearTimeout(id);
  }, [at, plugin, states]);
  if (!plugin) return <p data-testid="auto-done">{games.length} games played</p>;
  // One step past the last state shows the finished board.
  const ended = at.step >= states.length;
  return (
    <NoteCrash key={plugin.rules.gameId} name={plugin.rules.gameId}>
      <plugin.View state={states[Math.min(at.step, states.length - 1)]} dispatch={() => undefined} elapsedMs={at.step * 3000} paused={false} ended={ended} theme={theme} labels={defaultLabels} />
    </NoteCrash>
  );
}

function AutoApp() {
  const column = { width: 390, margin: '0 auto', padding: 16, boxSizing: 'border-box', background: theme.colors.background } as const;
  return (
    <div className="sg-root" style={column}>
      {web ? (
        <Web.SageGameProvider games={Web.allGames} theme={theme} reduceMotion={reduceMotion} graphics={webGraphics}>
          <AutoPlay games={Web.allGames} />
        </Web.SageGameProvider>
      ) : (
        <SageGameProvider games={allGames} theme={theme} reduceMotion={reduceMotion} graphics={nativeGraphics}>
          <AutoPlay games={allGames} />
        </SageGameProvider>
      )}
    </div>
  );
}

function App() {
  if (view === 'auto') return <AutoApp />;
  if (view === 'battle') return <BattleApp />;
  if (web) return <WebApp />;
  if (view === 'board') {
    return (
      <SageGameProvider games={allGames} theme={theme} reduceMotion={reduceMotion} graphics={nativeGraphics}>
        <View style={{ padding: 16, minHeight: '100%' as unknown as number, backgroundColor: theme.colors.background }}>
          <LeaderboardList {...hostBoardProps} />
        </View>
      </SageGameProvider>
    );
  }
  if (view === 'tournament') {
    return (
      <SageGameProvider games={allGames} theme={theme} reduceMotion={reduceMotion} graphics={nativeGraphics}>
        <View style={{ height: '100vh' as unknown as number, backgroundColor: theme.colors.background }}>
          <TournamentBracket tournament={sampleTournament} you={sampleYou} refreshMs={0} onPlay={() => undefined} onOpenGame={() => undefined} />
        </View>
      </SageGameProvider>
    );
  }
  if (view === 'launcher') {
    const gameId = params.get('game') ?? 'game_memory_001';
    return (
      <SageGameProvider games={launcherGames} theme={theme} reduceMotion={reduceMotion} graphics={nativeGraphics} baseUrl="https://mock" fetch={mockFetch(gameId)}>
        <View style={{ height: '100%' as unknown as number }}>
          {crashLimit > 0 && <HostHeader />}
          <GameLauncher
            onCrash={onCrash}
            getSession={mockSession}
            gameOptions
            onClose={() => undefined}
            reviewBeforeResult={params.get('review') !== '0'}
          />
        </View>
      </SageGameProvider>
    );
  }
  const plugin = previews[view as keyof typeof previews] ?? memoryMatch;
  const config = localConfig();
  return (
    <SageGameProvider games={allGames} theme={theme} reduceMotion={reduceMotion} graphics={nativeGraphics}>
      <View style={{ minHeight: '100%' as unknown as number, backgroundColor: theme.colors.background }}>
        <GamePreview plugin={plugin} seed={params.get('seed') ?? 'playground'} config={config} />
      </View>
    </SageGameProvider>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
