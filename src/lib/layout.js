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
export const MAX_SIDE_MARGIN = 480;
export const SIDE_MARGIN_STEP = 8;
export const DEFAULT_SIDE_MARGIN = 144;
export const MOBILE_SIDE_MARGIN = 12;
export const MAX_MARGIN_VIEWPORT_RATIO = 0.38;

export const LEGACY_MARGIN_MAP = {
  none: 16,
  sm: 64,
  md: 144,
  lg: 240,
  xl: 320,
};

export const SIDE_MARGIN_PRESETS = [
  { id: 'edge', label: 'Edge', value: 0, desc: '0px · Flush to edges' },
  { id: 'full', label: 'Full', value: 16, desc: '16px · Minimal breathing room' },
  { id: 'wide', label: 'Wide', value: 64, desc: '64px · Generous canvas' },
  { id: 'default', label: 'Default', value: 144, desc: '144px · Balanced margin' },
  { id: 'focused', label: 'Focused', value: 240, desc: '240px · Centered focus' },
  { id: 'narrow', label: 'Narrow', value: 320, desc: '320px · Compact column' },
];

export const GRID_MARGIN_OPTIONS = [
  {
    id: 'none',
    label: 'Full Width',
    desc: 'Minimal edge margin (16px)',
    containerClass: 'lp-workspace-container',
    barWidth: 'w-full',
  },
  {
    id: 'sm',
    label: 'Small',
    desc: 'Wide canvas (64px)',
    containerClass: 'lp-workspace-container',
    barWidth: 'w-11/12',
  },
  {
    id: 'md',
    label: 'Default',
    desc: 'Balanced width (144px)',
    containerClass: 'lp-workspace-container',
    barWidth: 'w-4/5',
  },
  {
    id: 'lg',
    label: 'Large',
    desc: 'Focused width (240px)',
    containerClass: 'lp-workspace-container',
    barWidth: 'w-3/5',
  },
  {
    id: 'xl',
    label: 'Extra Large',
    desc: 'Narrow centered (320px)',
    containerClass: 'lp-workspace-container',
    barWidth: 'w-1/2',
  },
];

export const VALID_GRID_MARGINS = new Set(GRID_MARGIN_OPTIONS.map((o) => o.id));

export const TAB_MARGIN_IDS = ['bookmarks', 'portal', 'rss', 'dashboard'];

/**
 * Normalize a global or per-tab side margin value (supports both fine numeric px 0..480
 * and legacy bucket strings `'none' | 'sm' | 'md' | 'lg' | 'xl'`).
 */
export function normalizeGridMargin(value, fallback = DEFAULT_SIDE_MARGIN) {
  if (typeof value === 'string') {
    const trimmed = value.trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(LEGACY_MARGIN_MAP, trimmed)) {
      return LEGACY_MARGIN_MAP[trimmed];
    }
    if (trimmed === '') return fallback;
  }
  if (value === null || value === undefined || typeof value === 'boolean') {
    return fallback;
  }
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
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
  const marginPx = normalizeGridMargin(margin, DEFAULT_SIDE_MARGIN);
  return { '--lp-side-margin': `${marginPx}px` };
}

export function getContainerWidthClass() {
  return 'lp-workspace-container';
}

/**
 * Compute the effective horizontal padding (px per side) applied by `.lp-workspace-container`
 * at a given viewport width, matching the CSS rule `min(marginPx, 38vw)` on >= 640px screens.
 */
export function getEffectiveSideMarginPx(viewportWidthPx, marginPx = DEFAULT_SIDE_MARGIN) {
  const vw = Math.max(320, Number(viewportWidthPx) || 1280);
  const m = normalizeGridMargin(marginPx, DEFAULT_SIDE_MARGIN);
  if (vw < 640) {
    return MOBILE_SIDE_MARGIN;
  }
  return Math.min(m, Math.floor(vw * MAX_MARGIN_VIEWPORT_RATIO));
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
