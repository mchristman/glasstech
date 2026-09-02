import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

export const prerender = false;

export const GET: APIRoute = async () => {
  const turnstileSiteKey = String((env as any).TURNSTILE_SITE_KEY ?? '').trim();

  if (!turnstileSiteKey) {
    return new Response(JSON.stringify({ error: 'Human verification is not configured.' }), { status: 500 });
  }

  return new Response(JSON.stringify({ turnstileSiteKey }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300',
    },
  });
};
