import React, { useState } from 'react';
import { HANGMAN_GAME_ID, hangmanGuessing, hangmanSecretOk, hangmanSetting, hangmanShown, HangmanState } from '@sagegames/game-hangman';
import {
  alpha,
  fmt,
  gameAccent,
  GameViewProps,
  hangmanCategory,
  hangmanEvents,
  hangmanFrames,
  hangmanPattern,
  hangmanStatus,
  hangmanText,
  SageTheme,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Chip, Confetti, font, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { bare } from '../skin';

const BOARD_MAX = 560;
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/** A lantern hanging from a hook: rays and glow fade with each miss, and the flame goes out at the end. */
export function Lantern({ lit, max, size, theme, accent, label }: { lit: number; max: number; size: number; theme: SageTheme; accent: string; label: string }) {
  const motion = useMotion();
  const c = theme.colors;
  const share = max > 0 ? Math.max(0, lit) / max : 0;
  const rays = Math.round(8 * share);
  const fade = motion.reduced ? undefined : 'opacity 420ms ease, transform 420ms ease, stroke 420ms ease';
  const flame = c.warning;
  return (
    <svg role="img" aria-label={label} width={size} height={Math.round(size * 1.2)} viewBox="0 0 100 120" style={{ display: 'block', overflow: 'visible' }}>
      <circle cx="50" cy="66" r="40" fill={alpha(flame, 0.3)} style={{ opacity: share, transition: fade }} />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        return (
          <line
            key={i}
            x1={50 + Math.cos(a) * 33}
            y1={66 + Math.sin(a) * 33}
            x2={50 + Math.cos(a) * 43}
            y2={66 + Math.sin(a) * 43}
            stroke={i < rays ? flame : alpha(c.textMuted, 0.3)}
            strokeWidth={4}
            strokeLinecap="round"
            style={{ transition: fade }}
          />
        );
      })}
      <path d="M50 2v16" stroke={c.textMuted} strokeWidth={3} strokeLinecap="round" />
      <path d="M41 30c0-9 18-9 18 0" fill="none" stroke={c.text} strokeWidth={3.5} strokeLinecap="round" />
      <rect x="34" y="30" width="32" height="8" rx="3" fill={accent} />
      <rect x="36" y="38" width="28" height="44" rx="8" fill={alpha(flame, 0.1 + 0.25 * share)} stroke={c.text} strokeWidth={3.5} />
      <rect x="34" y="82" width="32" height="8" rx="3" fill={accent} />
      {lit > 0 ? (
        <path d="M50 48c6 8 8 13 8 18a8 8 0 0 1-16 0c0-5 2-10 8-18z" fill={flame} style={{ transformOrigin: '50px 74px', transform: `scale(${0.45 + 0.55 * share})`, transition: fade }} />
      ) : (
        <path d="M50 70c-4-4 4-8 0-12" fill="none" stroke={c.textMuted} strokeWidth={2.5} strokeLinecap="round" />
      )}
    </svg>
  );
}

export function HangmanView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<HangmanState>) {
  const motion = useMotion();
  // A right guess that fills several blanks shows them one at a time.
  const pb = usePlayback(real, hangmanFrames, motion.reduced);
  const state = pb.state;
  const text = hangmanText(labels);
  const { events, seq } = useGameEvents(state, hangmanEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const skin = useSkin(HANGMAN_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, HANGMAN_GAME_ID);
  const [solving, setSolving] = useState(false);
  const [draft, setDraft] = useState('');

  const guessing = hangmanGuessing(state) && !paused && !ended && !pb.busy;
  const setting = hangmanSetting(state) && !paused && !ended;
  const shown = hangmanShown(state);
  const tried = new Set(state.guessed);
  const missed = state.guessed.filter((l) => !state.answer.includes(l));
  const left = state.maxMisses - state.misses;
  const bad = events.some((e) => e.kind === 'badGuess');
  const solved = events.some((e) => e.kind === 'solved');
  const category = hangmanCategory(state);
  const status = hangmanStatus(state, labels);
  const align = room.wide ? 'left' : 'center';

  const guessLetter = (letter: string) => {
    if (guessing && !tried.has(letter)) dispatch('GUESS', { letter });
  };

  useGameKeys((e) => {
    if (solving || setting) return;
    const key = e.key.toLowerCase();
    if (/^[a-z]$/.test(key)) {
      guessLetter(key);
      return true;
    }
  }, !paused && !ended);

  const width = Math.min(room.width || 320, BOARD_MAX);
  const n = Math.max(1, state.answer.length);
  const gap = 6;
  const tile = Math.max(22, Math.min(52, Math.floor((width - gap * (n - 1)) / n)));
  const lanternSize = Math.round(Math.max(90, Math.min(160, width * 0.3)));
  const keySize = Math.max(26, Math.min(46, Math.floor((width - 9 * 5) / 10)));

  const lanternW = Math.max(16, Math.min(46, Math.floor((width - 8 * (state.maxMisses - 1)) / Math.max(1, state.maxMisses))));
  const submitDraft = () => {
    const word = draft.trim().toLowerCase();
    if (solving) {
      if (word.length === state.answer.length) dispatch('SOLVE', { word });
      setSolving(false);
      setDraft('');
    } else if (setting && hangmanSecretOk(word)) {
      dispatch('SET_WORD', { word });
      setDraft('');
    }
  };

  const stats = (
    <div style={room.wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Shake trigger={bad ? seq : null}>
        <Stat label={text.missesLeft} value={left} align={align} icon="fire" />
      </Shake>
      <Stat label={labels.moves} value={state.moves} align={align} />
      {state.versus ? <Stat label={fmt(labels, text.round, { n: state.versus.round })} value={state.versus.setter === 'you' ? labels.you : labels.opponent} align={align} /> : null}
    </div>
  );

  const word = (
    <div role="group" aria-label={fmt(labels, text.a11yWord, { pattern: hangmanPattern(state, text) })} style={row(gap, { justifyContent: 'center', flexWrap: 'wrap' })} data-testid="hangman-word">
      {shown.map((ch, i) => {
        const late = state.over && state.outcome !== 'win' && !!ch && !state.guessed.includes(ch);
        return (
          <div
            key={i}
            aria-hidden
            style={{
              width: tile,
              height: Math.round(tile * 1.2),
              borderBottom: `3px solid ${skin ? skin.color('line') : ch ? accent : c.border}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: Math.round(tile * 0.62),
              color: late ? c.danger : c.text,
              textTransform: 'uppercase',
              ...font(theme, 'bold'),
            }}
          >
            {ch && !paused ? (
              <Pop trigger={ch} inline>
                <span>{ch}</span>
              </Pop>
            ) : null}
          </div>
        );
      })}
    </div>
  );

  const keyboard = (
    <div style={stack(6, { alignItems: 'center' })} role="group" aria-label={text.letters}>
      {KEY_ROWS.map((keys) => (
        <div key={keys} style={row(5, { justifyContent: 'center' })}>
          {keys.split('').map((letter) => {
            const used = tried.has(letter);
            const hit = used && state.answer.includes(letter);
            const bg = !used ? c.surfaceAlt : hit ? alpha(c.success, 0.3) : alpha(c.textMuted, 0.18);
            return (
              <button
                key={letter}
                type="button"
                className="sg-press"
                data-testid={`hangman-key-${letter}`}
                aria-label={`${fmt(labels, text.a11yLetter, { letter: letter.toUpperCase() })}${used ? `, ${text.a11yUsed}` : ''}`}
                disabled={!guessing || used}
                onClick={() => guessLetter(letter)}
                style={{
                  width: keySize,
                  height: Math.round(keySize * 1.15),
                  padding: 0,
                  borderRadius: theme.radii.sm,
                  border: `1px solid ${c.border}`,
                  background: bg,
                  color: used && !hit ? c.textMuted : c.text,
                  textDecoration: used && !hit ? 'line-through' : undefined,
                  fontSize: Math.round(keySize * 0.42),
                  textTransform: 'uppercase',
                  opacity: guessing || used ? 1 : 0.6,
                  cursor: guessing && !used ? 'pointer' : 'default',
                  ...font(theme, 'bold'),
                  ...(skin ? { ...bare, color: used && !hit ? c.textMuted : skin.color(hit ? 'hitPrint' : 'print') } : null),
                }}
              >
                {skin?.behind('key', keySize, Math.round(keySize * 1.15), { state: !used ? '' : hit ? 'hit' : 'miss' })}
                {letter}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );

  const field = (placeholder: string, go: string, ok: boolean, max: number) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submitDraft();
      }}
      style={row(theme.spacing.sm, { alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' })}
    >
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={draft}
        autoFocus
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={max}
        onChange={(e) => setDraft(e.target.value.replace(/[^a-zA-Z]/g, ''))}
        style={{
          height: 44,
          width: 200,
          padding: '0 12px',
          borderRadius: theme.radii.md,
          border: `1px solid ${c.border}`,
          background: c.surface,
          color: c.text,
          fontSize: 18,
          letterSpacing: 2,
          textTransform: 'uppercase',
          ...font(theme, 'bold'),
        }}
      />
      <Button compact label={go} onClick={submitDraft} disabled={!ok} />
      {solving ? (
        <Button
          compact
          variant="ghost"
          label={text.cancel}
          onClick={() => {
            setSolving(false);
            setDraft('');
          }}
        />
      ) : null}
    </form>
  );

  const statusEl = (
    <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: bad ? c.danger : c.textMuted, textAlign: 'center' }}>
      {status}
    </div>
  );

  let controls: React.ReactNode = null;
  if (setting) {
    const ok = hangmanSecretOk(draft.toLowerCase());
    controls = (
      <div style={stack(theme.spacing.sm, { alignItems: 'center' })}>
        {field(text.setWordPlaceholder, text.setWordGo, ok, 8)}
        {draft.length >= 3 && !ok ? <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{text.setWordBad}</div> : null}
      </div>
    );
  } else if (solving && guessing) {
    controls = field(text.guessWordPlaceholder, text.check, draft.length === state.answer.length, state.answer.length);
  } else if (state.answer && !state.over) {
    controls = (
      <>
        {keyboard}
        {guessing ? <Button compact variant="ghost" icon="pencil" label={text.guessWord} onClick={() => setSolving(true)} /> : null}
      </>
    );
  }

  const puzzle = (
    <div ref={room.board} data-testid="hangman" style={stack(theme.spacing.md, { alignItems: 'center', position: 'relative', width: '100%', maxWidth: BOARD_MAX })}>
      <Confetti fire={solved && state.over ? seq : null} />
      <Shake trigger={bad ? seq : null}>
        {skin ? (
          <div role="img" aria-label={fmt(labels, text.a11yLantern, { n: left, max: state.maxMisses })} style={row(8, { justifyContent: 'center' })}>
            {Array.from({ length: state.maxMisses }, (_, i) => (
              <Pop key={i} trigger={i < left}>
                {skin.draw('lantern', lanternW, lanternW * 1.8, { lit: i < left })}
              </Pop>
            ))}
          </div>
        ) : (
          <Lantern lit={left} max={state.maxMisses} size={lanternSize} theme={theme} accent={accent} label={fmt(labels, text.a11yLantern, { n: left, max: state.maxMisses })} />
        )}
      </Shake>
      {category ? <Chip label={fmt(labels, text.category, { name: category })} color={accent} /> : null}
      {state.answer && !setting ? word : null}
      {missed.length ? (
        <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>
          {text.wrongLetters}: <span style={{ color: c.danger, letterSpacing: 2, textTransform: 'uppercase', ...font(theme, 'bold') }}>{missed.join(' ')}</span>
        </div>
      ) : null}
    </div>
  );

  if (room.wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        <div style={stack(theme.spacing.md, { flex: 1, alignItems: 'center' })}>
          {puzzle}
          {statusEl}
          {controls}
        </div>
        <div style={stack(theme.spacing.md, { width: 200, flex: 'none' })}>{stats}</div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {puzzle}
      {statusEl}
      {controls}
    </div>
  );
}
