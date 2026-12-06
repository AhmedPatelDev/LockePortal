'use client';

import { useEffect, useRef, useState } from 'react';
import { resolveIconUrl } from '@/lib/icons';
import { buildSearchUrl, resolveSearchEngine } from '@/lib/search';

const ACCENT_RING = {
  zinc: 'focus:border-zinc-500 focus:ring-zinc-500/30',
  emerald: 'focus:border-emerald-500/70 focus:ring-emerald-500/25',
  sky: 'focus:border-sky-500/70 focus:ring-sky-500/25',
  amber: 'focus:border-amber-500/70 focus:ring-amber-500/25',
  rose: 'focus:border-rose-500/70 focus:ring-rose-500/25',
  indigo: 'focus:border-indigo-500/70 focus:ring-indigo-500/25',
};

const WEATHER_LABELS = {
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

function WeatherGlyph({ code, sizePx = 16 }) {
  const c = Number(code);
  const isStorm = c >= 95;
  const isSnow = c >= 71 && c <= 77;
  const isRain = (c >= 51 && c <= 67) || (c >= 80 && c <= 82);
  const isCloud = c === 2 || c === 3 || c === 45 || c === 48;
  const sizeStyle = { width: `${sizePx}px`, height: `${sizePx}px` };

  if (isStorm) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" style={sizeStyle} className="text-amber-300" aria-hidden="true">
        <path d="M17.5 19H9a5 5 0 1 1 .5-9.98A6 6 0 0 1 20 12.5a3.5 3.5 0 0 1-2.5 6.5Z" />
        <path d="m13 13-2 4h3l-1 4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (isSnow) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" style={sizeStyle} className="text-sky-200" aria-hidden="true">
        <path d="M17.5 16H9a5 5 0 1 1 .5-9.98A6 6 0 0 1 20 9.5a3.5 3.5 0 0 1-2.5 6.5Z" />
        <path d="M9 19h.01M13 20h.01M16.5 19h.01" strokeLinecap="round" />
      </svg>
    );
  }
  if (isRain) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" style={sizeStyle} className="text-sky-300" aria-hidden="true">
        <path d="M17.5 16H9a5 5 0 1 1 .5-9.98A6 6 0 0 1 20 9.5a3.5 3.5 0 0 1-2.5 6.5Z" />
        <path d="M10 19v2M14 19v2M18 19v2" strokeLinecap="round" />
      </svg>
    );
  }
  if (isCloud) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" style={sizeStyle} className="text-zinc-300" aria-hidden="true">
        <path d="M17.5 19H9a5 5 0 1 1 .5-9.98A6 6 0 0 1 20 12.5a3.5 3.5 0 0 1-2.5 6.5Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" style={sizeStyle} className="text-amber-300" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" strokeLinecap="round" />
    </svg>
  );
}

function formatTemp(celsius, unit) {
  if (!Number.isFinite(Number(celsius))) return '--';
  const val = unit === 'F' ? (Number(celsius) * 9) / 5 + 32 : Number(celsius);
  return `${Math.round(val)}°${unit === 'F' ? 'F' : 'C'}`;
}

export default function TopUtilityBar({
  preferences,
  systemSettings,
  query = '',
  onQueryChange,
  onSearchSubmit,
  onPreferencesUpdated,
  searchPlaceholder = 'Filter or press Enter to search...',
}) {
  const [now, setNow] = useState(null);
  const [weather, setWeather] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);

  // Modal draft state
  const [citySearch, setCitySearch] = useState('');
  const [cityResults, setCityResults] = useState([]);
  const [searchingCity, setSearchingCity] = useState(false);
  const [draftLocation, setDraftLocation] = useState('');
  const [draftLat, setDraftLat] = useState('');
  const [draftLon, setDraftLon] = useState('');
  const [draftTimezone, setDraftTimezone] = useState('');
  const [draftClockEnabled, setDraftClockEnabled] = useState(true);
  const [draftClockFormat, setDraftClockFormat] = useState('24h');
  const [draftShowSeconds, setDraftShowSeconds] = useState(false);
  const [draftWeatherEnabled, setDraftWeatherEnabled] = useState(true);
  const [draftWeatherUnit, setDraftWeatherUnit] = useState('C');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const searchInputRef = useRef(null);
  const accent = preferences?.theme_accent || 'zinc';
  const ringClass = ACCENT_RING[accent] || ACCENT_RING.zinc;
  const uiScale = Number(preferences?.ui_scale) || 1;
  const glyphPx = Math.round(16 * uiScale);
  const [searchIconFailed, setSearchIconFailed] = useState(false);

  const effectiveLat = (
    preferences?.weather_lat ||
    systemSettings?.weather_lat ||
    ''
  ).trim();
  const effectiveLon = (
    preferences?.weather_lon ||
    systemSettings?.weather_lon ||
    ''
  ).trim();
  const effectiveLocation = (preferences?.weather_location || '').trim();
  const effectiveUnit =
    preferences?.weather_unit || systemSettings?.weather_unit || 'C';

  const searchEngine = resolveSearchEngine(preferences, systemSettings);
  const searchEngineIconUrl = resolveIconUrl(searchEngine?.icon || '');

  useEffect(() => {
    setSearchIconFailed(false);
  }, [searchEngineIconUrl]);

  // Clock ticker (runs only client-side to avoid SSR hydration mismatch)
  useEffect(() => {
    if (!preferences?.clock_enabled) return;
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [preferences?.clock_enabled]);

  // Keyboard shortcuts ("/" to focus search, Escape to clear)
  useEffect(() => {
    if (preferences?.search_enabled && preferences?.search_focus_mode === 'auto') {
      searchInputRef.current?.focus();
    }
    function onKeyDown(e) {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (
        e.key === 'Escape' &&
        document.activeElement === searchInputRef.current
      ) {
        onQueryChange?.('');
        searchInputRef.current?.blur();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [preferences?.search_enabled, preferences?.search_focus_mode, onQueryChange]);

  // Fetch Open-Meteo weather when enabled and coordinates exist
  useEffect(() => {
    if (!preferences?.weather_enabled || !effectiveLat || !effectiveLon) {
      setWeather(null);
      return;
    }

    const cacheKey = `lp_weather_${effectiveLat}_${effectiveLon}`;
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
      if (cached && Date.now() - cached.ts < 15 * 60 * 1000) {
        setWeather(cached.data);
        return;
      }
    } catch {}

    let cancelled = false;
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(effectiveLat)}&longitude=${encodeURIComponent(effectiveLon)}&current=temperature_2m,weather_code&timezone=auto`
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
          localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data }));
        } catch {}
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [preferences?.weather_enabled, effectiveLat, effectiveLon]);

  function openLocationModal() {
    setDraftLocation(preferences?.weather_location || '');
    setDraftLat(preferences?.weather_lat || systemSettings?.weather_lat || '');
    setDraftLon(preferences?.weather_lon || systemSettings?.weather_lon || '');
    setDraftTimezone(preferences?.clock_timezone || '');
    setDraftClockEnabled(preferences?.clock_enabled !== false);
    setDraftClockFormat(preferences?.clock_format || '24h');
    setDraftShowSeconds(Boolean(preferences?.clock_show_seconds));
    setDraftWeatherEnabled(preferences?.weather_enabled !== false);
    setDraftWeatherUnit(preferences?.weather_unit || 'C');
    setCitySearch('');
    setCityResults([]);
    setSaveError('');
    setModalOpen(true);
  }

  async function handleCityLookup() {
    const q = citySearch.trim();
    if (!q) return;
    setSearchingCity(true);
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&format=json`
      );
      const data = await res.json();
      setCityResults(Array.isArray(data?.results) ? data.results : []);
    } catch {
      setCityResults([]);
    } finally {
      setSearchingCity(false);
    }
  }

  async function handleSaveModal(e) {
    e.preventDefault();
    setSaving(true);
    setSaveError('');
    try {
      const res = await fetch('/api/prefs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weather_location: draftLocation.trim(),
          weather_lat: draftLat.trim(),
          weather_lon: draftLon.trim(),
          clock_timezone: draftTimezone.trim(),
          clock_enabled: draftClockEnabled,
          clock_format: draftClockFormat,
          clock_show_seconds: draftShowSeconds,
          weather_enabled: draftWeatherEnabled,
          weather_unit: draftWeatherUnit,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSaveError(data.error || 'Failed to save settings.');
        return;
      }
      onPreferencesUpdated?.(data.preferences);
      setModalOpen(false);
    } catch {
      setSaveError('Network error saving preferences.');
    } finally {
      setSaving(false);
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    if (onSearchSubmit) {
      const handled = onSearchSubmit(trimmed, searchEngine);
      if (handled) return;
    }
    const targetUrl = buildSearchUrl(searchEngine, trimmed);
    if (targetUrl) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
  }

  let timeText = '--:--';
  let dateText = '';
  if (now) {
    const tzOption = preferences?.clock_timezone
      ? { timeZone: preferences.clock_timezone }
      : {};
    const timeOpts = {
      hour: '2-digit',
      minute: '2-digit',
      ...(preferences?.clock_show_seconds ? { second: '2-digit' } : {}),
      hour12: preferences?.clock_format === '12h',
      ...tzOption,
    };
    const dateOpts = {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      ...tzOption,
    };
    try {
      timeText = now.toLocaleTimeString([], timeOpts);
      dateText = now.toLocaleDateString([], dateOpts);
    } catch {
      timeText = now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        ...(preferences?.clock_show_seconds ? { second: '2-digit' } : {}),
        hour12: preferences?.clock_format === '12h',
      });
      dateText = now.toLocaleDateString([], {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
    }
  }

  return (
    <>
      <div className="grid grid-cols-1 items-center gap-4 py-2 md:grid-cols-[minmax(0,1fr)_minmax(320px,540px)_minmax(0,1fr)]">
        {/* Left: Time & Date */}
        <div className="flex justify-start">
          {preferences?.clock_enabled && (
            <button
              type="button"
              onClick={openLocationModal}
              title="Click to configure location, timezone, and clock format"
              className="group cursor-pointer rounded-xl px-2 py-1 text-left transition hover:bg-zinc-900/80"
            >
              <div
                style={{ fontSize: `${(1.25 * uiScale).toFixed(4)}rem` }}
                className="font-mono font-semibold tracking-tight tabular-nums text-zinc-100 group-hover:text-zinc-50"
              >
                {timeText}
              </div>
              <div
                style={{ fontSize: `${(0.75 * uiScale).toFixed(4)}rem` }}
                className="mt-0.5 flex items-center gap-1.5 text-zinc-400"
              >
                <span>{dateText || '\u00A0'}</span>
                {preferences?.clock_timezone && (
                  <span
                    style={{ fontSize: `${(0.6875 * uiScale).toFixed(4)}rem` }}
                    className="hidden font-mono text-zinc-500 xl:inline"
                  >
                    · {preferences.clock_timezone.split('/').pop()?.replace(/_/g, ' ')}
                  </span>
                )}
              </div>
            </button>
          )}
        </div>

        {/* Center: Search Bar */}
        <div className="w-full">
          {preferences?.search_enabled && (
            <form onSubmit={handleFormSubmit} className="relative w-full">
              <span
                data-search-engine-icon={searchEngine?.id || 'default'}
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 flex -translate-y-1/2 items-center justify-center ${
                  preferences?.search_style === 'minimal' ? 'left-1.5' : 'left-3.5'
                }`}
              >
                {searchEngineIconUrl && !searchIconFailed ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={searchEngineIconUrl}
                    alt={`${searchEngine.label} icon`}
                    style={{ width: `${glyphPx}px`, height: `${glyphPx}px` }}
                    className="object-contain opacity-90"
                    onError={() => setSearchIconFailed(true)}
                  />
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ width: `${glyphPx}px`, height: `${glyphPx}px` }}
                    className="text-zinc-400"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <path d="m21 21-4.3-4.3" />
                  </svg>
                )}
              </span>

              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => onQueryChange?.(e.target.value)}
                style={{
                  fontSize: `${(0.875 * uiScale).toFixed(4)}rem`,
                  paddingTop: `${(0.625 * uiScale).toFixed(4)}rem`,
                  paddingBottom: `${(0.625 * uiScale).toFixed(4)}rem`,
                  paddingLeft: `${(
                    (preferences?.search_style === 'minimal' ? 1.9 : 2.55) *
                    uiScale
                  ).toFixed(4)}rem`,
                }}
                placeholder={
                  searchPlaceholder.includes('{engine}')
                    ? searchPlaceholder.replace('{engine}', searchEngine.label)
                    : `Filter or press Enter to search ${searchEngine.label}...`
                }
                className={
                  preferences?.search_style === 'minimal'
                    ? `w-full border-b border-zinc-800 bg-transparent pr-12 text-zinc-100 placeholder-zinc-500 focus:outline-none ${ringClass}`
                    : `w-full rounded-xl border border-zinc-800 bg-zinc-900/90 pr-12 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 ${ringClass}`
                }
              />
              <span
                style={{ fontSize: `${(0.6875 * uiScale).toFixed(4)}rem` }}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-zinc-500"
              >
                /
              </span>
            </form>
          )}
        </div>

        {/* Right: Weather */}
        <div className="flex justify-start md:justify-end">
          {preferences?.weather_enabled && (
            <button
              type="button"
              onClick={openLocationModal}
              title="Click to configure location and weather preferences"
              className="group cursor-pointer rounded-xl px-2 py-1 text-left transition hover:bg-zinc-900/80 md:text-right"
            >
              {weather ? (
                <>
                  <div className="flex items-center gap-2 md:justify-end">
                    <WeatherGlyph code={weather.code} sizePx={glyphPx} />
                    <span
                      style={{ fontSize: `${(1.25 * uiScale).toFixed(4)}rem` }}
                      className="font-mono font-semibold tabular-nums text-zinc-100 group-hover:text-zinc-50"
                    >
                      {formatTemp(weather.tempC, effectiveUnit)}
                    </span>
                  </div>
                  <div
                    style={{ fontSize: `${(0.75 * uiScale).toFixed(4)}rem` }}
                    className="mt-0.5 text-zinc-400"
                  >
                    {WEATHER_LABELS[weather.code] || 'Current'}
                    {effectiveLocation ? ` · ${effectiveLocation}` : ''}
                  </div>
                </>
              ) : (
                <>
                  <div
                    style={{ fontSize: `${(0.875 * uiScale).toFixed(4)}rem` }}
                    className="flex items-center gap-2 font-medium text-zinc-300 md:justify-end"
                  >
                    <WeatherGlyph code={2} sizePx={glyphPx} />
                    <span>
                      {effectiveLat && effectiveLon ? 'Loading...' : 'Set location'}
                    </span>
                  </div>
                  <div
                    style={{ fontSize: `${(0.75 * uiScale).toFixed(4)}rem` }}
                    className="mt-0.5 text-zinc-500"
                  >
                    {effectiveLocation || 'Click to choose city & unit'}
                  </div>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Interactive Location & Utility Widget Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 py-8 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-100">
                  Location, Clock &amp; Weather
                </h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Saved to your personal profile preferences
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="mt-5 space-y-5">
              {saveError && (
                <div className="rounded-xl border border-red-900/70 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200">
                  {saveError}
                </div>
              )}

              {/* City Search */}
              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Search City (Geocoding)
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    type="text"
                    value={citySearch}
                    onChange={(e) => setCitySearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCityLookup();
                      }
                    }}
                    placeholder="e.g. London, Tokyo, New York"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCityLookup}
                    disabled={searchingCity}
                    className="cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-60"
                  >
                    {searchingCity ? 'Searching...' : 'Find'}
                  </button>
                </div>

                {cityResults.length > 0 && (
                  <div className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-900 p-1">
                    {cityResults.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => {
                          setDraftLocation(
                            place.country_code
                              ? `${place.name}, ${place.country_code}`
                              : place.name
                          );
                          setDraftLat(String(place.latitude));
                          setDraftLon(String(place.longitude));
                          if (place.timezone) setDraftTimezone(place.timezone);
                          setCityResults([]);
                        }}
                        className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-zinc-200 hover:bg-zinc-800"
                      >
                        <span>
                          {place.name}
                          {place.admin1 ? `, ${place.admin1}` : ''}
                          {place.country ? `, ${place.country}` : ''}
                        </span>
                        <span className="font-mono text-[11px] text-zinc-500">
                          {place.timezone || ''}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Manual Coordinates & Timezone */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300">
                    Location Label
                  </label>
                  <input
                    type="text"
                    value={draftLocation}
                    onChange={(e) => setDraftLocation(e.target.value)}
                    placeholder="London"
                    className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300">
                    IANA Timezone
                  </label>
                  <input
                    type="text"
                    value={draftTimezone}
                    onChange={(e) => setDraftTimezone(e.target.value)}
                    placeholder="Browser local (or Europe/London)"
                    className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300">
                    Latitude
                  </label>
                  <input
                    type="text"
                    value={draftLat}
                    onChange={(e) => setDraftLat(e.target.value)}
                    placeholder="51.5072"
                    className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300">
                    Longitude
                  </label>
                  <input
                    type="text"
                    value={draftLon}
                    onChange={(e) => setDraftLon(e.target.value)}
                    placeholder="-0.1276"
                    className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100"
                  />
                </div>
              </div>

              {/* Quick Clock & Weather Adjustments */}
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 sm:grid-cols-2">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-200">
                      Clock
                    </span>
                    <input
                      type="checkbox"
                      checked={draftClockEnabled}
                      onChange={(e) => setDraftClockEnabled(e.target.checked)}
                      className="h-3.5 w-3.5 accent-zinc-200"
                    />
                  </div>
                  <div className="flex gap-1.5">
                    {['24h', '12h'].map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setDraftClockFormat(fmt)}
                        className={`flex-1 cursor-pointer rounded-lg border py-1 font-mono text-xs ${
                          draftClockFormat === fmt
                            ? 'border-zinc-500 bg-zinc-800 text-zinc-100'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
                    <input
                      type="checkbox"
                      checked={draftShowSeconds}
                      onChange={(e) => setDraftShowSeconds(e.target.checked)}
                      className="h-3.5 w-3.5 accent-zinc-200"
                    />
                    Show seconds
                  </label>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-200">
                      Weather
                    </span>
                    <input
                      type="checkbox"
                      checked={draftWeatherEnabled}
                      onChange={(e) => setDraftWeatherEnabled(e.target.checked)}
                      className="h-3.5 w-3.5 accent-zinc-200"
                    />
                  </div>
                  <div className="flex gap-1.5">
                    {['C', 'F'].map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setDraftWeatherUnit(u)}
                        className={`flex-1 cursor-pointer rounded-lg border py-1 font-mono text-xs ${
                          draftWeatherUnit === u
                            ? 'border-zinc-500 bg-zinc-800 text-zinc-100'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                        }`}
                      >
                        °{u}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
