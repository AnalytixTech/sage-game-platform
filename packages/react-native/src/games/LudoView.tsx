import React, { useCallback, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { LUDO_HOME, LUDO_HOME_CELLS, LUDO_SAFE, LUDO_TRACK_CELLS, LUDO_YARD_CORNER, ludoCellOf, ludoHomeCount, LudoState, ludoStartSquare } from '@sagegames/game-ludo';
import {
  alpha,
  findEvent,
  gameAccent,
  GameViewProps,
  LUDO_COLOURS,
  LUDO_ID,
  ludoEvents,
  ludoFrames,
  ludoMovable,
  ludoPlayerName,
  ludoStatus,
  ludoText,
  ludoTokenId,
  ludoTokenName,
  SageTheme,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, Pop, Shake, SIDE_PANEL, squareFit, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { Die } from './Dice';

const BOARD_MAX = 600;
/** The rich design's names for the players' colours. */
const PLAYER_SHADES = ['yours', 'player2', 'player3', 'player4'];
const N = 15;

/** The board drawing (no tokens), built from plain views. */
const LudoBoardArt = React.memo(function LudoBoardArt({ theme, playing, cell }: { theme: SageTheme; playing: readonly number[]; cell: number }) {
  const c = theme.colors;
  const line = alpha(c.text, 0.25);
  const faded = (colour: number) => (playing.includes(colour) ? 1 : 0.35);
  const starts = new Map([0, 1, 2, 3].map((col) => [ludoStartSquare(col), col]));
  const square = (r: number, col: number, fill: string, key: string, opacity = 1, child?: React.ReactNode) => (
    <View key={key} style={{ position: 'absolute', left: col * cell, top: r * cell, width: cell, height: cell, backgroundColor: fill, opacity, borderWidth: 0.5, borderColor: line, alignItems: 'center', justifyContent: 'center' }}>
      {child}
    </View>
  );
  const half = (cell * 3) / 2;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: cell * N, height: cell * N }}>
      {LUDO_YARD_CORNER.map(([r, col], colour) => (
        <View key={`y${colour}`} style={{ position: 'absolute', left: col * cell, top: r * cell, width: cell * 6, height: cell * 6, backgroundColor: LUDO_COLOURS[colour], opacity: faded(colour) }}>
          <View style={{ position: 'absolute', left: cell * 0.9, top: cell * 0.9, width: cell * 4.2, height: cell * 4.2, borderRadius: cell * 0.5, backgroundColor: c.surface }} />
          {[0, 1, 2, 3].map((t) => {
            const [yr, yc] = ludoCellOf(colour, t, -1);
            return (
              <View
                key={t}
                style={{ position: 'absolute', left: (yc - col - 0.55) * cell, top: (yr - r - 0.55) * cell, width: cell * 1.1, height: cell * 1.1, borderRadius: cell, borderWidth: 1, borderColor: LUDO_COLOURS[colour], backgroundColor: alpha(LUDO_COLOURS[colour], 0.25) }}
              />
            );
          })}
        </View>
      ))}
      {LUDO_TRACK_CELLS.map(([r, col], sq) => {
        const start = starts.get(sq);
        const star = LUDO_SAFE.has(sq) && start === undefined ? <Text style={{ color: alpha(c.text, 0.35), fontSize: cell * 0.6 }}>★</Text> : undefined;
        return square(r, col, start !== undefined ? alpha(LUDO_COLOURS[start], 0.85 * faded(start)) : c.surface, `t${sq}`, 1, star);
      })}
      {LUDO_HOME_CELLS.map((cells, colour) => cells.map(([r, col], i) => square(r, col, LUDO_COLOURS[colour], `h${colour}-${i}`, 0.85 * faded(colour))))}
      {/* The centre: four triangles from one bordered box. */}
      <View
        style={{
          position: 'absolute',
          left: 6 * cell,
          top: 6 * cell,
          width: 0,
          height: 0,
          borderTopWidth: half,
          borderBottomWidth: half,
          borderLeftWidth: half,
          borderRightWidth: half,
          borderBottomColor: alpha(LUDO_COLOURS[0], faded(0)),
          borderLeftColor: alpha(LUDO_COLOURS[1], faded(1)),
          borderTopColor: alpha(LUDO_COLOURS[2], faded(2)),
          borderRightColor: alpha(LUDO_COLOURS[3], faded(3)),
        }}
      />
    </View>
  );
});

export function LudoView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<LudoState>) {
  const motion = useMotion();
  const pb = usePlayback(real, ludoFrames, motion.reduced);
  const state = pb.state;
  const text = ludoText(labels);
  const off = !!paused || !!ended || state.over || pb.busy;
  const movable = useMemo(() => (off ? new Set<number>() : ludoMovable(state)), [state, off]);
  const canRoll = !off && state.turn === 0 && state.phase === 'roll';
  const { events, seq } = useGameEvents(state, ludoEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const skin = useSkin(LUDO_ID);
  const accent = skin ? c.primary : gameAccent(theme, LUDO_ID);
  const colourOf = (colour: number) => (skin ? skin.color(PLAYER_SHADES[colour]) : LUDO_COLOURS[colour]);
  const doRoll = useCallback(() => dispatch('ROLL', {}), [dispatch]);
  const doMove = useCallback((token: number) => dispatch('MOVE', { token }), [dispatch]);

  const side = squareFit(room);
  const cell = side / N;
  const status = ludoStatus(state, labels, pb.busy);
  const gained = findEvent(events, 'piecesCaptured');
  const lost = findEvent(events, 'piecesLost');
  const moverColour = colourOf(state.colours[state.turn]);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);

  const crowd = new Map<string, number>();
  const spot = (r: number, col: number) => `${r.toFixed(2)},${col.toFixed(2)}`;
  state.tokens.forEach((ts, p) =>
    ts.forEach((q, t) => {
      if (q < 0 || q === LUDO_HOME) return;
      const key = spot(...(ludoCellOf(state.colours[p], t, q) as [number, number]));
      crowd.set(key, (crowd.get(key) ?? 0) + 1);
    })
  );
  const seen = new Map<string, number>();
  const tokenEls: React.ReactNode[] = [];
  for (let p = state.tokens.length - 1; p >= 0; p--) {
    const colour = state.colours[p];
    state.tokens[p].forEach((q, t) => {
      const [r, col] = ludoCellOf(colour, t, q);
      const key = spot(r, col);
      const many = q > -1 && q < LUDO_HOME ? crowd.get(key) ?? 1 : 1;
      const index = seen.get(key) ?? 0;
      seen.set(key, index + 1);
      const shift = many > 1 ? (index - (many - 1) / 2) * 0.22 : 0;
      const size = cell * (q === LUDO_HOME ? 0.42 : many > 1 ? 0.6 : 0.72);
      const canMove = p === 0 && movable.has(t);
      const doomed = pb.doomed.has(ludoTokenId(p, t));
      tokenEls.push(
        <Pressable
          key={`k${p}-${t}`}
          testID={p === 0 ? `ludo-token-${t}` : undefined}
          accessibilityRole={p === 0 ? 'button' : 'image'}
          accessibilityLabel={ludoTokenName(state, p, t, q, labels)}
          accessibilityState={{ disabled: !canMove }}
          disabled={!canMove}
          onPress={() => doMove(t)}
          style={{
            position: 'absolute',
            left: (col + shift) * cell - size / 2,
            top: (r + shift * 0.4) * cell - size / 2,
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: skin ? (canMove ? alpha(accent, 0.7) : 'transparent') : LUDO_COLOURS[colour],
            borderWidth: skin ? 0 : Math.max(2, Math.round(size * 0.12)),
            borderColor: canMove ? accent : '#ffffff',
            opacity: doomed ? 0.3 : 1,
            transform: [{ scale: doomed ? 0.6 : canMove ? 1.1 : 1 }],
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: canMove ? 3 : p === 0 ? 2 : 1,
          }}
        >
          {skin ? skin.behind('pawn', size, size, { who: colour, n: p === 0 ? t + 1 : undefined }) : p === 0 ? <Text style={{ color: '#ffffff', fontSize: Math.round(size * 0.4), fontWeight: '700' }}>{t + 1}</Text> : null}
        </Pressable>
      );
    });
  }

  const board = (
    <View testID="ludo" onLayout={room.onBoardLayout} accessibilityLabel={text.board} style={{ width: side, height: side, borderRadius: theme.radii.md, overflow: skin ? 'visible' : 'hidden', backgroundColor: skin ? 'transparent' : c.surface }}>
      {skin ? skin.behind('board', side, side, { playing: state.colours.join(' ') }) : <LudoBoardArt theme={theme} playing={state.colours} cell={cell} />}
      {tokenEls}
      <FloatUp trigger={gained ? seq : null} text={gained ? `+${gained.pieces}` : ''} color={c.success} style={{ top: '44%', left: '46%' }} />
    </View>
  );
  const dieEl = (
    <View style={{ flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center', justifyContent: align }}>
      <Die skin={skin} value={state.die} size={52} theme={theme} rollKey={state.rolls} accent={moverColour} onPress={canRoll ? doRoll : undefined} disabled={!canRoll} label={state.die ? `${ludoPlayerName(state, state.turn, labels)}: ${state.die}` : text.roll} testID="ludo-die" />
      <Button label={text.roll} onPress={doRoll} disabled={!canRoll} testID="ludo-roll" />
    </View>
  );
  const players = (
    <View style={{ gap: 4, alignSelf: 'stretch' }}>
      {state.colours.map((colour, p) => (
        <View key={p} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colourOf(colour) }} />
          <Text style={[typeStyle(theme, theme.typography.body), { flex: 1, color: state.turn === p ? c.text : c.textMuted, fontWeight: state.turn === p ? '700' : '400' }]}>{ludoPlayerName(state, p, labels)}</Text>
          <Text style={[typeStyle(theme, theme.typography.body), { color: c.textMuted }]}>{ludoHomeCount(state.tokens[p])}/4</Text>
        </View>
      ))}
    </View>
  );
  const stats = (
    <View style={{ flexDirection: 'row', justifyContent: room.wide ? 'flex-start' : 'space-around', gap: theme.spacing.lg, alignSelf: 'stretch' }}>
      <Stat label={text.home} value={`${ludoHomeCount(state.tokens[0])}/4`} align={align} icon="star" />
      <Shake trigger={lost ? seq : null}>
        <Stat label={text.captures} value={`${state.captured[0]}–${state.captured[1]}`} align={align} />
      </Shake>
      <Stat label={text.turn} value={state.turns} align={align} />
    </View>
  );
  const statusEl = status ? (
    <Pop trigger={state.phase === 'move' ? state.rolls : null}>
      <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: state.turn === 0 && !pb.busy ? c.text : c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
        {status}
      </Text>
    </Pop>
  ) : null;

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {players}
          {dieEl}
          {statusEl}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {dieEl}
      {statusEl}
      {board}
      {players}
    </View>
  );
}
