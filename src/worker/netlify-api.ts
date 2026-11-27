import { routeApi } from './index';
import type { Env } from './types';

const allowedOrigins = new Set([
  'https://jirau.netlify.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

function withCors(response: Response, origin: string | null) {
  const headers = new Headers(response.headers);
  if (origin && allowedOrigins.has(origin)) {
    headers.set('access-control-allow-origin', origin);
    headers.set('access-control-allow-methods', 'GET, POST, PATCH, OPTIONS');
    headers.set('access-control-allow-headers', 'content-type');
    headers.append('vary', 'Origin');
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('origin');
    if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return withCors(new Response(null, { status: 204 }), origin);
    }
    if (request.method === 'GET' && url.pathname === '/health') {
      try {
        await env.DB.prepare('SELECT 1 AS ready').first();
        return Response.json({ ok: true, service: 'jirau-api', database: 'connected' });
      } catch {
        return Response.json({ ok: false, service: 'jirau-api', database: 'unavailable' }, { status: 503 });
      }
    }
    if (!url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    try {
      return withCors(await routeApi(request, env), origin);
    } catch (error) {
      return withCors(Response.json({ error: error instanceof Error ? error.message : 'Falha inesperada no serviço.' }, { status: 500 }), origin);
    }
  },
};
