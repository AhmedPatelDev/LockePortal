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

export const GRID_MARGIN_OPTIONS = [
  {
    id: 'none',
    label: 'Full Width',
    desc: 'Minimal edge margin',
    containerClass: 'max-w-none px-2 sm:px-4',
    barWidth: 'w-full',
  },
  {
    id: 'sm',
    label: 'Small',
    desc: 'Wide canvas (1600px)',
    containerClass: 'max-w-[1600px] px-4 sm:px-6',
    barWidth: 'w-11/12',
  },
  {
    id: 'md',
    label: 'Default',
    desc: 'Standard width (1280px)',
    containerClass: 'max-w-7xl px-4 sm:px-6',
    barWidth: 'w-4/5',
  },
  {
    id: 'lg',
    label: 'Large',
    desc: 'Focused width (1024px)',
    containerClass: 'max-w-5xl px-4 sm:px-6',
    barWidth: 'w-3/5',
  },
  {
    id: 'xl',
    label: 'Extra Large',
    desc: 'Narrow centered (896px)',
    containerClass: 'max-w-4xl px-4 sm:px-6',
    barWidth: 'w-1/2',
  },
];

export const VALID_GRID_MARGINS = new Set(GRID_MARGIN_OPTIONS.map((o) => o.id));

export const TAB_MARGIN_IDS = ['bookmarks', 'portal', 'rss', 'dashboard'];

export function resolveContainerMargin(prefs = {}, activeTab = 'portal') {
  const overrides =
    prefs?.tab_grid_margins && typeof prefs.tab_grid_margins === 'object'
      ? prefs.tab_grid_margins
      : null;
  if (overrides && typeof overrides[activeTab] === 'string' && VALID_GRID_MARGINS.has(overrides[activeTab])) {
    return overrides[activeTab];
  }
  return VALID_GRID_MARGINS.has(prefs?.grid_margin) ? prefs.grid_margin : 'md';
}

export function getContainerWidthClass(margin = 'md') {
  const match = GRID_MARGIN_OPTIONS.find((opt) => opt.id === margin);
  return match ? match.containerClass : 'max-w-7xl px-4 sm:px-6';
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
