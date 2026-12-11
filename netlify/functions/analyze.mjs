import { handleAnalyzeRequest } from '../../server/analyzeWithGeminiHandler.js';

export const config = {
  path: '/api/analyze',
  method: ['POST'],
};

function getClientIp(req, context) {
  if (context?.ip) {
    return context.ip;
  }
  const forwarded = req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return 'anonymous';
}

export default async (req, context) => {
  if (req.method !== 'POST') {
    return Response.json(
      {
        ok: false,
        fallbackRequired: false,
        code: 'METHOD_NOT_ALLOWED',
        message: 'Only POST requests are supported.',
      },
      { status: 405, headers: { Allow: 'POST' } }
    );
  }

  let body = null;
  try {
    body = await req.json();
  } catch {
    return Response.json(
      {
        ok: false,
        fallbackRequired: false,
        code: 'INVALID_JSON',
        message: 'Invalid JSON request body.',
      },
      { status: 400 }
    );
  }

  const envSource = globalThis.Netlify?.env ?? process.env;
  const result = await handleAnalyzeRequest({
    method: req.method,
    body,
    clientIp: getClientIp(req, context),
    env: envSource,
  });

  return Response.json(result.body, {
    status: result.status,
    headers: {
      'Cache-Control': 'no-store',
      ...(result.headers ?? {}),
    },
  });
};
