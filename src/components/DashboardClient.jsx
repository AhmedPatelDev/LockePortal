'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import AppIcon from '@/components/AppIcon';
import WorkspaceShell from '@/components/WorkspaceShell';

function Sparkline({ samples = [], color = '#e4e4e7' }) {
  const points =
    samples.length >= 2 ? samples : [samples[0] ?? 0, samples[0] ?? 0];
  const max = 100;
  const width = 140;
  const height = 34;
  const coords = points
    .map((val, idx) => {
      const x = (idx / Math.max(1, points.length - 1)) * width;
      const clamped = Math.max(0, Math.min(max, Number(val) || 0));
      const y = height - (clamped / max) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-9 w-full overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

function formatUptime(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s < 0) return '—';
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

const SPAN_CLASSES = {
  1: 'md:col-span-1 xl:col-span-1',
  2: 'md:col-span-2 xl:col-span-2',
  3: 'md:col-span-2 xl:col-span-3',
  4: 'md:col-span-2 xl:col-span-4',
};

export default function DashboardClient({
  session,
  initialData,
  initialPreferences = {},
  systemSettings = {},
}) {
  const [data, setData] = useState(initialData);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [dragId, setDragId] = useState(null);

  const fetchData = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/admin/dashboard/widgets/data', {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch {
      // Ignore transient error
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        fetchData();
      }
    }, 10_000);
    return () => clearInterval(timer);
  }, [fetchData]);

  async function persistOrder(nextWidgets) {
    setData((prev) => ({ ...prev, widgets: nextWidgets }));
    try {
      await fetch('/api/admin/dashboard/widgets/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: nextWidgets.map((w) => w.id) }),
      });
    } catch {}
  }

  function moveWidget(index, delta) {
    const list = [...(data.widgets || [])];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const [item] = list.splice(index, 1);
    list.splice(target, 0, item);
    persistOrder(list);
  }

  function handleDrop(targetId) {
    if (!dragId || dragId === targetId) return;
    const list = [...(data.widgets || [])];
    const fromIdx = list.findIndex((w) => w.id === dragId);
    const toIdx = list.findIndex((w) => w.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    setDragId(null);
    persistOrder(list);
  }

  const widgets = data?.widgets || [];
  const filteredWidgets = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return widgets;
    return widgets.filter(
      (w) =>
        (w.title || '').toLowerCase().includes(needle) ||
        (w.provider || '').toLowerCase().includes(needle) ||
        (w.type || '').toLowerCase().includes(needle)
    );
  }, [widgets, query]);

  const telemetry = data?.telemetry;
  const serviceHealth = data?.serviceHealth;
  const integrations = data?.integrations || {};

  return (
    <WorkspaceShell
      session={session}
      activeTab="dashboard"
      initialPreferences={initialPreferences}
      systemSettings={systemSettings}
      query={query}
      onQueryChange={setQuery}
      searchPlaceholder="Filter widgets or press Enter to search {engine}..."
    >
      {(prefs) => {
        const uiScale = Number(prefs?.ui_scale) || 1;
        return (
          <div
            data-ui-scale={uiScale}
            style={uiScale !== 1 ? { zoom: uiScale } : undefined}
          >
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
              Operations Dashboard · {filteredWidgets.length} widgets
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setReordering((prev) => !prev)}
                className={
                  reordering
                    ? 'cursor-pointer rounded-lg border border-zinc-600 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100'
                    : 'cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100'
                }
              >
                {reordering ? 'Done Reordering' : 'Reorder Layout'}
              </button>

              <button
                type="button"
                onClick={fetchData}
                disabled={refreshing}
                className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-60"
              >
                {refreshing ? 'Refreshing...' : 'Refresh'}
              </button>

              <Link
                href="/settings?tab=dashboard"
                className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200"
              >
                Configure Widgets
              </Link>
            </div>
          </div>

          {filteredWidgets.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-10 text-center">
              <p className="text-sm font-medium text-zinc-200">
                {query.trim()
                  ? `No widgets match "${query.trim()}".`
                  : 'All dashboard widgets are currently disabled.'}
              </p>
              {!query.trim() && (
                <div className="mt-4">
                  <Link
                    href="/settings?tab=dashboard"
                    className="inline-flex rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
                  >
                    Open Dashboard &amp; Integrations
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {filteredWidgets.map((widget, idx) => {
                const spanClass =
                  SPAN_CLASSES[widget.grid_span] || SPAN_CLASSES[1];

                return (
                  <div
                    key={widget.id}
                    draggable={reordering}
                    onDragStart={() => setDragId(widget.id)}
                    onDragOver={(e) => {
                      if (reordering) e.preventDefault();
                    }}
                    onDrop={() => {
                      if (reordering) handleDrop(widget.id);
                    }}
                    className={`rounded-2xl border bg-zinc-900/85 p-5 transition ${spanClass} ${
                      reordering
                        ? 'cursor-grab border-dashed border-zinc-600 hover:border-zinc-400'
                        : 'border-zinc-800'
                    }`}
                  >
                    {reordering && (
                      <div className="mb-3 flex items-center justify-between border-b border-zinc-800 pb-2 text-xs text-zinc-400">
                        <span className="font-mono">Drag or move</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveWidget(idx, -1)}
                            disabled={idx === 0}
                            className="cursor-pointer rounded border border-zinc-700 px-2 py-0.5 text-zinc-200 disabled:opacity-40"
                          >
                            ←
                          </button>
                          <button
                            type="button"
                            onClick={() => moveWidget(idx, 1)}
                            disabled={idx === filteredWidgets.length - 1}
                            className="cursor-pointer rounded border border-zinc-700 px-2 py-0.5 text-zinc-200 disabled:opacity-40"
                          >
                            →
                          </button>
                        </div>
                      </div>
                    )}

                    {widget.type === 'telemetry' && telemetry && (
                      <TelemetryCard widget={widget} telemetry={telemetry} />
                    )}

                    {widget.type === 'service_health' && serviceHealth && (
                      <ServiceHealthCard
                        widget={widget}
                        summary={serviceHealth}
                      />
                    )}

                    {widget.type === 'service_integration' && (
                      <IntegrationCard
                        widget={widget}
                        result={integrations[widget.id]}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
          </div>
        );
      }}
    </WorkspaceShell>
  );
}

function TelemetryCard({ widget, telemetry }) {
  const cfg = widget.config || {};
  const sparklines = cfg.displayMode === 'sparklines';
  const rows = [];

  if (cfg.showCpu !== false) {
    rows.push({
      label: 'CPU',
      percent: telemetry.cpu?.percent ?? 0,
      detail: `${telemetry.cpu?.cores ?? 0} cores · load ${(telemetry.cpu?.load || [0])[0]}`,
      history: telemetry.history?.cpu || [],
      color: '#34d399',
    });
  }
  if (cfg.showRam !== false) {
    rows.push({
      label: 'RAM',
      percent: telemetry.ram?.percent ?? 0,
      detail: `${telemetry.ram?.usedGb ?? 0} / ${telemetry.ram?.totalGb ?? 0} GiB`,
      history: telemetry.history?.ram || [],
      color: '#38bdf8',
    });
  }
  if (cfg.showDisk !== false && telemetry.disk?.available) {
    rows.push({
      label: 'DISK',
      percent: telemetry.disk?.percent ?? 0,
      detail: `${telemetry.disk?.usedGb ?? 0} / ${telemetry.disk?.totalGb ?? 0} GiB`,
      history: telemetry.history?.disk || [],
      color: '#fbbf24',
    });
  }
  if (cfg.showGpu !== false && telemetry.gpu?.available) {
    rows.push({
      label: 'GPU',
      percent: telemetry.gpu?.utilization ?? 0,
      detail:
        telemetry.gpu.temperature != null
          ? `${telemetry.gpu.temperature}°C · ${telemetry.gpu.name}`
          : telemetry.gpu.name,
      history: telemetry.history?.gpu || [],
      color: '#a78bfa',
    });
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            {widget.title || 'System Telemetry'}
          </h2>
          <p className="font-mono text-[11px] text-zinc-500">
            Uptime {formatUptime(telemetry.uptime)}
          </p>
        </div>
        <span className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 font-mono text-[11px] text-zinc-400">
          {sparklines ? 'Sparklines' : 'Bars'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {rows.map((row) => (
          <div
            key={row.label}
            className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-3"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono text-xs font-medium text-zinc-400">
                {row.label}
              </span>
              <span className="font-mono text-base font-semibold tabular-nums text-zinc-100">
                {row.percent}%
              </span>
            </div>

            {sparklines ? (
              <div className="mt-2">
                <Sparkline samples={row.history} color={row.color} />
              </div>
            ) : (
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(0, Math.min(100, row.percent))}%`,
                    backgroundColor: row.color,
                  }}
                />
              </div>
            )}

            <p className="mt-1.5 truncate font-mono text-[11px] text-zinc-500">
              {row.detail}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function ServiceHealthCard({ widget, summary }) {
  const showOfflineList = widget.config?.showOfflineList !== false;
  const pct =
    summary.monitored > 0
      ? Math.round((summary.online / summary.monitored) * 100)
      : 100;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            {widget.title || 'Service Health'}
          </h2>
          <p className="font-mono text-[11px] text-zinc-500">
            {summary.monitored} monitored · {summary.total} total apps
          </p>
        </div>
        <span
          className={
            summary.offline > 0
              ? 'rounded-md border border-red-900/70 bg-red-950/60 px-2 py-0.5 font-mono text-[11px] text-red-300'
              : 'rounded-md border border-emerald-900/70 bg-emerald-950/60 px-2 py-0.5 font-mono text-[11px] text-emerald-300'
          }
        >
          {summary.monitored === 0 ? 'No checks' : `${pct}% up`}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-3">
          <div className="font-mono text-[11px] text-zinc-400">ONLINE</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-300">
            {summary.online}
          </div>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-3">
          <div className="font-mono text-[11px] text-zinc-400">OFFLINE</div>
          <div
            className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
              summary.offline > 0 ? 'text-red-400' : 'text-zinc-200'
            }`}
          >
            {summary.offline}
          </div>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-3">
          <div className="font-mono text-[11px] text-zinc-400">UNKNOWN</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-zinc-400">
            {summary.unknown}
          </div>
        </div>
      </div>

      {showOfflineList && summary.offlineApps?.length > 0 && (
        <div className="mt-3 space-y-1.5 rounded-xl border border-red-900/50 bg-red-950/20 p-3">
          <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-red-300">
            Offline Services
          </div>
          {summary.offlineApps.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span className="truncate font-medium text-red-100">
                {item.name}
              </span>
              <span className="shrink-0 font-mono text-[11px] text-red-300/80">
                {item.detail}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function IntegrationCard({ widget, result }) {
  const icon = result?.icon || `di:${widget.provider}`;
  const metrics = result?.metrics || [];

  return (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <AppIcon icon={icon} name={widget.title} size="sm" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-zinc-100">
                {widget.title}
              </h2>
              <p className="truncate font-mono text-[11px] text-zinc-500">
                {result?.providerName || widget.provider}
              </p>
            </div>
          </div>

          {widget.url && /^https?:\/\//i.test(widget.url) && (
            <a
              href={widget.url}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-[11px] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
            >
              Open ↗
            </a>
          )}
        </div>

        {result && !result.ok ? (
          <div className="rounded-xl border border-red-900/60 bg-red-950/30 p-3 text-xs text-red-200">
            {result.error || 'Failed to fetch metrics.'}
          </div>
        ) : metrics.length === 0 ? (
          <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3 text-xs text-zinc-500">
            No metrics available.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {metrics.map((metric) => (
              <div
                key={metric.key}
                className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-2.5"
              >
                <div className="truncate text-[11px] text-zinc-400">
                  {metric.label}
                </div>
                <div className="mt-0.5 truncate font-mono text-sm font-semibold tabular-nums text-zinc-100">
                  {metric.value}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
