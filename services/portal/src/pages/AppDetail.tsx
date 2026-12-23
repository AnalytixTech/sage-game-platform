import { FormEvent, lazy, ReactNode, Suspense, useCallback, useEffect, useState } from 'react';
import { api, ApiKey, AppSummary, Game, json, listGames, PortalConfig, RecentResult, UsageDay, UsageReport, WebhookInfo } from '../api';
import { Link, navigate } from '../router';
import { gameName } from '../games';
import { CopyButton, EmptyState, GameTile, Icon, IconName, Modal, Skeleton, Sparkline, Switch, useToast } from '../ui';
import { GamePicker } from './Apps';
import { QuizBanksTab } from './QuizBanks';
import { TeamTab } from './Team';
import { PlayerChoicesSection } from './PlayerChoices';

const DesignStudio = lazy(() => import('./DesignStudio'));

export const SECTIONS: [id: string, label: string, icon: IconName][] = [
  ['overview', 'Overview', 'overview'],
  ['keys', 'API keys', 'key'],
  ['games', 'Games', 'games'],
  ['webhook', 'Webhook', 'webhook'],
  ['quiz', 'Quiz banks', 'quiz'],
  ['design', 'Design', 'palette'],
  ['team', 'Team', 'team'],
  ['usage', 'Usage', 'chart'],
  ['settings', 'Settings', 'settings'],
];

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : '-');

type AppWithKeys = AppSummary & { keys: ApiKey[] };

/** "How this works" panel linking to the docs. */
function Help({ children, doc }: { children: ReactNode; doc: string }) {
  return (
    <div className="help">
      <Icon name="info" />
      <div>
        {children}{' '}
        <Link to={`/docs/${doc}`}>Read the guide</Link>
      </div>
    </div>
  );
}

export function AppDetailPage({ appId, section, config, email }: { appId: string; section: string; config: PortalConfig; email: string }) {
  const [app, setApp] = useState<AppWithKeys | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(
    () =>
      api<AppWithKeys>(`/apps/${appId}`)
        .then(setApp)
        .catch((e: Error) => setError(e.message)),
    [appId]
  );
  useEffect(() => {
    reload();
  }, [reload]);

  if (error) return <p className="error">{error}</p>;
  if (!app) return <Skeleton lines={6} />;
  const current = SECTIONS.find(([id]) => id === section) ?? SECTIONS[0];

  return (
    <div className="stack-lg">
      <div className="page-head">
        <div>
          <span className="crumb">
            <Link to="/" className="muted">Your apps</Link> / {app.name}
          </span>
          <h1>{current[1]}</h1>
        </div>
        <div className="app-id">
          App ID <code>{app.id}</code> <CopyButton text={app.id} />
        </div>
      </div>

      {current[0] === 'overview' && <OverviewTab app={app} config={config} />}
      {current[0] === 'keys' && <KeysTab app={app} onChange={reload} />}
      {current[0] === 'games' && <GamesTab app={app} onChange={reload} />}
      {current[0] === 'webhook' && <WebhookTab app={app} onChange={reload} />}
      {current[0] === 'quiz' && (
        <>
          <Help doc="quiz-banks">Your own question sets for Quiz Master, used with <code>config.bankId</code>.</Help>
          <QuizBanksTab appId={appId} />
        </>
      )}
      {current[0] === 'design' && (
        <Suspense fallback={<Skeleton lines={8} />}>
          <DesignStudio appId={appId} gameIds={app.gameIds} />
        </Suspense>
      )}
      {current[0] === 'team' && <TeamTab app={app} myEmail={email} />}
      {current[0] === 'usage' && <UsageTab appId={appId} />}
      {current[0] === 'settings' && <SettingsTab app={app} onChange={reload} />}
    </div>
  );
}

// ---------------------------------------------------------------- overview

function OverviewTab({ app, config }: { app: AppWithKeys; config: PortalConfig }) {
  const [days, setDays] = useState<UsageDay[] | null>(null);
  const [results, setResults] = useState<RecentResult[] | null>(null);
  useEffect(() => {
    api<{ daily: UsageDay[] }>(`/apps/${app.id}/usage?days=30`).then((u) => setDays(u.daily)).catch(() => setDays([]));
    api<RecentResult[]>(`/apps/${app.id}/results?limit=8`).then(setResults).catch(() => setResults([]));
  }, [app.id]);

  const totals = (days ?? []).reduce(
    (t, d) => ({ sessions: t.sessions + d.sessions, completed: t.completed + d.completed, verified: t.verified + d.verified }),
    { sessions: 0, completed: 0, verified: 0 }
  );
  const liveKey = app.keys.some((k) => k.mode === 'live' && !k.revokedAt);
  const steps: { done: boolean; title: string; body: ReactNode; to: string }[] = [
    { done: liveKey, title: 'Create a live API key', body: 'Your backend uses it to start game sessions.', to: `/apps/${app.id}/keys` },
    { done: totals.sessions > 0, title: 'Start your first session', body: 'Call POST /v2/sessions from your backend and open the game in your app.', to: '/docs/quickstart' },
    { done: totals.verified > 0, title: 'Get a verified score', body: 'Play a game to the end: the server replays it and records the score.', to: '/docs/quickstart#4-show-the-game' },
    { done: !!app.webhookUrl, title: 'Receive results by webhook', body: 'Optional: get every verified score pushed to your server.', to: `/apps/${app.id}/webhook` },
    { done: false, title: 'Make it look like your app', body: 'Pick a preset or your brand colour in the Theme Studio.', to: `/apps/${app.id}/design` },
  ];
  const done = steps.filter((s) => s.done).length;
  const series = (key: keyof Omit<UsageDay, 'day'>) => (days ?? []).map((d) => d[key]);

  return (
    <div className="stack-lg">
      <div className="stats">
        <div className="stat">
          <span className="stat-label"><Icon name="games" size={16} /> Sessions · 30 days</span>
          <strong>{days ? totals.sessions : '-'}</strong>
          <Sparkline values={series('sessions')} />
        </div>
        <div className="stat">
          <span className="stat-label"><Icon name="check" size={16} /> Completed</span>
          <strong>{days ? totals.completed : '-'}</strong>
          <Sparkline values={series('completed')} />
        </div>
        <div className="stat">
          <span className="stat-label"><Icon name="trophy" size={16} /> Verified scores</span>
          <strong>{days ? totals.verified : '-'}</strong>
          <Sparkline values={series('verified')} />
        </div>
      </div>

      <div className="overview-grid">
      <div className="card stack">
        <div className="row between">
          <h2>Get set up</h2>
          <span className="muted small">
            {done} of {steps.length} done
          </span>
        </div>
        <div className="progress">
          <div style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
        <div className="checklist">
          {steps.map((s) => (
            <Link key={s.title} to={s.to} className={`check-item ${s.done ? 'done' : ''}`}>
              <span className="tick">
                <Icon name="check" size={14} />
              </span>
              <span className="check-body">
                <span className="check-title" style={{ fontWeight: 650, display: 'block' }}>{s.title}</span>
                <span className="muted small" style={{ display: 'block' }}>{s.body}</span>
              </span>
              <span className="sr-only">{s.done ? 'View' : 'Start'}</span>
              <Icon name="chevron" size={16} />
            </Link>
          ))}
        </div>
      </div>

      <div className="card stack">
        <div className="row between">
          <h2>Recent results</h2>
          <Link to={`/apps/${app.id}/usage`} className="small">Usage</Link>
        </div>
        {!results ? (
          <Skeleton lines={3} />
        ) : results.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>No games finished yet. Verified scores show up here as soon as players finish.</p>
        ) : (
          <div className="result-list">
            {results.map((r) => (
              <div key={r.sessionId} className="result-row">
                <GameTile gameId={r.gameId} size={36} title={gameName(r.gameId)} />
                <span className="result-who">
                  <strong>{r.displayName ?? r.externalUserId}</strong>
                  <span className="muted small">
                    {gameName(r.gameId)} · {fmt(r.completedAt)}
                  </span>
                </span>
                <span className="result-score">
                  <strong>{r.score}</strong>
                  <span className={`badge ${r.valid ? 'ok' : r.status === 'rejected' ? 'failed' : 'pending'}`}>{r.valid ? 'verified' : r.isTest ? 'test' : r.status}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>

      <Quickstart config={config} />
    </div>
  );
}

function Quickstart({ config }: { config: PortalConfig }) {
  const node = `// On your server only: never ship the API key in an app.
const res = await fetch('${config.apiBaseUrl}/v2/sessions', {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${process.env.SAGEGAMES_API_KEY}\`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ gameId, externalUserId: user.id, displayName: user.name, contextId }),
});
const { sessionId, sessionToken } = await res.json();
// Return only sessionId + sessionToken to your app; the SDK does the rest.`;
  return (
    <div className="card stack">
      <div className="row between">
        <h2>Quickstart</h2>
        <Link to="/docs/quickstart">Full quickstart →</Link>
      </div>
      <div className="code-block">
        <div className="row between">
          <span className="label" style={{ margin: 0 }}>Node.js (your backend)</span>
          <CopyButton text={node} />
        </div>
        <pre>{node}</pre>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- keys

function KeysTab({ app, onChange }: { app: AppWithKeys; onChange: () => void }) {
  const [label, setLabel] = useState('');
  const [mode, setMode] = useState<'live' | 'test'>('live');
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<ApiKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const key = await api<ApiKey>(`/apps/${app.id}/keys`, { method: 'POST', body: json({ label, mode }) });
      setCreating(false);
      setCreated(key);
      setLabel('');
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the key');
    }
  };

  const revoke = async (key: ApiKey) => {
    if (!window.confirm(`Revoke "${key.label || key.preview}"? Anything using it stops working immediately.`)) return;
    try {
      await api(`/apps/${app.id}/keys/${key.id}`, { method: 'DELETE' });
      toast('Key revoked');
      onChange();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not revoke the key', 'error');
    }
  };

  return (
    <div className="stack">
      <Help doc="keys">Keys belong on your backend only. Test keys work the same but never reach leaderboards or webhooks.</Help>
      <div className="row between">
        <span className="muted small">{app.keys.filter((k) => !k.revokedAt).length} active keys</span>
        <button className="primary" onClick={() => setCreating(true)}>
          <Icon name="plus" size={16} /> Create key
        </button>
      </div>

      {app.keys.length === 0 ? (
        <EmptyState icon="key" title="No keys yet">
          <p className="muted" style={{ margin: 0 }}>Create a live key for production and a test key for staging.</p>
        </EmptyState>
      ) : (
        <div className="table-wrap cards">
          <table>
            <thead>
              <tr><th>Key</th><th>Label</th><th>Created</th><th>Last used</th><th><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {app.keys.map((k) => (
                <tr key={k.id} className={k.revokedAt ? 'revoked' : ''}>
                  <td data-label="Key"><span className="row" style={{ gap: 8 }}><code>{k.preview}</code> <span className={`badge ${k.mode}`}>{k.mode}</span></span></td>
                  <td data-label="Label">{k.label || <span className="muted">-</span>}</td>
                  <td data-label="Created" className="small">{fmt(k.createdAt)}</td>
                  <td data-label="Last used" className="small">{fmt(k.lastUsedAt)}</td>
                  <td data-label="" className="right">
                    {k.revokedAt ? <span className="muted small">Revoked</span> : <button className="danger small" onClick={() => revoke(k)}>Revoke</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title="Create an API key">
        <form className="stack" onSubmit={create}>
          {error && <p className="error">{error}</p>}
          <label>
            Label
            <input value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. production server" />
          </label>
          <label>
            Mode
            <select value={mode} onChange={(e) => setMode(e.target.value as 'live' | 'test')}>
              <option value="live">Live</option>
              <option value="test">Test (never on leaderboards)</option>
            </select>
          </label>
          <div className="modal-foot">
            <button type="button" className="ghost" onClick={() => setCreating(false)}>Cancel</button>
            <button className="primary">Create key</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!created?.key} onClose={() => setCreated(null)} title="Copy your new key now" dismissable={false}>
        <p style={{ margin: 0 }}>
          This is the only time it will be shown. Store it in your backend's environment (for example <code>SAGEGAMES_API_KEY</code>), never in a mobile or web app.
        </p>
        <div className="row" style={{ alignItems: 'stretch' }}>
          <code className="secret">{created?.key}</code>
          {created?.key && <CopyButton text={created.key} />}
        </div>
        <button className="primary" onClick={() => setCreated(null)}>
          <Icon name="check" size={16} /> I've stored it
        </button>
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------- games

function GamesTab({ app, onChange }: { app: AppSummary; onChange: () => void }) {
  const [games, setGames] = useState<Game[]>([]);
  const [selected, setSelected] = useState(app.gameIds);
  const toast = useToast();
  useEffect(() => {
    listGames().then(setGames);
  }, []);
  const save = async () => {
    try {
      await api(`/apps/${app.id}`, { method: 'PATCH', body: json({ gameIds: selected }) });
      toast('Games saved');
      onChange();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save', 'error');
    }
  };
  const changed = [...selected].sort().join() !== [...app.gameIds].sort().join();
  return (
    <div className="stack">
      <Help doc="games">Sessions and battles can only be created for the games turned on here.</Help>
      <GamePicker games={games} selected={selected} onChange={setSelected} />
      <div className="save-bar">
        <span className="muted small">{changed ? 'Unsaved changes' : 'All changes saved'}</span>
        <button className="primary" onClick={save} disabled={!changed}>Save games</button>
      </div>
      <PlayerChoicesSection appId={app.id} gameIds={app.gameIds} />
    </div>
  );
}

// ---------------------------------------------------------------- webhook

/** Events an app chooses to receive, so a receiver written before them never gets one it doesn't know. */
const EXTRA_EVENTS: [id: string, label: string, hint: string][] = [
  ['match.turn', "It's a player's turn", 'In Play a friend, with who moves next and their deadline. Use it to send a notification.'],
  ['match.created', 'A rematch was made', 'By a player, or after a drawn knockout game, with the match it follows.'],
  ['match.cancelled', 'A lobby ran out', "Not enough players were ready in time."],
  ['match.aborted', 'A match was cut off', 'For example by a server restart. It has no result.'],
];
const REMINDERS: [minutes: number, label: string][] = [[5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [180, '3 hours'], [720, '12 hours']];

function WebhookEvents({ app, onChange }: { app: AppSummary; onChange: () => Promise<unknown> }) {
  const [events, setEvents] = useState(app.webhookEvents ?? []);
  const [reminder, setReminder] = useState<number | null>(app.turnReminderMinutes ?? null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const same = [...events].sort().join() === [...(app.webhookEvents ?? [])].sort().join() && reminder === (app.turnReminderMinutes ?? null);
  const choices = reminder === null || REMINDERS.some(([m]) => m === reminder) ? REMINDERS : [...REMINDERS, [reminder, `${reminder} minutes`] as [number, string]];
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api(`/apps/${app.id}`, { method: 'PATCH', body: json({ webhookEvents: events, turnReminderMinutes: reminder }) });
      await onChange();
      toast('Events saved');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save', 'error');
    } finally {
      setSaving(false);
    }
  };
  return (
    <form className="card stack" onSubmit={save}>
      <div>
        <h2>More events</h2>
        <p className="muted small" style={{ margin: '4px 0 0' }}>
          Results, finished battles and tournaments are always sent. Turn on any of these once your server handles them.
        </p>
      </div>
      <div className="setting-list">
        {EXTRA_EVENTS.map(([id, label, hint]) => (
          <Switch key={id} label={label} checked={events.includes(id)} onChange={(on) => setEvents((all) => (on ? [...all, id] : all.filter((x) => x !== id)))}>
            {hint} <code>{id}</code>
          </Switch>
        ))}
      </div>
      <label>
        Remind players before time runs out
        <select value={reminder ?? ''} disabled={!events.includes('match.turn')} onChange={(e) => setReminder(e.target.value ? Number(e.target.value) : null)}>
          <option value="">No reminder</option>
          {choices.map(([minutes, text]) => (
            <option key={minutes} value={minutes}>{text} before</option>
          ))}
        </select>
        <span className="hint">
          {events.includes('match.turn') ? 'Sends the turn event again, once per move, if the player still has not moved.' : "Turn on “It's a player's turn” to use reminders."}
        </span>
      </label>
      <div className="form-foot">
        <button className="primary" disabled={same || saving}>Save events</button>
      </div>
    </form>
  );
}

function WebhookTab({ app, onChange }: { app: AppSummary; onChange: () => Promise<unknown> }) {
  const appId = app.id;
  const [info, setInfo] = useState<WebhookInfo | null>(null);
  const [url, setUrl] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const toast = useToast();

  const load = useCallback(
    () =>
      api<WebhookInfo>(`/apps/${appId}/webhook`).then((w) => {
        setInfo(w);
        setUrl(w.url ?? '');
      }),
    [appId]
  );
  useEffect(() => {
    load();
  }, [load]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api(`/apps/${appId}/webhook`, { method: 'PUT', body: json({ url: url.trim() || null }) });
      toast(url.trim() ? 'Webhook saved' : 'Webhook removed');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save', 'error');
    }
  };

  const rotate = async () => {
    if (!window.confirm('Rotate the signing secret? Update your server before the next delivery.')) return;
    await api(`/apps/${appId}/webhook/rotate-secret`, { method: 'POST' });
    setShowSecret(true);
    toast('Secret rotated');
    await load();
  };

  if (!info) return <Skeleton lines={5} />;

  return (
    <div className="stack">
      <Help doc="webhooks">
        We POST results, finished battles and tournaments here, signed with a <code>Sage-Signature</code> header.
      </Help>
      <form className="card stack" onSubmit={save}>
        <div className="card-head">
          <h2>Endpoint</h2>
          <span className={`badge ${info.url ? 'ok' : ''}`}>{info.url ? 'on' : 'off'}</span>
        </div>
        <div className="row wrap">
          <label className="grow">
            Endpoint URL
            <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://api.yourapp.com/webhooks/sagegames" />
          </label>
          <button className="primary">Save</button>
        </div>
      </form>

      {info.url && <WebhookEvents key={`${app.webhookEvents}-${app.turnReminderMinutes}`} app={app} onChange={onChange} />}

      {info.secret && (
        <div className="card stack">
          <h2>Signing secret</h2>
          <div className="row wrap" style={{ alignItems: 'center' }}>
            <code className="secret">{showSecret ? info.secret : 'whsec_••••••••••••••••'}</code>
            <button className="ghost small" onClick={() => setShowSecret((s) => !s)}>{showSecret ? 'Hide' : 'Reveal'}</button>
            {showSecret && <CopyButton text={info.secret} />}
            <button className="ghost small" onClick={rotate}>Rotate</button>
          </div>
        </div>
      )}

      <h2>Recent deliveries</h2>
      {info.recentDeliveries.length === 0 ? (
        <EmptyState icon="webhook" title="No deliveries yet">
          <p className="muted" style={{ margin: 0 }}>Each verified score and finished battle is sent here once an endpoint is saved.</p>
        </EmptyState>
      ) : (
        <div className="table-wrap cards">
          <table>
            <thead>
              <tr><th>Event</th><th>Status</th><th>Attempts</th><th>Created</th><th>Last error</th></tr>
            </thead>
            <tbody>
              {info.recentDeliveries.map((d) => (
                <tr key={d.id}>
                  <td data-label="Event"><code>{d.event}</code></td>
                  <td data-label="Status"><span className={`badge ${d.status}`}>{d.status}</span></td>
                  <td data-label="Attempts">{d.attempts}</td>
                  <td data-label="Created" className="small">{fmt(d.createdAt)}</td>
                  <td data-label="Last error" className="muted small clip" title={d.lastError ?? undefined}>{d.lastError ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- usage

function UsageTab({ appId }: { appId: string }) {
  const [report, setReport] = useState<UsageReport | null>(null);
  useEffect(() => {
    api<UsageReport>(`/apps/${appId}/usage?days=30`).then(setReport);
  }, [appId]);
  if (!report) return <Skeleton lines={6} />;
  const days = report.daily;
  if (days.length === 0 && report.v1.calls === 0) {
    return (
      <EmptyState icon="chart" title="No sessions yet">
        <p className="muted" style={{ margin: 0 }}>Usage appears here once your backend starts sessions.</p>
      </EmptyState>
    );
  }
  const max = Math.max(1, ...days.map((d) => d.sessions));
  const total = (key: 'sessions' | 'completed' | 'verified') => days.reduce((t, d) => t + d[key], 0);
  const sessions = total('sessions');
  const rate = (n: number) => (sessions ? `${Math.round((n / sessions) * 100)}%` : '-');
  return (
    <div className="stack-lg">
      <div className="stats">
        <div className="stat">
          <span className="stat-label"><Icon name="games" size={16} /> Sessions · 30 days</span>
          <strong>{sessions}</strong>
        </div>
        <div className="stat">
          <span className="stat-label"><Icon name="check" size={16} /> Completed</span>
          <strong>{total('completed')}</strong>
          <span className="muted small">{rate(total('completed'))} of sessions</span>
        </div>
        <div className="stat">
          <span className="stat-label"><Icon name="trophy" size={16} /> Verified scores</span>
          <strong>{total('verified')}</strong>
          <span className="muted small">{rate(total('verified'))} of sessions</span>
        </div>
      </div>
      <div className="card stack">
        <div className="card-head">
          <h2>Sessions per day</h2>
          <span className="muted small">Last {days.length} days</span>
        </div>
        <div className="chart" role="img" aria-label={`Sessions per day, from ${days[0].day} to ${days[days.length - 1].day}`}>
          {days.map((d) => (
            <div key={d.day} title={`${d.day}: ${d.sessions} sessions`}>
              <span style={{ height: `${(d.sessions / max) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="chart-axis">
          <span>{days[0].day}</span>
          <span>{days[days.length - 1].day}</span>
        </div>
      </div>
      <div className="table-wrap cards">
        <table>
          <thead><tr><th>Day</th><th>Sessions</th><th>Completed</th><th>Verified</th></tr></thead>
          <tbody>
            {days.slice().reverse().map((d) => (
              <tr key={d.day}>
                <td data-label="Day">{d.day}</td>
                <td data-label="Sessions"><span className="bar" style={{ width: `${(d.sessions / max) * 120}px` }} /> {d.sessions}</td>
                <td data-label="Completed">{d.completed}</td>
                <td data-label="Verified">{d.verified}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <UsageBreakdown report={report} />
    </div>
  );
}

const pct = (rate: number | null) => (rate === null ? '-' : `${Math.round(rate * 100)}%`);

/** Per-game and per-variant counts, and calls still made to the old v1 API. */
function UsageBreakdown({ report }: { report: UsageReport }) {
  const games = report.games.slice().sort((a, b) => b.started - a.started);
  const variants = report.variants.filter((v) => v.variant).sort((a, b) => b.started - a.started);
  return (
    <>
      {games.length > 0 && (
        <div className="stack">
          <h2>By game</h2>
          <p className="muted small" style={{ margin: 0 }}>Started counts games a player actually began. Completion is finished games out of started ones.</p>
          <div className="table-wrap cards">
            <table>
              <thead><tr><th>Game</th><th>Started</th><th>Completed</th><th>Completion</th><th>Players</th></tr></thead>
              <tbody>
                {games.map((g) => (
                  <tr key={g.gameId}>
                    <td data-label="Game"><span className="row" style={{ gap: 8 }}><GameTile gameId={g.gameId} size={24} />{gameName(g.gameId)}</span></td>
                    <td data-label="Started">{g.started}</td>
                    <td data-label="Completed">{g.completed}</td>
                    <td data-label="Completion">{pct(g.completionRate)}</td>
                    <td data-label="Players">{g.players}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {variants.length > 0 && (
        <div className="stack">
          <h2>By variant</h2>
          <div className="table-wrap cards">
            <table>
              <thead><tr><th>Game</th><th>Variant</th><th>Started</th><th>Completion</th></tr></thead>
              <tbody>
                {variants.map((v) => (
                  <tr key={`${v.gameId}:${v.variant}`}>
                    <td data-label="Game">{gameName(v.gameId)}</td>
                    <td data-label="Variant"><code>{v.variant}</code></td>
                    <td data-label="Started">{v.started}</td>
                    <td data-label="Completion">{pct(v.completionRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {report.v1.calls > 0 && (
        <div className="card stack">
          <div className="card-head">
            <h2>Old v1 API calls</h2>
            {report.v1.sunsetDate && <span className="badge pending">Ends {report.v1.sunsetDate}</span>}
          </div>
          <p style={{ margin: 0 }}>
            Your backend called the v1 API {report.v1.calls} {report.v1.calls === 1 ? 'time' : 'times'} in the last {report.days} days.
            {report.v1.sunsetDate ? ` v1 stops answering on ${report.v1.sunsetDate}.` : ''} Move these calls to v2 before then.
          </p>
          <div className="table-wrap cards">
            <table>
              <thead><tr><th>Route</th><th>Calls</th><th>Last call</th></tr></thead>
              <tbody>
                {report.v1.routes.map((r) => (
                  <tr key={r.route}>
                    <td data-label="Route"><code>{r.route}</code></td>
                    <td data-label="Calls">{r.calls}</td>
                    <td data-label="Last call">{fmt(r.lastCalledAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Help doc="developer-guide">v1 scores are stored unverified and never ranked, so v2 is the only way onto your leaderboards.</Help>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------- settings

/** Every IANA zone the browser knows, with the app's current one kept even if the browser lacks it. */
export function timeZoneList(current: string): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: 'timeZone') => string[] };
  const zones = intl.supportedValuesOf?.('timeZone') ?? ['UTC', 'Africa/Lagos', 'Africa/Nairobi', 'Africa/Johannesburg', 'Africa/Cairo', 'Africa/Accra', 'Europe/London'];
  return zones.includes(current) ? zones : [current, ...zones];
}

function TimeZoneForm({ app, onChange }: { app: AppSummary; onChange: () => void }) {
  const [zone, setZone] = useState(app.timeZone);
  const toast = useToast();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api(`/apps/${app.id}`, { method: 'PATCH', body: json({ timeZone: zone }) });
      toast('Time zone saved');
      onChange();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save', 'error');
    }
  };
  return (
    <form className="card stack" onSubmit={save}>
      <h2>Time zone</h2>
      <p className="muted small" style={{ margin: 0 }}>
        Daily, weekly and monthly leaderboards start at midnight in this zone, and so does the daily challenge.
      </p>
      <div className="row wrap">
        <label className="grow">
          Zone
          <select value={zone} onChange={(e) => setZone(e.target.value)}>
            {timeZoneList(app.timeZone).map((z) => (
              <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>
            ))}
          </select>
        </label>
        <button className="primary" disabled={zone === app.timeZone}>Save time zone</button>
      </div>
    </form>
  );
}

function ChallengeLinkForm({ app, onChange }: { app: AppSummary; onChange: () => void }) {
  const [address, setAddress] = useState(app.challengeUrl ?? '');
  const toast = useToast();
  const saved = app.challengeUrl ?? '';
  const save = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api(`/apps/${app.id}`, { method: 'PATCH', body: json({ challengeUrl: address.trim() || null }) });
      toast(address.trim() ? 'Challenge link address saved' : 'Challenge links turned off');
      onChange();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save', 'error');
    }
  };
  return (
    <form className="card stack" onSubmit={save}>
      <h2>Challenge a friend links</h2>
      <p className="muted small" style={{ margin: 0 }}>
        Where a shared challenge opens in your app. Players share a short link that shows a preview card, then opens this
        address with the challenge id in place of <code>{'{challengeId}'}</code> (or added as <code>?challenge=</code>). Start
        a session with that <code>challengeId</code> there. Leave it empty to turn the links off.
      </p>
      <div className="row wrap">
        <label className="grow">
          Address
          <input
            type="url"
            value={address}
            maxLength={2048}
            placeholder="https://myapp.ng/play?challenge={challengeId}"
            onChange={(e) => setAddress(e.target.value)}
          />
        </label>
        <button className="primary" disabled={address.trim() === saved}>Save address</button>
      </div>
    </form>
  );
}

function CasualScoresForm({ app, onChange }: { app: AppSummary; onChange: () => void }) {
  const [on, setOn] = useState(app.casualBoards);
  const toast = useToast();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api(`/apps/${app.id}`, { method: 'PATCH', body: json({ casualBoards: on }) });
      toast(on ? 'Casual scores now show on leaderboards' : 'Casual scores are off leaderboards');
      onChange();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save', 'error');
    }
  };
  return (
    <form className="card stack" onSubmit={save}>
      <h2>Casual scores</h2>
      <p className="muted small" style={{ margin: 0 }}>
        In some games, such as Hangman, Naija Whot and Solitaire, a solo game keeps hidden information (the word, the other hands, the
        next cards) on the player's phone. We replay every move, so nobody can make up a score, but someone with a modified app
        could read what is hidden and play perfectly. That is why these scores stay off leaderboards unless you turn this on.
      </p>
      <p className="muted small" style={{ margin: 0 }}>
        Boards for these games are marked as casual. Fine for fun; avoid paying prizes on them. Scores already earned appear
        too, and come off again if you turn this off. Practice, challenge, test and flagged games never count. For these games,
        practice games played before this setting existed can't be told apart, so those appear as well.
      </p>
      <Switch label="Show casual scores on leaderboards" checked={on} onChange={setOn} />
      <div className="form-foot">
        <button className="primary" disabled={on === app.casualBoards}>Save</button>
      </div>
    </form>
  );
}

function SettingsTab({ app, onChange }: { app: AppSummary; onChange: () => void }) {
  const [name, setName] = useState(app.name);
  const [confirm, setConfirm] = useState('');
  const toast = useToast();
  const rename = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api(`/apps/${app.id}`, { method: 'PATCH', body: json({ name }) });
      toast('App renamed');
      onChange();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not rename', 'error');
    }
  };
  const remove = async () => {
    await api(`/apps/${app.id}`, { method: 'DELETE' });
    toast('App deleted');
    navigate('/');
  };
  if (app.role !== 'owner') return <p className="muted">Only the app owner can change these settings.</p>;
  return (
    <div className="stack-lg">
      <form className="card stack" onSubmit={rename}>
        <h2>App details</h2>
        <div className="row wrap">
          <label className="grow">
            App name
            <input value={name} minLength={2} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="primary" disabled={name.trim() === app.name || name.trim().length < 2}>Rename</button>
        </div>
        <div className="row small muted">
          App ID <code>{app.id}</code> <CopyButton text={app.id} />
        </div>
      </form>
      <TimeZoneForm app={app} onChange={onChange} />
      <ChallengeLinkForm app={app} onChange={onChange} />
      <CasualScoresForm app={app} onChange={onChange} />
      <div className="card danger-zone stack">
        <h2>Delete this app</h2>
        <p style={{ margin: 0 }}>This revokes every key and deletes its sessions, results and leaderboards. It cannot be undone.</p>
        <label>
          Type <strong>{app.name}</strong> to confirm
          <input value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
        <div>
          <button className="danger" disabled={confirm !== app.name} onClick={remove}>
            <Icon name="trash" size={16} /> Delete app
          </button>
        </div>
      </div>
    </div>
  );
}
