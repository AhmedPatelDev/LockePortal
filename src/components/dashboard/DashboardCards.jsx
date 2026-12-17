'use client';

import Link from 'next/link';
import AppIcon from '@/components/AppIcon';
import {
  BookmarkIcon,
  ExternalLinkIcon,
  RefreshIcon,
} from '@/components/dashboard/DashboardIcons';
import {
  METRIC_ACCENTS,
  formatRelativeTime,
  formatUptime,
  resolveCustomMetricItem,
} from '@/lib/dashboard';

function Sparkline({ samples = [], color = '#e4e4e7' }) {
  const points =
    samples.length >= 2 ? samples : [samples[0] ?? 0, samples[0] ?? 0];
  const max = 100;
  const width = 140;
  const height = 26;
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
      className="h-6 w-full overflow-visible"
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

function HealthDot({ entry }) {
  if (!entry) return null;
  const color =
    entry.status === 'up'
      ? 'bg-emerald-400'
      : entry.status === 'down'
        ? 'bg-red-400'
        : 'bg-zinc-500';
  const title =
    entry.status === 'up'
      ? 'Online'
      : entry.status === 'down'
        ? `Offline${entry.detail ? ` (${entry.detail})` : ''}`
        : 'Checking';

  return (
    <span
      title={title}
      aria-label={title}
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${color}`}
    />
  );
}

const PORTAL_GROUP_COL_CLASSES = {
  auto: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4',
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-2 sm:grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-4',
  6: 'grid-cols-3 sm:grid-cols-6',
};

const CUSTOM_METRIC_COL_CLASSES = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-2 sm:grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-4',
};

export function TelemetryCardBody({ card, telemetry }) {
  if (!telemetry) {
    return (
      <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs text-zinc-500">
        Loading system telemetry...
      </div>
    );
  }

  const cfg = card.config || {};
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
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
        <span>Uptime {formatUptime(telemetry.uptime)}</span>
        <span className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-zinc-400">
          {sparklines ? 'Sparklines' : 'Bars'}
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-zinc-500">
          All telemetry sensors hidden in card settings.
        </p>
      ) : (
        <div
          className={`grid gap-2 ${
            card.col_span <= 2
              ? 'grid-cols-1'
              : card.col_span >= 6
                ? 'grid-cols-2 sm:grid-cols-4'
                : 'grid-cols-2'
          }`}
        >
          {rows.map((row) => (
            <div
              key={row.label}
              className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 px-2.5 py-2"
            >
              <div className="flex items-baseline justify-between gap-1.5">
                <span className="font-mono text-[10px] font-medium text-zinc-400">
                  {row.label}
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums text-zinc-100">
                  {row.percent}%
                </span>
              </div>

              {sparklines ? (
                <div className="mt-1">
                  <Sparkline samples={row.history} color={row.color} />
                </div>
              ) : (
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(0, Math.min(100, row.percent))}%`,
                      backgroundColor: row.color,
                    }}
                  />
                </div>
              )}

              <p className="mt-1 truncate font-mono text-[10px] text-zinc-500">
                {row.detail}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ServiceHealthCardBody({ card, serviceHealth }) {
  if (!serviceHealth) {
    return (
      <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs text-zinc-500">
        Loading service health...
      </div>
    );
  }

  const showOfflineList = card.config?.showOfflineList !== false;
  const pct =
    serviceHealth.monitored > 0
      ? Math.round((serviceHealth.online / serviceHealth.monitored) * 100)
      : 100;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[10px] font-mono">
        <span className="text-zinc-500">
          Monitored {serviceHealth.monitored}/{serviceHealth.total}
        </span>
        <span
          className={
            serviceHealth.offline > 0
              ? 'rounded border border-red-900/70 bg-red-950/60 px-1.5 py-0.5 text-red-300'
              : 'rounded border border-emerald-900/70 bg-emerald-950/60 px-1.5 py-0.5 text-emerald-300'
          }
        >
          {serviceHealth.monitored === 0 ? 'No checks' : `${pct}% up`}
        </span>
      </div>

      <div className={`grid gap-2 ${card.col_span <= 2 ? 'grid-cols-1' : 'grid-cols-3'}`}>
        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 px-2.5 py-1.5">
          <div className="font-mono text-[10px] text-zinc-400">ONLINE</div>
          <div className="font-mono text-sm font-semibold tabular-nums text-emerald-300">
            {serviceHealth.online}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 px-2.5 py-1.5">
          <div className="font-mono text-[10px] text-zinc-400">OFFLINE</div>
          <div
            className={`font-mono text-sm font-semibold tabular-nums ${
              serviceHealth.offline > 0 ? 'text-red-400' : 'text-zinc-200'
            }`}
          >
            {serviceHealth.offline}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 px-2.5 py-1.5">
          <div className="font-mono text-[10px] text-zinc-400">UNKNOWN</div>
          <div className="font-mono text-sm font-semibold tabular-nums text-zinc-400">
            {serviceHealth.unknown}
          </div>
        </div>
      </div>

      {showOfflineList && serviceHealth.offlineApps?.length > 0 && (
        <div className="max-h-28 space-y-1 overflow-y-auto rounded-lg border border-red-900/50 bg-red-950/20 px-2.5 py-1.5">
          <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-red-300">
            Offline Services
          </div>
          {serviceHealth.offlineApps.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 text-[11px]"
            >
              <span className="truncate font-medium text-red-100">
                {item.name}
              </span>
              <span className="shrink-0 font-mono text-[10px] text-red-300/80">
                {item.detail}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function IntegrationCardBody({
  card,
  integrations = {},
  availableIntegrations = [],
  openInNewTab = true,
}) {
  const intId = Number(card.config?.integrationId);
  const meta = availableIntegrations.find((a) => Number(a.id) === intId) || null;
  const result = integrations?.[String(intId)] || null;

  if (!meta) {
    return (
      <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs text-zinc-500">
        Integration unavailable or disabled under{' '}
        <Link href="/settings?tab=dashboard" className="text-zinc-300 underline">
          Settings → Integrations
        </Link>
        .
      </div>
    );
  }

  const icon = result?.icon || meta.icon || `di:${meta.provider}`;
  const visibleKeys =
    Array.isArray(card.config?.visibleMetrics) &&
    card.config.visibleMetrics.length > 0
      ? card.config.visibleMetrics
      : meta.defaultMetrics || [];

  const metrics = [];
  if (result?.ok) {
    for (const key of visibleKeys) {
      const m =
        result.allMetrics?.[key] ||
        result.metrics?.find((item) => item.key === key);
      if (m) metrics.push(m);
    }
  }

  const layout = card.config?.layout === 'list' ? 'list' : 'grid';
  const metricColsClass =
    card.col_span <= 2
      ? 'grid-cols-1'
      : metrics.length === 3 || card.col_span >= 6
        ? 'grid-cols-3'
        : 'grid-cols-2';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <AppIcon icon={icon} name={meta.title} size="sm" scale={0.75} variant="soft" />
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-zinc-200">
              {meta.title}
            </div>
            <div className="truncate font-mono text-[10px] text-zinc-500">
              {meta.providerName}
            </div>
          </div>
        </div>

        {meta.linked_app_url && /^https?:\/\//i.test(meta.linked_app_url) && (
          <a
            href={meta.linked_app_url}
            target={openInNewTab ? '_blank' : '_self'}
            rel={openInNewTab ? 'noopener noreferrer' : undefined}
            className="inline-flex shrink-0 items-center gap-1 rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
          >
            Open
            <ExternalLinkIcon className="h-2.5 w-2.5" />
          </a>
        )}
      </div>

      {result && !result.ok ? (
        <div className="rounded-lg border border-red-900/60 bg-red-950/30 px-2.5 py-1.5 text-[11px] text-red-200">
          {result.error || 'Failed to fetch metrics.'}
        </div>
      ) : !result ? (
        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-1.5 text-[11px] text-zinc-500">
          Fetching metrics...
        </div>
      ) : metrics.length === 0 ? (
        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-1.5 text-[11px] text-zinc-500">
          No visible metrics selected.
        </div>
      ) : layout === 'list' ? (
        <div className="divide-y divide-zinc-800/70 rounded-lg border border-zinc-800/80 bg-zinc-950/70">
          {metrics.map((metric) => (
            <div
              key={metric.key}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs"
            >
              <span className="truncate text-zinc-400">{metric.label}</span>
              <span className="shrink-0 font-mono font-semibold tabular-nums text-zinc-100">
                {metric.value}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className={`grid gap-1.5 ${metricColsClass}`}>
          {metrics.map((metric) => (
            <div
              key={metric.key}
              className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 px-2.5 py-1.5"
            >
              <div className="truncate text-[10px] text-zinc-400">
                {metric.label}
              </div>
              <div className="truncate font-mono text-xs font-semibold tabular-nums text-zinc-100">
                {metric.value}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CustomMetricsCardBody({
  card,
  telemetry,
  serviceHealth,
  integrations = {},
  availableIntegrations = [],
  apps = [],
  openInNewTab = true,
}) {
  const cfg = card.config || {};
  const items = Array.isArray(cfg.items) ? cfg.items : [];
  const layout = cfg.layout || 'grid';
  const colSetting = cfg.columns || 'auto';
  const gridColClass =
    card.col_span <= 2 && colSetting === 'auto'
      ? 'grid-cols-1'
      : CUSTOM_METRIC_COL_CLASSES[colSetting] ||
        (card.col_span >= 8
          ? 'grid-cols-2 sm:grid-cols-4'
          : card.col_span >= 4
            ? 'grid-cols-2 sm:grid-cols-3'
            : 'grid-cols-2');

  const linkedApp = cfg.linkedAppId
    ? apps.find((a) => Number(a.id) === Number(cfg.linkedAppId))
    : null;
  const linkUrl =
    (typeof cfg.linkUrl === 'string' && cfg.linkUrl.trim()) ||
    linkedApp?.url ||
    '';

  const resolvedItems = items.map((item) =>
    resolveCustomMetricItem(item, {
      telemetry,
      serviceHealth,
      integrations,
      availableIntegrations,
    })
  );

  return (
    <div className="space-y-2.5">
      {(cfg.subtitle || cfg.icon || linkUrl) && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {cfg.icon && (
              <AppIcon
                icon={cfg.icon}
                name={card.title}
                size="sm"
                scale={0.75}
                variant="soft"
              />
            )}
            {cfg.subtitle && (
              <span className="truncate text-xs text-zinc-400">
                {cfg.subtitle}
              </span>
            )}
          </div>

          {linkUrl && /^https?:\/\//i.test(linkUrl) && (
            <a
              href={linkUrl}
              target={openInNewTab ? '_blank' : '_self'}
              rel={openInNewTab ? 'noopener noreferrer' : undefined}
              className="inline-flex shrink-0 items-center gap-1 rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
            >
              Open
              <ExternalLinkIcon className="h-2.5 w-2.5" />
            </a>
          )}
        </div>
      )}

      {resolvedItems.length === 0 ? (
        <div className="rounded-lg border border-dashed border-zinc-800 bg-zinc-950/50 px-3 py-3 text-center text-xs text-zinc-500">
          No metrics selected yet. Click Edit to pick metrics from any integration, telemetry, or health source.
        </div>
      ) : layout === 'list' ? (
        <div className="divide-y divide-zinc-800/70 rounded-lg border border-zinc-800/80 bg-zinc-950/70">
          {resolvedItems.map((m) => {
            const accentStyle =
              METRIC_ACCENTS[m.accent] || METRIC_ACCENTS.default;
            return (
              <div
                key={m.id}
                title={m.error || undefined}
                className="flex items-center justify-between gap-2 px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${accentStyle.dotClass}`}
                  />
                  <span className="truncate text-xs text-zinc-300">
                    {m.label}
                  </span>
                  {m.showSource && m.sourceLabel && (
                    <span className="truncate rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[9px] text-zinc-500">
                      {m.sourceLabel}
                    </span>
                  )}
                </div>
                <span
                  className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${
                    m.status === 'error' ? 'text-red-400' : accentStyle.valueClass
                  }`}
                >
                  {m.value}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className={`grid gap-2 ${gridColClass}`}>
          {resolvedItems.map((m) => {
            const accentStyle =
              METRIC_ACCENTS[m.accent] || METRIC_ACCENTS.default;
            return (
              <div
                key={m.id}
                title={m.error || undefined}
                className={`rounded-lg border bg-zinc-950/70 ${
                  layout === 'hero' ? 'px-3 py-2.5' : 'px-2.5 py-1.5'
                } ${accentStyle.borderClass}`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="truncate text-[10px] text-zinc-400">
                    {m.label}
                  </span>
                  {m.showSource && m.sourceLabel && (
                    <span className="max-w-[55%] truncate font-mono text-[9px] text-zinc-500">
                      {m.sourceLabel}
                    </span>
                  )}
                </div>
                <div
                  className={`mt-0.5 truncate font-mono font-semibold tabular-nums ${
                    layout === 'hero' ? 'text-base' : 'text-xs'
                  } ${
                    m.status === 'error' ? 'text-red-400' : accentStyle.valueClass
                  }`}
                >
                  {m.value}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PortalAppCardBody({
  card,
  apps = [],
  healthMap = {},
  openInNewTab = true,
}) {
  const appId = Number(card.config?.appId);
  const app = apps.find((a) => Number(a.id) === appId) || null;

  if (!app) {
    return (
      <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs text-zinc-500">
        App unavailable or disabled. Pick another app in Edit.
      </div>
    );
  }

  const styleMode = card.config?.style === 'banner' ? 'banner' : 'tile';
  const isCompactTile =
    styleMode === 'tile' && card.col_span <= 1 && card.row_span <= 1;
  const health = app.has_health_check ? healthMap?.[app.id] : null;

  return (
    <a
      href={app.url}
      target={openInNewTab ? '_blank' : '_self'}
      rel={openInNewTab ? 'noopener noreferrer' : undefined}
      className={`group flex h-full rounded-xl border border-zinc-800/70 bg-zinc-950/60 transition hover:border-zinc-700 hover:bg-zinc-900/90 ${
        styleMode === 'banner'
          ? 'items-center gap-3 p-2.5'
          : isCompactTile
            ? 'flex-col items-center justify-center p-1.5 text-center'
            : 'flex-col items-center justify-center p-2.5 text-center'
      }`}
    >
      <div className="relative shrink-0">
        <AppIcon
          icon={app.icon}
          name={app.name}
          size="sm"
          scale={styleMode === 'banner' ? 0.9 : isCompactTile ? 0.85 : 1}
        />
        {health && (
          <span className="absolute -right-1 -top-1 rounded-full bg-zinc-950 p-0.5">
            <HealthDot entry={health} />
          </span>
        )}
      </div>

      <div className={styleMode === 'banner' ? 'min-w-0 flex-1' : 'mt-1 w-full min-w-0'}>
        <div className="truncate text-[11px] font-semibold text-zinc-100 group-hover:text-white">
          {app.name}
        </div>
        {styleMode === 'banner' && app.description ? (
          <div className="truncate text-[11px] text-zinc-500">
            {app.description}
          </div>
        ) : !isCompactTile ? (
          <div className="truncate font-mono text-[10px] text-zinc-500">
            {app.category}
          </div>
        ) : null}
      </div>
    </a>
  );
}

export function PortalGroupCardBody({
  card,
  apps = [],
  healthMap = {},
  openInNewTab = true,
}) {
  const cfg = card.config || {};
  const mode = cfg.mode || 'category';
  let selected = [];

  if (mode === 'custom') {
    const ids = Array.isArray(cfg.appIds) ? cfg.appIds.map(Number) : [];
    const byId = new Map(apps.map((a) => [Number(a.id), a]));
    selected = ids.map((id) => byId.get(id)).filter(Boolean);
  } else if (mode === 'section') {
    const targetSection = cfg.section === 'services' ? 'services' : 'portal';
    selected = apps.filter((a) => a.section === targetSection);
  } else {
    const targetCategory = cfg.category || '';
    selected = apps.filter(
      (a) =>
        (!targetCategory || a.category === targetCategory) &&
        (!cfg.section || a.section === cfg.section)
    );
  }

  const autoPortalColClass =
    card.col_span <= 2
      ? 'grid-cols-1'
      : card.col_span <= 4
        ? 'grid-cols-2'
        : card.col_span <= 7
          ? 'grid-cols-2 sm:grid-cols-3'
          : 'grid-cols-2 sm:grid-cols-4';
  const colClass =
    cfg.columns && cfg.columns !== 'auto'
      ? PORTAL_GROUP_COL_CLASSES[String(cfg.columns)] || autoPortalColClass
      : autoPortalColClass;
  const compact = cfg.iconSize === 'sm';
  const showDescriptions = Boolean(cfg.showDescriptions);

  if (selected.length === 0) {
    return (
      <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs text-zinc-500">
        No matching apps found. Adjust the category or app selection in Edit.
      </div>
    );
  }

  return (
    <div className={`grid gap-2 ${colClass}`}>
      {selected.map((app) => {
        const health = app.has_health_check ? healthMap?.[app.id] : null;
        return (
          <a
            key={app.id}
            href={app.url}
            target={openInNewTab ? '_blank' : '_self'}
            rel={openInNewTab ? 'noopener noreferrer' : undefined}
            className="group flex items-center gap-2.5 rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-2 transition hover:border-zinc-700 hover:bg-zinc-900"
          >
            <div className="relative shrink-0">
              <AppIcon
                icon={app.icon}
                name={app.name}
                size="sm"
                scale={compact ? 0.8 : 0.95}
              />
              {health && (
                <span className="absolute -right-1 -top-1 rounded-full bg-zinc-950 p-0.5">
                  <HealthDot entry={health} />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-zinc-100 group-hover:text-white">
                {app.name}
              </div>
              {showDescriptions && app.description && (
                <div className="truncate text-[10px] text-zinc-500">
                  {app.description}
                </div>
              )}
            </div>
          </a>
        );
      })}
    </div>
  );
}

export function BookmarksCardBody({
  card,
  bookmarks = [],
  openInNewTab = true,
}) {
  const cfg = card.config || {};
  const mode = cfg.mode || 'all';
  const maxItems = Math.max(1, Math.min(40, Number(cfg.maxItems) || 10));

  let items = [];
  if (mode === 'custom') {
    const ids = Array.isArray(cfg.bookmarkIds) ? cfg.bookmarkIds.map(Number) : [];
    const byId = new Map(bookmarks.map((b) => [Number(b.id), b]));
    items = ids.map((id) => byId.get(id)).filter(Boolean);
  } else if (mode === 'category' && cfg.category) {
    items = bookmarks.filter((b) => b.category === cfg.category);
  } else {
    items = bookmarks;
  }

  const sliced = items.slice(0, maxItems);
  const layout = cfg.layout === 'grid' ? 'grid' : 'list';
  const showUrl = cfg.showUrl !== false;

  return (
    <div className="space-y-2">
      {sliced.length === 0 ? (
        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs text-zinc-500">
          No bookmarks match this filter.{' '}
          <Link href="/bookmarks" className="text-zinc-300 underline">
            Manage Bookmarks
          </Link>
        </div>
      ) : layout === 'grid' ? (
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {sliced.map((bm) => (
            <a
              key={bm.id}
              href={bm.url}
              target={openInNewTab ? '_blank' : '_self'}
              rel={openInNewTab ? 'noopener noreferrer' : undefined}
              className="group flex items-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-2 transition hover:border-zinc-700 hover:bg-zinc-900"
            >
              <AppIcon
                icon={bm.icon}
                name={bm.title}
                url={bm.url}
                size="sm"
                scale={0.75}
                variant="soft"
              />
              <span className="truncate text-xs font-medium text-zinc-200 group-hover:text-white">
                {bm.title}
              </span>
            </a>
          ))}
        </div>
      ) : (
        <div className="divide-y divide-zinc-800/70 rounded-lg border border-zinc-800/80 bg-zinc-950/60">
          {sliced.map((bm) => (
            <a
              key={bm.id}
              href={bm.url}
              target={openInNewTab ? '_blank' : '_self'}
              rel={openInNewTab ? 'noopener noreferrer' : undefined}
              className="group flex items-center justify-between gap-2.5 px-2.5 py-1.5 transition hover:bg-zinc-900/70"
            >
              <div className="flex min-w-0 items-center gap-2">
                <AppIcon
                  icon={bm.icon}
                  name={bm.title}
                  url={bm.url}
                  size="sm"
                  scale={0.7}
                  variant="soft"
                />
                <span className="truncate text-xs font-medium text-zinc-200 group-hover:text-white">
                  {bm.title}
                </span>
              </div>
              {showUrl && (
                <span className="max-w-[42%] shrink-0 truncate font-mono text-[10px] text-zinc-500">
                  {String(bm.url || '').replace(/^https?:\/\//, '')}
                </span>
              )}
            </a>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between text-[10px] text-zinc-500">
        <span>
          Showing {sliced.length} of {items.length}
        </span>
        <Link href="/bookmarks" className="font-mono hover:text-zinc-300">
          Open Bookmarks →
        </Link>
      </div>
    </div>
  );
}

export function RssCardBody({
  card,
  rss = { categories: [], feeds: [], articles: [], savedArticles: [], savedKeys: [] },
  onToggleSave,
  onRefreshRss,
  rssRefreshing = false,
}) {
  const cfg = card.config || {};
  const mode = cfg.mode || 'all';
  const maxItems = Math.max(1, Math.min(30, Number(cfg.maxItems) || 6));
  const showImages = cfg.showImages !== false;
  const showSummary = cfg.showSummary !== false;

  const savedSet = new Set(rss.savedKeys || []);
  const feedsById = new Map((rss.feeds || []).map((f) => [Number(f.id), f]));

  let list = [];
  if (mode === 'saved') {
    list = rss.savedArticles || [];
  } else if (mode === 'feed' && cfg.feedId) {
    const targetFeedId = Number(cfg.feedId);
    list = (rss.articles || []).filter((a) => Number(a.feed_id) === targetFeedId);
  } else if (mode === 'category' && cfg.categoryId) {
    const targetCatId = Number(cfg.categoryId);
    const matchingFeedIds = new Set(
      (rss.feeds || [])
        .filter((f) => Number(f.category_id) === targetCatId)
        .map((f) => Number(f.id))
    );
    list = (rss.articles || []).filter((a) =>
      matchingFeedIds.has(Number(a.feed_id))
    );
  } else {
    list = rss.articles || [];
  }

  const sliced = list.slice(0, maxItems);

  return (
    <div className="space-y-2">
      {sliced.length === 0 ? (
        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-3 text-xs text-zinc-500">
          No RSS articles available for this view.{' '}
          <Link href="/rss" className="text-zinc-300 underline">
            Configure RSS feeds
          </Link>
        </div>
      ) : (
        <div className="space-y-2">
          {sliced.map((article) => {
            const isSaved = mode === 'saved' || savedSet.has(article.dedupe_key);
            const feedMeta = feedsById.get(Number(article.feed_id));
            const sourceName =
              article.source_name || feedMeta?.title || 'Feed';

            return (
              <div
                key={article.dedupe_key || article.id}
                className="group flex items-start gap-2.5 rounded-lg border border-zinc-800/80 bg-zinc-950/65 p-2 transition hover:border-zinc-700"
              >
                {showImages && article.image_url && (
                  <img
                    src={article.image_url}
                    alt=""
                    loading="lazy"
                    className="h-14 w-16 shrink-0 rounded-md object-cover bg-zinc-900"
                  />
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="line-clamp-2 text-xs font-medium leading-snug text-zinc-100 hover:underline"
                    >
                      {article.title}
                    </a>

                    <button
                      type="button"
                      onClick={() => onToggleSave?.(article)}
                      title={isSaved ? 'Remove from Saved' : 'Save article'}
                      className={`shrink-0 cursor-pointer rounded p-1 transition ${
                        isSaved
                          ? 'text-amber-300 hover:bg-zinc-800'
                          : 'text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200'
                      }`}
                    >
                      <BookmarkIcon className="h-3.5 w-3.5" filled={isSaved} />
                    </button>
                  </div>

                  {showSummary && article.summary && (
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-zinc-400">
                      {article.summary}
                    </p>
                  )}

                  <div className="mt-1 flex items-center gap-2 font-mono text-[10px] text-zinc-500">
                    <span className="truncate">{sourceName}</span>
                    {article.published_at && (
                      <>
                        <span>·</span>
                        <span className="shrink-0">
                          {formatRelativeTime(article.published_at)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between pt-0.5 text-[10px] text-zinc-500">
        <button
          type="button"
          onClick={() => onRefreshRss?.(cfg)}
          disabled={rssRefreshing}
          className="inline-flex cursor-pointer items-center gap-1 font-mono text-zinc-400 hover:text-zinc-200 disabled:opacity-50"
        >
          <RefreshIcon
            className={`h-3 w-3 ${rssRefreshing ? 'animate-spin' : ''}`}
          />
          {rssRefreshing ? 'Syncing...' : 'Sync feeds'}
        </button>

        <Link href="/rss" className="font-mono hover:text-zinc-300">
          Open RSS →
        </Link>
      </div>
    </div>
  );
}

export function DashboardCardBody({
  card,
  data,
  openInNewTab = true,
  onToggleRssSave,
  onRefreshRss,
  rssRefreshing,
}) {
  switch (card.card_type) {
    case 'telemetry':
      return <TelemetryCardBody card={card} telemetry={data?.telemetry} />;
    case 'service_health':
      return (
        <ServiceHealthCardBody card={card} serviceHealth={data?.serviceHealth} />
      );
    case 'integration':
      return (
        <IntegrationCardBody
          card={card}
          integrations={data?.integrations}
          availableIntegrations={data?.availableIntegrations}
          openInNewTab={openInNewTab}
        />
      );
    case 'custom_metrics':
      return (
        <CustomMetricsCardBody
          card={card}
          telemetry={data?.telemetry}
          serviceHealth={data?.serviceHealth}
          integrations={data?.integrations}
          availableIntegrations={data?.availableIntegrations}
          apps={data?.apps}
          openInNewTab={openInNewTab}
        />
      );
    case 'portal_app':
      return (
        <PortalAppCardBody
          card={card}
          apps={data?.apps}
          healthMap={data?.healthMap}
          openInNewTab={openInNewTab}
        />
      );
    case 'portal_group':
      return (
        <PortalGroupCardBody
          card={card}
          apps={data?.apps}
          healthMap={data?.healthMap}
          openInNewTab={openInNewTab}
        />
      );
    case 'bookmarks':
      return (
        <BookmarksCardBody
          card={card}
          bookmarks={data?.bookmarks}
          openInNewTab={openInNewTab}
        />
      );
    case 'rss':
      return (
        <RssCardBody
          card={card}
          rss={data?.rss}
          onToggleSave={onToggleRssSave}
          onRefreshRss={onRefreshRss}
          rssRefreshing={rssRefreshing}
        />
      );
    default:
      return (
        <p className="text-xs text-zinc-500">
          Unsupported widget type &ldquo;{card.card_type}&rdquo;.
        </p>
      );
  }
}
