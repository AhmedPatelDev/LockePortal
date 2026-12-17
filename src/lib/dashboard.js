/**
 * Client-safe helpers, constants, Tailwind span maps, and metric resolvers
 * for the customizable per-admin Dashboard and landing route resolution.
 */

export const VALID_CARD_TYPES = [
  'telemetry',
  'service_health',
  'integration',
  'custom_metrics',
  'portal_app',
  'portal_group',
  'bookmarks',
  'rss',
];

export const VALID_CARD_TYPE_SET = new Set(VALID_CARD_TYPES);

export const COL_SPAN_STEPS = [2, 3, 4, 6, 8, 9, 12];
export const ROW_SPAN_STEPS = [1, 2, 3, 4];

export const COL_SPAN_CLASSES = {
  2: 'md:col-span-2 xl:col-span-2',
  3: 'md:col-span-3 xl:col-span-3',
  4: 'md:col-span-3 xl:col-span-4',
  5: 'md:col-span-3 xl:col-span-5',
  6: 'md:col-span-6 xl:col-span-6',
  7: 'md:col-span-6 xl:col-span-7',
  8: 'md:col-span-6 xl:col-span-8',
  9: 'md:col-span-6 xl:col-span-9',
  10: 'md:col-span-6 xl:col-span-10',
  11: 'md:col-span-6 xl:col-span-11',
  12: 'md:col-span-6 xl:col-span-12',
};

export const ROW_SPAN_CLASSES = {
  1: 'row-span-1',
  2: 'md:row-span-2',
  3: 'md:row-span-3',
  4: 'md:row-span-4',
};

export const CARD_TYPE_META = {
  telemetry: {
    id: 'telemetry',
    label: 'System Telemetry',
    description: 'Host CPU, RAM, disk, and NVIDIA GPU metrics with bars or sparklines.',
    defaultTitle: 'System Telemetry',
    defaultColSpan: 6,
    defaultRowSpan: 1,
    minColSpan: 2,
    maxColSpan: 12,
  },
  service_health: {
    id: 'service_health',
    label: 'Service Health',
    description: 'Live online/offline summary and failing service breakdown alerts.',
    defaultTitle: 'Service Health',
    defaultColSpan: 6,
    defaultRowSpan: 1,
    minColSpan: 2,
    maxColSpan: 12,
  },
  custom_metrics: {
    id: 'custom_metrics',
    label: 'Custom Metric Card',
    description:
      'Combine metrics from multiple integrations, telemetry, or health checks into one bespoke card.',
    defaultTitle: 'Custom Metrics',
    defaultColSpan: 4,
    defaultRowSpan: 1,
    minColSpan: 2,
    maxColSpan: 12,
  },
  integration: {
    id: 'integration',
    label: 'Service Integration',
    description: 'Display metrics from any configured self-hosted service integration.',
    defaultTitle: 'Service Integration',
    defaultColSpan: 4,
    defaultRowSpan: 1,
    minColSpan: 2,
    maxColSpan: 12,
  },
  portal_app: {
    id: 'portal_app',
    label: 'Portal App Icon',
    description: 'Pin a single Portal app or Service shortcut card with live health status.',
    defaultTitle: 'App Shortcut',
    defaultColSpan: 2,
    defaultRowSpan: 1,
    minColSpan: 2,
    maxColSpan: 6,
  },
  portal_group: {
    id: 'portal_group',
    label: 'Portal Group',
    description: 'Display a group of Portal apps or Services by category, section, or hand-picked items.',
    defaultTitle: 'Quick Apps',
    defaultColSpan: 6,
    defaultRowSpan: 2,
    minColSpan: 2,
    maxColSpan: 12,
  },
  bookmarks: {
    id: 'bookmarks',
    label: 'Bookmarks',
    description: 'Access your personal bookmarks filtered by all items, category, or custom selection.',
    defaultTitle: 'Bookmarks',
    defaultColSpan: 4,
    defaultRowSpan: 2,
    minColSpan: 2,
    maxColSpan: 12,
  },
  rss: {
    id: 'rss',
    label: 'RSS Stream',
    description: 'Read live headlines from your RSS categories, individual feeds, or saved articles.',
    defaultTitle: 'RSS Feed',
    defaultColSpan: 6,
    defaultRowSpan: 2,
    minColSpan: 3,
    maxColSpan: 12,
  },
};

export const BUILTIN_METRIC_SOURCES = {
  telemetry: [
    { key: 'cpu_percent', label: 'CPU %' },
    { key: 'cpu_load', label: 'CPU Load (1m)' },
    { key: 'ram_percent', label: 'RAM %' },
    { key: 'ram_used', label: 'RAM Used / Total' },
    { key: 'disk_percent', label: 'Disk %' },
    { key: 'disk_used', label: 'Disk Used / Total' },
    { key: 'gpu_percent', label: 'GPU Utilization' },
    { key: 'gpu_temp', label: 'GPU Temperature' },
    { key: 'uptime', label: 'Host Uptime' },
  ],
  health: [
    { key: 'online', label: 'Online Services' },
    { key: 'offline', label: 'Offline Services' },
    { key: 'monitored', label: 'Monitored Total' },
    { key: 'uptime_pct', label: 'Uptime %' },
  ],
};

export const METRIC_ACCENTS = {
  default: {
    id: 'default',
    label: 'Default',
    valueClass: 'text-zinc-100',
    borderClass: 'border-zinc-800/80',
    dotClass: 'bg-zinc-400',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald',
    valueClass: 'text-emerald-300',
    borderClass: 'border-emerald-900/50',
    dotClass: 'bg-emerald-400',
  },
  sky: {
    id: 'sky',
    label: 'Sky',
    valueClass: 'text-sky-300',
    borderClass: 'border-sky-900/50',
    dotClass: 'bg-sky-400',
  },
  amber: {
    id: 'amber',
    label: 'Amber',
    valueClass: 'text-amber-300',
    borderClass: 'border-amber-900/50',
    dotClass: 'bg-amber-400',
  },
  violet: {
    id: 'violet',
    label: 'Violet',
    valueClass: 'text-violet-300',
    borderClass: 'border-violet-900/50',
    dotClass: 'bg-violet-400',
  },
  rose: {
    id: 'rose',
    label: 'Rose',
    valueClass: 'text-rose-300',
    borderClass: 'border-rose-900/50',
    dotClass: 'bg-rose-400',
  },
};

/**
 * Resolve which landing tab a user should open after sign-in / visiting `/`.
 * Admins default to `'dashboard'` when `landing_tab` is `'auto'` or unset;
 * non-admins default to `'portal'` and cannot resolve `'dashboard'` or `'services'`.
 */
export function resolveLandingTab(prefs = {}, isAdmin = false) {
  const raw = typeof prefs?.landing_tab === 'string' ? prefs.landing_tab.trim() : '';
  if (!raw || raw === 'auto') {
    return isAdmin ? 'dashboard' : 'portal';
  }
  if (!isAdmin && (raw === 'dashboard' || raw === 'services')) {
    return 'portal';
  }
  return raw;
}

export function clampColSpan(value, fallback = 4) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(2, Math.min(12, Math.round(n)));
}

export function clampRowSpan(value, fallback = 1) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(4, Math.round(n)));
}

export function formatUptime(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s < 0) return '—';
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString();
}

/**
 * Resolve a custom metric item descriptor against live telemetry, health, and integration payloads.
 */
export function resolveCustomMetricItem(
  item = {},
  {
    telemetry = null,
    serviceHealth = null,
    integrations = {},
    availableIntegrations = [],
  } = {}
) {
  const sourceType = item.sourceType || 'integration';
  const accent = METRIC_ACCENTS[item.accent] ? item.accent : 'default';
  const prefix = typeof item.prefix === 'string' ? item.prefix : '';
  const suffix = typeof item.suffix === 'string' ? item.suffix : '';

  let rawValue = '—';
  let defaultLabel = item.metricKey || 'Metric';
  let sourceLabel = '';
  let status = 'ok';
  let error = '';

  if (sourceType === 'integration') {
    const intId = Number(item.integrationId);
    const meta = (availableIntegrations || []).find((a) => Number(a.id) === intId) || null;
    const live = integrations?.[String(intId)] || integrations?.[intId] || null;
    const metricDef = meta?.metrics?.find((m) => m.key === item.metricKey);
    defaultLabel = metricDef?.label || item.metricKey || 'Metric';
    sourceLabel = meta?.title || live?.providerName || meta?.providerName || 'Integration';

    if (!meta && !live) {
      rawValue = '—';
      status = 'empty';
    } else if (live && live.ok === false) {
      rawValue = 'Error';
      status = 'error';
      error = live.error || 'Integration fetch failed';
    } else if (live) {
      const fromAll = live.allMetrics?.[item.metricKey];
      const fromVisible = Array.isArray(live.metrics)
        ? live.metrics.find((m) => m.key === item.metricKey)
        : null;
      const resolved = fromAll || fromVisible;
      if (resolved) {
        defaultLabel = resolved.label || defaultLabel;
        rawValue =
          resolved.value === undefined || resolved.value === null || resolved.value === ''
            ? '—'
            : String(resolved.value);
      } else {
        rawValue = '—';
        status = 'empty';
      }
    } else {
      rawValue = '—';
      status = 'empty';
    }
  } else if (sourceType === 'telemetry') {
    const def = BUILTIN_METRIC_SOURCES.telemetry.find((m) => m.key === item.metricKey);
    defaultLabel = def?.label || item.metricKey || 'Telemetry';
    sourceLabel = 'System Telemetry';

    if (!telemetry) {
      rawValue = '—';
      status = 'empty';
    } else {
      switch (item.metricKey) {
        case 'cpu_percent':
          rawValue = `${telemetry.cpu?.percent ?? 0}%`;
          break;
        case 'cpu_load':
          rawValue = String((telemetry.cpu?.load || [0])[0] ?? 0);
          break;
        case 'ram_percent':
          rawValue = `${telemetry.ram?.percent ?? 0}%`;
          break;
        case 'ram_used':
          rawValue = `${telemetry.ram?.usedGb ?? 0} / ${telemetry.ram?.totalGb ?? 0} GiB`;
          break;
        case 'disk_percent':
          rawValue = telemetry.disk?.available
            ? `${telemetry.disk?.percent ?? 0}%`
            : '—';
          break;
        case 'disk_used':
          rawValue = telemetry.disk?.available
            ? `${telemetry.disk?.usedGb ?? 0} / ${telemetry.disk?.totalGb ?? 0} GiB`
            : '—';
          break;
        case 'gpu_percent':
          rawValue = telemetry.gpu?.available
            ? `${telemetry.gpu?.utilization ?? 0}%`
            : '—';
          break;
        case 'gpu_temp':
          rawValue =
            telemetry.gpu?.available && telemetry.gpu?.temperature != null
              ? `${telemetry.gpu.temperature}°C`
              : '—';
          break;
        case 'uptime':
          rawValue = formatUptime(telemetry.uptime);
          break;
        default:
          rawValue = '—';
          status = 'empty';
      }
    }
  } else if (sourceType === 'health') {
    const def = BUILTIN_METRIC_SOURCES.health.find((m) => m.key === item.metricKey);
    defaultLabel = def?.label || item.metricKey || 'Health';
    sourceLabel = 'Service Health';

    if (!serviceHealth) {
      rawValue = '—';
      status = 'empty';
    } else {
      switch (item.metricKey) {
        case 'online':
          rawValue = String(serviceHealth.online ?? 0);
          break;
        case 'offline':
          rawValue = String(serviceHealth.offline ?? 0);
          break;
        case 'monitored':
          rawValue = String(serviceHealth.monitored ?? 0);
          break;
        case 'uptime_pct': {
          const pct =
            serviceHealth.monitored > 0
              ? Math.round((serviceHealth.online / serviceHealth.monitored) * 100)
              : 100;
          rawValue = `${pct}%`;
          break;
        }
        default:
          rawValue = '—';
          status = 'empty';
      }
    }
  }

  const label =
    typeof item.label === 'string' && item.label.trim()
      ? item.label.trim()
      : defaultLabel;

  const displayValue =
    status === 'ok' && rawValue !== '—'
      ? `${prefix}${rawValue}${suffix}`
      : rawValue;

  return {
    id: item.id || `${sourceType}:${item.integrationId || ''}:${item.metricKey}`,
    key: item.metricKey || '',
    label,
    value: displayValue,
    rawValue,
    sourceLabel,
    showSource: Boolean(item.showSource),
    accent,
    status,
    error,
  };
}
