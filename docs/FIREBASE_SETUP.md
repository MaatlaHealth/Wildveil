# Firebase setup

Everything below is done in the [Firebase console](https://console.firebase.google.com) unless a command is shown. Steps 1, 3 (Anonymous only), 4 and the AI Logic enablement in step 2 have been run against a real project; see the README for exactly what was verified.

## 1. Project and web app

1. Create a Firebase project (the no-cost Spark plan is sufficient for the Gemini Developer API).
2. *Project settings → Your apps → Add app → Web*. Copy the config values.
3. `cp .env.example .env.local` and fill in `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MESSAGING_SENDER_ID`.

## 2. Firebase AI Logic

1. *AI Logic → Get started* and choose **Gemini Developer API**. This enables the required APIs and creates the Gemini API key inside the project. Do not put that key in the app; the SDK does not need it. Enabling it also **turns on App Check enforcement for AI Logic**, so cloud and hybrid requests fail until step 5 is done. "AI monitoring" is optional and can be left off.
2. Optional: set `VITE_CLOUD_MODEL` to a specific Gemini model. If empty, the SDK default is used.

## 3. Authentication

1. *Authentication → Sign-in method*: enable **Anonymous** (contributors) and **Google** (analysts).
2. *Authentication → Settings → Authorised domains*: add your Netlify domain. `localhost` is present by default.

## 4. Cloud Firestore

1. *Firestore Database → Create database* in production mode.
2. Deploy the rules from this repository:

   ```bash
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules --project YOUR_PROJECT_ID
   ```

3. No composite indexes are required.

### Data model

| Collection | Document | Fields | Access |
| --- | --- | --- | --- |
| `users` | `{uid}` | `role`, `createdAt` | Owner may read; created by the client only as `contributor`; never updatable by clients |
| `observations` | auto id | The sanitised payload (`schemaVersion`, `species`, `category`, `identification`, `region`, `period`, `sensitivity`, `notes`, `synthetic`) plus `ownerUid`, `createdAt` | Create by signed-in users if it passes validation; read by owner or analyst; immutable |
| `submission_audit` | same id as the observation | `ownerUid`, `observationId`, `payloadSha256`, `sharedFields`, `withheldFields`, `transformations`, `leakChecks`, `consentVersion`, `consentStatement`, `createdAt` | Created in the same batch as the observation; read by owner or analyst; immutable |

There is no field for coordinates, file references or exact timestamps, and the rules reject any document that contains an unlisted field.

### Granting the analyst role

Roles are assigned by an administrator, never by the app. After the person has signed in once with Google, open `users/{their uid}` in the Firestore console and set `role` to `analyst`. (The console bypasses security rules; clients cannot do this.)

## 5. App Check (recommended)

1. *App Check → Apps →* register the web app with **reCAPTCHA Enterprise** and add your domains to the key.
2. Put the site key in `VITE_FIREBASE_APPCHECK_SITE_KEY`.
3. For localhost: set `VITE_FIREBASE_APPCHECK_DEBUG=true` (no site key is needed in this mode), run the app, copy the debug token printed in the browser console and register it under *App Check → Apps → Manage debug tokens*. Do not add `localhost` to the reCAPTCHA key.
4. Once requests show as verified, enforce App Check for **Firebase AI Logic** and **Cloud Firestore**.

## 6. Remote Config (optional)

Create two number parameters and publish:

| Parameter | Suggested value | Meaning |
| --- | --- | --- |
| `privacy_threshold_default` | `5` | Minimum bucket size used by default |
| `privacy_threshold_floor` | `3` | Lowest value the interface allows |

If Remote Config is unreachable, the same values are used as built-in defaults and the interface says so.

## 7. Verify

Follow the "With Firebase configured" section of [TESTING.md](TESTING.md).
