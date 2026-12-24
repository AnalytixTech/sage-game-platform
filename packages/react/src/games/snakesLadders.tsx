import React, { useCallback, useMemo } from 'react';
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
import { Button, FloatUp, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { Die } from './dice';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';

const BOARD_MAX = 600;
/** The rich design's names for the players' colours. */
const PLAYER_SHADES = ['yours', 'player2', 'player3', 'player4'];
const N = 10;

/** [x, y] of a square's centre in board units (x across, y down). */
const xy = (square: number): [number, number] => {
  const [r, c] = snakesLaddersCell(square);
  return [c, r];
};

/** A ladder from `foot` to `top`: two rails and rungs. */
function Ladder({ foot, top }: { foot: number; top: number }) {
  const [x1, y1] = xy(foot);
  const [x2, y2] = xy(top);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const nx = (-(y2 - y1) / len) * 0.19;
  const ny = ((x2 - x1) / len) * 0.19;
  const rungs = Math.max(2, Math.floor(len / 0.38));
  return (
    <g stroke={SNAKES_LADDERS_LADDER_COLOUR} strokeLinecap="round">
      <line x1={x1 + nx} y1={y1 + ny} x2={x2 + nx} y2={y2 + ny} strokeWidth={0.08} />
      <line x1={x1 - nx} y1={y1 - ny} x2={x2 - nx} y2={y2 - ny} strokeWidth={0.08} />
      {Array.from({ length: rungs }, (_, i) => {
        const t = (i + 0.5) / rungs;
        const cx = x1 + (x2 - x1) * t;
        const cy = y1 + (y2 - y1) * t;
        return <line key={i} x1={cx + nx} y1={cy + ny} x2={cx - nx} y2={cy - ny} strokeWidth={0.06} />;
      })}
    </g>
  );
}

/** A snake from its head down to its tail: a curved, striped body and a head with eyes. */
function Snake({ head, tail, colour, bend }: { head: number; tail: number; colour: string; bend: number }) {
  const [x1, y1] = xy(head);
  const [x2, y2] = xy(tail);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const px = (-dy / len) * 0.7 * bend;
  const py = (dx / len) * 0.7 * bend;
  const d = `M${x1},${y1} C${x1 + dx / 3 + px},${y1 + dy / 3 + py} ${x1 + (2 * dx) / 3 - px},${y1 + (2 * dy) / 3 - py} ${x2},${y2}`;
  const ux = dx / len;
  const uy = dy / len;
  return (
    <g>
      <path d={d} fill="none" stroke={colour} strokeWidth={0.26} strokeLinecap="round" opacity={0.9} />
      <path d={d} fill="none" stroke="#ffffff" strokeWidth={0.06} strokeDasharray="0.12 0.22" strokeLinecap="round" opacity={0.55} />
      <ellipse cx={x1} cy={y1} rx={0.22} ry={0.22} fill={colour} />
      <circle cx={x1 - uy * 0.1 - ux * 0.06} cy={y1 + ux * 0.1 - uy * 0.06} r={0.05} fill="#ffffff" />
      <circle cx={x1 + uy * 0.1 - ux * 0.06} cy={y1 - ux * 0.1 - uy * 0.06} r={0.05} fill="#ffffff" />
    </g>
  );
}

/** The board: numbered squares, ladders, then snakes on top. */
const BoardArt = React.memo(function BoardArt({ theme, level, accent, cellNames, drawn }: { theme: SageTheme; level: SnakesLaddersLevel; accent: string; cellNames: readonly string[]; drawn: boolean }) {
  const c = theme.colors;
  const board = SNAKES_LADDERS_BOARDS[level];
  return (
    <svg viewBox={`0 0 ${N} ${N}`} width="100%" height="100%" style={{ display: 'block', position: 'absolute', inset: 0 }}>
      {Array.from({ length: 100 }, (_, i) => {
        const sq = i + 1;
        const [x, y] = xy(sq);
        const dark = (Math.floor(x) + Math.floor(y)) % 2 === 0;
        return (
          <g key={sq} role="img" aria-label={cellNames[i]}>
            <rect x={x - 0.5} y={y - 0.5} width={1} height={1} fill={drawn ? 'transparent' : sq === 100 ? alpha(accent, 0.35) : dark ? alpha(accent, 0.13) : c.surface} stroke={drawn ? 'none' : alpha(c.text, 0.12)} strokeWidth={0.02} />
            {drawn ? null : (
              <text x={x - 0.42} y={y - 0.2} fontSize={0.24} fill={alpha(c.text, 0.55)} aria-hidden>
                {sq}
              </text>
            )}
          </g>
        );
      })}
      <g aria-hidden>
        {(drawn ? [] : board.ladders).map(([a, b]) => (
          <Ladder key={`l${a}`} foot={a} top={b} />
        ))}
        {(drawn ? [] : board.snakes).map(([a, b], i) => (
          <Snake key={`s${a}`} head={a} tail={b} colour={SNAKES_LADDERS_SNAKE_COLOURS[i % SNAKES_LADDERS_SNAKE_COLOURS.length]} bend={i % 2 ? 1 : -1} />
        ))}
      </g>
    </svg>
  );
});

/** Offsets for tokens sharing a square, in board units, by how many share it. */
const FAN: Record<number, ReadonlyArray<readonly [number, number]>> = {
  1: [[0, 0.08]],
  2: [[-0.18, 0.1], [0.18, 0.1]],
  3: [[-0.18, -0.1], [0.18, -0.1], [0, 0.2]],
  4: [[-0.18, -0.1], [0.18, -0.1], [-0.18, 0.22], [0.18, 0.22]],
};

export function SnakesLaddersView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<SnakesLaddersState>) {
  const motion = useMotion();
  const pb = usePlayback(real, snakesLaddersFrames, motion.reduced);
  const state = pb.state;
  const text = snakesLaddersText(labels);
  const canRoll = !paused && !ended && !state.over && !pb.busy && state.turn === 0;
  const { events, seq } = useGameEvents(state, snakesLaddersEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const skin = useSkin(SNAKES_LADDERS_ID);
  const accent = gameAccent(theme, SNAKES_LADDERS_ID);
  const colourOf = (p: number) => (skin ? skin.color(PLAYER_SHADES[p]) : SNAKES_LADDERS_COLOURS[p]);
  const cellNames = useMemo(() => {
    const jumps = snakesLaddersJumps(state.level);
    return Array.from({ length: 100 }, (_, i) => snakesLaddersCellName(i + 1, jumps.get(i + 1), labels));
  }, [state.level, labels]);

  const doRoll = useCallback(() => dispatch('ROLL', {}), [dispatch]);
  useGameKeys(
    (e) => {
      if ((e.key === ' ' || e.key === 'Enter' || e.key === 'r' || e.key === 'R') && canRoll) {
        doRoll();
        return true;
      }
      return false;
    },
    !paused && !ended
  );

  const side = room.width ? Math.max(BOARD_MIN, Math.min(room.width, Math.max(BOARD_MIN, room.height))) : 0;
  const cell = side / N;
  const status = snakesLaddersStatus(state, labels, pb.busy);
  const climbed = findEvent(events, 'scored');
  const slid = findEvent(events, 'pointsLost');
  const moverColour = colourOf(state.turn);
  // A climb or slide glides the whole way in one longer move.
  const walk = motion.reduced ? 0 : pb.slide ? SNAKES_LADDERS_MS.jump : SNAKES_LADDERS_MS.step;

  // Tokens on one square fan out so each can be seen; tokens not yet on the board wait, faded, on square 1.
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
      <div
        key={p}
        role="img"
        aria-label={snakesLaddersTokenName(state, p, labels)}
        data-testid={`snakes-ladders-token-${p}`}
        style={{
          position: 'absolute',
          left: (x + dx) * cell - size / 2,
          top: (y + dy) * cell - size / 2,
          width: size,
          height: size,
          boxSizing: 'border-box',
          borderRadius: '50%',
          isolation: 'isolate',
          background: skin ? 'none' : SNAKES_LADDERS_COLOURS[p],
          border: skin ? 'none' : `${Math.max(2, Math.round(size * 0.13))}px solid #ffffff`,
          boxShadow: skin ? (state.turn === p && !state.over ? `0 0 0 2.5px #ffffff, 0 0 10px 3px ${alpha(colourOf(p), 0.6)}` : 'none') : state.turn === p && !state.over ? `0 0 0 3px ${alpha(SNAKES_LADDERS_COLOURS[p], 0.45)}, 0 2px 5px ${alpha('#000000', 0.35)}` : `0 1px 3px ${alpha('#000000', 0.35)}`,
          opacity: sq === 0 ? 0.6 : 1,
          transition: walk ? `left ${walk}ms ease-in-out, top ${walk}ms ease-in-out` : undefined,
          zIndex: p === 0 ? 3 : 2,
        }}
      >
        {skin?.behind('pawn', size, size, { who: p })}
      </div>
    );
  }

  const board = side ? (
    <div ref={room.board} data-testid="snakes-ladders" role="group" aria-label={text.board} style={{ position: 'relative', width: side, height: side, flex: 'none', borderRadius: theme.radii.md, isolation: 'isolate', ...(skin ? null : { overflow: 'hidden', background: c.surface, boxShadow: `0 2px 10px ${alpha('#000000', 0.18)}` }) }}>
      {skin?.behind('board', side, side, { ladders: SNAKES_LADDERS_BOARDS[state.level].ladders.map((j) => j.join(' ')).join(';'), snakes: SNAKES_LADDERS_BOARDS[state.level].snakes.map((j) => j.join(' ')).join(';') })}
      <BoardArt theme={theme} level={state.level} accent={accent} cellNames={cellNames} drawn={!!skin} />
      {tokens}
      <FloatUp trigger={climbed ? seq : null} text={climbed ? `+${climbed.points}` : ''} color={c.success} style={{ top: '44%', left: '46%' }} />
      <FloatUp trigger={slid ? seq : null} text={slid ? `−${slid.points}` : ''} color={c.danger} style={{ top: '44%', left: '46%' }} />
    </div>
  ) : (
    <div ref={room.board} />
  );

  const wide = room.wide;
  const dieEl = (
    <div style={row(theme.spacing.md, { alignItems: 'center', justifyContent: wide ? 'flex-start' : 'center' })}>
      <Die skin={skin} value={state.die} size={56} theme={theme} rollKey={state.rolls} accent={moverColour} onPress={canRoll ? doRoll : undefined} disabled={!canRoll} label={state.die ? `${snakesLaddersPlayerName(state, state.turn, labels)}: ${state.die}` : text.roll} testId="snakes-ladders-die" />
      <Button label={text.roll} onClick={doRoll} disabled={!canRoll} testId="snakes-ladders-roll" />
    </div>
  );
  const players = (
    <div style={stack(4)}>
      {state.positions.map((sq, p) => (
        <div key={p} style={row(8, { alignItems: 'center', fontWeight: state.turn === p ? 700 : 400, color: state.turn === p ? c.text : c.textMuted, ...typeStyle(theme, theme.typography.body) })}>
          <span aria-hidden style={{ width: 12, height: 12, borderRadius: '50%', background: colourOf(p), flex: 'none' }} />
          <span style={{ flex: 1 }}>{snakesLaddersPlayerName(state, p, labels)}</span>
          <span>{sq}</span>
        </div>
      ))}
    </div>
  );
  const stats = (
    <div style={wide ? row(theme.spacing.lg) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Pop trigger={climbed ? seq : null}>
        <Stat label={text.square} value={state.positions[0]} align={wide ? 'left' : 'center'} icon="star" />
      </Pop>
      <Shake trigger={slid ? seq : null}>
        <Stat label={`${text.ladders} / ${text.snakes}`} value={`${state.climbs} / ${state.slides}`} align={wide ? 'left' : 'center'} />
      </Shake>
      <Stat label={text.rolls} value={state.moves} align={wide ? 'left' : 'center'} />
    </div>
  );
  const statusEl = status ? (
    <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: state.turn === 0 && !pb.busy ? c.text : c.textMuted, textAlign: wide ? 'left' : 'center', minHeight: 22 }}>
      {status}
    </div>
  ) : null;

  if (wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        {board}
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          {stats}
          {players}
          {dieEl}
          {statusEl}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{text.keysHint}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {dieEl}
      {statusEl}
      {board}
      {players}
    </div>
  );
}
