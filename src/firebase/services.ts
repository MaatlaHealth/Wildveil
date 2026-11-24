/**
 * Firebase Authentication, Cloud Firestore and Remote Config access.
 * Only sanitised SharedObservation payloads are ever written.
 */
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { fetchAndActivate, getNumber, getRemoteConfig } from 'firebase/remote-config';
import { sharedObservationSchema, type AuditRecord, type SharedObservation, type StoredObservation } from '../types';
import { getFirebaseApp } from './app';

export type Role = 'contributor' | 'analyst' | 'admin';

function requireApp() {
  const app = getFirebaseApp();
  if (!app) throw new Error('Firebase is not configured');
  return app;
}

/* ------------------------------ Auth ------------------------------ */

export function watchAuth(cb: (user: User | null) => void): () => void {
  const app = getFirebaseApp();
  if (!app) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(getAuth(app), cb);
}

export async function signInAsContributor(): Promise<User> {
  const auth = getAuth(requireApp());
  if (auth.currentUser) return auth.currentUser;
  return (await signInAnonymously(auth)).user;
}

export async function signInWithGoogle(): Promise<User> {
  return (await signInWithPopup(getAuth(requireApp()), new GoogleAuthProvider())).user;
}

export const signOut = () => fbSignOut(getAuth(requireApp()));

/** Ensure users/{uid} exists (role can only ever be created as "contributor") and return the role. */
export async function ensureProfile(uid: string): Promise<Role> {
  const db = getFirestore(requireApp());
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    const role = snap.data().role;
    return role === 'analyst' || role === 'admin' ? role : 'contributor';
  }
  await setDoc(ref, { role: 'contributor', createdAt: serverTimestamp() });
  return 'contributor';
}

/* ---------------------------- Firestore --------------------------- */

const toIso = (v: unknown) => (v instanceof Timestamp ? v.toDate().toISOString() : new Date().toISOString());

/** Write the sanitised observation and its audit record atomically. */
export async function submitToFirestore(
  uid: string,
  payload: SharedObservation,
  audit: Omit<AuditRecord, 'observationId' | 'createdAt' | 'destination'>,
): Promise<{ id: string }> {
  // Re-validate at the boundary: nothing outside the strict schema can be written.
  const clean = sharedObservationSchema.parse(payload);
  const db = getFirestore(requireApp());
  const obsRef = doc(collection(db, 'observations'));
  const auditRef = doc(db, 'submission_audit', obsRef.id);
  const batch = writeBatch(db);
  batch.set(obsRef, { ...clean, ownerUid: uid, createdAt: serverTimestamp() });
  batch.set(auditRef, {
    ownerUid: uid,
    observationId: obsRef.id,
    payloadSha256: audit.payloadSha256,
    sharedFields: audit.sharedFields,
    withheldFields: audit.withheldFields,
    transformations: audit.transformations,
    leakChecks: audit.leakChecks,
    consentVersion: audit.consentVersion,
    consentStatement: audit.consentStatement,
    createdAt: serverTimestamp(),
  });
  await batch.commit();
  return { id: obsRef.id };
}

function toStored(id: string, data: Record<string, unknown>): StoredObservation | null {
  const { ownerUid, createdAt, ...rest } = data;
  const parsed = sharedObservationSchema.safeParse(rest);
  if (!parsed.success) return null; // ignore anything that is not a valid sanitised record
  return { ...parsed.data, id, ownerUid: String(ownerUid ?? ''), createdAt: toIso(createdAt), origin: 'firestore' };
}

export async function fetchObservations(uid: string, role: Role): Promise<StoredObservation[]> {
  const db = getFirestore(requireApp());
  const base = collection(db, 'observations');
  const q =
    role === 'analyst' || role === 'admin'
      ? query(base, orderBy('createdAt', 'desc'), limit(2000))
      : query(base, where('ownerUid', '==', uid), limit(500));
  const snap = await getDocs(q);
  return snap.docs.map((d) => toStored(d.id, d.data())).filter((r): r is StoredObservation => r !== null);
}

export async function fetchAudit(observationId: string): Promise<AuditRecord | null> {
  const db = getFirestore(requireApp());
  const snap = await getDoc(doc(db, 'submission_audit', observationId));
  if (!snap.exists()) return null;
  const d = snap.data();
  return {
    observationId,
    payloadSha256: String(d.payloadSha256),
    sharedFields: d.sharedFields ?? [],
    withheldFields: d.withheldFields ?? [],
    transformations: d.transformations ?? [],
    leakChecks: d.leakChecks ?? [],
    consentVersion: String(d.consentVersion),
    consentStatement: String(d.consentStatement),
    destination: 'firestore',
    createdAt: toIso(d.createdAt),
  };
}

/* -------------------------- Remote Config ------------------------- */

export interface ThresholdConfig {
  /** Default minimum bucket size. */
  defaultThreshold: number;
  /** Lowest value any analyst may select in the interface. */
  floor: number;
  source: 'remote_config' | 'built_in_defaults';
}

export const BUILT_IN_THRESHOLDS: ThresholdConfig = { defaultThreshold: 5, floor: 3, source: 'built_in_defaults' };

export async function loadThresholdConfig(): Promise<ThresholdConfig> {
  const app = getFirebaseApp();
  if (!app) return BUILT_IN_THRESHOLDS;
  try {
    const rc = getRemoteConfig(app);
    rc.settings.minimumFetchIntervalMillis = import.meta.env.DEV ? 60_000 : 3_600_000;
    rc.defaultConfig = {
      privacy_threshold_default: BUILT_IN_THRESHOLDS.defaultThreshold,
      privacy_threshold_floor: BUILT_IN_THRESHOLDS.floor,
    };
    const activated = await fetchAndActivate(rc).then(() => true).catch(() => false);
    const floor = Math.max(2, Math.floor(getNumber(rc, 'privacy_threshold_floor')) || BUILT_IN_THRESHOLDS.floor);
    const def = Math.max(floor, Math.floor(getNumber(rc, 'privacy_threshold_default')) || BUILT_IN_THRESHOLDS.defaultThreshold);
    return { defaultThreshold: def, floor, source: activated ? 'remote_config' : 'built_in_defaults' };
  } catch {
    return BUILT_IN_THRESHOLDS;
  }
}
