/**
 * What runs inside a device preview: the real games from @sagegames/react, in a page of their own so
 * they measure the device's screen and not the portal's. Games play locally or against a pretend
 * server that replays the moves with the real engine, so nothing is sent anywhere and no key is needed.
 */
import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { allGames, GameLauncher, GamePreview, SageGameProvider } from '@sagegames/react';
import { replay } from '@sagegames/engine';
import type { CompletionResult, PlayInfo } from '@sagegames/types';
import { PreviewRequest, readRequest, readyMessage } from './message';
import { buildTheme } from './theme';

/** Sudoku starts small, so a phone preview is easy to try. */
const configFor = (gameId: string): Record<string, unknown> => (gameId === 'game_sudoku_001' ? { variant: '6x6' } : {});

/** A stand-in for the platform API: /play, /start, /complete (replayed with the real engine), /leaderboard. */
function mockFetch(gameId: string, seed: string): typeof fetch {
  const plugin = allGames.find((g) => g.rules.gameId === gameId)!;
  const config = plugin.rules.parseConfig(configFor(gameId));
  let lastScore = 0;
  const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  return async (input, init) => {
    const url = String(input);
    if (url.endsWith('/play') || url.endsWith('/start')) {
      const play: PlayInfo = {
        sessionId: 'sess_preview',
        gameId,
        rulesVersion: plugin.rules.rulesVersion,
        seed,
        config: config as Record<string, unknown>,
        status: 'active',
        displayName: 'You',
        contextId: null,
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        startedAt: null,
        serverNow: new Date().toISOString(),
      };
      return reply(play);
    }
    if (url.endsWith('/complete')) {
      await new Promise((r) => setTimeout(r, 700));
      const { log } = JSON.parse(String(init?.body));
      const outcome = replay(plugin.rules, { seed, config, log });
      lastScore = outcome.score;
      const result: CompletionResult = {
        sessionId: 'sess_preview',
        gameId,
        status: 'verified',
        valid: true,
        score: outcome.score,
        durationMs: outcome.activeMs,
        result: outcome.result as Record<string, unknown>,
        flags: [],
        rejectCode: null,
        rank: 2,
        completedAt: new Date().toISOString(),
      };
      return reply(result);
    }
    if (url.includes('/leaderboard')) {
      const entry = (rank: number, name: string, score: number) => ({ rank, externalUserId: name, username: name, score, achievedAt: '', gameId });
      const you = entry(2, 'You', lastScore);
      return reply({ gameId, period: 'all_time', totalPlayers: 4, entries: [entry(1, 'Amara', Math.max(1450, lastScore + 1)), you, entry(3, 'Bayo', 610), entry(4, 'Chidi', 480)], you });
    }
    return new Response('{}', { status: 404 });
  };
}

function Preview({ request }: { request: PreviewRequest }) {
  const { gameId, view, run } = request;
  const [again, setAgain] = useState(0);
  const themeKey = JSON.stringify(request.theme);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const theme = useMemo(() => buildTheme(request.theme), [themeKey]);
  const plugin = allGames.find((g) => g.rules.gameId === gameId) ?? allGames[0];
  const id = plugin.rules.gameId;
  const fetchImpl = useMemo(() => mockFetch(id, run), [id, run]);
  useEffect(() => {
    document.body.style.background = theme.colors.background;
    // Scrollbars and form controls inside the screen follow the game's theme, not the portal's.
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(theme.colors.background.slice(i, i + 2), 16));
    document.documentElement.style.colorScheme = r * 0.3 + g * 0.59 + b * 0.11 > 140 ? 'light' : 'dark';
  }, [theme]);
  return (
    <SageGameProvider key={`${id}-${run}-${again}`} games={allGames} theme={theme} baseUrl="https://preview.sagegames.local" fetch={fetchImpl}>
      {view === 'flow' ? (
        <GameLauncher session={{ sessionId: 'sess_preview', sessionToken: 'stk_preview' }} onClose={() => setAgain((n) => n + 1)} style={{ minHeight: '100vh' }} />
      ) : (
        <GamePreview plugin={plugin} seed={run} config={configFor(id)} />
      )}
    </SageGameProvider>
  );
}

function PreviewApp() {
  const [request, setRequest] = useState<PreviewRequest | null>(null);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const next = readRequest(e.data);
      if (next) setRequest(next);
    };
    window.addEventListener('message', onMessage);
    window.parent.postMessage(readyMessage, window.location.origin);
    return () => window.removeEventListener('message', onMessage);
  }, []);
  return request && <Preview request={request} />;
}

export function startPreview(root: HTMLElement) {
  document.documentElement.classList.add('preview-page');
  createRoot(root).render(<PreviewApp />);
}
