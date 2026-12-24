import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, AppSummary, json, PendingInvite, TeamMember } from '../api';
import { navigate } from '../router';
import { EmptyState, Icon, Skeleton, useToast } from '../ui';

const when = (iso: string) => new Date(iso).toLocaleDateString();

/** Who can manage the app: members, pending invites, and a form to invite someone by email. */
export function TeamTab({ app, myEmail }: { app: AppSummary; myEmail: string }) {
  const [team, setTeam] = useState<{ members: TeamMember[]; invites: PendingInvite[] } | null>(null);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const reload = useCallback(() => api<{ members: TeamMember[]; invites: PendingInvite[] }>(`/apps/${app.id}/team`).then(setTeam), [app.id]);
  useEffect(() => {
    reload().catch(() => setTeam({ members: [], invites: [] }));
  }, [reload]);

  const invite = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/apps/${app.id}/invites`, { method: 'POST', body: json({ email: email.trim() }) });
      toast(`Invite sent to ${email.trim()}`);
      setEmail('');
      await reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not send the invite', 'error');
    } finally {
      setBusy(false);
    }
  };
  const act = async (path: string, done: string, left = false) => {
    try {
      await api(path, { method: 'DELETE' });
      toast(done);
      if (left) return navigate('/', { replace: true });
      await reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Something went wrong', 'error');
    }
  };

  if (!team) return <Skeleton lines={5} />;
  return (
    <div className="stack-lg">
      <form className="card stack" onSubmit={invite}>
        <h2>Invite a teammate</h2>
        <p className="muted small" style={{ margin: 0 }}>
          They get an email with a link that works for 7 days. Teammates join as admins: they can manage keys, games, the webhook and settings, but only the owner can delete the app.
        </p>
        <div className="row wrap">
          <label className="grow">
            Email
            <input type="email" required value={email} maxLength={320} onChange={(e) => setEmail(e.target.value)} placeholder="teammate@example.com" />
          </label>
          <button className="primary" disabled={busy || !email.includes('@')}>
            <Icon name="plus" size={16} /> Send invite
          </button>
        </div>
      </form>

      <div className="table-wrap cards">
        <table>
          <thead>
            <tr><th>Member</th><th>Role</th><th>Joined</th><th aria-label="Actions" /></tr>
          </thead>
          <tbody>
            {team.members.map((m) => (
              <tr key={m.userId}>
                <td data-label="Member"><span>{m.email}{m.email === myEmail ? <span className="muted"> (you)</span> : null}</span></td>
                <td data-label="Role"><span className={`badge ${m.role === 'owner' ? 'ok' : ''}`}>{m.role}</span></td>
                <td data-label="Joined">{when(m.joinedAt)}</td>
                <td>
                  {m.role !== 'owner' && (app.role === 'owner' || m.email === myEmail) && (
                    <button className="ghost small" onClick={() => act(`/apps/${app.id}/members/${m.userId}`, m.email === myEmail ? 'You left the app' : `${m.email} removed`, m.email === myEmail)}>
                      {m.email === myEmail ? 'Leave' : 'Remove'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="stack">
        <h2>Pending invites</h2>
        {team.invites.length === 0 ? (
          <EmptyState icon="team" title="No pending invites" />
        ) : (
          <div className="table-wrap cards">
            <table>
              <thead>
                <tr><th>Email</th><th>Invited by</th><th>Expires</th><th aria-label="Actions" /></tr>
              </thead>
              <tbody>
                {team.invites.map((i) => (
                  <tr key={i.id}>
                    <td data-label="Email">{i.email}</td>
                    <td data-label="Invited by">{i.invitedBy ?? '-'}</td>
                    <td data-label="Expires">{when(i.expiresAt)}</td>
                    <td>
                      <button className="ghost small" onClick={() => act(`/apps/${app.id}/invites/${i.id}`, `Invite to ${i.email} cancelled`)}>Cancel</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
