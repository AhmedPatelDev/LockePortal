'use client';

import { useState } from 'react';
import { resolveIconUrl } from '@/lib/icons';

const BASE_SIZE_PX = {
  sm: 32,
  md: 40,
  lg: 44,
  xl: 52,
};

const SOFT_SIZE_PX = {
  sm: 30,
  md: 36,
  lg: 42,
  xl: 48,
};

const FRAMELESS_SIZE_PX = {
  sm: 28,
  md: 34,
  lg: 38,
  xl: 44,
};

export default function AppIcon({
  icon,
  name = '',
  size = 'md',
  scale = 1,
  variant = 'framed',
  frameless = false,
  className = '',
  badge = null,
  badgeTitle = '',
}) {
  const [failed, setFailed] = useState(false);
  const src = !failed ? resolveIconUrl(icon) : '';
  const initials =
    String(name || '?')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || '?';

  const mode = frameless ? 'frameless' : variant;
  const baseMap =
    mode === 'frameless'
      ? FRAMELESS_SIZE_PX
      : mode === 'soft'
        ? SOFT_SIZE_PX
        : BASE_SIZE_PX;
  const basePx = baseMap[size] || baseMap.md;
  const numericScale = Number(scale);
  const clampedScale = Number.isFinite(numericScale)
    ? Math.max(0.75, Math.min(1.5, numericScale))
    : 1;
  const px = Math.round(basePx * clampedScale);
  const initialsFontPx = Math.max(
    10,
    Math.round(px * (mode === 'framed' ? 0.32 : 0.36))
  );

  let iconEl;
  if (mode === 'frameless') {
    iconEl = (
      <div
        style={{
          width: `${px}px`,
          height: `${px}px`,
          fontSize: `${initialsFontPx}px`,
        }}
        className={`flex shrink-0 items-center justify-center font-semibold text-zinc-300 ${className}`}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={name ? `${name} icon` : 'App icon'}
            className="h-full w-full object-contain"
            loading="lazy"
            onError={() => setFailed(true)}
          />
        ) : (
          <span className="font-mono tracking-tight">{initials}</span>
        )}
      </div>
    );
  } else if (mode === 'soft') {
    iconEl = (
      <div
        style={{
          width: `${px}px`,
          height: `${px}px`,
          fontSize: `${initialsFontPx}px`,
        }}
        className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-zinc-800/55 font-semibold text-zinc-200 ${className}`}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={name ? `${name} icon` : 'App icon'}
            className="h-[68%] w-[68%] object-contain"
            loading="lazy"
            onError={() => setFailed(true)}
          />
        ) : (
          <span className="font-mono tracking-tight">{initials}</span>
        )}
      </div>
    );
  } else {
    const radiusClass = size === 'sm' ? 'rounded-lg' : 'rounded-xl';

    iconEl = (
      <div
        style={{
          width: `${px}px`,
          height: `${px}px`,
          fontSize: `${initialsFontPx}px`,
        }}
        className={`flex shrink-0 items-center justify-center overflow-hidden border border-zinc-800 bg-zinc-950 font-semibold text-zinc-300 ${radiusClass} ${className}`}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={name ? `${name} icon` : 'App icon'}
            className="h-[62%] w-[62%] object-contain"
            loading="lazy"
            onError={() => setFailed(true)}
          />
        ) : (
          <span className="font-mono tracking-tight">{initials}</span>
        )}
      </div>
    );
  }

  if (!badge) {
    return iconEl;
  }

  return (
    <div className="relative inline-flex shrink-0">
      {iconEl}
      <span
        title={badgeTitle || undefined}
        aria-label={badgeTitle || String(badge)}
        className={`pointer-events-none absolute bottom-[-3px] left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-900/80 bg-amber-950/95 font-mono font-semibold leading-none tracking-wider text-amber-300 shadow-xs ${
          px <= 28 ? 'px-1 py-[1px] text-[7px]' : 'px-1.5 py-[1.5px] text-[8px]'
        }`}
      >
        {badge}
      </span>
    </div>
  );
}
