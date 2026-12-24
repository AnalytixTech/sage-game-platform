import React, { useCallback, useEffect, useState } from 'react';
import { CodeBreakerState } from '@sagegames/game-code-breaker';
import {
  alpha,
  choiceName,
  CODE_BREAKER_HEX,
  CODE_BREAKER_SYMBOLS,
  codeBreakerColourName,
  codeBreakerEvents,
  CodeBreakerDraft,
  codeBreakerPut,
  codeBreakerReady,
  codeBreakerStatus,
  codeBreakerTakeBack,
  codeBreakerWords,
  emptyCodeBreakerDraft,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  SageTheme,
  useGameEvents,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, Pop, row, Shake, stack, Stat, typeStyle } from '../ui';
import { useBoardRoom, useGameKeys } from './views';

const CODE_BREAKER_ID = 'game_code_breaker_001';
const BOARD_MAX = 420;

function Gem({ colour, size, theme }: { colour: number | null; size: number; theme: SageTheme }) {
  const skin = useSkin(CODE_BREAKER_ID);
  if (skin && colour === null) return skin.draw('hole', size * 0.92);
  const c = theme.colors;
  if (colour === null)
    return <span aria-hidden style={{ width: size * 0.42, height: size * 0.42, borderRadius: '50%', background: alpha(c.textMuted, 0.35) }} />;
  return (
    <span
      aria-hidden
      style={{
        width: size * 0.8,
        height: size * 0.8,
        borderRadius: '50%',
        background: skin ? 'none' : `radial-gradient(circle at 35% 30%, ${mix(CODE_BREAKER_HEX[colour], '#ffffff', 0.45)}, ${CODE_BREAKER_HEX[colour]} 60%)`,
        boxShadow: skin ? 'none' : `0 2px 0 ${alpha('#000000', 0.3)}`,
        position: 'relative',
        isolation: 'isolate',
        display: 'grid',
        placeItems: 'center',
        color: colour === 6 ? '#3b2f12' : '#ffffff',
        fontSize: size * 0.32,
        lineHeight: 1,
      }}
    >
      {skin?.behind('gem', size * 0.8, size * 0.8, { i: colour })}
      {CODE_BREAKER_SYMBOLS[colour]}
    </span>
  );
}

/** Spot-on marks as filled diamonds, close marks as open ones. */
function Marks({ exact, near, length, size, theme }: { exact: number; near: number; length: number; size: number; theme: SageTheme }) {
  const accent = gameAccent(theme, CODE_BREAKER_ID);
  const d = Math.max(7, Math.round(size * 0.24));
  const skin = useSkin(CODE_BREAKER_ID);
  const marks = [...Array(exact).fill('x'), ...Array(near).fill('n'), ...Array(length - exact - near).fill('.')];
  return (
    <span aria-hidden style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.ceil(length / 2)}, ${d}px)`, gap: 3, alignContent: 'center' }}>
      {marks.map((m, i) => (
        <span
          key={i}
          style={{
            width: d,
            height: d,
            transform: skin ? 'none' : 'rotate(45deg) scale(0.8)',
            boxSizing: 'border-box',
            background: m === 'x' && !skin ? accent : 'transparent',
            border: skin ? 'none' : m === '.' ? `1px solid ${alpha(theme.colors.textMuted, 0.3)}` : `2px solid ${m === 'x' ? accent : theme.colors.text}`,
          }}
        >
          {skin?.draw('mark', d, d, { kind: m === 'x' ? 'exact' : m === 'n' ? 'near' : 'none' })}
        </span>
      ))}
    </span>
  );
}

export function CodeBreakerView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<CodeBreakerState>) {
  const t = codeBreakerWords(labels);
  const c = theme.colors;
  const accent = gameAccent(theme, CODE_BREAKER_ID);
  const [draft, setDraft] = useState<CodeBreakerDraft>(() => emptyCodeBreakerDraft(state.length));
  const [at, setAt] = useState(0);
  const { events, seq } = useGameEvents(state, codeBreakerEvents);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const off = !!paused || !!ended || state.over;

  // A new guess has been checked: start the next row afresh.
  useEffect(() => {
    setDraft(emptyCodeBreakerDraft(state.length));
    setAt(0);
  }, [state.guesses.length, state.length]);

  const put = useCallback((colour: number) => {
    const r = codeBreakerPut(draft, colour, at);
    setDraft(r.draft);
    setAt(r.at);
  }, [draft, at]);
  const takeBack = useCallback(() => {
    const r = codeBreakerTakeBack(draft, draft[at] !== null ? at : undefined);
    setDraft(r.draft);
    setAt(r.at);
  }, [draft, at]);
  const ready = codeBreakerReady(draft);
  const check = useCallback(() => {
    if (ready && !off) dispatch('GUESS', { pegs: ready });
  }, [ready, off, dispatch]);

  useGameKeys((e) => {
    if (/^[1-8]$/.test(e.key) && Number(e.key) <= state.colours) {
      put(Number(e.key) - 1);
      return true;
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      takeBack();
      return true;
    }
    if (e.key === 'Enter') {
      check();
      return true;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      setAt((a) => Math.max(0, Math.min(state.length - 1, a + (e.key === 'ArrowLeft' ? -1 : 1))));
      return true;
    }
  }, !off);

  const solved = events.some((e) => e.kind === 'solved');
  const miss = events.some((e) => e.kind === 'badGuess');
  const status = codeBreakerStatus(state, draft, labels);
  const wide = room.wide;

  // Rows: every guess so far, the row being built, then the rows still to come, and the code.
  const rows = state.maxGuesses + 1;
  const byHeight = room.height ? (room.height - 16) / (rows + 0.6) : 40;
  const width = room.width || BOARD_MAX;
  const gem = Math.max(26, Math.min(48, byHeight, (width - 24) / (state.length + 2.6)));
  const skin = useSkin(CODE_BREAKER_ID);
  const rowW = gem * (state.length + 2.1);
  const boardW = rowW + 16;
  const boardH = gem * rows + 4 * (rows - 1) + 22;
  const rowStyle = (current: boolean): React.CSSProperties => ({
    display: 'grid',
    gridTemplateColumns: `${gem * 0.7}px repeat(${state.length}, ${gem}px) ${gem * 1.4}px`,
    alignItems: 'center',
    justifyItems: 'center',
    height: gem,
    position: 'relative',
    isolation: 'isolate',
    borderRadius: theme.radii.md,
    background: current ? alpha(accent, 0.16) : 'transparent',
    boxShadow: current ? `inset 0 0 0 2px ${alpha(accent, 0.6)}` : 'none',
  });
  const num = (n: number) => <span style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{n}</span>;

  const board = (
    <div ref={room.board} data-testid="code-breaker-board" style={stack(4, { padding: 8, borderRadius: theme.radii.lg, background: skin ? 'none' : mix(accent, c.surface, 0.88), flex: 'none', position: 'relative', isolation: 'isolate' })}>
      {skin?.behind('board', boardW, boardH)}
      {Array.from({ length: state.maxGuesses }, (_, r) => {
        const g = state.guesses[r];
        const current = !state.over && r === state.guesses.length;
        const newest = r === state.guesses.length - 1;
        if (g) {
          const marks = (
            <span role="img" aria-label={fmt(labels, t.marksA11y, { exact: g.exact, near: g.near })}>
              <Marks exact={g.exact} near={g.near} length={state.length} size={gem} theme={theme} />
            </span>
          );
          return (
            <div key={r} role="row" aria-label={`${t.guess} ${r + 1}: ${g.pegs.map((p) => codeBreakerColourName(labels, p)).join(', ')}`} style={rowStyle(false)}>
              {num(r + 1)}
              {g.pegs.map((p, i) => (
                <Gem key={i} colour={p} size={gem} theme={theme} />
              ))}
              {newest ? <Pop trigger={seq}>{marks}</Pop> : marks}
            </div>
          );
        }
        if (current) {
          return (
            <Shake key={r} trigger={miss ? seq : null}>
              <div role="row" aria-label={`${t.guess} ${r + 1}`} style={rowStyle(true)}>
                {num(r + 1)}
                {draft.map((d, i) => (
                  <button
                    key={i}
                    type="button"
                    className="sg-press"
                    aria-label={`${fmt(labels, t.slot, { n: i + 1 })}, ${d === null ? t.emptySlot : codeBreakerColourName(labels, d)}`}
                    aria-pressed={i === at}
                    disabled={off}
                    onClick={() => (i === at && d !== null ? takeBack() : setAt(i))}
                    style={{ width: gem, height: gem, padding: 0, border: 'none', borderRadius: '50%', display: 'grid', placeItems: 'center', cursor: 'pointer', background: i === at ? alpha(accent, 0.25) : 'transparent', boxShadow: i === at ? `inset 0 0 0 2px ${accent}` : 'none' }}
                  >
                    <Gem colour={d} size={gem} theme={theme} />
                  </button>
                ))}
                <Marks exact={0} near={0} length={state.length} size={gem} theme={theme} />
              </div>
            </Shake>
          );
        }
        return (
          <div key={r} aria-hidden style={{ ...rowStyle(false), opacity: 0.5 }}>
            {num(r + 1)}
            {Array.from({ length: state.length }, (_, i) => (
              <Gem key={i} colour={null} size={gem} theme={theme} />
            ))}
            <span />
          </div>
        );
      })}
      <div role="row" aria-label={state.over ? `${t.secret}: ${state.code.map((p) => codeBreakerColourName(labels, p)).join(', ')}` : t.secret} style={{ ...rowStyle(false), borderTop: `2px dashed ${alpha(c.text, 0.25)}`, borderRadius: 0, paddingTop: 4 }}>
        <span aria-hidden style={{ color: c.textMuted }}>🔒</span>
        {Array.from({ length: state.length }, (_, i) =>
          state.over && state.code.length ? (
            <Pop key={i} trigger={state.over}>
              <Gem colour={state.code[i]} size={gem} theme={theme} />
            </Pop>
          ) : (
            <span key={i} aria-hidden style={{ width: gem * 0.8, height: gem * 0.8, borderRadius: '50%', background: skin ? 'none' : alpha(c.text, 0.12), display: 'grid', placeItems: 'center', color: c.textMuted }}>
              ?
            </span>
          )
        )}
        <span />
      </div>
      <Confetti fire={solved ? seq : null} />
    </div>
  );

  const palette = (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${state.colours <= 6 ? 6 : 4}, 1fr)`, gap: 8, width: '100%', maxWidth: wide ? 240 : Math.max(260, gem * (state.length + 2.6)) }}>
      {Array.from({ length: state.colours }, (_, colour) => (
        <button
          key={colour}
          type="button"
          className="sg-press"
          aria-label={codeBreakerColourName(labels, colour)}
          data-testid={`code-breaker-colour-${colour}`}
          disabled={off}
          onClick={() => put(colour)}
          style={{ height: 48, borderRadius: theme.radii.md, border: `1px solid ${c.border}`, background: c.surfaceAlt, display: 'grid', placeItems: 'center', cursor: 'pointer', opacity: off ? 0.5 : 1 }}
        >
          <Gem colour={colour} size={44} theme={theme} />
        </button>
      ))}
    </div>
  );
  const buttons = (
    <div style={row(8, { justifyContent: 'center' })}>
      <Button label={t.undo} variant="secondary" compact icon="back" onClick={takeBack} disabled={off || draft.every((d) => d === null)} />
      <Button label={t.check} compact onClick={check} disabled={off || !ready} testId="code-breaker-check" />
    </div>
  );
  const stats = (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={t.guessesLeft} value={state.maxGuesses - state.guesses.length} align={wide ? 'left' : 'center'} />
      <Stat label={labels.optionNames.level ?? 'Level'} value={choiceName(labels, 'level', { value: state.level, label: state.level })} align={wide ? 'left' : 'center'} />
    </div>
  );
  const statusEl = (
    <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: state.won ? c.success : c.textMuted, textAlign: wide ? 'left' : 'center' }}>
      {status}
    </div>
  );

  if (wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        {board}
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          {stats}
          {statusEl}
          {palette}
          {buttons}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{fmt(labels, t.keys, { n: state.colours })}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {statusEl}
      {board}
      {palette}
      {buttons}
    </div>
  );
}
