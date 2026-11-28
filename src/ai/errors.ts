import { AIError } from 'firebase/ai';

/**
 * Turn an SDK error into a short code plus a specific, safe explanation.
 * Only the error code, HTTP status and a classification of the server message
 * are used; request contents are never included.
 */
export function describeAiError(e: unknown): { code: string; hint: string } {
  const code = e instanceof AIError ? e.code : e instanceof Error ? e.name : 'unknown';
  const message = e instanceof Error ? e.message : '';
  const status = e instanceof AIError ? e.customErrorData?.status : undefined;

  if (/free tier is not available/i.test(message)) {
    return {
      code,
      hint: 'The Gemini API reports that its no-cost tier is not available for this Firebase project. The project owner needs to enable billing for the Gemini API, or select a model that the project can use.',
    };
  }
  if (status === 429 || /quota|rate limit|resource.?exhausted/i.test(message)) {
    return { code, hint: 'The Gemini API quota for this project has been reached. Try again later.' };
  }
  if (status === 401 || /app check/i.test(message)) {
    return {
      code,
      hint: 'Firebase App Check rejected the request. Check that this origin is registered with App Check (or that a debug token is registered for localhost).',
    };
  }
  if (status === 404 || /not found|is not supported/i.test(message)) {
    return { code, hint: 'The configured cloud model is not available to this project. Check VITE_CLOUD_MODEL.' };
  }
  return { code, hint: 'Check that Firebase AI Logic is enabled for the project and that this device is online.' };
}
