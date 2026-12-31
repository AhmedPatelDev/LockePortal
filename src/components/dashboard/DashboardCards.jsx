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
  clampColSpan,
  clampRowSpan,
  formatRelativeTime,
  formatUptime,
  resolveCustomMetricItem,
} from '@/lib/dashboard';
import { isAppLocalOnly } from '@/lib/localRedirect';

function Sparkline({ samples = [], color = '#e4e4e7', heightClass = 'h-6' }) {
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
      className={`w-full overflow-visible ${heightClass}`}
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

const EXPLICIT_METRIC_COL_CLASSES = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-2 sm:grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-4',
};

const TILE_SCALE_STYLES = {
  tight: {
    pad: 'px-2 py-1',
    label: 'text-[10px]',
    value: 'text-xs',
    gap: 'gap-1',
  },
  normal: {
    pad: 'px-2.5 py-1.5',
    label: 'text-[10px]',
    value: 'text-sm',
    gap: 'gap-1.5',
  },
  spacious: {
    pad: 'px-3 py-2.5',
    label: 'text-xs',
    value: 'text-lg sm:text-xl',
    gap: 'gap-2',
  },
  hero: {
    pad: 'px-4 py-3',
    label: 'text-xs',
    value: 'text-2xl sm:text-3xl',
    gap: 'gap-2.5',
  },
};

function getCardDensity(card) {
  const w = clampColSpan(card?.col_span, 4);
  const h = clampRowSpan(card?.row_span, 2);
  const hasHeader = !card?.config?.hideHeader;
  const effectiveH = h + (hasHeader ? 0 : 0.35);
  const hideBorder = Boolean(card?.config?.hideBorder);
  const transparentBg = Boolean(card?.config?.transparentBg);
  return {
    w,
    h,
    hasHeader,
    effectiveH,
    isTightRow: h <= 1 && hasHeader,
    isCompact: h <= 1,
    isNarrow: w <= 2,
    frameless: hideBorder && transparentBg,
    transparentBg,
  };
}

function pickAutoGridCols(w, effectiveH, itemCount) {
  if (w <= 1) return 'grid-cols-1';
  if (w === 2) {
    return itemCount >= 2 && effectiveH >= 3 ? 'grid-cols-1' : 'grid-cols-2';
  }
  if (w <= 4) {
    if (itemCount <= 1) return 'grid-cols-1';
    if (itemCount === 2 && effectiveH >= 3) return 'grid-cols-1 sm:grid-cols-2';
    return 'grid-cols-2';
  }
  if (w <= 7) {
    if (itemCount <= 1) return 'grid-cols-1';
    if (itemCount === 2) return 'grid-cols-2';
    if (itemCount === 3) return 'grid-cols-3';
    if (effectiveH <= 1.5 && itemCount >= 4) return 'grid-cols-2 sm:grid-cols-4';
    return 'grid-cols-2 sm:grid-cols-3';
  }
  if (itemCount <= 2) return 'grid-cols-2';
  if (itemCount === 3) return 'grid-cols-3';
  return 'grid-cols-2 sm:grid-cols-4';
}

function getTileScaleKey(w, effectiveH, itemCount, isTightRow) {
  const count = Math.max(1, itemCount);
  if (isTightRow && count > 1) return 'tight';
  const areaPerItem = (w * effectiveH) / count;
  if (areaPerItem >= 4.5) return 'hero';
  if (areaPerItem >= 2.2) return 'spacious';
  return 'normal';
}

export function TelemetryCardBody({
  card,
  telemetry,
  isHydrating = false,
  onRetry,
}) {
  if (!telemetry) {
    if (isHydrating) {
      return (
        <div className="grid h-full grid-cols-2 gap-1.5">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="lp-shimmer flex flex-col justify-center rounded-lg border border-zinc-800/70 px-2.5 py-2"
            >
              <div className="h-2.5 w-10 rounded bg-zinc-800/80" />
              <div className="mt-2 h-3.5 w-14 rounded bg-zinc-800/90" />
            </div>
          ))}
        </div>
      );
    }
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-center text-xs text-zinc-400">
        <span>System telemetry unavailable.</span>
        {onRetry && (
          <button
            type="button"
            onClick={() => onRetry()}
            className="cursor-pointer rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  const { w, effectiveH, isTightRow, transparentBg } = getCardDensity(card);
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

  const scaleKey = getTileScaleKey(w, effectiveH, rows.length, isTightRow);
  const scale = TILE_SCALE_STYLES[scaleKey];
  const colClass = pickAutoGridCols(w, effectiveH, rows.length);
  const showDetail = !isTightRow && effectiveH >= 1.5;

  return (
    <div key="ready" className="lp-fade-up flex h-full flex-col gap-1.5">
      {!isTightRow && (
        <div className="flex shrink-0 items-center justify-between font-mono text-[10px] text-zinc-500">
          <span>Uptime {formatUptime(telemetry.uptime)}</span>
          <span className="rounded border border-zinc-800 bg-zinc-950/70 px-1.5 py-0.5 text-zinc-400">
            {sparklines ? 'Sparklines' : 'Bars'}
          </span>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="text-xs text-zinc-500">
          All telemetry sensors hidden in card settings.
        </p>
      ) : (
        <div className={`grid flex-1 auto-rows-fr ${scale.gap} ${colClass}`}>
          {rows.map((row) => (
            <div
              key={row.label}
              className={`flex flex-col justify-center rounded-lg border border-zinc-800/80 ${
                transparentBg ? 'bg-zinc-950/35' : 'bg-zinc-950/70'
              } ${scale.pad}`}
            >
              <div className="flex items-baseline justify-between gap-1.5">
                <span className={`font-mono font-medium text-zinc-400 ${scale.label}`}>
                  {row.label}
                </span>
                <span className={`font-mono font-semibold tabular-nums text-zinc-100 ${scale.value}`}>
                  {row.percent}%
                </span>
              </div>

              {sparklines ? (
                <div className="mt-1">
                  <Sparkline
                    samples={row.history}
                    color={row.color}
                    heightClass={
                      scaleKey === 'hero'
                        ? 'h-10'
                        : scaleKey === 'spacious'
                          ? 'h-8'
                          : isTightRow
                            ? 'h-4'
                            : 'h-6'
                    }
                  />
                </div>
              ) : (
                <div
                  className={`mt-1 w-full overflow-hidden rounded-full bg-zinc-800 ${
                    scaleKey === 'hero'
                      ? 'h-2'
                      : isTightRow
                        ? 'h-1'
                        : 'h-1.5'
                  }`}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(0, Math.min(100, row.percent))}%`,
                      backgroundColor: row.color,
                    }}
                  />
                </div>
              )}

              {showDetail && (
                <p className="mt-1 truncate font-mono text-[10px] text-zinc-500">
                  {row.detail}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ServiceHealthCardBody({
  card,
  serviceHealth,
  isHydrating = false,
  onRetry,
}) {
  if (!serviceHealth) {
    if (isHydrating) {
      return (
        <div className="grid h-full grid-cols-3 gap-1.5">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="lp-shimmer flex flex-col justify-center rounded-lg border border-zinc-800/70 px-2.5 py-2"
            >
              <div className="h-2.5 w-12 rounded bg-zinc-800/80" />
              <div className="mt-2 h-4 w-8 rounded bg-zinc-800/90" />
            </div>
          ))}
        </div>
      );
    }
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-center text-xs text-zinc-400">
        <span>Service health unavailable.</span>
        {onRetry && (
          <button
            type="button"
            onClick={() => onRetry()}
            className="cursor-pointer rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  const { w, effectiveH, isTightRow, transparentBg } = getCardDensity(card);
  const showOfflineList =
    card.config?.showOfflineList !== false &&
    effectiveH >= 1.5 &&
    serviceHealth.offlineApps?.length > 0;
  const pct =
    serviceHealth.monitored > 0
      ? Math.round((serviceHealth.online / serviceHealth.monitored) * 100)
      : 100;

  const scaleKey = getTileScaleKey(w, showOfflineList ? 1.5 : effectiveH, 3, isTightRow);
  const scale = TILE_SCALE_STYLES[scaleKey];
  const kpiColClass = w <= 2 && effectiveH >= 3 ? 'grid-cols-1' : 'grid-cols-3';

  return (
    <div key="ready" className="lp-fade-up flex h-full flex-col gap-1.5">
      {!isTightRow && (
        <div className="flex shrink-0 items-center justify-between font-mono text-[10px]">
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
      )}

      <div
        className={`grid auto-rows-fr ${scale.gap} ${kpiColClass} ${
          showOfflineList ? 'shrink-0' : 'flex-1'
        }`}
      >
        <div
          className={`flex flex-col justify-center rounded-lg border border-zinc-800/80 ${
            transparentBg ? 'bg-zinc-950/35' : 'bg-zinc-950/70'
          } ${scale.pad}`}
        >
          <div className={`font-mono text-zinc-400 ${scale.label}`}>ONLINE</div>
          <div className={`font-mono font-semibold tabular-nums text-emerald-300 ${scale.value}`}>
            {serviceHealth.online}
          </div>
        </div>
        <div
          className={`flex flex-col justify-center rounded-lg border border-zinc-800/80 ${
            transparentBg ? 'bg-zinc-950/35' : 'bg-zinc-950/70'
          } ${scale.pad}`}
        >
          <div className={`font-mono text-zinc-400 ${scale.label}`}>OFFLINE</div>
          <div
            className={`font-mono font-semibold tabular-nums ${scale.value} ${
              serviceHealth.offline > 0 ? 'text-red-400' : 'text-zinc-200'
            }`}
          >
            {serviceHealth.offline}
          </div>
        </div>
        <div
          className={`flex flex-col justify-center rounded-lg border border-zinc-800/80 ${
            transparentBg ? 'bg-zinc-950/35' : 'bg-zinc-950/70'
          } ${scale.pad}`}
        >
          <div className={`font-mono text-zinc-400 ${scale.label}`}>UNKNOWN</div>
          <div className={`font-mono font-semibold tabular-nums text-zinc-400 ${scale.value}`}>
            {serviceHealth.unknown}
          </div>
        </div>
      </div>

      {showOfflineList && (
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto lp-scroll rounded-lg border border-red-900/50 bg-red-950/20 px-2.5 py-1.5">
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
  isHydrating = false,
  onRetry,
}) {
  const { w, effectiveH, isTightRow, frameless, transparentBg } = getCardDensity(card);
  const intId = Number(card.config?.integrationId);
  const meta = availableIntegrations.find((a) => Number(a.id) === intId) || null;
  const result = integrations?.[String(intId)] || null;

  if (!meta) {
    return (
      <div className="flex h-full items-center rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs text-zinc-500">
        <span>
          Integration unavailable or disabled under{' '}
          <Link href="/settings?tab=dashboard" className="text-zinc-300 underline">
            Settings → Integrations
          </Link>
          .
        </span>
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
  const showMetaBar = !isTightRow;
  const scaleKey = getTileScaleKey(w, effectiveH - (showMetaBar ? 0.35 : 0), metrics.length, isTightRow);
  const scale = TILE_SCALE_STYLES[scaleKey];
  const metricColsClass = pickAutoGridCols(w, effectiveH, metrics.length);

  return (
    <div className="flex h-full flex-col gap-1.5">
      {showMetaBar && (
        <div className="flex shrink-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <AppIcon
              icon={icon}
              name={meta.title}
              size="sm"
              scale={0.7}
              variant="soft"
            />
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-zinc-200">
                {meta.title}
              </div>
              {w >= 3 && (
                <div className="truncate font-mono text-[10px] text-zinc-500">
                  {meta.providerName}
                </div>
              )}
            </div>
          </div>

          {meta.linked_app_url && /^https?:\/\//i.test(meta.linked_app_url) && (
            <a
              href={meta.linked_app_url}
              target={openInNewTab ? '_blank' : '_self'}
              rel={openInNewTab ? 'noopener noreferrer' : undefined}
              className="inline-flex shrink-0 items-center gap-1 rounded border border-zinc-800 bg-zinc-950/70 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
            >
              Open
              <ExternalLinkIcon className="h-2.5 w-2.5" />
            </a>
          )}
        </div>
      )}

      {result && !result.ok ? (
        <div className="rounded-lg border border-red-900/60 bg-red-950/30 px-2.5 py-1.5 text-[11px] text-red-200">
          {result.error || 'Failed to fetch metrics.'}
        </div>
      ) : !result ? (
        isHydrating ? (
          <div className="grid flex-1 grid-cols-2 gap-1.5">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="lp-shimmer flex flex-col justify-center rounded-lg border border-zinc-800/70 px-2.5 py-2"
              >
                <div className="h-2 w-12 rounded bg-zinc-800/80" />
                <div className="mt-1.5 h-3.5 w-10 rounded bg-zinc-800/90" />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-2 text-center text-[11px] text-zinc-400">
            <span>Unable to load metrics.</span>
            {onRetry && (
              <button
                type="button"
                onClick={() => onRetry()}
                className="cursor-pointer rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Retry
              </button>
            )}
          </div>
        )
      ) : metrics.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-1.5 text-[11px] text-zinc-500">
          No visible metrics selected.
        </div>
      ) : layout === 'list' ? (
        <div
          className={`flex min-h-0 flex-1 flex-col justify-evenly divide-y divide-zinc-800/60 overflow-y-auto lp-scroll rounded-lg ${
            frameless ? 'border-transparent bg-transparent' : 'border border-zinc-800/80 bg-zinc-950/70'
          }`}
        >
          {metrics.map((metric) => (
            <div
              key={metric.key}
              className={`flex items-center justify-between gap-2 ${
                isTightRow ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
              }`}
            >
              <span className="truncate text-zinc-400">{metric.label}</span>
              <span className="shrink-0 font-mono font-semibold tabular-nums text-zinc-100">
                {metric.value}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className={`grid flex-1 auto-rows-fr ${scale.gap} ${metricColsClass}`}>
          {metrics.map((metric) => (
            <div
              key={metric.key}
              className={`flex flex-col justify-center rounded-lg ${
                frameless
                  ? 'border border-transparent bg-transparent'
                  : transparentBg
                    ? 'border border-zinc-800/60 bg-zinc-950/35'
                    : 'border border-zinc-800/80 bg-zinc-950/70'
              } ${scale.pad}`}
            >
              <div className={`truncate text-zinc-400 ${scale.label}`}>
                {metric.label}
              </div>
              <div
                className={`mt-0.5 truncate font-mono font-semibold tabular-nums text-zinc-100 ${scale.value}`}
              >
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
  const { w, effectiveH, isTightRow, frameless, transparentBg } = getCardDensity(card);
  const cfg = card.config || {};
  const items = Array.isArray(cfg.items) ? cfg.items : [];
  const layout = cfg.layout || 'grid';
  const colSetting = cfg.columns || 'auto';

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

  const showTopStrip =
    !isTightRow && Boolean(cfg.subtitle || cfg.icon || linkUrl);
  const scaleKey =
    layout === 'hero'
      ? 'hero'
      : getTileScaleKey(w, effectiveH - (showTopStrip ? 0.35 : 0), resolvedItems.length, isTightRow);
  const scale = TILE_SCALE_STYLES[scaleKey];

  const gridColClass =
    colSetting && colSetting !== 'auto'
      ? EXPLICIT_METRIC_COL_CLASSES[colSetting] ||
        pickAutoGridCols(w, effectiveH, resolvedItems.length)
      : pickAutoGridCols(w, effectiveH, resolvedItems.length);

  return (
    <div className="flex h-full flex-col gap-1.5">
      {showTopStrip && (
        <div className="flex shrink-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {cfg.icon && (
              <AppIcon
                icon={cfg.icon}
                name={card.title}
                size="sm"
                scale={0.7}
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
              className="inline-flex shrink-0 items-center gap-1 rounded border border-zinc-800 bg-zinc-950/70 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
            >
              Open
              <ExternalLinkIcon className="h-2.5 w-2.5" />
            </a>
          )}
        </div>
      )}

      {resolvedItems.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-zinc-800 bg-zinc-950/40 px-3 py-2 text-center text-xs text-zinc-500">
          No metrics selected yet. Click Edit to pick metrics.
        </div>
      ) : layout === 'list' ? (
        <div
          className={`flex min-h-0 flex-1 flex-col justify-evenly divide-y divide-zinc-800/60 overflow-y-auto lp-scroll rounded-lg ${
            frameless ? 'border-transparent bg-transparent' : 'border border-zinc-800/80 bg-zinc-950/70'
          }`}
        >
          {resolvedItems.map((m) => {
            const accentStyle =
              METRIC_ACCENTS[m.accent] || METRIC_ACCENTS.default;
            return (
              <div
                key={m.id}
                title={m.error || undefined}
                className={`flex items-center justify-between gap-2 ${
                  isTightRow ? 'px-2 py-1' : 'px-3 py-1.5'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${accentStyle.dotClass}`}
                  />
                  <span className="truncate text-xs text-zinc-300">
                    {m.label}
                  </span>
                  {!isTightRow && m.showSource && m.sourceLabel && (
                    <span className="truncate rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[9px] text-zinc-500">
                      {m.sourceLabel}
                    </span>
                  )}
                </div>
                <span
                  className={`shrink-0 font-mono font-semibold tabular-nums ${
                    scaleKey === 'hero' || scaleKey === 'spacious'
                      ? 'text-sm'
                      : 'text-xs'
                  } ${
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
        <div className={`grid flex-1 auto-rows-fr ${scale.gap} ${gridColClass}`}>
          {resolvedItems.map((m) => {
            const accentStyle =
              METRIC_ACCENTS[m.accent] || METRIC_ACCENTS.default;
            return (
              <div
                key={m.id}
                title={m.error || undefined}
                className={`flex flex-col justify-center rounded-lg ${
                  frameless
                    ? 'border border-transparent bg-transparent'
                    : transparentBg
                      ? `border ${accentStyle.borderClass} bg-zinc-950/35`
                      : `border ${accentStyle.borderClass} bg-zinc-950/70`
                } ${scale.pad}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`truncate text-zinc-400 ${scale.label}`}>
                    {m.label}
                  </span>
                  {!isTightRow && w >= 2 && m.showSource && m.sourceLabel && (
                    <span className="max-w-[50%] truncate font-mono text-[9px] text-zinc-500">
                      {m.sourceLabel}
                    </span>
                  )}
                </div>
                <div
                  className={`mt-0.5 truncate font-mono font-semibold tabular-nums ${scale.value} ${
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
  const { w, h, hasHeader, effectiveH, frameless, transparentBg } = getCardDensity(card);
  const appId = Number(card.config?.appId);
  const app = apps.find((a) => Number(a.id) === appId) || null;

  if (!app) {
    return (
      <div className="flex h-full items-center justify-center rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2 py-2 text-center text-[11px] text-zinc-500">
        Select app in Edit
      </div>
    );
  }

  const styleMode = card.config?.style === 'banner' ? 'banner' : 'tile';
  const minDim = Math.min(w, effectiveH);
  const isTiny1x1 = w <= 1 && h <= 1;
  const health = app.has_health_check ? healthMap?.[app.id] : null;

  const iconScale =
    styleMode === 'banner'
      ? minDim >= 2
        ? 1.1
        : 0.85
      : isTiny1x1
        ? hasHeader
          ? 0.72
          : 0.9
        : minDim >= 3
          ? 1.75
          : minDim >= 2
            ? 1.35
            : 1;

  return (
    <a
      href={app.url}
      target={openInNewTab ? '_blank' : '_self'}
      rel={openInNewTab ? 'noopener noreferrer' : undefined}
      className={`group flex h-full w-full rounded-xl transition ${
        frameless
          ? 'border border-transparent bg-transparent hover:bg-zinc-900/35'
          : transparentBg
            ? 'border border-zinc-800/50 bg-zinc-950/25 hover:border-zinc-700/70 hover:bg-zinc-900/45'
            : 'border border-zinc-800/70 bg-zinc-950/60 hover:border-zinc-700 hover:bg-zinc-900/90'
      } ${
        styleMode === 'banner'
          ? 'items-center gap-3 px-3 py-2'
          : isTiny1x1
            ? 'flex-col items-center justify-center p-1 text-center'
            : 'flex-col items-center justify-center p-3 text-center'
      }`}
    >
      <div className="relative shrink-0">
        <AppIcon
          icon={app.icon}
          name={app.name}
          size={minDim >= 2 && styleMode !== 'banner' ? 'md' : 'sm'}
          scale={iconScale}
          badge={isAppLocalOnly(app) ? 'local' : null}
          badgeTitle="Local only (Caddy not active)"
        />
        {health && (
          <span className="absolute -right-1 -top-1 rounded-full bg-zinc-950 p-0.5">
            <HealthDot entry={health} />
          </span>
        )}
      </div>

      <div
        className={
          styleMode === 'banner'
            ? 'min-w-0 flex-1'
            : `${isTiny1x1 ? 'mt-0.5' : 'mt-1.5'} w-full min-w-0`
        }
      >
        <div
          className={`truncate font-semibold text-zinc-100 group-hover:text-white ${
            minDim >= 3
              ? 'text-base'
              : minDim >= 2
                ? 'text-sm'
                : isTiny1x1
                  ? 'text-[10px]'
                  : 'text-xs'
          }`}
        >
          {app.name}
        </div>
        {styleMode === 'banner' && app.description ? (
          <div className="truncate text-[11px] text-zinc-500">
            {app.description}
          </div>
        ) : !isTiny1x1 ? (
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
  const { w, effectiveH, isTightRow, frameless, transparentBg } = getCardDensity(card);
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

  if (selected.length === 0) {
    return (
      <div className="flex h-full items-center justify-center rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs text-zinc-500">
        No matching apps found. Adjust the category or app selection in Edit.
      </div>
    );
  }

  const autoCols =
    w <= 2
      ? 'grid-cols-1'
      : w <= 4
        ? selected.length === 1
          ? 'grid-cols-1'
          : 'grid-cols-2'
        : w <= 7
          ? selected.length <= 2
            ? 'grid-cols-2'
            : 'grid-cols-2 sm:grid-cols-3'
          : selected.length <= 3
            ? 'grid-cols-3'
            : 'grid-cols-2 sm:grid-cols-4';
  const colClass =
    cfg.columns && cfg.columns !== 'auto'
      ? PORTAL_GROUP_COL_CLASSES[String(cfg.columns)] || autoCols
      : autoCols;

  const estCols =
    w <= 2 ? 1 : w <= 4 ? 2 : w <= 7 ? 3 : 4;
  const estRows = Math.ceil(selected.length / estCols);
  const fitsWithoutScroll = estRows <= Math.max(1, Math.floor(effectiveH));

  const compact = cfg.iconSize === 'sm' || isTightRow;
  const iconScale = compact ? 0.75 : fitsWithoutScroll && effectiveH >= 3 ? 1.1 : 0.95;
  const showDescriptions = Boolean(cfg.showDescriptions) && !isTightRow;

  return (
    <div
      className={`grid min-h-0 flex-1 gap-1.5 overflow-y-auto lp-scroll ${
        fitsWithoutScroll ? 'auto-rows-fr h-full' : 'content-start'
      } ${colClass}`}
    >
      {selected.map((app) => {
        const health = app.has_health_check ? healthMap?.[app.id] : null;
        return (
          <a
            key={app.id}
            href={app.url}
            target={openInNewTab ? '_blank' : '_self'}
            rel={openInNewTab ? 'noopener noreferrer' : undefined}
            className={`group flex items-center gap-2.5 rounded-xl transition ${
              frameless
                ? 'border border-transparent bg-transparent hover:bg-zinc-900/40'
                : transparentBg
                  ? 'border border-zinc-800/50 bg-zinc-950/30 hover:border-zinc-700/80 hover:bg-zinc-900/50'
                  : 'border border-zinc-800/80 bg-zinc-950/60 hover:border-zinc-700 hover:bg-zinc-900'
            } ${compact ? 'px-2 py-1.5' : 'px-2.5 py-2'}`}
          >
            <div className="relative shrink-0">
              <AppIcon
                icon={app.icon}
                name={app.name}
                size="sm"
                scale={iconScale}
                badge={isAppLocalOnly(app) ? 'local' : null}
                badgeTitle="Local only (Caddy not active)"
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
  const { w, isTightRow, frameless, transparentBg } = getCardDensity(card);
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
  const showUrl = cfg.showUrl !== false && w >= 3;
  const gridColClass =
    w >= 8
      ? 'grid-cols-2 sm:grid-cols-4'
      : w >= 4
        ? 'grid-cols-2 sm:grid-cols-3'
        : w >= 2
          ? 'grid-cols-2'
          : 'grid-cols-1';

  return (
    <div className="flex h-full flex-col gap-1.5">
      <div className="min-h-0 flex-1 overflow-y-auto lp-scroll">
        {sliced.length === 0 ? (
          <div className="flex h-full items-center justify-center rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs text-zinc-500">
            <span>
              No bookmarks match this filter.{' '}
              <Link href="/bookmarks" className="text-zinc-300 underline">
                Manage Bookmarks
              </Link>
            </span>
          </div>
        ) : layout === 'grid' ? (
          <div className={`grid gap-1.5 ${gridColClass}`}>
            {sliced.map((bm) => (
              <a
                key={bm.id}
                href={bm.url}
                target={openInNewTab ? '_blank' : '_self'}
                rel={openInNewTab ? 'noopener noreferrer' : undefined}
                className={`group flex items-center gap-2 rounded-lg px-2.5 py-2 transition ${
                  frameless
                    ? 'border border-transparent bg-transparent hover:bg-zinc-900/40'
                    : transparentBg
                      ? 'border border-zinc-800/50 bg-zinc-950/30 hover:border-zinc-700 hover:bg-zinc-900/50'
                      : 'border border-zinc-800/80 bg-zinc-950/60 hover:border-zinc-700 hover:bg-zinc-900'
                }`}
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
          <div
            className={`divide-y divide-zinc-800/60 rounded-lg ${
              frameless
                ? 'border border-transparent bg-transparent'
                : transparentBg
                  ? 'border border-zinc-800/60 bg-zinc-950/30'
                  : 'border border-zinc-800/80 bg-zinc-950/60'
            }`}
          >
            {sliced.map((bm) => (
              <a
                key={bm.id}
                href={bm.url}
                target={openInNewTab ? '_blank' : '_self'}
                rel={openInNewTab ? 'noopener noreferrer' : undefined}
                className={`group flex items-center justify-between gap-2 transition hover:bg-zinc-900/50 ${
                  isTightRow ? 'px-2 py-1' : 'px-2.5 py-1.5'
                }`}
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
      </div>

      {!isTightRow && (
        <div className="flex shrink-0 items-center justify-between text-[10px] text-zinc-500">
          <span>
            Showing {sliced.length} of {items.length}
          </span>
          <Link href="/bookmarks" className="font-mono hover:text-zinc-300">
            Open Bookmarks →
          </Link>
        </div>
      )}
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
  const { w, h, isTightRow, frameless, transparentBg } = getCardDensity(card);
  const cfg = card.config || {};
  const mode = cfg.mode || 'all';
  const maxItems = Math.max(1, Math.min(30, Number(cfg.maxItems) || 6));
  const showImages = cfg.showImages !== false && !isTightRow && w >= 2;
  const showSummary = cfg.showSummary !== false && !isTightRow && h >= 2;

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
  const useTwoCols = w >= 8 && h >= 3 && sliced.length >= 2;

  return (
    <div className="flex h-full flex-col gap-1.5">
      <div className="min-h-0 flex-1 overflow-y-auto lp-scroll">
        {sliced.length === 0 ? (
          <div className="flex h-full items-center justify-center rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-3 text-xs text-zinc-500">
            <span>
              No RSS articles available for this view.{' '}
              <Link href="/rss" className="text-zinc-300 underline">
                Configure RSS feeds
              </Link>
            </span>
          </div>
        ) : (
          <div
            className={
              useTwoCols
                ? 'grid grid-cols-1 gap-2 sm:grid-cols-2'
                : 'space-y-1.5'
            }
          >
            {sliced.map((article) => {
              const isSaved = mode === 'saved' || savedSet.has(article.dedupe_key);
              const feedMeta = feedsById.get(Number(article.feed_id));
              const sourceName =
                article.source_name || feedMeta?.title || 'Feed';

              return (
                <div
                  key={article.dedupe_key || article.id}
                  className={`group flex items-start gap-2.5 rounded-lg transition ${
                    frameless
                      ? 'border border-transparent bg-transparent hover:bg-zinc-900/35'
                      : transparentBg
                        ? 'border border-zinc-800/50 bg-zinc-950/30 hover:border-zinc-700'
                        : 'border border-zinc-800/80 bg-zinc-950/65 hover:border-zinc-700'
                  } ${isTightRow ? 'p-1.5' : 'p-2'}`}
                >
                  {showImages && article.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={article.image_url}
                      alt=""
                      loading="lazy"
                      className="h-14 w-16 shrink-0 rounded-md bg-zinc-900 object-cover"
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
      </div>

      {!isTightRow && (
        <div className="flex shrink-0 items-center justify-between pt-0.5 text-[10px] text-zinc-500">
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
      )}
    </div>
  );
}

export function DashboardCardBody({
  card,
  data,
  isHydrating = false,
  onRetry,
  openInNewTab = true,
  onToggleRssSave,
  onRefreshRss,
  rssRefreshing,
}) {
  switch (card.card_type) {
    case 'telemetry':
      return (
        <TelemetryCardBody
          card={card}
          telemetry={data?.telemetry}
          isHydrating={isHydrating}
          onRetry={onRetry}
        />
      );
    case 'service_health':
      return (
        <ServiceHealthCardBody
          card={card}
          serviceHealth={data?.serviceHealth}
          isHydrating={isHydrating}
          onRetry={onRetry}
        />
      );
    case 'integration':
      return (
        <IntegrationCardBody
          card={card}
          integrations={data?.integrations}
          availableIntegrations={data?.availableIntegrations}
          openInNewTab={openInNewTab}
          isHydrating={isHydrating}
          onRetry={onRetry}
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
