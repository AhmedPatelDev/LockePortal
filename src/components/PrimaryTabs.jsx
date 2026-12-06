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
  uiScale = 1,
}) {
  const underlineClass = ACCENT_UNDERLINE[accent] || ACCENT_UNDERLINE.zinc;
  const numericScale = Number(uiScale) || 1;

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
      style={{ gap: `${(2 * numericScale).toFixed(3)}rem` }}
      className="mt-5 flex items-center justify-center"
    >
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            style={{ fontSize: `${(0.875 * numericScale).toFixed(4)}rem` }}
            className={`relative pb-2.5 font-medium tracking-tight transition ${
              active
                ? 'text-zinc-50'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {tab.label}
            {active && (
              <span
                className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full ${underlineClass}`}
              />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
