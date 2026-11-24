# Architecture

WILDVEIL is a client-only React application. There is no custom backend: the browser talks to Firebase directly, and Firestore security rules are the server-side enforcement point.

```
+--------------------------- Browser (trust boundary) ----------------------------+
|                                                                                 |
|  Photograph, EXIF, exact GPS, exact time, raw notes         (memory only)       |
|        |                                                                        |
|        +--> PATH 1  Firebase AI Logic, ONLY_ON_DEVICE --> built-in browser model |
|        |            (fail-closed guard in front of the SDK)                     |
|        v                                                                        |
|  Privacy Firewall  (src/privacy, deterministic, unit tested)                    |
|   strip metadata, snap to grid cell, reduce date, redact notes, leak checks     |
|        |                                                                        |
|        v  explicit approval                                                     |
|  SharedObservation  (strict schema; no field can hold a coordinate or a file)   |
+--------|------------------------------------------------------------------------+
         |
         +--> Cloud Firestore: observations + submission_audit (rules re-validate)
         +--> PATH 2  PREFER_ON_DEVICE: summarise one sanitised record
         +--> aggregate() + threshold --> PATH 3  ONLY_IN_CLOUD: preliminary briefing
```

## Source layout

| Path | Responsibility |
| --- | --- |
| `src/types.ts` | Domain types and zod schemas. `sharedObservationSchema` is the only shape allowed to leave the device. |
| `src/privacy/metadata.ts` | Byte-level JPEG segment and PNG chunk inspection and stripping. |
| `src/privacy/exif.ts` | Local EXIF reading (exifr). |
| `src/privacy/location.ts` | Grid-cell generalisation, parent cells, region labels. |
| `src/privacy/period.ts` | Date generalisation to ISO week or month. |
| `src/privacy/notes.ts` | Pattern-based redaction of notes. |
| `src/privacy/sensitivity.ts` | Illustrative sensitivity rule table. |
| `src/privacy/firewall.ts` | Builds the payload, the field ledger, the leak checks and the payload hash. |
| `src/privacy/aggregate.ts` | Deterministic aggregation, threshold suppression, statistical flags, the cloud digest. |
| `src/ai/config.ts` | Central model, mode, prompt and schema configuration. |
| `src/ai/protectedImage.ts` | Path 1. |
| `src/ai/hybridText.ts` | Path 2. |
| `src/ai/cloudIntelligence.ts` | Path 3, including grounding of model output. |
| `src/ai/inferenceLog.ts` | Local log of every inference attempt and the SDK-reported source. |
| `src/firebase/app.ts` | App initialisation from environment variables, App Check. |
| `src/firebase/services.ts` | Auth, Firestore reads and writes, Remote Config. |
| `src/data/` | Synthetic dataset, synthetic sample photo, local ledger. |
| `src/state/` | Session (auth, role, thresholds) and record loading hooks. |
| `src/components/`, `src/pages/` | Interface. |

## Design decisions

**The shared type is the security boundary.** Path 2, Path 3, the Firestore writer and the local ledger all accept a `SharedObservation` (or aggregates of them) and re-parse it with a strict schema. A photograph or coordinate cannot be passed to them by mistake because there is nowhere to put it.

**Sanitisation is code, not a prompt.** Nothing in `src/privacy` calls a model. The AI's sensitivity suggestion can only raise the classification produced by the rule table.

**Sensitivity drives precision.**

| Sensitivity | Grid cell | Period |
| --- | --- | --- |
| Standard | 0.25° (about 28 km) | ISO week |
| Elevated | 0.5° (about 55 km) | Month |
| High | 1° (about 111 km) | Month |

All mapping and aggregation uses the 1° parent cell.

**Fail closed for photographs.** In `firebase@13.4` the SDK creates its on-device adapter only when the browser exposes `LanguageModel`; without it, requests go to the cloud whatever the mode. `protectedImage.ts` therefore refuses unless both the browser API and the adapter are present, and afterwards requires `inferenceSource === "on_device"`.

**Numbers are computed, never generated.** `aggregate()` produces every statistic on screen. The cloud model receives only buckets at or above the threshold, is told not to compute, and any signal naming a region or species absent from the input is dropped by `groundSignals()`.

**Local mode instead of fake integration.** With no Firebase configuration, the app says so, stores sanitised records in a local ledger and disables cloud-capable paths. Path 1 still works, using an inert placeholder Firebase app, because `ONLY_ON_DEVICE` makes no network request.

**No map tiles on the firewall screen.** Requesting tiles around an exact point would disclose it to the tile server, so the firewall uses an abstract cell diagram. The intelligence map requests tiles only for the regional overview.

## Roles

- **Contributor** (anonymous or Google): creates sanitised observations; reads only their own.
- **Analyst / admin**: reads all sanitised observations and audit entries. The role is set in the Firestore console; clients can only create a profile with `role: "contributor"` and can never update it.

## Not built

- Server-side aggregation (for example Cloud Functions writing `regional_summaries`). Today aggregation runs in the analyst's browser over sanitised records.
- Photograph sharing of any kind.
- An expert review workflow for signals.
