import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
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
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, font, Pop, Shake, SIDE_PANEL, squareFit, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { bare } from '../skin';

const WORD_GRID_ID = 'game_word_grid_001';
const BOARD_MAX = 600;
const N = WORD_GRID_SIZE;
/** The premium squares of each kind, for a skin's board. */
const PREMIUMS = Object.fromEntries((['W3', 'W2', 'L3', 'L2'] as const).map((kind) => [kind.toLowerCase(), WORD_GRID_PREMIUMS.flatMap((p, i) => (p === kind ? [i] : [])).join(' ')]));
const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');

function RackTile({ letter, size, theme, accent, mark, label, onPress, disabled }: {
  letter: string;
  size: number;
  theme: SageTheme;
  accent: string;
  mark?: 'selected' | 'swap';
  label: string;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const c = theme.colors;
  const value = letter === WORD_GRID_WILD ? 0 : wordGridValue(letter);
  const skin = useSkin(WORD_GRID_ID);
  const ring = mark === 'selected' ? accent : mark === 'swap' ? c.danger : c.border;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'image'}
      accessibilityLabel={label}
      accessibilityState={{ selected: !!mark, disabled }}
      disabled={!onPress || disabled}
      onPress={onPress}
      style={{
        width: size,
        height: size,
        borderRadius: Math.max(3, size * 0.14),
        borderWidth: mark ? 2 : 1,
        borderColor: ring,
        backgroundColor: mark === 'selected' ? alpha(accent, 0.22) : c.surfaceRaised,
        alignItems: 'center',
        justifyContent: 'center',
        transform: mark === 'selected' ? [{ translateY: -Math.round(size * 0.12) }] : undefined,
        ...(skin ? bare : null),
      }}
    >
      {skin?.behind('tile', size, size, { edge: mark === 'selected' ? 'chosen' : mark === 'swap' ? 'swap' : '' })}
      <Text style={[font(theme, 'bold'), { fontSize: size * 0.5, color: skin ? skin.color('print') : c.text }]}>{letter === WORD_GRID_WILD ? '' : letter.toUpperCase()}</Text>
      {value > 0 ? <Text style={{ position: 'absolute', right: size * 0.08, bottom: size * 0.02, fontSize: size * 0.24, color: skin ? skin.color('print') : c.textMuted }}>{value}</Text> : null}
    </Pressable>
  );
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
  const [wildAsk, setWildAsk] = useState<{ cell: number; index: number } | null>(null);
  const [bad, setBad] = useState(0);
  const [seenKey, setSeenKey] = useState(rackKey);
  if (seenKey !== rackKey) {
    setSeenKey(rackKey);
    setPending([]);
    setSelected(null);
    setOrder(real.racks[0].map((_, i) => i));
    setSwapping(null);
    setWildAsk(null);
  }

  const { events, seq } = useGameEvents(real, wordGridEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const side = squareFit(room) - (skin ? 16 : 0);
  const cellSize = (side - (N - 1)) / N;

  const pendingAt = new Map(pending.map((p) => [p.cell, p]));
  const used = new Set(pending.map((p) => p.index));
  const preview = pending.length && !off ? wordGridPreview(state, pending) : null;
  const status = pb.busy ? labels.computerMoving : wordGridStatus(state, text, labels, preview);
  const last = wordGridLastTiles(state);
  const scored = events.find((e) => e.kind === 'scored');
  const canSwap = wordGridCanExchange(state);

  const place = (cell: number, index: number, letter?: string) => {
    if (off || state.board[cell] || pendingAt.has(cell) || used.has(index)) return;
    if (rack[index] === WORD_GRID_WILD && !letter) {
      setWildAsk({ cell, index });
      return;
    }
    setPending([...pending, letter ? { cell, index, letter } : { cell, index }]);
    setSelected(null);
  };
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
    const next = order.slice();
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    setOrder(next);
  };
  const onCell = (cell: number) => {
    if (off) return;
    if (pendingAt.has(cell)) setPending(pending.filter((p) => p.cell !== cell));
    else if (selected !== null) place(cell, selected);
  };
  const onRackTile = (index: number) => {
    if (off) return;
    if (swapping) {
      const next = new Set(swapping);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      setSwapping(next);
    } else setSelected(selected === index ? null : index);
  };

  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={labels.you} value={state.scores[0]} align={align} icon="star" />
      <Stat label={labels.computer} value={state.scores[1]} align={align} />
      <Stat label={text.bag} value={state.bag.length} align={align} />
    </View>
  );
  const statusEl = status ? (
    <Shake trigger={bad || null}>
      <Pop trigger={preview ? `${preview.ok}${pending.length}` : null}>
        <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: preview && !preview.ok ? c.warning : preview ? c.success : c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
          {status}
        </Text>
      </Pop>
    </Shake>
  ) : null;

  const tileSize = Math.max(34, Math.min(50, (room.wide ? SIDE_PANEL : side) / 7.8));
  const opponent = state.racks[1];
  const opponentRack = (
    <View accessibilityLabel={fmt(labels, text.opponentRack, { cpu: labels.computer })} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, justifyContent: align }}>
      <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted, marginRight: 6 }]}>{fmt(labels, text.opponentRack, { cpu: labels.computer })}</Text>
      {state.openRacks && opponent.every((t) => t !== '') ? (
        opponent.map((t, i) => <RackTile key={i} letter={t} size={Math.round(tileSize * 0.6)} theme={theme} accent={accent} label={t === WORD_GRID_WILD ? text.wildTile : t.toUpperCase()} />)
      ) : (
        <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{fmt(labels, text.hiddenTiles, { n: opponent.length })}</Text>
      )}
    </View>
  );
  const rackEl = (
    <View accessibilityLabel={text.rackLabel} testID="word-grid-rack" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: align, minHeight: tileSize + 8, paddingTop: 6, paddingBottom: skin ? 6 : 0 }}>
      {skin ? <View style={{ position: 'absolute', bottom: -4, left: room.wide ? 0 : '50%', marginLeft: room.wide ? 0 : -tileSize * 3.8 }}>{skin.draw('rack', tileSize * 7.6, 18)}</View> : null}
      {order
        .filter((i) => i < rack.length && !used.has(i))
        .map((i) => {
          const t = rack[i];
          return (
            <RackTile
              key={i}
              letter={t}
              size={tileSize}
              theme={theme}
              accent={accent}
              mark={swapping?.has(i) ? 'swap' : selected === i ? 'selected' : undefined}
              label={t === WORD_GRID_WILD ? text.wildTile : fmt(labels, text.rackTile, { letter: t.toUpperCase(), n: wordGridValue(t) })}
              onPress={() => onRackTile(i)}
              disabled={off}
            />
          );
        })}
    </View>
  );
  const buttons = swapping ? (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, justifyContent: align, alignItems: 'center' }}>
      <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{text.pickSwap}</Text>
      <Button
        compact
        label={fmt(labels, text.confirmSwap, { n: swapping.size })}
        disabled={off || !swapping.size}
        onPress={() => {
          dispatch('EXCHANGE', { tiles: [...swapping] });
          setSwapping(null);
        }}
      />
      <Button compact variant="ghost" label={text.cancel} onPress={() => setSwapping(null)} />
    </View>
  ) : (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, justifyContent: align }}>
      <Button compact label={text.play} disabled={off || !preview?.ok} onPress={submit} testID="word-grid-play" />
      <Button compact variant="secondary" label={text.recall} disabled={off || !pending.length} onPress={recall} />
      <Button compact variant="secondary" label={text.shuffle} disabled={off} onPress={shuffle} />
      <Button
        compact
        variant="secondary"
        label={text.exchange}
        accessibilityLabel={canSwap ? text.exchange : text.noSwap}
        disabled={off || !canSwap}
        onPress={() => {
          recall();
          setSwapping(new Set());
        }}
      />
      <Button compact variant="ghost" label={text.pass} disabled={off} onPress={() => dispatch('PASS', {})} />
    </View>
  );

  const board = (
    <View onLayout={room.onBoardLayout} style={{ width: side, height: side, margin: skin ? 8 : 0 }}>
      {skin?.behind('board', side, side, { n: N, ...PREMIUMS })}
      <View testID="word-grid" style={{ width: side, height: side, flexDirection: 'row', flexWrap: 'wrap', gap: 1, backgroundColor: skin ? 'transparent' : c.border, borderRadius: theme.radii.md, overflow: skin ? 'visible' : 'hidden' }}>
        {state.board.map((ch, cell) => {
          const p = pendingAt.get(cell);
          const letter = p ? (rack[p.index] === WORD_GRID_WILD ? p.letter ?? '' : rack[p.index]) : ch;
          const premium = WORD_GRID_PREMIUMS[cell];
          const wild = p ? rack[p.index] === WORD_GRID_WILD : state.wild.includes(cell);
          const lastBy = last.get(cell);
          const bg = letter ? (p ? alpha(accent, 0.3) : lastBy === 'cpu' ? alpha(c.warning, 0.3) : lastBy === 'you' ? alpha(c.highlight, 0.3) : c.surfaceRaised) : wordGridPremiumColor(premium, theme, accent) ?? c.surface;
          const name = wordGridCellName(cell);
          const premiumName = cell === WORD_GRID_CENTRE ? `${text.centre}, ${text.W2}` : wordGridPremiumName(premium, text);
          const label = letter
            ? fmt(labels, p ? text.cellPending : text.cellLetter, { name, letter: letter.toUpperCase() })
            : premiumName
              ? fmt(labels, text.cellPremium, { name, premium: premiumName })
              : fmt(labels, text.cellEmpty, { name });
          return (
            <Pressable
              key={cell}
              accessibilityRole="button"
              accessibilityLabel={label}
              disabled={off || (!!ch && !p)}
              onPress={() => onCell(cell)}
              style={{ width: cellSize, height: cellSize, backgroundColor: skin ? 'transparent' : bg, alignItems: 'center', justifyContent: 'center', borderWidth: p && !skin ? 2 : 0, borderColor: accent }}
            >
              {skin && letter ? skin.behind('tile', cellSize, cellSize, { edge: p ? 'chosen' : lastBy ?? '' }) : null}
              <Text style={[font(theme, letter ? 'bold' : 'medium'), { fontSize: letter ? cellSize * 0.55 : cellSize * 0.3, color: skin ? skin.color(letter ? 'print' : 'squarePrint') : letter ? c.text : c.textMuted }]}>
                {letter ? letter.toUpperCase() : cell === WORD_GRID_CENTRE ? '★' : premium ? text[`${premium}short` as const] : ''}
              </Text>
              {letter && !wild ? <Text style={{ position: 'absolute', right: 1, bottom: 0, fontSize: cellSize * 0.24, color: skin ? skin.color('print') : c.textMuted }}>{wordGridValue(letter)}</Text> : null}
            </Pressable>
          );
        })}
      </View>
      <FloatUp trigger={scored ? seq : null} text={scored && scored.kind === 'scored' ? `+${scored.points}` : ''} color={c.success} style={{ top: '40%', left: '45%' }} />
      {wildAsk ? (
        <View accessibilityViewIsModal accessibilityLabel={text.wildPick} style={{ position: 'absolute', top: '12%', left: '8%', right: '8%', backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border, borderRadius: theme.radii.lg, padding: theme.spacing.md, gap: theme.spacing.sm }}>
          <Text style={[typeStyle(theme, theme.typography.body), { color: c.text }]}>{text.wildPick}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
            {LETTERS.map((l) => (
              <Pressable
                key={l}
                accessibilityRole="button"
                accessibilityLabel={l.toUpperCase()}
                onPress={() => {
                  place(wildAsk.cell, wildAsk.index, l);
                  setWildAsk(null);
                }}
                style={{ width: 36, height: 36, borderRadius: theme.radii.sm, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={[font(theme, 'bold'), { color: c.text }]}>{l.toUpperCase()}</Text>
              </Pressable>
            ))}
          </View>
          <Button compact variant="ghost" label={text.cancel} onPress={() => setWildAsk(null)} />
        </View>
      ) : null}
    </View>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {statusEl}
          {opponentRack}
          {rackEl}
          {buttons}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.sm, alignItems: 'center' }}>
      {stats}
      {statusEl}
      {board}
      {opponentRack}
      {rackEl}
      {buttons}
    </View>
  );
}
