/**
 * Theme Studio: tune a theme and see the real games (from @sagegames/react) update live on a phone,
 * a tablet or the web, then copy the code. The preview needs no API key (see preview/PreviewFrame).
 */
import { useEffect, useMemo, useState } from 'react';
import { allGames, presets } from '@sagegames/react';
import { gameName, sortGameIds } from '../games';
import { DevicePreview } from '../preview/DevicePreview';
import { buildTheme } from '../preview/theme';
import { CopyButton, GameTile, Segmented, Switch, useToast } from '../ui';
import { DEFAULT_STATE, exportJson, exportSnippet, PresetName, RADII, sanitize, StudioState } from '../themeExport';

const EDITABLE_COLORS = ['primary', 'primaryAlt', 'background', 'surface', 'surfaceAlt', 'text', 'textMuted', 'border', 'success', 'danger'] as const;

const FONTS = [
  ['', 'System font'],
  ['Georgia, serif', 'Serif'],
  ['"Trebuchet MS", sans-serif', 'Humanist'],
  ['ui-rounded, "SF Pro Rounded", system-ui, sans-serif', 'Rounded'],
  ['ui-monospace, Menlo, monospace', 'Monospace'],
] as const;

const storageKey = (appId: string) => `sg-studio-${appId}`;

function load(appId: string): StudioState {
  try {
    const raw = localStorage.getItem(storageKey(appId));
    return raw ? sanitize(JSON.parse(raw)) : DEFAULT_STATE;
  } catch {
    return DEFAULT_STATE;
  }
}

export default function DesignStudio({ appId, gameIds }: { appId: string; gameIds: string[] }) {
  const [state, setState] = useState<StudioState>(() => load(appId));
  const [gameId, setGameId] = useState(gameIds[0] ?? 'game_memory_001');
  const [view, setView] = useState<'game' | 'flow'>('flow');
  const [target, setTarget] = useState<'@sagegames/react-native' | '@sagegames/react'>('@sagegames/react-native');
  const [run, setRun] = useState(1);
  const toast = useToast();

  useEffect(() => {
    try {
      localStorage.setItem(storageKey(appId), JSON.stringify(state));
    } catch {
      /* private mode: drafts just aren't kept */
    }
  }, [appId, state]);

  const set = (patch: Partial<StudioState>) => setState((s) => sanitize({ ...s, ...patch }));
  const theme = useMemo(() => buildTheme(state), [state]);
  const nameOf = (id: string) => gameName(id, allGames.find((g) => g.rules.gameId === id)?.title);
  const snippet = exportSnippet(state, target);

  const download = () => {
    const blob = new Blob([exportJson(state)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'sagegames-theme.json';
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Theme downloaded');
  };

  return (
    <div className="studio">
      <aside className="studio-controls card stack">
        <div>
          <p className="label">Start from</p>
          <Segmented label="Start from" value={state.base} options={[['preset', 'A preset'], ['brand', 'Your brand colour']] as const} onChange={(base) => set({ base })} />
        </div>

        {state.base === 'preset' ? (
          <div className="preset-grid">
            {(Object.keys(presets) as PresetName[]).map((p) => {
              const t = presets[p];
              return (
                <button key={p} type="button" className={`preset ${state.preset === p ? 'on' : ''}`} onClick={() => set({ preset: p })} aria-pressed={state.preset === p}>
                  <span className="swatch" style={{ background: t.colors.background }}>
                    <span style={{ background: `linear-gradient(135deg, ${t.gradients.primary[0]}, ${t.gradients.primary[1]})` }} />
                  </span>
                  {p === 'darkNavy' ? 'Dark navy' : p[0].toUpperCase() + p.slice(1)}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="stack">
            <div className="row">
              <label className="grow">
                Brand colour
                <div className="row colour-pick">
                  <input type="color" value={state.brand} onChange={(e) => set({ brand: e.target.value })} aria-label="Pick your brand colour" />
                  <input value={state.brand} onChange={(e) => set({ brand: e.target.value })} aria-label="Brand colour hex" />
                </div>
              </label>
              <label>
                Accent
                <input type="color" value={state.accent || theme.colors.primaryAlt} onChange={(e) => set({ accent: e.target.value })} />
              </label>
            </div>
            <Segmented label="Mode" value={state.mode} options={[['dark', 'Dark'], ['light', 'Light']] as const} onChange={(mode) => set({ mode })} />
          </div>
        )}

        <div>
          <p className="label">Corners</p>
          <Segmented label="Corners" value={state.radius || 'default'} options={[['default', 'Default'], ['sharp', 'Sharp'], ['rounded', 'Rounded'], ['round', 'Round']] as const} onChange={(r) => set({ radius: r === 'default' ? '' : (r as keyof typeof RADII) })} />
        </div>

        <label>
          Font
          <select value={FONTS.some(([f]) => f === state.font) ? state.font : 'custom'} onChange={(e) => set({ font: e.target.value === 'custom' ? state.font || 'Inter' : e.target.value })}>
            {FONTS.map(([f, name]) => (
              <option key={name} value={f}>{name}</option>
            ))}
            <option value="custom">Your app's font…</option>
          </select>
          {!FONTS.some(([f]) => f === state.font) && (
            <input value={state.font} onChange={(e) => set({ font: e.target.value })} placeholder="Montserrat-Regular" aria-label="Font family name" />
          )}
          <span className="hint">In React Native, use the font's registered name (e.g. from expo-font).</span>
        </label>

        <div>
          <p className="label">Motion</p>
          <Segmented label="Motion" value={state.motion} options={[['full', 'Full'], ['reduced', 'Subtle'], ['none', 'Off']] as const} onChange={(motion) => set({ motion, celebrations: motion === 'full' })} />
        </div>
        <Switch label="Confetti and celebrations" checked={state.celebrations} onChange={(celebrations) => set({ celebrations })} />
        <div>
          <p className="label">Density</p>
          <Segmented label="Density" value={state.density} options={[['comfortable', 'Comfortable'], ['compact', 'Compact']] as const} onChange={(density) => set({ density })} />
        </div>

        <details>
          <summary>Colours</summary>
          <div className="color-grid">
            {EDITABLE_COLORS.map((key) => (
              <label key={key} className="color-field">
                <input
                  type="color"
                  value={state.colors[key] ?? (theme.colors[key] as string).slice(0, 7)}
                  onChange={(e) => set({ colors: { ...state.colors, [key]: e.target.value } })}
                />
                <span>{key}</span>
                {state.colors[key] && (
                  <button type="button" className="link small" onClick={() => set({ colors: Object.fromEntries(Object.entries(state.colors).filter(([k]) => k !== key)) })}>
                    reset
                  </button>
                )}
              </label>
            ))}
          </div>
        </details>

        <button type="button" className="ghost small" onClick={() => setState(DEFAULT_STATE)}>Reset everything</button>
      </aside>

      <section className="studio-preview stack">
        <DevicePreview
          request={{ gameId, view, theme: state, run: `studio-${run}` }}
          title={nameOf(gameId)}
          onRestart={() => setRun((n) => n + 1)}
          controls={
            <>
              <span className="select-game">
                <GameTile gameId={gameId} size={30} />
                <select value={gameId} onChange={(e) => setGameId(e.target.value)} aria-label="Game">
                  {sortGameIds(allGames.map((g) => g.rules.gameId)).map((id) => (
                    <option key={id} value={id}>{nameOf(id)}</option>
                  ))}
                </select>
              </span>
              <Segmented label="Preview" value={view} options={[['flow', 'Full flow'], ['game', 'Game only']] as const} onChange={setView} />
            </>
          }
        />

        <div className="card stack">
          <div className="row between wrap">
            <h2>Use this theme</h2>
            <Segmented label="Package" value={target} options={[['@sagegames/react-native', 'React Native'], ['@sagegames/react', 'Web']] as const} onChange={setTarget} />
          </div>
          <div className="code-block">
            <div className="row between">
              <span className="label" style={{ margin: 0 }}>{target}</span>
              <div className="row">
                <button type="button" className="ghost small" onClick={download}>Download JSON</button>
                <CopyButton text={snippet} />
              </div>
            </div>
            <pre>{snippet}</pre>
          </div>
          <p className="muted small" style={{ margin: 0 }}>
            Drafts are kept in this browser only. Contrast is checked for you: <code>createTheme</code> keeps every text colour at WCAG AA.
          </p>
        </div>
      </section>
    </div>
  );
}
