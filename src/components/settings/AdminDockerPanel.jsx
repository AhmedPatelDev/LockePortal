'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

function renderHealthResultBadge(result) {
  if (!result) return null;
  const online = result.status === 'online';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] ${
        online
          ? 'border-emerald-900/70 bg-emerald-950/60 text-emerald-300'
          : 'border-red-900/70 bg-red-950/60 text-red-300'
      }`}
    >
      <span>{online ? 'Online' : 'Offline'}</span>
      {result.detail ? (
        <span className="text-zinc-300">({result.detail})</span>
      ) : null}
      {Number.isFinite(result.latency) ? (
        <span className="text-zinc-400">{result.latency}ms</span>
      ) : null}
    </span>
  );
}

function renderContainerStateBadge(container) {
  const state = container.state || 'unknown';
  const stateClass =
    state === 'running'
      ? 'border-emerald-900/70 bg-emerald-950/50 text-emerald-300'
      : state === 'restarting' || state === 'paused'
        ? 'border-amber-900/70 bg-amber-950/40 text-amber-300'
        : 'border-zinc-700 bg-zinc-800 text-zinc-300';

  const healthClass =
    container.health === 'healthy'
      ? 'border-emerald-900/70 bg-emerald-950/40 text-emerald-300'
      : container.health === 'unhealthy'
        ? 'border-red-900/70 bg-red-950/50 text-red-300'
        : 'border-amber-900/70 bg-amber-950/40 text-amber-300';

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span
        className={`rounded-md border px-2 py-0.5 font-mono text-[11px] ${stateClass}`}
      >
        {state}
      </span>
      {container.health && (
        <span
          className={`rounded-md border px-2 py-0.5 font-mono text-[11px] ${healthClass}`}
        >
          {container.health}
        </span>
      )}
    </div>
  );
}

export default function AdminDockerPanel({ initialDocker }) {
  const initialSettings = initialDocker?.settings || {
    host: '',
    effectiveHost: '/var/run/docker.sock',
    envHost: '',
    source: 'default',
  };

  const [settings, setSettings] = useState(initialSettings);
  const [hostInput, setHostInput] = useState(initialSettings.host || '');
  const [testing, setTesting] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState(null);
  const [detection, setDetection] = useState(null);
  const [dockerApps, setDockerApps] = useState([]);

  const [filterText, setFilterText] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [copiedName, setCopiedName] = useState('');

  const [manualContainer, setManualContainer] = useState('');
  const [manualTesting, setManualTesting] = useState(false);
  const [manualResult, setManualResult] = useState(null);

  const [appTests, setAppTests] = useState({});
  const [appTestingId, setAppTestingId] = useState(null);
  const [rowTests, setRowTests] = useState({});
  const [rowTestingName, setRowTestingName] = useState('');

  const userEditedRef = useRef(false);

  async function runDetection() {
    setTesting(true);
    try {
      const res = await fetch('/api/admin/docker', { cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (!data) return;
      if (data.settings) {
        setSettings(data.settings);
        if (!userEditedRef.current) {
          setHostInput(data.settings.host || '');
        }
      }
      setDetection(data);
      if (Array.isArray(data.dockerApps)) {
        setDockerApps(data.dockerApps);
      }
    } catch {
      setDetection({
        ok: false,
        available: false,
        error: 'Network error while querying Docker detection API.',
        containers: [],
        counts: { total: 0, running: 0, stopped: 0, unhealthy: 0 },
      });
    } finally {
      setTesting(false);
    }
  }

  useEffect(() => {
    runDetection();
  }, []);

  async function handleTestEndpoint(e) {
    e?.preventDefault?.();
    setTesting(true);
    setSaveNotice(null);
    setRowTests({});
    setAppTests({});
    try {
      const res = await fetch('/api/admin/docker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host: hostInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.settings) setSettings(data.settings);
      setDetection(data);
      if (Array.isArray(data.dockerApps)) {
        setDockerApps(data.dockerApps);
      }
    } catch {
      setDetection({
        ok: false,
        available: false,
        error: 'Network error while testing Docker endpoint.',
        containers: [],
        counts: { total: 0, running: 0, stopped: 0, unhealthy: 0 },
      });
    } finally {
      setTesting(false);
    }
  }

  async function handleSaveEndpoint() {
    setSaving(true);
    setSaveNotice(null);
    setRowTests({});
    setAppTests({});
    try {
      const res = await fetch('/api/admin/docker', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host: hostInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        setSaveNotice({
          ok: false,
          message: data.error || 'Failed to save Docker endpoint.',
        });
        return;
      }
      if (data.settings) {
        setSettings(data.settings);
        setHostInput(data.settings.host || '');
        userEditedRef.current = false;
      }
      setDetection(data);
      if (Array.isArray(data.dockerApps)) {
        setDockerApps(data.dockerApps);
      }
      setSaveNotice({
        ok: true,
        message: data.settings?.host
          ? `Saved Docker endpoint "${data.settings.effectiveHost}".`
          : `Cleared override; using ${data.settings?.source === 'env' ? 'environment' : 'default'} endpoint "${data.settings?.effectiveHost}".`,
      });
    } catch {
      setSaveNotice({
        ok: false,
        message: 'Network error while saving Docker endpoint.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function inspectContainer(containerName) {
    const clean = String(containerName || '')
      .replace(/^docker:\/\//i, '')
      .replace(/^\/+/, '')
      .trim();
    if (!clean) return null;

    const res = await fetch('/api/admin/docker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        host: hostInput || undefined,
        containerName: clean,
      }),
    });
    const data = await res.json().catch(() => ({}));
    return data?.result || { status: 'offline', detail: 'Request failed' };
  }

  async function handleTestManualContainer(e) {
    e.preventDefault();
    const clean = manualContainer.replace(/^docker:\/\//i, '').trim();
    if (!clean) return;
    setManualTesting(true);
    setManualResult(null);
    try {
      const result = await inspectContainer(clean);
      setManualResult({ containerName: clean, ...result });
    } finally {
      setManualTesting(false);
    }
  }

  async function handleTestAppCheck(app) {
    setAppTestingId(app.id);
    try {
      const result = await inspectContainer(app.containerName);
      setAppTests((prev) => ({ ...prev, [app.id]: result }));
    } finally {
      setAppTestingId(null);
    }
  }

  async function handleTestRowContainer(containerName) {
    setRowTestingName(containerName);
    try {
      const result = await inspectContainer(containerName);
      setRowTests((prev) => ({ ...prev, [containerName]: result }));
    } finally {
      setRowTestingName('');
    }
  }

  async function handleCopyTarget(name) {
    const text = `docker://${name}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const input = document.createElement('input');
      input.value = text;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setCopiedName(name);
    setTimeout(() => {
      setCopiedName((prev) => (prev === name ? '' : prev));
    }, 1800);
  }

  const containers = useMemo(
    () => (Array.isArray(detection?.containers) ? detection.containers : []),
    [detection]
  );

  const detectedByName = useMemo(() => {
    const map = new Map();
    for (const c of containers) {
      map.set(c.name, c);
      if (c.id) map.set(c.id.toLowerCase(), c);
    }
    return map;
  }, [containers]);

  const filteredContainers = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return containers.filter((c) => {
      if (stateFilter === 'running' && c.state !== 'running') return false;
      if (stateFilter === 'stopped' && c.state === 'running') return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.image || '').toLowerCase().includes(q) ||
        (c.id || '').toLowerCase().includes(q)
      );
    });
  }, [containers, filterText, stateFilter]);

  const counts = detection?.counts || {
    total: 0,
    running: 0,
    stopped: 0,
    unhealthy: 0,
  };
  const diagnostics = detection?.diagnostics;
  const endpointDirty = hostInput.trim() !== (settings.host || '');

  return (
    <div className="space-y-6">
      {/* Card 1: Docker Connection & Diagnostics */}
      <form
        onSubmit={handleTestEndpoint}
        className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Docker Connection &amp; Detection
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Inspect the Docker daemon socket or a Docker Socket Proxy to verify{' '}
              <code className="text-zinc-300">docker://</code> health checks and
              container autocomplete.
            </p>
          </div>
          <span className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-[11px] text-zinc-400">
            Active ({settings.source}):{' '}
            <span className="text-zinc-200">{settings.effectiveHost}</span>
          </span>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300">
            Docker Socket Path or Proxy URL
          </label>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={hostInput}
              onChange={(e) => {
                userEditedRef.current = true;
                setHostInput(e.target.value);
              }}
              placeholder="/var/run/docker.sock or http://docker-proxy:2375"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
            />
            <div className="flex shrink-0 gap-2">
              <button
                type="submit"
                disabled={testing || saving}
                className="cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700 disabled:opacity-60"
              >
                {testing ? 'Testing...' : 'Test & Detect'}
              </button>
              <button
                type="button"
                onClick={handleSaveEndpoint}
                disabled={saving || testing}
                className="cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Endpoint'}
              </button>
            </div>
          </div>
          <p className="mt-1.5 text-[11px] text-zinc-500">
            Leave blank to use{' '}
            <code className="text-zinc-400">
              {settings.envHost || '/var/run/docker.sock'}
            </code>
            . Supports Unix sockets (<code className="text-zinc-400">/var/run/docker.sock</code>,{' '}
            <code className="text-zinc-400">unix:///...</code>) and TCP/HTTP proxies (
            <code className="text-zinc-400">http://docker-proxy:2375</code>,{' '}
            <code className="text-zinc-400">tcp://...</code>).
            {endpointDirty && (
              <span className="ml-2 font-medium text-amber-300">
                Unsaved endpoint change.
              </span>
            )}
          </p>
        </div>

        {saveNotice && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs ${
              saveNotice.ok
                ? 'border-emerald-900/70 bg-emerald-950/30 text-emerald-200'
                : 'border-red-900/70 bg-red-950/40 text-red-200'
            }`}
          >
            {saveNotice.message}
          </div>
        )}

        {detection && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs ${
              detection.ok
                ? 'border-emerald-900/70 bg-emerald-950/30 text-emerald-200'
                : 'border-red-900/70 bg-red-950/40 text-red-200'
            }`}
          >
            {detection.ok ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">
                    Connected to Docker at{' '}
                    <code className="font-mono">{detection.endpoint}</code>
                    {detection.version?.version
                      ? ` (Engine ${detection.version.version}${
                          detection.version.apiVersion
                            ? `, API v${detection.version.apiVersion}`
                            : ''
                        }${
                          detection.version.os && detection.version.arch
                            ? `, ${detection.version.os}/${detection.version.arch}`
                            : ''
                        })`
                      : ''}
                  </p>
                  {Number.isFinite(detection.latencyMs) && (
                    <span className="font-mono text-[11px] text-emerald-300/90">
                      {detection.latencyMs}ms
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 font-mono text-[11px]">
                  <span className="rounded-md border border-emerald-900/70 bg-zinc-950/60 px-2.5 py-1 text-zinc-200">
                    Total: {counts.total}
                  </span>
                  <span className="rounded-md border border-emerald-900/70 bg-zinc-950/60 px-2.5 py-1 text-emerald-300">
                    Running: {counts.running}
                  </span>
                  <span className="rounded-md border border-zinc-800 bg-zinc-950/60 px-2.5 py-1 text-zinc-300">
                    Stopped: {counts.stopped}
                  </span>
                  {counts.unhealthy > 0 && (
                    <span className="rounded-md border border-red-900/70 bg-red-950/60 px-2.5 py-1 text-red-300">
                      Unhealthy: {counts.unhealthy}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{detection.error}</p>
                  {detection.errorCode && (
                    <span className="rounded bg-red-950 px-2 py-0.5 font-mono text-[10px] text-red-300">
                      {detection.errorCode}
                    </span>
                  )}
                </div>
                {detection.hint && (
                  <p className="text-red-200/90 leading-relaxed">
                    {detection.hint}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {diagnostics && diagnostics.path && (
          <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-4">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Unix Socket Diagnostics
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-3 font-mono text-[11px] sm:grid-cols-5">
              <div className="col-span-2 sm:col-span-2 min-w-0">
                <div className="text-zinc-500">Socket Path</div>
                <div className="mt-0.5 truncate text-zinc-200">
                  {diagnostics.path}
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Exists / Type</div>
                <div className="mt-0.5 text-zinc-200">
                  {diagnostics.exists === null
                    ? 'Named pipe'
                    : !diagnostics.exists
                      ? 'Missing'
                      : diagnostics.isSocket
                        ? 'Socket'
                        : diagnostics.isDirectory
                          ? 'Directory'
                          : 'Non-socket'}
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Owner / Mode</div>
                <div className="mt-0.5 text-zinc-200">
                  {diagnostics.exists
                    ? `${diagnostics.ownerUid ?? '?'}:${diagnostics.ownerGid ?? '?'} (${diagnostics.mode || '?'})`
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Process UID / Groups</div>
                <div className="mt-0.5 text-zinc-200">
                  {diagnostics.process?.uid ?? 'n/a'} /{' '}
                  {diagnostics.process?.groups?.length
                    ? diagnostics.process.groups.join(',')
                    : diagnostics.process?.gid ?? 'n/a'}
                </div>
              </div>
            </div>
          </div>
        )}
      </form>

      {/* Card 2: Configured docker:// App Health Checks */}
      {dockerApps.length > 0 && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Configured <code className="font-mono">docker://</code> App
              Checks ({dockerApps.length})
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Apps and services currently configured to monitor a Docker
              container name.
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950/60">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                  <th className="px-4 py-2.5">App / Service</th>
                  <th className="px-4 py-2.5">Target</th>
                  <th className="px-4 py-2.5">Detection</th>
                  <th className="px-4 py-2.5">Live Check</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80">
                {dockerApps.map((app) => {
                  const matched = detectedByName.get(app.containerName) ||
                    detectedByName.get(app.containerName.toLowerCase());
                  const live = appTests[app.id];
                  return (
                    <tr key={app.id} className="hover:bg-zinc-900/60">
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-zinc-100">
                            {app.name}
                          </span>
                          <span className="font-mono text-[10px] text-zinc-500">
                            {app.section}
                          </span>
                          {app.enabled === false && (
                            <span className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                              App disabled
                            </span>
                          )}
                          {app.enabled !== false &&
                            app.healthCheckEnabled === false && (
                              <span className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                                Check paused
                              </span>
                            )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-zinc-300">
                        {app.target}
                      </td>
                      <td className="px-4 py-2.5">
                        {!detection?.ok ? (
                          <span className="font-mono text-[11px] text-zinc-500">
                            Unavailable
                          </span>
                        ) : matched ? (
                          renderContainerStateBadge(matched)
                        ) : (
                          <span className="rounded-md border border-amber-900/70 bg-amber-950/40 px-2 py-0.5 font-mono text-[11px] text-amber-300">
                            Not detected
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {live ? (
                          renderHealthResultBadge(live)
                        ) : (
                          <span className="font-mono text-[11px] text-zinc-600">
                            Not tested
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleTestAppCheck(app)}
                          disabled={appTestingId === app.id}
                          className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-60"
                        >
                          {appTestingId === app.id ? 'Testing...' : 'Test'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Card 3: Detected Containers & Manual Health Tester */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Detected Containers ({containers.length})
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Containers visible to LockePortal for{' '}
              <code className="text-zinc-300">docker://</code> autocomplete and
              health checks.
            </p>
          </div>
          <button
            type="button"
            onClick={runDetection}
            disabled={testing}
            className="cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-60"
          >
            {testing ? 'Refreshing...' : 'Refresh Containers'}
          </button>
        </div>

        {/* Manual container test */}
        <form
          onSubmit={handleTestManualContainer}
          className="flex flex-col gap-2 rounded-xl border border-zinc-800/90 bg-zinc-950/60 p-3.5 sm:flex-row sm:items-center"
        >
          <div className="flex-1">
            <input
              type="text"
              value={manualContainer}
              onChange={(e) => setManualContainer(e.target.value)}
              placeholder="Test a container name or docker://target (e.g. jellyfin)"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={manualTesting || !manualContainer.trim()}
            className="shrink-0 cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-50"
          >
            {manualTesting ? 'Testing...' : 'Test Container'}
          </button>
          {manualResult && (
            <div className="flex items-center gap-2">
              {renderHealthResultBadge(manualResult)}
            </div>
          )}
        </form>

        {/* Filter bar */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter detected containers by name, image, or ID..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:border-zinc-600 focus:outline-none sm:max-w-sm"
          />

          <div className="flex rounded-xl border border-zinc-800 bg-zinc-950 p-1">
            {[
              { id: 'all', label: 'All' },
              { id: 'running', label: 'Running' },
              { id: 'stopped', label: 'Stopped' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStateFilter(tab.id)}
                className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition ${
                  stateFilter === tab.id
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Containers table */}
        <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950/60">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-800 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                <th className="px-4 py-2.5">Container</th>
                <th className="px-4 py-2.5">State</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Image</th>
                <th className="px-4 py-2.5 text-right">Test / Copy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {filteredContainers.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-xs text-zinc-500"
                  >
                    {testing
                      ? 'Detecting Docker containers...'
                      : !detection?.ok
                        ? 'Docker is not connected. Resolve the connection error above and click Test & Detect.'
                        : 'No containers match your current filter.'}
                  </td>
                </tr>
              ) : (
                filteredContainers.map((c) => {
                  const rowResult = rowTests[c.name];
                  return (
                    <tr key={c.id || c.name} className="hover:bg-zinc-900/60">
                      <td className="px-4 py-2.5">
                        <div className="font-mono font-medium text-zinc-100">
                          docker://{c.name}
                        </div>
                        {rowResult && (
                          <div className="mt-1">
                            {renderHealthResultBadge(rowResult)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {renderContainerStateBadge(c)}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-400">
                        {c.status || '—'}
                      </td>
                      <td className="max-w-xs truncate px-4 py-2.5 font-mono text-[11px] text-zinc-400">
                        {c.image || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopyTarget(c.name)}
                            className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
                          >
                            {copiedName === c.name ? 'Copied!' : 'Copy'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTestRowContainer(c.name)}
                            disabled={rowTestingName === c.name}
                            className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-60"
                          >
                            {rowTestingName === c.name ? 'Testing...' : 'Test'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
