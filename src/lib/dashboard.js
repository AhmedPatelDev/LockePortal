/**
 * Client-safe helpers, constants, 2D grid coordinate math, smart mobile layout conversion,
 * and metric resolvers for the customizable per-admin Dashboard.
 */

import {
  DEFAULT_SIDE_MARGIN,
  MAX_SIDE_MARGIN,
  getEffectiveSideMarginPx,
  normalizeGridMargin,
} from './layout.js';

export const MIN_GRID_CELL_SIZE = 74;
export const GRID_CELL_SIZE = 104;
export const MAX_GRID_CELL_SIZE = 126;
export const GRID_ROW_HEIGHT = GRID_CELL_SIZE;
export const GRID_GAP = 12;
export const GRID_CELL_STEP = GRID_CELL_SIZE + GRID_GAP;
export const REFERENCE_VIEWPORT_PX = 1800;
export const DEFAULT_GRID_COLUMNS = 12;
export const GRID_COLUMNS = DEFAULT_GRID_COLUMNS;
export const MIN_GRID_COLUMNS = 4;
export const MAX_GRID_COLUMNS = 32;
export const MIN_COL_SPAN = 1;
export const MAX_COL_SPAN = MAX_GRID_COLUMNS;
export const MIN_ROW_SPAN = 1;
export const MAX_ROW_SPAN = 12;
export const MAX_GRID_Y = 200;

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

export const SIZE_PRESETS = [
  { label: '1×1', w: 1, h: 1 },
  { label: '1×2', w: 1, h: 2 },
  { label: '2×2', w: 2, h: 2 },
  { label: '2×4', w: 2, h: 4 },
  { label: '2×5', w: 2, h: 5 },
  { label: '4×2', w: 4, h: 2 },
  { label: '6×2', w: 6, h: 2 },
  { label: '6×4', w: 6, h: 4 },
];

export const CARD_TYPE_META = {
  telemetry: {
    id: 'telemetry',
    label: 'System Telemetry',
    description: 'Host CPU, RAM, disk, and NVIDIA GPU metrics with bars or sparklines.',
    defaultTitle: 'System Telemetry',
    defaultColSpan: 6,
    defaultRowSpan: 2,
    minColSpan: 1,
    maxColSpan: MAX_GRID_COLUMNS,
  },
  service_health: {
    id: 'service_health',
    label: 'Service Health',
    description: 'Live online/offline summary and failing service breakdown alerts.',
    defaultTitle: 'Service Health',
    defaultColSpan: 6,
    defaultRowSpan: 2,
    minColSpan: 1,
    maxColSpan: MAX_GRID_COLUMNS,
  },
  custom_metrics: {
    id: 'custom_metrics',
    label: 'Custom Metric Card',
    description:
      'Combine metrics from multiple integrations, telemetry, or health checks into one bespoke card.',
    defaultTitle: 'Custom Metrics',
    defaultColSpan: 4,
    defaultRowSpan: 2,
    minColSpan: 1,
    maxColSpan: MAX_GRID_COLUMNS,
  },
  integration: {
    id: 'integration',
    label: 'Service Integration',
    description: 'Display metrics from any configured self-hosted service integration.',
    defaultTitle: 'Service Integration',
    defaultColSpan: 4,
    defaultRowSpan: 2,
    minColSpan: 1,
    maxColSpan: MAX_GRID_COLUMNS,
  },
  portal_app: {
    id: 'portal_app',
    label: 'Portal App Icon',
    description: 'Pin a single Portal app or Service shortcut card with live health status.',
    defaultTitle: 'App Shortcut',
    defaultColSpan: 1,
    defaultRowSpan: 1,
    minColSpan: 1,
    maxColSpan: MAX_GRID_COLUMNS,
  },
  portal_group: {
    id: 'portal_group',
    label: 'Portal Group',
    description: 'Display a group of Portal apps or Services by category, section, or hand-picked items.',
    defaultTitle: 'Quick Apps',
    defaultColSpan: 6,
    defaultRowSpan: 3,
    minColSpan: 1,
    maxColSpan: MAX_GRID_COLUMNS,
  },
  bookmarks: {
    id: 'bookmarks',
    label: 'Bookmarks',
    description: 'Access your personal bookmarks filtered by all items, category, or custom selection.',
    defaultTitle: 'Bookmarks',
    defaultColSpan: 3,
    defaultRowSpan: 4,
    minColSpan: 1,
    maxColSpan: MAX_GRID_COLUMNS,
  },
  rss: {
    id: 'rss',
    label: 'RSS Stream',
    description: 'Read live headlines from your RSS categories, individual feeds, or saved articles.',
    defaultTitle: 'RSS Feed',
    defaultColSpan: 6,
    defaultRowSpan: 4,
    minColSpan: 1,
    maxColSpan: MAX_GRID_COLUMNS,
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

export function clampColSpan(value, fallback = 4, maxCols = MAX_GRID_COLUMNS) {
  const limit = Math.max(MIN_COL_SPAN, Math.min(MAX_GRID_COLUMNS, Math.trunc(Number(maxCols) || MAX_GRID_COLUMNS)));
  const n = Number(value);
  if (!Number.isFinite(n)) return Math.max(MIN_COL_SPAN, Math.min(limit, fallback));
  return Math.max(MIN_COL_SPAN, Math.min(limit, Math.round(n)));
}

export function clampRowSpan(value, fallback = 2) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(MIN_ROW_SPAN, Math.min(MAX_ROW_SPAN, Math.round(n)));
}

export function clampGridX(value, colSpan = 1, maxCols = MAX_GRID_COLUMNS) {
  const limit = Math.max(1, Math.min(MAX_GRID_COLUMNS, Math.trunc(Number(maxCols) || MAX_GRID_COLUMNS)));
  const w = clampColSpan(colSpan, 1, limit);
  const maxX = Math.max(0, limit - w);
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(maxX, Math.round(n)));
}

export function clampGridY(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(MAX_GRID_Y, Math.round(n)));
}

export function clampGridColumns(value, fallback = DEFAULT_GRID_COLUMNS) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(MIN_GRID_COLUMNS, Math.min(MAX_GRID_COLUMNS, Math.trunc(n)));
}

/**
 * Exact pixel width occupied by `columns` square grid cells with 12px gaps.
 */
export function computeGridPixelWidth(columns, cellSize = GRID_CELL_SIZE) {
  const cols = Math.max(1, Math.trunc(Number(columns) || 1));
  const size = Math.max(MIN_GRID_CELL_SIZE, Math.min(MAX_GRID_CELL_SIZE, Number(cellSize) || GRID_CELL_SIZE));
  return cols * size + Math.max(0, cols - 1) * GRID_GAP;
}

/**
 * Compute how many equal baseline (104px) grid columns fit inside `availableWidthPx`.
 */
export function computeGridColumnsForWidth(availableWidthPx) {
  const width = Math.max(0, Number(availableWidthPx) || 0);
  const raw = Math.floor((width + GRID_GAP) / GRID_CELL_STEP);
  return Math.max(MIN_GRID_COLUMNS, Math.min(MAX_GRID_COLUMNS, raw));
}

/**
 * Compute the consistent desktop column count for a percentage side margin (`0..35%`).
 * Uses a canonical reference viewport so the same `%` side margin yields the same number
 * of Dashboard columns across laptops, 1080p, 1440p, and ultrawide monitors.
 */
export function computeGridColumnsForMarginPct(marginPct = DEFAULT_SIDE_MARGIN) {
  const pct = normalizeGridMargin(marginPct, DEFAULT_SIDE_MARGIN);
  const refAvailable = Math.max(
    0,
    Math.round(REFERENCE_VIEWPORT_PX * (1 - (2 * pct) / 100))
  );
  return computeGridColumnsForWidth(refAvailable);
}

/**
 * Compute the adaptive desktop Dashboard grid geometry for the active `%` margin and
 * live container width. Keeps column count tied strictly to the `%` margin while scaling
 * square cells gracefully between 74px and 126px across different monitor sizes.
 */
export function computeDashboardGridLayout(
  availableWidthPx,
  marginPct = DEFAULT_SIDE_MARGIN,
  minRequiredCols = 0
) {
  const visibleCols = computeGridColumnsForMarginPct(marginPct);
  const renderCols = Math.max(
    visibleCols,
    Math.max(0, Math.trunc(Number(minRequiredCols) || 0))
  );
  const avail = Math.max(0, Number(availableWidthPx) || 0);
  const rawCell =
    avail > 0
      ? Math.floor((avail - Math.max(0, renderCols - 1) * GRID_GAP) / renderCols)
      : GRID_CELL_SIZE;
  const cellSize = Math.max(
    MIN_GRID_CELL_SIZE,
    Math.min(MAX_GRID_CELL_SIZE, rawCell)
  );
  const cellStep = cellSize + GRID_GAP;
  const gridPixelWidth =
    renderCols * cellSize + Math.max(0, renderCols - 1) * GRID_GAP;
  const overflowsHorizontally = avail > 0 && gridPixelWidth > avail + 2;

  return {
    visibleCols,
    renderCols,
    cellSize,
    cellStep,
    gridPixelWidth,
    overflowsHorizontally,
  };
}

/**
 * Compute how many equal grid columns fit for a viewport width + percentage side margin.
 * On desktop (>= 1024px) column count stays anchored to the `%` margin for cross-monitor parity.
 */
export function computeGridColumnsForViewport(
  viewportWidthPx,
  marginPct = DEFAULT_SIDE_MARGIN
) {
  const vw = Math.max(320, Number(viewportWidthPx) || 1280);
  if (vw >= 1024) {
    return computeGridColumnsForMarginPct(marginPct);
  }
  const effectiveMargin = getEffectiveSideMarginPx(vw, marginPct);
  const availableWidth = Math.max(0, vw - 2 * effectiveMargin);
  return computeGridColumnsForWidth(availableWidth);
}

/**
 * Evaluate whether changing Dashboard's side margin (`0..35%`) would reduce the canonical
 * column count so that it overlaps any existing widget's right edge.
 */
export function evaluateMarginForDashboard(
  cards = [],
  viewportWidthPx,
  targetMarginPct
) {
  const vw = Math.max(320, Number(viewportWidthPx) || 1280);
  const normalizedTarget = normalizeGridMargin(targetMarginPct, DEFAULT_SIDE_MARGIN);
  const nextCols = computeGridColumnsForMarginPct(normalizedTarget);

  let requiredCols = 0;
  const collidingCards = [];
  for (const card of cards || []) {
    const cx = Number(card.grid_x);
    const cw = clampColSpan(card.col_span, 1, MAX_GRID_COLUMNS);
    const rightEdge = (Number.isFinite(cx) && cx >= 0 ? Math.trunc(cx) : 0) + cw;
    requiredCols = Math.max(requiredCols, rightEdge);
    if (rightEdge > nextCols) {
      collidingCards.push(card);
    }
  }

  let maxSafeMarginPct = MAX_SIDE_MARGIN;
  if (requiredCols > 0) {
    maxSafeMarginPct = 0;
    for (let m = 0; m <= MAX_SIDE_MARGIN; m += 1) {
      if (computeGridColumnsForMarginPct(m) >= requiredCols) {
        maxSafeMarginPct = m;
      } else {
        break;
      }
    }
  }

  return {
    safe: collidingCards.length === 0,
    targetMarginPct: normalizedTarget,
    targetMarginPx: normalizedTarget,
    nextCols,
    requiredCols,
    maxSafeMarginPct,
    maxSafeMarginPx: maxSafeMarginPct,
    collidingCards,
    viewportWidthPx: vw,
  };
}

/**
 * Return true if two `{ x, y, w, h }` rectangles overlap.
 */
export function rectsOverlap(a, b) {
  if (!a || !b) return false;
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

/**
 * Check whether `{ x, y, w, h }` fits inside the 12-column canvas and does
 * not collide with any other placed card's full `{ grid_x, grid_y, col_span, row_span }` footprint.
 */
export function canPlaceRect(cards = [], rect, ignoreCardId = null, cols = GRID_COLUMNS) {
  if (!rect) return false;
  if (
    !Number.isInteger(rect.x) ||
    !Number.isInteger(rect.y) ||
    !Number.isInteger(rect.w) ||
    !Number.isInteger(rect.h)
  ) {
    return false;
  }
  if (rect.x < 0 || rect.y < 0 || rect.w < 1 || rect.h < 1 || rect.x + rect.w > cols) {
    return false;
  }

  for (const card of cards || []) {
    if (ignoreCardId != null && Number(card.id) === Number(ignoreCardId)) {
      continue;
    }
    const cx = Number(card.grid_x);
    const cy = Number(card.grid_y);
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || cx < 0 || cy < 0) {
      continue;
    }
    const cw = clampColSpan(card.col_span, 1);
    const ch = clampRowSpan(card.row_span, 1);
    if (rectsOverlap(rect, { x: cx, y: cy, w: cw, h: ch })) {
      return false;
    }
  }
  return true;
}

/**
 * Find the first free non-overlapping `{ x, y }` position for a card of width `w` and height `h`.
 * Uses `(preferredX, preferredY)` first if valid and free; otherwise scans top-to-bottom, left-to-right.
 */
export function findFirstFreeSlot(
  cards = [],
  w = 4,
  h = 2,
  cols = GRID_COLUMNS,
  preferredX = null,
  preferredY = null
) {
  const width = clampColSpan(w, 1);
  const height = clampRowSpan(h, 1);

  if (preferredX !== null && preferredX !== undefined && preferredY !== null && preferredY !== undefined) {
    const px = Number(preferredX);
    const py = Number(preferredY);
    if (
      Number.isInteger(px) &&
      Number.isInteger(py) &&
      canPlaceRect(cards, { x: px, y: py, w: width, h: height }, null, cols)
    ) {
      return { x: px, y: py };
    }
  }

  let maxBottom = 0;
  for (const c of cards || []) {
    const cy = Number(c.grid_y);
    const ch = clampRowSpan(c.row_span, 1);
    if (Number.isFinite(cy) && cy >= 0) {
      maxBottom = Math.max(maxBottom, cy + ch);
    }
  }

  const limitY = Math.min(MAX_GRID_Y, maxBottom + 12);
  for (let y = 0; y <= limitY; y += 1) {
    for (let x = 0; x <= cols - width; x += 1) {
      if (canPlaceRect(cards, { x, y, w: width, h: height }, null, cols)) {
        return { x, y };
      }
    }
  }

  return { x: 0, y: maxBottom };
}

/**
 * Scan placed cards (ordered oldest-first by id) and relocate any card that is
 * out-of-bounds or overlapping an earlier card into the first available free slot.
 */
export function resolveOverlappingCards(cards = [], cols = GRID_COLUMNS) {
  const ordered = [...(cards || [])].sort(
    (a, b) => Number(a.id || 0) - Number(b.id || 0)
  );
  const placed = [];
  const relocated = [];

  for (const card of ordered) {
    const w = clampColSpan(card.col_span, 4);
    const h = clampRowSpan(card.row_span, 2);
    const rawX = Number(card.grid_x);
    const rawY = Number(card.grid_y);
    const candidate = { x: rawX, y: rawY, w, h };

    if (
      Number.isInteger(rawX) &&
      Number.isInteger(rawY) &&
      canPlaceRect(placed, candidate, null, cols)
    ) {
      placed.push({ ...card, col_span: w, row_span: h, grid_x: rawX, grid_y: rawY });
    } else {
      const slot = findFirstFreeSlot(placed, w, h, cols);
      const fixed = { ...card, col_span: w, row_span: h, grid_x: slot.x, grid_y: slot.y };
      placed.push(fixed);
      relocated.push({ id: card.id, grid_x: slot.x, grid_y: slot.y });
    }
  }

  return { cards: placed, relocated };
}

/**
 * Compute how many row tracks the desktop 2D grid canvas should render.
 */
export function getGridTotalRows(cards = [], extraRows = 2, minRows = 6) {
  let maxBottom = 0;
  for (const c of cards || []) {
    const cy = Number(c.grid_y);
    const ch = clampRowSpan(c.row_span, 1);
    if (Number.isFinite(cy) && cy >= 0) {
      maxBottom = Math.max(maxBottom, cy + ch);
    }
  }
  return Math.max(minRows, maxBottom + extraRows);
}

/**
 * Smart non-destructive conversion from explicit 12-col desktop 2D coordinates
 * into a clean 2-column responsive mobile/tablet stack.
 * Preserves natural reading order (top-to-bottom, left-to-right) and collapses empty desktop gaps.
 */
export function computeMobileLayout(cards = []) {
  const sorted = [...(cards || [])].sort((a, b) => {
    const ay = Number.isFinite(Number(a.grid_y)) ? Number(a.grid_y) : 0;
    const by = Number.isFinite(Number(b.grid_y)) ? Number(b.grid_y) : 0;
    if (ay !== by) return ay - by;
    const ax = Number.isFinite(Number(a.grid_x)) ? Number(a.grid_x) : 0;
    const bx = Number.isFinite(Number(b.grid_x)) ? Number(b.grid_x) : 0;
    if (ax !== bx) return ax - bx;
    return Number(a.id || 0) - Number(b.id || 0);
  });

  return sorted.map((card) => {
    const w = clampColSpan(card.col_span, 4);
    const h = clampRowSpan(card.row_span, 2);
    const isTinyTile =
      (card.card_type === 'portal_app' && card.config?.style !== 'banner') ||
      (w <= 2 && h <= 2);

    let spanClass = 'col-span-2';
    if (isTinyTile) {
      spanClass = 'col-span-1';
    } else if (w <= 3) {
      spanClass = 'col-span-2 sm:col-span-1';
    }

    const listHeavy =
      card.card_type === 'rss' ||
      card.card_type === 'bookmarks' ||
      card.card_type === 'portal_group';

    return {
      card,
      spanClass,
      maxBodyHeightClass: listHeavy ? 'max-h-96' : '',
    };
  });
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
    const meta =
      (availableIntegrations || []).find((a) => Number(a.id) === intId) || null;
    const live = integrations?.[String(intId)] || integrations?.[intId] || null;
    const metricDef = meta?.metrics?.find((m) => m.key === item.metricKey);
    defaultLabel = metricDef?.label || item.metricKey || 'Metric';
    sourceLabel =
      meta?.title || live?.providerName || meta?.providerName || 'Integration';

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
          resolved.value === undefined ||
          resolved.value === null ||
          resolved.value === ''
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
    const def = BUILTIN_METRIC_SOURCES.telemetry.find(
      (m) => m.key === item.metricKey
    );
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
    const def = BUILTIN_METRIC_SOURCES.health.find(
      (m) => m.key === item.metricKey
    );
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
