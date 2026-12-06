import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { DEFAULT_DOCKER_HOST, getDockerSettings } from '@/lib/db';

const DOCKER_LIST_TIMEOUT_MS = 5_000;
const DOCKER_INSPECT_TIMEOUT_MS = 3_000;
const MAX_RESPONSE_BYTES = 32 * 1024 * 1024; // 32 MB

function getProcessIdentity() {
  const uid = typeof process.getuid === 'function' ? process.getuid() : null;
  const gid = typeof process.getgid === 'function' ? process.getgid() : null;
  let groups = [];
  if (typeof process.getgroups === 'function') {
    try {
      groups = process.getgroups();
    } catch {
      groups = [];
    }
  }
  return { uid, gid, groups };
}

/**
 * Parse a Docker socket path or TCP/HTTP(S) endpoint.
 * Accepts `/var/run/docker.sock`, `unix:///var/run/docker.sock`,
 * `tcp://host:2375`, `http://docker-proxy:2375`, `https://...`, or Windows pipes.
 */
export function resolveDockerEndpoint(rawHost) {
  let value = typeof rawHost === 'string' ? rawHost.trim() : '';
  if (!value) {
    try {
      value = getDockerSettings().effectiveHost;
    } catch {
      value =
        (process.env.DOCKER_SOCKET || process.env.DOCKER_HOST || '').trim() ||
        DEFAULT_DOCKER_HOST;
    }
  }

  if (/^unix:/i.test(value)) {
    let socketPath = value.replace(/^unix:\/\//i, '');
    if (socketPath === value) socketPath = value.replace(/^unix:/i, '');
    socketPath = socketPath.trim();
    if (!socketPath) {
      return {
        kind: 'invalid',
        display: value,
        error: 'Docker Unix socket path is empty.',
      };
    }
    return { kind: 'unix', socketPath, display: socketPath };
  }

  if (/^npipe:/i.test(value)) {
    const pipePath = value.replace(/^npipe:\/\//i, '').replace(/\//g, '\\');
    return { kind: 'unix', socketPath: pipePath, display: pipePath };
  }

  if (/^(\/|\\\\\.\\pipe\\)/i.test(value)) {
    return { kind: 'unix', socketPath: value, display: value };
  }

  let urlText = value;
  if (/^tcp:\/\//i.test(urlText)) {
    urlText = urlText.replace(/^tcp:\/\//i, 'http://');
  }

  if (/^https?:\/\//i.test(urlText)) {
    try {
      const parsed = new URL(urlText);
      const basePath = parsed.pathname.replace(/\/+$/, '');
      return {
        kind: 'http',
        url: parsed,
        basePath,
        display: `${parsed.origin}${basePath}`,
      };
    } catch {
      return {
        kind: 'invalid',
        display: value,
        error: `Invalid Docker endpoint URL "${value}".`,
      };
    }
  }

  // Treat any other bare path (e.g. relative socket path) as a Unix socket
  return { kind: 'unix', socketPath: value, display: value };
}

export function inspectSocketDiagnostics(socketPath) {
  const proc = getProcessIdentity();

  if (/^\\\\\.\\pipe\\/i.test(socketPath)) {
    return {
      path: socketPath,
      exists: null,
      isSocket: true,
      process: proc,
    };
  }

  let stat;
  try {
    stat = fs.statSync(/*turbopackIgnore: true*/ socketPath);
  } catch (err) {
    if (err?.code === 'ENOENT') {
      return {
        path: socketPath,
        exists: false,
        isSocket: false,
        errorCode: 'ENOENT',
        process: proc,
        hint: `Socket not found at ${socketPath}. Mount "- /var/run/docker.sock:/var/run/docker.sock:ro" in docker-compose.yml or point to a Docker Socket Proxy URL (e.g. http://docker-proxy:2375).`,
      };
    }
    return {
      path: socketPath,
      exists: false,
      isSocket: false,
      errorCode: err?.code || 'STAT_ERROR',
      process: proc,
      hint: `Cannot stat ${socketPath} (${err?.code || err?.message}). Check volume mount and parent directory permissions.`,
    };
  }

  const mode = `0${(stat.mode & 0o777).toString(8)}`;
  const isSocket = stat.isSocket();
  const base = {
    path: socketPath,
    exists: true,
    isSocket,
    isDirectory: stat.isDirectory(),
    ownerUid: stat.uid,
    ownerGid: stat.gid,
    mode,
    process: proc,
  };

  if (!isSocket) {
    return {
      ...base,
      readable: false,
      writable: false,
      errorCode: 'ENOTSOCK',
      hint: stat.isDirectory()
        ? `${socketPath} is a directory instead of a Docker socket. Ensure /var/run/docker.sock exists on the host before starting the container.`
        : `${socketPath} exists but is not a Unix domain socket.`,
    };
  }

  let readable = false;
  let writable = false;
  try {
    fs.accessSync(/*turbopackIgnore: true*/ socketPath, fs.constants.R_OK);
    readable = true;
  } catch {
    readable = false;
  }
  try {
    fs.accessSync(/*turbopackIgnore: true*/ socketPath, fs.constants.W_OK);
    writable = true;
  } catch {
    writable = false;
  }

  if (!readable || !writable) {
    const groupText =
      proc.groups.length > 0 ? proc.groups.join(', ') : String(proc.gid ?? 'unknown');
    const gidHint =
      Number.isInteger(stat.gid) && stat.gid !== 0
        ? ` Add group_add: ["${stat.gid}"] to docker-compose.yml (or use a Docker Socket Proxy).`
        : ' Run a Docker Socket Proxy (e.g. tecnativa/docker-socket-proxy) or adjust the socket group on the host.';
    return {
      ...base,
      readable,
      writable,
      errorCode: 'EACCES',
      hint: `Permission denied on ${socketPath} (owner ${stat.uid}:${stat.gid}, mode ${mode}; LockePortal runs as UID ${proc.uid ?? 'unknown'}, groups: ${groupText}).${gidHint}`,
    };
  }

  return {
    ...base,
    readable,
    writable,
    errorCode: null,
    hint: null,
  };
}

function formatTransportError(err, endpoint, diagnostics) {
  const code = err?.code || 'REQUEST_ERROR';
  if (code === 'ENOENT' && endpoint.kind === 'unix') {
    return {
      error: `Docker socket not found at ${endpoint.socketPath}.`,
      errorCode: 'ENOENT',
      hint:
        diagnostics?.hint ||
        `Mount "- /var/run/docker.sock:/var/run/docker.sock:ro" in docker-compose.yml or configure a Docker Socket Proxy URL.`,
    };
  }
  if (code === 'EACCES' && endpoint.kind === 'unix') {
    return {
      error: `Permission denied connecting to Docker socket ${endpoint.socketPath}.`,
      errorCode: 'EACCES',
      hint:
        diagnostics?.hint ||
        `LockePortal runs as non-root UID 1001. Add the host docker group GID under group_add in docker-compose.yml.`,
    };
  }
  if (code === 'ECONNREFUSED') {
    return {
      error: `Connection refused by Docker endpoint ${endpoint.display}.`,
      errorCode: 'ECONNREFUSED',
      hint:
        endpoint.kind === 'unix'
          ? 'Verify the Docker daemon is running on the host.'
          : 'Verify the Docker TCP API or socket proxy is running and reachable from the LockePortal container.',
    };
  }
  if (code === 'ENOTFOUND') {
    return {
      error: `Could not resolve Docker host at ${endpoint.display}.`,
      errorCode: 'ENOTFOUND',
      hint: 'Check the hostname and Docker network configuration.',
    };
  }
  return {
    error: `Docker API request failed (${endpoint.display}): ${err?.message || code}.`,
    errorCode: code,
    hint: diagnostics?.hint || null,
  };
}

function dockerRequest(
  reqPath,
  { host, timeoutMs = DOCKER_LIST_TIMEOUT_MS } = {}
) {
  const endpoint = resolveDockerEndpoint(host);
  if (endpoint.kind === 'invalid') {
    return Promise.resolve({
      ok: false,
      status: 0,
      data: null,
      endpoint,
      error: endpoint.error,
      errorCode: 'INVALID_ENDPOINT',
      hint: 'Use a Unix socket path (e.g. /var/run/docker.sock) or HTTP/TCP URL (e.g. http://docker-proxy:2375).',
    });
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve({ endpoint, ...value });
    };

    const isHttps = endpoint.kind === 'http' && endpoint.url.protocol === 'https:';
    const transport = isHttps ? https : http;
    const options =
      endpoint.kind === 'unix'
        ? {
            socketPath: endpoint.socketPath,
            path: reqPath,
            method: 'GET',
            timeout: timeoutMs,
            headers: {
              Host: 'localhost',
              Accept: 'application/json',
            },
          }
        : {
            hostname: endpoint.url.hostname,
            port: endpoint.url.port || (isHttps ? 443 : 80),
            path: `${endpoint.basePath}${reqPath}`,
            method: 'GET',
            timeout: timeoutMs,
            headers: {
              Accept: 'application/json',
            },
          };

    const req = transport.request(options, (res) => {
      const chunks = [];
      let totalBytes = 0;
      let truncated = false;

      res.on('data', (chunk) => {
        totalBytes += chunk.length;
        if (totalBytes <= MAX_RESPONSE_BYTES) {
          chunks.push(chunk);
        } else {
          truncated = true;
        }
      });

      res.on('error', (err) => {
        const diagnostics =
          endpoint.kind === 'unix'
            ? inspectSocketDiagnostics(endpoint.socketPath)
            : null;
        const formatted = formatTransportError(err, endpoint, diagnostics);
        finish({ ok: false, status: 0, data: null, diagnostics, ...formatted });
      });

      res.on('end', () => {
        if (truncated) {
          finish({
            ok: false,
            status: res.statusCode || 0,
            data: null,
            error: 'Docker API response exceeded maximum allowed size.',
            errorCode: 'RESPONSE_TOO_LARGE',
          });
          return;
        }

        const raw = Buffer.concat(chunks).toString('utf8');
        let data = null;
        if (raw) {
          try {
            data = JSON.parse(raw);
          } catch {
            finish({
              ok: false,
              status: res.statusCode || 0,
              data: null,
              error: `Unexpected non-JSON response from Docker endpoint (HTTP ${res.statusCode || 0}).`,
              errorCode: 'INVALID_JSON',
            });
            return;
          }
        }

        const status = res.statusCode || 0;
        if (status >= 200 && status < 300) {
          finish({ ok: true, status, data });
        } else {
          const apiMsg =
            typeof data?.message === 'string' && data.message.trim()
              ? data.message.trim()
              : raw.trim().slice(0, 200);
          finish({
            ok: false,
            status,
            data,
            error: apiMsg
              ? `Docker API HTTP ${status}: ${apiMsg}`
              : `Docker API returned HTTP ${status}.`,
            errorCode: `HTTP_${status}`,
            hint:
              status === 403
                ? 'The Docker socket proxy denied this endpoint. Ensure CONTAINERS=1 is enabled on the proxy.'
                : null,
          });
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      finish({
        ok: false,
        status: 0,
        data: null,
        error: `Docker API timed out after ${timeoutMs}ms (${endpoint.display}).`,
        errorCode: 'TIMEOUT',
        hint: 'Check that the Docker daemon or proxy is responsive and reachable.',
      });
    });

    req.on('error', (err) => {
      const diagnostics =
        endpoint.kind === 'unix'
          ? inspectSocketDiagnostics(endpoint.socketPath)
          : null;
      const formatted = formatTransportError(err, endpoint, diagnostics);
      finish({ ok: false, status: 0, data: null, diagnostics, ...formatted });
    });

    req.end();
  });
}

function normalizeContainerListItem(item) {
  const rawName = Array.isArray(item?.Names) ? item.Names[0] : '';
  const name = String(rawName || '').replace(/^\/+/, '').trim();
  if (!name) return null;

  const state = typeof item?.State === 'string' ? item.State : 'unknown';
  const status = typeof item?.Status === 'string' ? item.Status : '';
  let health = null;
  if (/\(unhealthy\)/i.test(status)) health = 'unhealthy';
  else if (/\(healthy\)/i.test(status)) health = 'healthy';
  else if (/\(health:\s*starting\)/i.test(status)) health = 'starting';

  return {
    id: typeof item?.Id === 'string' ? item.Id.slice(0, 12) : '',
    name,
    state,
    status,
    health,
    image: typeof item?.Image === 'string' ? item.Image : '',
  };
}

/**
 * List all Docker containers from the configured Docker socket or HTTP/TCP endpoint.
 */
export async function listDockerContainers({ host } = {}) {
  const res = await dockerRequest('/containers/json?all=true', {
    host,
    timeoutMs: DOCKER_LIST_TIMEOUT_MS,
  });

  if (!res.ok || !Array.isArray(res.data)) {
    const diagnostics =
      res.diagnostics ||
      (res.endpoint?.kind === 'unix'
        ? inspectSocketDiagnostics(res.endpoint.socketPath)
        : null);
    return {
      available: false,
      containers: [],
      endpoint: res.endpoint?.display || '',
      error: res.error || 'Docker socket unavailable.',
      errorCode: res.errorCode || 'UNAVAILABLE',
      hint: res.hint || diagnostics?.hint || null,
      diagnostics,
    };
  }

  const containers = res.data
    .map(normalizeContainerListItem)
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    available: true,
    containers,
    endpoint: res.endpoint?.display || '',
    error: null,
    errorCode: null,
    hint: null,
  };
}

/**
 * Run a full Docker connection & container detection test for Settings -> Docker.
 */
export async function testDockerConnection({ host } = {}) {
  const started = Date.now();
  const endpoint = resolveDockerEndpoint(host);

  if (endpoint.kind === 'invalid') {
    return {
      ok: false,
      available: false,
      endpoint: endpoint.display,
      endpointKind: 'invalid',
      version: null,
      containers: [],
      counts: { total: 0, running: 0, stopped: 0, unhealthy: 0 },
      error: endpoint.error,
      errorCode: 'INVALID_ENDPOINT',
      hint: 'Use a Unix socket path (e.g. /var/run/docker.sock) or HTTP/TCP URL (e.g. http://docker-proxy:2375).',
      diagnostics: null,
      latencyMs: Date.now() - started,
    };
  }

  const diagnostics =
    endpoint.kind === 'unix'
      ? inspectSocketDiagnostics(endpoint.socketPath)
      : { endpoint: endpoint.display, process: getProcessIdentity() };

  const [listRes, versionRes] = await Promise.all([
    dockerRequest('/containers/json?all=true', {
      host: endpoint.kind === 'unix' ? endpoint.socketPath : endpoint.display,
      timeoutMs: DOCKER_LIST_TIMEOUT_MS,
    }),
    dockerRequest('/version', {
      host: endpoint.kind === 'unix' ? endpoint.socketPath : endpoint.display,
      timeoutMs: DOCKER_LIST_TIMEOUT_MS,
    }),
  ]);

  const latencyMs = Date.now() - started;

  const version =
    versionRes.ok && versionRes.data && typeof versionRes.data === 'object'
      ? {
          version: versionRes.data.Version || '',
          apiVersion: versionRes.data.ApiVersion || '',
          os: versionRes.data.Os || '',
          arch: versionRes.data.Arch || '',
        }
      : null;

  if (!listRes.ok || !Array.isArray(listRes.data)) {
    return {
      ok: false,
      available: false,
      endpoint: endpoint.display,
      endpointKind: endpoint.kind,
      version,
      containers: [],
      counts: { total: 0, running: 0, stopped: 0, unhealthy: 0 },
      error: listRes.error || 'Could not list Docker containers.',
      errorCode: listRes.errorCode || diagnostics?.errorCode || 'UNAVAILABLE',
      hint: listRes.hint || diagnostics?.hint || null,
      diagnostics,
      latencyMs,
    };
  }

  const containers = listRes.data
    .map(normalizeContainerListItem)
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));

  const counts = containers.reduce(
    (acc, c) => {
      acc.total += 1;
      if (c.state === 'running') acc.running += 1;
      else acc.stopped += 1;
      if (c.health === 'unhealthy') acc.unhealthy += 1;
      return acc;
    },
    { total: 0, running: 0, stopped: 0, unhealthy: 0 }
  );

  return {
    ok: true,
    available: true,
    endpoint: endpoint.display,
    endpointKind: endpoint.kind,
    version,
    containers,
    counts,
    error: null,
    errorCode: null,
    hint: null,
    diagnostics,
    latencyMs,
  };
}

/**
 * Inspect a single container's running and health state.
 */
export async function inspectDockerContainer(name, { host } = {}) {
  const cleanName = String(name || '').replace(/^\/+/, '').trim();
  if (!cleanName) {
    return { status: 'offline', latency: null, detail: 'Missing container name' };
  }

  const started = Date.now();
  const res = await dockerRequest(
    `/containers/${encodeURIComponent(cleanName)}/json`,
    { host, timeoutMs: DOCKER_INSPECT_TIMEOUT_MS }
  );
  const latency = Date.now() - started;

  if (!res.ok) {
    if (res.status === 404) {
      return { status: 'offline', latency, detail: 'Container not found' };
    }
    // Fallback for restricted Docker socket proxies that allow /containers/json but block /containers/{id}/json
    if (res.status === 403) {
      const list = await listDockerContainers({ host });
      if (list.available) {
        const match = list.containers.find(
          (c) =>
            c.name === cleanName ||
            (c.id && c.id.toLowerCase() === cleanName.toLowerCase())
        );
        if (!match) {
          return {
            status: 'offline',
            latency: Date.now() - started,
            detail: 'Container not found',
          };
        }
        if (match.state !== 'running') {
          return {
            status: 'offline',
            latency: Date.now() - started,
            detail: match.state === 'restarting' ? 'Restarting' : 'Stopped',
          };
        }
        if (match.health === 'unhealthy') {
          return {
            status: 'offline',
            latency: Date.now() - started,
            detail: 'Unhealthy',
          };
        }
        return {
          status: 'online',
          latency: Date.now() - started,
          detail: match.health === 'starting' ? 'Starting' : 'Running',
        };
      }
    }
    return {
      status: 'offline',
      latency: null,
      detail:
        res.error || (res.status ? `HTTP ${res.status}` : 'Socket unavailable'),
    };
  }

  const state = res.data?.State || {};
  const health = state.Health?.Status;
  if (state.Restarting === true) {
    return { status: 'offline', latency, detail: 'Restarting' };
  }
  if (state.Paused === true) {
    return { status: 'offline', latency, detail: 'Paused' };
  }
  if (state.Running !== true) {
    return { status: 'offline', latency, detail: 'Stopped' };
  }
  if (health === 'unhealthy') {
    return { status: 'offline', latency, detail: 'Unhealthy' };
  }

  return {
    status: 'online',
    latency,
    detail: health === 'starting' ? 'Starting' : 'Running',
  };
}
