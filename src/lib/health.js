import net from 'node:net';
import { listApps } from '@/lib/db';
import { inspectDockerContainer } from '@/lib/docker';

export const HEALTH_POLL_INTERVAL_MS = 15_000;
const CHECK_TIMEOUT_MS = 2_500;

function getStore() {
  if (!globalThis.__lockeportalHealth) {
    globalThis.__lockeportalHealth = {
      cache: new Map(),
      pending: new Map(),
      timer: null,
      pollPromise: null,
      lastUpdated: null,
    };
  }
  return globalThis.__lockeportalHealth;
}

async function checkHttpTarget(url) {
  const attempt = async (method) => {
    const started = Date.now();
    const res = await fetch(url, {
      method,
      redirect: 'manual',
      headers: { 'user-agent': 'LockePortal' },
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    await res.body?.cancel?.();
    return { status: res.status, latency: Date.now() - started };
  };

  try {
    const head = await attempt('HEAD');
    if (head.status !== 405 && head.status !== 501) {
      return {
        status: head.status < 500 ? 'online' : 'offline',
        latency: head.latency,
        detail: `HTTP ${head.status}`,
      };
    }
  } catch {
    // Fall through to GET
  }

  try {
    const get = await attempt('GET');
    return {
      status: get.status < 500 ? 'online' : 'offline',
      latency: get.latency,
      detail: `HTTP ${get.status}`,
    };
  } catch {
    return { status: 'offline', latency: null, detail: 'Unreachable' };
  }
}

function checkTcpTarget(host, port) {
  return new Promise((resolve) => {
    const started = Date.now();
    const socket = net.connect({ host, port });
    let settled = false;
    const finish = (status, detail) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ status, latency: Date.now() - started, detail });
    };
    socket.setTimeout(CHECK_TIMEOUT_MS);
    socket.once('connect', () => finish('online', 'Connected'));
    socket.once('timeout', () => finish('offline', 'Timed out'));
    socket.once('error', () => finish('offline', 'Connection failed'));
  });
}

export async function checkHealthTarget(rawTarget) {
  const target = typeof rawTarget === 'string' ? rawTarget.trim() : '';
  if (!target) {
    return { status: 'unknown', latency: null, detail: '' };
  }

  if (/^docker:\/\//i.test(target)) {
    const containerName = target.replace(/^docker:\/\//i, '').trim();
    return inspectDockerContainer(containerName);
  }

  if (/^https?:\/\//i.test(target)) {
    return checkHttpTarget(target);
  }

  const colonIdx = target.lastIndexOf(':');
  if (colonIdx > 0 && target.indexOf(':') === colonIdx) {
    const host = target.slice(0, colonIdx).trim();
    const port = Number(target.slice(colonIdx + 1).trim());
    if (host && Number.isInteger(port) && port >= 1 && port <= 65535) {
      return checkTcpTarget(host, port);
    }
  }

  return { status: 'unknown', latency: null, detail: 'Unsupported health target' };
}

async function checkApp(app) {
  const store = getStore();
  const target = (app.health_check_url || '').trim();
  if (!target) return;

  const existing = store.cache.get(app.id);
  if (!existing || existing.target !== target) {
    store.cache.set(app.id, {
      target,
      status: 'unknown',
      latency: null,
      detail: 'Checking',
      checkedAt: 0,
    });
  }

  if (store.pending.has(app.id)) {
    return store.pending.get(app.id);
  }

  const promise = checkHealthTarget(target)
    .then((result) => {
      store.cache.set(app.id, {
        target,
        status: result.status || 'unknown',
        latency: Number.isFinite(result.latency) ? result.latency : null,
        detail: result.detail || '',
        checkedAt: Date.now(),
      });
    })
    .catch(() => {
      store.cache.set(app.id, {
        target,
        status: 'offline',
        latency: null,
        detail: 'Check error',
        checkedAt: Date.now(),
      });
    })
    .finally(() => {
      store.pending.delete(app.id);
    });

  store.pending.set(app.id, promise);
  return promise;
}

export function isHealthCheckActive(app) {
  return Boolean(
    app &&
      app.enabled !== false &&
      app.health_check_enabled !== false &&
      typeof app.health_check_url === 'string' &&
      app.health_check_url.trim().length > 0
  );
}

export async function triggerHealthPoll() {
  const store = getStore();
  if (store.pollPromise) return store.pollPromise;

  store.pollPromise = (async () => {
    const apps = listApps().filter(isHealthCheckActive);
    const activeIds = new Set(apps.map((a) => a.id));
    for (const id of [...store.cache.keys()]) {
      if (!activeIds.has(id)) {
        store.cache.delete(id);
      }
    }
    await Promise.allSettled(apps.map(checkApp));
    store.lastUpdated = Date.now();
  })()
    .catch((err) => {
      console.warn('Health check poll error:', err?.message || err);
    })
    .finally(() => {
      store.pollPromise = null;
    });

  return store.pollPromise;
}

export function startHealthPoller() {
  const store = getStore();
  if (!store.timer) {
    triggerHealthPoll();
    store.timer = setInterval(triggerHealthPoll, HEALTH_POLL_INTERVAL_MS);
    store.timer.unref?.();
  }
}

/**
 * Return `{ [appId]: { status, latency, detail, checkedAt } }` for apps.
 * Never leaks internal health check targets to non-admin callers.
 */
export function getAppHealthMap(apps) {
  startHealthPoller();
  const store = getStore();
  const list = Array.isArray(apps) ? apps : listApps();

  const needsImmediate = list.some((app) => {
    if (!isHealthCheckActive(app)) return false;
    const target = app.health_check_url.trim();
    const entry = store.cache.get(app.id);
    return !entry || entry.target !== target;
  });
  if (needsImmediate && !store.pollPromise) {
    triggerHealthPoll();
  }

  const out = {};
  for (const app of list) {
    if (!isHealthCheckActive(app)) {
      out[app.id] = { status: 'unknown', latency: null, detail: '' };
      continue;
    }
    const target = app.health_check_url.trim();
    const entry = store.cache.get(app.id);
    out[app.id] =
      entry && entry.target === target
        ? {
            status: entry.status,
            latency: entry.latency,
            detail: entry.detail,
            checkedAt: entry.checkedAt,
          }
        : { status: 'unknown', latency: null, detail: 'Pending' };
  }
  return out;
}

function summarizeHealthState(apps) {
  const list = Array.isArray(apps) ? apps : listApps();
  const enabledApps = list.filter((app) => app.enabled !== false);
  const monitored = enabledApps.filter(isHealthCheckActive);
  const store = getStore();
  const map = getAppHealthMap(monitored);

  let online = 0;
  let offline = 0;
  let unknown = 0;
  const offlineApps = [];

  for (const app of monitored) {
    const entry = map[app.id];
    if (entry?.status === 'online') {
      online += 1;
    } else if (entry?.status === 'offline') {
      offline += 1;
      offlineApps.push({
        id: app.id,
        name: app.name,
        section: app.section,
        detail: entry.detail || 'Offline',
        checkedAt: entry.checkedAt || null,
      });
    } else {
      unknown += 1;
    }
  }

  return {
    total: enabledApps.length,
    monitored: monitored.length,
    online,
    offline,
    unknown,
    offlineApps,
    lastUpdated: store.lastUpdated,
  };
}

/**
 * Synchronously return the current aggregated health summary without waiting on network polls.
 */
export function getCachedHealthSummary(apps) {
  return summarizeHealthState(apps);
}

/**
 * Aggregate online/offline counts and offline app list for the Dashboard widget.
 */
export async function getHealthSummary(apps) {
  const list = Array.isArray(apps) ? apps : listApps();
  const enabledApps = list.filter((app) => app.enabled !== false);
  const monitored = enabledApps.filter(isHealthCheckActive);

  // Trigger poll if any monitored app has never been checked yet, but bound wait cleanly
  const store = getStore();
  const anyUnchecked = monitored.some((app) => !store.cache.get(app.id)?.checkedAt);
  if (anyUnchecked) {
    await Promise.race([
      triggerHealthPoll(),
      new Promise((resolve) => setTimeout(resolve, 1_500)),
    ]);
  }

  return summarizeHealthState(enabledApps);
}
