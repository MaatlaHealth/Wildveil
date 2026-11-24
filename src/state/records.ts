import { useEffect, useMemo, useState } from 'react';
import { buildDemoDataset } from '../data/demoDataset';
import { useLocalLedger } from '../data/localLedger';
import { fetchObservations } from '../firebase/services';
import type { StoredObservation } from '../types';
import { useSession } from './session';

export type DataSource = 'demo' | 'live';

interface RecordsState {
  records: StoredObservation[];
  loading: boolean;
  error: string | null;
  /** Number of records in the set that came from this browser's own submissions. */
  ownCount: number;
}

/**
 * demo: the synthetic dataset plus sanitised submissions made from this browser.
 * live: sanitised records read from Cloud Firestore (all for analysts, own for contributors).
 */
export function useRecords(source: DataSource): RecordsState {
  const session = useSession();
  const ledger = useLocalLedger();
  const demo = useMemo(() => buildDemoDataset(), []);
  const [live, setLive] = useState<{ records: StoredObservation[]; loading: boolean; error: string | null }>({ records: [], loading: false, error: null });

  const uid = session.user?.uid;
  const role = session.user?.role;

  useEffect(() => {
    if (source !== 'live' || !session.configured || !uid || !role) return;
    let active = true;
    setLive((s) => ({ ...s, loading: true, error: null }));
    fetchObservations(uid, role)
      .then((records) => active && setLive({ records, loading: false, error: null }))
      .catch((e) => {
        const code = (e as { code?: string })?.code;
        if (active) setLive({ records: [], loading: false, error: `Could not read observations${code ? ` (${code})` : ''}.` });
      });
    return () => {
      active = false;
    };
  }, [source, session.configured, uid, role, ledger.length]);

  return useMemo(() => {
    if (source === 'demo') return { records: [...ledger, ...demo], loading: false, error: null, ownCount: ledger.length };
    // Attach locally remembered audit records to live rows where available.
    const audits = new Map(ledger.filter((r) => r.audit).map((r) => [r.id, r.audit!]));
    const records = live.records.map((r) => (audits.has(r.id) ? { ...r, audit: audits.get(r.id) } : r));
    return { records, loading: live.loading || session.loading, error: live.error, ownCount: records.filter((r) => r.ownerUid === uid).length };
  }, [source, ledger, demo, live, session.loading, uid]);
}
