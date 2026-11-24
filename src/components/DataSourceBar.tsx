import { Database, FlaskConical, LogOut, UserRound } from 'lucide-react';
import type { DataSource } from '../state/records';
import { useSession } from '../state/session';
import { cx, Notice } from './ui';

export function DataSourceBar({ source, onChange, ownCount }: { source: DataSource; onChange: (s: DataSource) => void; ownCount: number }) {
  const session = useSession();
  const tab = (id: DataSource, label: string, Icon: typeof Database) => (
    <button
      type="button"
      role="tab"
      aria-selected={source === id}
      onClick={() => onChange(id)}
      className={cx(
        'inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors',
        source === id ? 'bg-forest-900 text-ivory-50' : 'text-ink-soft hover:bg-ink/5',
      )}
    >
      <Icon size={15} aria-hidden="true" /> {label}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Data source" className="inline-flex rounded-full border border-ink/15 bg-ivory-50 p-1">
          {tab('demo', 'Demonstration data', FlaskConical)}
          {tab('live', 'Live Firestore', Database)}
        </div>
        {source === 'live' && session.user && (
          <div className="flex items-center gap-3 text-sm">
            <span className="inline-flex items-center gap-2 text-ink-soft">
              <UserRound size={15} aria-hidden="true" />
              {session.user.displayName ?? (session.user.isAnonymous ? 'Anonymous contributor' : 'Signed in')} · <span className="font-semibold capitalize">{session.user.role}</span>
            </span>
            <button type="button" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink-soft hover:text-ink" onClick={() => void session.signOutUser()}>
              <LogOut size={14} aria-hidden="true" /> Sign out
            </button>
          </div>
        )}
      </div>

      {source === 'demo' && (
        <Notice tone="ochre" icon={<FlaskConical size={18} className="text-ochre-600" />} title="Synthetic demonstration data">
          Every record in this dataset is machine-generated to demonstrate the product. It does not describe real wildlife sightings or real conservation findings.
          {ownCount > 0 && ` It is shown together with ${ownCount} sanitised observation${ownCount === 1 ? '' : 's'} submitted from this browser.`}
        </Notice>
      )}

      {source === 'live' && !session.configured && (
        <Notice icon={<Database size={18} />} title="No Firebase project is configured">
          Live data needs the environment variables described in the README. Until then, use the demonstration data. Submissions from this browser are kept in a local ledger and appear there.
        </Notice>
      )}

      {source === 'live' && session.configured && !session.user && !session.loading && (
        <Notice icon={<UserRound size={18} />} title="Sign in to read live records">
          <p>Contributors see their own sanitised records. Analysts, whose role is assigned by an administrator, see all sanitised records.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={() => void session.signInGoogle()}>Sign in with Google</button>
            <button type="button" className="btn btn-ghost" onClick={() => void session.signInAnonymous()}>Continue as anonymous contributor</button>
          </div>
        </Notice>
      )}

      {source === 'live' && session.user && session.user.role === 'contributor' && (
        <Notice icon={<UserRound size={18} />}>
          You are signed in as a contributor, so only your own sanitised records are shown. Regional intelligence across all contributors requires the analyst role.
        </Notice>
      )}
      {session.error && source === 'live' && <p className="text-sm text-clay-700" role="alert">{session.error}</p>}
    </div>
  );
}
