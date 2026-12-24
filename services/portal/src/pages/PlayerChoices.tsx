import { useEffect, useState } from 'react';
import { api, json, PlayerChoices } from '../api';
import { gameName } from '../games';
import { GameTile, useToast } from '../ui';

type Value = string | number | boolean;

/** Every option's choices that are ticked, as limits: an option with all its choices ticked is left out. */
export function limitsFrom(info: PlayerChoices, ticked: Record<string, Value[]>): Record<string, Value[]> {
  const limits: Record<string, Value[]> = {};
  for (const option of info.options) {
    const picked = option.choices.map((c) => c.value).filter((v) => (ticked[option.key] ?? []).includes(v));
    if (picked.length > 0 && picked.length < option.choices.length) limits[option.key] = picked;
  }
  return limits;
}

/** The ticked choices for each option: what the app allows now, or every choice when it set no limit. */
export function tickedFrom(info: PlayerChoices): Record<string, Value[]> {
  return Object.fromEntries(info.options.map((o) => [o.key, info.limits[o.key] ?? o.choices.map((c) => c.value)]));
}

/** One game's player choices: which sizes, levels and rule options players may pick before a game. */
function GameChoices({ appId, gameId }: { appId: string; gameId: string }) {
  const [info, setInfo] = useState<PlayerChoices | null>(null);
  const [ticked, setTicked] = useState<Record<string, Value[]>>({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => {
    api<PlayerChoices>(`/apps/${appId}/games/${gameId}/options`)
      .then((i) => {
        setInfo(i);
        setTicked(tickedFrom(i));
      })
      .catch(() => setInfo(null));
  }, [appId, gameId]);
  if (!info || info.options.length === 0) return null;

  const saved = JSON.stringify(info.limits);
  const next = limitsFrom(info, ticked);
  const changed = JSON.stringify(next) !== saved;
  const toggle = (key: string, value: Value) =>
    setTicked((t) => {
      const cur = t[key] ?? [];
      const on = cur.includes(value);
      if (on && cur.length === 1) return t; // at least one choice stays open
      return { ...t, [key]: on ? cur.filter((v) => v !== value) : [...cur, value] };
    });
  const save = async () => {
    setBusy(true);
    try {
      const i = await api<PlayerChoices>(`/apps/${appId}/games/${gameId}/options`, { method: 'PUT', body: json({ limits: next }) });
      setInfo(i);
      setTicked(tickedFrom(i));
      toast(`${gameName(gameId)} choices saved`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="card stack">
      <summary className="row">
        <GameTile gameId={gameId} size={28} />
        <strong>{gameName(gameId)}</strong>
        <span className="muted small">{Object.keys(info.limits).length ? 'Some choices limited' : 'Every choice open'}</span>
      </summary>
      {info.options.map((option) => (
        <fieldset key={option.key} className="stack choice-set" style={{ border: 0, minWidth: 0, padding: 0, margin: 0 }}>
          <legend className="small"><strong>{option.label}</strong></legend>
          <div className="row wrap">
            {option.choices.map((choice) => (
              <label key={String(choice.value)} className="choice">
                <input type="checkbox" checked={(ticked[option.key] ?? []).includes(choice.value)} onChange={() => toggle(option.key, choice.value)} />
                {choice.label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="row">
        <button className="primary small" disabled={!changed || busy} onClick={save}>Save choices</button>
        {changed && <span className="muted small">Unsaved changes</span>}
      </div>
    </details>
  );
}

/** Player choices for every game the app has turned on. */
export function PlayerChoicesSection({ appId, gameIds }: { appId: string; gameIds: string[] }) {
  if (gameIds.length === 0) return null;
  return (
    <div className="stack">
      <h2>Player choices</h2>
      <p className="muted small" style={{ margin: 0 }}>
        Untick a choice to hide it from your players, such as a board size or a computer level. Sessions that ask for a hidden choice are refused with <code>option_not_allowed</code>.
      </p>
      {gameIds.map((id) => (
        <GameChoices key={id} appId={appId} gameId={id} />
      ))}
    </div>
  );
}
