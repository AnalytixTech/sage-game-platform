import { FormEvent, useEffect, useState } from 'react';
import { api, AppSummary, Game, json, listGames } from '../api';
import { GAME_META, GameCategory, gameName, sortGameIds } from '../games';
import { Link, navigate } from '../router';
import { EmptyState, GameTile, Icon, Modal, Skeleton, useToast } from '../ui';

const FILTERS: ('All' | GameCategory)[] = ['All', 'Quiz', 'Word', 'Puzzle', 'African classics'];

/** Every game as a tile you tick, with category filters and select all / none. */
export function GamePicker({ games, selected, onChange }: { games: Game[]; selected: string[]; onChange: (ids: string[]) => void }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((g) => g !== id) : [...selected, id]);
  const ordered = sortGameIds(games.map((g) => g.id)).map((id) => games.find((g) => g.id === id)!);
  const shown = ordered.filter((g) => filter === 'All' || GAME_META[g.id]?.category === filter);
  const shownIds = shown.map((g) => g.id);
  const allShownOn = shownIds.length > 0 && shownIds.every((id) => selected.includes(id));
  const categories = FILTERS.filter((f) => f === 'All' || ordered.some((g) => GAME_META[g.id]?.category === f));

  return (
    <div className="stack">
      <div className="picker-tools">
        <div className="filters" role="group" aria-label="Show games">
          {categories.map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f}
            </button>
          ))}
        </div>
        <div className="row">
          <span className="muted small">
            {selected.length} of {games.length} on
          </span>
          <button
            type="button"
            className="ghost small"
            onClick={() => onChange(allShownOn ? selected.filter((id) => !shownIds.includes(id)) : [...new Set([...selected, ...shownIds])])}
          >
            {allShownOn ? 'Turn off' : 'Turn on'} {filter === 'All' ? 'all' : 'these'}
          </button>
        </div>
      </div>
      <div className="games">
        {shown.map((g) => {
          const on = selected.includes(g.id);
          return (
            <label key={g.id} className={`game ${on ? 'on' : ''}`}>
              <input type="checkbox" checked={on} onChange={() => toggle(g.id)} />
              <GameTile gameId={g.id} size={44} />
              <span className="game-text">
                <strong>{gameName(g.id, g.name)}</strong>
                <span>{g.description || GAME_META[g.id]?.blurb}</span>
              </span>
              <span className="check" aria-hidden>
                <Icon name="check" size={14} />
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

/** A few of the app's game tiles, then how many more. */
export function GameTiles({ ids, max = 6, size = 26 }: { ids: string[]; max?: number; size?: number }) {
  const sorted = sortGameIds(ids);
  return (
    <span className="app-card-games">
      {sorted.slice(0, max).map((g) => (
        <GameTile key={g} gameId={g} size={size} title={gameName(g)} />
      ))}
      {sorted.length > max && <span className="muted small">+{sorted.length - max}</span>}
    </span>
  );
}

export function AppsPage() {
  const [apps, setApps] = useState<AppSummary[] | null>(null);
  const [games, setGames] = useState<Game[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    api<{ apps: AppSummary[] }>('/me')
      .then((me) => setApps(me.apps))
      .catch((e: Error) => setError(e.message));
    listGames().then((g) => {
      setGames(g);
      setSelected(g.map((x) => x.id));
    });
  }, []);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const app = await api<AppSummary>('/apps', { method: 'POST', body: json({ name, gameIds: selected }) });
      toast(`${app.name} created`);
      navigate(`/apps/${app.id}/overview`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the app');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-head">
        <div>
          <span className="crumb">Developers</span>
          <h1>Your apps</h1>
          <p className="muted">Each app has its own API keys, games, webhook, quiz banks, theme and leaderboards.</p>
        </div>
        <button className="primary" onClick={() => setCreating(true)}>
          <Icon name="plus" size={16} /> New app
        </button>
      </div>

      {error && !creating && <p className="error">{error}</p>}

      {!apps ? (
        <div className="grid">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card">
              <Skeleton lines={3} />
            </div>
          ))}
        </div>
      ) : apps.length === 0 ? (
        <EmptyState icon="games" title="Create your first app">
          <p className="muted" style={{ maxWidth: 420, margin: 0 }}>
            You'll get an API key for your backend, pick the games your players can play, and can style them to match your app.
          </p>
          <button className="primary" onClick={() => setCreating(true)}>
            <Icon name="plus" size={16} /> New app
          </button>
        </EmptyState>
      ) : (
        <div className="grid">
          {apps.map((a) => (
            <Link key={a.id} className="card app-card" to={`/apps/${a.id}/overview`}>
              <div className="app-card-top">
                <span className="app-icon">{a.name.slice(0, 1).toUpperCase()}</span>
                <div>
                  <h2>{a.name}</h2>
                  <code>{a.id}</code>
                </div>
              </div>
              <GameTiles ids={a.gameIds} />
              <div className="app-card-foot">
                <span>
                  {a.gameIds.length} {a.gameIds.length === 1 ? 'game' : 'games'} · <span style={{ textTransform: 'capitalize' }}>{a.role}</span>
                </span>
                <Icon name="chevron" size={16} />
              </div>
            </Link>
          ))}
          <button type="button" className="card new-app-card" onClick={() => setCreating(true)}>
            <span className="plus">
              <Icon name="plus" size={22} />
            </span>
            New app
          </button>
        </div>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title="Create an app" wide>
        <form className="stack" onSubmit={create}>
          {error && <p className="error">{error}</p>}
          <label>
            App name
            <input required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Japabudz" />
          </label>
          <div>
            <p className="label">Games this app can use</p>
            <GamePicker games={games} selected={selected} onChange={setSelected} />
          </div>
          <div className="modal-foot">
            <button type="button" className="ghost" onClick={() => setCreating(false)}>Cancel</button>
            <button className="primary" disabled={!name.trim() || busy}>{busy ? 'Creating…' : 'Create app'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
