import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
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
import { Button, Chip, Confetti, font, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { bare } from '../skin';

const BOARD_MAX = 560;
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/** A lantern drawn from plain views: rays and glow fade with each miss, and the flame goes out at the end. */
export function Lantern({ lit, max, size, theme, accent, label }: { lit: number; max: number; size: number; theme: SageTheme; accent: string; label: string }) {
  const c = theme.colors;
  const share = max > 0 ? Math.max(0, lit) / max : 0;
  const rays = Math.round(8 * share);
  const u = size / 100;
  const cx = 50 * u;
  const cy = 66 * u;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: size, height: size * 1.2 }}>
      <View style={{ position: 'absolute', left: cx - 40 * u, top: cy - 40 * u, width: 80 * u, height: 80 * u, borderRadius: 40 * u, backgroundColor: alpha(c.warning, 0.3), opacity: share }} />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const r = 38 * u;
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: cx + Math.cos(a) * r - 5 * u,
              top: cy + Math.sin(a) * r - 2 * u,
              width: 10 * u,
              height: 4 * u,
              borderRadius: 2 * u,
              backgroundColor: i < rays ? c.warning : alpha(c.textMuted, 0.3),
              transform: [{ rotate: `${(a * 180) / Math.PI}deg` }],
            }}
          />
        );
      })}
      <View style={{ position: 'absolute', left: cx - 1.5 * u, top: 2 * u, width: 3 * u, height: 18 * u, backgroundColor: c.textMuted }} />
      <View style={{ position: 'absolute', left: 41 * u, top: 22 * u, width: 18 * u, height: 14 * u, borderTopLeftRadius: 9 * u, borderTopRightRadius: 9 * u, borderWidth: 3, borderBottomWidth: 0, borderColor: c.text }} />
      <View style={{ position: 'absolute', left: 34 * u, top: 30 * u, width: 32 * u, height: 8 * u, borderRadius: 3 * u, backgroundColor: accent }} />
      <View style={{ position: 'absolute', left: 36 * u, top: 38 * u, width: 28 * u, height: 44 * u, borderRadius: 8 * u, borderWidth: 3, borderColor: c.text, backgroundColor: alpha(c.warning, 0.1 + 0.25 * share) }} />
      <View style={{ position: 'absolute', left: 34 * u, top: 82 * u, width: 32 * u, height: 8 * u, borderRadius: 3 * u, backgroundColor: accent }} />
      {lit > 0 ? (
        <View
          style={{
            position: 'absolute',
            left: cx - 8 * u * (0.45 + 0.55 * share),
            top: cy - 6 * u - 14 * u * (0.45 + 0.55 * share),
            width: 16 * u * (0.45 + 0.55 * share),
            height: 24 * u * (0.45 + 0.55 * share),
            borderTopLeftRadius: 8 * u,
            borderTopRightRadius: 8 * u,
            borderBottomLeftRadius: 9 * u,
            borderBottomRightRadius: 9 * u,
            backgroundColor: c.warning,
          }}
        />
      ) : null}
    </View>
  );
}

export function HangmanView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<HangmanState>) {
  const motion = useMotion();
  // A right guess that fills several blanks shows them one at a time.
  const pb = usePlayback(real, hangmanFrames, motion.reduced);
  const state = pb.state;
  const text = hangmanText(labels);
  const { events, seq } = useGameEvents(state, hangmanEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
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
  const align = room.wide ? ('flex-start' as const) : ('center' as const);

  const width = Math.min(room.width, BOARD_MAX);
  const n = Math.max(1, state.answer.length);
  const gap = 6;
  const tile = Math.max(22, Math.min(48, Math.floor((width - gap * (n - 1)) / n)));
  const lanternSize = Math.round(Math.max(80, Math.min(150, width * 0.3, room.height * 0.3)));
  const keySize = Math.max(26, Math.min(44, Math.floor((width - 9 * 5) / 10)));

  const guessLetter = (letter: string) => {
    if (guessing && !tried.has(letter)) dispatch('GUESS', { letter });
  };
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
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Shake trigger={bad ? seq : null}>
        <Stat label={text.missesLeft} value={left} align={align} icon="fire" />
      </Shake>
      <Stat label={labels.moves} value={state.moves} align={align} />
      {state.versus ? <Stat label={fmt(labels, text.round, { n: state.versus.round })} value={state.versus.setter === 'you' ? labels.you : labels.opponent} align={align} /> : null}
    </View>
  );

  const lanternW = Math.max(16, Math.min(46, Math.floor((width - 8 * (state.maxMisses - 1)) / Math.max(1, state.maxMisses))));
  const word = (
    <View accessible accessibilityLabel={fmt(labels, text.a11yWord, { pattern: hangmanPattern(state, text) })} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap }} testID="hangman-word">
      {shown.map((ch, i) => {
        const late = state.over && state.outcome !== 'win' && !!ch && !state.guessed.includes(ch);
        return (
          <View key={i} style={{ width: tile, height: Math.round(tile * 1.2), borderBottomWidth: 3, borderBottomColor: skin ? skin.color('line') : ch ? accent : c.border, alignItems: 'center', justifyContent: 'center' }}>
            {ch && !paused ? (
              <Pop trigger={ch}>
                <Text style={[{ fontSize: Math.round(tile * 0.6), color: late ? c.danger : c.text }, font(theme, 'bold')]}>{ch.toUpperCase()}</Text>
              </Pop>
            ) : null}
          </View>
        );
      })}
    </View>
  );

  const keyboard = (
    <View style={{ gap: 6, alignItems: 'center' }}>
      {KEY_ROWS.map((keys) => (
        <View key={keys} style={{ flexDirection: 'row', gap: 5, justifyContent: 'center' }}>
          {keys.split('').map((letter) => {
            const used = tried.has(letter);
            const hit = used && state.answer.includes(letter);
            return (
              <Pressable
                key={letter}
                testID={`hangman-key-${letter}`}
                accessibilityRole="button"
                accessibilityLabel={`${fmt(labels, text.a11yLetter, { letter: letter.toUpperCase() })}${used ? `, ${text.a11yUsed}` : ''}`}
                accessibilityState={{ disabled: !guessing || used }}
                disabled={!guessing || used}
                onPress={() => guessLetter(letter)}
                style={{
                  width: keySize,
                  height: Math.round(keySize * 1.15),
                  borderRadius: theme.radii.sm,
                  borderWidth: 1,
                  borderColor: c.border,
                  backgroundColor: !used ? c.surfaceAlt : hit ? alpha(c.success, 0.3) : alpha(c.textMuted, 0.18),
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: guessing || used ? 1 : 0.6,
                  ...(skin ? bare : null),
                }}
              >
                {skin?.behind('key', keySize, Math.round(keySize * 1.15), { state: !used ? '' : hit ? 'hit' : 'miss' })}
                <Text style={[{ fontSize: Math.round(keySize * 0.42), color: used && !hit ? c.textMuted : skin ? skin.color(hit ? 'hitPrint' : 'print') : c.text, textDecorationLine: used && !hit ? 'line-through' : 'none' }, font(theme, 'bold')]}>
                  {letter.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );

  const field = (placeholder: string, go: string, ok: boolean, max: number) => (
    <View style={{ flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
      <TextInput
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        placeholderTextColor={c.textMuted}
        value={draft}
        autoFocus
        autoCorrect={false}
        autoCapitalize="characters"
        maxLength={max}
        onChangeText={(t) => setDraft(t.replace(/[^a-zA-Z]/g, ''))}
        onSubmitEditing={submitDraft}
        style={[{ height: 44, width: 180, paddingHorizontal: 12, borderRadius: theme.radii.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, color: c.text, fontSize: 18, letterSpacing: 2 }, font(theme, 'bold')]}
      />
      <Button compact label={go} onPress={submitDraft} disabled={!ok} />
      {solving ? (
        <Button
          compact
          variant="ghost"
          label={text.cancel}
          onPress={() => {
            setSolving(false);
            setDraft('');
          }}
        />
      ) : null}
    </View>
  );

  let controls: React.ReactNode = null;
  if (setting) {
    const ok = hangmanSecretOk(draft.toLowerCase());
    controls = (
      <View style={{ gap: theme.spacing.sm, alignItems: 'center' }}>
        {field(text.setWordPlaceholder, text.setWordGo, ok, 8)}
        {draft.length >= 3 && !ok ? <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{text.setWordBad}</Text> : null}
      </View>
    );
  } else if (solving && guessing) {
    controls = field(text.guessWordPlaceholder, text.check, draft.length === state.answer.length, state.answer.length);
  } else if (state.answer && !state.over) {
    controls = (
      <View style={{ gap: theme.spacing.sm, alignItems: 'center' }}>
        {keyboard}
        {guessing ? <Button compact variant="ghost" icon="pencil" label={text.guessWord} onPress={() => setSolving(true)} /> : null}
      </View>
    );
  }

  const statusEl = (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: bad ? c.danger : c.textMuted, textAlign: 'center' }]}>
      {status}
    </Text>
  );

  const puzzle = (
    <View onLayout={room.onBoardLayout} testID="hangman" style={{ gap: theme.spacing.md, alignItems: 'center', width: '100%', maxWidth: BOARD_MAX }}>
      <Confetti fire={solved && state.over ? seq : null} />
      <Shake trigger={bad ? seq : null}>
        {skin ? (
          <View accessible accessibilityRole="image" accessibilityLabel={fmt(labels, text.a11yLantern, { n: left, max: state.maxMisses })} style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
            {Array.from({ length: state.maxMisses }, (_, i) => (
              <Pop key={i} trigger={i < left}>
                {skin.draw('lantern', lanternW, lanternW * 1.8, { lit: i < left })}
              </Pop>
            ))}
          </View>
        ) : (
          <Lantern lit={left} max={state.maxMisses} size={lanternSize} theme={theme} accent={accent} label={fmt(labels, text.a11yLantern, { n: left, max: state.maxMisses })} />
        )}
      </Shake>
      {category ? <Chip label={fmt(labels, text.category, { name: category })} color={accent} style={{ alignSelf: 'center' }} /> : null}
      {state.answer && !setting ? word : null}
      {missed.length ? (
        <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>
          {text.wrongLetters}: <Text style={[{ color: c.danger, letterSpacing: 2 }, font(theme, 'bold')]}>{missed.join(' ').toUpperCase()}</Text>
        </Text>
      ) : null}
    </View>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        <View style={{ flex: 1, gap: theme.spacing.md, alignItems: 'center' }}>
          {puzzle}
          {statusEl}
          {controls}
        </View>
        <View style={{ width: SIDE_PANEL - 60, gap: theme.spacing.md }}>{stats}</View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {puzzle}
      {statusEl}
      {controls}
    </View>
  );
}
