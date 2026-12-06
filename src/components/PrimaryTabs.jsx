'use client';

import Link from 'next/link';

export const ACCENT_GLOW_STYLES = {
  zinc: {
    bar: 'bg-zinc-100',
    shadow:
      '0 0 8px rgba(244,244,245,0.9), 0 0 18px rgba(228,228,231,0.55), 0 2px 26px rgba(255,255,255,0.35)',
  },
  emerald: {
    bar: 'bg-emerald-400',
    shadow:
      '0 0 8px rgba(52,211,153,0.95), 0 0 18px rgba(16,185,129,0.6), 0 2px 28px rgba(52,211,153,0.4)',
  },
  sky: {
    bar: 'bg-sky-400',
    shadow:
      '0 0 8px rgba(56,189,248,0.95), 0 0 18px rgba(14,165,233,0.6), 0 2px 28px rgba(56,189,248,0.4)',
  },
  amber: {
    bar: 'bg-amber-400',
    shadow:
      '0 0 8px rgba(251,191,36,0.95), 0 0 18px rgba(245,158,11,0.6), 0 2px 28px rgba(251,191,36,0.4)',
  },
  rose: {
    bar: 'bg-rose-400',
    shadow:
      '0 0 8px rgba(251,113,133,0.95), 0 0 18px rgba(244,63,94,0.6), 0 2px 28px rgba(251,113,133,0.4)',
  },
  indigo: {
    bar: 'bg-indigo-400',
    shadow:
      '0 0 8px rgba(129,140,248,0.95), 0 0 18px rgba(99,102,241,0.6), 0 2px 28px rgba(129,140,248,0.4)',
  },
};

export default function PrimaryTabs({
  activeTab = 'portal',
  isAdmin = false,
  accent = 'zinc',
  uiScale = 1,
}) {
  const accentStyle = ACCENT_GLOW_STYLES[accent] || ACCENT_GLOW_STYLES.zinc;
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
              <>
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute -inset-x-1 -bottom-0.5 h-2 rounded-full opacity-55 blur-sm ${accentStyle.bar}`}
                />
                <span
                  data-tab-glow={accent}
                  style={{ boxShadow: accentStyle.shadow }}
                  className={`absolute inset-x-0 bottom-0 h-[2px] rounded-full ${accentStyle.bar}`}
                />
              </>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
