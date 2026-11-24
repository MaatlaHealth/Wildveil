/**
 * PATH 1 — Protected image analysis (ONLY_ON_DEVICE).
 *
 * The original photograph is analysed by the browser's built-in model through
 * Firebase AI Logic. This path FAILS CLOSED:
 *
 *  1. Firebase AI Logic only attaches its on-device adapter when the browser
 *     exposes the Prompt API (`LanguageModel`). Without the adapter the SDK
 *     would route the request to the cloud regardless of mode (verified in the
 *     firebase@13.4 source). So before any image is handed to the SDK we
 *     require both the browser API and the SDK adapter to be present.
 *  2. After inference we require the SDK to report `on_device`. Anything else
 *     is treated as a failure and no result is used.
 *
 * The capability check is only ever used to REFUSE. Success is claimed only
 * when the SDK returns a result with inferenceSource === on_device.
 */
import { AIError, getAI, getGenerativeModel, GoogleAIBackend, type GenerativeModel } from 'firebase/ai';
import { getFirebaseApp, getLocalOnlyApp } from '../firebase/app';
import { aiSuggestionSchema, type AiSuggestion } from '../types';
import { AI_CONFIG, IMAGE_ANALYSIS_PROMPT, IMAGE_ANALYSIS_SCHEMA } from './config';
import { logInference, normaliseSource } from './inferenceLog';

export type LocalFailure =
  | 'browser_unsupported'
  | 'model_unavailable'
  | 'unsupported_file'
  | 'invalid_output'
  | 'not_on_device'
  | 'error';

export type ProtectedResult =
  | { ok: true; suggestion: AiSuggestion; reportedSource: 'on_device'; durationMs: number }
  | { ok: false; failure: LocalFailure; message: string };

const FAILURE_COPY: Record<LocalFailure, string> = {
  browser_unsupported:
    'This browser does not provide a built-in on-device model. Local analysis needs Chrome 139+ on desktop with the Prompt API enabled.',
  model_unavailable: 'The on-device model is not available on this device, or its download did not complete.',
  unsupported_file: 'Only JPEG and PNG photographs can be analysed on-device.',
  invalid_output: 'The on-device model returned a result that did not pass validation, so it was discarded.',
  not_on_device: 'The SDK did not confirm on-device inference, so the result was discarded.',
  error: 'Local analysis failed.',
};

let cached: GenerativeModel | null = null;

function browserHasPromptApi(): boolean {
  return typeof globalThis !== 'undefined' && 'LanguageModel' in globalThis;
}

function getProtectedModel(): GenerativeModel {
  if (cached) return cached;
  // ONLY_ON_DEVICE makes no network request, so an unconfigured project can still use it.
  const app = getFirebaseApp() ?? getLocalOnlyApp();
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  cached = getGenerativeModel(ai, {
    mode: AI_CONFIG.paths.protected_image.mode,
    onDeviceParams: {
      createOptions: {
        expectedInputs: [{ type: 'image' }, { type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      },
      promptOptions: { responseConstraint: IMAGE_ANALYSIS_SCHEMA },
    },
  });
  return cached;
}

/** Fail-closed guard. Returns a failure unless on-device dispatch is structurally guaranteed. */
function guard(): { model: GenerativeModel } | { failure: LocalFailure } {
  if (!browserHasPromptApi()) return { failure: 'browser_unsupported' };
  const model = getProtectedModel();
  const adapter = (model as unknown as { chromeAdapter?: { mode?: string } }).chromeAdapter;
  if (!adapter || adapter.mode !== AI_CONFIG.paths.protected_image.mode) return { failure: 'browser_unsupported' };
  return { model };
}

function fail(failure: LocalFailure, started: number, extra?: string): ProtectedResult {
  logInference({
    path: 'protected_image',
    mode: 'only_on_device',
    reportedSource: null,
    outcome: failure === 'error' || failure === 'invalid_output' ? 'error' : 'failed_closed',
    detail: `${FAILURE_COPY[failure]}${extra ? ` (${extra})` : ''} No cloud request was made.`,
    durationMs: Math.round(performance.now() - started),
  });
  return { ok: false, failure, message: FAILURE_COPY[failure] };
}

const errorCode = (e: unknown) => (e instanceof AIError ? e.code : e instanceof Error ? e.name : 'unknown');

/**
 * Initialise (and if necessary download) the on-device model.
 * Must be called from a user gesture. Progress is 0..1.
 */
export async function prepareDeviceModel(onProgress: (fraction: number) => void): Promise<{ ok: true } | { ok: false; failure: LocalFailure; message: string }> {
  const started = performance.now();
  const g = guard();
  if ('failure' in g) {
    const r = fail(g.failure, started);
    return r.ok ? { ok: true } : r;
  }
  try {
    await g.model.initializeDeviceModel(onProgress);
    return { ok: true };
  } catch (e) {
    const r = fail('model_unavailable', started, errorCode(e));
    return r.ok ? { ok: true } : r;
  }
}

/** Downscale locally and re-encode to JPEG. The canvas copy carries no metadata. */
async function toAnalysisImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, AI_CONFIG.analysisMaxEdgePx / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
}

export async function analysePhotograph(file: File): Promise<ProtectedResult> {
  const started = performance.now();
  if (!(AI_CONFIG.acceptedImageTypes as readonly string[]).includes(file.type)) return fail('unsupported_file', started);

  const g = guard();
  if ('failure' in g) return fail(g.failure, started);

  try {
    const data = await toAnalysisImage(file);
    const result = await g.model.generateContent([
      IMAGE_ANALYSIS_PROMPT,
      { type: 'inlineData', inlineData: { data, mimeType: 'image/jpeg' } },
    ]);
    const reported = normaliseSource(result.response.inferenceSource);
    if (reported !== 'on_device') return fail('not_on_device', started);

    let parsed: unknown;
    try {
      parsed = JSON.parse(result.response.text());
    } catch {
      return fail('invalid_output', started);
    }
    const raw = parsed as Record<string, unknown>;
    if (typeof raw.scientificName === 'string' && !raw.scientificName.trim()) raw.scientificName = null;
    const checked = aiSuggestionSchema.safeParse(raw);
    if (!checked.success) return fail('invalid_output', started);

    const durationMs = Math.round(performance.now() - started);
    logInference({
      path: 'protected_image',
      mode: 'only_on_device',
      reportedSource: 'on_device',
      outcome: 'success',
      detail: 'Photograph analysed by the built-in browser model. Nothing was uploaded.',
      durationMs,
    });
    return { ok: true, suggestion: checked.data, reportedSource: 'on_device', durationMs };
  } catch (e) {
    const code = errorCode(e);
    const unavailable = /api-not-enabled|unsupported|NotSupported|NotAllowed/i.test(String(code));
    return fail(unavailable ? 'model_unavailable' : 'error', started, String(code));
  }
}

export function localAnalysisPrecheck(): { supported: boolean; message: string } {
  return browserHasPromptApi()
    ? { supported: true, message: 'This browser exposes a built-in model API. Availability is confirmed when you prepare the model.' }
    : { supported: false, message: FAILURE_COPY.browser_unsupported };
}
