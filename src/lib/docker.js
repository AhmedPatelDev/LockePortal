import http from 'node:http';

const DOCKER_SOCKET = process.env.DOCKER_SOCKET || '/var/run/docker.sock';
const DOCKER_TIMEOUT_MS = 2_000;

function dockerRequest(reqPath) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    const req = http.request(
      {
        socketPath: DOCKER_SOCKET,
        path: reqPath,
        method: 'GET',
        timeout: DOCKER_TIMEOUT_MS,
        headers: { Accept: 'application/json' },
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          if (body.length < 2_000_000) body += chunk;
        });
        res.on('error', () => finish({ ok: false, status: 0, data: null }));
        res.on('end', () => {
          try {
            const data = body ? JSON.parse(body) : null;
            finish({ ok: res.statusCode === 200, status: res.statusCode || 0, data });
          } catch {
            finish({ ok: false, status: res.statusCode || 0, data: null });
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      finish({ ok: false, status: 0, data: null, error: 'Timed out' });
    });
    req.on('error', () =>
      finish({ ok: false, status: 0, data: null, error: 'Socket unavailable' })
    );
    req.end();
  });
}

/**
 * List all Docker containers from `/var/run/docker.sock`.
 * Gracefully returns `{ available: false, containers: [] }` when unmounted.
 */
export async function listDockerContainers() {
  const res = await dockerRequest('/containers/json?all=true');
  if (!res.ok || !Array.isArray(res.data)) {
    return { available: false, containers: [] };
  }

  const containers = res.data
    .map((item) => {
      const rawName = Array.isArray(item?.Names) ? item.Names[0] : '';
      const name = String(rawName || '').replace(/^\/+/, '').trim();
      if (!name) return null;
      return {
        name,
        state: typeof item?.State === 'string' ? item.State : 'unknown',
        image: typeof item?.Image === 'string' ? item.Image : '',
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));

  return { available: true, containers };
}

/**
 * Inspect a single container's running and health state.
 */
export async function inspectDockerContainer(name) {
  const cleanName = String(name || '').trim();
  if (!cleanName) {
    return { status: 'offline', latency: null, detail: 'Missing container name' };
  }

  const started = Date.now();
  const res = await dockerRequest(
    `/containers/${encodeURIComponent(cleanName)}/json`
  );
  const latency = Date.now() - started;

  if (!res.ok) {
    if (res.status === 404) {
      return { status: 'offline', latency, detail: 'Container not found' };
    }
    return {
      status: 'offline',
      latency: null,
      detail: res.error || (res.status ? `HTTP ${res.status}` : 'Socket unavailable'),
    };
  }

  const state = res.data?.State || {};
  const health = state.Health?.Status;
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
