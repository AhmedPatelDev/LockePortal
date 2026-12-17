'use client';

import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export default function PrimaryTabs({
  activeTab = 'portal',
  isAdmin = false,
  uiScale = 1,
  systemSettings = {},
  onTabSelect,
}) {
  const numericScale = Number(uiScale) || 1;
  const navRef = useRef(null);
  const linkRefs = useRef(new Map());
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });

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

  const measureActiveIndicator = useCallback(() => {
    const navEl = navRef.current;
    const activeEl = linkRefs.current.get(activeTab);
    if (!navEl || !activeEl) return;

    const navRect = navEl.getBoundingClientRect();
    const tabRect = activeEl.getBoundingClientRect();
    const nextLeft = Math.round((tabRect.left - navRect.left) * 100) / 100;
    const nextWidth = Math.round(tabRect.width * 100) / 100;

    setIndicator((prev) => {
      if (
        prev.ready &&
        Math.abs(prev.left - nextLeft) < 0.25 &&
        Math.abs(prev.width - nextWidth) < 0.25
      ) {
        return prev;
      }
      return { left: nextLeft, width: nextWidth, ready: true };
    });
  }, [activeTab]);

  useLayoutEffect(() => {
    measureActiveIndicator();
  }, [
    measureActiveIndicator,
    numericScale,
    isAdmin,
    systemSettings?.tab_label_bookmarks,
    systemSettings?.tab_label_portal,
    systemSettings?.tab_label_rss,
    systemSettings?.tab_label_dashboard,
  ]);

  useEffect(() => {
    const navEl = navRef.current;
    if (!navEl || typeof window === 'undefined') return;

    const onResize = () => measureActiveIndicator();
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(onResize);
      ro.observe(navEl);
    }
    window.addEventListener('resize', onResize);
    if (document.fonts?.ready) {
      document.fonts.ready.then(onResize).catch(() => {});
    }

    return () => {
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
    };
  }, [measureActiveIndicator]);

  return (
    <nav
      ref={navRef}
      aria-label="Primary sections"
      style={{ gap: `${(2 * numericScale).toFixed(3)}rem` }}
      className="relative mt-5 flex items-center justify-center"
    >
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <Link
            key={tab.id}
            ref={(el) => {
              if (el) linkRefs.current.set(tab.id, el);
              else linkRefs.current.delete(tab.id);
            }}
            href={tab.href}
            onClick={(e) => {
              if (
                onTabSelect &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.shiftKey &&
                !e.altKey &&
                e.button === 0
              ) {
                e.preventDefault();
                onTabSelect(tab.id, tab.href);
              }
            }}
            style={{ fontSize: `${(0.875 * numericScale).toFixed(4)}rem` }}
            className={`relative select-none pb-2.5 font-medium tracking-tight transition-colors duration-200 active:scale-[0.97] ${
              active
                ? 'text-zinc-50'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {tab.label}
            {active && !indicator.ready && (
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

      {/* Persistent GPU-gliding active underline + ambient glow */}
      {indicator.ready && (
        <span
          aria-hidden="true"
          style={{
            width: `${indicator.width}px`,
            transform: `translate3d(${indicator.left}px, 0, 0)`,
            transition:
              'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), width 340ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className="pointer-events-none absolute bottom-0 left-0 h-[2px]"
        >
          <span
            style={{ background: 'var(--lp-accent-bar)' }}
            className="pointer-events-none absolute -inset-x-1 -bottom-0.5 h-2 rounded-full opacity-55 blur-sm"
          />
          <span
            data-tab-glow="theme"
            style={{
              background: 'var(--lp-accent-bar)',
              boxShadow: 'var(--lp-accent-glow)',
            }}
            className="absolute inset-0 rounded-full"
          />
        </span>
      )}
    </nav>
  );
}
