import { lazy, ReactNode, Suspense, useEffect, useState } from 'react';
import { api, AppSummary, auth, init, onAuthChange, PortalConfig, PortalUser } from './api';
import { AccountPage, AuthPage, AuthMode, ResetPasswordPage, VerifyEmailPage } from './pages/Auth';
import { AppsPage } from './pages/Apps';
import { AcceptInvitePage } from './pages/Invite';
import { AppDetailPage, SECTIONS } from './pages/AppDetail';
import { Link, navigate, useRoute } from './router';
import { Avatar, BrandLockup, BrandMark, Icon, Skeleton, ToastProvider } from './ui';

const DocsApp = lazy(() => import('./docs/DocsApp'));

type ThemeMode = 'dark' | 'light' | 'system';
type ThemeControl = [ThemeMode, () => void, (mode: ThemeMode) => void];

function useThemeMode(): ThemeControl {
  const [mode, setMode] = useState<ThemeMode>(() => {
    try {
      return (localStorage.getItem('sg-portal-theme') as ThemeMode) || 'dark';
    } catch {
      return 'dark';
    }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = mode;
    try {
      localStorage.setItem('sg-portal-theme', mode);
    } catch {
      /* private mode */
    }
  }, [mode]);
  const next = () => setMode((m) => (m === 'dark' ? 'light' : m === 'light' ? 'system' : 'dark'));
  return [mode, next, setMode];
}

export function App() {
  const [config, setConfig] = useState<PortalConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<PortalUser | null>(null);
  const route = useRoute();
  const themeMode = useThemeMode();

  useEffect(() => {
    const off = onAuthChange(setUser);
    init()
      .then((r) => {
        setUser(r.user);
        setConfig(r.config);
      })
      .catch((e: Error) => setError(e.message));
    return off;
  }, []);

  const inDocs = route[0] === 'docs';

  if (error && !inDocs) return <div className="center"><p className="error">{error}</p></div>;
  // Links from account emails work signed in or out.
  if (route[0] === 'verify-email') return <VerifyEmailPage />;
  if (route[0] === 'reset-password') return <ResetPasswordPage />;
  if (!config && !inDocs) return <div className="center muted">Loading…</div>;

  // The docs are public: readable before signing up.
  if (inDocs) {
    return (
      <ToastProvider>
        <Suspense fallback={<div className="content"><Skeleton lines={6} /></div>}>
          <DocsApp route={route.slice(1)} signedIn={!!user} config={config} themeMode={themeMode} />
        </Suspense>
      </ToastProvider>
    );
  }

  if (!user) {
    if (route[0] === 'invite') {
      return (
        <AuthPage
          after={`/invite${window.location.search}`}
          notice="Sign in with the email address the invite was sent to. New here? Create an account with that address, confirm it, then open the invite link again."
        />
      );
    }
    const mode: AuthMode = route[0] === 'signup' ? 'signup' : route[0] === 'forgot-password' ? 'forgot' : 'signin';
    return <AuthPage mode={mode} />;
  }

  const appId = route[0] === 'apps' ? route[1] : undefined;
  const section = route[2] ?? 'overview';
  const page =
    route[0] === 'account' ? (
      <AccountPage />
    ) : route[0] === 'invite' ? (
      <AcceptInvitePage email={user.email} />
    ) : appId !== undefined ? <AppDetailPage appId={appId} section={section} config={config!} email={user.email} /> : <AppsPage />;

  return (
    <ToastProvider>
      <Shell email={user.email} appId={appId} section={section} onSignOut={() => void auth.signOut()} themeMode={themeMode}>
        {page}
      </Shell>
    </ToastProvider>
  );
}

const THEMES: [ThemeMode, string][] = [
  ['dark', 'Dark'],
  ['light', 'Light'],
  ['system', 'System'],
];

/** Dark, light or the device's own setting, as three buttons. */
function ThemeSwitch({ themeMode: [mode, , setMode] }: { themeMode: ThemeControl }) {
  return (
    <div className="theme-switch" role="group" aria-label="Theme">
      {THEMES.map(([value, label]) => (
        <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Shell({
  email,
  appId,
  section,
  onSignOut,
  themeMode,
  children,
}: {
  email: string;
  appId?: string;
  section: string;
  onSignOut: () => void;
  themeMode: ThemeControl;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [app, setApp] = useState<AppSummary | null>(null);
  useEffect(() => setOpen(false), [appId, section]);
  useEffect(() => {
    if (!appId) return setApp(null);
    api<AppSummary>(`/apps/${appId}`).then(setApp).catch(() => setApp(null));
  }, [appId]);

  return (
    <div className="layout">
      <div className={`scrim ${open ? 'open' : ''}`} onClick={() => setOpen(false)} />
      <nav className={`sidebar ${open ? 'open' : ''}`} aria-label="Portal">
        <Link to="/" className="brand">
          <BrandLockup />
        </Link>
        <Link to="/" className={`nav-item ${!appId ? 'active' : ''}`}>
          <Icon name="apps" /> Your apps
        </Link>
        {appId && (
          <>
            <Link to="/" className="app-switch" title="Switch app">
              <span className="app-icon">{(app?.name ?? '?').slice(0, 1).toUpperCase()}</span>
              <span className="app-switch-name">
                <strong>{app?.name ?? '…'}</strong>
                <span>{app?.role ?? 'App'}</span>
              </span>
              <Icon name="chevronDown" size={16} />
            </Link>
            {SECTIONS.map(([id, label, icon]) => (
              <Link key={id} to={`/apps/${appId}/${id}`} className={`nav-item ${section === id ? 'active' : ''}`} aria-current={section === id ? 'page' : undefined}>
                <Icon name={icon} /> {label}
              </Link>
            ))}
          </>
        )}
        <div className="sidebar-foot">
          <Link to="/docs" className="nav-item">
            <Icon name="book" /> Documentation
          </Link>
          <ThemeSwitch themeMode={themeMode} />
          <div className="account-row">
            <Avatar name={email} size={30} />
            <Link to="/account" className="account" title="Your account">{email}</Link>
            <button className="icon-button bare" aria-label="Sign out" title="Sign out" onClick={onSignOut}>
              <Icon name="logout" />
            </button>
          </div>
        </div>
      </nav>
      <div className="main">
        <div className="mobilebar">
          <button className="icon-button" aria-label="Menu" onClick={() => setOpen(true)}>
            <Icon name="menu" />
          </button>
          <span className="brand-mark" style={{ width: 24, height: 24 }}><BrandMark /></span>
          <span className="title">{appId ? (app?.name ?? 'SageGames') : 'SageGames'}</span>
          <Link to="/account" aria-label="Your account">
            <Avatar name={email} size={32} />
          </Link>
        </div>
        {appId && (
          <label className="section-picker">
            <span className="sr-only">App section</span>
            <select value={section} onChange={(e) => navigate(`/apps/${appId}/${e.target.value}`)}>
              {SECTIONS.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </label>
        )}
        {appId && (
          <nav className="section-tabs" aria-label="App sections">
            {SECTIONS.map(([id, label, icon]) => (
              <Link key={id} to={`/apps/${appId}/${id}`} className={`section-tab ${section === id ? 'active' : ''}`} aria-current={section === id ? 'page' : undefined}>
                <Icon name={icon} size={15} /> {label}
              </Link>
            ))}
          </nav>
        )}
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
