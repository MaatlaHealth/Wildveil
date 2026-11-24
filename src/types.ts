import { z } from 'zod';

/* ------------------------------------------------------------------ */
/* Shared vocabulary                                                   */
/* ------------------------------------------------------------------ */

export const SENSITIVITY_LEVELS = ['standard', 'elevated', 'high'] as const;
export type Sensitivity = (typeof SENSITIVITY_LEVELS)[number];

export const CATEGORIES = [
  'mammal',
  'bird',
  'reptile',
  'amphibian',
  'fish',
  'invertebrate',
  'plant',
  'other',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CELL_SIZES = [0.25, 0.5, 1] as const;
export type CellSize = (typeof CELL_SIZES)[number];

/** Grid cell id: `<size>:<south-west lat>:<south-west lon>`, always grid aligned. */
export const CELL_ID_PATTERN =
  /^(0\.25|0\.5|1):-?[0-9]{1,2}\.(00|25|50|75):-?[0-9]{1,3}\.(00|25|50|75)$/;

export const PERIOD_PATTERN = /^[0-9]{4}-(W[0-9]{2}|[0-9]{2})$/;

/* ------------------------------------------------------------------ */
/* The sanitised, shareable observation. This is the ONLY shape that   */
/* ever leaves the device. There is deliberately no field that could   */
/* hold a coordinate, a file, a file name or an exact timestamp.       */
/* ------------------------------------------------------------------ */

export const sharedObservationSchema = z
  .object({
    schemaVersion: z.literal(1),
    species: z
      .object({
        commonName: z.string().trim().min(1).max(80),
        scientificName: z.string().trim().max(100).nullable(),
      })
      .strict(),
    category: z.enum(CATEGORIES),
    identification: z
      .object({
        status: z.enum(['confirmed', 'provisional']),
        origin: z.enum(['ai_suggestion_confirmed', 'ai_suggestion_corrected', 'manual']),
        aiConfidence: z.enum(['high', 'medium', 'low', 'not_applicable']),
        inferenceSource: z.enum(['on_device', 'none']),
      })
      .strict(),
    region: z
      .object({
        cellId: z.string().regex(CELL_ID_PATTERN),
        label: z.string().min(1).max(80),
        cellSizeDeg: z.union([z.literal(0.25), z.literal(0.5), z.literal(1)]),
      })
      .strict()
      .nullable(),
    period: z
      .object({
        value: z.string().regex(PERIOD_PATTERN),
        granularity: z.enum(['week', 'month']),
      })
      .strict(),
    sensitivity: z.enum(SENSITIVITY_LEVELS),
    notes: z.string().max(280),
    synthetic: z.boolean(),
  })
  .strict();

export type SharedObservation = z.infer<typeof sharedObservationSchema>;

/* ------------------------------------------------------------------ */
/* AI suggestion returned by protected on-device image analysis.       */
/* ------------------------------------------------------------------ */

export const aiSuggestionSchema = z.object({
  commonName: z.string().trim().min(1).max(80),
  scientificName: z.string().trim().max(100).nullable().optional().default(null),
  confidence: z.enum(['high', 'medium', 'low']),
  uncertaintyNote: z.string().max(400),
  visibleCharacteristics: z.array(z.string().max(160)).max(8),
  category: z.enum(CATEGORIES),
  possibleSensitivity: z.enum(SENSITIVITY_LEVELS),
  explanation: z.string().max(600),
  animalVisible: z.boolean(),
  visibleLocationClues: z.array(z.string().max(160)).max(6),
});
export type AiSuggestion = z.infer<typeof aiSuggestionSchema>;

/* ------------------------------------------------------------------ */
/* Private evidence: never serialised to the network.                  */
/* ------------------------------------------------------------------ */

export interface ExactLocation {
  lat: number;
  lon: number;
  accuracyM: number | null;
  source: 'exif' | 'device' | 'manual';
}

export interface ExifSummary {
  gps: { lat: number; lon: number; altitudeM: number | null } | null;
  capturedAt: string | null;
  make: string | null;
  model: string | null;
  lens: string | null;
  software: string | null;
  serialNumber: string | null;
  ownerName: string | null;
  tagCount: number;
}

export interface MetadataSegment {
  kind: string;
  label: string;
  bytes: number;
  stripped: boolean;
}

export interface PrivateEvidence {
  file: File;
  exif: ExifSummary | null;
  segments: MetadataSegment[];
  location: ExactLocation | null;
  /** Local datetime string, e.g. 2026-11-24T06:42 */
  observedAt: string;
  notes: string;
}

/* ------------------------------------------------------------------ */
/* Firewall output                                                     */
/* ------------------------------------------------------------------ */

export type FieldAction = 'retained' | 'transformed' | 'excluded';

export interface FieldDecision {
  field: string;
  privateValue: string;
  sharedValue: string | null;
  action: FieldAction;
  rule: string;
}

export interface LeakCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface AuditRecord {
  observationId: string;
  payloadSha256: string;
  sharedFields: string[];
  withheldFields: string[];
  transformations: { field: string; rule: string }[];
  leakChecks: { name: string; passed: boolean }[];
  consentVersion: string;
  consentStatement: string;
  destination: 'firestore' | 'local_ledger';
  createdAt: string;
}

export interface StoredObservation extends SharedObservation {
  id: string;
  ownerUid: string;
  createdAt: string;
  origin: 'demo' | 'local' | 'firestore';
  audit?: AuditRecord;
}

/* ------------------------------------------------------------------ */
/* Inference bookkeeping                                               */
/* ------------------------------------------------------------------ */

export type InferencePath = 'protected_image' | 'hybrid_text' | 'cloud_intelligence';

export interface InferenceLogEntry {
  id: string;
  path: InferencePath;
  mode: 'only_on_device' | 'prefer_on_device' | 'only_in_cloud';
  /** Exactly what the SDK reported on result.response.inferenceSource; null if it reported nothing. */
  reportedSource: 'on_device' | 'in_cloud' | null;
  outcome: 'success' | 'failed_closed' | 'error';
  detail: string;
  at: string;
  durationMs: number;
}
