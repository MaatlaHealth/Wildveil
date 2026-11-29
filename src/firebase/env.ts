/**
 * Firebase configuration read from Vite environment variables, plus the small
 * shared types and defaults. This module imports nothing from the Firebase SDK,
 * so the landing page can know whether a project is configured without
 * downloading the SDK.
 */
const env = import.meta.env;

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  storageBucket: (env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined) || undefined,
};

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
export const firebaseProjectId = isFirebaseConfigured ? firebaseConfig.projectId! : null;

export type Role = 'contributor' | 'analyst' | 'admin';

export interface ThresholdConfig {
  /** Default minimum bucket size. */
  defaultThreshold: number;
  /** Lowest value any analyst may select in the interface. */
  floor: number;
  source: 'remote_config' | 'built_in_defaults';
}

export const BUILT_IN_THRESHOLDS: ThresholdConfig = { defaultThreshold: 5, floor: 3, source: 'built_in_defaults' };
