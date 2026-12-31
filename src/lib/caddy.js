import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { getDataDir } from '@/lib/crypto';
import {
  DEFAULT_CADDY_ADMIN_URL,
  DEFAULT_CADDY_FILE_PATH,
  getCaddySettings,
  listActiveCaddyApps,
} from '@/lib/db';

export const MANAGED_ROUTES_MARKER =
  '# --- MANAGED ROUTES (DO NOT EDIT BELOW THIS LINE) ---';
const LEGACY_MARKERS = [
  '# --- MANAGED APP ROUTES (DO NOT EDIT BELOW THIS LINE) ---',
  '# --- MANAGED APP ROUTES ---',
];
const REQUEST_TIMEOUT_MS = 10_000;

let deployLock = Promise.resolve();
function withCaddyLock(fn) {
  const run = deployLock.then(() => fn());
  deployLock = run.catch(() => {});
  return run;
}

export class CaddyApiError extends Error {
  constructor(
    message,
    { status = 502, code = 'CADDY_API_ERROR', errors = [], warnings = [], raw = '' } = {}
  ) {
    super(message);
    this.name = 'CaddyApiError';
    this.status = status;
    this.code = code;
    this.errors = errors;
    this.warnings = warnings;
    this.raw = raw;
  }
}

function isManagedMarkerLine(line) {
  const trimmed = line.trim();
  return (
    trimmed === MANAGED_ROUTES_MARKER || LEGACY_MARKERS.includes(trimmed)
  );
}

/**
 * Extract the Base Caddyfile above the managed routes marker.
 */
export function stripManagedRoutes(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const lines = cleaned.split('\n');
  const index = lines.findIndex(isManagedMarkerLine);
  if (index === -1) return cleaned;
  return lines.slice(0, index).join('\n').trimEnd();
}

function normalizeBaseText(content) {
  const cleaned = stripManagedRoutes(String(content ?? '')).replace(/\r\n/g, '\n');
  return cleaned.trim() ? `${cleaned.trimEnd()}\n` : '';
}

/**
 * Compile the single Caddyfile strictly from scratch:
 * Base section + active enabled app routes (or Base alone when zero routes are active).
 */
export function compileCaddyfile(baseCaddyfile = '', activeApps = []) {
  const cleanBase = stripManagedRoutes(baseCaddyfile).trimEnd();
  const routes = (Array.isArray(activeApps) ? activeApps : [])
    .filter(
      (app) =>
        app?.enabled !== false &&
        app?.enabled !== 0 &&
        app?.redirect_locally !== true &&
        app?.redirect_locally !== 1 &&
        (app?.caddy_enabled === true || app?.caddy_enabled === 1) &&
        typeof app?.caddy_config === 'string' &&
        app.caddy_config.trim().length > 0
    )
    .sort((a, b) => {
      const orderDiff = (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0);
      if (orderDiff !== 0) return orderDiff;
      return (Number(a.id) || 0) - (Number(b.id) || 0);
    });

  const blocks = routes.map((route) =>
    route.caddy_config.replace(/\r\n/g, '\n').trim()
  );

  const sections = [];
  if (cleanBase) sections.push(cleanBase);
  if (blocks.length > 0) {
    sections.push(`${MANAGED_ROUTES_MARKER}\n\n${blocks.join('\n\n')}`);
  }

  return sections.length ? `${sections.join('\n\n')}\n` : '';
}

/**
 * Parse Caddy Admin API error/warning responses into structured items.
 */
export function parseCaddyErrors(rawResponse) {
  let text = typeof rawResponse === 'string' ? rawResponse.trim() : '';
  const warnings = [];
  const errors = [];

  if (!text) return { errors, warnings };

  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed?.warnings)) {
      for (const warn of parsed.warnings) {
        const line =
          Number.isInteger(warn?.line) && warn.line > 0 ? warn.line : undefined;
        const msg = warn?.message || warn?.directive || JSON.stringify(warn);
        warnings.push({ message: String(msg), ...(line ? { line } : {}) });
      }
    }
    if (typeof parsed?.error === 'string') {
      text = parsed.error.trim();
    } else if (parsed?.result !== undefined) {
      return { errors, warnings };
    }
  } catch {
    // Plain text response
  }

  const extractLine = (lineText) => {
    const caddyMatch = lineText.match(/Caddyfile:(\d+)/i);
    if (caddyMatch) return Number.parseInt(caddyMatch[1], 10);
    const genericMatch = lineText.match(/\bline\s+(\d+)\b/i);
    if (genericMatch) return Number.parseInt(genericMatch[1], 10);
    return undefined;
  };

  for (const row of text
    .split('\n')
    .map((r) => r.trim())
    .filter(Boolean)) {
    const line = extractLine(row);
    if (/\bwarn(?:ing)?\b/i.test(row) && !/\berror\b/i.test(row)) {
      warnings.push({ message: row, ...(line ? { line } : {}) });
    } else {
      errors.push({ message: row, ...(line ? { line } : {}) });
    }
  }

  return { errors, warnings };
}

export function parseAdminEndpoint(rawUrl) {
  const value =
    typeof rawUrl === 'string' && rawUrl.trim()
      ? rawUrl.trim()
      : DEFAULT_CADDY_ADMIN_URL;

  if (/^unix:/i.test(value)) {
    let socketPath = value.replace(/^unix:\/\//i, '');
    if (socketPath === value) socketPath = value.replace(/^unix:/i, '');
    socketPath = socketPath.trim();
    if (!socketPath) {
      throw new CaddyApiError('Caddy Unix socket path is empty.', {
        status: 400,
        code: 'INVALID_ENDPOINT',
      });
    }
    return {
      kind: 'unix',
      socketPath,
      origin: 'http://localhost',
      origins: ['http://localhost'],
      display: `unix://${socketPath}`,
    };
  }

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new CaddyApiError(
      `Invalid Caddy Admin API endpoint "${value}". Use http(s)://host:port or unix:///path/to/admin.sock.`,
      { status: 400, code: 'INVALID_ENDPOINT' }
    );
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new CaddyApiError(
      `Unsupported Caddy endpoint scheme "${parsed.protocol}".`,
      { status: 400, code: 'INVALID_ENDPOINT' }
    );
  }

  const basePath = parsed.pathname.replace(/\/+$/, '');
  const host = parsed.hostname.toLowerCase();
  const port = parsed.port || (parsed.protocol === 'https:' ? '443' : '80');
  const isLoopback =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '[::1]';
  const wildcardOrigin = `${parsed.protocol}//0.0.0.0:${port}`;
  const localhostOrigin = `${parsed.protocol}//localhost:${port}`;
  const origins = isLoopback
    ? [parsed.origin, localhostOrigin, wildcardOrigin]
    : [wildcardOrigin, parsed.origin, localhostOrigin];

  return {
    kind: 'http',
    url: parsed,
    basePath,
    origin: origins[0],
    origins: [...new Set(origins)],
    display: parsed.origin + basePath,
  };
}

function sendOnce(
  endpoint,
  { method = 'GET', reqPath = '/', headers = {}, body = null, timeoutMs = REQUEST_TIMEOUT_MS }
) {
  return new Promise((resolve, reject) => {
    const isHttps =
      endpoint.kind === 'http' && endpoint.url.protocol === 'https:';
    const transport = isHttps ? https : http;
    const payload =
      body !== null && body !== undefined
        ? Buffer.from(String(body), 'utf8')
        : null;

    const requestHeaders = {
      Origin: endpoint.origin,
      ...headers,
      ...(payload ? { 'Content-Length': String(payload.byteLength) } : {}),
    };

    const options =
      endpoint.kind === 'unix'
        ? {
            socketPath: endpoint.socketPath,
            path: reqPath,
            method,
            headers: { Host: 'localhost', ...requestHeaders },
            timeout: timeoutMs,
          }
        : {
            hostname: endpoint.url.hostname,
            port: endpoint.url.port || (isHttps ? 443 : 80),
            path: `${endpoint.basePath}${reqPath}`,
            method,
            headers: requestHeaders,
            timeout: timeoutMs,
          };

    let settled = false;
    const done = (fn, value) => {
      if (settled) return;
      settled = true;
      fn(value);
    };

    const req = transport.request(options, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('error', (err) => done(reject, err));
      res.on('end', () => {
        done(resolve, {
          status: res.statusCode || 0,
          headers: res.headers,
          text: Buffer.concat(chunks).toString('utf8'),
        });
      });
    });

    req.on('timeout', () => {
      req.destroy();
      done(
        reject,
        new CaddyApiError(
          `Caddy Admin API timed out after ${timeoutMs}ms (${method} ${reqPath}).`,
          { status: 504, code: 'CADDY_TIMEOUT' }
        )
      );
    });

    req.on('error', (err) => done(reject, err));

    if (payload) req.write(payload);
    req.end();
  });
}

function formatTransportError(err, endpoint) {
  if (err instanceof CaddyApiError) return err;
  const code = err?.code || '';
  if (code === 'ECONNREFUSED') {
    return new CaddyApiError(
      `Could not connect to Caddy Admin API at ${endpoint.display} (connection refused).`,
      { status: 502, code: 'ECONNREFUSED' }
    );
  }
  if (code === 'ENOENT' && endpoint.kind === 'unix') {
    return new CaddyApiError(
      `Caddy Admin socket not found at ${endpoint.socketPath}.`,
      { status: 502, code: 'ENOENT' }
    );
  }
  if (code === 'EACCES' && endpoint.kind === 'unix') {
    return new CaddyApiError(
      `Permission denied connecting to Caddy Admin socket ${endpoint.socketPath}.`,
      { status: 502, code: 'EACCES' }
    );
  }
  if (code === 'ENOTFOUND') {
    return new CaddyApiError(
      `Could not resolve Caddy Admin host at ${endpoint.display}.`,
      { status: 502, code: 'ENOTFOUND' }
    );
  }
  return new CaddyApiError(
    `Caddy Admin API request failed (${endpoint.display}): ${err?.message || 'network error'}.`,
    { status: 502, code: code || 'NETWORK_ERROR' }
  );
}

async function requestCaddy(adminUrl, requestOptions, { idempotent = false } = {}) {
  const endpoint = parseAdminEndpoint(adminUrl);
  const originCandidates = endpoint.origins || [endpoint.origin];
  let lastResponse = null;

  for (let i = 0; i < originCandidates.length; i += 1) {
    const options = {
      ...requestOptions,
      headers: {
        Origin: originCandidates[i],
        ...(requestOptions.headers || {}),
      },
    };
    try {
      lastResponse = await sendOnce(endpoint, options);
    } catch (err) {
      if (idempotent && (err?.code === 'ECONNRESET' || err?.code === 'EPIPE')) {
        try {
          lastResponse = await sendOnce(endpoint, options);
        } catch (retryErr) {
          throw formatTransportError(retryErr, endpoint);
        }
      } else {
        throw formatTransportError(err, endpoint);
      }
    }
    const rejected =
      lastResponse.status === 403 &&
      /not allowed to access from origin/i.test(lastResponse.text || '');
    if (!rejected) return lastResponse;
  }

  return lastResponse;
}

export async function testCaddyConnection(adminUrl) {
  const res = await requestCaddy(
    adminUrl,
    {
      method: 'GET',
      reqPath: '/config/',
      headers: { Accept: 'application/json' },
    },
    { idempotent: true }
  );

  if (res.status < 200 || res.status >= 300) {
    const { errors, warnings } = parseCaddyErrors(res.text);
    const detail = errors[0]?.message || `HTTP ${res.status}`;
    throw new CaddyApiError(
      `Caddy Admin API returned HTTP ${res.status}: ${detail}`,
      {
        status: res.status >= 400 && res.status < 500 ? res.status : 502,
        code: 'CADDY_HTTP_ERROR',
        errors,
        warnings,
        raw: res.text,
      }
    );
  }

  let config = null;
  try {
    config = res.text ? JSON.parse(res.text) : null;
  } catch {
    config = null;
  }

  const servers =
    config?.apps?.http?.servers && typeof config.apps.http.servers === 'object'
      ? Object.keys(config.apps.http.servers)
      : [];

  return {
    ok: true,
    serversCount: servers.length,
    message: servers.length
      ? `Connected to Caddy Admin API (${servers.length} HTTP ${servers.length === 1 ? 'server' : 'servers'} active).`
      : 'Connected to Caddy Admin API.',
  };
}

export async function adaptCaddyfile(caddyfileContent, adminUrl) {
  const res = await requestCaddy(
    adminUrl,
    {
      method: 'POST',
      reqPath: '/adapt',
      headers: {
        'Content-Type': 'text/caddyfile',
        Accept: 'application/json',
      },
      body: caddyfileContent,
    },
    { idempotent: true }
  );

  if (res.status < 200 || res.status >= 300) {
    const { errors, warnings } = parseCaddyErrors(res.text);
    const summary =
      errors[0]?.message || `Caddyfile validation failed (HTTP ${res.status}).`;
    throw new CaddyApiError(summary, {
      status: 422,
      code: 'CADDY_ADAPT_FAILED',
      errors: errors.length ? errors : [{ message: summary }],
      warnings,
      raw: res.text,
    });
  }

  const { warnings } = parseCaddyErrors(res.text);
  return { ok: true, warnings };
}

export async function loadCaddyfile(caddyfileContent, adminUrl) {
  const res = await requestCaddy(
    adminUrl,
    {
      method: 'POST',
      reqPath: '/load',
      headers: {
        'Content-Type': 'text/caddyfile',
        'Cache-Control': 'must-revalidate',
        Accept: 'application/json',
      },
      body: caddyfileContent,
    },
    { idempotent: false }
  );

  if (res.status < 200 || res.status >= 300) {
    const { errors, warnings } = parseCaddyErrors(res.text);
    const summary =
      errors[0]?.message || `Caddy reload failed (HTTP ${res.status}).`;
    throw new CaddyApiError(summary, {
      status: res.status === 400 ? 422 : 502,
      code: 'CADDY_LOAD_FAILED',
      errors: errors.length ? errors : [{ message: summary }],
      warnings,
      raw: res.text,
    });
  }

  return { ok: true };
}

function resolveCaddyPath(filePath) {
  const normalized =
    typeof filePath === 'string' && filePath.trim()
      ? filePath.trim()
      : DEFAULT_CADDY_FILE_PATH;
  return path.resolve(/*turbopackIgnore: true*/ normalized);
}

function statSafe(targetPath) {
  try {
    return fs.statSync(/*turbopackIgnore: true*/ targetPath);
  } catch {
    return null;
  }
}

function canWritePath(targetPath) {
  try {
    const stat = statSafe(targetPath);
    if (stat) {
      if (stat.isDirectory()) return false;
      fs.accessSync(targetPath, fs.constants.W_OK);
      return true;
    }
    fs.accessSync(path.dirname(targetPath), fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export function inspectCaddyfile(filePath = DEFAULT_CADDY_FILE_PATH) {
  const resolved = resolveCaddyPath(filePath);
  const stat = statSafe(resolved);
  const exists = Boolean(stat);
  const isDirectory = Boolean(stat?.isDirectory());
  const siblingBackup = `${resolved}.bak`;
  const fallbackBackup = path.join(getDataDir(), 'Caddyfile.bak');

  let backup = { path: siblingBackup, exists: false };
  for (const candidate of [siblingBackup, fallbackBackup]) {
    try {
      const backupStat = fs.statSync(/*turbopackIgnore: true*/ candidate);
      if (backupStat.isDirectory()) continue;
      backup = {
        path: candidate,
        exists: true,
        bytes: backupStat.size,
        modified: backupStat.mtime.toISOString(),
      };
      break;
    } catch {
      // Try next candidate
    }
  }

  return {
    path: resolved,
    exists,
    isDirectory,
    writable: isDirectory ? false : canWritePath(resolved),
    backup,
  };
}

export function readBaseCaddyfile(filePath = DEFAULT_CADDY_FILE_PATH) {
  const targetPath = resolveCaddyPath(filePath);
  const stat = statSafe(targetPath);

  if (!stat) {
    return {
      ok: true,
      path: targetPath,
      content: '',
      exists: false,
      isDirectory: false,
      writable: canWritePath(targetPath),
    };
  }

  if (stat.isDirectory()) {
    return {
      ok: false,
      status: 400,
      path: targetPath,
      content: '',
      exists: true,
      isDirectory: true,
      writable: false,
      error: `Caddyfile path ${targetPath} is a directory, not a file. Create the Caddyfile on disk before mounting or pointing to it.`,
    };
  }

  try {
    const raw = fs.readFileSync(targetPath, 'utf8');
    return {
      ok: true,
      path: targetPath,
      content: normalizeBaseText(raw),
      exists: true,
      isDirectory: false,
      writable: canWritePath(targetPath),
    };
  } catch (err) {
    return {
      ok: false,
      status: err?.code === 'EACCES' ? 403 : 500,
      path: targetPath,
      content: '',
      exists: true,
      isDirectory: false,
      writable: false,
      error: `Could not read Caddyfile at ${targetPath} (${err?.code || err?.message || 'read failed'}).`,
    };
  }
}

function writeBackupFile(targetPath, previousContent) {
  const siblingBackup = `${targetPath}.bak`;
  try {
    fs.writeFileSync(siblingBackup, previousContent, 'utf8');
    return siblingBackup;
  } catch {
    const fallbackBackup = path.join(getDataDir(), 'Caddyfile.bak');
    fs.mkdirSync(path.dirname(fallbackBackup), { recursive: true });
    fs.writeFileSync(fallbackBackup, previousContent, 'utf8');
    return fallbackBackup;
  }
}

function writeFileAtomically(targetPath, content) {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = path.join(
    dir,
    `.Caddyfile.tmp.${process.pid}.${Date.now()}`
  );
  try {
    fs.writeFileSync(tempPath, content, 'utf8');
    fs.renameSync(tempPath, targetPath);
  } catch {
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {
      // Ignore cleanup failure
    }
    // Single-file bind mounts in Docker cannot be renamed over; write directly
    fs.writeFileSync(targetPath, content, 'utf8');
  }
}

/**
 * Compile -> Backup (.bak) -> Atomic Write without reloading Caddy.
 */
export async function saveCompiledCaddyfile({
  baseCaddyfile = '',
  routes = [],
  filePath = DEFAULT_CADDY_FILE_PATH,
}) {
  return withCaddyLock(async () => {
    const targetPath = resolveCaddyPath(filePath);
    const stat = statSafe(targetPath);

    if (stat?.isDirectory()) {
      const dirMsg = `Caddyfile path ${targetPath} is a directory, not a file. Create the Caddyfile on disk before mounting or pointing to it.`;
      return {
        ok: false,
        status: 400,
        stage: 'write',
        error: dirMsg,
        errors: [{ message: dirMsg }],
        warnings: [],
      };
    }

    const baseText = normalizeBaseText(baseCaddyfile);
    const compiled = compileCaddyfile(baseText, routes);

    const targetExisted = Boolean(stat);
    let previousTarget = null;
    let backupPath = null;
    let written = false;

    try {
      if (targetExisted) {
        previousTarget = fs.readFileSync(targetPath, 'utf8');
      }
      if (!targetExisted || previousTarget !== compiled) {
        if (targetExisted && previousTarget !== null) {
          backupPath = writeBackupFile(targetPath, previousTarget);
        }
        writeFileAtomically(targetPath, compiled);
        written = true;
      }
    } catch (err) {
      const writeMsg = `Could not write Caddyfile at ${targetPath} (${err?.code || err?.message || 'write failed'}).`;
      return {
        ok: false,
        status: err?.code === 'EACCES' || err?.code === 'EROFS' ? 403 : 500,
        stage: 'write',
        error: writeMsg,
        errors: [{ message: writeMsg }],
        warnings: [],
        compiled,
      };
    }

    return {
      ok: true,
      written,
      compiled,
      baseCaddyfile: baseText,
      backupPath,
      warnings: [],
      file: inspectCaddyfile(targetPath),
    };
  });
}

/**
 * Compile -> Validate (/adapt) -> Backup (.bak) -> Atomic Write -> Live Reload (/load).
 */
export async function compileAndDeployCaddy({
  baseCaddyfile = undefined,
  routes = [],
  adminUrl,
  filePath = DEFAULT_CADDY_FILE_PATH,
}) {
  return withCaddyLock(async () => {
    const targetPath = resolveCaddyPath(filePath);

    let baseText;
    if (typeof baseCaddyfile === 'string') {
      baseText = normalizeBaseText(baseCaddyfile);
    } else {
      const loaded = readBaseCaddyfile(targetPath);
      if (!loaded.ok) {
        return {
          ok: false,
          status: loaded.status || 500,
          stage: 'read',
          error: loaded.error,
          errors: [{ message: loaded.error }],
          warnings: [],
        };
      }
      baseText = loaded.content;
    }

    const compiled = compileCaddyfile(baseText, routes);

    // 1. Validate via POST /adapt before touching disk
    let adaptWarnings = [];
    try {
      const adaptRes = await adaptCaddyfile(compiled, adminUrl);
      adaptWarnings = Array.isArray(adaptRes?.warnings) ? adaptRes.warnings : [];
    } catch (err) {
      return {
        ok: false,
        status: err?.status || 422,
        stage: 'adapt',
        error: err?.message || 'Caddyfile validation failed.',
        errors:
          Array.isArray(err?.errors) && err.errors.length
            ? err.errors
            : [{ message: err?.message || 'Caddyfile validation failed.' }],
        warnings: Array.isArray(err?.warnings) ? err.warnings : [],
        compiled,
      };
    }

    // 2. Backup previous Caddyfile and write new one (only when disk content differs)
    const stat = statSafe(targetPath);
    if (stat?.isDirectory()) {
      const dirMsg = `Caddyfile path ${targetPath} is a directory, not a file. Create the Caddyfile on disk before mounting or pointing to it.`;
      return {
        ok: false,
        status: 400,
        stage: 'write',
        error: dirMsg,
        errors: [{ message: dirMsg }],
        warnings: adaptWarnings,
        compiled,
      };
    }

    const targetExisted = Boolean(stat);
    let previousTarget = null;
    let backupPath = null;
    let wroteFile = false;

    try {
      if (targetExisted) {
        previousTarget = fs.readFileSync(targetPath, 'utf8');
      }
      if (!targetExisted || previousTarget !== compiled) {
        if (targetExisted && previousTarget !== null) {
          backupPath = writeBackupFile(targetPath, previousTarget);
        }
        writeFileAtomically(targetPath, compiled);
        wroteFile = true;
      }
    } catch (err) {
      const writeMsg = `Could not write Caddyfile at ${targetPath} (${err?.code || err?.message || 'write failed'}).`;
      return {
        ok: false,
        status: err?.code === 'EACCES' || err?.code === 'EROFS' ? 403 : 500,
        stage: 'write',
        error: writeMsg,
        errors: [{ message: writeMsg }],
        warnings: adaptWarnings,
        compiled,
      };
    }

    // 3. Reload via POST /load, rolling back on failure if we wrote to disk
    try {
      await loadCaddyfile(compiled, adminUrl);
    } catch (err) {
      let rolledBack = false;
      if (wroteFile) {
        try {
          if (targetExisted && previousTarget !== null) {
            fs.writeFileSync(targetPath, previousTarget, 'utf8');
          } else if (!targetExisted && fs.existsSync(targetPath)) {
            fs.unlinkSync(targetPath);
          }
          rolledBack = true;
        } catch {
          rolledBack = false;
        }
      }

      return {
        ok: false,
        status: err?.status || 502,
        stage: 'load',
        rolledBack,
        error: err?.message || 'Caddy reload failed.',
        errors:
          Array.isArray(err?.errors) && err.errors.length
            ? err.errors
            : [{ message: err?.message || 'Caddy reload failed.' }],
        warnings: [
          ...adaptWarnings,
          ...(Array.isArray(err?.warnings) ? err.warnings : []),
        ],
        compiled,
      };
    }

    return {
      ok: true,
      compiled,
      baseCaddyfile: baseText,
      backupPath,
      warnings: adaptWarnings,
      file: inspectCaddyfile(targetPath),
    };
  });
}

/**
 * Compile and reload Caddy using active routes in SQLite.
 */
export async function syncCaddyFromDb({
  baseCaddyfile = undefined,
  overrideApps = null,
  force = false,
} = {}) {
  const settings = getCaddySettings();
  if (!settings.enabled && !force) {
    return { ok: true, skipped: true };
  }
  const routes = Array.isArray(overrideApps)
    ? overrideApps
    : listActiveCaddyApps();

  return compileAndDeployCaddy({
    baseCaddyfile,
    routes,
    adminUrl: settings.adminUrl,
    filePath: settings.filePath,
  });
}
