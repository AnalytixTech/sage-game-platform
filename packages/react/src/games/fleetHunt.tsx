import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { FLEET_CELLS, FLEET_HUNT_GAME_ID, FLEET_SHIPS, FLEET_SIZE, FleetHuntState, FleetMark, fleetShotsAllowed } from '@sagegames/game-fleet-hunt';
import {
  alpha,
  findEvent,
  fleetHuntAfloat,
  fleetHuntCellLabel,
  fleetHuntEnemyShown,
  fleetHuntEnemySunk,
  fleetHuntEvents,
  fleetHuntFrames,
  fleetHuntLastShots,
  fleetHuntNextShip,
  fleetHuntPlacement,
  fleetHuntShipAt,
  fleetHuntStatus,
  fleetHuntStep,
  fleetHuntWords,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  SageLabels,
  SageTheme,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, FloatUp, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { boardWidth } from './ticTacToe/shell';

const BOARD_MAX = 560;
const SIDE = 240;

/** A shot mark: a small dot for a miss, a burst for a hit, a cross over a sunk ship. */
export function FleetMarkGlyph({ mark, size, theme }: { mark: FleetMark; size: number; theme: SageTheme }) {
  const skin = useSkin(FLEET_HUNT_GAME_ID);
  if (skin) return mark === 0 ? null : skin.draw(mark === 1 ? 'miss' : 'hit', size * 0.9, size * 0.9, { sunk: mark === 3 });
  const c = theme.colors;
  if (mark === 1)
    return (
      <span
        aria-hidden
        style={{
          width: Math.max(4, size * 0.24),
          height: Math.max(4, size * 0.24),
          borderRadius: '50%',
          background: alpha(c.text, 0.45),
          display: 'block',
        }}
      />
    );
  if (mark === 2)
    return (
      <svg aria-hidden width={size * 0.72} height={size * 0.72} viewBox="0 0 24 24">
        <path d="M12 2l2.4 5.6L20 5l-2.6 5.6L23 12l-5.6 1.4L20 19l-5.6-2.6L12 22l-2.4-5.6L4 19l2.6-5.6L1 12l5.6-1.4L4 5l5.6 2.6z" fill={c.danger} />
        <circle cx="12" cy="12" r="3.6" fill="#ffd36b" />
      </svg>
    );
  if (mark === 3)
    return (
      <svg aria-hidden width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24">
        <path d="M5 5l14 14M19 5L5 19" stroke="#ffffff" strokeWidth={3.4} strokeLinecap="round" />
      </svg>
    );
  return null;
}

interface CellProps {
  cell: number;
  size: number;
  theme: SageTheme;
  sea: string;
  label: string;
  mark: FleetMark;
  ship: number;
  /** Ship drawn here: 0 none, 1 afloat, 2 sunk. */
  hull: 0 | 1 | 2;
  /** Placement preview: 0 none, 1 fits, 2 doesn't fit. */
  ghost: 0 | 1 | 2;
  aimed: boolean;
  cursor: boolean;
  recent: boolean;
  open: boolean;
  shipColor: string;
  onTap: (cell: number) => void;
  onHover?: (cell: number) => void;
}

const SeaCell = memo(function SeaCell({ cell, size, theme, sea, label, mark, hull, ghost, aimed, cursor, recent, open, shipColor, onTap, onHover }: CellProps) {
  const c = theme.colors;
  const pad = Math.max(1, Math.round(size * 0.06));
  const skin = useSkin(FLEET_HUNT_GAME_ID);
  const bg =
    skin && !ghost ? 'transparent' : hull === 2 ? mix(shipColor, '#1b1f27', 0.55) : hull === 1 ? shipColor : ghost === 1 ? alpha(c.success, 0.55) : ghost === 2 ? alpha(c.danger, 0.45) : mark === 0 ? sea : mix(sea, '#ffffff', 0.12);
  return (
    <button
      type="button"
      role="gridcell"
      className="sg-fleet-cell"
      data-testid={`fleet-cell-${cell}`}
      aria-label={label}
      aria-selected={cursor}
      tabIndex={-1}
      disabled={!open}
      onClick={() => onTap(cell)}
      onPointerEnter={onHover ? () => onHover(cell) : undefined}
      style={{
        width: size,
        height: size,
        padding: pad,
        border: 'none',
        background: 'transparent',
        cursor: open ? 'crosshair' : 'default',
        touchAction: 'manipulation',
      }}
    >
      <span
        style={{
          display: 'grid',
          placeItems: 'center',
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
          borderRadius: hull ? Math.round(size * 0.3) : Math.max(2, Math.round(size * 0.14)),
          background: bg,
          boxShadow: cursor ? `inset 0 0 0 2px ${c.focus}` : aimed ? `inset 0 0 0 2px ${c.warning}` : recent ? `inset 0 0 0 2px ${alpha('#ffffff', 0.7)}` : 'none',
          transition: 'background-color 140ms',
        }}
      >
        <Pop trigger={mark || null} inline>
          <span
            style={{
              display: 'grid',
              placeItems: 'center',
              width: size * 0.8,
              height: size * 0.8,
            }}
          >
            {aimed && mark === 0 && skin ? (
              skin.draw('aim', size * 0.7)
            ) : aimed && mark === 0 ? (
              <svg aria-hidden width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="8" stroke={c.warning} strokeWidth={2.6} fill="none" />
                <path d="M12 1v6M12 17v6M1 12h6M17 12h6" stroke={c.warning} strokeWidth={2.6} strokeLinecap="round" />
              </svg>
            ) : (
              <FleetMarkGlyph mark={mark} size={size} theme={theme} />
            )}
          </span>
        </Pop>
      </span>
    </button>
  );
});

const HOVER_CSS = `@media (hover: hover) and (pointer: fine) { .sg-fleet-cell:not(:disabled):hover > span { filter: brightness(1.18); } }`;

interface SeaProps {
  testId: string;
  name: string;
  width: number;
  theme: SageTheme;
  labels: SageLabels;
  accent: string;
  marks: readonly FleetMark[];
  /** Ships drawn on this sea (yours, or the enemy ships you have sunk). */
  ships: readonly (readonly number[])[];
  /** True when the ships are your own (named in each cell's label). */
  own: boolean;
  ghost?: { cells: number[]; ok: boolean } | null;
  aimed?: ReadonlySet<number>;
  recent?: ReadonlySet<number>;
  cursor?: number | null;
  open: (cell: number) => boolean;
  onTap: (cell: number) => void;
  onHover?: (cell: number) => void;
  boardRef?: React.RefObject<HTMLDivElement | null>;
}

/** A 10 by 10 sea with its column letters and row numbers. */
function Sea({ testId, name, width, theme, labels, accent, marks, ships, own, ghost, aimed, recent, cursor, open, onTap, onHover, boardRef }: SeaProps) {
  const c = theme.colors;
  const cell = Math.floor((width - 4) / (FLEET_SIZE + 0.6));
  const gutter = width - 4 - cell * FLEET_SIZE;
  const sea = mix(accent, '#0e3a5c', 0.78);
  const shipAt = useMemo(() => fleetHuntShipAt(ships), [ships]);
  const skin = useSkin(FLEET_HUNT_GAME_ID);
  const ghostSet = useMemo(() => new Set(ghost?.cells ?? []), [ghost]);
  const shipColor = mix(accent, '#c9ced6', 0.55);
  const small = Math.max(9, Math.round(cell * 0.34));
  return (
    <div ref={boardRef} style={{ width, flex: 'none', userSelect: 'none' }}>
      <div
        style={{
          display: 'flex',
          paddingLeft: gutter,
          paddingBottom: skin ? 7 : 0,
          ...typeStyle(theme, theme.typography.caption),
          fontSize: small,
          color: c.textMuted,
        }}
        aria-hidden
      >
        {Array.from({ length: FLEET_SIZE }, (_, i) => (
          <span key={i} style={{ width: cell, textAlign: 'center' }}>
            {'ABCDEFGHIJ'[i]}
          </span>
        ))}
      </div>
      <div style={{ display: 'flex' }}>
        <div
          aria-hidden
          style={{
            width: gutter,
            boxSizing: 'border-box',
            paddingRight: skin ? 7 : 0,
            display: 'flex',
            flexDirection: 'column',
            fontSize: small,
            color: c.textMuted,
            ...typeStyle(theme, theme.typography.caption),
          }}
        >
          {Array.from({ length: FLEET_SIZE }, (_, i) => (
            <span
              key={i}
              style={{
                height: cell,
                lineHeight: `${cell}px`,
                textAlign: 'center',
                fontSize: small,
              }}
            >
              {i + 1}
            </span>
          ))}
        </div>
        <div
          role="grid"
          aria-label={fmt(labels, fleetHuntWords(labels).a11ySea, { name })}
          data-testid={testId}
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${FLEET_SIZE}, ${cell}px)`,
            gridAutoRows: `${cell}px`,
            padding: 2,
            borderRadius: theme.radii.md,
            background: skin ? 'none' : mix(sea, '#000000', 0.25),
            position: 'relative',
            isolation: 'isolate',
          }}
        >
          {skin?.behind('board', cell * FLEET_SIZE + 4)}
          {skin
            ? ships.map((at, i) => {
                if (!at.length) return null;
                const down = at.length > 1 && at[1] - at[0] === FLEET_SIZE;
                return (
                  <span key={`s${i}`} aria-hidden style={{ position: 'absolute', zIndex: -1, left: 2 + (at[0] % FLEET_SIZE) * cell, top: 2 + Math.floor(at[0] / FLEET_SIZE) * cell }}>
                    {skin.draw('ship', down ? cell : cell * at.length, down ? cell * at.length : cell, { down, sunk: at.every((q) => marks[q] === 3) })}
                  </span>
                );
              })
            : null}
          {Array.from({ length: FLEET_CELLS }, (_, p) => {
            const ship = shipAt[p];
            const hull: 0 | 1 | 2 = ship < 0 ? 0 : marks[p] === 3 || ships[ship].every((q) => marks[q] === 3) ? 2 : 1;
            return (
              <SeaCell
                key={p}
                cell={p}
                size={cell}
                theme={theme}
                sea={sea}
                label={fleetHuntCellLabel(labels, p, marks[p], own ? ship : -1, aimed?.has(p))}
                mark={marks[p]}
                ship={ship}
                hull={hull}
                ghost={ghostSet.has(p) ? (ghost!.ok ? 1 : 2) : 0}
                aimed={!!aimed?.has(p)}
                cursor={cursor === p}
                recent={!!recent?.has(p)}
                open={open(p)}
                shipColor={shipColor}
                onTap={onTap}
                onHover={onHover}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function FleetHuntView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<FleetHuntState>) {
  const motion = useMotion();
  const pb = usePlayback(real, fleetHuntFrames, motion.reduced);
  const state = pb.state;
  const t = fleetHuntWords(labels);
  const c = theme.colors;
  const accent = gameAccent(theme, FLEET_HUNT_GAME_ID);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const { events, seq } = useGameEvents(state, fleetHuntEvents, 'move');
  const off = !!paused || !!ended || state.over || pb.busy;
  const setup = state.phase === 'setup';
  const placing = setup && !state.ready && !off;
  const battle = state.phase === 'battle' && !off;

  const [ship, setShip] = useState<number>(() => fleetHuntNextShip(state) ?? 0);
  const [down, setDown] = useState(false);
  const [cursor, setCursor] = useState(44);
  const [aimed, setAimed] = useState<number[]>([]);
  const allowed = state.phase === 'battle' ? fleetShotsAllowed(state, 'you') : 1;

  // A new turn clears the aim; a placed ship moves the pick on to the next one.
  useEffect(() => setAimed([]), [state.plies]);
  useEffect(() => {
    if (state.ships[ship]?.length) {
      const next = fleetHuntNextShip(state);
      if (next !== null) setShip(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ships]);

  const fire = useCallback((cells: number[]) => dispatch('FIRE', { cells }), [dispatch]);
  const shipAt = useMemo(() => fleetHuntShipAt(state.ships), [state.ships]);

  const tapOwn = useCallback(
    (cell: number) => {
      if (!placing) return;
      setCursor(cell);
      const there = shipAt[cell];
      if (there >= 0 && there !== ship) {
        setShip(there);
        setDown(state.ships[there].length > 1 && state.ships[there][1] - state.ships[there][0] === FLEET_SIZE);
        return;
      }
      dispatch('PLACE', { ship, cell, down });
    },
    [placing, shipAt, ship, down, dispatch, state.ships]
  );

  const tapEnemy = useCallback(
    (cell: number) => {
      if (!battle || state.yourMarks[cell] !== 0) return;
      setCursor(cell);
      if (allowed <= 1) {
        fire([cell]);
        return;
      }
      setAimed((list) => (list.includes(cell) ? list.filter((x) => x !== cell) : list.length < allowed ? [...list, cell] : list));
    },
    [battle, state.yourMarks, allowed, fire]
  );

  useGameKeys((e) => {
    const arrows: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    if (arrows[e.key]) {
      setCursor((p) => fleetHuntStep(p, ...arrows[e.key]));
      return true;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      if (placing) tapOwn(cursor);
      else if (battle) tapEnemy(cursor);
      return true;
    }
    if (placing && e.key.toLowerCase() === 'r') {
      setDown((d) => !d);
      return true;
    }
    if (battle && e.key.toLowerCase() === 'f' && aimed.length === allowed && allowed > 1) {
      fire(aimed);
      return true;
    }
  }, !paused && !ended);

  const width = boardWidth(room);
  const ghost = placing ? fleetHuntPlacement(state, ship, cursor, down) : null;
  const status = pb.busy ? labels.computerMoving : fleetHuntStatus(state, aimed.length, labels);
  const [yoursAfloat, theirsAfloat] = fleetHuntAfloat(state);
  const recent = fleetHuntLastShots(state);
  const sank = findEvent(events, 'piecesCaptured');
  const lost = findEvent(events, 'piecesLost');
  const won = state.over && state.outcome === 'win';
  const wide = room.wide;
  const align = wide ? 'left' : 'center';
  const aimedSet = useMemo(() => new Set(aimed), [aimed]);
  const enemySunk = fleetHuntEnemySunk(state);

  const stats = setup ? (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={t.afloat} value={`${state.ships.filter((s) => s.length).length}/${FLEET_SHIPS.length}`} align={align} />
      <Stat label={labels.moves} value={state.moves} align={align} />
    </div>
  ) : (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={t.shipsLeft} value={theirsAfloat} align={align} icon="star" />
      <Stat label={t.afloat} value={yoursAfloat} align={align} />
      <Stat label={t.hits} value={`${state.hits}/${state.shots}`} align={align} />
    </div>
  );

  const statusEl = status ? (
    <Pop trigger={sank || lost ? seq : null}>
      <div
        aria-live="polite"
        style={{
          ...typeStyle(theme, theme.typography.body),
          color: lost ? c.warning : sank ? c.success : c.textMuted,
          textAlign: align,
        }}
      >
        {status}
      </div>
    </Pop>
  ) : null;

  const shipButtons = (
    <div
      style={row(theme.spacing.xs, {
        flexWrap: 'wrap',
        justifyContent: wide ? 'flex-start' : 'center',
      })}
    >
      {FLEET_SHIPS.map((s, i) => (
        <Button
          key={s.id}
          compact
          variant={i === ship ? 'primary' : 'secondary'}
          label={`${s.name} ${s.size}`}
          ariaLabel={fmt(labels, t.a11yShipButton, {
            ship: s.name,
            size: s.size,
            state: state.ships[i].length ? t.placed : t.notPlaced,
          })}
          onClick={() => setShip(i)}
          disabled={!placing}
          testId={`fleet-ship-${i}`}
        />
      ))}
    </div>
  );
  const setupTools = (
    <div
      style={stack(theme.spacing.sm, {
        alignItems: wide ? 'stretch' : 'center',
      })}
    >
      {shipButtons}
      <div
        style={row(theme.spacing.sm, {
          justifyContent: wide ? 'flex-start' : 'center',
          flexWrap: 'wrap',
        })}
      >
        <Button compact variant="ghost" label={`${t.turn}: ${down ? t.down : t.across}`} onClick={() => setDown((d) => !d)} disabled={!placing} testId="fleet-turn" />
        <Button compact variant="secondary" label={t.shuffle} onClick={() => dispatch('AUTO', {})} disabled={!placing} testId="fleet-shuffle" />
        <Button compact label={t.start} onClick={() => dispatch('START', {})} disabled={!placing || state.ships.some((s) => !s.length)} testId="fleet-start" />
      </div>
    </div>
  );
  const battleTools =
    allowed > 1 && !state.over ? (
      <div
        style={row(theme.spacing.sm, {
          justifyContent: wide ? 'flex-start' : 'center',
        })}
      >
        <Button compact variant="ghost" label={t.clear} onClick={() => setAimed([])} disabled={!battle || !aimed.length} />
        <Button compact label={`${t.fire} ${aimed.length}/${allowed}`} onClick={() => fire(aimed)} disabled={!battle || aimed.length !== allowed} testId="fleet-fire" />
      </div>
    ) : null;
  const enemyList = !setup ? (
    <div
      style={row(theme.spacing.xs, {
        flexWrap: 'wrap',
        justifyContent: wide ? 'flex-start' : 'center',
      })}
      aria-label={t.shipsLeft}
    >
      {FLEET_SHIPS.map((s, i) => (
        <span
          key={s.id}
          style={{
            ...typeStyle(theme, theme.typography.caption),
            color: enemySunk[i] ? c.textMuted : c.text,
            textDecoration: enemySunk[i] ? 'line-through' : 'none',
            padding: '2px 8px',
            borderRadius: theme.radii.sm,
            background: alpha(accent, enemySunk[i] ? 0.06 : 0.16),
          }}
        >
          {s.name} {s.size}
        </span>
      ))}
    </div>
  ) : null;

  const own = (w: number, ref?: React.RefObject<HTMLDivElement | null>) => (
    <Shake trigger={lost ? seq : null}>
      <Sea
        testId="fleet-own-sea"
        name={t.yours}
        width={w}
        theme={theme}
        labels={labels}
        accent={accent}
        marks={state.cpuMarks}
        ships={state.ships}
        own
        ghost={ghost}
        recent={recent.yours}
        cursor={placing ? cursor : null}
        open={() => placing}
        onTap={tapOwn}
        onHover={placing ? setCursor : undefined}
        boardRef={ref}
      />
    </Shake>
  );
  const enemy = (w: number) => (
    <div style={{ position: 'relative' }}>
      <Sea
        testId="fleet-enemy-sea"
        name={t.enemy}
        width={w}
        theme={theme}
        labels={labels}
        accent={accent}
        marks={state.yourMarks}
        ships={fleetHuntEnemyShown(state)}
        own={false}
        aimed={aimedSet}
        recent={recent.enemy}
        cursor={battle ? cursor : null}
        open={(p) => battle && state.yourMarks[p] === 0}
        onTap={tapEnemy}
        boardRef={room.board}
      />
      <FloatUp trigger={sank ? seq : null} text={sank ? '+1' : ''} color={c.success} style={{ top: '10%', right: '10%' }} />
      <Confetti fire={won ? seq : null} />
    </div>
  );
  const caption = (text: string) => (
    <div
      style={{
        ...typeStyle(theme, theme.typography.caption),
        color: c.textMuted,
        textAlign: align,
      }}
    >
      {text}
    </div>
  );

  const boards = !width ? (
    <div ref={room.board} />
  ) : setup ? (
    own(width, room.board)
  ) : wide ? (
    enemy(width)
  ) : (
    <div style={stack(theme.spacing.md, { alignItems: 'center' })}>
      {enemy(width)}
      {caption(t.yours)}
      {own(Math.round(width * 0.62))}
    </div>
  );

  return (
    <div
      ref={room.area}
      style={
        wide
          ? row(theme.spacing.lg, {
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%',
            })
          : stack(theme.spacing.md, { alignItems: 'center', width: '100%' })
      }
    >
      <style>{HOVER_CSS}</style>
      {wide ? (
        <>
          {boards}
          <div style={stack(theme.spacing.md, { width: SIDE, flex: 'none' })}>
            {stats}
            {statusEl}
            {setup ? setupTools : battleTools}
            {enemyList}
            {!setup && width ? (
              <>
                {caption(t.yours)}
                {own(SIDE)}
              </>
            ) : null}
            {caption(t.keys)}
          </div>
        </>
      ) : (
        <>
          {stats}
          {statusEl}
          {!setup ? enemyList : null}
          {boards}
          {setup ? setupTools : battleTools}
        </>
      )}
    </div>
  );
}
