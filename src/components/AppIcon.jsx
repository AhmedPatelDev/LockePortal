'use client';

import { useState } from 'react';
import { resolveIconUrl } from '@/lib/icons';

export default function AppIcon({
  icon,
  name = '',
  size = 'md',
  className = '',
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

  const sizeClass =
    size === 'sm'
      ? 'h-8 w-8 rounded-lg text-xs'
      : size === 'lg'
        ? 'h-11 w-11 rounded-xl text-sm'
        : 'h-10 w-10 rounded-xl text-xs';

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden border border-zinc-800 bg-zinc-950 font-semibold text-zinc-300 ${sizeClass} ${className}`}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={name ? `${name} icon` : 'App icon'}
          className="h-5/8 w-5/8 object-contain"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="font-mono tracking-tight">{initials}</span>
      )}
    </div>
  );
}
