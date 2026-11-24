/**
 * Local ledger: used when Firebase is not configured, so the full workflow can
 * be exercised without pretending anything reached a server. Stores ONLY the
 * sanitised payload and its audit record in this browser's localStorage.
 */
import { useSyncExternalStore } from 'react';
import { sharedObservationSchema, type AuditRecord, type SharedObservation, type StoredObservation } from '../types';

const KEY = 'wildveil.localLedger.v1';
const listeners = new Set<() => void>();

function load(): StoredObservation[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as StoredObservation[]) : [];
  } catch {
    return [];
  }
}

let cache: StoredObservation[] = typeof localStorage === 'undefined' ? [] : load();

function save(next: StoredObservation[]) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* keep in memory */
  }
  listeners.forEach((l) => l());
}

export function addToLocalLedger(
  payload: SharedObservation,
  audit: Omit<AuditRecord, 'observationId' | 'createdAt' | 'destination'>,
): StoredObservation {
  const clean = sharedObservationSchema.parse(payload);
  const id = `local-${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = new Date().toISOString();
  const record: StoredObservation = {
    ...clean,
    id,
    ownerUid: 'this-browser',
    createdAt,
    origin: 'local',
    audit: { ...audit, observationId: id, createdAt, destination: 'local_ledger' },
  };
  save([record, ...cache]);
  return record;
}

/** Remember audit records for Firestore submissions made from this browser, for quick display. */
export function rememberSubmission(record: StoredObservation) {
  save([record, ...cache.filter((r) => r.id !== record.id)]);
}

export function clearLocalLedger() {
  save([]);
}

export function useLocalLedger(): StoredObservation[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => cache,
  );
}
