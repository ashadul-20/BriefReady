import { analyzeRequest } from '../analysis/analyzeRequest.js';
import { reconcileAiAnalysis } from '../analysis/reconcileAiAnalysis.js';

const DEFAULT_ENDPOINT = '/api/analyze';

/**
 * Send ONLY `{ rawRequest }` to BriefReady's serverless Gemini endpoint, reconcile
 * AI results strictly through the deterministic Assumption Firewall, or cleanly fall back
 * to the local deterministic analysis engine when AI is unavailable/timed out/rate-limited.
 *
 * Never mislabels deterministic fallback results as Gemini analysis.
 *
 * @param {string} rawRequest
 * @param {{ endpoint?: string, fetchFn?: Function }} [options]
 * @returns {Promise<object>}
 */
export async function analyzeClientRequest(
  rawRequest,
  { endpoint = DEFAULT_ENDPOINT, fetchFn = globalThis.fetch, conversationMeta = null } = {}
) {
  const sourceText = typeof rawRequest === 'string' ? rawRequest : '';

  const buildFallbackResult = (fallbackReason, fallbackCode = 'AI_UNAVAILABLE') => {
    const fallbackResult = analyzeRequest(sourceText, { conversationMeta });
    return {
      ...fallbackResult,
      analysisMeta: {
        ...(fallbackResult.analysisMeta ?? {}),
        source: 'deterministic_fallback',
        model: null,
        label: 'Local Deterministic Fallback (AI Unavailable)',
        fallbackCode,
        fallbackReason,
      },
    };
  };

  if (typeof fetchFn !== 'function') {
    return buildFallbackResult('Browser fetch API is unavailable; ran locally.');
  }

  try {
    const response = await fetchFn(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawRequest: sourceText }),
    });

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (response.ok && payload?.ok === true && payload?.aiResult) {
      return reconcileAiAnalysis(sourceText, payload.aiResult, {
        model: payload.model ?? null,
        usage: payload.usage ?? null,
        conversationMeta,
      });
    }

    if (response.status === 400 && payload?.fallbackRequired === false) {
      throw new Error(payload?.message || 'Invalid client request.');
    }

    const reason =
      payload?.message ||
      `AI endpoint returned status ${response.status}; using deterministic local fallback.`;
    return buildFallbackResult(reason, payload?.code || 'AI_UNAVAILABLE');
  } catch (err) {
    if (err instanceof Error && err.message && /Invalid client request|rawRequest/i.test(err.message)) {
      throw err;
    }
    return buildFallbackResult(
      'Unable to reach Gemini endpoint; using deterministic local fallback.',
      'AI_NETWORK_ERROR'
    );
  }
}
