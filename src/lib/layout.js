export const CARD_SIZE_OPTIONS = [
  {
    id: 'icon',
    label: 'Icon Only',
    desc: 'Compact icon-focused tiles for high-density grids',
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

export const GRID_MARGIN_OPTIONS = [
  {
    id: 'none',
    label: 'Full Width',
    desc: 'Minimal edge margin',
    containerClass: 'max-w-none px-4 sm:px-8',
  },
  {
    id: 'sm',
    label: 'Small',
    desc: 'Wide canvas (1600px)',
    containerClass: 'max-w-[1600px] px-4 sm:px-6',
  },
  {
    id: 'md',
    label: 'Default',
    desc: 'Standard width (1280px)',
    containerClass: 'max-w-7xl px-4 sm:px-6',
  },
  {
    id: 'lg',
    label: 'Large',
    desc: 'Focused width (1024px)',
    containerClass: 'max-w-5xl px-4 sm:px-6',
  },
  {
    id: 'xl',
    label: 'Extra Large',
    desc: 'Narrow centered (896px)',
    containerClass: 'max-w-4xl px-4 sm:px-6',
  },
];

export const VALID_GRID_MARGINS = new Set(GRID_MARGIN_OPTIONS.map((o) => o.id));

export function getContainerWidthClass(margin = 'md') {
  const match = GRID_MARGIN_OPTIONS.find((opt) => opt.id === margin);
  return match ? match.containerClass : 'max-w-7xl px-4 sm:px-6';
}

const ICON_GRID_COLS = {
  2: 'grid-cols-2',
  3: 'grid-cols-2 sm:grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4',
  5: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5',
  6: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6',
  7: 'grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7',
  8: 'grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8',
  9: 'grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 xl:grid-cols-9',
  10: 'grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10',
};

const STANDARD_GRID_COLS = {
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
  5: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5',
  6: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6',
  7: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7',
  8: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8',
  9: 'grid-cols-1 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-7 xl:grid-cols-9',
  10: 'grid-cols-1 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-8 xl:grid-cols-10',
};

export function getGridColsClass(cardsPerRow = 4, cardSize = 'medium') {
  const n = Math.max(2, Math.min(10, Math.round(Number(cardsPerRow) || 4)));
  if (cardSize === 'icon') {
    return ICON_GRID_COLS[n] || ICON_GRID_COLS[4];
  }
  return STANDARD_GRID_COLS[n] || STANDARD_GRID_COLS[4];
}
