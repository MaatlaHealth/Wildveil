import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isFirebaseConfigured } from '../firebase/app';
import {
  BUILT_IN_THRESHOLDS,
  ensureProfile,
  loadThresholdConfig,
  signInAsContributor,
  signInWithGoogle,
  signOut,
  watchAuth,
  type Role,
  type ThresholdConfig,
} from '../firebase/services';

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
    void loadThresholdConfig().then(setThresholds);
    return watchAuth((fbUser) => {
      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }
      ensureProfile(fbUser.uid)
        .then((role) => {
          setUser({ uid: fbUser.uid, isAnonymous: fbUser.isAnonymous, displayName: fbUser.displayName, role });
          setError(null);
        })
        .catch((e) => {
          setUser({ uid: fbUser.uid, isAnonymous: fbUser.isAnonymous, displayName: fbUser.displayName, role: 'contributor' });
          setError(safeMessage(e));
        })
        .finally(() => setLoading(false));
    });
  }, []);

  const signInAnonymous = useCallback(async () => {
    if (!isFirebaseConfigured) return null;
    try {
      const fbUser = await signInAsContributor();
      const role = await ensureProfile(fbUser.uid).catch(() => 'contributor' as Role);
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
      await signInWithGoogle();
      setError(null);
    } catch (e) {
      setError(safeMessage(e));
    }
  }, []);

  const signOutUser = useCallback(async () => {
    try {
      await signOut();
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
