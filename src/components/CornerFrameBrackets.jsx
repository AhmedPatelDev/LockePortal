'use client';

const CORNERS = [
  {
    id: 'tl',
    posClass: 'top-0 left-0',
    path: 'M 19 1.5 L 1.5 1.5 L 1.5 19',
    dotCx: 4.5,
    dotCy: 4.5,
  },
  {
    id: 'tr',
    posClass: 'top-0 right-0',
    path: 'M 1 1.5 L 18.5 1.5 L 18.5 19',
    dotCx: 15.5,
    dotCy: 4.5,
  },
  {
    id: 'bl',
    posClass: 'bottom-0 left-0',
    path: 'M 1.5 1 L 1.5 18.5 L 19 18.5',
    dotCx: 4.5,
    dotCy: 15.5,
  },
  {
    id: 'br',
    posClass: 'bottom-0 right-0',
    path: 'M 18.5 1 L 18.5 18.5 L 1 18.5',
    dotCx: 15.5,
    dotCy: 15.5,
  },
];

/**
 * Renders subtle, theme-accented L-shaped corner framing brackets around the
 * fixed-viewport scrollable workspace content area without altering grid margins.
 */
export default function CornerFrameBrackets() {
  return (
    <div
      aria-hidden="true"
      className="lp-corner-frame pointer-events-none absolute inset-y-0 z-20 select-none"
    >
      {CORNERS.map((corner) => (
        <svg
          key={corner.id}
          viewBox="0 0 20 20"
          fill="none"
          className={`lp-corner-bracket absolute h-5 w-5 ${corner.posClass}`}
        >
          <path
            d={corner.path}
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
          <circle
            cx={corner.dotCx}
            cy={corner.dotCy}
            r="1.1"
            fill="currentColor"
            fillOpacity="0.65"
          />
        </svg>
      ))}
    </div>
  );
}
