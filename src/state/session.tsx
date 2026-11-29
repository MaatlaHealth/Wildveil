import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BUILT_IN_THRESHOLDS, isFirebaseConfigured, type Role, type ThresholdConfig } from '../firebase/env';

/**
 * The Firebase SDK is loaded on demand so that the landing page renders
 * without waiting for it. Nothing here imports the SDK statically.
 */
const loadServices = () => import('../firebase/services');

interface SessionUser {
  uid: string;
  isAnonymous: boolean;
  displayName: string | null;
  role: Role;
}

interface Session {
  configured: boolean;
  user: SessionUser | null;
  loading: boolean;
  error: string | null;
  thresholds: ThresholdConfig;
  signInAnonymous: () => Promise<SessionUser | null>;
  signInGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const Ctx = createContext<Session | null>(null);

const safeMessage = (e: unknown) => {
  const code = (e as { code?: string })?.code;
  return code ? `Firebase reported: ${code}` : 'The request could not be completed.';
};

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(isFirebaseConfigured);
  const [error, setError] = useState<string | null>(null);
  const [thresholds, setThresholds] = useState<ThresholdConfig>(BUILT_IN_THRESHOLDS);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;

    loadServices()
      .then((svc) => {
        if (!active) return;
        void svc.loadThresholdConfig().then((t) => active && setThresholds(t));
        unsubscribe = svc.watchAuth((fbUser) => {
          if (!active) return;
          if (!fbUser) {
            setUser(null);
            setLoading(false);
            return;
          }
          const base = { uid: fbUser.uid, isAnonymous: fbUser.isAnonymous, displayName: fbUser.displayName };
          svc
            .ensureProfile(fbUser.uid)
            .then((role) => {
              if (!active) return;
              setUser({ ...base, role });
              setError(null);
            })
            .catch((e) => {
              if (!active) return;
              setUser({ ...base, role: 'contributor' });
              setError(safeMessage(e));
            })
            .finally(() => active && setLoading(false));
        });
      })
      .catch(() => {
        if (!active) return;
        setError('Firebase could not be loaded. Check your connection and reload.');
        setLoading(false);
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const signInAnonymous = useCallback(async () => {
    if (!isFirebaseConfigured) return null;
    try {
      const svc = await loadServices();
      const fbUser = await svc.signInAsContributor();
      const role = await svc.ensureProfile(fbUser.uid).catch(() => 'contributor' as Role);
      const next = { uid: fbUser.uid, isAnonymous: fbUser.isAnonymous, displayName: fbUser.displayName, role };
      setUser(next);
      setError(null);
      return next;
    } catch (e) {
      setError(safeMessage(e));
      return null;
    }
  }, []);

  const signInGoogle = useCallback(async () => {
    try {
      await (await loadServices()).signInWithGoogle();
      setError(null);
    } catch (e) {
      setError(safeMessage(e));
    }
  }, []);

  const signOutUser = useCallback(async () => {
    try {
      await (await loadServices()).signOut();
    } catch (e) {
      setError(safeMessage(e));
    }
  }, []);

  const value = useMemo<Session>(
    () => ({ configured: isFirebaseConfigured, user, loading, error, thresholds, signInAnonymous, signInGoogle, signOutUser }),
    [user, loading, error, thresholds, signInAnonymous, signInGoogle, signOutUser],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession must be used inside SessionProvider');
  return v;
}
