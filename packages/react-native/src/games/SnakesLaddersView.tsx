import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { SNAKES_LADDERS_BOARDS, snakesLaddersCell, snakesLaddersJumps, SnakesLaddersLevel, SnakesLaddersState } from '@sagegames/game-snakes-ladders';
import {
  alpha,
  findEvent,
  gameAccent,
  GameViewProps,
  SageTheme,
  SNAKES_LADDERS_COLOURS,
  SNAKES_LADDERS_ID,
  SNAKES_LADDERS_LADDER_COLOUR,
  SNAKES_LADDERS_MS,
  SNAKES_LADDERS_SNAKE_COLOURS,
  snakesLaddersCellName,
  snakesLaddersEvents,
  snakesLaddersFrames,
  snakesLaddersPlayerName,
  snakesLaddersStatus,
  snakesLaddersText,
  snakesLaddersTokenName,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, Pop, Shake, SIDE_PANEL, squareFit, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { Die } from './Dice';

const BOARD_MAX = 600;
/** The rich design's names for the players' colours. */
const PLAYER_SHADES = ['yours', 'player2', 'player3', 'player4'];
const N = 10;

const xy = (square: number): [number, number] => {
  const [r, c] = snakesLaddersCell(square);
  return [c, r];
};

/** A straight bar from (x1, y1) to (x2, y2) in pixels, `thick` wide, as a rotated view. */
function Bar({ x1, y1, x2, y2, thick, children, style }: { x1: number; y1: number; x2: number; y2: number; thick: number; children?: React.ReactNode; style?: object }) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  return (
    <View style={[{ position: 'absolute', left: (x1 + x2) / 2 - len / 2, top: (y1 + y2) / 2 - thick / 2, width: len, height: thick, transform: [{ rotate: `${angle}deg` }] }, style]}>
      {children}
    </View>
  );
}

/** The board drawn from plain views: squares, ladders (rails and rungs) and snakes (rows of beads). */
const BoardArt = React.memo(function BoardArt({ theme, level, accent, cell }: { theme: SageTheme; level: SnakesLaddersLevel; accent: string; cell: number }) {
  const c = theme.colors;
  const board = SNAKES_LADDERS_BOARDS[level];
  const px = (sq: number): [number, number] => {
    const [x, y] = xy(sq);
    return [x * cell, y * cell];
  };
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: cell * N, height: cell * N }}>
      {Array.from({ length: 100 }, (_, i) => {
        const sq = i + 1;
        const [x, y] = xy(sq);
        const dark = (Math.floor(x) + Math.floor(y)) % 2 === 0;
        return (
          <View key={sq} style={{ position: 'absolute', left: (x - 0.5) * cell, top: (y - 0.5) * cell, width: cell, height: cell, backgroundColor: sq === 100 ? alpha(accent, 0.35) : dark ? alpha(accent, 0.13) : c.surface, borderWidth: 0.5, borderColor: alpha(c.text, 0.12) }}>
            <Text style={{ position: 'absolute', left: cell * 0.06, top: cell * 0.03, fontSize: Math.max(7, cell * 0.22), color: alpha(c.text, 0.55) }}>{sq}</Text>
          </View>
        );
      })}
      {board.ladders.map(([a, b]) => {
        const [x1, y1] = px(a);
        const [x2, y2] = px(b);
        const len = Math.hypot(x2 - x1, y2 - y1);
        const rungs = Math.max(2, Math.floor(len / (cell * 0.38)));
        const width = cell * 0.4;
        return (
          <Bar key={`l${a}`} x1={x1} y1={y1} x2={x2} y2={y2} thick={width} style={{ borderTopWidth: 3, borderBottomWidth: 3, borderColor: SNAKES_LADDERS_LADDER_COLOUR }}>
            {Array.from({ length: rungs }, (_, i) => (
              <View key={i} style={{ position: 'absolute', left: ((i + 0.5) / rungs) * len - 1, top: 0, bottom: 0, width: 2.5, backgroundColor: SNAKES_LADDERS_LADDER_COLOUR }} />
            ))}
          </Bar>
        );
      })}
      {board.snakes.map(([a, b], s) => {
        const colour = SNAKES_LADDERS_SNAKE_COLOURS[s % SNAKES_LADDERS_SNAKE_COLOURS.length];
        const [x1, y1] = px(a);
        const [x2, y2] = px(b);
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        const bend = s % 2 ? 1 : -1;
        const ox = (-dy / len) * 0.7 * cell * bend;
        const oy = (dx / len) * 0.7 * cell * bend;
        const beads = Math.max(6, Math.round(len / (cell * 0.16)));
        const dots: React.ReactNode[] = [];
        for (let i = beads; i >= 0; i--) {
          const t = i / beads;
          const u = 1 - t;
          // The same curve the web board draws: head, two bend points, tail.
          const bx = u * u * u * x1 + 3 * u * u * t * (x1 + dx / 3 + ox) + 3 * u * t * t * (x1 + (2 * dx) / 3 - ox) + t * t * t * x2;
          const by = u * u * u * y1 + 3 * u * u * t * (y1 + dy / 3 + oy) + 3 * u * t * t * (y1 + (2 * dy) / 3 - oy) + t * t * t * y2;
          const r = cell * (i === 0 ? 0.22 : 0.13 * (1 - t * 0.4));
          dots.push(<View key={i} style={{ position: 'absolute', left: bx - r, top: by - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: colour, opacity: i === 0 ? 1 : 0.9 }} />);
        }
        return <React.Fragment key={`s${a}`}>{dots}</React.Fragment>;
      })}
    </View>
  );
});

const FAN: Record<number, ReadonlyArray<readonly [number, number]>> = {
  1: [[0, 0.08]],
  2: [[-0.18, 0.1], [0.18, 0.1]],
  3: [[-0.18, -0.1], [0.18, -0.1], [0, 0.2]],
  4: [[-0.18, -0.1], [0.18, -0.1], [-0.18, 0.22], [0.18, 0.22]],
};

/** A token that glides to its new place (instantly with reduced motion). */
function Token({ left, top, size, colour, ms, label, faded, active, testID, drawn }: { drawn?: React.ReactNode; left: number; top: number; size: number; colour: string; ms: number; label: string; faded: boolean; active: boolean; testID: string }) {
  const pos = useRef(new Animated.ValueXY({ x: left, y: top })).current;
  useEffect(() => {
    if (!ms) {
      pos.setValue({ x: left, y: top });
      return;
    }
    const anim = Animated.timing(pos, { toValue: { x: left, y: top }, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [left, top, ms, pos]);
  return (
    <Animated.View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: drawn ? (active ? alpha('#ffffff', 0.8) : 'transparent') : colour,
        borderWidth: drawn ? 0 : Math.max(2, Math.round(size * 0.13)),
        borderColor: active ? alpha(colour, 0.5) : '#ffffff',
        opacity: faded ? 0.6 : 1,
        transform: pos.getTranslateTransform(),
      }}
    >
      {drawn}
    </Animated.View>
  );
}

export function SnakesLaddersView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<SnakesLaddersState>) {
  const motion = useMotion();
  const pb = usePlayback(real, snakesLaddersFrames, motion.reduced);
  const state = pb.state;
  const text = snakesLaddersText(labels);
  const canRoll = !paused && !ended && !state.over && !pb.busy && state.turn === 0;
  const { events, seq } = useGameEvents(state, snakesLaddersEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const skin = useSkin(SNAKES_LADDERS_ID);
  const accent = gameAccent(theme, SNAKES_LADDERS_ID);
  const colourOf = (p: number) => (skin ? skin.color(PLAYER_SHADES[p]) : SNAKES_LADDERS_COLOURS[p]);
  const doRoll = useCallback(() => dispatch('ROLL', {}), [dispatch]);
  const jumps = useMemo(() => snakesLaddersJumps(state.level), [state.level]);

  const side = squareFit(room);
  const cell = side / N;
  const status = snakesLaddersStatus(state, labels, pb.busy);
  const climbed = findEvent(events, 'scored');
  const slid = findEvent(events, 'pointsLost');
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const walk = motion.reduced ? 0 : pb.slide ? SNAKES_LADDERS_MS.jump : SNAKES_LADDERS_MS.step;

  const groups = new Map<number, number[]>();
  state.positions.forEach((sq, p) => groups.set(sq, [...(groups.get(sq) ?? []), p]));
  const tokens: React.ReactNode[] = [];
  for (let p = state.positions.length - 1; p >= 0; p--) {
    const sq = state.positions[p];
    const [x, y] = xy(Math.max(1, sq));
    const group = groups.get(sq)!;
    const [dx, dy] = FAN[group.length][group.indexOf(p)];
    const size = cell * (group.length > 1 ? 0.42 : 0.56);
    tokens.push(
      <Token
        key={p}
        testID={`snakes-ladders-token-${p}`}
        left={(x + dx) * cell - size / 2}
        top={(y + dy) * cell - size / 2}
        size={size}
        colour={colourOf(p)}
        drawn={skin?.behind('pawn', size, size, { who: p })}
        ms={walk}
        label={snakesLaddersTokenName(state, p, labels)}
        faded={sq === 0}
        active={state.turn === p && !state.over}
      />
    );
  }

  // One invisible, named view per square so screen readers can read the board.
  const cells = Array.from({ length: 100 }, (_, i) => {
    const [x, y] = xy(i + 1);
    return <View key={i} accessible accessibilityLabel={snakesLaddersCellName(i + 1, jumps.get(i + 1), labels)} style={{ position: 'absolute', left: (x - 0.5) * cell, top: (y - 0.5) * cell, width: cell, height: cell }} />;
  });

  const board = (
    <View testID="snakes-ladders" onLayout={room.onBoardLayout} accessibilityLabel={text.board} style={{ width: side, height: side, borderRadius: theme.radii.md, overflow: skin ? 'visible' : 'hidden', backgroundColor: skin ? 'transparent' : c.surface }}>
      {skin ? (
        skin.behind('board', side, side, { ladders: SNAKES_LADDERS_BOARDS[state.level].ladders.map((j) => j.join(' ')).join(';'), snakes: SNAKES_LADDERS_BOARDS[state.level].snakes.map((j) => j.join(' ')).join(';') })
      ) : (
        <BoardArt theme={theme} level={state.level} accent={accent} cell={cell} />
      )}
      {cells}
      {tokens}
      <FloatUp trigger={climbed ? seq : null} text={climbed ? `+${climbed.points}` : ''} color={c.success} style={{ top: '44%', left: '46%' }} />
      <FloatUp trigger={slid ? seq : null} text={slid ? `−${slid.points}` : ''} color={c.danger} style={{ top: '44%', left: '46%' }} />
    </View>
  );
  const dieEl = (
    <View style={{ flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center', justifyContent: align }}>
      <Die skin={skin} value={state.die} size={52} theme={theme} rollKey={state.rolls} accent={colourOf(state.turn)} onPress={canRoll ? doRoll : undefined} disabled={!canRoll} label={state.die ? `${snakesLaddersPlayerName(state, state.turn, labels)}: ${state.die}` : text.roll} testID="snakes-ladders-die" />
      <Button label={text.roll} onPress={doRoll} disabled={!canRoll} testID="snakes-ladders-roll" />
    </View>
  );
  const players = (
    <View style={{ gap: 4, alignSelf: 'stretch' }}>
      {state.positions.map((sq, p) => (
        <View key={p} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colourOf(p) }} />
          <Text style={[typeStyle(theme, theme.typography.body), { flex: 1, color: state.turn === p ? c.text : c.textMuted, fontWeight: state.turn === p ? '700' : '400' }]}>{snakesLaddersPlayerName(state, p, labels)}</Text>
          <Text style={[typeStyle(theme, theme.typography.body), { color: c.textMuted }]}>{sq}</Text>
        </View>
      ))}
    </View>
  );
  const stats = (
    <View style={{ flexDirection: 'row', justifyContent: room.wide ? 'flex-start' : 'space-around', gap: theme.spacing.lg, alignSelf: 'stretch' }}>
      <Pop trigger={climbed ? seq : null}>
        <Stat label={text.square} value={state.positions[0]} align={align} icon="star" />
      </Pop>
      <Shake trigger={slid ? seq : null}>
        <Stat label={`${text.ladders} / ${text.snakes}`} value={`${state.climbs} / ${state.slides}`} align={align} />
      </Shake>
      <Stat label={text.rolls} value={state.moves} align={align} />
    </View>
  );
  const statusEl = status ? (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: state.turn === 0 && !pb.busy ? c.text : c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
      {status}
    </Text>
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
