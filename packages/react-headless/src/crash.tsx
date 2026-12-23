/**
 * Keeps a crash inside a game from taking the host's screen (and its Back button) down with it.
 * The launchers wrap themselves in one of these; the UI packages draw the fallback.
 */
import React, { Component, ReactNode, useCallback, useRef, useState } from 'react';

/** What `onCrash` receives when a game stops working on screen. */
export interface GameCrash {
  /** The game on screen, or null if it hadn't loaded yet. */
  gameId: string | null;
  error: Error;
}

export type OnCrash = (crash: GameCrash) => void;

interface BoundaryProps {
  children: ReactNode;
  onError: (error: Error) => void;
  fallback: (retry: () => void) => ReactNode;
  /** When this changes (the launcher moved on to another screen), a crash is forgotten. */
  resetKey?: string;
}

interface BoundaryState {
  error: Error | null;
  resetKey?: string;
}

export class CrashBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(thrown: unknown): Partial<BoundaryState> {
    return { error: thrown instanceof Error ? thrown : new Error(String(thrown)) };
  }

  static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState): Partial<BoundaryState> | null {
    return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey };
  }

  componentDidCatch(thrown: unknown): void {
    this.props.onError(thrown instanceof Error ? thrown : new Error(String(thrown)));
  }

  retry = (): void => this.setState({ error: null });

  render(): ReactNode {
    return this.state.error ? this.props.fallback(this.retry) : this.props.children;
  }
}

/** A crash this soon after "Try again" means drawing the same screen won't help. */
const AGAIN_MS = 5000;

export interface CrashGuard {
  /** Wrap what the launcher shows. Its first "Try again" draws the same game again, moves kept. */
  guard: (body: ReactNode, screen: string, gameId: string | null, onCrashed?: () => void) => ReactNode;
}

/**
 * Runs a launcher inside a crash boundary. `render` gets a guard for the launcher's own screen, so
 * "Try again" can redraw the game where it was; if it crashes straight away again (or the launcher
 * itself crashed), "Try again" starts the launcher over.
 */
export function CrashSafe({ onCrash, fallback, render }: { onCrash?: OnCrash; fallback: (retry: () => void) => ReactNode; render: (guard: CrashGuard) => ReactNode }) {
  const [run, setRun] = useState(0);
  const callback = useRef(onCrash);
  callback.current = onCrash;
  const lastGame = useRef<string | null>(null);
  const retriedAt = useRef(0);

  const report = useCallback((error: Error, gameId: string | null) => {
    try {
      callback.current?.({ gameId, error });
    } catch {
      // The host's reporter failing must not bring the fallback down.
    }
  }, []);
  const restart = useCallback(() => {
    retriedAt.current = 0;
    setRun((n) => n + 1);
  }, []);

  const guard: CrashGuard['guard'] = (body, screen, gameId, onCrashed) => {
    lastGame.current = gameId;
    return (
      <CrashBoundary
        resetKey={screen}
        onError={(error) => {
          report(error, gameId);
          onCrashed?.();
        }}
        fallback={(redraw) =>
          fallback(() => {
            if (Date.now() - retriedAt.current < AGAIN_MS) return restart();
            retriedAt.current = Date.now();
            redraw();
          })
        }
      >
        {body}
      </CrashBoundary>
    );
  };

  return (
    <CrashBoundary resetKey={String(run)} onError={(error) => report(error, lastGame.current)} fallback={() => fallback(restart)}>
      <React.Fragment key={run}>{render({ guard })}</React.Fragment>
    </CrashBoundary>
  );
}
