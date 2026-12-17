import { requireAuth } from '@/lib/auth';

const HOST_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const MAX_ENTRIES = 400;
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_BYTES = 64 * 1024;

const cache = new Map();
const inFlight = new Map();

async function fetchFavicon(host) {
  try {
    const res = await fetch(
      `https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico`,
      { signal: AbortSignal.timeout(6000) }
    );
    if (res.ok) {
      const body = await res.arrayBuffer();
      if (body.byteLength > 0 && body.byteLength <= MAX_BYTES) {
        return {
          status: 200,
          body,
          type: res.headers.get('content-type') || 'image/x-icon',
          ts: Date.now(),
        };
      }
    } else if (res.status === 404 || res.status === 410) {
      return { status: 404, ts: Date.now() };
    }
  } catch {
    // Ignore transient upstream error
  }
  return null;
}

export async function GET(request) {
  const { response } = await requireAuth();
  if (response) return response;

  const rawHost = request.nextUrl.searchParams.get('host') || '';
  const host = rawHost.trim().toLowerCase().replace(/:\d+$/, '');
  if (!HOST_RE.test(host)) {
    return new Response('Not found', { status: 404 });
  }

  let entry = cache.get(host);
  if (!entry || Date.now() - entry.ts > TTL_MS) {
    let pending = inFlight.get(host);
    if (!pending) {
      pending = fetchFavicon(host).finally(() => inFlight.delete(host));
      inFlight.set(host, pending);
    }
    const fresh = await pending;
    if (fresh) {
      entry = fresh;
      cache.delete(host);
      cache.set(host, entry);
      if (cache.size > MAX_ENTRIES) {
        cache.delete(cache.keys().next().value);
      }
    } else if (!entry) {
      return new Response('Favicon unavailable', {
        status: 502,
        headers: { 'cache-control': 'no-store' },
      });
    }
  }

  if (entry.status !== 200) {
    return new Response('Not found', {
      status: 404,
      headers: { 'cache-control': 'public, max-age=3600' },
    });
  }

  return new Response(entry.body, {
    headers: {
      'content-type': entry.type,
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
      'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
    },
  });
}
