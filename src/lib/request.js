/**
 * Helpers for deriving the external request origin and protocol behind reverse
 * proxies (such as Caddy) or direct local connections.
 */

function readHeader(headersList, name) {
  if (!headersList) return '';
  if (typeof headersList.get === 'function') {
    return headersList.get(name) || '';
  }
  const key = Object.keys(headersList).find(
    (k) => k.toLowerCase() === name.toLowerCase()
  );
  return key ? String(headersList[key] || '') : '';
}

function firstHeaderValue(raw) {
  return raw.split(',')[0].trim();
}

/**
 * Derive the public `<scheme>://<host>` origin from incoming headers.
 * Never trusts container bind hosts like `0.0.0.0` when `Host` headers exist.
 */
export function getRequestOrigin(headersList, fallbackUrl) {
  let fallbackProto = 'http';
  let fallbackHost = '';

  if (fallbackUrl) {
    try {
      const parsed = new URL(fallbackUrl);
      const scheme = parsed.protocol.replace(':', '').toLowerCase();
      if (scheme === 'http' || scheme === 'https') {
        fallbackProto = scheme;
      }
      if (parsed.host && !parsed.hostname.startsWith('0.0.0.0')) {
        fallbackHost = parsed.host;
      }
    } catch {
      // Ignore invalid fallback URL
    }
  }

  const rawProto = firstHeaderValue(
    readHeader(headersList, 'x-forwarded-proto')
  ).toLowerCase();
  const proto =
    rawProto === 'https' || rawProto === 'http' ? rawProto : fallbackProto;

  const forwardedHost = firstHeaderValue(
    readHeader(headersList, 'x-forwarded-host')
  );
  const directHost = firstHeaderValue(readHeader(headersList, 'host'));
  const host = forwardedHost || directHost || fallbackHost || 'localhost:3000';

  return `${proto}://${host}`;
}

/**
 * Return true when the external client connection uses HTTPS.
 */
export function isHttpsRequest(headersList, fallbackUrl) {
  return getRequestOrigin(headersList, fallbackUrl).startsWith('https://');
}
