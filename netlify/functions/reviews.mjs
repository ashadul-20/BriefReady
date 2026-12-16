import { handleReviewsRequest } from '../../server/reviewHandler.js';
import { getNetlifyReviewsBlobStore } from '../../server/reviewStore.js';

export const config = {
  path: ['/api/reviews', '/api/reviews/*'],
  method: ['GET', 'POST'],
};

function getClientIp(req, context) {
  if (context?.ip) {
    return context.ip;
  }
  const forwarded =
    req.headers.get('x-nf-client-connection-ip') ||
    req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return 'anonymous';
}

export default async (req, context) => {
  const url = new URL(req.url);
  const headersObj = {};
  req.headers.forEach((value, key) => {
    headersObj[key] = value;
  });

  let body = null;
  if (req.method === 'POST') {
    try {
      body = await req.json();
    } catch {
      return Response.json(
        {
          ok: false,
          code: 'INVALID_JSON',
          message: 'Invalid JSON request body.',
        },
        {
          status: 400,
          headers: { 'Cache-Control': 'no-store' },
        }
      );
    }
  }

  let store = null;
  try {
    const envSource = globalThis.Netlify?.env ?? process.env;
    store = getNetlifyReviewsBlobStore({ context, env: envSource });
  } catch {
    store = null;
  }

  const result = await handleReviewsRequest({
    method: req.method,
    pathname: url.pathname,
    headers: headersObj,
    body,
    clientIp: getClientIp(req, context),
    store,
  });

  return Response.json(result.body, {
    status: result.status,
    headers: {
      'Cache-Control': 'no-store',
      ...(result.headers ?? {}),
    },
  });
};
