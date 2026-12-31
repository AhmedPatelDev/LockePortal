'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import AppIcon from '@/components/AppIcon';
import WorkspaceShell from '@/components/WorkspaceShell';
import { getCardGridStyle } from '@/lib/layout';
import { isAppLocalOnly } from '@/lib/localRedirect';
import { buildSearchUrl } from '@/lib/search';

export default function PortalView({
  session,
  portalApps = [],
  serviceApps = [],
  initialSubSection = 'apps',
  onSubSectionChange,
  initialHealth = {},
  onHealthChange,
  initialPreferences = {},
  systemSettings = {},
}) {
  const isAdmin = Boolean(session?.isAdmin);
  const [subSection, setSubSection] = useState(
    isAdmin && initialSubSection === 'services' ? 'services' : 'apps'
  );
  const [query, setQuery] = useState('');
  const [healthMap, setHealthMap] = useState(initialHealth);

  useEffect(() => {
    setSubSection(
      isAdmin && initialSubSection === 'services' ? 'services' : 'apps'
    );
  }, [initialSubSection, isAdmin]);

  // Poll live health status every 15s for admins only
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    const poll = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (active && data?.health) {
          setHealthMap(data.health);
          onHealthChange?.(data.health);
        }
      } catch {
        // Ignore transient network errors
      }
    };
    const timer = setInterval(poll, 15_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [isAdmin, onHealthChange]);

  const activeApps = subSection === 'services' && isAdmin ? serviceApps : portalApps;

  const filteredApps = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return activeApps;
    return activeApps.filter((app) => {
      return (
        app.name.toLowerCase().includes(needle) ||
        (app.description || '').toLowerCase().includes(needle) ||
        (app.category || '').toLowerCase().includes(needle) ||
        (app.url || '').toLowerCase().includes(needle)
      );
    });
  }, [activeApps, query]);

  const categories = useMemo(() => {
    const grouped = new Map();
    for (const app of filteredApps) {
      const cat = app.category || 'General';
      if (!grouped.has(cat)) grouped.set(cat, []);
      grouped.get(cat).push(app);
    }
    return Array.from(grouped.entries());
  }, [filteredApps]);

  return (
    <WorkspaceShell
      session={session}
      activeTab="portal"
      initialPreferences={initialPreferences}
      systemSettings={systemSettings}
      query={query}
      onQueryChange={setQuery}
      searchPlaceholder="Filter apps or press Enter to search {engine}..."
      onSearchSubmit={(trimmed, engine) => {
        if (filteredApps.length === 1) {
          const target = filteredApps[0].url;
          if (initialPreferences?.open_in_new_tab !== false) {
            window.open(target, '_blank', 'noopener,noreferrer');
          } else {
            window.location.href = target;
          }
          return true;
        }
        const webUrl = buildSearchUrl(engine, trimmed);
        if (webUrl) {
          window.open(webUrl, '_blank', 'noopener,noreferrer');
          return true;
        }
        return false;
      }}
    >
      {(prefs) => {
        const compact = prefs.card_density === 'compact';
        const cardSize = prefs.card_size || 'icon';
        const cardGap = Number(prefs.card_gap) || 10;
        const showDescriptions = prefs.show_descriptions !== false;
        const showHealthDots = prefs.show_health_dots !== false;
        const openNewTab = prefs.open_in_new_tab !== false;
        const uiScale = Number(prefs.ui_scale) || 1;
        const textScale = Number(prefs.text_scale) || 1;
        const iconScale = Number(prefs.icon_scale) || 1;
        const gridStyle = getCardGridStyle(cardSize, {
          compact,
          textScale,
          iconScale,
          cardGap,
        });

        return (
          <div>
            {/* Admin-only APPS / SERVICES sub-switcher */}
            {isAdmin && (
              <div className="mb-7 flex min-h-[38px] items-center gap-6 overflow-visible pt-1 pb-2">
                {[
                  { id: 'apps', label: 'APPS' },
                  { id: 'services', label: 'SERVICES' },
                ].map((item) => {
                  const active = subSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSubSection(item.id);
                        onSubSectionChange?.(item.id);
                      }}
                      style={{ fontSize: `${(0.75 * uiScale).toFixed(4)}rem` }}
                      className={`relative cursor-pointer pb-2.5 font-mono font-semibold tracking-widest transition-colors duration-200 active:scale-[0.97] ${
                        active
                          ? 'text-zinc-100'
                          : 'text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      {item.label}
                      {active && (
                        <>
                          <span
                            aria-hidden="true"
                            style={{ background: 'var(--lp-accent-bar)' }}
                            className="lp-fade-up pointer-events-none absolute -inset-x-0.5 bottom-0 h-1.5 rounded-full opacity-55 blur-xs"
                          />
                          <span
                            style={{
                              background: 'var(--lp-accent-bar)',
                              boxShadow: 'var(--lp-accent-glow)',
                            }}
                            className="lp-fade-up absolute inset-x-0 bottom-0 h-[2px] rounded-full"
                          />
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {categories.length === 0 ? (
              <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-10 text-center">
                <p
                  style={{ fontSize: `${(0.875 * uiScale).toFixed(4)}rem` }}
                  className="font-medium text-zinc-200"
                >
                  {query.trim()
                    ? `No ${subSection === 'services' ? 'services' : 'apps'} match "${query.trim()}".`
                    : `No ${subSection === 'services' ? 'services' : 'apps'} configured yet.`}
                </p>
                <p
                  style={{ fontSize: `${(0.75 * uiScale).toFixed(4)}rem` }}
                  className="mt-1.5 text-zinc-400"
                >
                  {query.trim()
                    ? 'Press Enter to search the web instead.'
                    : isAdmin
                      ? 'Open Settings -> Apps & Services to add items.'
                      : 'Contact an administrator if you expect applications here.'}
                </p>
                {!query.trim() && isAdmin && (
                  <div className="mt-5">
                    <Link
                      href="/settings?tab=apps"
                      className="inline-flex items-center rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200"
                    >
                      Manage Apps &amp; Services
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <div key={subSection} className="lp-fade-up space-y-8">
                {categories.map(([category, items]) => (
                  <section key={category}>
                    <div className="mb-3 flex items-center">
                      <h2
                        style={{ fontSize: `${(0.6875 * uiScale).toFixed(4)}rem` }}
                        className="font-mono font-semibold uppercase tracking-wider text-zinc-400"
                      >
                        {category}
                      </h2>
                    </div>

                    <div
                      data-card-size={cardSize}
                      data-card-gap={cardGap}
                      style={gridStyle}
                      className="grid"
                    >
                      {items.map((app, itemIdx) => {
                        const health = healthMap[app.id];
                        const status = health?.status || 'unknown';
                        const hasHealthCheck =
                          app.enabled !== false &&
                          (app.has_health_check ||
                            (app.health_check_enabled !== false &&
                              Boolean(
                                app.health_check_url &&
                                  app.health_check_url.trim()
                              )));

                        const isHealthIssue =
                          status === 'offline' ||
                          (status === 'unknown' &&
                            Boolean(health?.detail) &&
                            health.detail !== 'Pending' &&
                            health.detail !== 'Checking');

                        const cornerClass =
                          status === 'offline'
                            ? 'bg-red-500'
                            : 'bg-amber-400';

                        const hasDescription = Boolean(
                          cardSize !== 'icon' &&
                            showDescriptions &&
                            app.description
                        );

                        const iconSize =
                          cardSize === 'icon'
                            ? compact
                              ? 'sm'
                              : 'md'
                            : cardSize === 'large'
                              ? compact
                                ? 'lg'
                                : 'xl'
                              : compact
                                ? 'sm'
                                : 'md';

                        const cardLayoutClass =
                          cardSize === 'icon'
                            ? `aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl border-zinc-800/35 bg-zinc-900/80 hover:border-zinc-700/50 text-center ${
                                compact ? 'px-1 py-1.5' : 'px-1.5 py-2'
                              }`
                            : cardSize === 'large'
                              ? `gap-4 rounded-2xl border-zinc-800/35 bg-zinc-900/75 hover:border-zinc-700/50 ${
                                  hasDescription ? 'items-start' : 'items-center'
                                } ${compact ? 'p-4' : 'p-5'}`
                              : `gap-3 rounded-xl border-zinc-800/35 bg-zinc-900/75 hover:border-zinc-700/50 ${
                                  hasDescription ? 'items-start' : 'items-center'
                                } ${compact ? 'p-3' : 'p-3.5'}`;

                        const cornerSizeClass =
                          cardSize === 'medium' ? 'h-4 w-4' : 'h-5 w-5';

                        return (
                          <a
                            key={app.id}
                            href={app.url}
                            target={openNewTab ? '_blank' : undefined}
                            rel={openNewTab ? 'noopener noreferrer' : undefined}
                            style={{ '--lp-idx': itemIdx }}
                            className={`lp-card lp-stagger-item group relative flex overflow-hidden border transition hover:bg-zinc-900 ${cardLayoutClass}`}
                          >
                            {isAdmin &&
                              showHealthDots &&
                              hasHealthCheck &&
                              isHealthIssue && (
                                <span
                                  data-health-corner={status}
                                  title={health?.detail || status}
                                  aria-label={
                                    status === 'offline'
                                      ? 'Service offline'
                                      : 'Service unhealthy'
                                  }
                                  style={{
                                    clipPath: 'polygon(0 0, 100% 0, 100% 100%)',
                                  }}
                                  className={`pointer-events-auto absolute right-0 top-0 ${cornerSizeClass} ${cornerClass}`}
                                />
                              )}

                            <AppIcon
                              icon={app.icon}
                              name={app.name}
                              size={iconSize}
                              scale={iconScale}
                              variant="soft"
                              badge={isAppLocalOnly(app) ? 'local' : null}
                              badgeTitle="Local only (Caddy not active)"
                            />

                            {cardSize === 'icon' ? (
                              <h3
                                style={{
                                  fontSize: `${(0.75 * textScale).toFixed(4)}rem`,
                                }}
                                className="w-full truncate font-medium leading-tight text-zinc-100 group-hover:text-zinc-50"
                              >
                                {app.name}
                              </h3>
                            ) : (
                              <div className="min-w-0 flex-1 pr-2">
                                <h3
                                  style={{
                                    fontSize: `${(
                                      (cardSize === 'large' ? 1 : 0.875) *
                                      textScale
                                    ).toFixed(4)}rem`,
                                  }}
                                  className={`truncate text-zinc-100 group-hover:text-zinc-50 ${
                                    cardSize === 'large'
                                      ? 'font-semibold'
                                      : 'font-medium'
                                  }`}
                                >
                                  {app.name}
                                </h3>

                                {hasDescription && (
                                  <p
                                    style={{
                                      fontSize: `${(
                                        (cardSize === 'large' ? 0.8125 : 0.75) *
                                        textScale
                                      ).toFixed(4)}rem`,
                                    }}
                                    className={
                                      cardSize === 'large'
                                        ? 'mt-1.5 line-clamp-4 leading-relaxed text-zinc-400'
                                        : 'mt-1 line-clamp-2 leading-relaxed text-zinc-400'
                                    }
                                  >
                                    {app.description}
                                  </p>
                                )}
                              </div>
                            )}
                          </a>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        );
      }}
    </WorkspaceShell>
  );
}
