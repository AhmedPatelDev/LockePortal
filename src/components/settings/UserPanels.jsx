'use client';

import { useEffect, useState } from 'react';
import AppIcon from '@/components/AppIcon';
import {
  computeDashboardGridLayout,
  computeGridColumnsForMarginPct,
  evaluateMarginForDashboard,
  resolveLandingTab,
} from '@/lib/dashboard';
import {
  CARD_GAP_PRESETS,
  CARD_SIZE_OPTIONS,
  DEFAULT_SIDE_MARGIN,
  MAX_SIDE_MARGIN,
  MIN_SIDE_MARGIN,
  SIDE_MARGIN_PRESETS,
  SIDE_MARGIN_STEP,
  normalizeGridMargin,
  normalizeTabGridMargins,
  resolveContainerMargin,
} from '@/lib/layout';
import { SEARCH_ENGINE_OPTIONS } from '@/lib/search';
import { THEME_TIERS, THEMES } from '@/lib/themes';

export function UserGeneralPanel({
  prefs,
  onChange,
  isAdmin,
  tabLabels = {},
}) {
  const bookmarksLabel = (tabLabels?.bookmarks || '').trim() || 'Bookmarks';
  const portalLabel = (tabLabels?.portal || '').trim() || 'Portal';
  const rssLabel = (tabLabels?.rss || '').trim() || 'RSS';
  const dashboardLabel = (tabLabels?.dashboard || '').trim() || 'Dashboard';

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <h3 className="text-sm font-semibold text-zinc-100">
          Default Landing View
        </h3>
        <p className="mt-1 text-xs text-zinc-400">
          Choose which tab opens immediately after Single Sign-On sign-in.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              id: 'bookmarks',
              label: bookmarksLabel,
              desc: 'Personal external links',
            },
            { id: 'portal', label: portalLabel, desc: 'Self-hosted apps' },
            {
              id: 'rss',
              label: rssLabel,
              desc: 'Categorized news & feeds',
            },
            ...(isAdmin
              ? [
                  {
                    id: 'dashboard',
                    label: dashboardLabel,
                    desc: 'Personal admin home & custom widgets',
                  },
                ]
              : []),
          ].map((opt) => {
            const active = resolveLandingTab(prefs, isAdmin) === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ landing_tab: opt.id })}
                className={`cursor-pointer rounded-xl border p-4 text-left transition ${
                  active
                    ? 'border-zinc-400 bg-zinc-800/80'
                    : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                }`}
              >
                <div className="text-sm font-medium text-zinc-100">
                  {opt.label}
                </div>
                <div className="mt-1 text-xs text-zinc-400">{opt.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <h3 className="text-sm font-semibold text-zinc-100">Browser Tab Title</h3>
        <p className="mt-1 text-xs text-zinc-400">
          Custom browser tab title for your workspace (defaults to &quot;Home&quot;).
        </p>
        <input
          type="text"
          value={prefs.page_title || ''}
          onChange={(e) => onChange({ page_title: e.target.value })}
          placeholder="Home"
          maxLength={60}
          className="mt-3 w-full max-w-sm rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
        />
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Open Links in New Tab
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Launch Portal, Services, and Bookmarks cards in a new browser tab.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.open_in_new_tab}
            onClick={() =>
              onChange({ open_in_new_tab: !prefs.open_in_new_tab })
            }
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
              prefs.open_in_new_tab
                ? 'border-emerald-500/60 bg-emerald-600'
                : 'border-zinc-700 bg-zinc-800'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                prefs.open_in_new_tab ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
}

export function UserAppearancePanel({
  prefs,
  onChange,
  isAdmin = false,
  tabLabels = {},
  dashboardCards = [],
  advancedMode = false,
  onToggleAdvanced,
}) {
  const [themeTierFilter, setThemeTierFilter] = useState('all');
  const [viewportWidth, setViewportWidth] = useState(1440);
  const [marginGuardNotice, setMarginGuardNotice] = useState(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncViewport = () => {
      const w =
        document.documentElement?.clientWidth || window.innerWidth || 1440;
      setViewportWidth(w);
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  const activeTheme = prefs.theme || 'dark';
  const filteredThemes =
    themeTierFilter === 'all'
      ? THEMES
      : THEMES.filter((t) => t.tier === themeTierFilter);
  const activeTierMeta =
    THEME_TIERS.find((tier) => tier.id === themeTierFilter) || THEME_TIERS[0];
  const cardSize = prefs.card_size || 'icon';
  const cardGap = Number(prefs.card_gap) || 10;
  const gridMarginPx = normalizeGridMargin(prefs.grid_margin, DEFAULT_SIDE_MARGIN);
  const tabGridMargins = normalizeTabGridMargins(prefs.tab_grid_margins);
  const hasDashboardOverride = Object.prototype.hasOwnProperty.call(
    tabGridMargins,
    'dashboard'
  );
  const effectiveDashboardMarginPx = resolveContainerMargin(
    { grid_margin: gridMarginPx, tab_grid_margins: tabGridMargins },
    'dashboard'
  );
  const accessibleTabs = [
    { id: 'bookmarks', label: (tabLabels?.bookmarks || '').trim() || 'Bookmarks' },
    { id: 'portal', label: (tabLabels?.portal || '').trim() || 'Portal' },
    { id: 'rss', label: (tabLabels?.rss || '').trim() || 'RSS' },
    ...(isAdmin
      ? [
          {
            id: 'dashboard',
            label: (tabLabels?.dashboard || '').trim() || 'Dashboard',
          },
        ]
      : []),
  ];
  const compact = prefs.card_density === 'compact';
  const uiScale = Number(prefs.ui_scale) || 1;
  const textScale = Number(prefs.text_scale) || 1;
  const iconScale = Number(prefs.icon_scale) || 1;
  const globalColsOnScreen = computeGridColumnsForMarginPct(gridMarginPx);
  const dashboardColsOnScreen = computeGridColumnsForMarginPct(
    effectiveDashboardMarginPx
  );
  const effectiveDashWidthPx = Math.max(
    480,
    Math.round(viewportWidth * (1 - (2 * effectiveDashboardMarginPx) / 100))
  );
  const liveDashLayout = computeDashboardGridLayout(
    effectiveDashWidthPx,
    effectiveDashboardMarginPx
  );
  const liveGlobalContentPct = Math.max(0, 100 - gridMarginPx * 2);

  function formatCollidingSummary(collidingCards = []) {
    const names = collidingCards
      .map((c) => `"${(c.title || 'Widget').trim()}"`)
      .filter(Boolean);
    if (names.length <= 3) return names.join(', ');
    return `${names.slice(0, 3).join(', ')}, and ${names.length - 3} more`;
  }

  function handleGlobalMarginChange(rawValue) {
    const nextPx = normalizeGridMargin(rawValue, DEFAULT_SIDE_MARGIN);
    if (
      isAdmin &&
      dashboardCards.length > 0 &&
      !hasDashboardOverride &&
      nextPx > effectiveDashboardMarginPx
    ) {
      const check = evaluateMarginForDashboard(
        dashboardCards,
        viewportWidth,
        nextPx
      );
      if (!check.safe) {
        const preservedDashboardPx = effectiveDashboardMarginPx;
        onChange({
          grid_margin: nextPx,
          tab_grid_margins: {
            ...tabGridMargins,
            dashboard: preservedDashboardPx,
          },
        });
        setMarginGuardNotice({
          title: `Dashboard margin override kept at ${preservedDashboardPx}%`,
          message: `Increasing global side margin to ${nextPx}% reduces available grid columns to ${check.nextCols}, which would overlap ${formatCollidingSummary(check.collidingCards)} (requiring column ${check.requiredCols}). Your Dashboard override has been locked at ${preservedDashboardPx}% while other tabs updated to ${nextPx}%. Maximum safe Dashboard margin is ${check.maxSafeMarginPct}%.`,
          maxSafeMarginPx: check.maxSafeMarginPct,
          requiredCols: check.requiredCols,
        });
        return;
      }
    }
    setMarginGuardNotice(null);
    onChange({ grid_margin: nextPx });
  }

  function handleTabMarginChange(tabId, rawValueOrNull) {
    if (tabId === 'dashboard' && isAdmin && dashboardCards.length > 0) {
      const targetPx =
        rawValueOrNull === null
          ? gridMarginPx
          : normalizeGridMargin(rawValueOrNull, DEFAULT_SIDE_MARGIN);
      if (targetPx > effectiveDashboardMarginPx) {
        const check = evaluateMarginForDashboard(
          dashboardCards,
          viewportWidth,
          targetPx
        );
        if (!check.safe) {
          setMarginGuardNotice({
            title: `Kept Dashboard side margin at ${effectiveDashboardMarginPx}%`,
            message: `${
              rawValueOrNull === null
                ? `Switching Dashboard back to the ${gridMarginPx}% global margin`
                : `Setting Dashboard side margin to ${targetPx}%`
            } would narrow the grid to ${check.nextCols} columns and land on top of ${formatCollidingSummary(check.collidingCards)} (extending to column ${check.requiredCols}). Your Dashboard override stayed unchanged at ${effectiveDashboardMarginPx}%. Maximum safe margin is ${check.maxSafeMarginPct}%.`,
            maxSafeMarginPx: check.maxSafeMarginPct,
            requiredCols: check.requiredCols,
          });
          return;
        }
      }
    }

    setMarginGuardNotice(null);
    const next = { ...tabGridMargins };
    if (rawValueOrNull === null) {
      delete next[tabId];
    } else {
      next[tabId] = normalizeGridMargin(rawValueOrNull, DEFAULT_SIDE_MARGIN);
    }
    onChange({ tab_grid_margins: next });
  }

  function handleResetTabOverrides() {
    if (
      isAdmin &&
      dashboardCards.length > 0 &&
      hasDashboardOverride &&
      gridMarginPx > effectiveDashboardMarginPx
    ) {
      const check = evaluateMarginForDashboard(
        dashboardCards,
        viewportWidth,
        gridMarginPx
      );
      if (!check.safe) {
        onChange({
          tab_grid_margins: { dashboard: effectiveDashboardMarginPx },
        });
        setMarginGuardNotice({
          title: `Dashboard override kept at ${effectiveDashboardMarginPx}%`,
          message: `Other tab overrides were cleared, but resetting Dashboard to the ${gridMarginPx}% global margin would shrink it to ${check.nextCols} columns and overlap ${formatCollidingSummary(check.collidingCards)} (requiring ${check.requiredCols} columns). Maximum safe margin is ${check.maxSafeMarginPct}%.`,
          maxSafeMarginPx: check.maxSafeMarginPct,
          requiredCols: check.requiredCols,
        });
        return;
      }
    }
    setMarginGuardNotice(null);
    onChange({ tab_grid_margins: {} });
  }
  const particlesEnabled = prefs.particles_enabled !== false;
  const particlesLinks = prefs.particles_links !== false;
  const particlesCount = prefs.particles_count ?? 60;
  const particlesSpeed = prefs.particles_speed ?? 0.6;
  const particlesOpacity = prefs.particles_opacity ?? 0.45;

  const textPresets = [
    { label: 'Small', value: 0.85 },
    { label: 'Default', value: 1 },
    { label: 'Large', value: 1.15 },
    { label: 'Extra Large', value: 1.3 },
  ];
  const iconPresets = [
    { label: 'Small', value: 0.85 },
    { label: 'Default', value: 1 },
    { label: 'Large', value: 1.2 },
    { label: 'Extra Large', value: 1.4 },
  ];

  const toggleItems = [
    {
      key: 'show_corner_brackets',
      title: 'Show Corner Framing Brackets',
      desc: 'Display subtle glowing corner framing brackets around the main content area.',
    },
    {
      key: 'show_descriptions',
      title: 'Show Card Descriptions',
      desc: 'Display short descriptions under each card title.',
    },
    ...(isAdmin
      ? [
          {
            key: 'show_health_dots',
            title: 'Show Live Health Indicators',
            desc: 'Display a top-right corner indicator on monitored Portal and Service cards only when a service is offline or unhealthy.',
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Theme Selector Grid */}
      <div className="lp-panel rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">Theme</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Each theme bundles its own palette, accent glow, and optional structural styling.
            </p>
          </div>

          {/* Theme Tier Filter Tabs */}
          <div
            role="tablist"
            aria-label="Filter themes by complexity"
            className="inline-flex flex-wrap gap-1 rounded-xl border border-zinc-800 bg-zinc-950/90 p-1"
          >
            {THEME_TIERS.map((tier) => {
              const active = themeTierFilter === tier.id;
              const count =
                tier.id === 'all'
                  ? THEMES.length
                  : THEMES.filter((t) => t.tier === tier.id).length;
              return (
                <button
                  key={tier.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-theme-tier-tab={tier.id}
                  onClick={() => setThemeTierFilter(tier.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-zinc-800 text-zinc-100 shadow-xs'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span>{tier.label}</span>
                  <span className="font-mono text-[10px] text-zinc-500">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <p className="mt-3 text-[11px] text-zinc-500">
          {activeTierMeta.description}
        </p>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredThemes.map((t) => {
            const active = activeTheme === t.id;
            const hasDualAccent = Boolean(
              t.swatches.accentSecondary &&
                t.swatches.accentSecondary !== t.swatches.accent
            );
            const swatchBgStyle = t.backgroundImage
              ? {
                  backgroundImage: `linear-gradient(180deg, rgba(0, 0, 0, 0.34), rgba(0, 0, 0, 0.56)), url("${t.backgroundImage}")`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : {
                  backgroundColor: t.swatches.bg,
                };
            const swatchBorderStyle =
              t.tier === 'integrated' && hasDualAccent
                ? {
                    ...swatchBgStyle,
                    borderTopColor: t.swatches.accent,
                    borderLeftColor: t.swatches.accent,
                    borderRightColor: t.swatches.accentSecondary,
                    borderBottomColor: t.swatches.accentSecondary,
                    boxShadow: `inset 0 0 12px -6px ${t.swatches.accent}, inset 0 0 12px -6px ${t.swatches.accentSecondary}`,
                  }
                : {
                    ...swatchBgStyle,
                    borderColor: t.swatches.border,
                  };
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                data-theme-option={t.id}
                data-theme-tier={t.tier}
                onClick={() => onChange({ theme: t.id })}
                className={`group cursor-pointer rounded-xl border p-3.5 text-left transition ${
                  active
                    ? 'border-zinc-400 bg-zinc-800/85 ring-1 ring-zinc-400/50'
                    : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                }`}
              >
                {/* Mini Swatch Preview Bar */}
                <div
                  className="mb-3 flex h-12 items-center justify-between rounded-lg border px-3"
                  style={swatchBorderStyle}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-5 w-8 rounded border"
                      style={
                        t.tier === 'integrated' && hasDualAccent
                          ? {
                              backgroundColor: t.swatches.surface,
                              borderTopColor: t.swatches.accent,
                              borderLeftColor: t.swatches.accent,
                              borderRightColor: t.swatches.accentSecondary,
                              borderBottomColor: t.swatches.accentSecondary,
                            }
                          : {
                              backgroundColor: t.swatches.surface,
                              borderColor: t.swatches.border,
                            }
                      }
                    />
                    <span
                      className="h-2 w-10 rounded-full"
                      style={{ backgroundColor: t.swatches.text, opacity: 0.85 }}
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: t.swatches.accent }}
                    />
                    {hasDualAccent && (
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: t.swatches.accentSecondary }}
                      />
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-zinc-100">
                    {t.name}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] capitalize text-zinc-400">
                      {t.tier}
                    </span>
                    <span className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      {t.mode}
                    </span>
                  </div>
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-zinc-400">
                  {t.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Background Particles */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Background Particles
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Ambient particle canvas behind the launcher, automatically tinted to match your active theme.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={particlesEnabled}
            onClick={() => onChange({ particles_enabled: !particlesEnabled })}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
              particlesEnabled
                ? 'border-emerald-500/60 bg-emerald-600'
                : 'border-zinc-700 bg-zinc-800'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                particlesEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {advancedMode && (
          <>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-300">Density</span>
                  <span className="font-mono text-zinc-400">
                    {particlesCount}
                  </span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={140}
                  step={5}
                  value={particlesCount}
                  disabled={!particlesEnabled}
                  onChange={(e) =>
                    onChange({ particles_count: Number(e.target.value) })
                  }
                  className="mt-2 w-full accent-zinc-200 disabled:opacity-40"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-300">Speed</span>
                  <span className="font-mono text-zinc-400">
                    {Number(particlesSpeed).toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={2.0}
                  step={0.1}
                  value={particlesSpeed}
                  disabled={!particlesEnabled}
                  onChange={(e) =>
                    onChange({ particles_speed: Number(e.target.value) })
                  }
                  className="mt-2 w-full accent-zinc-200 disabled:opacity-40"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-300">Opacity</span>
                  <span className="font-mono text-zinc-400">
                    {Math.round(Number(particlesOpacity) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1.0}
                  step={0.05}
                  value={particlesOpacity}
                  disabled={!particlesEnabled}
                  onChange={(e) =>
                    onChange({ particles_opacity: Number(e.target.value) })
                  }
                  className="mt-2 w-full accent-zinc-200 disabled:opacity-40"
                />
              </div>
            </div>

            <label className="mt-4 inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={particlesLinks}
                disabled={!particlesEnabled}
                onChange={(e) =>
                  onChange({ particles_links: e.target.checked })
                }
                className="h-3.5 w-3.5 accent-zinc-200 disabled:opacity-40"
              />
              Draw connecting link lines between nearby particles
            </label>
          </>
        )}
      </div>

      {/* Card Text & Icon Scale (Advanced) */}
      {advancedMode && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
          <h3 className="text-sm font-semibold text-zinc-100">
            Card Text &amp; Icon Scale
          </h3>
          <p className="mt-1 text-xs text-zinc-400">
            Adjust typography and icon sizing inside your app and bookmark cards only.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Text Scale */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-200">
                  Text Scale
                </span>
                <span className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                  {Math.round(textScale * 100)}%
                </span>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-1.5">
                {textPresets.map((preset) => {
                  const active = Math.abs(textScale - preset.value) < 0.02;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChange({ text_scale: preset.value })}
                      className={`cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                        active
                          ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                          : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <input
                type="range"
                aria-label="Text Scale Slider"
                min={0.85}
                max={1.35}
                step={0.05}
                value={textScale}
                onChange={(e) => onChange({ text_scale: Number(e.target.value) })}
                className="mt-3 w-full accent-zinc-200"
              />
            </div>

            {/* Icon Scale */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-200">
                  Icon Scale
                </span>
                <span className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                  {Math.round(iconScale * 100)}%
                </span>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-1.5">
                {iconPresets.map((preset) => {
                  const active = Math.abs(iconScale - preset.value) < 0.02;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChange({ icon_scale: preset.value })}
                      className={`cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                        active
                          ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                          : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <input
                type="range"
                aria-label="Icon Scale Slider"
                min={0.75}
                max={1.5}
                step={0.05}
                value={iconScale}
                onChange={(e) => onChange({ icon_scale: Number(e.target.value) })}
                className="mt-3 w-full accent-zinc-200"
              />
            </div>
          </div>

          {/* Live Card Preview */}
          <div className="mt-5">
            <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              Live Card Preview ({CARD_SIZE_OPTIONS.find((o) => o.id === cardSize)?.label || 'Icon Only'})
            </div>
            {cardSize === 'icon' ? (
              (() => {
                const previewPx = Math.max(
                  70,
                  Math.min(
                    108,
                    Math.round(
                      (compact ? 74 : 82) * Math.max(textScale, iconScale)
                    )
                  )
                );
                return (
                  <div
                    style={{ width: `${previewPx}px`, height: `${previewPx}px` }}
                    className={`lp-card relative flex flex-col items-center justify-center gap-1.5 overflow-hidden rounded-2xl border border-zinc-800/35 bg-zinc-900/85 text-center ${
                      compact ? 'px-1 py-1.5' : 'px-1.5 py-2'
                    }`}
                  >
                    {isAdmin && prefs.show_health_dots !== false && (
                      <span
                        aria-hidden="true"
                        style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%)' }}
                        className="absolute right-0 top-0 h-5 w-5 bg-red-500"
                      />
                    )}
                    <AppIcon
                      icon="di:home-assistant"
                      name="Home Assistant"
                      size={compact ? 'sm' : 'md'}
                      scale={iconScale}
                      variant="soft"
                    />
                    <div
                      style={{ fontSize: `${(0.75 * textScale).toFixed(4)}rem` }}
                      className="w-full truncate font-medium leading-tight text-zinc-100"
                    >
                      Home Assistant
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className={cardSize === 'large' ? 'max-w-[300px]' : 'max-w-[240px]'}>
                <div
                  className={`lp-card relative flex overflow-hidden border border-zinc-800/35 bg-zinc-900/80 ${
                    cardSize === 'large' ? 'gap-4 rounded-2xl' : 'gap-3 rounded-xl'
                  } ${prefs.show_descriptions !== false ? 'items-start' : 'items-center'} ${
                    cardSize === 'large'
                      ? compact
                        ? 'p-4'
                        : 'p-5'
                      : compact
                        ? 'p-3'
                        : 'p-3.5'
                  }`}
                >
                  {isAdmin && prefs.show_health_dots !== false && (
                    <span
                      aria-hidden="true"
                      style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%)' }}
                      className={`absolute right-0 top-0 bg-red-500 ${
                        cardSize === 'large' ? 'h-5 w-5' : 'h-4 w-4'
                      }`}
                    />
                  )}
                  <AppIcon
                    icon="di:home-assistant"
                    name="Home Assistant"
                    size={
                      cardSize === 'large'
                        ? compact
                          ? 'lg'
                          : 'xl'
                        : compact
                          ? 'sm'
                          : 'md'
                    }
                    scale={iconScale}
                    variant="soft"
                  />
                  <div className="min-w-0 flex-1 pr-2">
                    <div
                      style={{
                        fontSize: `${(
                          (cardSize === 'large' ? 1 : 0.875) * textScale
                        ).toFixed(4)}rem`,
                      }}
                      className={`truncate text-zinc-100 ${
                        cardSize === 'large' ? 'font-semibold' : 'font-medium'
                      }`}
                    >
                      Home Assistant
                    </div>
                    {prefs.show_descriptions !== false && (
                      <p
                        style={{
                          fontSize: `${(
                            (cardSize === 'large' ? 0.8125 : 0.75) * textScale
                          ).toFixed(4)}rem`,
                        }}
                        className={
                          cardSize === 'large'
                            ? 'mt-1.5 line-clamp-3 leading-relaxed text-zinc-400'
                            : 'mt-1 truncate text-zinc-400'
                        }
                      >
                        Home automation, sensors &amp; local smart-home control dashboard
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Card Size */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <h3 className="text-sm font-semibold text-zinc-100">Card Size</h3>
        <p className="mt-1 text-xs text-zinc-400">
          Choose between compact icon tiles, balanced cards, or spacious detailed cards.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {CARD_SIZE_OPTIONS.map((opt) => {
            const active = cardSize === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ card_size: opt.id })}
                className={`cursor-pointer rounded-xl border p-4 text-left transition ${
                  active
                    ? 'border-zinc-400 bg-zinc-800/80 ring-1 ring-zinc-400/40'
                    : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                }`}
              >
                {/* Wireframe miniature */}
                <div className="mb-3 flex h-12 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950/90 px-3">
                  {opt.id === 'icon' && (
                    <div className="flex flex-col items-center gap-1">
                      <span className="h-4 w-4 rounded border border-zinc-600 bg-zinc-800" />
                      <span className="h-1.5 w-8 rounded-full bg-zinc-500" />
                    </div>
                  )}
                  {opt.id === 'medium' && (
                    <div className="flex w-full items-center gap-2">
                      <span className="h-5 w-5 shrink-0 rounded border border-zinc-600 bg-zinc-800" />
                      <div className="flex-1 space-y-1">
                        <span className="block h-1.5 w-12 rounded-full bg-zinc-400" />
                        <span className="block h-1 w-16 rounded-full bg-zinc-600" />
                      </div>
                    </div>
                  )}
                  {opt.id === 'large' && (
                    <div className="flex w-full items-center gap-2.5">
                      <span className="h-7 w-7 shrink-0 rounded-md border border-zinc-600 bg-zinc-800" />
                      <div className="flex-1 space-y-1">
                        <span className="block h-2 w-14 rounded-full bg-zinc-300" />
                        <span className="block h-1 w-full rounded-full bg-zinc-600" />
                        <span className="block h-1 w-4/5 rounded-full bg-zinc-700" />
                      </div>
                    </div>
                  )}
                </div>

                <div className="text-sm font-medium text-zinc-100">
                  {opt.label}
                </div>
                <div className="mt-1 text-xs leading-relaxed text-zinc-400">
                  {opt.desc}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Card Spacing */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">Card Spacing</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Adjust the gap between cards across your Portal and Bookmarks grids.
            </p>
          </div>
          <span className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-0.5 font-mono text-xs text-zinc-200">
            {cardGap}px
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CARD_GAP_PRESETS.map((preset) => {
            const active = Math.abs(cardGap - preset.value) <= 1;
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ card_gap: preset.value })}
                className={`cursor-pointer rounded-xl border px-3 py-2 text-left transition ${
                  active
                    ? 'border-zinc-400 bg-zinc-800/80 ring-1 ring-zinc-400/40'
                    : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                }`}
              >
                <div className="text-xs font-medium text-zinc-100">
                  {preset.label}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-zinc-400">
                  {preset.value}px
                </div>
              </button>
            );
          })}
        </div>

        <input
          type="range"
          aria-label="Card Spacing Slider"
          min={4}
          max={28}
          step={2}
          value={cardGap}
          onChange={(e) => onChange({ card_gap: Number(e.target.value) })}
          className="mt-4 w-full accent-zinc-200"
        />

        {/* Subtle spacing preview */}
        <div className="mt-3 flex items-center" style={{ gap: `${cardGap}px` }}>
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="h-5 w-5 rounded-md border border-zinc-800 bg-zinc-950"
            />
          ))}
        </div>
      </div>

      {/* Side Margin */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">Side Margin</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Set horizontal side padding as a percentage of viewport width so content keeps the same proportions across desktop monitors. Dashboard column count stays consistent per margin percentage while square cells scale smoothly ({liveDashLayout.cellSize}px on {viewportWidth}px).
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <span className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                {globalColsOnScreen} grid cols
              </span>
            )}
            <span className="font-mono text-xs font-semibold text-zinc-200">
              {gridMarginPx}% / side
            </span>
          </div>
        </div>

        {/* Fine Slider + Direct % Input */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            type="range"
            aria-label="Global Side Margin Slider"
            min={MIN_SIDE_MARGIN}
            max={MAX_SIDE_MARGIN}
            step={SIDE_MARGIN_STEP}
            value={gridMarginPx}
            onChange={(e) => handleGlobalMarginChange(Number(e.target.value))}
            className="min-w-[200px] flex-1 accent-zinc-200"
          />
          <div className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-1">
            <input
              type="number"
              aria-label="Global Side Margin Percent"
              min={MIN_SIDE_MARGIN}
              max={MAX_SIDE_MARGIN}
              step={1}
              value={gridMarginPx}
              onChange={(e) =>
                handleGlobalMarginChange(
                  e.target.value === '' ? 0 : e.target.value
                )
              }
              className="w-12 bg-transparent text-right font-mono text-xs text-zinc-100 focus:outline-none"
            />
            <span className="font-mono text-[11px] text-zinc-500">%</span>
          </div>
        </div>

        {/* Quick Margin Presets */}
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {SIDE_MARGIN_PRESETS.map((preset) => {
            const active = gridMarginPx === preset.value;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleGlobalMarginChange(preset.value)}
                className={`cursor-pointer rounded-xl border px-3 py-2 text-left transition ${
                  active
                    ? 'border-zinc-400 bg-zinc-800/80 ring-1 ring-zinc-400/40'
                    : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                }`}
              >
                <div className="text-xs font-semibold text-zinc-100">
                  {preset.label}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-zinc-400">
                  {preset.value}%
                </div>
              </button>
            );
          })}
        </div>

        {/* Visual Percentage Grid Capacity Preview */}
        <div className="mt-4 rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-2.5">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-zinc-500">
            <span>Left: {gridMarginPx}%</span>
            {isAdmin ? (
              <span>
                {liveGlobalContentPct}% content width · {globalColsOnScreen} dashboard cols
              </span>
            ) : (
              <span>{liveGlobalContentPct}% active content width</span>
            )}
            <span>Right: {gridMarginPx}%</span>
          </div>
          <div className="flex h-5 w-full items-center overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900/50">
            <div
              style={{ width: `${gridMarginPx}%` }}
              className="h-full shrink-0 bg-zinc-950/90 transition-all"
            />
            <div className="flex h-full min-w-0 flex-1 items-center justify-center gap-1 px-1.5">
              {Array.from({ length: Math.min(20, isAdmin ? globalColsOnScreen : 10) }).map((_, idx) => (
                <span
                  key={idx}
                  className="h-3 w-3 shrink-0 rounded-xs border border-zinc-600/60 bg-zinc-400/35"
                />
              ))}
            </div>
            <div
              style={{ width: `${gridMarginPx}%` }}
              className="h-full shrink-0 bg-zinc-950/90 transition-all"
            />
          </div>
        </div>

        {/* Margin-Shrink Safety Calculation Warning */}
        {marginGuardNotice && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-amber-700/70 bg-amber-950/35 p-3.5 text-xs text-amber-100"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="font-semibold text-amber-200">
                {marginGuardNotice.title}
              </div>
              <button
                type="button"
                onClick={() => setMarginGuardNotice(null)}
                className="cursor-pointer rounded border border-amber-800/70 px-2 py-0.5 text-[11px] text-amber-200 hover:bg-amber-900/40"
              >
                Dismiss
              </button>
            </div>
            <p className="mt-1 leading-relaxed text-amber-200/90">
              {marginGuardNotice.message}
            </p>
            {marginGuardNotice.maxSafeMarginPx !== effectiveDashboardMarginPx &&
              computeGridColumnsForMarginPct(
                marginGuardNotice.maxSafeMarginPx
              ) >= marginGuardNotice.requiredCols && (
                <div className="mt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onChange({
                        tab_grid_margins: {
                          ...tabGridMargins,
                          dashboard: marginGuardNotice.maxSafeMarginPx,
                        },
                      });
                      setMarginGuardNotice(null);
                    }}
                    className="cursor-pointer rounded-lg border border-amber-600/70 bg-amber-900/40 px-2.5 py-1 text-[11px] font-medium text-amber-100 transition hover:bg-amber-900/70"
                  >
                    Set Dashboard to max safe ({marginGuardNotice.maxSafeMarginPx}%)
                  </button>
                </div>
              )}
          </div>
        )}

        {/* Per-Tab Margin Overrides */}
        <div className="mt-5 border-t border-zinc-800/80 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-zinc-200">
                Per-Tab Overrides
              </h4>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Fine-tune percentage margins per tab (for example, 0% or 2% on Dashboard for maximum grid columns).
              </p>
            </div>
            {Object.keys(tabGridMargins).length > 0 && (
              <button
                type="button"
                onClick={handleResetTabOverrides}
                className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
              >
                Reset overrides
              </button>
            )}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {accessibleTabs.map((tab) => {
              const hasOverride = Object.prototype.hasOwnProperty.call(
                tabGridMargins,
                tab.id
              );
              const effectiveTabPx = hasOverride
                ? tabGridMargins[tab.id]
                : gridMarginPx;
              const isDashTab = tab.id === 'dashboard';
              return (
                <div
                  key={tab.id}
                  className={`rounded-xl border p-3.5 transition ${
                    hasOverride
                      ? 'border-zinc-600/80 bg-zinc-950/90'
                      : 'border-zinc-800/80 bg-zinc-950/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-medium text-zinc-200">
                        {tab.label}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-zinc-500">
                        {hasOverride ? `Custom · ${effectiveTabPx}%` : `Inherit · ${gridMarginPx}%`}
                        {isDashTab && isAdmin ? ` · ${dashboardColsOnScreen} cols` : ''}
                      </div>
                    </div>

                    <div className="flex items-center rounded-lg border border-zinc-800 bg-zinc-900 p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => handleTabMarginChange(tab.id, null)}
                        className={`cursor-pointer rounded-md px-2 py-0.5 font-medium transition ${
                          !hasOverride
                            ? 'bg-zinc-700 text-zinc-100'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        Inherit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!hasOverride) {
                            handleTabMarginChange(tab.id, gridMarginPx);
                          }
                        }}
                        className={`cursor-pointer rounded-md px-2 py-0.5 font-medium transition ${
                          hasOverride
                            ? 'bg-zinc-700 text-zinc-100'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        Custom
                      </button>
                    </div>
                  </div>

                  {hasOverride && (
                    <div className="mt-3 flex items-center gap-2.5">
                      <input
                        type="range"
                        aria-label={`${tab.label} Side Margin Slider`}
                        min={MIN_SIDE_MARGIN}
                        max={MAX_SIDE_MARGIN}
                        step={SIDE_MARGIN_STEP}
                        value={effectiveTabPx}
                        onChange={(e) =>
                          handleTabMarginChange(tab.id, Number(e.target.value))
                        }
                        className="min-w-0 flex-1 accent-zinc-200"
                      />
                      <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-0.5">
                        <input
                          type="number"
                          aria-label={`${tab.label} Side Margin Percent`}
                          min={MIN_SIDE_MARGIN}
                          max={MAX_SIDE_MARGIN}
                          step={1}
                          value={effectiveTabPx}
                          onChange={(e) =>
                            handleTabMarginChange(
                              tab.id,
                              e.target.value === '' ? 0 : e.target.value
                            )
                          }
                          className="w-10 bg-transparent text-right font-mono text-[11px] text-zinc-100 focus:outline-none"
                        />
                        <span className="font-mono text-[10px] text-zinc-500">
                          %
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* UI Scale (Widgets & Chrome Only) */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">UI Scale</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Scale the top utility bar, navigation tabs, and category headers without changing app cards or Dashboard grid cell sizes.
            </p>
          </div>
          <span className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-0.5 font-mono text-xs text-zinc-200">
            {Math.round(uiScale * 100)}%
          </span>
        </div>

        <div className="mt-4 grid grid-cols-4 gap-2">
          {textPresets.map((preset) => {
            const active = Math.abs(uiScale - preset.value) < 0.02;
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ ui_scale: preset.value })}
                className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-medium transition ${
                  active
                    ? 'border-zinc-400 bg-zinc-800/80 text-zinc-100 ring-1 ring-zinc-400/40'
                    : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <input
          type="range"
          aria-label="UI Scale Slider"
          min={0.85}
          max={1.35}
          step={0.05}
          value={uiScale}
          onChange={(e) => onChange({ ui_scale: Number(e.target.value) })}
          className="mt-4 w-full accent-zinc-200"
        />

        {/* Compact UI chrome preview strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800/70 bg-zinc-950/70 px-3.5 py-2.5">
          <span
            style={{ fontSize: `${(0.95 * uiScale).toFixed(4)}rem` }}
            className="font-mono font-semibold tabular-nums text-zinc-200"
          >
            09:41
          </span>
          <span
            style={{ fontSize: `${(0.75 * uiScale).toFixed(4)}rem` }}
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1 text-zinc-400"
          >
            Search…
          </span>
          <span
            style={{ fontSize: `${(0.8 * uiScale).toFixed(4)}rem` }}
            className="font-medium text-zinc-200 underline decoration-zinc-400 underline-offset-4"
          >
            Portal
          </span>
        </div>
      </div>

      {/* Card Density (Advanced) */}
      {advancedMode && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
          <h3 className="text-sm font-semibold text-zinc-100">Card Density</h3>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {[
              {
                id: 'comfortable',
                label: 'Comfortable',
                desc: 'Spacious padding and standard icons',
              },
              {
                id: 'compact',
                label: 'Compact',
                desc: 'Tighter spacing for large app grids',
              },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ card_density: opt.id })}
                className={`cursor-pointer rounded-xl border p-4 text-left transition ${
                  prefs.card_density === opt.id
                    ? 'border-zinc-400 bg-zinc-800/80'
                    : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                }`}
              >
                <div className="text-sm font-medium text-zinc-100">
                  {opt.label}
                </div>
                <div className="mt-1 text-xs text-zinc-400">{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Card Visibility Toggles */}
      <div className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/70">
        {toggleItems.map((item) => (
          <div
            key={item.key}
            className="flex items-center justify-between gap-4 p-6"
          >
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                {item.title}
              </h3>
              <p className="mt-1 text-xs text-zinc-400">{item.desc}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs[item.key]}
              onClick={() => onChange({ [item.key]: !prefs[item.key] })}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
                prefs[item.key]
                  ? 'border-emerald-500/60 bg-emerald-600'
                  : 'border-zinc-700 bg-zinc-800'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                  prefs[item.key] ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        ))}
      </div>

      {!advancedMode && onToggleAdvanced && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800/70 bg-zinc-950/50 px-4 py-3 text-xs text-zinc-400">
          <span>
            Showing Basic appearance settings · Switch to Advanced for text/icon scale, particle tuning &amp; density.
          </span>
          <button
            type="button"
            onClick={onToggleAdvanced}
            className="cursor-pointer font-medium text-zinc-200 underline underline-offset-4 hover:text-zinc-50"
          >
            Switch to Advanced
          </button>
        </div>
      )}
    </div>
  );
}

export function UserPageWidgetsPanel({
  prefs,
  onChange,
  advancedMode = false,
  onToggleAdvanced,
}) {
  const [cityQuery, setCityQuery] = useState('');
  const [cities, setCities] = useState([]);

  async function lookupCity() {
    if (!cityQuery.trim()) return;
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery.trim())}&count=5&format=json`
      );
      const data = await res.json();
      setCities(Array.isArray(data?.results) ? data.results : []);
    } catch {
      setCities([]);
    }
  }

  return (
    <div className="space-y-6">
      {/* Clock */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">Clock</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Show live time and date on the left side of the top utility bar.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.clock_enabled}
            onClick={() => onChange({ clock_enabled: !prefs.clock_enabled })}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
              prefs.clock_enabled
                ? 'border-emerald-500/60 bg-emerald-600'
                : 'border-zinc-700 bg-zinc-800'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                prefs.clock_enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div
          className={`mt-4 grid grid-cols-1 gap-4 ${
            advancedMode ? 'sm:grid-cols-2' : ''
          }`}
        >
          <div>
            <label className="block text-xs font-medium text-zinc-300">
              Format
            </label>
            <div className="mt-2 flex gap-2">
              {['24h', '12h'].map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => onChange({ clock_format: fmt })}
                  className={`flex-1 cursor-pointer rounded-xl border py-2 font-mono text-xs font-medium transition ${
                    prefs.clock_format === fmt
                      ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  {fmt === '24h' ? '24-hour' : '12-hour'}
                </button>
              ))}
            </div>
            {advancedMode && (
              <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  checked={Boolean(prefs.clock_show_seconds)}
                  onChange={(e) =>
                    onChange({ clock_show_seconds: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-zinc-200"
                />
                Show seconds (HH:MM:SS)
              </label>
            )}
          </div>

          {advancedMode && (
            <div>
              <label className="block text-xs font-medium text-zinc-300">
                Timezone Override (IANA)
              </label>
              <input
                type="text"
                value={prefs.clock_timezone || ''}
                onChange={(e) => onChange({ clock_timezone: e.target.value })}
                placeholder="Browser local (e.g. Europe/London)"
                className="mt-2 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-600"
              />
            </div>
          )}
        </div>
      </div>

      {/* Weather & Location */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Weather &amp; Location
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Display local temperature and conditions on the right side of the top utility bar.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.weather_enabled}
            onClick={() =>
              onChange({ weather_enabled: !prefs.weather_enabled })
            }
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
              prefs.weather_enabled
                ? 'border-emerald-500/60 bg-emerald-600'
                : 'border-zinc-700 bg-zinc-800'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                prefs.weather_enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="flex gap-3">
            {[
              { id: 'C', label: 'Celsius (°C)' },
              { id: 'F', label: 'Fahrenheit (°F)' },
            ].map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => onChange({ weather_unit: u.id })}
                className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-medium transition ${
                  prefs.weather_unit === u.id
                    ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                {u.label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300">
              Find City
            </label>
            <div className="mt-1.5 flex max-w-md gap-2">
              <input
                type="text"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="Search city name..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
              />
              <button
                type="button"
                onClick={lookupCity}
                className="cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
              >
                Find
              </button>
            </div>
            {cities.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {cities.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onChange({
                        weather_location: c.country_code
                          ? `${c.name}, ${c.country_code}`
                          : c.name,
                        weather_lat: String(c.latitude),
                        weather_lon: String(c.longitude),
                        ...(c.timezone ? { clock_timezone: c.timezone } : {}),
                      });
                      setCities([]);
                    }}
                    className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-600"
                  >
                    {c.name}
                    {c.country ? `, ${c.country}` : ''}
                  </button>
                ))}
              </div>
            )}
          </div>

          {advancedMode && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Location Name
                </label>
                <input
                  type="text"
                  value={prefs.weather_location || ''}
                  onChange={(e) =>
                    onChange({ weather_location: e.target.value })
                  }
                  placeholder="London"
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Latitude
                </label>
                <input
                  type="text"
                  value={prefs.weather_lat || ''}
                  onChange={(e) => onChange({ weather_lat: e.target.value })}
                  placeholder="51.5072"
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Longitude
                </label>
                <input
                  type="text"
                  value={prefs.weather_lon || ''}
                  onChange={(e) => onChange({ weather_lon: e.target.value })}
                  placeholder="-0.1276"
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Search Bar */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">Search Bar</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Centered filter input that falls back to your chosen web search engine on Enter.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.search_enabled}
            onClick={() => onChange({ search_enabled: !prefs.search_enabled })}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
              prefs.search_enabled
                ? 'border-emerald-500/60 bg-emerald-600'
                : 'border-zinc-700 bg-zinc-800'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                prefs.search_enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {advancedMode && (
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-zinc-300">
                Focus Behavior
              </label>
              <div className="mt-2 flex gap-2">
                {[
                  { id: 'manual', label: 'Manual (/ key)' },
                  { id: 'auto', label: 'Auto-focus on load' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ search_focus_mode: opt.id })}
                    className={`flex-1 cursor-pointer rounded-xl border px-3 py-2 text-xs font-medium transition ${
                      prefs.search_focus_mode === opt.id
                        ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300">
                Bar Style
              </label>
              <div className="mt-2 flex gap-2">
                {[
                  { id: 'bar', label: 'Elevated Box' },
                  { id: 'minimal', label: 'Minimal Line' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ search_style: opt.id })}
                    className={`flex-1 cursor-pointer rounded-xl border px-3 py-2 text-xs font-medium transition ${
                      prefs.search_style === opt.id
                        ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-zinc-300">
              Web Search Engine
            </label>
            <select
              value={prefs.search_engine || 'default'}
              onChange={(e) => onChange({ search_engine: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            >
              {SEARCH_ENGINE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {prefs.search_engine === 'custom' && (
            <>
              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Custom Search URL
                </label>
                <input
                  type="url"
                  value={prefs.search_engine_url || ''}
                  onChange={(e) =>
                    onChange({ search_engine_url: e.target.value })
                  }
                  placeholder="https://searx.example.com/search"
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Query Param
                </label>
                <input
                  type="text"
                  value={prefs.search_engine_param || 'q'}
                  onChange={(e) =>
                    onChange({ search_engine_param: e.target.value })
                  }
                  placeholder="q"
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100"
                />
              </div>
            </>
          )}
        </div>
      </div>

      {!advancedMode && onToggleAdvanced && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800/70 bg-zinc-950/50 px-4 py-3 text-xs text-zinc-400">
          <span>
            Showing Basic widget settings · Switch to Advanced for seconds/timezone, manual coordinates &amp; bar style.
          </span>
          <button
            type="button"
            onClick={onToggleAdvanced}
            className="cursor-pointer font-medium text-zinc-200 underline underline-offset-4 hover:text-zinc-50"
          >
            Switch to Advanced
          </button>
        </div>
      )}
    </div>
  );
}
