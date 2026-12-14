import { useState } from 'react';
import { api, AppSummary, json } from '../api';
import { Link, navigate } from '../router';

/** /invite?token=…: accept a team invite after signing in with the invited email. */
export function AcceptInvitePage({ email }: { email: string }) {
  const token = new URLSearchParams(window.location.search).get('token') ?? '';
  const [error, setError] = useState<string | null>(token ? null : 'This invite link is incomplete. Open the link from the email again.');
  const [busy, setBusy] = useState(false);
  const accept = async () => {
    setBusy(true);
    try {
      const app = await api<AppSummary>('/invites/accept', { method: 'POST', body: json({ token }) });
      navigate(`/apps/${app.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not accept the invite');
      setBusy(false);
    }
  };
  return (
    <div className="card stack" style={{ maxWidth: 520 }}>
      <h1>Join a team</h1>
      <p style={{ margin: 0 }}>
        You're signed in as <strong>{email}</strong>. The invite only works for the email address it was sent to.
      </p>
      {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
      <div className="row">
        <button className="primary" disabled={busy || !token} onClick={accept}>Accept the invite</button>
        <Link to="/" className="muted">Not now</Link>
      </div>
    </div>
  );
}
