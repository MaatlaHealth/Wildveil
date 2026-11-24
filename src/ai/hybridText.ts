/**
 * PATH 2 — Genuine hybrid inference (PREFER_ON_DEVICE).
 *
 * Input is restricted BY TYPE to an already-sanitised SharedObservation, which
 * has no field capable of holding a photograph, coordinate or exact time. It
 * is re-validated against the strict schema before the request is built.
 * Cloud fallback is therefore acceptable, and the actual source is reported
 * from result.response.inferenceSource.
 */
import { AIError, getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import { z } from 'zod';
import { getFirebaseApp } from '../firebase/app';
import { formatPeriod } from '../privacy/period';
import { sharedObservationSchema, type SharedObservation } from '../types';
import { AI_CONFIG, DIGEST_SCHEMA } from './config';
import { logInference, normaliseSource } from './inferenceLog';

const DEFAULT_CLOUD_MODEL = 'gemini-3.5-flash-lite';

const digestSchema = z.object({
  summary: z.string().min(1).max(500),
  behaviourTag: z.enum(['feeding', 'resting', 'moving', 'breeding_or_young', 'vocalising', 'not_described']),
});
export type ObservationDigest = z.infer<typeof digestSchema>;

export type HybridResult =
  | { ok: true; digest: ObservationDigest; reportedSource: 'on_device' | 'in_cloud' | null; durationMs: number }
  | { ok: false; message: string };

function pickShared(o: SharedObservation): SharedObservation {
  // Rebuild from whitelisted fields so that extra properties on stored records can never ride along.
  return sharedObservationSchema.parse({
    schemaVersion: o.schemaVersion,
    species: { commonName: o.species.commonName, scientificName: o.species.scientificName },
    category: o.category,
    identification: { ...o.identification },
    region: o.region ? { cellId: o.region.cellId, label: o.region.label, cellSizeDeg: o.region.cellSizeDeg } : null,
    period: { ...o.period },
    sensitivity: o.sensitivity,
    notes: o.notes,
    synthetic: o.synthetic,
  });
}

export function buildDigestPrompt(o: SharedObservation): string {
  const s = pickShared(o);
  return `Write a neutral one- or two-sentence summary of this sanitised wildlife observation record for a conservation analyst, and tag the behaviour described in the notes.
Use only the facts below. Do not add locations, dates, counts or behaviour that are not stated. If the identification is provisional, say so.
Respond with JSON only.

Record:
- Species: ${s.species.commonName}${s.species.scientificName ? ` (${s.species.scientificName})` : ''}
- Category: ${s.category}
- Identification status: ${s.identification.status}
- Broad region: ${s.region ? s.region.label : 'not shared'}
- Period: ${formatPeriod(s.period.value)}
- Sensitivity: ${s.sensitivity}
- Notes: ${s.notes || '(none)'}
${s.synthetic ? '- This is a synthetic demonstration record, not a real sighting.' : ''}`;
}

export const hybridAvailable = () => getFirebaseApp() !== null;

export async function digestSanitisedObservation(observation: SharedObservation): Promise<HybridResult> {
  const started = performance.now();
  const app = getFirebaseApp();
  if (!app) {
    return { ok: false, message: 'Firebase is not configured, so hybrid inference (which may fall back to the cloud) is disabled.' };
  }
  try {
    const prompt = buildDigestPrompt(observation);
    const ai = getAI(app, { backend: new GoogleAIBackend() });
    const model = getGenerativeModel(ai, {
      mode: AI_CONFIG.paths.hybrid_text.mode,
      onDeviceParams: {
        createOptions: {
          expectedInputs: [{ type: 'text', languages: ['en'] }],
          expectedOutputs: [{ type: 'text', languages: ['en'] }],
        },
        promptOptions: { responseConstraint: DIGEST_SCHEMA },
      },
      inCloudParams: {
        model: AI_CONFIG.cloudModel ?? DEFAULT_CLOUD_MODEL,
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: DIGEST_SCHEMA, temperature: 0.2 },
      },
    });
    const result = await model.generateContent(prompt);
    const reportedSource = normaliseSource(result.response.inferenceSource);
    const digest = digestSchema.parse(JSON.parse(result.response.text()));
    const durationMs = Math.round(performance.now() - started);
    logInference({
      path: 'hybrid_text',
      mode: 'prefer_on_device',
      reportedSource,
      outcome: 'success',
      detail:
        reportedSource === 'on_device'
          ? 'Sanitised record summarised on-device.'
          : reportedSource === 'in_cloud'
            ? 'On-device model not used; the SDK fell back to the cloud model. Input was sanitised text only.'
            : 'Completed; the SDK did not report an inference source.',
      durationMs,
    });
    return { ok: true, digest, reportedSource, durationMs };
  } catch (e) {
    const code = e instanceof AIError ? e.code : e instanceof Error ? e.name : 'unknown';
    logInference({
      path: 'hybrid_text',
      mode: 'prefer_on_device',
      reportedSource: null,
      outcome: 'error',
      detail: `Hybrid request failed (${code}).`,
      durationMs: Math.round(performance.now() - started),
    });
    return { ok: false, message: `The hybrid request failed (${code}). Check the Firebase AI Logic setup and App Check configuration.` };
  }
}
