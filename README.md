# WILDVEIL

**Protect what you discover. Reveal only what conservation needs.**

WILDVEIL is a privacy-preserving wildlife intelligence application built for the #BuildHybridAI 2026 hackathon. A contributor submits a wildlife photograph; the photograph is analysed **on the device**, sensitive metadata is inspected and withheld by deterministic code, and the contributor approves the exact sanitised record before anything is shared. Conservation teams then explore thresholded regional intelligence, never the original photograph or exact location.

WILDVEIL complements existing biodiversity platforms. It does not replace them, does not guarantee species identification and does not eliminate every location-disclosure risk.

## The one workflow it does well

1. **Field Capture** – add a JPEG/PNG, a date, an optional location and notes. EXIF is read locally.
2. **On-device analysis** – Firebase AI Logic `ONLY_ON_DEVICE` proposes a species. It is labelled as a suggestion; the contributor confirms, corrects or marks it uncertain. If the device model is unavailable, analysis **fails closed** and the species can be entered manually.
3. **Privacy Firewall** – a side-by-side comparison of private evidence and the proposed shared observation, with a field-by-field ledger (retained / transformed / excluded) and the reason for each.
4. **Approval** – the exact JSON payload, its SHA-256, outbound leak checks, what stays private, why it is shared, and explicit approve / cancel actions.
5. **Conservation Intelligence** – deterministic aggregation, a configurable privacy threshold, a grid-cell map, charts, rule-based "unusual cluster" flags and an `ONLY_IN_CLOUD` preliminary briefing.
6. **Evidence Explorer** – sanitised records, their audit trail and a hash check that the stored record is the one that was approved.

## Hybrid AI: three separate paths

| Path | Mode | Input | Behaviour | Code |
| --- | --- | --- | --- | --- |
| 1. Protected image analysis | `InferenceMode.ONLY_ON_DEVICE` | Original photograph | Fails closed. Never falls back to cloud. | `src/ai/protectedImage.ts` |
| 2. Hybrid text inference | `InferenceMode.PREFER_ON_DEVICE` | A sanitised record only | On-device if available, otherwise cloud. Actual `inferenceSource` is displayed. | `src/ai/hybridText.ts` |
| 3. Cloud intelligence | `InferenceMode.ONLY_IN_CLOUD` | Threshold-safe aggregates only | Model interprets; code counts. Ungrounded signals are discarded. | `src/ai/cloudIntelligence.ts` |

Model names, modes and JSON schemas live in one file: `src/ai/config.ts`. Every call records what the SDK reported in `result.response.inferenceSource`; the log is shown on the **How it works** page.

**A detail worth knowing.** In `firebase@13.4`, the SDK only creates its on-device adapter when the browser exposes `LanguageModel`. Without the adapter, `generateContent` is routed to the cloud regardless of the requested mode. WILDVEIL therefore checks for the browser API *and* the SDK adapter before a photograph is handed to the SDK, and afterwards requires `inferenceSource === "on_device"`. The check is only ever used to refuse; success is never inferred from it.

## Firebase products used

- **Firebase AI Logic** (JavaScript SDK `firebase/ai`, Gemini Developer API backend) – all three inference paths
- **Firebase Authentication** – anonymous contributors, Google sign-in for analysts
- **Cloud Firestore** – `users`, `observations` (sanitised only), `submission_audit`
- **Firestore Security Rules** – field whitelist, grid-aligned cell ids, immutability, role-based reads (`firestore.rules`)
- **Firebase App Check** – reCAPTCHA Enterprise provider (optional, enabled by env var)
- **Firebase Remote Config** – `privacy_threshold_default`, `privacy_threshold_floor`

Not used, deliberately: **Cloud Storage** (no photographs are uploaded) and any backend holding service-account credentials.

## Status: what works, what needs configuration, what is unverified

**Verified:**

- TypeScript check, 22 unit tests and the production build pass.
- Upload / synthetic sample → EXIF read → firewall → approval → Intelligence and Evidence Explorer, exercised end to end in a browser, in local mode and against a live Firebase project.
- `ONLY_ON_DEVICE` fail-closed behaviour: in a Chromium build whose model reported `unavailable`, the SDK threw, the app stopped, and no network request was made.
- Byte-level metadata stripping (JPEG/PNG), location and date generalisation, notes redaction, leak checks, threshold suppression (unit tests).
- **Anonymous Authentication and Firestore writes** against a live project: the sanitised observation and its audit entry were written in one batch, and the stored document contains no coordinate, timestamp, file name or device identifier.
- **Firestore security rules**, published to a live project and probed from the client. Denied: an extra `lat` field, exact coordinates as a cell id, coordinates in notes, `synthetic: true`, another user's `ownerUid`, updating or deleting an observation, self-promotion to analyst, listing all observations as a contributor, and an audit entry without its observation. Allowed: reading and querying one's own records.
- Remote Config fetch (no parameters published, so built-in values apply) and the App Check debug provider initialising on localhost.
- **Netlify deployment** at https://wildveil.netlify.app: client-side routes load directly, and anonymous sign-in plus a Firestore submission work from the deployed site.
- **App Check with reCAPTCHA Enterprise in production**: the deployed site obtains a token and Firebase AI Logic accepts it.
- **`ONLY_IN_CLOUD` (Path 3), once**: on the deployed site the cloud briefing returned grounded signals from 6,771 bytes of thresholded aggregates, and the SDK reported `inferenceSource: in_cloud`.
- Responsive layouts at 375 px and 1024 px with no horizontal overflow.

**Implemented but NOT yet verified:**

- A *successful* on-device image inference (needs Chrome 139+ desktop with the built-in model downloaded).
- `PREFER_ON_DEVICE` (Path 2) and its cloud fallback. No successful run has been observed.
- **Cloud inference is currently blocked for this project.** After the single successful Path 3 call, every Gemini request has returned HTTP 403, "The Gemini API free tier is not available for this project". Paths 2 and 3 will fail on the deployed site until billing is enabled for the Gemini API on the Firebase project. The app reports this reason to the user.
- Google sign-in and the analyst role (the Google provider is not enabled in the project yet).

**Without configuration** the app runs in clearly labelled *local mode*: submissions are stored only in the browser's local ledger, Paths 2 and 3 are disabled with an explanation, and the demonstration dataset drives the intelligence views.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run build      # typecheck + production build
```

To connect Firebase, copy `.env.example` to `.env.local` and follow [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md).

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_FIREBASE_API_KEY` | yes | Firebase web config |
| `VITE_FIREBASE_AUTH_DOMAIN` | yes | Firebase web config |
| `VITE_FIREBASE_PROJECT_ID` | yes | Firebase web config |
| `VITE_FIREBASE_APP_ID` | yes | Firebase web config |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | no | Firebase web config |
| `VITE_FIREBASE_STORAGE_BUCKET` | no | Unused by the app; accepted for completeness |
| `VITE_FIREBASE_APPCHECK_SITE_KEY` | no | reCAPTCHA Enterprise site key; enables App Check |
| `VITE_FIREBASE_APPCHECK_DEBUG` | no | `true` on localhost to use an App Check debug token |
| `VITE_CLOUD_MODEL` | no | Cloud model override; defaults to the SDK default (`gemini-3.5-flash-lite`) |

Firebase web config values are identifiers rather than secrets, but `.env*` files are git-ignored and no real values are committed.

### On-device model requirements

Chrome 139 or later on desktop, with enough free disk space for the model download. On versions where it is not on by default, enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` and restart. The first analysis triggers the download and shows progress.

## Deploying to Netlify

`netlify.toml` sets the build command (`npm run build`), publish directory (`dist`), SPA redirect and security headers. Add the environment variables above in *Site configuration → Environment variables*, deploy, then add the Netlify domain to *Firebase Authentication → Settings → Authorised domains* and to your reCAPTCHA Enterprise key.

## Demonstration data

`src/data/demoDataset.ts` deterministically generates a synthetic dataset. Every record has `synthetic: true`, is labelled as synthetic wherever it appears, and is never written to Firestore (the rules reject `synthetic: true`). It includes one engineered spike so the unusual-cluster workflow can be shown. Named regions and the sensitivity table are illustrative, not authoritative.

The **synthetic sample photograph** on the capture screen is drawn in the browser and encoded as a real JPEG with real EXIF tags (invented GPS, timestamp, camera, serial), so the firewall can be demonstrated on a file that genuinely contains sensitive metadata.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Privacy and threat model](docs/PRIVACY_AND_THREAT_MODEL.md)
- [Firebase setup](docs/FIREBASE_SETUP.md)
- [Testing guide](docs/TESTING.md)
- [Three-minute demo script](docs/DEMO_SCRIPT.md)

## Known limitations

- AI species suggestions can be wrong and always require human confirmation.
- Generalisation reduces, but does not remove, disclosure risk (a rare species in a small reserve can still be narrowed down).
- Notes redaction is pattern-based and will miss unusual phrasing; contributors review the result and can withhold notes.
- Metadata stripping does not alter pixels. Photographs can reveal a place visually, which is why they are not shared.
- The privacy threshold is suppression, not differential privacy, and is applied in the client. Analysts authorised to read sanitised records see them individually. Server-side aggregation is the natural next step.
- `npm audit` reports advisories in `@grpc/grpc-js`, a transitive dependency of the Firebase SDK's Node build; it is not part of the browser bundle.

## Licence

MIT. See [LICENSE](LICENSE).
