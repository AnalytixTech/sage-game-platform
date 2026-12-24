import React, { CSSProperties, useState } from 'react';
import { WORD_GRID_CENTRE, WORD_GRID_PREMIUMS, WORD_GRID_SIZE, WORD_GRID_WILD, wordGridCanExchange, WordGridPlacement, wordGridPreview, WordGridState, wordGridValue } from '@sagegames/game-word-grid';
import {
  alpha,
  fmt,
  gameAccent,
  GameViewProps,
  SageTheme,
  useGameEvents,
  usePlayback,
  wordGridCellName,
  wordGridEvents,
  wordGridFrames,
  wordGridLastTiles,
  wordGridPremiumColor,
  wordGridPremiumName,
  wordGridStatus,
  wordGridText,
  WordGridText,
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, font, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';
import { bare } from '../skin';

const WORD_GRID_ID = 'game_word_grid_001';
const BOARD_MAX = 600;
const N = WORD_GRID_SIZE;
/** The premium squares of each kind, for a skin's board. */
const PREMIUMS = Object.fromEntries((['W3', 'W2', 'L3', 'L2'] as const).map((kind) => [kind.toLowerCase(), WORD_GRID_PREMIUMS.flatMap((p, i) => (p === kind ? [i] : [])).join(' ')]));
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

/** The next square from `cell` going across or down, skipping filled squares; the same square at the edge. */
function stepFrom(cell: number, across: boolean, filled: (cell: number) => boolean, dir = 1): number {
  const r = Math.floor(cell / N);
  let p = cell;
  for (;;) {
    const next = across ? p + dir : p + dir * N;
    if (next < 0 || next >= N * N || (across && Math.floor(next / N) !== r)) return cell;
    p = next;
    if (!filled(p)) return p;
  }
}

function Tile({ letter, value, size, theme, accent, state, label, onClick, disabled, testId }: {
  letter: string;
  value: number | null;
  size: number;
  theme: SageTheme;
  accent: string;
  state?: 'selected' | 'swap' | 'pending' | 'placed';
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  testId?: string;
}) {
  const c = theme.colors;
  const skin = useSkin(WORD_GRID_ID);
  const ring = state === 'selected' ? accent : state === 'swap' ? c.danger : state === 'pending' ? accent : c.border;
  const style: CSSProperties = {
    width: size,
    height: size,
    position: 'relative',
    borderRadius: Math.max(3, size * 0.14),
    border: `${state && state !== 'placed' ? 2 : 1}px solid ${ring}`,
    background: state === 'pending' || state === 'selected' ? alpha(accent, 0.22) : c.surfaceRaised,
    color: c.text,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: size * 0.52,
    lineHeight: 1,
    padding: 0,
    cursor: onClick && !disabled ? 'pointer' : 'default',
    transform: state === 'selected' ? `translateY(-${Math.round(size * 0.12)}px)` : undefined,
    transition: 'transform 120ms ease',
    ...font(theme, 'bold'),
    ...(skin ? { ...bare, color: skin.color('print') } : null),
  };
  const body = (
    <>
      {skin?.behind('tile', size, size, { edge: state === 'selected' ? 'chosen' : state === 'swap' ? 'swap' : '' })}
      {letter === WORD_GRID_WILD ? '' : letter.toUpperCase()}
      {value !== null && value > 0 ? <span style={{ position: 'absolute', right: size * 0.08, bottom: size * 0.04, fontSize: size * 0.24, color: skin ? skin.color('print') : c.textMuted }}>{value}</span> : null}
    </>
  );
  if (!onClick) return <div role="img" aria-label={label} data-testid={testId} style={style}>{body}</div>;
  return (
    <button type="button" aria-label={label} aria-pressed={state === 'selected' || state === 'swap' ? true : undefined} data-testid={testId} disabled={disabled} onClick={onClick} style={style}>
      {body}
    </button>
  );
}

function cellLabel(cell: number, letter: string, pendingTile: boolean, text: WordGridText, labels: GameViewProps['labels']): string {
  const name = wordGridCellName(cell);
  if (letter) return fmt(labels, pendingTile ? text.cellPending : text.cellLetter, { name, letter: letter.toUpperCase() });
  const premium = cell === WORD_GRID_CENTRE ? `${text.centre}, ${text.W2}` : wordGridPremiumName(WORD_GRID_PREMIUMS[cell], text);
  return premium ? fmt(labels, text.cellPremium, { name, premium }) : fmt(labels, text.cellEmpty, { name });
}

export function WordGridView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<WordGridState>) {
  const motion = useMotion();
  // Your play and the computer's reply, one after the other.
  const pb = usePlayback(real, wordGridFrames, motion.reduced);
  const state = pb.state;
  const text = wordGridText(labels);
  const c = theme.colors;
  const skin = useSkin(WORD_GRID_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, WORD_GRID_ID);
  const off = !!paused || !!ended || state.over || pb.busy;
  const rack = state.racks[0];
  const rackKey = `${real.plies}|${real.racks[0].join('')}`;

  const [pending, setPending] = useState<WordGridPlacement[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [order, setOrder] = useState<number[]>(() => real.racks[0].map((_, i) => i));
  const [swapping, setSwapping] = useState<ReadonlySet<number> | null>(null);
  const [cursor, setCursor] = useState(WORD_GRID_CENTRE);
  const [across, setAcross] = useState(true);
  const [wildAsk, setWildAsk] = useState<{ cell: number; index: number } | null>(null);
  const [bad, setBad] = useState(0);
  const [seenKey, setSeenKey] = useState(rackKey);
  if (seenKey !== rackKey) {
    // A new turn: tiles go back to the rack in their order.
    setSeenKey(rackKey);
    setPending([]);
    setSelected(null);
    setOrder(real.racks[0].map((_, i) => i));
    setSwapping(null);
    setWildAsk(null);
  }

  const { events, seq } = useGameEvents(real, wordGridEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const side = room.width ? Math.max(0, Math.min(room.width, Math.max(BOARD_MIN, room.height)) - (skin ? 16 : 0)) : 0;
  const cellSize = side / N;

  const pendingAt = new Map(pending.map((p) => [p.cell, p]));
  const used = new Set(pending.map((p) => p.index));
  const filled = (cell: number) => !!state.board[cell] || pendingAt.has(cell);
  const letterOf = (p: WordGridPlacement) => (rack[p.index] === WORD_GRID_WILD ? p.letter ?? '' : rack[p.index]);
  const preview = pending.length && !off ? wordGridPreview(state, pending) : null;
  const status = pb.busy ? labels.computerMoving : wordGridStatus(state, text, labels, preview);
  const last = wordGridLastTiles(state);
  const scored = events.find((e) => e.kind === 'scored');
  const canSwap = wordGridCanExchange(state);

  const place = (cell: number, index: number, letter?: string) => {
    if (off || filled(cell) || used.has(index) || index >= rack.length) return false;
    if (rack[index] === WORD_GRID_WILD && !letter) {
      setWildAsk({ cell, index });
      return true;
    }
    setPending([...pending, letter ? { cell, index, letter } : { cell, index }]);
    setSelected(null);
    setCursor(stepFrom(cell, across, (p) => p === cell || filled(p)));
    return true;
  };
  const takeBack = (cell: number) => setPending(pending.filter((p) => p.cell !== cell));
  const recall = () => {
    setPending([]);
    setSelected(null);
    setWildAsk(null);
  };
  const submit = () => {
    if (off || !pending.length) return;
    if (!preview?.ok) {
      setBad((n) => n + 1);
      return;
    }
    dispatch('PLAY', { tiles: pending });
  };
  const shuffle = () => {
    // Only the order on screen changes; it is not part of the game.
    const next = order.slice();
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    setOrder(next);
  };
  const onCell = (cell: number) => {
    if (off) return;
    if (pendingAt.has(cell)) {
      takeBack(cell);
      setCursor(cell);
      return;
    }
    if (!state.board[cell] && selected !== null && place(cell, selected)) return;
    if (cell === cursor) setAcross((a) => !a);
    setCursor(cell);
  };
  const onRackTile = (index: number) => {
    if (off) return;
    if (swapping) {
      const next = new Set(swapping);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      setSwapping(next);
      return;
    }
    setSelected(selected === index ? null : index);
  };
  const typeLetter = (letter: string) => {
    let target = cursor;
    if (filled(target)) target = stepFrom(target, across, filled);
    if (filled(target)) return false;
    const exact = rack.findIndex((t, i) => t === letter && !used.has(i));
    if (exact >= 0) return place(target, exact);
    const wild = rack.findIndex((t, i) => t === WORD_GRID_WILD && !used.has(i));
    return wild >= 0 ? place(target, wild, letter) : false;
  };

  useGameKeys((e) => {
    if (off) return false;
    const key = e.key;
    if (wildAsk) {
      if (/^[a-zA-Z]$/.test(key)) {
        place(wildAsk.cell, wildAsk.index, key.toLowerCase());
        setWildAsk(null);
        return true;
      }
      if (key === 'Escape') {
        setWildAsk(null);
        return true;
      }
      return false;
    }
    if (swapping) {
      if (key === 'Escape') {
        setSwapping(null);
        return true;
      }
      return false;
    }
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -N, ArrowDown: N };
    if (key in moves) {
      const r = Math.floor(cursor / N);
      const next = cursor + moves[key];
      if (next >= 0 && next < N * N && (Math.abs(moves[key]) === N || Math.floor(next / N) === r)) setCursor(next);
      return true;
    }
    if (key === ' ') {
      setAcross((a) => !a);
      return true;
    }
    if (key === 'Enter') {
      submit();
      return true;
    }
    if (key === 'Escape') {
      recall();
      return true;
    }
    if (key === 'Backspace') {
      const lastTile = pending[pending.length - 1];
      if (lastTile) {
        takeBack(lastTile.cell);
        setCursor(lastTile.cell);
      }
      return true;
    }
    if (/^[a-zA-Z]$/.test(key)) return typeLetter(key.toLowerCase());
    return false;
  }, !paused && !ended);

  const wide = room.wide;
  const stats = (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={labels.you} value={state.scores[0]} align={wide ? 'left' : 'center'} icon="star" />
      <Stat label={labels.computer} value={state.scores[1]} align={wide ? 'left' : 'center'} />
      <Stat label={text.bag} value={state.bag.length} align={wide ? 'left' : 'center'} />
    </div>
  );
  const statusEl = status ? (
    <Shake trigger={bad || null}>
      <Pop trigger={preview ? `${preview.ok}${pending.length}` : null}>
        <div aria-live="polite" data-testid="word-grid-status" style={{ ...typeStyle(theme, theme.typography.body), color: preview && !preview.ok ? c.warning : preview ? c.success : c.textMuted, textAlign: wide ? 'left' : 'center' }}>
          {status}
        </div>
      </Pop>
    </Shake>
  ) : null;

  const tileSize = Math.max(34, Math.min(52, (wide ? 240 : side || 320) / 7.6));
  const opponent = state.racks[1];
  const opponentRack = (
    <div aria-label={fmt(labels, text.opponentRack, { cpu: labels.computer })} style={row(4, { alignItems: 'center', justifyContent: wide ? 'flex-start' : 'center', flexWrap: 'wrap' })}>
      <span style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted, marginRight: 6 }}>{fmt(labels, text.opponentRack, { cpu: labels.computer })}</span>
      {state.openRacks && opponent.every((t) => t !== '')
        ? opponent.map((t, i) => <Tile key={i} letter={t} value={wordGridValue(t)} size={Math.round(tileSize * 0.6)} theme={theme} accent={accent} label={t === WORD_GRID_WILD ? text.wildTile : t.toUpperCase()} />)
        : <span style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{fmt(labels, text.hiddenTiles, { n: opponent.length })}</span>}
    </div>
  );

  const rackEl = (
    <div role="group" aria-label={text.rackLabel} data-testid="word-grid-rack" style={row(6, { justifyContent: wide ? 'flex-start' : 'center', flexWrap: 'wrap', minHeight: tileSize + 8, paddingTop: 6, ...(skin ? { position: 'relative', isolation: 'isolate', paddingBottom: 6 } : null) })}>
      {skin ? <div aria-hidden style={{ position: 'absolute', zIndex: -1, bottom: -4, left: wide ? 0 : `calc(50% - ${tileSize * 3.8}px)` }}>{skin.draw('rack', tileSize * 7.6, 18)}</div> : null}
      {order
        .filter((i) => i < rack.length && !used.has(i))
        .map((i) => {
          const t = rack[i];
          const label = t === WORD_GRID_WILD ? text.wildTile : fmt(labels, text.rackTile, { letter: t.toUpperCase(), n: wordGridValue(t) });
          return (
            <Tile
              key={i}
              letter={t}
              value={t === WORD_GRID_WILD ? null : wordGridValue(t)}
              size={tileSize}
              theme={theme}
              accent={accent}
              state={swapping?.has(i) ? 'swap' : selected === i ? 'selected' : undefined}
              label={label}
              onClick={() => onRackTile(i)}
              disabled={off}
              testId={`word-grid-tile-${i}`}
            />
          );
        })}
    </div>
  );

  const buttons = swapping ? (
    <div style={row(theme.spacing.sm, { flexWrap: 'wrap', justifyContent: wide ? 'flex-start' : 'center' })}>
      <span style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted, alignSelf: 'center' }}>{text.pickSwap}</span>
      <Button compact label={fmt(labels, text.confirmSwap, { n: swapping.size })} disabled={off || !swapping.size} onClick={() => {
        dispatch('EXCHANGE', { tiles: [...swapping] });
        setSwapping(null);
      }} />
      <Button compact variant="ghost" label={text.cancel} onClick={() => setSwapping(null)} />
    </div>
  ) : (
    <div style={row(theme.spacing.sm, { flexWrap: 'wrap', justifyContent: wide ? 'flex-start' : 'center' })}>
      <Button compact label={text.play} disabled={off || !preview?.ok} onClick={submit} testId="word-grid-play" />
      <Button compact variant="secondary" label={text.recall} disabled={off || !pending.length} onClick={recall} />
      <Button compact variant="secondary" label={text.shuffle} disabled={off} onClick={shuffle} />
      <Button compact variant="secondary" label={text.exchange} ariaLabel={canSwap ? text.exchange : text.noSwap} disabled={off || !canSwap} onClick={() => {
        recall();
        setSwapping(new Set());
      }} />
      <Button compact variant="ghost" label={text.pass} disabled={off} onClick={() => dispatch('PASS', {})} />
    </div>
  );

  const board = side ? (
    <div ref={room.board} style={{ position: 'relative', width: side, height: side, flex: 'none', ...(skin ? { isolation: 'isolate', margin: 8 } : null) }}>
      {skin?.behind('board', side, side, { n: N, ...PREMIUMS })}
      <div
        role="group"
        aria-label="Word Grid"
        data-testid="word-grid"
        style={{ display: 'grid', gridTemplateColumns: `repeat(${N}, 1fr)`, gap: 1, width: side, height: side, ...(skin ? null : { background: c.border, borderRadius: theme.radii.md, overflow: 'hidden', border: `1px solid ${c.border}` }) }}
      >
        {state.board.map((ch, cell) => {
          const p = pendingAt.get(cell);
          const letter = p ? letterOf(p) : ch;
          const premium = WORD_GRID_PREMIUMS[cell];
          const wild = p ? rack[p.index] === WORD_GRID_WILD : state.wild.includes(cell);
          const lastBy = last.get(cell);
          const isCursor = cell === cursor && !off;
          const bg = letter ? (p ? alpha(accent, 0.3) : lastBy === 'cpu' ? alpha(c.warning, 0.3) : lastBy === 'you' ? alpha(c.highlight, 0.3) : c.surfaceRaised) : wordGridPremiumColor(premium, theme, accent) ?? c.surface;
          return (
            <button
              key={cell}
              type="button"
              aria-label={cellLabel(cell, letter, !!p, text, labels)}
              data-testid={`word-grid-cell-${cell}`}
              onClick={() => onCell(cell)}
              disabled={off || (!!ch && !p)}
              style={{
                position: 'relative',
                padding: 0,
                border: 'none',
                outline: isCursor ? `2px solid ${c.focus}` : p && !skin ? `2px solid ${accent}` : 'none',
                outlineOffset: -2,
                background: skin ? 'none' : bg,
                isolation: 'isolate',
                color: skin ? skin.color(letter ? 'print' : 'squarePrint') : letter ? c.text : c.textMuted,
                fontSize: letter ? cellSize * 0.55 : cellSize * 0.3,
                lineHeight: 1,
                cursor: off ? 'default' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                ...font(theme, letter ? 'bold' : 'medium'),
              }}
            >
              {skin && letter ? skin.behind('tile', cellSize - 1, cellSize - 1, { edge: p ? 'chosen' : lastBy ?? '' }) : null}
              {letter ? letter.toUpperCase() : cell === WORD_GRID_CENTRE ? '★' : premium ? text[`${premium}short` as const] : ''}
              {letter && !wild ? <span style={{ position: 'absolute', right: 1, bottom: 0, fontSize: cellSize * 0.24, color: skin ? skin.color('print') : c.textMuted }}>{wordGridValue(letter)}</span> : null}
              {isCursor && !letter ? <span aria-hidden style={{ position: 'absolute', fontSize: cellSize * 0.4, color: c.focus }}>{across ? '›' : '⌄'}</span> : null}
            </button>
          );
        })}
      </div>
      <FloatUp trigger={scored ? seq : null} text={scored && scored.kind === 'scored' ? `+${scored.points}` : ''} color={c.success} style={{ top: '40%', left: '45%' }} />
      {wildAsk ? (
        <div role="dialog" aria-label={text.wildPick} style={{ position: 'absolute', inset: '15%', background: c.surfaceRaised, border: `1px solid ${c.border}`, borderRadius: theme.radii.lg, padding: theme.spacing.md, display: 'flex', flexDirection: 'column', gap: theme.spacing.sm }}>
          <div style={{ ...typeStyle(theme, theme.typography.body), color: c.text }}>{text.wildPick}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
            {LETTERS.split('').map((l) => (
              <button
                key={l}
                type="button"
                aria-label={l.toUpperCase()}
                onClick={() => {
                  place(wildAsk.cell, wildAsk.index, l);
                  setWildAsk(null);
                }}
                style={{ minHeight: 32, borderRadius: theme.radii.sm, border: `1px solid ${c.border}`, background: c.surface, color: c.text, ...font(theme, 'bold') }}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <Button compact variant="ghost" label={text.cancel} onClick={() => setWildAsk(null)} />
        </div>
      ) : null}
    </div>
  ) : (
    <div ref={room.board} />
  );

  if (wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        {board}
        <div style={stack(theme.spacing.md, { width: 260, flex: 'none' })}>
          {stats}
          {statusEl}
          {opponentRack}
          {rackEl}
          {buttons}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{text.keysHint}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.sm, { alignItems: 'center', width: '100%' })}>
      {stats}
      {statusEl}
      {board}
      {opponentRack}
      {rackEl}
      {buttons}
    </div>
  );
}
