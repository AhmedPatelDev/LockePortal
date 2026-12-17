'use client';

import Link from 'next/link';

export default function PrimaryTabs({
  activeTab = 'portal',
  isAdmin = false,
  uiScale = 1,
  systemSettings = {},
}) {
  const numericScale = Number(uiScale) || 1;

  const tabs = [
    {
      id: 'bookmarks',
      label: (systemSettings?.tab_label_bookmarks || '').trim() || 'Bookmarks',
      href: '/bookmarks',
    },
    {
      id: 'portal',
      label: (systemSettings?.tab_label_portal || '').trim() || 'Portal',
      href: '/portal',
    },
    {
      id: 'rss',
      label: (systemSettings?.tab_label_rss || '').trim() || 'RSS',
      href: '/rss',
    },
    ...(isAdmin
      ? [
          {
            id: 'dashboard',
            label:
              (systemSettings?.tab_label_dashboard || '').trim() || 'Dashboard',
            href: '/dashboard',
          },
        ]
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
              <>
                <span
                  aria-hidden="true"
                  style={{ background: 'var(--lp-accent-bar)' }}
                  className="pointer-events-none absolute -inset-x-1 -bottom-0.5 h-2 rounded-full opacity-55 blur-sm"
                />
                <span
                  data-tab-glow="theme"
                  style={{
                    background: 'var(--lp-accent-bar)',
                    boxShadow: 'var(--lp-accent-glow)',
                  }}
                  className="absolute inset-x-0 bottom-0 h-[2px] rounded-full"
                />
              </>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
