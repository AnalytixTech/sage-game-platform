import { FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { ApiError, auth, getUser } from '../api';
import { Link, navigate } from '../router';
import { Avatar, BrandLockup, GameTile, Icon } from '../ui';
import { confirmPasswordError, PasswordField, PasswordRules } from '../ui/password';

const HERO_GAMES = [
  'game_quiz_001',
  'game_ayo_001',
  'game_word_001',
  'game_whot_001',
  'game_memory_001',
  'game_draughts_001',
  'game_sudoku_001',
  'game_morabaraba_001',
  'game_word_search_001',
  'game_fanorona_001',
  'game_tsoro_yematatu_001',
  'game_dara_001',
];

/** Split layout: the product on the left, the form on the right (a short band above the form on phones). */
function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-page">
      <section className="auth-hero">
        <Link to="/docs" className="brand" aria-label="SageGames Developers">
          <BrandLockup />
        </Link>
        <div className="auth-hero-body">
          <div className="auth-tiles" aria-hidden>
            {HERO_GAMES.map((g) => (
              <GameTile key={g} gameId={g} size={64} radius={18} />
            ))}
          </div>
          <h1>Polished games your players will love, in an afternoon.</h1>
          <p>Drop-in React Native and web SDKs, scores the server verifies, live battles and a theme that matches your app.</p>
          <div className="auth-points">
            <div><Icon name="check" size={16} /> Every score replayed and verified on the server</div>
            <div><Icon name="check" size={16} /> 2 to 16 player battles for chats and groups</div>
            <div><Icon name="check" size={16} /> Presets, your brand colour, or your own components</div>
          </div>
        </div>
        <Link to="/docs" className="docs-link">
          Read the documentation <Icon name="chevron" size={15} />
        </Link>
      </section>
      <section className="auth-panel">{children}</section>
    </div>
  );
}

const message = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong');

export type AuthMode = 'signin' | 'signup' | 'forgot';

/** `after` is where to go once signed in, such as back to a team invite link. */
export function AuthPage({ mode: initialMode = 'signin', after = '/', notice: intro }: { mode?: AuthMode; after?: string; notice?: string }) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(intro ?? null);
  const [unverified, setUnverified] = useState(false);

  useEffect(() => setMode(initialMode), [initialMode]);
  // A new form starts with an empty confirmation and no mismatch message.
  useEffect(() => {
    setConfirm('');
    setConfirmTouched(false);
  }, [mode]);

  const mismatch = mode === 'signup' ? confirmPasswordError(password, confirm) : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'signup' && password !== confirm) {
      setConfirmTouched(true); // the browser stops this first; this guards a form sent without its checks
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    setUnverified(false);
    try {
      if (mode === 'signin') {
        await auth.signIn(email, password);
        navigate(after, { replace: true });
      } else if (mode === 'signup') {
        await auth.signUp(email, password);
        setNotice(`We sent a confirmation link to ${email}. Open it to activate your account.`);
        setMode('signin');
      } else {
        await auth.forgotPassword(email);
        setNotice(`If ${email} has an account, a password reset link is on its way.`);
        setMode('signin');
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'email_not_verified') setUnverified(true);
      if (err instanceof ApiError && err.code === 'password_setup_required') setNotice(err.message);
      else setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setBusy(true);
    try {
      setNotice(await auth.resendVerification(email));
      setError(null);
      setUnverified(false);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const titles: Record<AuthMode, string> = {
    signin: 'Sign in',
    signup: 'Create your developer account',
    forgot: 'Reset your password',
  };

  return (
    <AuthLayout>
      <div className="auth">
        <h1>{titles[mode]}</h1>
        <p className="muted">
          {mode === 'signup'
            ? 'Register your app, pick its games and generate API keys for your backend.'
            : mode === 'forgot'
              ? 'Enter your account email and we will send you a reset link.'
              : 'Manage your SageGames apps and API keys.'}
        </p>

        {notice && <p className="notice">{notice}</p>}
        {error && <p className="error">{error}</p>}
        {unverified && (
          <button className="link" onClick={resend} disabled={busy}>
            Send the confirmation link again
          </button>
        )}

        <form onSubmit={submit} className="stack">
          <label>
            Email
            <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {mode !== 'forgot' && (
            <PasswordField
              label="Password"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              minLength={mode === 'signup' ? 10 : undefined}
              value={password}
              onChange={setPassword}
              hint={mode === 'signup' ? <PasswordRules password={password} /> : undefined}
            />
          )}
          {mode === 'signup' && (
            <PasswordField
              label="Confirm password"
              autoComplete="new-password"
              value={confirm}
              onChange={setConfirm}
              error={mismatch}
              showError={confirmTouched}
              success={confirm !== '' && !mismatch ? 'Passwords match' : null}
              onBlur={() => setConfirmTouched(true)}
              onInvalid={() => setConfirmTouched(true)}
            />
          )}
          {mode === 'signin' && (
            <div className="auth-links" style={{ justifyContent: 'flex-end', marginTop: -6 }}>
              <button type="button" className="link" onClick={() => setMode('forgot')}>Forgot password?</button>
            </div>
          )}
          <button className="primary block" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
          </button>
        </form>

        <div className="auth-foot">
          {mode === 'signin' ? (
            <>
              New to SageGames? <button className="link" onClick={() => setMode('signup')}>Create an account</button>
            </>
          ) : mode === 'signup' ? (
            <>
              Already have an account? <button className="link" onClick={() => setMode('signin')}>Back to sign in</button>
            </>
          ) : (
            <button className="link" onClick={() => setMode('signin')}>Back to sign in</button>
          )}
        </div>
      </div>
    </AuthLayout>
  );
}

const tokenFromUrl = () => new URLSearchParams(window.location.search).get('token') ?? '';

/** /portal/verify-email?token=… (sign-up confirmation and email changes): confirms, then signs in. */
export function VerifyEmailPage() {
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; // the link works once: don't send it twice in development's double effects
    started.current = true;
    auth
      .verifyEmail(tokenFromUrl())
      .then(() => navigate('/', { replace: true }))
      .catch((err) => setError(message(err)));
  }, []);
  return (
    <AuthLayout>
      <div className="auth">
        <h1>Confirming your email…</h1>
        {error ? (
          <>
            <p className="error">{error}</p>
            <Link to="/">Back to sign in</Link>
          </>
        ) : (
          <p className="muted">One moment.</p>
        )}
      </div>
    </AuthLayout>
  );
}

/** /portal/reset-password?token=… (forgotten passwords, and first sign-in after moving platforms). */
export function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mismatch = confirmPasswordError(password, confirm);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setConfirmTouched(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await auth.resetPassword(tokenFromUrl(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <div className="auth">
        <h1>Choose a new password</h1>
        <p className="muted">You'll be signed out everywhere else.</p>
        {error && <p className="error">{error}</p>}
        <form onSubmit={submit} className="stack">
          <PasswordField
            label="New password"
            autoComplete="new-password"
            minLength={10}
            value={password}
            onChange={setPassword}
            hint={<PasswordRules password={password} />}
          />
          <PasswordField
            label="Confirm password"
            autoComplete="new-password"
            value={confirm}
            onChange={setConfirm}
            error={mismatch}
            showError={confirmTouched}
            success={confirm !== '' && !mismatch ? 'Passwords match' : null}
            onBlur={() => setConfirmTouched(true)}
            onInvalid={() => setConfirmTouched(true)}
          />
          <button className="primary block" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
        </form>
      </div>
    </AuthLayout>
  );
}

/** /portal/account: change email and password, sign out everywhere, delete the account. */
export function AccountPage() {
  const user = getUser();
  return (
    <div className="stack-lg" style={{ maxWidth: 640 }}>
      <div className="page-head">
        <div>
          <span className="crumb">Account</span>
          <h1>Your account</h1>
        </div>
      </div>
      <section className="card account-card">
        <Avatar name={user?.email ?? '?'} size={48} />
        <div>
          <strong>{user?.email}</strong>
          <span className="muted small">Signed in to SageGames Developers</span>
        </div>
      </section>
      <AccountForm
        title="Change password"
        submitLabel="Change password"
        fields={[
          ['current', 'Current password', 'current-password'],
          ['next', 'New password', 'new-password'],
          ['confirm', 'Confirm password', 'new-password'],
        ]}
        confirm={['next', 'confirm']}
        onSubmit={async (v) => {
          await auth.changePassword(v.current, v.next);
          return 'Password changed. Other sessions were signed out.';
        }}
      />
      <AccountForm
        title="Change email"
        submitLabel="Send confirmation link"
        fields={[
          ['email', 'New email', 'email'],
          ['password', 'Password', 'current-password'],
        ]}
        onSubmit={(v) => auth.changeEmail(v.email, v.password)}
      />
      <section className="card stack">
        <h2>Sessions</h2>
        <p className="muted" style={{ margin: 0 }}>Sign out of the portal on every device and browser.</p>
        <div>
          <button className="ghost" onClick={() => void auth.signOut(true)}>
            <Icon name="logout" size={16} /> Sign out everywhere
          </button>
        </div>
      </section>
      <AccountForm
        title="Delete account"
        submitLabel="Delete my account"
        danger
        fields={[['password', 'Password', 'current-password']]}
        hint="Delete your apps first. This can't be undone."
        onSubmit={async (v) => {
          await auth.deleteAccount(v.password);
          return 'Account deleted.';
        }}
      />
    </div>
  );
}

function AccountForm({
  title,
  fields,
  submitLabel,
  hint,
  danger,
  confirm,
  onSubmit,
}: {
  title: string;
  fields: [name: string, label: string, autoComplete: 'email' | 'current-password' | 'new-password'][];
  submitLabel: string;
  hint?: string;
  danger?: boolean;
  /** [password field, confirmation field]: the form won't send until they match. */
  confirm?: [string, string];
  onSubmit: (values: Record<string, string>) => Promise<string>;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmTouched, setConfirmTouched] = useState(false);
  const value = (name: string) => values[name] ?? '';
  const set = (name: string) => (v: string) => setValues((all) => ({ ...all, [name]: v }));
  const mismatch = confirm ? confirmPasswordError(value(confirm[0]), value(confirm[1])) : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (confirm && value(confirm[0]) !== value(confirm[1])) {
      setConfirmTouched(true);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setNotice(await onSubmit(values));
      setValues({});
      setConfirmTouched(false);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={`card ${danger ? 'danger-zone' : ''}`}>
      <form onSubmit={submit} className="stack">
        <h2>{title}</h2>
        {notice && <p className="notice">{notice}</p>}
        {error && <p className="error">{error}</p>}
        {fields.map(([name, label, autoComplete]) =>
          autoComplete === 'email' ? (
            <label key={name}>
              {label}
              <input type="email" autoComplete="email" required value={value(name)} onChange={(e) => set(name)(e.target.value)} />
            </label>
          ) : confirm && name === confirm[1] ? (
            <PasswordField
              key={name}
              label={label}
              autoComplete="new-password"
              value={value(name)}
              onChange={set(name)}
              error={mismatch}
              showError={confirmTouched}
              success={value(name) !== '' && !mismatch ? 'Passwords match' : null}
              onBlur={() => setConfirmTouched(true)}
              onInvalid={() => setConfirmTouched(true)}
            />
          ) : (
            <PasswordField
              key={name}
              label={label}
              autoComplete={autoComplete}
              minLength={autoComplete === 'new-password' ? 10 : undefined}
              value={value(name)}
              onChange={set(name)}
              hint={autoComplete === 'new-password' ? <PasswordRules password={value(name)} /> : undefined}
            />
          )
        )}
        {hint && <span className="hint">{hint}</span>}
        <div>
          <button className={danger ? 'danger' : 'primary'} disabled={busy}>
            {busy ? 'Please wait…' : submitLabel}
          </button>
        </div>
      </form>
    </section>
  );
}
