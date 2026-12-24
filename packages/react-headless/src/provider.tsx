import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CompletionResult } from '@sagegames/types';
import { DEFAULT_BASE_URL, flushPendingResults, PendingStore, SageGameClient } from '@sagegames/core';
import { devWarn } from './devWarn';
import { FeedbackAdapter } from './feedback';
import type { GraphicsConfig } from './graphics';
import { defaultLabels, SageLabels } from './labels';
import { GamePlugin } from './plugin';
import { arcadeTheme } from './presets';
import type { SlotComponents, SlotStyles } from './slots';
import { mergeTheme, PartialTheme, resolveTheme, SageTheme } from './theme';

/** Loads one game's plugin on demand, e.g. () => import('@sagegames/react/plugins/wordRush'). */
export type GameLoader = () => Promise<GamePlugin | { default: GamePlugin }>;

export interface SageContextValue {
  client: SageGameClient;
  /** Games ready to render: `games`, plus lazy games once loaded. */
  plugins: Map<string, GamePlugin>;
  /** Whether this app can play a game (loaded or loadable). */
  hasGame: (gameId: string) => boolean;
  /** The game's plugin, loading it first when it's one of `lazyGames`. */
  loadPlugin: (gameId: string) => Promise<GamePlugin | undefined>;
  /** Load every lazy game (battles do this before connecting). */
  loadAllPlugins: () => Promise<void>;
  theme: SageTheme;
  labels: SageLabels;
  pendingStore?: PendingStore;
  feedback?: FeedbackAdapter;
  /** Forced motion setting; undefined follows the OS "reduce motion" setting. */
  reduceMotion?: boolean;
  /** The player's own animations choice: true on, false off, null (default) follows the device. */
  animations: boolean | null;
  /** Change and remember the player's animations choice (null goes back to the device setting). */
  setAnimations: (on: boolean | null) => void;
  components?: Partial<SlotComponents>;
  slotStyles?: SlotStyles;
  onWordDefinition?: (info: { gameId: string; word: string }) => void;
  graphics?: GraphicsConfig;
  /** Level `auto` found this device too slow for rich graphics. */
  graphicsSlow: boolean;
  reportSlowGraphics: () => void;
  /** Inside rich graphics: pieces lift and settle as they move. */
  lively?: boolean;
}

/** Internal: read it with useSage(). */
export const SageContext = createContext<SageContextValue | null>(null);

/** Where a player's animations choice is kept in the store. */
export function animationsPrefKey(playerKey?: string): string {
  return `sagegames:pref:animations:${playerKey ? encodeURIComponent(playerKey) : 'device'}`;
}

/** A player's remembered animations choice (null: none, follow the device). */
export async function loadAnimationsChoice(store: PendingStore, playerKey?: string): Promise<boolean | null> {
  const raw = await store.getItem(animationsPrefKey(playerKey));
  return raw === 'on' ? true : raw === 'off' ? false : null;
}

/** Remember a player's animations choice (null forgets it). */
export async function saveAnimationsChoice(store: PendingStore, playerKey: string | undefined, on: boolean | null): Promise<void> {
  const key = animationsPrefKey(playerKey);
  if (on === null) await store.removeItem(key);
  else await store.setItem(key, on ? 'on' : 'off');
}

export interface SageGameProviderProps {
  children: ReactNode;
  /** Games this app can render (the UI packages export `allGames`). */
  games: GamePlugin[];
  /**
   * Games whose code loads only when a player opens one, keyed by game id, so the app's first
   * download stays small: { game_word_001: () => import('@sagegames/react/plugins/wordRush') }.
   */
  lazyGames?: Record<string, GameLoader>;
  /** SageGames API origin. Without it the hosted platform is used, with a reminder in development. */
  baseUrl?: string;
  /**
   * Base theme: a preset (arcadeTheme — the default —, darkNavyTheme, lightTheme, minimalTheme),
   * createTheme({ brand }), or any partial theme (missing tokens are filled in).
   */
  theme?: SageTheme | PartialTheme;
  themeOverrides?: PartialTheme;
  labels?: Partial<SageLabels>;
  /**
   * Keeps unsent results across app restarts (AsyncStorage, localStorage…). Every saved result is
   * sent when the provider mounts, so a game finished offline counts even if it isn't reopened.
   */
  pendingStore?: PendingStore;
  /** Called with each saved result the server accepted when the provider sent it on start. */
  onPendingResult?: (result: CompletionResult) => void;
  fetch?: typeof fetch;
  /** Haptics and sounds (e.g. expoHapticsFeedback(Haptics)). Nothing plays without one. */
  feedback?: FeedbackAdapter;
  /**
   * Host override for motion. true: no motion; false: always animate; undefined (default): the
   * player's own choice (the Animations switch), else the OS "reduce motion" setting.
   */
  reduceMotion?: boolean;
  /**
   * Who is playing, so each player's choices (such as animations on or off) are remembered for
   * them in `pendingStore`. Without it the choice is remembered for this device.
   */
  playerKey?: string;
  /** Called when the player switches animations on or off (null: back to the device setting). */
  onAnimationsChange?: (on: boolean | null) => void;
  /** Replace pieces of the UI everywhere (Button, IntroCard, ResultHero, LeaderboardRow, Countdown). */
  components?: Partial<SlotComponents>;
  /** Extra styles for named parts (button, card, chip, header, intro, resultHero…). */
  slotStyles?: SlotStyles;
  /** Called whenever a Word Search definition opens (analytics, text-to-speech…). */
  onWordDefinition?: (info: { gameId: string; word: string }) => void;
  /**
   * How games are drawn. Without it they keep the classic look:
   * graphics={{ level: 'rich', art: richArt, accent: '#e11d48' }} with `richArt` from @sagegames/art.
   */
  graphics?: GraphicsConfig;
}

export function SageGameProvider({
  children,
  games,
  lazyGames,
  baseUrl,
  theme = arcadeTheme,
  themeOverrides,
  labels,
  pendingStore,
  onPendingResult,
  fetch: fetchImpl,
  feedback,
  reduceMotion,
  playerKey,
  onAnimationsChange,
  components,
  slotStyles,
  onWordDefinition,
  graphics,
}: SageGameProviderProps) {
  useEffect(() => {
    if (baseUrl) return;
    devWarn('baseUrl', `No baseUrl given, so games connect to ${DEFAULT_BASE_URL}. Pass baseUrl to <SageGameProvider> to use your own SageGames server, or that address if it is the one you mean.`);
  }, [baseUrl]);
  const client = useMemo(() => new SageGameClient({ baseUrl, fetch: fetchImpl }), [baseUrl, fetchImpl]);
  // Keyed on the game ids, so an inline `games={[...]}` array doesn't rebuild the map every render.
  const gameKey = games.map((g) => `${g.rules.gameId}@${g.rules.rulesVersion}`).join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const basePlugins = useMemo(() => new Map(games.map((g) => [g.rules.gameId, g])), [gameKey]);
  const [loaded, setLoaded] = useState<GamePlugin[]>([]);
  const plugins = useMemo(() => {
    if (!loaded.length) return basePlugins;
    const all = new Map(basePlugins);
    for (const p of loaded) if (!all.has(p.rules.gameId)) all.set(p.rules.gameId, p);
    return all;
  }, [basePlugins, loaded]);
  const pluginsRef = useRef(plugins);
  pluginsRef.current = plugins;
  const lazyRef = useRef(lazyGames);
  lazyRef.current = lazyGames;
  const loading = useRef(new Map<string, Promise<GamePlugin | undefined>>());
  const loadPlugin = useCallback(async (gameId: string): Promise<GamePlugin | undefined> => {
    const ready = pluginsRef.current.get(gameId);
    if (ready) return ready;
    const loader = lazyRef.current?.[gameId];
    if (!loader) return undefined;
    let pending = loading.current.get(gameId);
    if (!pending) {
      pending = loader().then((m) => {
        const plugin = 'default' in m ? m.default : m;
        setLoaded((list) => [...list, plugin]);
        return plugin;
      });
      pending.catch(() => loading.current.delete(gameId));
      loading.current.set(gameId, pending);
    }
    return pending;
  }, []);
  const loadAllPlugins = useCallback(async () => {
    await Promise.all(Object.keys(lazyRef.current ?? {}).map((id) => loadPlugin(id)));
  }, [loadPlugin]);
  const lazyKey = Object.keys(lazyGames ?? {}).sort().join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hasGame = useCallback((gameId: string) => plugins.has(gameId) || !!lazyRef.current?.[gameId], [plugins, lazyKey]);
  const themeKey = JSON.stringify(themeOverrides ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mergedTheme = useMemo(() => mergeTheme(resolveTheme(theme as PartialTheme, arcadeTheme), themeOverrides), [theme, themeKey]);
  const labelsKey = JSON.stringify(labels ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mergedLabels = useMemo(() => ({ ...defaultLabels, ...labels }), [labelsKey]);

  // Keyed on the settings themselves, so an inline `graphics={{…}}` doesn't redraw every board.
  const graphicsKey = JSON.stringify({ ...graphics, art: undefined });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const settledGraphics = useMemo(() => graphics, [graphicsKey, graphics?.art]);
  const [graphicsSlow, setGraphicsSlow] = useState(false);
  const reportSlowGraphics = useCallback(() => setGraphicsSlow(true), []);

  // Send results saved while offline, once per client and store.
  useEffect(() => {
    if (!pendingStore) return;
    let cancelled = false;
    flushPendingResults({ client, store: pendingStore })
      .then((r) => {
        if (!cancelled) r.sent.forEach((result) => onPendingResult?.(result));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, pendingStore]);

  // The player's animations choice, remembered per player in the store.
  const [animations, setAnimationsState] = useState<boolean | null>(null);
  useEffect(() => {
    setAnimationsState(null);
    if (!pendingStore) return;
    let cancelled = false;
    loadAnimationsChoice(pendingStore, playerKey)
      .then((on) => {
        if (!cancelled && on !== null) setAnimationsState(on);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pendingStore, playerKey]);
  const changeRef = useRef(onAnimationsChange);
  changeRef.current = onAnimationsChange;
  const setAnimations = useCallback(
    (on: boolean | null) => {
      setAnimationsState(on);
      changeRef.current?.(on);
      if (pendingStore) saveAnimationsChoice(pendingStore, playerKey, on).catch(() => undefined);
    },
    [pendingStore, playerKey]
  );

  const value = useMemo<SageContextValue>(
    () => ({
      client,
      plugins,
      hasGame,
      loadPlugin,
      loadAllPlugins,
      theme: mergedTheme,
      labels: mergedLabels,
      pendingStore,
      feedback,
      reduceMotion,
      animations,
      setAnimations,
      components,
      slotStyles,
      onWordDefinition,
      graphics: settledGraphics,
      graphicsSlow,
      reportSlowGraphics,
    }),
    [client, plugins, hasGame, loadPlugin, loadAllPlugins, mergedTheme, mergedLabels, pendingStore, feedback, reduceMotion, animations, setAnimations, components, slotStyles, onWordDefinition, settledGraphics, graphicsSlow, reportSlowGraphics]
  );
  return <SageContext.Provider value={value}>{children}</SageContext.Provider>;
}

/** The provider's value, or null outside a provider (for hooks that also work standalone). */
export function useSageOptional(): SageContextValue | null {
  return useContext(SageContext);
}

export function useSage(): SageContextValue {
  const ctx = useContext(SageContext);
  if (!ctx) throw new Error('SageGames components must be inside <SageGameProvider>');
  return ctx;
}
