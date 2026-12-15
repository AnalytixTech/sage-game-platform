import React, { ReactNode } from 'react';
import { LayoutChangeEvent, Text, View } from 'react-native';
import { SageLabels, SageTheme } from '@sagegames/react-headless';
import { Pop, SIDE_PANEL, typeStyle } from '../../ui/primitives';

/**
 * The frame shared by the grid games (Tic-Tac-Toe, Five in a Row, Drop Four, Reversi, Dots and
 * Boxes, Hex): stats, the status line and the board, stacked in portrait and side by side in
 * landscape (as in Dara).
 */

/** The level's name, from the labels when they have one. */
export const levelName = (labels: SageLabels, level: string) => labels.choiceNames?.[`level.${level}`] ?? level;

/** The board's width for the room, `aspect` being its height over its width. */
export const fitWidth = (room: { width: number; height: number }, aspect = 1) => Math.max(1, Math.round(Math.min(room.width, room.height / aspect)));

export interface GridShellProps {
  theme: SageTheme;
  room: { wide: boolean; onLayout: (e: LayoutChangeEvent) => void };
  stats: ReactNode;
  status: string | null;
  urgent?: boolean;
  statusKey?: unknown;
  board: ReactNode;
  actions?: ReactNode;
}

export function GridShell({ theme, room, stats, status, urgent, statusKey, board, actions }: GridShellProps) {
  const c = theme.colors;
  const statsEl = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>{stats}</View>
  );
  const statusEl = status ? (
    <Pop trigger={statusKey ?? null}>
      <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: urgent ? c.warning : c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
        {status}
      </Text>
    </Pop>
  ) : null;
  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {statsEl}
          {statusEl}
          {actions}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {statsEl}
      {statusEl}
      {board}
      {actions}
    </View>
  );
}
