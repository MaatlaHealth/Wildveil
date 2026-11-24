# Three-minute demo script

Use Chrome 139+ on desktop with the built-in model already downloaded (run one analysis beforehand), and a configured Firebase project. Have one real wildlife JPEG with GPS EXIF ready; the synthetic sample is the fallback.

**0:00 The problem (20 s).** Landing page.

> "A wildlife photo carries more than an animal: GPS, a timestamp to the second, sometimes the scenery. For a rhino, that is a map for a poacher. So people overshare, or stop sharing. WILDVEIL lets them contribute what conservation needs and nothing else."

**0:20 Capture (20 s).** *Submit an observation*, drop the photo.

> "The file never leaves this tab. WILDVEIL has already read the EXIF locally and found embedded GPS."

Point at the notice and the exact coordinates.

**0:40 On-device AI (30 s).** *Analyse on this device.*

> "This is Firebase AI Logic in ONLY_ON_DEVICE mode. The model built into the browser looks at the photo. The badge says Ran ON_DEVICE because the SDK reported it. If the model were unavailable this would stop. We found the SDK would otherwise route to the cloud, so we guard that ourselves. It is a suggestion, so I confirm it."

**1:10 The Privacy Firewall (45 s).** The centrepiece.

> "Left: everything this browser knows. Exact coordinates, serial number, my raw notes. Right: the only thing that would be shared. The point became a one-degree cell, about a hundred kilometres across, because the species is high sensitivity. The date became a month. My note about the gate was redacted. This is ordinary tested code, not a model deciding what is safe."

Scroll the field-by-field ledger.

**1:55 Approve (20 s).**

> "The exact payload, under five hundred bytes, with its hash. Five outbound checks ran on those bytes. What stays private, why it is shared, where it goes. I approve."

Tick the box, approve.

**2:15 Hybrid inference (15 s).** *Run hybrid summary.*

> "Now the data is sanitised, so cloud fallback is acceptable. PREFER_ON_DEVICE: it ran on-device here. In a browser without the model the same call reports IN_CLOUD."

**2:30 Intelligence (25 s).** *Explore conservation intelligence.*

> "Clearly labelled synthetic data plus the record I just shared. Every number is computed in code. Drag the privacy threshold and small buckets are withheld. Then ONLY_IN_CLOUD: the model sees only those thresholded aggregates and proposes preliminary signals for expert review, each with ordinary explanations."

**2:55 Audit (5 s).** Evidence Explorer, open the record.

> "And I can verify it: the stored record matches the hash I approved. Protect what you discover. Reveal only what conservation needs."

## If something is unavailable on the day

- **No on-device model:** show the fail-closed message and the empty Network tab. That is the privacy guarantee working; enter the species manually and continue.
- **No Firebase:** the app runs in local mode. Paths 2 and 3 show why they are disabled. Do not describe them as demonstrated.
