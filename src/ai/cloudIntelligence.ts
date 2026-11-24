/**
 * PATH 3 — Cloud conservation intelligence (ONLY_IN_CLOUD).
 *
 * The model receives only the threshold-safe digest produced by deterministic
 * aggregation. It interprets; it does not count. Its output is validated and
 * then GROUNDED: any signal naming a region or species that is not in the
 * supplied digest is discarded.
 */
import { AIError, getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import { z } from 'zod';
import { getFirebaseApp } from '../firebase/app';
import { cloudDigest, type Aggregates } from '../privacy/aggregate';
import { AI_CONFIG, SIGNALS_SCHEMA } from './config';
import { logInference, normaliseSource } from './inferenceLog';

const DEFAULT_CLOUD_MODEL = 'gemini-3.5-flash-lite';

const signalSchema = z.object({
  title: z.string().min(1).max(140),
  region: z.string().min(1).max(80),
  species: z.array(z.string().max(80)).max(8),
  evidence: z.string().max(600),
  whyReview: z.string().max(600),
  alternativeExplanations: z.string().max(600),
  reviewPriority: z.enum(['routine', 'elevated']),
});
const responseSchema = z.object({
  overview: z.string().max(1200),
  signals: z.array(signalSchema).max(6),
  dataLimitations: z.string().max(800),
});

export type PreliminarySignal = z.infer<typeof signalSchema>;

export interface CloudBriefing {
  overview: string;
  signals: PreliminarySignal[];
  dataLimitations: string;
  discardedUngrounded: number;
  reportedSource: 'on_device' | 'in_cloud' | null;
  model: string;
  threshold: number;
  generatedAt: string;
  durationMs: number;
  inputBytes: number;
}

export type CloudResult = { ok: true; briefing: CloudBriefing } | { ok: false; message: string };

const SYSTEM = `You help conservation analysts triage aggregated, privacy-thresholded wildlife observation data.
Rules:
- Use ONLY the JSON data provided. Never invent observations, numbers, species, regions, causes or events.
- Every number you mention must appear in the data. Do not compute new statistics.
- Region and species names must be copied exactly from the data.
- You are describing preliminary signals for expert review, not findings. Opportunistic observation counts mostly reflect observer effort.
- Always offer alternative, mundane explanations (more observers, seasonality, reporting bias).
- If the data says it is synthetic, state that the signals are illustrative only.
- If nothing stands out, return an empty signals list.`;

export const cloudAvailable = () => getFirebaseApp() !== null;

/** Drop any signal that references a region or species absent from the digest. */
export function groundSignals(signals: PreliminarySignal[], a: Aggregates): { kept: PreliminarySignal[]; discarded: number } {
  const regions = new Set(a.regions.filter((r) => !r.suppressed).map((r) => r.label.toLowerCase()));
  const species = new Set(a.species.map((s) => s.name.toLowerCase()));
  const kept = signals.filter(
    (s) => regions.has(s.region.trim().toLowerCase()) && s.species.every((n) => species.has(n.trim().toLowerCase())),
  );
  return { kept, discarded: signals.length - kept.length };
}

export async function generateBriefing(aggregates: Aggregates, datasetLabel: string): Promise<CloudResult> {
  const started = performance.now();
  const app = getFirebaseApp();
  if (!app) return { ok: false, message: 'Firebase is not configured, so cloud intelligence is disabled.' };

  const modelName = AI_CONFIG.cloudModel ?? DEFAULT_CLOUD_MODEL;
  const input = JSON.stringify(cloudDigest(aggregates, datasetLabel));
  try {
    const ai = getAI(app, { backend: new GoogleAIBackend() });
    const model = getGenerativeModel(ai, {
      mode: AI_CONFIG.paths.cloud_intelligence.mode,
      inCloudParams: {
        model: modelName,
        systemInstruction: SYSTEM,
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: SIGNALS_SCHEMA, temperature: 0.2 },
      },
    });
    const result = await model.generateContent(
      `Aggregated approved observations (buckets below the privacy threshold have already been removed):\n${input}\n\nIdentify up to 4 preliminary signals that may deserve expert review. Respond with JSON only.`,
    );
    const reportedSource = normaliseSource(result.response.inferenceSource);
    const parsed = responseSchema.parse(JSON.parse(result.response.text()));
    const { kept, discarded } = groundSignals(parsed.signals, aggregates);
    const durationMs = Math.round(performance.now() - started);
    logInference({
      path: 'cloud_intelligence',
      mode: 'only_in_cloud',
      reportedSource,
      outcome: 'success',
      detail: `Briefing generated from ${input.length.toLocaleString()} bytes of threshold-safe aggregates. ${discarded} ungrounded signal(s) discarded.`,
      durationMs,
    });
    return {
      ok: true,
      briefing: {
        overview: parsed.overview,
        signals: kept,
        dataLimitations: parsed.dataLimitations,
        discardedUngrounded: discarded,
        reportedSource,
        model: modelName,
        threshold: aggregates.threshold,
        generatedAt: new Date().toISOString(),
        durationMs,
        inputBytes: input.length,
      },
    };
  } catch (e) {
    const code = e instanceof AIError ? e.code : e instanceof Error ? e.name : 'unknown';
    logInference({
      path: 'cloud_intelligence',
      mode: 'only_in_cloud',
      reportedSource: null,
      outcome: 'error',
      detail: `Cloud request failed (${code}).`,
      durationMs: Math.round(performance.now() - started),
    });
    return { ok: false, message: `The cloud request failed (${code}). Check that the Gemini Developer API is enabled in Firebase AI Logic and that App Check allows this origin.` };
  }
}
