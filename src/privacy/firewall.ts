/**
 * The Privacy Firewall.
 *
 * Takes private evidence plus the human-reviewed identification and produces
 * (1) the exact sanitised payload, (2) a field-by-field ledger of what was
 * retained, transformed or excluded, and (3) outbound leak checks that must
 * all pass before the payload may be submitted.
 *
 * Everything here is deterministic application code.
 */
import {
  sharedObservationSchema,
  type Category,
  type FieldDecision,
  type LeakCheck,
  type PrivateEvidence,
  type Sensitivity,
  type SharedObservation,
} from '../types';
import { cellEdgeKm, generaliseLocation, isValidCoordinate, type GridCell } from './location';
import { sanitiseNotes, type SanitisedNotes } from './notes';
import { formatPeriod, generalisePeriod } from './period';
import { classifySensitivity, maxSensitivity, SENSITIVITY_LABEL } from './sensitivity';

export interface FirewallInput {
  evidence: PrivateEvidence;
  species: { commonName: string; scientificName: string | null };
  category: Category;
  status: 'confirmed' | 'provisional';
  origin: SharedObservation['identification']['origin'];
  aiConfidence: SharedObservation['identification']['aiConfidence'];
  inferenceSource: SharedObservation['identification']['inferenceSource'];
  aiSensitivity: Sensitivity | null;
  userSensitivity: Sensitivity | null;
  includeNotes: boolean;
}

export interface FirewallResult {
  payload: SharedObservation;
  decisions: FieldDecision[];
  leakChecks: LeakCheck[];
  allChecksPassed: boolean;
  sensitivity: { level: Sensitivity; tableLevel: Sensitivity; reason: string };
  notes: SanitisedNotes;
  cell: GridCell | null;
}

export const CONSENT_VERSION = '2026-11-v1';
export const CONSENT_STATEMENT =
  'I approve sharing exactly the sanitised observation shown above with WILDVEIL conservation intelligence. ' +
  'I understand my original photograph, exact location, exact time and device metadata are not included.';

const fmtCoord = (lat: number, lon: number) => `${lat.toFixed(5)}, ${lon.toFixed(5)}`;

export function runFirewall(input: FirewallInput): FirewallResult {
  const { evidence } = input;
  const commonName = input.species.commonName.trim();
  const scientificName = input.species.scientificName?.trim() || null;

  const table = classifySensitivity(commonName, scientificName);
  const level = maxSensitivity(table.level, input.aiSensitivity ?? 'standard', input.userSensitivity ?? 'standard');
  const reason =
    level === table.level
      ? table.reason
      : input.userSensitivity === level
        ? 'Raised by the contributor.'
        : 'Raised by the on-device AI suggestion (precautionary).';

  const loc = evidence.location && isValidCoordinate(evidence.location.lat, evidence.location.lon) ? evidence.location : null;
  const region = loc ? generaliseLocation(loc.lat, loc.lon, level) : null;
  const period = generalisePeriod(evidence.observedAt, level);
  const notes = sanitiseNotes(input.includeNotes ? evidence.notes : '');

  const payload: SharedObservation = sharedObservationSchema.parse({
    schemaVersion: 1,
    species: { commonName, scientificName },
    category: input.category,
    identification: {
      status: input.status,
      origin: input.origin,
      aiConfidence: input.aiConfidence,
      inferenceSource: input.inferenceSource,
    },
    region: region ? { cellId: region.cellId, label: region.label, cellSizeDeg: region.cellSizeDeg } : null,
    period,
    sensitivity: level,
    notes: notes.text,
    synthetic: false,
  });

  /* ------------------------- field ledger ------------------------- */
  const decisions: FieldDecision[] = [];
  const exif = evidence.exif;
  const strippable = evidence.segments.filter((s) => s.stripped);
  const strippedBytes = strippable.reduce((n, s) => n + s.bytes, 0);

  decisions.push({
    field: 'Original photograph',
    privateValue: `${evidence.file.name} · ${(evidence.file.size / 1024).toFixed(0)} KB`,
    sharedValue: null,
    action: 'excluded',
    rule: 'Photographs are never uploaded. The image is analysed in this browser and stays on this device.',
  });
  decisions.push({
    field: 'Species',
    privateValue: commonName + (scientificName ? ` (${scientificName})` : ''),
    sharedValue: commonName + (scientificName ? ` (${scientificName})` : ''),
    action: 'retained',
    rule:
      input.status === 'confirmed'
        ? 'Shared as confirmed by you. Needed to count species by region.'
        : 'Shared as provisional. Flagged as uncertain so analysts weigh it accordingly.',
  });
  if (loc && region) {
    // Derived from the cell centre, not the exact point, so this text is safe to keep in the audit record.
    const km = cellEdgeKm(region.cellSizeDeg, region.cell.south + region.cellSizeDeg / 2);
    decisions.push({
      field: 'Location',
      privateValue: `${fmtCoord(loc.lat, loc.lon)} (${loc.source === 'exif' ? 'photo GPS' : loc.source === 'device' ? 'device location' : 'entered manually'})`,
      sharedValue: `${region.label} · ${region.cellSizeDeg}° cell`,
      action: 'transformed',
      rule: `Snapped to a ${region.cellSizeDeg}° grid cell (about ${km.ns} × ${km.ew} km) because sensitivity is ${SENSITIVITY_LABEL[level].toLowerCase()}. The exact point cannot be recovered from the cell.`,
    });
  } else {
    decisions.push({
      field: 'Location',
      privateValue: 'Not provided',
      sharedValue: null,
      action: 'excluded',
      rule: 'No location was provided, so the observation is shared without a region.',
    });
  }
  decisions.push({
    field: 'Date and time',
    privateValue: evidence.observedAt.replace('T', ' '),
    sharedValue: formatPeriod(period.value),
    action: 'transformed',
    rule: `Reduced to the ${period.granularity}. Time of day and exact date are dropped.`,
  });
  if (exif) {
    const device = [exif.make, exif.model].filter(Boolean).join(' ');
    if (exif.gps)
      decisions.push({
        field: 'EXIF GPS position',
        privateValue: fmtCoord(exif.gps.lat, exif.gps.lon) + (exif.gps.altitudeM !== null ? ` · ${Math.round(exif.gps.altitudeM)} m` : ''),
        sharedValue: null,
        action: 'excluded',
        rule: 'Embedded GPS tags are read locally only to propose a region, then withheld.',
      });
    if (exif.capturedAt)
      decisions.push({
        field: 'EXIF capture timestamp',
        privateValue: exif.capturedAt.replace('T', ' '),
        sharedValue: null,
        action: 'excluded',
        rule: 'Exact capture time is withheld.',
      });
    if (device || exif.lens || exif.software)
      decisions.push({
        field: 'Camera and software',
        privateValue: [device, exif.lens, exif.software].filter(Boolean).join(' · '),
        sharedValue: null,
        action: 'excluded',
        rule: 'Device details can identify the contributor and are not needed.',
      });
    if (exif.serialNumber || exif.ownerName)
      decisions.push({
        field: 'Device serial / owner',
        privateValue: [exif.serialNumber, exif.ownerName].filter(Boolean).join(' · '),
        sharedValue: null,
        action: 'excluded',
        rule: 'Unique identifiers are withheld.',
      });
  }
  if (strippable.length > 0) {
    decisions.push({
      field: 'Embedded metadata blocks',
      privateValue: `${strippable.length} block${strippable.length === 1 ? '' : 's'} · ${strippedBytes.toLocaleString()} bytes`,
      sharedValue: null,
      action: 'excluded',
      rule: 'Not shared. A metadata-stripped copy can be exported locally if you choose to share the image elsewhere.',
    });
  }
  if (evidence.notes.trim()) {
    const redacted = notes.redactions.reduce((n, r) => n + r.count, 0);
    decisions.push({
      field: 'Field notes',
      privateValue: evidence.notes.trim(),
      sharedValue: input.includeNotes && notes.text ? notes.text : null,
      action: !input.includeNotes || !notes.text ? 'excluded' : redacted > 0 || notes.truncated ? 'transformed' : 'retained',
      rule: !input.includeNotes
        ? 'You chose not to share notes.'
        : redacted > 0
          ? `Redacted ${redacted} item${redacted === 1 ? '' : 's'}: ${notes.redactions.map((r) => r.kind).join(', ')}.`
          : 'No location, contact or time details were detected by the redaction rules.',
    });
  }
  decisions.push({
    field: 'Sensitivity',
    privateValue: `Table: ${SENSITIVITY_LABEL[table.level]}${input.aiSensitivity ? ` · AI: ${SENSITIVITY_LABEL[input.aiSensitivity]}` : ''}`,
    sharedValue: SENSITIVITY_LABEL[level],
    action: 'retained',
    rule: `${reason} The highest of table, AI and contributor values is used.`,
  });

  /* ------------------------- leak checks -------------------------- */
  const leakChecks = runLeakChecks(payload, evidence);

  return {
    payload,
    decisions,
    leakChecks,
    allChecksPassed: leakChecks.every((c) => c.passed),
    sensitivity: { level, tableLevel: table.level, reason },
    notes,
    cell: region?.cell ?? null,
  };
}

/** Final outbound gate, run on the serialised payload itself. */
export function runLeakChecks(payload: unknown, evidence: PrivateEvidence): LeakCheck[] {
  const json = JSON.stringify(payload);
  const lower = json.toLowerCase();
  const checks: LeakCheck[] = [];

  const schema = sharedObservationSchema.safeParse(payload);
  checks.push({
    name: 'Payload matches the strict shared schema',
    passed: schema.success,
    detail: schema.success ? 'Only the approved fields are present.' : 'Unexpected or invalid fields were found.',
  });

  const exact: number[] = [];
  if (evidence.location) exact.push(evidence.location.lat, evidence.location.lon);
  if (evidence.exif?.gps) exact.push(evidence.exif.gps.lat, evidence.exif.gps.lon);
  const coordLeak =
    /-?\d+\.\d{3,}/.test(json) ||
    exact.some((v) => [3, 4, 5, 6].some((d) => json.includes(Math.abs(v).toFixed(d))));
  checks.push({
    name: 'No exact coordinates',
    passed: !coordLeak,
    detail: coordLeak ? 'A precise coordinate was found in the payload.' : 'No number with more than two decimal places is present.',
  });

  const datePart = evidence.observedAt.slice(0, 10);
  const timePart = evidence.observedAt.slice(11, 16);
  const exifDate = evidence.exif?.capturedAt?.slice(0, 10);
  const timeLeak =
    json.includes(datePart) || (!!exifDate && json.includes(exifDate)) || (timePart.length === 5 && json.includes(timePart));
  checks.push({
    name: 'No exact date or time',
    passed: !timeLeak,
    detail: timeLeak ? 'An exact date or time was found in the payload.' : 'Only the generalised period is present.',
  });

  const baseName = evidence.file.name.replace(/\.[^.]+$/, '').toLowerCase();
  const identifiers = [
    baseName.length >= 4 ? baseName : null,
    evidence.exif?.serialNumber,
    evidence.exif?.ownerName,
    evidence.exif?.model,
  ]
    .filter((v): v is string => !!v && v.trim().length >= 4)
    .map((v) => v.toLowerCase());
  const idLeak = identifiers.some((v) => lower.includes(v));
  checks.push({
    name: 'No file name or device identifiers',
    passed: !idLeak,
    detail: idLeak ? 'A file name or device identifier was found in the payload.' : 'File name, camera model, serial and owner are absent.',
  });

  const binaryLeak = /data:[a-z]+\//i.test(json) || /[A-Za-z0-9+/]{200,}={0,2}/.test(json) || json.length > 2000;
  checks.push({
    name: 'No image data',
    passed: !binaryLeak,
    detail: binaryLeak ? 'The payload appears to contain encoded binary data.' : `Payload is ${json.length} bytes of text. No image bytes.`,
  });

  return checks;
}

/** Stable JSON with sorted keys, used for hashing and for display. */
export function canonicalJson(value: unknown, indent?: number): string {
  const sort = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sort);
    if (v && typeof v === 'object') {
      return Object.fromEntries(
        Object.keys(v as object)
          .sort()
          .map((k) => [k, sort((v as Record<string, unknown>)[k])]),
      );
    }
    return v;
  };
  return JSON.stringify(sort(value), null, indent);
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
