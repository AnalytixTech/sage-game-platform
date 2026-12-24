import React, { memo, useEffect, useMemo, useState } from 'react';
import { ntArrange, ntIsStar, ntNumber, ntColour, NumberTilesState } from '@sagegames/game-number-tiles';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  NT_COLOUR_MARKS,
  NT_TILE_COLOURS,
  ntFeed,
  ntPlayerName,
  ntSetFaces,
  ntSetLabel,
  ntTileName,
  numberTilesEvents,
  numberTilesFrames,
  numberTilesStatus,
  numberTilesWords,
  SageLabels,
  SageTheme,
  useGameEvents,
  useNtWork,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, Pop, row, Shake, stack, typeStyle, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';

const NUMBER_TILES_ID = 'game_number_tiles_001';
const AREA_MAX = 760;

interface TileProps {
  t: number;
  size: number;
  theme: SageTheme;
  labels: SageLabels;
  /** What a star stands for, in a set. */
  face?: { n: number; colour: number };
  picked?: boolean;
  focus?: boolean;
  /** Changes when the tile is laid, so it pops. */
  bump?: number | null;
  disabled?: boolean;
  testId?: string;
  onPress?: () => void;
}

/** One tile: its number in its colour with the colour's mark beneath, or a star. */
const Tile = memo(function Tile({ t, size, theme, labels, face, picked, focus, bump, disabled, testId, onPress }: TileProps) {
  const c = theme.colors;
  const inks = NT_TILE_COLOURS[theme.mode];
  const star = ntIsStar(t);
  const skin = useSkin(NUMBER_TILES_ID);
  const colour = star ? (face && face.colour >= 0 ? face.colour : 4) : ntColour(t);
  const ink = inks[colour];
  const h = Math.round(size * 1.35);
  const body = (
    <span
      aria-hidden
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: h,
        borderRadius: Math.max(4, Math.round(size * 0.16)),
        background: skin ? 'none' : theme.mode === 'dark' ? mix(c.surfaceRaised, '#000000', 0.15) : '#fffdf6',
        boxShadow: skin ? 'none' : `0 2px 0 ${alpha('#000000', 0.25)}, inset 0 0 0 1px ${alpha(c.text, 0.18)}`,
        color: ink,
        lineHeight: 1,
        transform: picked ? `translateY(-${Math.round(size * 0.2)}px)` : undefined,
        transition: 'transform 120ms ease-out',
      }}
    >
      {skin ? skin.draw('tile', size, h, { suit: colour, n: star ? face?.n : ntNumber(t), star }) : null}
      <span style={{ display: skin ? 'none' : undefined, fontSize: Math.round(size * (star ? 0.62 : 0.56)), fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{star ? '★' : ntNumber(t)}</span>
      <span style={{ display: skin ? 'none' : undefined, fontSize: Math.round(size * 0.26), marginTop: Math.round(size * 0.06) }}>{star ? (face ? face.n : '') : NT_COLOUR_MARKS[colour]}</span>
    </span>
  );
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={ntTileName(t, labels, star ? face : undefined)}
      aria-pressed={onPress ? !!picked : undefined}
      disabled={disabled}
      onClick={onPress}
      style={{
        padding: 0,
        margin: 0,
        border: 'none',
        background: 'transparent',
        cursor: disabled ? 'default' : 'pointer',
        borderRadius: Math.max(4, Math.round(size * 0.16)),
        outline: focus ? `3px solid ${c.focus}` : picked ? `2px solid ${c.primary}` : 'none',
        outlineOffset: 2,
        touchAction: 'manipulation',
        flex: 'none',
      }}
    >
      {bump ? (
        <Pop trigger={bump} inline>
          {body}
        </Pop>
      ) : (
        body
      )}
    </button>
  );
});

export function NumberTilesView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<NumberTilesState>) {
  const motion = useMotion();
  // The computers' turns, played back one at a time.
  const pb = usePlayback(real, numberTilesFrames, motion.reduced);
  const state = pb.state;
  const w = numberTilesWords(labels);
  const off = !!paused || !!ended || state.over || pb.busy || state.turn !== 0;
  const nt = useNtWork(real, dispatch, off);
  const { events, seq } = useGameEvents(state, numberTilesEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(AREA_MAX, true);
  const c = theme.colors;
  const skin = useSkin(NUMBER_TILES_ID);
  const accent = gameAccent(theme, NUMBER_TILES_ID);
  const wide = room.wide;
  const areaWidth = room.width || 360;
  const tile = Math.max(24, Math.min(42, Math.floor((areaWidth - 24) / 15)));
  const small = Math.max(20, Math.round(tile * 0.78));

  // While the computers' turns play back, show their table; on your turn, the table you are building.
  const showWork = !pb.busy && real.turn === 0 && !real.over;
  const sets = showWork ? nt.work.sets : state.table;
  const rack = showWork ? nt.rack : state.racks[0];
  const picked = new Set(showWork ? nt.work.picked : []);

  // Tiles laid in the latest play, so they pop.
  const last = state.log.length ? state.log[state.log.length - 1] : null;
  const fresh = useMemo(() => new Set(last && last.kind === 'play' ? (last.tiles ?? []) : []), [last]);

  // The keyboard walks over your rack and then the table, tile by tile.
  const stops = useMemo(() => [...rack, ...sets.flat()], [rack, sets]);
  const [cursor, setCursor] = useState(-1);
  useEffect(() => setCursor((i) => Math.min(i, stops.length - 1)), [stops.length]);
  const cursorTile = cursor >= 0 ? stops[cursor] : undefined;
  const setOf = (t: number | undefined) => (t === undefined ? -1 : sets.findIndex((s) => s.includes(t)));

  useGameKeys((e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowright' || k === 'arrowdown') setCursor((i) => Math.min(stops.length - 1, i + 1));
    else if (k === 'arrowleft' || k === 'arrowup') setCursor((i) => Math.max(0, i - 1));
    else if (off) return false;
    else if (k === ' ' && cursorTile !== undefined) nt.pick(cursorTile);
    else if (k === 'enter' && setOf(cursorTile) >= 0 && nt.work.picked.length) nt.move(setOf(cursorTile));
    else if (k === 'n' && nt.work.picked.length) nt.move('new');
    else if (k === 'backspace' && nt.work.picked.length) nt.move('rack');
    else if (k === 'escape') nt.clearPicked();
    else if (k === 'u') nt.undo();
    else if (k === 'p' && nt.check?.ok) nt.play();
    else if (k === 'd' && !nt.changed) nt.draw();
    else if (k === 's') nt.setByNumber(!nt.byNumber);
    else return false;
    return true;
  }, !paused && !ended);

  const status = pb.busy ? labels.computerMoving : numberTilesStatus(real, labels, showWork ? nt.check : null, nt.work.picked.length);
  const scored = findEvent(events, 'scored');
  const caption = { ...typeStyle(theme, theme.typography.caption), color: c.textMuted };

  // The rack is drawn to fit its rows of tiles.
  const rackStep = Math.round(tile * 1.35) + 4;
  const rackRows = Math.max(1, Math.ceil(rack.length / Math.max(1, Math.floor((areaWidth - 12) / (tile + 4)))));
  const rackTop = Math.round(tile * 0.3);
  const rackHeight = rackTop + rackRows * rackStep + 8;
  const table = (
    <div
      data-testid="nt-table"
      role="list"
      aria-label={w.table}
      style={{
        ...row(Math.round(tile * 0.4), { flexWrap: 'wrap', alignContent: 'flex-start', alignItems: 'flex-start' }),
        minHeight: tile * 3,
        maxHeight: wide && room.height ? Math.max(tile * 4, room.height - tile * 4) : undefined,
        overflowY: 'auto',
        padding: Math.round(tile * 0.35),
        borderRadius: theme.radii.md,
        background: skin ? alpha('#ffffff', 0.28) : mix(accent, c.surface, 0.86),
        boxShadow: `inset 0 0 0 1px ${alpha(c.text, 0.14)}`,
      }}
    >
      {sets.length ? null : <span style={{ ...caption, alignSelf: 'center' }}>{w.emptyTable}</span>}
      {sets.map((set, i) => {
        const whole = !!ntArrange(set);
        const faces = whole ? ntSetFaces(set) : undefined;
        return (
          <div
            key={`${i}-${set[0]}`}
            role="listitem"
            data-testid={`nt-set-${i}`}
            aria-label={ntSetLabel(set, labels)}
            style={{
              ...row(2, { alignItems: 'flex-end' }),
              padding: 3,
              borderRadius: theme.radii.sm,
              background: whole ? 'transparent' : alpha(c.danger, 0.14),
              boxShadow: whole ? undefined : `inset 0 0 0 2px ${c.danger}`,
            }}
          >
            {set.map((t, j) => (
              <Tile
                key={t}
                t={t}
                size={small}
                theme={theme}
                labels={labels}
                face={faces?.[j]}
                picked={picked.has(t)}
                focus={stops[cursor] === t}
                bump={fresh.has(t) ? state.logCount : null}
                disabled={off}
                testId={`nt-table-${t}`}
                onPress={() => {
                  setCursor(stops.indexOf(t));
                  nt.pick(t);
                }}
              />
            ))}
            {showWork && nt.work.picked.length && !off ? <Button compact variant="ghost" label="+" ariaLabel={`${w.addHere} (${fmt(labels, w.set, { n: i + 1 })})`} onClick={() => nt.move(i)} testId={`nt-add-${i}`} /> : null}
            {whole ? null : <span style={{ ...caption, color: c.danger, alignSelf: 'center', padding: '0 4px' }}>{w.notWhole}</span>}
          </div>
        );
      })}
    </div>
  );

  const rackEl = (
    <div style={stack(6)}>
      <div style={row(8, { alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' })}>
        <span style={{ ...typeStyle(theme, theme.typography.body), fontWeight: 700 }}>{w.rack}</span>
        <span style={caption}>{nt.work.picked.length ? fmt(labels, w.picked, { n: nt.work.picked.length }) : fmt(labels, w.tilesLeft, { n: rack.length })}</span>
      </div>
      <div
        data-testid="nt-rack"
        role="group"
        aria-label={w.rack}
        style={{
          ...row(4, { flexWrap: 'wrap', alignItems: 'flex-end' }),
          position: 'relative',
          minHeight: Math.round(tile * 1.6),
          padding: `${Math.round(tile * 0.3)}px 8px 8px`,
          borderRadius: theme.radii.md,
          isolation: 'isolate',
          ...(skin ? { boxSizing: 'border-box' as const, height: rackHeight, alignContent: 'flex-start' as const } : { background: theme.mode === 'dark' ? mix(accent, '#000000', 0.55) : mix(accent, '#3b2412', 0.55) }),
        }}
      >
        {skin?.behind('rack', areaWidth, rackHeight, { rows: rackRows, step: rackStep, top: rackTop })}
        {rack.map((t, i) => (
          <Tile
            key={t}
            t={t}
            size={tile}
            theme={theme}
            labels={labels}
            picked={picked.has(t)}
            focus={cursor === i}
            disabled={off}
            testId={`nt-rack-${t}`}
            onPress={() => {
              setCursor(i);
              nt.pick(t);
            }}
          />
        ))}
        <FloatUp trigger={scored ? seq : null} text={scored ? `+${scored.points}` : ''} color={c.success} style={{ top: -6, right: 12 }} />
      </div>
    </div>
  );

  const buttons: React.ReactNode[] = [];
  if (!off && showWork) {
    if (nt.work.picked.length) {
      buttons.push(<Button key="new" compact label={w.newSet} onClick={() => nt.move('new')} testId="nt-new-set" />);
      if (nt.work.picked.some((t) => real.racks[0].includes(t))) buttons.push(<Button key="back" compact variant="secondary" label={w.backToRack} onClick={() => nt.move('rack')} testId="nt-back" />);
    }
    buttons.push(<Button key="play" compact label={w.play} disabled={!nt.check?.ok} onClick={nt.play} testId="nt-play" />);
    if (nt.changed) buttons.push(<Button key="undo" compact variant="secondary" label={w.undo} onClick={nt.undo} testId="nt-undo" />);
    else buttons.push(<Button key="draw" compact variant="secondary" label={real.pool.length ? w.draw : w.pass} onClick={nt.draw} testId="nt-draw" />);
    buttons.push(<Button key="sort" compact variant="ghost" label={nt.byNumber ? w.sortColour : w.sortNumber} onClick={() => nt.setByNumber(!nt.byNumber)} testId="nt-sort" />);
  }
  const actions = buttons.length ? <div style={row(8, { flexWrap: 'wrap', justifyContent: wide ? 'flex-start' : 'center' })}>{buttons}</div> : null;

  const players = (
    <div role="list" style={stack(6, { alignSelf: 'stretch' })}>
      {state.racks.map((r, p) => {
        const active = !state.over && state.turn === p;
        return (
          <div
            key={p}
            role="listitem"
            data-testid={`nt-player-${p}`}
            style={{
              ...row(8, { alignItems: 'center' }),
              padding: '6px 10px',
              borderRadius: theme.radii.md,
              background: active ? alpha(accent, 0.16) : c.surfaceAlt,
              border: `1px solid ${active ? accent : 'transparent'}`,
            }}
          >
            <div style={stack(0, { flex: 1, minWidth: 0 })}>
              <span style={{ ...typeStyle(theme, theme.typography.body), fontWeight: 700 }}>{ntPlayerName(p, labels)}</span>
              {!state.opened[p] && state.opening ? <span style={caption}>{w.notOpened}</span> : null}
            </div>
            <Pop trigger={r.length} inline>
              <span style={{ ...typeStyle(theme, theme.typography.body), fontVariantNumeric: 'tabular-nums', color: r.length <= 2 && p > 0 ? c.danger : c.text }}>{fmt(labels, w.tilesLeft, { n: r.length })}</span>
            </Pop>
          </div>
        );
      })}
      <span style={caption} data-testid="nt-pool">
        {state.pool.length ? fmt(labels, w.pool, { n: state.pool.length }) : w.poolEmpty}
      </span>
    </div>
  );

  const feed = ntFeed(state, labels, wide ? 5 : 2);
  const feedEl = feed.length ? (
    <div aria-hidden style={stack(2)}>
      {feed.map((f) => (
        <div key={f.n} style={{ ...caption, color: f.by === 0 ? c.text : c.textMuted }}>
          {f.text}
        </div>
      ))}
    </div>
  ) : null;

  const statusEl = status ? (
    <Shake trigger={nt.check && !nt.check.ok && nt.check.reason === 'badSet' ? nt.bad.size : null}>
      <div aria-live="polite" data-testid="nt-status" style={{ ...typeStyle(theme, theme.typography.body), color: c.text, textAlign: wide ? 'left' : 'center' }}>
        {status}
      </div>
    </Shake>
  ) : null;

  const main = (
    <div ref={room.board} style={stack(theme.spacing.md, { width: wide ? areaWidth : '100%', maxWidth: AREA_MAX, flex: wide ? 'none' : undefined })}>
      {table}
      {rackEl}
    </div>
  );

  if (wide) {
    return (
      <div ref={room.area} data-testid="number-tiles" style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center', width: '100%' })}>
        {main}
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          {players}
          {statusEl}
          {actions}
          {feedEl}
          <div style={caption}>{w.keysHint}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} data-testid="number-tiles" style={stack(theme.spacing.md, { alignItems: 'stretch', width: '100%' })}>
      <div style={row(6, { flexWrap: 'wrap', justifyContent: 'center' })}>
        {state.racks.slice(1).map((r, i) => (
          <span key={i} data-testid={`nt-player-${i + 1}`} style={{ ...caption, padding: '2px 8px', borderRadius: theme.radii.sm, background: state.turn === i + 1 && !state.over ? alpha(accent, 0.2) : c.surfaceAlt, color: c.text }}>
            {ntPlayerName(i + 1, labels)}: {fmt(labels, w.tilesLeft, { n: r.length })}
          </span>
        ))}
        <span style={caption} data-testid="nt-pool">
          {state.pool.length ? fmt(labels, w.pool, { n: state.pool.length }) : w.poolEmpty}
        </span>
      </div>
      {feedEl}
      {main}
      {statusEl}
      {actions}
    </div>
  );
}
