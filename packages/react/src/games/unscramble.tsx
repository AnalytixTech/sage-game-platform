import React, { useState } from 'react';
import { UNSCRAMBLE_GAME_ID, unscrambleHintCost, unscrambleHintsLeft, UnscrambleState, unscrambleTimeLeft } from '@sagegames/game-unscramble';
import {
  alpha,
  fmt,
  gameAccent,
  GameViewProps,
  unscrambleEvents,
  unscrambleFrames,
  unscrambleHintLabel,
  unscrambleStatus,
  unscrambleText,
  unscrambleTilesFor,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, FloatUp, font, Pop, ProgressBar, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { bare } from '../skin';

const BOARD_MAX = 520;

export function UnscrambleView({ state: real, dispatch, theme, labels, paused, ended, elapsedMs }: GameViewProps<UnscrambleState>) {
  const motion = useMotion();
  // When a round ends its word shows for a moment before the next jumble.
  const pb = usePlayback(real, unscrambleFrames, motion.reduced);
  const state = pb.state;
  const text = unscrambleText(labels);
  const { events, seq } = useGameEvents(real, unscrambleEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const skin = useSkin(UNSCRAMBLE_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, UNSCRAMBLE_GAME_ID);
  const [picked, setPicked] = useState<number[]>([]);
  // Tile order on screen only; shuffling it is not part of the game.
  const [order, setOrder] = useState<number[]>([]);
  const key = `${real.round}|${real.revealed}`;
  const [seen, setSeen] = useState(key);
  if (seen !== key) {
    setSeen(key);
    setPicked([]);
    if (!real.revealed) setOrder([]);
  }

  const jumble = state.scrambles[state.round] ?? '';
  const roundEnd = state.results[state.round];
  const live = !paused && !ended && !state.over && !pb.busy && !roundEnd;
  const locked = live ? unscrambleTilesFor(jumble, state.revealed) : [];
  const used = new Set([...locked, ...picked]);
  const word = state.revealed + picked.map((i) => jumble[i]).join('');
  const tileOrder = order.length === jumble.length ? order : jumble.split('').map((_, i) => i);
  const left = unscrambleTimeLeft(state, Math.max(elapsedMs, state.elapsedMs));
  const hintsLeft = unscrambleHintsLeft(state);
  const scored = events.find((e) => e.kind === 'scored');
  const bad = events.some((e) => e.kind === 'badGuess' || e.kind === 'passed');
  const allSolved = state.over && state.results.every((r) => r.solved);
  const status = unscrambleStatus(state, text, labels);

  const pick = (i: number) => {
    if (live && !used.has(i)) setPicked([...picked, i]);
  };
  const back = () => live && setPicked(picked.slice(0, -1));
  const clear = () => live && setPicked([]);
  const submit = () => {
    if (live && word.length === jumble.length) dispatch('GUESS', { word });
  };
  const shuffle = () => {
    const next = jumble.split('').map((_, i) => i);
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    setOrder(next);
  };

  useGameKeys((e) => {
    if (!live) return false;
    if (e.key === 'Enter') {
      submit();
      return true;
    }
    if (e.key === 'Backspace') {
      back();
      return true;
    }
    if (e.key === ' ') {
      shuffle();
      return true;
    }
    const k = e.key.toLowerCase();
    if (/^[a-z]$/.test(k)) {
      const i = jumble.split('').findIndex((t, idx) => t === k && !used.has(idx));
      if (i >= 0) pick(i);
      return true;
    }
    return false;
  }, !paused && !ended);

  const width = Math.min(room.width || 320, BOARD_MAX);
  const n = Math.max(4, jumble.length);
  const tile = Math.max(34, Math.min(60, Math.floor((width - 6 * (n - 1)) / n)));
  const align = room.wide ? 'left' : 'center';

  /** The tile that each place's letter came from, so it keeps its colour. */
  const from = (i: number) => locked[i] ?? picked[i - locked.length] ?? i;
  const slot = (ch: string, i: number, look: 'empty' | 'typed' | 'given' | 'solved' | 'missed') => {
    const bg = look === 'solved' ? alpha(c.success, 0.3) : look === 'missed' ? alpha(c.warning, 0.3) : look === 'given' ? alpha(accent, 0.35) : look === 'typed' ? alpha(accent, 0.14) : 'transparent';
    return (
      <div
        key={i}
        aria-hidden
        style={{
          width: tile,
          height: tile,
          borderRadius: theme.radii.sm,
          border: `2px ${look === 'empty' ? 'dashed' : 'solid'} ${look === 'empty' ? c.border : accent}`,
          background: bg,
          color: c.text,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: Math.round(tile * 0.5),
          textTransform: 'uppercase',
          ...font(theme, 'bold'),
          ...(skin ? bare : null),
        }}
      >
        {skin?.behind('slot', tile, tile, { look })}
        {skin ? (ch ? skin.behind('magnet', tile, tile, { letter: ch.toUpperCase(), i: from(i) }) : null) : ch}
      </div>
    );
  };

  const answerRow = roundEnd ? (
    <Pop trigger={`end-${state.round}`}>
      <div role="img" aria-label={fmt(labels, roundEnd.solved ? text.resultSolved : text.resultMissed, { word: roundEnd.word.toUpperCase(), n: roundEnd.points })} style={row(6, { justifyContent: 'center' })}>
        {roundEnd.word.split('').map((ch, i) => slot(ch, i, roundEnd.solved ? 'solved' : 'missed'))}
      </div>
    </Pop>
  ) : (
    <Shake trigger={bad ? seq : null}>
      <div aria-live="polite" aria-label={word ? fmt(labels, text.answer, { word: word.toUpperCase() }) : text.answerEmpty} data-testid="unscramble-answer" style={row(6, { justifyContent: 'center' })}>
        {jumble.split('').map((_, i) => slot(paused ? '' : word[i] ?? '', i, i < state.revealed.length ? 'given' : word[i] ? 'typed' : 'empty'))}
      </div>
    </Shake>
  );

  const tiles = (
    <div role="group" aria-label={text.jumble} data-testid="unscramble-jumble" style={row(6, { justifyContent: 'center', flexWrap: 'wrap' })}>
      {tileOrder.map((i) => {
        const ch = jumble[i];
        const isUsed = used.has(i) || !!roundEnd;
        return (
          <button
            key={i}
            type="button"
            className="sg-press"
            data-testid={`unscramble-tile-${i}`}
            aria-label={fmt(labels, isUsed ? text.tileUsed : text.tileA11y, { letter: ch.toUpperCase() })}
            disabled={!live || isUsed}
            onClick={() => pick(i)}
            style={{
              width: tile,
              height: tile,
              padding: 0,
              borderRadius: theme.radii.sm,
              border: `1px solid ${c.border}`,
              background: isUsed ? 'transparent' : c.surfaceRaised,
              color: isUsed ? c.textMuted : c.text,
              opacity: isUsed ? 0.35 : 1,
              fontSize: Math.round(tile * 0.5),
              textTransform: 'uppercase',
              cursor: live && !isUsed ? 'pointer' : 'default',
              ...font(theme, 'bold'),
              ...(skin ? { ...bare, opacity: 1 } : null),
            }}
          >
            {skin ? skin.behind('magnet', tile, tile, { letter: paused ? '' : ch.toUpperCase(), i, used: isUsed }) : paused ? '' : ch}
          </button>
        );
      })}
    </div>
  );

  const buttons = state.over ? null : (
    <div style={row(theme.spacing.sm, { flexWrap: 'wrap', justifyContent: 'center' })}>
      <Button compact variant="secondary" label={text.shuffle} disabled={!live} onClick={shuffle} />
      <Button compact variant="secondary" label={text.clear} disabled={!live || !picked.length} onClick={clear} />
      {state.hints ? (
        <Button
          compact
          variant="secondary"
          label={unscrambleHintLabel(state, text, labels)}
          ariaLabel={hintsLeft ? fmt(labels, text.hintA11y, { n: unscrambleHintCost(jumble.length) }) : text.noHints}
          disabled={!live || hintsLeft <= 0}
          onClick={() => dispatch('HINT', {})}
          testId="unscramble-hint"
        />
      ) : null}
      <Button compact variant="ghost" label={text.skip} disabled={!live} onClick={() => dispatch('SKIP', {})} />
      <Button compact label={text.enter} disabled={!live || word.length !== jumble.length} onClick={submit} testId="unscramble-enter" />
    </div>
  );

  const stats = (
    <div style={room.wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={text.round} value={`${Math.min(state.round + 1, state.words.length)}/${state.words.length}`} align={align} />
      <Stat label={text.points} value={state.points} align={align} icon="star" />
      <Stat label={text.timeLeft} value={fmt(labels, text.seconds, { n: Math.ceil(left / 1000) })} align={align} icon="clock" />
    </div>
  );

  const timer = (
    <div style={{ width: '100%', maxWidth: BOARD_MAX }} aria-hidden>
      <ProgressBar fraction={state.roundMs ? left / state.roundMs : 0} color={left < 10000 ? c.warning : accent} />
    </div>
  );

  const results = (
    <div style={stack(4, { width: '100%', maxWidth: BOARD_MAX })} data-testid="unscramble-results">
      <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{text.results}</div>
      <div style={row(6, { flexWrap: 'wrap' })}>
        {state.results.map((r, i) => (
          <span
            key={i}
            aria-label={fmt(labels, r.solved ? text.resultSolved : text.resultMissed, { word: r.word.toUpperCase(), n: r.points })}
            style={{ padding: '2px 8px', borderRadius: 999, background: alpha(r.solved ? c.success : c.warning, 0.16), color: c.text, fontSize: 13, textTransform: 'uppercase', ...font(theme, 'medium') }}
          >
            {r.solved ? '✓' : '✗'} {r.word}
            {r.solved ? ` +${r.points}` : ''}
          </span>
        ))}
      </div>
    </div>
  );

  const statusEl = (
    <div aria-live="polite" data-testid="unscramble-status" style={{ ...typeStyle(theme, theme.typography.body), color: bad ? c.warning : c.textMuted, textAlign: 'center' }}>
      {status}
    </div>
  );

  const play = (
    <div ref={room.board} style={stack(theme.spacing.md, { alignItems: 'center', position: 'relative', width: '100%' })}>
      <Confetti fire={allSolved ? seq : null} />
      {state.over ? null : timer}
      {state.over ? null : answerRow}
      {state.over ? null : tiles}
      <FloatUp trigger={scored ? seq : null} text={scored && scored.kind === 'scored' ? `+${scored.points}` : ''} color={c.success} style={{ top: '20%', left: '45%' }} />
      {buttons}
    </div>
  );

  if (room.wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        <div style={stack(theme.spacing.md, { flex: 1, alignItems: 'center' })}>
          {play}
          {statusEl}
        </div>
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          {stats}
          {results}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{text.keysHint}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {play}
      {statusEl}
      {results}
    </div>
  );
}
