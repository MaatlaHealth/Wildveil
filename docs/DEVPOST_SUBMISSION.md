# Devpost submission text (draft)

Copy the sections below into the Devpost form. Lines marked **CHECK** depend on what is working on the day you submit; edit them so they stay true.

**Platform:** Web (Chrome)
**Live URL:** https://wildveil.netlify.app
**Repository:** https://github.com/MaatlaHealth/Wildveil
**Licence:** MIT

---

## Tagline

Protect what you discover. Reveal only what conservation needs.

## Inspiration

A wildlife photo carries more than an animal. It carries GPS coordinates, a timestamp to the second, and sometimes scenery that someone could recognise. For species targeted by poaching, that detail is a liability, so people either overshare or stop sharing at all. Hybrid AI offers a way out: analyse the sensitive evidence where it already is, on the device, and send only what conservation needs.

## What it does

WILDVEIL is a privacy-preserving wildlife intelligence app for the web.

1. **Field Capture.** A contributor adds a JPEG or PNG. EXIF metadata is read locally.
2. **On-device identification.** The model built into Chrome proposes a species. It is labelled as a suggestion; the contributor confirms, corrects or marks it uncertain.
3. **The Privacy Firewall.** A side-by-side view of private evidence and the proposed shared record. Exact coordinates become a grid cell of 28 to 111 km depending on how sensitive the species is. Exact dates become a week or a month. Notes are redacted. Every field is marked retained, transformed or excluded, with the reason.
4. **Approval.** The contributor sees the exact payload, its hash, and the outbound checks that ran on it, then approves or cancels. Nothing is sent before that.
5. **Conservation Intelligence.** Regional maps and trends computed from approved records, with a configurable privacy threshold that withholds small counts.
6. **Evidence Explorer.** Sanitised records with an audit trail and a check that the stored record matches the hash the contributor approved.

The photograph and exact location never leave the browser. The shared record has no field that could hold them, and Firestore security rules reject any document that tries.

## How we used Firebase AI Logic

Hybrid inference is the architecture, not an add-on. Each request is routed by how sensitive its input is, using the three inference modes of the Firebase AI Logic Web SDK:

| Path | Mode | Input | Why |
| --- | --- | --- | --- |
| Protected image analysis | `InferenceMode.ONLY_ON_DEVICE` | The original photograph | A sensitive photo must never reach the cloud, so there is no fallback. |
| Hybrid record summary | `InferenceMode.PREFER_ON_DEVICE` | An approved, sanitised record | The data is already safe to share, so it runs on-device when the model is there and falls back to the cloud when it is not. |
| Cloud briefing | `InferenceMode.ONLY_IN_CLOUD` | Thresholded regional aggregates | Interpreting many records needs the larger cloud model. |

Details that matter:

- **The interface shows where each request actually ran**, read from `result.response.inferenceSource`, never guessed from browser capabilities. Every call is recorded in an on-page inference log.
- **Structured output** on-device and in the cloud, using JSON schemas (`responseConstraint` on-device, `responseJsonSchema` in the cloud), validated again in the app.
- **Fail-closed photographs.** While building we found that the SDK only creates its on-device adapter when the browser exposes the built-in model; without it a request goes to the cloud whatever mode was requested. WILDVEIL checks for the adapter before handing over a photograph and refuses if it is missing.
- **The model interprets; code counts.** All statistics are computed deterministically. The cloud model receives only buckets above the privacy threshold, and any signal naming a region or species absent from its input is discarded.

Other Firebase products: **App Check** (reCAPTCHA Enterprise in production, debug provider locally), **Authentication** (anonymous contributors), **Cloud Firestore** with security rules that whitelist every field, and **Remote Config** for the privacy threshold.

## How we built it

React, TypeScript, Vite and Tailwind, deployed on Netlify. The privacy code (byte-level JPEG/PNG metadata stripping, grid generalisation, redaction, leak checks, threshold suppression) is deterministic and covered by 22 unit tests. No language model decides what is safe to share. Built with Claude Code.

## Challenges

- Discovering that `ONLY_ON_DEVICE` is not, on its own, a guarantee that data stays local, and adding a guard for it.
- Proving the rules rather than asserting them: we published the Firestore rules to a live project and probed them from the client. An extra latitude field, exact coordinates as a cell id, coordinates in notes, edits, deletes and self-promotion to analyst were all denied.
- **CHECK:** Cloud inference on our project. The cloud briefing ran successfully on the deployed site, after which the Gemini API reported that its no-cost tier was not available for the project. *(If billing is resolved before you submit, delete this bullet. If not, keep it and say plainly that the cloud path is currently unavailable on the hosted demo.)*

## What we are proud of

- A product with one workflow done properly, where the privacy guarantee is enforced in three places: the type that leaves the device, the outbound checks, and the server-side rules.
- Honest labelling throughout: AI suggestions need human confirmation, synthetic demo data is marked as synthetic, and AI-generated regional signals are marked as preliminary and unverified.

## What we learned

Hybrid inference is most useful as a privacy boundary. "On-device when possible" is a performance feature; "on-device only for this input" is a safety property, and the two need different handling.

## What's next

Server-side aggregation so the privacy threshold is enforced beyond the client, an expert review workflow for signals, and an Android build using the same SDK.

## Testing notes for judges

- Use **Chrome 139 or later on desktop**. The first on-device analysis downloads the built-in model and shows progress.
- No photo to hand? On the capture screen choose **"Use the synthetic sample with embedded GPS"**. It is a real JPEG with real EXIF tags, so the firewall has something genuine to withhold.
- The Intelligence page uses a clearly labelled **synthetic** dataset.
- **CHECK:** state here which paths a judge can expect to see working on the hosted demo.
