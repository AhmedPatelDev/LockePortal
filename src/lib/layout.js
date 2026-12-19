export const CARD_SIZE_OPTIONS = [
  {
    id: 'icon',
    label: 'Icon Only',
    desc: 'Compact square tiles (~80px) with icon and centered label',
  },
  {
    id: 'medium',
    label: 'Medium',
    desc: 'Standard balanced cards with icon, title, and concise description',
  },
  {
    id: 'large',
    label: 'Large',
    desc: 'Spacious cards with larger icons, generous padding, and fuller descriptions',
  },
];

export const VALID_CARD_SIZES = new Set(CARD_SIZE_OPTIONS.map((o) => o.id));

export const CARD_GAP_PRESETS = [
  { label: 'Tight', value: 6 },
  { label: 'Default', value: 10 },
  { label: 'Medium', value: 16 },
  { label: 'Spacious', value: 24 },
];

export const MIN_SIDE_MARGIN = 0;
export const MAX_SIDE_MARGIN = 35;
export const SIDE_MARGIN_STEP = 1;
export const DEFAULT_SIDE_MARGIN = 10;
export const MOBILE_SIDE_MARGIN = 12;
export const MAX_MARGIN_VIEWPORT_RATIO = 0.35;
export const LEGACY_PIXEL_REFERENCE_VIEWPORT = 1440;

export const LEGACY_MARGIN_MAP = {
  none: 2,
  sm: 5,
  md: 10,
  lg: 16,
  xl: 24,
};

export const SIDE_MARGIN_PRESETS = [
  { id: 'edge', label: 'Edge', value: 0, desc: '0% · Flush to edges (100% width)' },
  { id: 'full', label: 'Full', value: 2, desc: '2% · Minimal breathing room (96% width)' },
  { id: 'wide', label: 'Wide', value: 5, desc: '5% · Generous canvas (90% width)' },
  { id: 'default', label: 'Default', value: 10, desc: '10% · Balanced frame (80% width)' },
  { id: 'focused', label: 'Focused', value: 16, desc: '16% · Centered focus (68% width)' },
  { id: 'narrow', label: 'Narrow', value: 24, desc: '24% · Compact column (52% width)' },
];

export const GRID_MARGIN_OPTIONS = [
  {
    id: 'none',
    label: 'Full Width',
    desc: 'Minimal edge margin (2%)',
    containerClass: 'lp-workspace-container',
    barWidth: 'w-full',
  },
  {
    id: 'sm',
    label: 'Small',
    desc: 'Wide canvas (5%)',
    containerClass: 'lp-workspace-container',
    barWidth: 'w-11/12',
  },
  {
    id: 'md',
    label: 'Default',
    desc: 'Balanced width (10%)',
    containerClass: 'lp-workspace-container',
    barWidth: 'w-4/5',
  },
  {
    id: 'lg',
    label: 'Large',
    desc: 'Focused width (16%)',
    containerClass: 'lp-workspace-container',
    barWidth: 'w-3/5',
  },
  {
    id: 'xl',
    label: 'Extra Large',
    desc: 'Narrow centered (24%)',
    containerClass: 'lp-workspace-container',
    barWidth: 'w-1/2',
  },
];

export const VALID_GRID_MARGINS = new Set(GRID_MARGIN_OPTIONS.map((o) => o.id));

export const TAB_MARGIN_IDS = ['bookmarks', 'portal', 'rss', 'dashboard'];

/**
 * Normalize a global or per-tab side margin value to percentage per side (0..35%).
 * Gracefully migrates legacy bucket strings ('none'|'sm'|'md'|'lg'|'xl') and
 * legacy pixel integers (> 35, e.g. 64, 144, 240, 320, 480).
 */
export function normalizeGridMargin(value, fallback = DEFAULT_SIDE_MARGIN) {
  let raw = value;
  if (typeof raw === 'string') {
    const trimmed = raw.trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(LEGACY_MARGIN_MAP, trimmed)) {
      return LEGACY_MARGIN_MAP[trimmed];
    }
    if (trimmed === '') return fallback;
    if (trimmed.endsWith('%')) {
      raw = trimmed.slice(0, -1).trim();
    }
  }
  if (raw === null || raw === undefined || typeof raw === 'boolean') {
    return fallback;
  }
  let n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  // Auto-migrate legacy pixel margins (> 35) stored in older SQLite preferences
  if (n > MAX_SIDE_MARGIN) {
    n = (n / LEGACY_PIXEL_REFERENCE_VIEWPORT) * 100;
  }
  return Math.max(MIN_SIDE_MARGIN, Math.min(MAX_SIDE_MARGIN, Math.round(n)));
}

export function normalizeTabGridMargins(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return out;
  }
  for (const tabId of TAB_MARGIN_IDS) {
    if (!Object.prototype.hasOwnProperty.call(raw, tabId)) continue;
    const val = raw[tabId];
    if (val === null || val === undefined || val === '') continue;
    const normalized = normalizeGridMargin(val, null);
    if (normalized !== null) {
      out[tabId] = normalized;
    }
  }
  return out;
}

export function resolveContainerMargin(prefs = {}, activeTab = 'portal') {
  const overrides = normalizeTabGridMargins(prefs?.tab_grid_margins);
  if (Object.prototype.hasOwnProperty.call(overrides, activeTab)) {
    return overrides[activeTab];
  }
  return normalizeGridMargin(prefs?.grid_margin, DEFAULT_SIDE_MARGIN);
}

export function getContainerMarginStyle(margin = DEFAULT_SIDE_MARGIN) {
  const marginPct = normalizeGridMargin(margin, DEFAULT_SIDE_MARGIN);
  return {
    '--lp-side-margin': `${marginPct}vw`,
    '--lp-side-margin-pct': `${marginPct}`,
  };
}

export function getContainerWidthClass() {
  return 'lp-workspace-container';
}

/**
 * Compute the effective horizontal padding (px per side) applied by `.lp-workspace-container`
 * at a given viewport width (12px on mobile < 640px, percentage of viewport width on desktop).
 */
export function getEffectiveSideMarginPx(
  viewportWidthPx,
  marginPct = DEFAULT_SIDE_MARGIN
) {
  const vw = Math.max(320, Number(viewportWidthPx) || 1280);
  if (vw < 640) {
    return MOBILE_SIDE_MARGIN;
  }
  const pct = normalizeGridMargin(marginPct, DEFAULT_SIDE_MARGIN);
  return Math.round((vw * pct) / 100);
}

export function getCardGridStyle(
  cardSize = 'icon',
  { compact = false, textScale = 1, iconScale = 1, cardGap } = {}
) {
  const baseMin =
    cardSize === 'icon'
      ? compact
        ? 74
        : 82
      : cardSize === 'large'
        ? compact
          ? 285
          : 310
        : compact
          ? 220
          : 240;

  const tScale = Number(textScale) || 1;
  const iScale = Number(iconScale) || 1;
  const rawFactor =
    cardSize === 'icon'
      ? Math.max(tScale, iScale)
      : (tScale + iScale) / 2;
  const factor =
    cardSize === 'icon'
      ? Math.max(0.85, Math.min(1.45, rawFactor))
      : Math.max(0.85, Math.min(1.25, rawFactor));
  const minPx = Math.round(baseMin * factor);

  const numericGap = Number(cardGap);
  const gapPx = Number.isFinite(numericGap)
    ? Math.max(4, Math.min(28, Math.round(numericGap)))
    : 10;

  return {
    gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${minPx}px), 1fr))`,
    gap: `${gapPx}px`,
  };
}
