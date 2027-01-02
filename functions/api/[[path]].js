// Cloudflare Pages adapter for the Atlas hosted API.
//
// The Vercel deployment uses api/[...path].js. Cloudflare Pages uses
// this file instead. Both pass requests to the same router in
// api/_router.js, so every /api/* endpoint behaves the same on both
// hosts and neither host needs a second copy of the API logic.
//
// The router was written in Node req/res style. This adapter converts
// a Cloudflare Request into that shape, copies string environment
// values into process.env for the router, and converts the router
// response back into a standard Response. Secrets arrive only through
// the Cloudflare environment. Nothing secret is stored in this file.

import { routeApiRequest } from '../../api/_router.js';
import { setCloudflareAiBinding } from '../../api/_cloudflare_ai.js';
import { setCloudflareKvBinding } from '../../api/_kv.js';

const MAX_BODY_BYTES = 12 * 1024 * 1024;

export function applyCloudflareEnv(env = {}) {
  // Workers AI binding. This is an object, never a process.env value
  // and never a key. Signed in Atlas Cloud routes use it as the brain.
  setCloudflareAiBinding(env?.AI);
  setCloudflareKvBinding(env?.ATLAS_KV || env?.KV);
  if (!globalThis.process) globalThis.process = {};
  if (!globalThis.process.env) globalThis.process.env = {};
  for (const [name, value] of Object.entries(env || {})) {
    // Only plain string variables belong in process.env. Cloudflare
    // bindings such as KV namespaces are objects. The AI binding is
    // handed to the router above, the rest are left alone.
    if (typeof value === 'string') globalThis.process.env[name] = value;
  }
  globalThis.process.env.ATLAS_HOSTING_PLATFORM = 'cloudflare';
}

export async function toNodeRequest(request, params = {}) {
  const url = new URL(request.url);
  // Match the Vercel rewrite of bare /api to the health endpoint.
  if (url.pathname === '/api' || url.pathname === '/api/') {
    url.pathname = '/api/health';
  }

  const headers = {};
  request.headers.forEach((value, name) => {
    headers[name.toLowerCase()] = value;
  });

  let body = {};
  const method = String(request.method || 'GET').toUpperCase();
  if (!['GET', 'HEAD'].includes(method)) {
    const declaredLength = Number(headers['content-length'] || 0);
    if (declaredLength > MAX_BODY_BYTES) {
      const error = new Error('Request body is too large.');
      error.status = 413;
      throw error;
    }
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) {
      const error = new Error('Request body is too large.');
      error.status = 413;
      throw error;
    }
    if (text) {
      const contentType = String(headers['content-type'] || '').toLowerCase();
      if (contentType.includes('application/json') || contentType.includes('+json')) {
        try {
          body = JSON.parse(text);
        } catch {
          const error = new Error('Request body is not valid JSON.');
          error.status = 400;
          throw error;
        }
      } else if (contentType.includes('application/x-www-form-urlencoded')) {
        body = Object.fromEntries(new URLSearchParams(text).entries());
      } else {
        body = text;
      }
    }
  }

  const pathParam = params.path;
  return {
    method,
    url: `${url.pathname}${url.search}`,
    headers,
    body,
    query: {
      ...Object.fromEntries(url.searchParams.entries()),
      path: Array.isArray(pathParam) ? pathParam : String(pathParam || '').split('/').filter(Boolean),
    },
  };
}

export function createNodeResponse() {
  const headers = new Headers();
  const chunks = [];
  let status = 200;
  let ended = false;
  let streamController = null;
  let readable = null;
  let resolveStreamStarted;
  const streamStarted = new Promise((resolve) => { resolveStreamStarted = resolve; });
  const encoder = new TextEncoder();
  const ensureStream = () => {
    if (!readable) {
      readable = new ReadableStream({
        start(controller) { streamController = controller; },
        cancel() { ended = true; },
      });
      resolveStreamStarted(true);
    }
    return streamController;
  };
  const enqueue = (chunk) => {
    if (chunk === undefined || chunk === null) return;
    const controller = ensureStream();
    try {
      controller.enqueue(typeof chunk === 'string' ? encoder.encode(chunk) : chunk);
    } catch { /* reader went away */ }
  };

  const response = {
    statusCode: 200,
    setHeader(name, value) {
      headers.set(name, String(value));
      return response;
    },
    getHeader(name) {
      return headers.get(name);
    },
    removeHeader(name) {
      headers.delete(name);
      return response;
    },
    writeHead(code, nextHeaders = {}) {
      status = Number(code) || 200;
      response.statusCode = status;
      for (const [name, value] of Object.entries(nextHeaders || {})) {
        headers.set(name, String(value));
      }
      return response;
    },
    status(code) {
      status = Number(code) || 200;
      response.statusCode = status;
      return response;
    },
    json(payload) {
      if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json; charset=utf-8');
      if (readable) {
        enqueue(JSON.stringify(payload ?? null));
        try { streamController.close(); } catch { /* already closed */ }
      } else {
        chunks.length = 0;
        chunks.push(JSON.stringify(payload ?? null));
      }
      ended = true;
      return response;
    },
    send(payload) {
      if (readable) {
        enqueue(payload);
        try { streamController.close(); } catch { /* already closed */ }
      } else {
        chunks.length = 0;
        if (payload !== undefined && payload !== null) chunks.push(payload);
      }
      ended = true;
      return response;
    },
    write(chunk) {
      enqueue(chunk);
      return true;
    },
    end(chunk) {
      if (readable) {
        enqueue(chunk);
        try { streamController.close(); } catch { /* already closed */ }
      } else if (chunk !== undefined && chunk !== null) {
        chunks.push(chunk);
      }
      ended = true;
      return response;
    },
    redirect(codeOrUrl, maybeUrl) {
      const code = typeof codeOrUrl === 'number' ? codeOrUrl : 302;
      const target = typeof codeOrUrl === 'number' ? maybeUrl : codeOrUrl;
      status = code;
      response.statusCode = code;
      headers.set('Location', String(target || '/'));
      ended = true;
      return response;
    },
    streamStarted,
    get headersSent() {
      return Boolean(readable);
    },
    toResponse() {
      if (readable) return new Response(readable, { status, headers });
      const body = chunks.length === 0
        ? null
        : chunks.length === 1
          ? chunks[0]
          : chunks.map((chunk) => (
            typeof chunk === 'string' ? chunk : new TextDecoder().decode(chunk)
          )).join('');
      // Buffer and Uint8Array bodies pass through untouched, which
      // keeps provider voice audio intact.
      return new Response(body, { status, headers });
    },
    get ended() {
      return ended;
    },
  };
  return response;
}

export async function handleCloudflareRequest(context) {
  applyCloudflareEnv(context.env || {});
  try {
    const req = await toNodeRequest(context.request, context.params || {});
    const res = createNodeResponse();
    const routed = routeApiRequest(req, res)
      .then(() => { if (!res.ended) res.end(); })
      .catch((error) => {
        if (res.headersSent) {
          try { res.end(); } catch { /* reader went away */ }
          return;
        }
        throw error;
      });
    // Return as soon as the router starts writing a stream, so the
    // first sentence reaches the browser while the model is still
    // producing the rest. Non streaming routes simply finish first.
    const streamed = await Promise.race([
      res.streamStarted.then(() => true),
      routed.then(() => false),
    ]);
    if (!streamed) await routed;
    return res.toResponse();
  } catch (error) {
    const status = Number(error?.status) || 500;
    return Response.json(
      {
        status: 'error',
        message: status === 500
          ? 'Atlas hit a server problem. Please try again.'
          : String(error?.message || 'Request could not be read.'),
      },
      { status, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export async function onRequest(context) {
  return handleCloudflareRequest(context);
}
