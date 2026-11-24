/**
 * Firebase bootstrap. All configuration comes from Vite environment variables.
 * If they are absent the app runs in clearly-labelled local mode: nothing is
 * sent to Firebase and cloud inference is disabled.
 */
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';

const env = import.meta.env;

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  storageBucket: (env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined) || undefined,
};

export const isFirebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);
export const firebaseProjectId = isFirebaseConfigured ? config.projectId! : null;

export type AppCheckState = 'active' | 'debug' | 'not_configured';
let appCheckState: AppCheckState = 'not_configured';
export const getAppCheckState = () => appCheckState;

let app: FirebaseApp | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured) return null;
  if (app) return app;
  app = initializeApp(config);

  const siteKey = env.VITE_FIREBASE_APPCHECK_SITE_KEY as string | undefined;
  if (siteKey) {
    try {
      if (env.DEV && env.VITE_FIREBASE_APPCHECK_DEBUG === 'true') {
        (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
        appCheckState = 'debug';
      } else {
        appCheckState = 'active';
      }
      initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(siteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } catch {
      appCheckState = 'not_configured';
    }
  }
  return app;
}

/**
 * Local-only app used solely for ONLY_ON_DEVICE inference when no Firebase
 * project is configured. The values below are inert placeholders, not
 * credentials: ONLY_ON_DEVICE never makes a network request, and this app is
 * never used for Auth, Firestore or any cloud inference path.
 */
let localOnlyApp: FirebaseApp | null = null;
export function getLocalOnlyApp(): FirebaseApp {
  if (!localOnlyApp) {
    localOnlyApp = initializeApp(
      { apiKey: 'local-only-not-a-credential', projectId: 'wildveil-local-only', appId: 'local-only' },
      'wildveil-local-only',
    );
  }
  return localOnlyApp;
}
