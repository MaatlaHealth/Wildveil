# Testing guide

## Automated

```bash
npm run typecheck   # TypeScript, strict
npm test            # 22 unit tests (Vitest)
npm run build       # typecheck + production bundle
```

The unit tests (`src/privacy/privacy.test.ts`) cover:

- EXIF is genuinely written to and read from a JPEG, then removed by the stripper while image bytes are preserved
- PNG text and eXIf chunks are removed; non-JPEG/PNG input is rejected
- Grid snapping, cell id format (the same pattern the Firestore rules enforce), parent cells, region labels
- ISO week and month generalisation
- Notes redaction (coordinates, landmarks, distances, times, phone, email) and the length cap
- The firewall payload contains no coordinate, timestamp, file name or device identifier
- Sensitivity can be raised but never lowered below the rule table
- Leak checks fail on tampered payloads; the strict schema rejects extra fields
- Every synthetic record is flagged synthetic and valid
- Every bucket below the threshold is suppressed, and suppressed data is absent from the cloud digest

## Manual: no Firebase project needed

1. `npm run dev`, open `/capture`.
2. Click **Use the synthetic sample with embedded GPS**. Expect the notice "This file contains embedded GPS coordinates" and the coordinates `-24.98765, 31.59214` pre-filled.
3. Continue. Click **Analyse on this device**.
   - Supported Chrome with the model: a progress bar, then an "AI suggestion · needs your confirmation" card with a **Ran ON_DEVICE** badge.
   - Otherwise: "Local analysis is unavailable ... no cloud model was contacted". Open DevTools, Network tab, and confirm there is no request to `googleapis.com`.
4. Enter or confirm a species (try `White rhinoceros`) and open the Privacy Firewall. The left panel shows the exact coordinates and serial number; the right panel shows only `Greater Lowveld · 1° cell` and `Nov 2026`; the notes show a `removed: ...` marker.
5. Go back, change the species to `Impala` and return: the cell becomes 0.25° and the period a week.
6. Approve. In local mode the destination reads "This browser only".
7. DevTools, Application, Local Storage, `wildveil.localLedger.v1`: confirm no `24.98`, `31.59`, `06:42`, file name or serial is present.
8. **Inspect the audit trail**: the Evidence Explorer shows "Stored record matches the hash approved at submission".
9. `/intelligence`: move the threshold slider and watch buckets become "withheld".
10. Repeat steps 1 to 4 and press **Cancel, share nothing**: the page resets with "Nothing was shared".

## Manual: with Firebase configured

After completing [FIREBASE_SETUP.md](FIREBASE_SETUP.md):

| Test | Expected |
| --- | --- |
| Submit an observation | Header shows "Firebase connected"; a document appears in `observations` with no latitude/longitude fields, and one in `submission_audit` with the same id |
| Inspect the observation in the Firestore console | Fields are exactly those in the schema plus `ownerUid`, `createdAt` |
| Receipt screen, **Run hybrid summary** | A summary with **Ran ON_DEVICE** or **Ran IN_CLOUD**; the How it works log records the same |
| Same, in a browser without the built-in model (for example Firefox) | **Ran IN_CLOUD**, with the fallback explained |
| Path 1 in that same browser | Fails closed; no request to `googleapis.com` |
| `/intelligence`, **Generate briefing** | A briefing labelled "Preliminary signals · AI-generated · not verified" with **Ran IN_CLOUD** |
| Network tab during the briefing | Request body contains aggregates only: no record ids, cell ids or notes |
| Sign in with a second account, Evidence Explorer, Live Firestore | Only that account's own records |
| Set that account's `role` to `analyst` in the console | All sanitised records become visible |
| Rules Playground: create an `observations` doc with an extra `lat` field | Denied |
| Rules Playground: `region.cellId` of `1:-24.98765:31.59214` | Denied |
| Rules Playground: update or delete any observation | Denied |

Record the outcomes. Until these are run, the Firebase integration is implemented but unverified.
