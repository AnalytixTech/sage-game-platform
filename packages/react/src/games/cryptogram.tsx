import React, { useState } from 'react';
import { CRYPTOGRAM_GAME_ID, cryptogramCounts, cryptogramOpen, CryptogramState } from '@sagegames/game-cryptogram';
import {
  alpha,
  cryptogramCellName,
  cryptogramEvents,
  cryptogramFrames,
  cryptogramReading,
  cryptogramStatus,
  cryptogramStep,
  cryptogramText,
  cryptogramUsed,
  cryptogramWords,
  fmt,
  gameAccent,
  GameViewProps,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, font, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { bare } from '../skin';

const BOARD_MAX = 640;
const SIDE = 280;
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const codeIndex = (ch: string) => (ch >= 'A' && ch <= 'Z' ? ch.charCodeAt(0) - 65 : -1);

export function CryptogramView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<CryptogramState>) {
  const motion = useMotion();
  // A letter moved from one code letter to another leaves first, then lands.
  const pb = usePlayback(real, cryptogramFrames, motion.reduced);
  const state = pb.state;
  const text = cryptogramText(labels);
  const { events, seq } = useGameEvents(state, cryptogramEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const skin = useSkin(CRYPTOGRAM_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, CRYPTOGRAM_GAME_ID);
  const [picked, setPicked] = useState<number | null>(null);
  const active = !paused && !ended && !state.over && !pb.busy;
  const selected = picked !== null && !state.locked[picked] ? picked : cryptogramStep(state, null, 1);
  const counts = cryptogramCounts(state.code);
  const used = cryptogramUsed(state);
  const solved = events.some((e) => e.kind === 'solved');
  const bad = events.some((e) => e.kind === 'badGuess');
  const popped = new Set<number>();
  for (const e of events) if (e.kind === 'placed' || e.kind === 'hint') popped.add(e.cell);

  const set = (letter: string) => {
    if (!active || selected === null) return;
    dispatch('SET', { code: selected, letter });
    setPicked(cryptogramStep(state, selected, 1));
  };
  const clear = () => {
    if (active && selected !== null) dispatch('CLEAR', { code: selected });
  };
  const hint = () => {
    if (active) dispatch('HINT', selected === null ? {} : { code: selected });
  };

  useGameKeys((e) => {
    if (/^[a-zA-Z]$/.test(e.key)) {
      set(e.key.toLowerCase());
      return true;
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      clear();
      return true;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Tab') {
      setPicked(cryptogramStep(state, selected, e.key === 'ArrowLeft' || (e.key === 'Tab' && e.shiftKey) ? -1 : 1));
      return true;
    }
  }, active);

  const width = Math.min(room.width || 320, BOARD_MAX);
  const cell = Math.max(20, Math.min(34, Math.floor((width - (skin ? 32 : 0)) / 13)));
  const align = room.wide ? 'left' : 'center';

  const puzzle = (
    <div ref={room.board} role="group" aria-label={fmt(labels, text.a11yPuzzle, { text: cryptogramReading(state) })} data-testid="cryptogram" style={row(cell * 0.6, { flexWrap: 'wrap', justifyContent: 'center', gap: `10px ${cell * 0.6}px`, position: 'relative', width: '100%', maxWidth: BOARD_MAX, ...(skin ? { isolation: 'isolate', boxSizing: 'border-box', padding: '22px 16px', borderRadius: 4 * skin.look.corners, background: `linear-gradient(${skin.color('paper', 'light')}, ${skin.color('paper')})`, boxShadow: `0 8px 18px ${alpha('#000000', 0.35 * Math.min(2, skin.look.shadow))}` } : null) })}>
      {skin ? <div aria-hidden style={{ position: 'absolute', zIndex: -1, right: 10, top: 6 }}>{skin.draw('stamp', 46)}</div> : null}
      <Confetti fire={solved ? seq : null} />
      {cryptogramWords(state).map((word, w) => (
        <div key={w} style={row(2, { flexWrap: 'nowrap' })}>
          {word.map((ch, k) => {
            const code = codeIndex(ch);
            if (code < 0)
              return (
                <div key={k} aria-hidden style={{ width: Math.round(cell * 0.45), height: cell * 1.9, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', fontSize: Math.round(cell * 0.6), color: skin ? skin.color('print') : c.text, ...font(theme, 'bold') }}>
                  {ch}
                </div>
              );
            const guess = state.guesses[code];
            const isSel = code === selected && !state.over;
            return (
              <button
                key={k}
                type="button"
                data-testid={`cryptogram-cell-${code}`}
                aria-label={cryptogramCellName(state, code, labels)}
                aria-pressed={isSel}
                disabled={state.locked[code] || !active}
                onClick={() => setPicked(code)}
                style={{
                  width: cell,
                  padding: 0,
                  border: 'none',
                  borderRadius: theme.radii.sm,
                  background: isSel ? (skin ? alpha(skin.color('chosen'), 0.55) : alpha(accent, 0.3)) : 'transparent',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  cursor: state.locked[code] || !active ? 'default' : 'pointer',
                }}
              >
                <span
                  style={{
                    width: '100%',
                    height: cell * 1.1,
                    borderBottom: `2px solid ${skin ? skin.color(isSel ? 'print' : 'code') : isSel ? accent : c.border}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: Math.round(cell * 0.66),
                    color: skin ? skin.color(state.locked[code] ? 'solved' : 'print') : state.locked[code] ? accent : c.text,
                    textTransform: 'uppercase',
                    ...font(theme, 'bold'),
                  }}
                >
                  {guess && !paused ? (
                    <Pop trigger={popped.has(code) ? seq : null} inline>
                      <span>{guess}</span>
                    </Pop>
                  ) : null}
                </span>
                <span style={{ fontSize: Math.round(cell * 0.42), color: skin ? skin.color('code') : c.textMuted, lineHeight: 1.6, ...font(theme, 'medium') }}>{ch}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );

  const present = counts.map((n, i) => [i, n] as const).filter(([, n]) => n > 0);
  const countStrip = state.showCounts ? (
    <div role="group" aria-label={text.counts} style={row(4, { flexWrap: 'wrap', justifyContent: 'center', width: '100%' })}>
      {present.map(([code, n]) => (
        <button
          key={code}
          type="button"
          aria-label={fmt(labels, text.a11yCount, { code: String.fromCharCode(65 + code), n })}
          disabled={state.locked[code] || !active}
          onClick={() => setPicked(code)}
          style={{
            minWidth: 30,
            padding: '2px 4px',
            borderRadius: theme.radii.sm,
            border: `1px solid ${code === selected ? accent : c.border}`,
            background: code === selected ? alpha(accent, 0.2) : c.surfaceAlt,
            color: c.text,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            lineHeight: 1.2,
            ...typeStyle(theme, theme.typography.caption),
          }}
        >
          <span style={font(theme, 'bold')}>{String.fromCharCode(65 + code)}</span>
          <span style={{ color: c.textMuted }}>{n}</span>
        </button>
      ))}
    </div>
  ) : null;

  const stats = (
    <div style={row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Shake trigger={bad ? seq : null}>
        <Stat label={text.toFind} value={cryptogramOpen(state)} align={align} />
      </Shake>
      <Stat label={text.hints} value={state.hints} align={align} icon="bulb" />
    </div>
  );

  const statusEl = (
    <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: bad ? c.danger : state.over ? c.success : c.textMuted, textAlign: 'center' }}>
      {cryptogramStatus(state, labels)}
    </div>
  );

  const keyWidth = room.wide ? SIDE : width;
  const key = Math.max(24, Math.min(42, Math.floor((keyWidth - 9 * 4) / 10)));
  const keyStyle = (w: number, dim: boolean): React.CSSProperties => ({
    width: w,
    height: Math.round(key * 1.2),
    padding: 0,
    borderRadius: theme.radii.sm,
    border: `1px solid ${c.border}`,
    background: dim ? alpha(c.textMuted, 0.15) : c.surfaceAlt,
    color: dim ? c.textMuted : c.text,
    fontSize: Math.round(key * 0.42),
    textTransform: 'uppercase',
    opacity: active ? 1 : 0.6,
    cursor: active ? 'pointer' : 'default',
    ...font(theme, 'bold'),
    ...(skin ? { ...bare, color: skin.color('keyPrint'), opacity: active ? (dim ? 0.55 : 1) : 0.6 } : null),
  });
  const keyboard = (
    <div style={stack(5, { alignItems: 'center' })} role="group" aria-label={text.keys}>
      {KEY_ROWS.map((keys, r) => (
        <div key={keys} style={row(4, { justifyContent: 'center' })}>
          {keys.split('').map((letter) => (
            <button
              key={letter}
              type="button"
              className="sg-press"
              data-testid={`cryptogram-key-${letter}`}
              aria-label={fmt(labels, text.a11yLetter, { letter: letter.toUpperCase() })}
              disabled={!active || selected === null}
              onClick={() => set(letter)}
              style={keyStyle(key, used.has(letter))}
            >
              {skin?.behind('key', key, Math.round(key * 1.2))}
              {letter}
            </button>
          ))}
          {r === KEY_ROWS.length - 1 ? (
            <button type="button" className="sg-press" aria-label={text.clear} disabled={!active || selected === null} onClick={clear} style={keyStyle(Math.round(key * 1.5), false)}>
              {skin?.behind('key', Math.round(key * 1.5), Math.round(key * 1.2))}
              ⌫
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );

  const hintButton = <Button compact variant="ghost" icon="bulb" label={text.hint} testId="cryptogram-hint" disabled={!active} onClick={hint} style={{ width: '100%', maxWidth: 320 }} />;

  if (room.wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center', width: '100%' })}>
        <div style={stack(theme.spacing.md, { flex: 1, alignItems: 'center' })}>
          {puzzle}
          {countStrip}
          {statusEl}
        </div>
        <div style={stack(theme.spacing.md, { width: SIDE, flex: 'none', alignItems: 'center' })}>
          {stats}
          {state.over ? null : keyboard}
          {state.over ? null : hintButton}
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {puzzle}
      {countStrip}
      {statusEl}
      {state.over ? null : keyboard}
      {state.over ? null : hintButton}
    </div>
  );
}
