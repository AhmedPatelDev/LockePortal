'use client';

import Link from 'next/link';

const ACCENT_UNDERLINE = {
  zinc: 'bg-zinc-100',
  emerald: 'bg-emerald-400',
  sky: 'bg-sky-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
  indigo: 'bg-indigo-400',
};

export default function PrimaryTabs({
  activeTab = 'portal',
  isAdmin = false,
  accent = 'zinc',
}) {
  const underlineClass = ACCENT_UNDERLINE[accent] || ACCENT_UNDERLINE.zinc;

  const tabs = [
    { id: 'bookmarks', label: 'Bookmarks', href: '/bookmarks' },
    { id: 'portal', label: 'Portal', href: '/' },
    ...(isAdmin
      ? [{ id: 'dashboard', label: 'Dashboard', href: '/dashboard' }]
      : []),
  ];

  return (
    <nav
      aria-label="Primary sections"
      className="mt-5 flex items-center justify-center gap-8 border-b border-zinc-800/80"
    >
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            className={`relative pb-3 text-sm font-medium tracking-tight transition ${
              active
                ? 'text-zinc-50'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {tab.label}
            {active && (
              <span
                className={`absolute inset-x-0 -bottom-px h-0.5 rounded-full ${underlineClass}`}
              />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
