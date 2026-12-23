import React, { ReactNode } from 'react';
import { SageLabels, SageTheme } from '@sagegames/react-headless';
import { Pop, row, stack, typeStyle } from '../../ui';
import { BOARD_MIN } from '../views';

/**
 * The frame shared by the grid games (Tic-Tac-Toe, Five in a Row, Drop Four, Reversi, Dots and
 * Boxes, Hex): stats, the status line and the board, stacked on narrow screens and side by side on
 * wide, short ones (as in Dara).
 */

/** The level's name, from the labels when they have one. */
export const levelName = (labels: SageLabels, level: string) => labels.choiceNames?.[`level.${level}`] ?? level;

/**
 * The board's width: as wide as the room allows and no taller than the screen, `aspect` being its
 * height over its width. Before the first measure (and on the server) a phone-sized board is drawn.
 */
export function boardWidth(room: { width: number; height: number }, aspect = 1, fallback = 320): number {
  if (!room.width) return fallback;
  return Math.round(Math.min(room.width, Math.max(BOARD_MIN, room.height) / aspect));
}

export interface GridShellProps {
  theme: SageTheme;
  room: { area: React.RefObject<HTMLDivElement | null>; wide: boolean };
  /** The stats, each a <Stat>; laid out in a row (narrow) or a column (wide). */
  stats: ReactNode;
  status: string | null;
  /** Colour the status line as a warning (a forced move, a pass). */
  urgent?: boolean;
  /** Changes when the status line should pop. */
  statusKey?: unknown;
  board: ReactNode;
  /** A short hint under the status on wide screens (the keys to use). */
  hint?: string;
  /** Buttons under the status (Pop out, Swap). */
  actions?: ReactNode;
}

export function GridShell({ theme, room, stats, status, urgent, statusKey, board, hint, actions }: GridShellProps) {
  const c = theme.colors;
  const wide = room.wide;
  const statsEl = <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>{stats}</div>;
  const statusEl = status ? (
    <Pop trigger={statusKey ?? null}>
      <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: urgent ? c.warning : c.textMuted, textAlign: wide ? 'left' : 'center' }}>
        {status}
      </div>
    </Pop>
  ) : null;
  if (wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        {board}
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          {statsEl}
          {statusEl}
          {actions}
          {hint ? <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{hint}</div> : null}
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {statsEl}
      {statusEl}
      {board}
      {actions}
    </div>
  );
}
