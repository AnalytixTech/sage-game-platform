import React, { createContext, ReactNode, useContext, useEffect, useMemo } from 'react';
import { CompletionResult } from '@sagegames/types';
import { flushPendingResults, PendingStore, SageGameClient } from '@sagegames/core';
import { FeedbackAdapter } from './feedback';
import { defaultLabels, SageLabels } from './labels';
import { GamePlugin } from './plugin';
import { arcadeTheme } from './presets';
import type { SlotComponents, SlotStyles } from './slots';
import { mergeTheme, PartialTheme, resolveTheme, SageTheme } from './theme';

export interface SageContextValue {
  client: SageGameClient;
  plugins: Map<string, GamePlugin>;
  theme: SageTheme;
  labels: SageLabels;
  pendingStore?: PendingStore;
  feedback?: FeedbackAdapter;
  /** Forced motion setting; undefined follows the OS "reduce motion" setting. */
  reduceMotion?: boolean;
  components?: Partial<SlotComponents>;
  slotStyles?: SlotStyles;
  onWordDefinition?: (info: { gameId: string; word: string }) => void;
}

const SageContext = createContext<SageContextValue | null>(null);

export interface SageGameProviderProps {
  children: ReactNode;
  /** Games this app can render (the UI packages export `allGames`). */
  games: GamePlugin[];
  /** SageGames API origin. */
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
  /** true: no motion; false: always animate; undefined (default): follow the OS setting. */
  reduceMotion?: boolean;
  /** Replace pieces of the UI everywhere (Button, IntroCard, ResultHero, LeaderboardRow, Countdown). */
  components?: Partial<SlotComponents>;
  /** Extra styles for named parts (button, card, chip, header, intro, resultHero…). */
  slotStyles?: SlotStyles;
  /** Called whenever a Word Search definition opens (analytics, text-to-speech…). */
  onWordDefinition?: (info: { gameId: string; word: string }) => void;
}

export function SageGameProvider({
  children,
  games,
  baseUrl,
  theme = arcadeTheme,
  themeOverrides,
  labels,
  pendingStore,
  onPendingResult,
  fetch: fetchImpl,
  feedback,
  reduceMotion,
  components,
  slotStyles,
  onWordDefinition,
}: SageGameProviderProps) {
  const client = useMemo(() => new SageGameClient({ baseUrl, fetch: fetchImpl }), [baseUrl, fetchImpl]);
  // Keyed on the game ids, so an inline `games={[...]}` array doesn't rebuild the map every render.
  const gameKey = games.map((g) => `${g.rules.gameId}@${g.rules.rulesVersion}`).join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const plugins = useMemo(() => new Map(games.map((g) => [g.rules.gameId, g])), [gameKey]);
  const themeKey = JSON.stringify(themeOverrides ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mergedTheme = useMemo(() => mergeTheme(resolveTheme(theme as PartialTheme, arcadeTheme), themeOverrides), [theme, themeKey]);
  const labelsKey = JSON.stringify(labels ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mergedLabels = useMemo(() => ({ ...defaultLabels, ...labels }), [labelsKey]);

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

  const value = useMemo<SageContextValue>(
    () => ({ client, plugins, theme: mergedTheme, labels: mergedLabels, pendingStore, feedback, reduceMotion, components, slotStyles, onWordDefinition }),
    [client, plugins, mergedTheme, mergedLabels, pendingStore, feedback, reduceMotion, components, slotStyles, onWordDefinition]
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
