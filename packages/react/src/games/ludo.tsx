import React, { useCallback, useMemo } from 'react';
import { LUDO_HOME, LUDO_HOME_CELLS, LUDO_SAFE, LUDO_TRACK_CELLS, LUDO_YARD_CORNER, ludoCellOf, ludoHomeCount, LudoState, ludoStartSquare } from '@sagegames/game-ludo';
import {
  alpha,
  findEvent,
  gameAccent,
  GameViewProps,
  LUDO_COLOURS,
  LUDO_ID,
  LUDO_MS,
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
import { Button, FloatUp, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { Die } from './dice';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';

const BOARD_MAX = 600;
/** The rich design's names for the players' colours. */
const PLAYER_SHADES = ['yours', 'player2', 'player3', 'player4'];
const N = 15;

/** A five-pointed star centred on (cx, cy), for the safe squares. */
function starPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.45 : r;
    pts.push(`${(cx + d * Math.cos(a)).toFixed(3)},${(cy + d * Math.sin(a)).toFixed(3)}`);
  }
  return pts.join(' ');
}

/** The board drawing (no tokens): yards, track, home columns, stars and the centre. */
const LudoBoardArt = React.memo(function LudoBoardArt({ theme, playing }: { theme: SageTheme; playing: readonly number[] }) {
  const c = theme.colors;
  const line = alpha(c.text, 0.25);
  const faded = (colour: number) => (playing.includes(colour) ? 1 : 0.35);
  const starts = new Map([0, 1, 2, 3].map((col) => [ludoStartSquare(col), col]));
  return (
    <svg viewBox={`0 0 ${N} ${N}`} width="100%" height="100%" aria-hidden style={{ display: 'block', position: 'absolute', inset: 0 }}>
      <rect x={0} y={0} width={N} height={N} rx={0.4} fill={c.surface} />
      {LUDO_YARD_CORNER.map(([r, col], colour) => (
        <g key={`y${colour}`} opacity={faded(colour)}>
          <rect x={col} y={r} width={6} height={6} fill={LUDO_COLOURS[colour]} />
          <rect x={col + 0.9} y={r + 0.9} width={4.2} height={4.2} rx={0.5} fill={c.surface} />
          {[0, 1, 2, 3].map((t) => {
            const [yr, yc] = ludoCellOf(colour, t, -1);
            return <circle key={t} cx={yc} cy={yr} r={0.55} fill={alpha(LUDO_COLOURS[colour], 0.25)} stroke={LUDO_COLOURS[colour]} strokeWidth={0.06} />;
          })}
        </g>
      ))}
      {LUDO_TRACK_CELLS.map(([r, col], sq) => {
        const start = starts.get(sq);
        return (
          <g key={`t${sq}`}>
            <rect x={col} y={r} width={1} height={1} fill={start !== undefined ? alpha(LUDO_COLOURS[start], 0.85 * faded(start)) : c.surface} stroke={line} strokeWidth={0.04} />
            {LUDO_SAFE.has(sq) && start === undefined && <polygon points={starPoints(col + 0.5, r + 0.5, 0.36)} fill={alpha(c.text, 0.28)} />}
          </g>
        );
      })}
      {LUDO_HOME_CELLS.map((cells, colour) =>
        cells.map(([r, col], i) => <rect key={`h${colour}-${i}`} x={col} y={r} width={1} height={1} fill={LUDO_COLOURS[colour]} opacity={0.85 * faded(colour)} stroke={line} strokeWidth={0.04} />)
      )}
      <polygon points="6,9 9,9 7.5,7.5" fill={LUDO_COLOURS[0]} opacity={faded(0)} />
      <polygon points="6,6 6,9 7.5,7.5" fill={LUDO_COLOURS[1]} opacity={faded(1)} />
      <polygon points="6,6 9,6 7.5,7.5" fill={LUDO_COLOURS[2]} opacity={faded(2)} />
      <polygon points="9,6 9,9 7.5,7.5" fill={LUDO_COLOURS[3]} opacity={faded(3)} />
      <rect x={0} y={0} width={N} height={N} rx={0.4} fill="none" stroke={line} strokeWidth={0.08} />
    </svg>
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
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const skin = useSkin(LUDO_ID);
  const accent = skin ? c.primary : gameAccent(theme, LUDO_ID);
  const colourOf = (colour: number) => (skin ? skin.color(PLAYER_SHADES[colour]) : LUDO_COLOURS[colour]);

  const doRoll = useCallback(() => dispatch('ROLL', {}), [dispatch]);
  const doMove = useCallback((token: number) => dispatch('MOVE', { token }), [dispatch]);

  useGameKeys(
    (e) => {
      if ((e.key === ' ' || e.key === 'Enter' || e.key === 'r' || e.key === 'R') && canRoll) {
        doRoll();
        return true;
      }
      const n = Number(e.key);
      if (n >= 1 && n <= 4 && movable.has(n - 1)) {
        doMove(n - 1);
        return true;
      }
      return false;
    },
    !paused && !ended
  );

  const side = room.width ? Math.max(BOARD_MIN, Math.min(room.width, Math.max(BOARD_MIN, room.height))) : 0;
  const cell = side / N;
  const status = ludoStatus(state, labels, pb.busy);
  const gained = findEvent(events, 'piecesCaptured');
  const lost = findEvent(events, 'piecesLost');
  const scored = findEvent(events, 'scored');
  const moverColour = colourOf(state.colours[state.turn]);
  const step = motion.reduced ? 0 : LUDO_MS.step;

  // Tokens sharing a square fan out a little so each can be seen and tapped.
  const tokenEls: React.ReactNode[] = [];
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
  // Draw the computers' tokens first, so yours sit on top.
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
      const name = ludoTokenName(state, p, t, q, labels);
      const style: React.CSSProperties = {
        position: 'absolute',
        left: (col + shift) * cell - size / 2,
        top: (r + shift * 0.4) * cell - size / 2,
        width: size,
        height: size,
        borderRadius: '50%',
        padding: 0,
        isolation: 'isolate',
        background: skin ? 'none' : LUDO_COLOURS[colour],
        border: skin ? 'none' : `${Math.max(2, Math.round(size * 0.12))}px solid #ffffff`,
        boxShadow: skin ? (canMove ? `0 0 0 2.5px ${accent}, 0 0 10px 3px ${alpha(accent, 0.8)}` : 'none') : canMove ? `0 0 0 3px ${accent}, 0 2px 6px ${alpha('#000000', 0.35)}` : `0 1px 3px ${alpha('#000000', 0.35)}`,
        transition: step ? `left ${step}ms ease-out, top ${step}ms ease-out, opacity ${LUDO_MS.capture}ms, transform ${LUDO_MS.capture}ms` : undefined,
        opacity: doomed ? 0.3 : 1,
        transform: doomed ? 'scale(0.6)' : canMove && !motion.reduced ? 'scale(1.08)' : undefined,
        cursor: canMove ? 'pointer' : 'default',
        zIndex: canMove ? 3 : p === 0 ? 2 : 1,
        color: '#ffffff',
        fontSize: Math.round(size * 0.42),
        lineHeight: 1,
        ...typeStyle(theme, theme.typography.caption),
      };
      tokenEls.push(
        p === 0 ? (
          <button key={`k${p}-${t}`} type="button" data-testid={`ludo-token-${t}`} aria-label={name} disabled={!canMove} onClick={() => doMove(t)} style={{ ...style, fontSize: Math.round(size * 0.42), fontWeight: 700 }}>
            {skin ? skin.behind('pawn', size, size, { who: colour, n: t + 1 }) : t + 1}
          </button>
        ) : (
          <div key={`k${p}-${t}`} role="img" aria-label={name} style={style}>
            {skin?.behind('pawn', size, size, { who: colour })}
          </div>
        )
      );
    });
  }

  const board = side ? (
    <div ref={room.board} data-testid="ludo" role="group" aria-label={text.board} style={{ position: 'relative', width: side, height: side, flex: 'none', borderRadius: theme.radii.md, isolation: 'isolate', ...(skin ? null : { overflow: 'hidden', boxShadow: `0 2px 10px ${alpha('#000000', 0.18)}` }) }}>
      {skin ? skin.behind('board', side, side, { playing: state.colours.join(' ') }) : <LudoBoardArt theme={theme} playing={state.colours} />}
      {tokenEls}
      <FloatUp trigger={gained ? seq : null} text={gained ? `+${gained.pieces}` : ''} color={c.success} style={{ top: '44%', left: '46%' }} />
      <FloatUp trigger={scored ? seq : null} text={scored ? '★' : ''} color={c.warning} style={{ top: '40%', left: '48%' }} />
    </div>
  ) : (
    <div ref={room.board} />
  );

  const wide = room.wide;
  const dieEl = (
    <div style={row(theme.spacing.md, { alignItems: 'center', justifyContent: wide ? 'flex-start' : 'center' })}>
      <Die skin={skin} value={state.die} size={56} theme={theme} rollKey={state.rolls} accent={moverColour} onPress={canRoll ? doRoll : undefined} disabled={!canRoll} label={state.die ? `${ludoPlayerName(state, state.turn, labels)}: ${state.die}` : text.roll} testId="ludo-die" />
      <Button label={text.roll} onClick={doRoll} disabled={!canRoll} testId="ludo-roll" />
    </div>
  );
  const players = (
    <div style={stack(4)}>
      {state.colours.map((colour, p) => (
        <div key={p} style={row(8, { alignItems: 'center', fontWeight: state.turn === p ? 700 : 400, color: state.turn === p ? c.text : c.textMuted, ...typeStyle(theme, theme.typography.body) })}>
          <span aria-hidden style={{ width: 12, height: 12, borderRadius: '50%', background: colourOf(colour), flex: 'none' }} />
          <span style={{ flex: 1 }}>{ludoPlayerName(state, p, labels)}</span>
          <span>
            {ludoHomeCount(state.tokens[p])}/4
          </span>
        </div>
      ))}
    </div>
  );
  const stats = (
    <div style={wide ? row(theme.spacing.lg) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={text.home} value={`${ludoHomeCount(state.tokens[0])}/4`} align={wide ? 'left' : 'center'} icon="star" />
      <Shake trigger={lost ? seq : null}>
        <Stat label={text.captures} value={`${state.captured[0]}–${state.captured[1]}`} align={wide ? 'left' : 'center'} />
      </Shake>
      <Stat label={text.turn} value={state.turns} align={wide ? 'left' : 'center'} />
    </div>
  );
  const statusEl = status ? (
    <Pop trigger={state.phase === 'move' ? state.rolls : null}>
      <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: state.turn === 0 && !pb.busy ? c.text : c.textMuted, textAlign: wide ? 'left' : 'center', minHeight: 22 }}>
        {status}
      </div>
    </Pop>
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
