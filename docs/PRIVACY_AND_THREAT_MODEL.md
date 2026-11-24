# Privacy and threat model

## What is being protected

1. **Where a sensitive animal was** (exact coordinates, recognisable scenery).
2. **When it was there** (exact timestamps reveal routines).
3. **Who reported it** (device identifiers, file names, contact details in notes).

## Data classification

| Data | Leaves the device? | How it is handled |
| --- | --- | --- |
| Original photograph | Never | Held in memory; analysed by the on-device model only; cleared after submission or cancel |
| EXIF (GPS, time, camera, serial, owner) | Never | Read locally; shown to the contributor; excluded |
| Exact coordinates (EXIF, device, manual) | Never | Snapped to a 0.25°, 0.5° or 1° grid cell; only the cell id and a region label are shared |
| Exact date and time | Never | Reduced to ISO week or month |
| Free-text notes | Only after redaction, and only if the contributor leaves sharing on | Pattern redaction, 280-character cap |
| Species, category, sensitivity, confirmation status | Yes | The purpose of the product |
| Authentication uid | Yes | Stored as `ownerUid` to scope reads |

## Controls

| Control | Where | Verified by |
| --- | --- | --- |
| Strict shared schema with no coordinate, file or timestamp field | `src/types.ts` | Unit tests |
| Same whitelist enforced server-side; grid-aligned cell ids only; notes with precise decimals rejected; records immutable | `firestore.rules` | Published to a live project and probed from the client (ten denied writes, two allowed reads) |
| Outbound leak checks on the serialised payload (schema, coordinates, date/time, identifiers, binary data); submission blocked on failure | `src/privacy/firewall.ts` | Unit tests |
| Explicit consent with the exact payload and its SHA-256 on screen | Approval screen | Manual test |
| Audit record written atomically with the observation; hash re-verified in the Evidence Explorer | `submitToFirestore`, Evidence Explorer | Manual test in local mode |
| On-device-only analysis of photographs, fail closed | `src/ai/protectedImage.ts` | Manual test (model-unavailable case) |
| Minimum-count threshold on every bucket; suppressed buckets never sent to the model | `src/privacy/aggregate.ts` | Unit tests |
| App Check | `src/firebase/app.ts` | Needs configuration |
| No sensitive data in logs: errors show codes only; the inference log stores generic status text | Throughout | Code review |

## Threats and residual risk

| Threat | Mitigation | Residual risk |
| --- | --- | --- |
| Photograph sent to a cloud model through SDK fallback | Explicit adapter guard before the call; post-check of `inferenceSource` | The guard reads a private SDK field (`chromeAdapter`). If a future SDK renames it, the guard refuses and Path 1 stops working. It does not fail open. |
| Coordinates leaking through notes | Redaction rules; leak check rejects any number with three or more decimals; rules reject the same server-side | Place names and unusual phrasing ("by the big baobab") can pass. The contributor reviews and can withhold notes. |
| Location inferred from the generalised record | Coarser cells for more sensitive species | A rare species plus a small protected area inside a cell can still narrow the search. Generalisation reduces risk; it does not remove it. |
| Small counts exposing a single sighting in aggregates | Threshold suppression with a configurable floor | Not differential privacy. Differencing across views or over time is possible. Totals are unsuppressed. |
| A modified client writing coordinates to Firestore | Rules whitelist fields and patterns | A hostile client can still write false but well-formed records. App Check reduces this; expert review is assumed. |
| Analyst misuse | Analysts only ever receive sanitised records | Analysts see individual sanitised records, including provisional ones. |
| Visual location clues in a photograph | Photographs are not shared; the stripped-copy export requires acknowledging a warning; the on-device model lists visible clues when available | If the contributor shares the photo elsewhere, WILDVEIL cannot protect it. |
| Tile server learning a location | No tiles requested on the capture or firewall screens | The intelligence map requests regional tiles from OpenStreetMap. |
| Model inventing conservation findings | Aggregates computed in code; grounding filter; persistent "preliminary, not verified" labelling | A grounded signal can still be a misleading interpretation. It is a prompt for review, not a finding. |
| Contributor re-identification | Anonymous auth; device data excluded | `ownerUid` links a contributor's records to each other. |

## What WILDVEIL does not claim

- That metadata stripping removes all location-identification risk.
- That AI identification is authoritative.
- That the sensitivity table or region names are authoritative.
- That threshold suppression is a formal privacy guarantee.
