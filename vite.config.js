import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import {
  MAX_REQUEST_LENGTH,
  handleAnalyzeRequest,
} from './server/analyzeWithGeminiHandler.js';

const MAX_JSON_BODY_BYTES = MAX_REQUEST_LENGTH * 2 + 4096;

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_JSON_BODY_BYTES) {
        const err = new Error('Payload too large');
        err.code = 'PAYLOAD_TOO_LARGE';
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        resolve(null);
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Invalid JSON');
        err.code = 'INVALID_JSON';
        reject(err);
      }
    });

    req.on('error', reject);
  });
}

function briefReadyApiDevPlugin() {
  return {
    name: 'briefready-local-gemini-api',
    configureServer(server) {
      server.middlewares.use('/api/analyze', async (req, res) => {
        const sendJson = (status, body, extraHeaders = {}) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          for (const [k, v] of Object.entries(extraHeaders)) {
            res.setHeader(k, v);
          }
          res.end(JSON.stringify(body));
        };

        if (req.method !== 'POST') {
          sendJson(
            405,
            {
              ok: false,
              fallbackRequired: false,
              code: 'METHOD_NOT_ALLOWED',
              message: 'Only POST requests are supported.',
            },
            { Allow: 'POST' }
          );
          return;
        }

        let body = null;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          if (err?.code === 'PAYLOAD_TOO_LARGE') {
            sendJson(400, {
              ok: false,
              fallbackRequired: false,
              code: 'REQUEST_TOO_LARGE',
              message: 'Request payload exceeds maximum allowed size.',
            });
            return;
          }
          sendJson(400, {
            ok: false,
            fallbackRequired: false,
            code: 'INVALID_JSON',
            message: 'Invalid JSON request body.',
          });
          return;
        }

        // Load server-only env vars on the Node process (never injected into client bundle).
        const serverEnv = loadEnv(server.config.mode, process.cwd(), '');
        const clientIp =
          req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
          req.socket?.remoteAddress ||
          '127.0.0.1';

        const result = await handleAnalyzeRequest({
          method: req.method,
          body,
          clientIp,
          env: serverEnv,
        });

        sendJson(result.status, result.body, result.headers);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), briefReadyApiDevPlugin()],
});
