'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import AppIcon from '@/components/AppIcon';

const ACCENT_RING = {
  zinc: 'focus:border-zinc-500 focus:ring-zinc-500/30',
  emerald: 'focus:border-emerald-500/70 focus:ring-emerald-500/25',
  sky: 'focus:border-sky-500/70 focus:ring-sky-500/25',
  amber: 'focus:border-amber-500/70 focus:ring-amber-500/25',
  rose: 'focus:border-rose-500/70 focus:ring-rose-500/25',
  indigo: 'focus:border-indigo-500/70 focus:ring-indigo-500/25',
};

const ACCENT_BADGE = {
  zinc: 'border-zinc-700 bg-zinc-800 text-zinc-200',
  emerald: 'border-emerald-800/80 bg-emerald-950/70 text-emerald-300',
  sky: 'border-sky-800/80 bg-sky-950/70 text-sky-300',
  amber: 'border-amber-800/80 bg-amber-950/70 text-amber-300',
  rose: 'border-rose-800/80 bg-rose-950/70 text-rose-300',
  indigo: 'border-indigo-800/80 bg-indigo-950/70 text-indigo-300',
};

const WEATHER_CODES = {
  0: 'Clear',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Rime fog',
  51: 'Light drizzle',
  53: 'Drizzle',
  55: 'Dense drizzle',
  61: 'Light rain',
  63: 'Rain',
  65: 'Heavy rain',
  71: 'Light snow',
  73: 'Snow',
  75: 'Heavy snow',
  80: 'Showers',
  95: 'Thunderstorm',
};

function formatTemp(celsius, unit) {
  if (!Number.isFinite(Number(celsius))) return '—';
  const val = unit === 'F' ? (Number(celsius) * 9) / 5 + 32 : Number(celsius);
  return `${Math.round(val)}°${unit === 'F' ? 'F' : 'C'}`;
}

function buildSearchUrl(systemSettings, query) {
  const rawUrl = (systemSettings?.search_engine_url || '').trim();
  if (!rawUrl) return null;
  const param = (systemSettings?.search_query_param || 'q').trim() || 'q';
  try {
    const u = new URL(rawUrl);
    u.searchParams.set(param, query);
    return u.toString();
  } catch {
    return `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}${encodeURIComponent(param)}=${encodeURIComponent(query)}`;
  }
}

export default function LauncherView({
  section = 'portal',
  apps = [],
  initialHealth = {},
  preferences = {},
  systemSettings = {},
  username = '',
  isAdmin = false,
}) {
  const [query, setQuery] = useState('');
  const [healthMap, setHealthMap] = useState(initialHealth);
  const [now, setNow] = useState(null);
  const [weather, setWeather] = useState(null);
  const searchInputRef = useRef(null);

  const accent = preferences.theme_accent || 'zinc';
  const ringClass = ACCENT_RING[accent] || ACCENT_RING.zinc;
  const badgeClass = ACCENT_BADGE[accent] || ACCENT_BADGE.zinc;
  const compact = preferences.card_density === 'compact';
  const showDescriptions = preferences.show_descriptions !== false;
  const showHealthDots = preferences.show_health_dots !== false;
  const openNewTab = preferences.open_in_new_tab !== false;

  // Clock ticker
  useEffect(() => {
    if (!preferences.clock_enabled) return;
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [preferences.clock_enabled]);

  // Keyboard shortcuts ("/" to focus search, Escape to clear)
  useEffect(() => {
    if (preferences.search_enabled && preferences.search_focus_mode === 'auto') {
      searchInputRef.current?.focus();
    }
    function onKeyDown(e) {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (
        e.key === 'Escape' &&
        document.activeElement === searchInputRef.current
      ) {
        setQuery('');
        searchInputRef.current?.blur();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [preferences.search_enabled, preferences.search_focus_mode]);

  // Live health polling every 15s
  useEffect(() => {
    let active = true;
    const poll = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (active && data?.health) {
          setHealthMap(data.health);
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
  }, []);

  // Client-side Open-Meteo weather lookup when enabled and coordinates configured
  useEffect(() => {
    const lat = (systemSettings?.weather_lat || '').trim();
    const lon = (systemSettings?.weather_lon || '').trim();
    if (!preferences.weather_enabled || !lat || !lon) {
      setWeather(null);
      return;
    }

    const cacheKey = `lp_weather_${lat}_${lon}`;
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
      if (cached && Date.now() - cached.ts < 15 * 60 * 1000) {
        setWeather(cached.data);
        return;
      }
    } catch {
      // Ignore storage error
    }

    let cancelled = false;
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,weather_code&timezone=auto`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d?.current) return;
        const data = {
          tempC: d.current.temperature_2m,
          code: d.current.weather_code,
        };
        setWeather(data);
        try {
          localStorage.setItem(
            cacheKey,
            JSON.stringify({ ts: Date.now(), data })
          );
        } catch {
          // Ignore storage error
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [
    preferences.weather_enabled,
    systemSettings?.weather_lat,
    systemSettings?.weather_lon,
  ]);

  const filteredApps = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return apps;
    return apps.filter((app) => {
      return (
        app.name.toLowerCase().includes(needle) ||
        (app.description || '').toLowerCase().includes(needle) ||
        (app.category || '').toLowerCase().includes(needle) ||
        (app.url || '').toLowerCase().includes(needle)
      );
    });
  }, [apps, query]);

  const categories = useMemo(() => {
    const grouped = new Map();
    for (const app of filteredApps) {
      const cat = app.category || 'General';
      if (!grouped.has(cat)) grouped.set(cat, []);
      grouped.get(cat).push(app);
    }
    return Array.from(grouped.entries());
  }, [filteredApps]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    if (filteredApps.length === 1) {
      const target = filteredApps[0].url;
      if (openNewTab) window.open(target, '_blank', 'noopener,noreferrer');
      else window.location.href = target;
      return;
    }
    const webUrl = buildSearchUrl(systemSettings, trimmed);
    if (webUrl) {
      window.open(webUrl, '_blank', 'noopener,noreferrer');
    }
  }

  const timeString = now
    ? now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: preferences.clock_format === '12h',
      })
    : '--:--:--';
  const dateString = now
    ? now.toLocaleDateString([], {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      })
    : '';

  const searchLabel = systemSettings?.search_label || 'Web';
  const weatherUnit = preferences.weather_unit || systemSettings?.weather_unit || 'C';

  return (
    <div className="mx-auto max-w-[1680px] px-4 py-8 sm:px-6">
      {/* Header & User Page Widgets */}
      <div className="mb-8 flex flex-col gap-5 border-b border-zinc-800/80 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
              {section === 'services' ? 'Services' : 'Portal'}
            </h1>
            <span
              className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${badgeClass}`}
            >
              {apps.length} {apps.length === 1 ? 'item' : 'items'}
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            Signed in as <span className="text-zinc-200">{username}</span>
            {' · '}
            <span>
              {isAdmin ? 'Administrator access' : 'Standard user access'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {preferences.clock_enabled && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 px-4 py-2">
              <div className="font-mono text-base font-semibold tabular-nums text-zinc-100">
                {timeString}
              </div>
              {dateString && (
                <div className="font-mono text-[11px] text-zinc-400">
                  {dateString}
                </div>
              )}
            </div>
          )}

          {preferences.weather_enabled && weather && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 px-4 py-2">
              <div className="font-mono text-base font-semibold tabular-nums text-zinc-100">
                {formatTemp(weather.tempC, weatherUnit)}
              </div>
              <div className="text-[11px] text-zinc-400">
                {WEATHER_CODES[weather.code] || 'Current'}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Search Bar */}
      {preferences.search_enabled && (
        <form onSubmit={handleSearchSubmit} className="mb-8">
          <div className="relative max-w-2xl">
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Filter ${section === 'services' ? 'services' : 'apps'} or press Enter to search ${searchLabel}...`}
              className={
                preferences.search_style === 'minimal'
                  ? `w-full border-b border-zinc-800 bg-transparent px-1 py-2.5 pr-24 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none ${ringClass}`
                  : `w-full rounded-xl border border-zinc-800 bg-zinc-900/90 px-4 py-3 pr-24 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 ${ringClass}`
              }
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 font-mono text-[11px] text-zinc-500">
              /
            </span>
          </div>
        </form>
      )}

      {/* Apps / Services Grid */}
      {categories.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-10 text-center">
          <p className="text-sm font-medium text-zinc-200">
            {query.trim()
              ? `No ${section === 'services' ? 'services' : 'apps'} match "${query.trim()}".`
              : `No ${section === 'services' ? 'services' : 'apps'} configured in this section yet.`}
          </p>
          <p className="mt-1.5 text-xs text-zinc-400">
            {query.trim() && systemSettings?.search_engine_url
              ? `Press Enter to search ${searchLabel} instead.`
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
        <div className="space-y-8">
          {categories.map(([category, items]) => (
            <section key={category}>
              <div className="mb-3 flex items-center gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  {category}
                </h2>
                <span className="font-mono text-xs text-zinc-600">
                  ({items.length})
                </span>
              </div>

              <div
                className={
                  compact
                    ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                    : 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                }
              >
                {items.map((app) => {
                  const health = healthMap[app.id];
                  const status = health?.status || 'unknown';
                  const hasHealthCheck =
                    app.has_health_check ||
                    Boolean(app.health_check_url && app.health_check_url.trim());

                  const dotClass =
                    status === 'online'
                      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]'
                      : status === 'offline'
                        ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]'
                        : 'bg-zinc-600';

                  return (
                    <a
                      key={app.id}
                      href={app.url}
                      target={openNewTab ? '_blank' : undefined}
                      rel={openNewTab ? 'noopener noreferrer' : undefined}
                      className={`group relative flex items-start gap-3.5 rounded-xl border border-zinc-800/90 bg-zinc-900/80 transition hover:border-zinc-700 hover:bg-zinc-900 ${
                        compact ? 'p-3.5' : 'p-4'
                      }`}
                    >
                      <AppIcon
                        icon={app.icon}
                        name={app.name}
                        size={compact ? 'sm' : 'md'}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="truncate text-sm font-medium text-zinc-100 group-hover:text-white">
                            {app.name}
                          </h3>
                          {showHealthDots && hasHealthCheck && (
                            <span
                              title={
                                status === 'online' && health?.latency != null
                                  ? `Online (${health.latency} ms)`
                                  : health?.detail || status
                              }
                              className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`}
                            />
                          )}
                        </div>

                        {showDescriptions && app.description && (
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                            {app.description}
                          </p>
                        )}

                        <p className="mt-1.5 truncate font-mono text-[11px] text-zinc-500 group-hover:text-zinc-400">
                          {app.url.replace(/^https?:\/\//i, '')}
                        </p>
                      </div>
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
}
