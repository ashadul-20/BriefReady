import { GoogleGenAI } from '@google/genai';
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_RESPONSE_SCHEMA,
  GEMINI_SYSTEM_INSTRUCTION,
  buildGeminiUserPrompt,
} from './geminiSchemaAndPrompt.js';
import { createRateLimiter } from './rateLimiter.js';

export const MAX_REQUEST_LENGTH = 25000;
export const DEFAULT_GEMINI_TIMEOUT_MS = 15000;

const defaultLimiter = createRateLimiter({
  maxRequests: Number.parseInt(process.env.GEMINI_RATE_LIMIT_MAX ?? '15', 10) || 15,
  windowMs:
    Number.parseInt(process.env.GEMINI_RATE_LIMIT_WINDOW_MS ?? '60000', 10) ||
    60000,
});

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function getEnvValue(envObj, key) {
  if (envObj && typeof envObj.get === 'function') {
    const val = envObj.get(key);
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  if (envObj && typeof envObj === 'object' && typeof envObj[key] === 'string') {
    const val = envObj[key].trim();
    if (val.length > 0) {
      return val;
    }
  }
  if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string') {
    const val = process.env[key].trim();
    if (val.length > 0) {
      return val;
    }
  }
  return '';
}

function resolveModelName(envObj) {
  const configured = getEnvValue(envObj, 'GEMINI_MODEL');
  return configured || DEFAULT_GEMINI_MODEL;
}

function sanitizeJsonText(text) {
  if (typeof text !== 'string') {
    return '';
  }
  const trimmed = text.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

async function callWithTimeout(fn, timeoutMs) {
  let timerId = null;
  const controller = new AbortController();

  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      controller.abort();
      const timeoutError = new Error(`Gemini request timed out after ${timeoutMs}ms.`);
      timeoutError.code = 'AI_TIMEOUT';
      reject(timeoutError);
    }, timeoutMs);
  });

  try {
    return await Promise.race([fn(controller.signal), timeoutPromise]);
  } finally {
    if (timerId !== null) {
      clearTimeout(timerId);
    }
  }
}

async function defaultGenerateContent({ apiKey, model, rawRequest, signal }) {
  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model,
    contents: buildGeminiUserPrompt(rawRequest),
    config: {
      systemInstruction: GEMINI_SYSTEM_INSTRUCTION,
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: GEMINI_RESPONSE_SCHEMA,
      abortSignal: signal,
    },
  });

  return {
    text: response?.text ?? '',
    usageMetadata: response?.usageMetadata ?? null,
  };
}

const TRANSIENT_RETRY_DELAY_MS = 450;

function isTransientUpstreamError(err) {
  const status = Number.isInteger(err?.status) ? err.status : null;
  if (status === 502 || status === 503) {
    return true;
  }
  const msg = String(err?.message ?? '');
  return /\b(?:502|503)\b|UNAVAILABLE/i.test(msg);
}

function extractSafeUsage(usageMetadata) {
  if (!usageMetadata || typeof usageMetadata !== 'object') {
    return null;
  }
  const promptTokens = Number.isFinite(usageMetadata.promptTokenCount)
    ? usageMetadata.promptTokenCount
    : null;
  const outputTokens = Number.isFinite(usageMetadata.candidatesTokenCount)
    ? usageMetadata.candidatesTokenCount
    : null;
  const totalTokens = Number.isFinite(usageMetadata.totalTokenCount)
    ? usageMetadata.totalTokenCount
    : null;

  if (promptTokens === null && outputTokens === null && totalTokens === null) {
    return null;
  }

  return { promptTokens, outputTokens, totalTokens };
}

function sleepWithAbort(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error('Aborted');
      err.name = 'AbortError';
      reject(err);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      const err = new Error('Aborted');
      err.name = 'AbortError';
      reject(err);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Validate and execute a server-side Gemini analysis request.
 * Never returns API keys, never logs raw client request bodies,
 * and signals `fallbackRequired: true` cleanly when AI cannot serve the request.
 *
 * @param {{
 *   method?: string,
 *   body?: unknown,
 *   clientIp?: string,
 *   env?: object,
 *   rateLimiter?: { check: Function },
 *   generateContentFn?: Function,
 *   logger?: { warn?: Function, error?: Function }
 * }} params
 * @returns {Promise<{ status: number, headers?: object, body: object }>}
 */
export async function handleAnalyzeRequest({
  method = 'POST',
  body = null,
  clientIp = 'anonymous',
  env = null,
  rateLimiter = defaultLimiter,
  generateContentFn = defaultGenerateContent,
  logger = console,
} = {}) {
  if (String(method).toUpperCase() !== 'POST') {
    return {
      status: 405,
      headers: { Allow: 'POST' },
      body: {
        ok: false,
        fallbackRequired: false,
        code: 'METHOD_NOT_ALLOWED',
        message: 'Only POST requests are supported.',
      },
    };
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      status: 400,
      body: {
        ok: false,
        fallbackRequired: false,
        code: 'INVALID_PAYLOAD',
        message: 'Request body must be a JSON object with rawRequest.',
      },
    };
  }

  const rawRequest = body.rawRequest;
  if (typeof rawRequest !== 'string' || rawRequest.trim().length === 0) {
    return {
      status: 400,
      body: {
        ok: false,
        fallbackRequired: false,
        code: 'EMPTY_REQUEST',
        message: 'rawRequest must be a non-empty string.',
      },
    };
  }

  if (rawRequest.length > MAX_REQUEST_LENGTH) {
    return {
      status: 400,
      body: {
        ok: false,
        fallbackRequired: false,
        code: 'REQUEST_TOO_LARGE',
        message: `rawRequest exceeds maximum allowed length of ${MAX_REQUEST_LENGTH} characters.`,
      },
    };
  }

  const limitResult = rateLimiter.check(clientIp);
  if (!limitResult.allowed) {
    return {
      status: 429,
      headers: {
        'Retry-After': String(limitResult.retryAfterSeconds),
      },
      body: {
        ok: false,
        fallbackRequired: true,
        code: 'RATE_LIMITED',
        message: 'Server AI rate limit reached. Falling back to local deterministic analysis.',
      },
    };
  }

  const apiKey = getEnvValue(env, 'GEMINI_API_KEY');
  if (!apiKey) {
    return {
      status: 503,
      body: {
        ok: false,
        fallbackRequired: true,
        code: 'AI_UNAVAILABLE',
        message: 'Gemini API is not configured on this server. Using local deterministic analysis.',
      },
    };
  }

  const model = resolveModelName(env);
  const timeoutMs = parsePositiveInt(
    getEnvValue(env, 'GEMINI_TIMEOUT_MS'),
    DEFAULT_GEMINI_TIMEOUT_MS
  );

  try {
    const overallDeadline = Date.now() + timeoutMs;
    const result = await callWithTimeout(async (signal) => {
      try {
        return await generateContentFn({
          apiKey,
          model,
          rawRequest,
          signal,
        });
      } catch (firstErr) {
        const remainingMs = overallDeadline - Date.now();
        if (
          isTransientUpstreamError(firstErr) &&
          remainingMs > TRANSIENT_RETRY_DELAY_MS + 250
        ) {
          await sleepWithAbort(TRANSIENT_RETRY_DELAY_MS, signal);
          return await generateContentFn({
            apiKey,
            model,
            rawRequest,
            signal,
          });
        }
        throw firstErr;
      }
    }, timeoutMs);

    const parsedText = sanitizeJsonText(result?.text);
    const aiResult = parsedText ? JSON.parse(parsedText) : null;
    const usage = extractSafeUsage(result?.usageMetadata);

    if (
      !aiResult ||
      typeof aiResult !== 'object' ||
      !Array.isArray(aiResult.findings)
    ) {
      logger?.warn?.('[BriefReady] Invalid Gemini structured JSON shape', {
        model,
        requestLength: rawRequest.length,
      });
      return {
        status: 502,
        body: {
          ok: false,
          fallbackRequired: true,
          code: 'INVALID_AI_RESPONSE',
          message: 'Gemini returned an unusable response shape. Falling back to local deterministic analysis.',
        },
      };
    }

    return {
      status: 200,
      body: {
        ok: true,
        mode: 'gemini',
        model,
        ...(usage ? { usage } : {}),
        aiResult,
      },
    };
  } catch (err) {
    const isTimeout = err?.code === 'AI_TIMEOUT' || err?.name === 'AbortError';
    const statusCode = Number.isInteger(err?.status) ? err.status : null;
    const errorCode = isTimeout
      ? 'AI_TIMEOUT'
      : statusCode === 429
        ? 'UPSTREAM_RATE_LIMIT'
        : 'AI_REQUEST_FAILED';

    // Never log API keys or raw client request text.
    logger?.warn?.('[BriefReady] Gemini request failed cleanly', {
      code: errorCode,
      upstreamStatus: statusCode,
      model,
      requestLength: rawRequest.length,
    });

    const retryAfter =
      statusCode === 429 && err?.headers?.['retry-after']
        ? String(err.headers['retry-after'])
        : null;

    return {
      status: isTimeout ? 504 : statusCode === 429 ? 429 : 502,
      ...(retryAfter ? { headers: { 'Retry-After': retryAfter } } : {}),
      body: {
        ok: false,
        fallbackRequired: true,
        code: errorCode,
        message: isTimeout
          ? 'Gemini analysis timed out. Falling back to local deterministic analysis.'
          : 'Gemini API is temporarily unavailable. Falling back to local deterministic analysis.',
      },
    };
  }
}
