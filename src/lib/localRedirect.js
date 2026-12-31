import { parseDirectives, parseManagedRouteSummary } from '@/lib/caddyParser';

const SKIP_DIRECTIVES = new Set([
  'forward_auth',
  'client_ip',
  'remote_ip',
  'trusted_proxies',
  'bind',
  'log',
  'header',
  'header_up',
  'header_down',
]);

/**
 * Validate a strict dotted-quad IPv4 address with no leading zeros.
 */
export function isValidIpv4(host) {
  if (typeof host !== 'string') return false;
  const parts = host.split('.');
  if (parts.length !== 4) return false;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return false;
    if (part.length > 1 && part.startsWith('0')) return false;
    const num = Number(part);
    if (!Number.isInteger(num) || num < 0 || num > 255) return false;
  }
  return true;
}

/**
 * Validate an IPv6 address literal (with or without surrounding brackets).
 */
export function isValidIpv6(host) {
  if (typeof host !== 'string') return false;
  const stripped =
    host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  if (!stripped || !stripped.includes(':')) return false;
  try {
    const parsed = new URL(`http://[${stripped}]`);
    return parsed.hostname.startsWith('[') && parsed.hostname.endsWith(']');
  } catch {
    return false;
  }
}

function isValidPort(portStr) {
  if (portStr === undefined || portStr === null || portStr === '') return true;
  if (!/^\d+$/.test(portStr)) return false;
  const num = Number(portStr);
  return Number.isInteger(num) && num >= 1 && num <= 65535;
}

/**
 * Validate and normalize a local IP input (with optional http/https scheme, port, and path).
 * Validates the raw IP authority BEFORE invoking `new URL()` so WHATWG URL coercion cannot
 * accept shorthand integers like `10.1` or `12345`.
 */
export function validateLocalIpInput(raw) {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) {
    return {
      ok: false,
      url: '',
      error: 'A valid local IP is required when Redirect locally is enabled.',
    };
  }

  if (/\s/.test(trimmed)) {
    return {
      ok: false,
      url: '',
      error:
        'Enter a valid IPv4 or IPv6 address (e.g. 10.0.0.4:8096 or http://10.0.0.4:8096).',
    };
  }

  let scheme = 'http';
  let remainder = trimmed;

  const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//);
  if (schemeMatch) {
    const foundScheme = schemeMatch[1].toLowerCase();
    if (foundScheme !== 'http' && foundScheme !== 'https') {
      return {
        ok: false,
        url: '',
        error: 'Local IP must use http:// or https:// (or omit the scheme).',
      };
    }
    scheme = foundScheme;
    remainder = trimmed.slice(schemeMatch[0].length);
  } else if (trimmed.startsWith('[')) {
    scheme = 'http';
    remainder = trimmed;
  } else if (
    /^[0-9a-fA-F:]+$/.test(trimmed) &&
    (trimmed.match(/:/g) || []).length >= 2 &&
    isValidIpv6(trimmed)
  ) {
    scheme = 'http';
    remainder = `[${trimmed}]`;
  } else if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return {
      ok: false,
      url: '',
      error: 'Local IP must use http:// or https:// (or omit the scheme).',
    };
  }

  // Split authority from optional path/query/hash
  let splitIdx = -1;
  for (let i = 0; i < remainder.length; i += 1) {
    const ch = remainder[i];
    if (ch === '/' || ch === '?' || ch === '#') {
      splitIdx = i;
      break;
    }
  }
  const authority = splitIdx === -1 ? remainder : remainder.slice(0, splitIdx);
  const suffix = splitIdx === -1 ? '' : remainder.slice(splitIdx);

  if (!authority || authority.includes('@')) {
    return {
      ok: false,
      url: '',
      error:
        'Enter a valid IPv4 or IPv6 address (e.g. 10.0.0.4:8096 or http://10.0.0.4:8096).',
    };
  }

  if (authority.startsWith('[')) {
    const v6Match = authority.match(/^\[([^\]]+)\](?::(\d+))?$/);
    if (!v6Match || !isValidIpv6(v6Match[1]) || !isValidPort(v6Match[2])) {
      return {
        ok: false,
        url: '',
        error:
          'Enter a valid IPv4 or IPv6 address (e.g. 10.0.0.4:8096 or http://10.0.0.4:8096).',
      };
    }
  } else {
    const v4Match = authority.match(/^([^:]+)(?::(\d+))?$/);
    if (!v4Match || !isValidIpv4(v4Match[1]) || !isValidPort(v4Match[2])) {
      return {
        ok: false,
        url: '',
        error:
          'Enter a valid IPv4 or IPv6 address (e.g. 10.0.0.4:8096 or http://10.0.0.4:8096).',
      };
    }
  }

  const candidate = `${scheme.toLowerCase()}://${authority}${suffix}`;
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      ok: false,
      url: '',
      error:
        'Enter a valid IPv4 or IPv6 address (e.g. 10.0.0.4:8096 or http://10.0.0.4:8096).',
    };
  }

  const url =
    suffix === '' ? `${parsed.protocol}//${parsed.host}` : parsed.toString();

  return { ok: true, url, error: '' };
}

function stripQuotes(token) {
  if (typeof token !== 'string') return '';
  let value = token.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith('`') && value.endsWith('`'))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

function detectBlockUsesTls(directives = [], insideReverseProxy = false) {
  for (const dir of directives) {
    const name = String(dir?.name || '').toLowerCase();
    if (SKIP_DIRECTIVES.has(name)) continue;

    if (
      name === 'import' &&
      Array.isArray(dir.args) &&
      dir.args.some((arg) => /tls_insecure/i.test(stripQuotes(arg)))
    ) {
      return true;
    }

    if (
      name === 'transport' &&
      Array.isArray(dir.args) &&
      stripQuotes(dir.args[0] || '').toLowerCase() === 'http' &&
      Array.isArray(dir.children) &&
      dir.children.some((child) => {
        const cn = String(child?.name || '').toLowerCase();
        return cn === 'tls' || cn === 'tls_insecure_skip_verify';
      })
    ) {
      return true;
    }

    if (insideReverseProxy && name === 'tls_insecure_skip_verify') {
      return true;
    }

    if (Array.isArray(dir.children) && dir.children.length > 0) {
      if (
        detectBlockUsesTls(
          dir.children,
          insideReverseProxy || name === 'reverse_proxy'
        )
      ) {
        return true;
      }
    }
  }
  return false;
}

function tryParseUpstreamToken(rawToken, preferHttps) {
  let cleaned = stripQuotes(rawToken);
  if (!cleaned) return null;
  if (
    cleaned.startsWith('{') ||
    cleaned.startsWith('@') ||
    cleaned.startsWith('/') ||
    cleaned.startsWith('-')
  ) {
    return null;
  }

  let hadExplicitScheme = false;
  if (/^h2c:\/\//i.test(cleaned)) {
    cleaned = `http://${cleaned.slice('h2c://'.length)}`;
    hadExplicitScheme = true;
  } else if (/^https?:\/\//i.test(cleaned)) {
    hadExplicitScheme = true;
  }

  const res = validateLocalIpInput(cleaned);
  if (!res.ok) return null;

  if (!hadExplicitScheme && preferHttps && res.url.startsWith('http://')) {
    return `https://${res.url.slice('http://'.length)}`;
  }
  return res.url;
}

/**
 * Attempt to parse an upstream local IP address from a Caddy site block (or bare directives).
 * Returns a normalized `http(s)://...` URL string or `null` if no valid IP is found.
 */
export function extractLocalIpFromCaddyConfig(caddyConfig) {
  if (typeof caddyConfig !== 'string' || !caddyConfig.trim()) {
    return null;
  }

  const summary = parseManagedRouteSummary(caddyConfig);
  const topDirectives =
    summary.blocks.length > 0
      ? summary.blocks.flatMap((b) => b.directives || [])
      : parseDirectives(caddyConfig, 1);

  if (!topDirectives.length) return null;

  const blockUsesTls = detectBlockUsesTls(topDirectives, false);
  const p1 = [];
  const p2 = [];
  const p3 = [];

  function visit(directives) {
    for (const dir of directives) {
      const name = String(dir?.name || '').toLowerCase();
      if (SKIP_DIRECTIVES.has(name)) continue;

      if (name === 'reverse_proxy') {
        const localPreferTls =
          blockUsesTls || detectBlockUsesTls(dir.children || [], true);

        for (const arg of dir.args || []) {
          const hit = tryParseUpstreamToken(arg, localPreferTls);
          if (hit) {
            p1.push(hit);
            break;
          }
        }

        if (Array.isArray(dir.children)) {
          for (const child of dir.children) {
            if (String(child?.name || '').toLowerCase() === 'to') {
              for (const arg of child.args || []) {
                const hit = tryParseUpstreamToken(arg, localPreferTls);
                if (hit) {
                  p1.push(hit);
                  break;
                }
              }
            }
          }
        }
        continue;
      }

      if (name === 'import') {
        const importArgs = Array.isArray(dir.args) ? dir.args.slice(1) : [];
        for (const arg of importArgs) {
          const hit = tryParseUpstreamToken(arg, blockUsesTls);
          if (hit) {
            p2.push(hit);
            break;
          }
        }
        continue;
      }

      if (name === 'redir') {
        for (const arg of dir.args || []) {
          const hit = tryParseUpstreamToken(arg, false);
          if (hit) {
            p3.push(hit);
            break;
          }
        }
        continue;
      }

      if (Array.isArray(dir.children) && dir.children.length > 0) {
        visit(dir.children);
      }
    }
  }

  visit(topDirectives);

  return p1[0] || p2[0] || p3[0] || null;
}

/**
 * Return true when an app is local-only (no active Caddy route), whether from
 * `redirect_locally` being enabled or Caddy being disabled / lacking a site block.
 */
export function isAppLocalOnly(app) {
  if (!app) return false;
  if (app.caddy_enabled !== undefined || app.caddy_config !== undefined) {
    const hasActiveCaddy =
      !(app.redirect_locally === true || app.redirect_locally === 1) &&
      (app.caddy_enabled === true || app.caddy_enabled === 1) &&
      typeof app.caddy_config === 'string' &&
      app.caddy_config.trim().length > 0;
    return !hasActiveCaddy;
  }
  return Boolean(app.is_local_only);
}

/**
 * Resolve the effective shortcut URL for an app: when `redirect_locally` is enabled
 * and `local_ip` is valid, return the normalized local URL; otherwise return `app.url`.
 */
export function resolveAppShortcutUrl(app) {
  if (app?.redirect_locally) {
    const validated = validateLocalIpInput(app.local_ip);
    if (validated.ok) return validated.url;
  }
  return app?.url || '';
}
