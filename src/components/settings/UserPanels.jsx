'use client';

import { useState } from 'react';
import AppIcon from '@/components/AppIcon';
import { CARD_SIZE_OPTIONS, GRID_MARGIN_OPTIONS } from '@/lib/layout';
import { SEARCH_ENGINE_OPTIONS } from '@/lib/search';
import { THEMES } from '@/lib/themes';

export function UserGeneralPanel({ prefs, onChange, isAdmin }) {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <h3 className="text-sm font-semibold text-zinc-100">
          Default Landing View
        </h3>
        <p className="mt-1 text-xs text-zinc-400">
          Choose which tab opens immediately after Single Sign-On sign-in.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            {
              id: 'bookmarks',
              label: 'Bookmarks',
              desc: 'Personal external links',
            },
            { id: 'portal', label: 'Portal', desc: 'Self-hosted apps' },
            ...(isAdmin
              ? [
                  {
                    id: 'dashboard',
                    label: 'Dashboard',
                    desc: 'Operations telemetry',
                  },
                ]
              : []),
          ].map((opt) => {
            const active = prefs.landing_tab === opt.id;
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

export function UserAppearancePanel({ prefs, onChange, isAdmin = false }) {
  const accents = [
    { id: 'zinc', label: 'Neutral Zinc', swatch: 'bg-zinc-400' },
    { id: 'emerald', label: 'Emerald', swatch: 'bg-emerald-400' },
    { id: 'sky', label: 'Sky', swatch: 'bg-sky-400' },
    { id: 'amber', label: 'Amber', swatch: 'bg-amber-400' },
    { id: 'rose', label: 'Rose', swatch: 'bg-rose-400' },
    { id: 'indigo', label: 'Indigo', swatch: 'bg-indigo-400' },
  ];

  const activeTheme = prefs.theme || 'dark';
  const cardSize = prefs.card_size || 'medium';
  const cardsPerRow = Number(prefs.cards_per_row) || 4;
  const gridMargin = prefs.grid_margin || 'md';
  const compact = prefs.card_density === 'compact';
  const textScale = Number(prefs.text_scale) || 1;
  const iconScale = Number(prefs.icon_scale) || 1;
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
      key: 'show_descriptions',
      title: 'Show Card Descriptions',
      desc: 'Display short descriptions under each card title.',
    },
    ...(isAdmin
      ? [
          {
            key: 'show_health_dots',
            title: 'Show Live Health Indicators',
            desc: 'Display top-right green/red corner status triangles on monitored Portal and Service cards.',
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Theme Selector Grid */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <h3 className="text-sm font-semibold text-zinc-100">Theme</h3>
        <p className="mt-1 text-xs text-zinc-400">
          Select an application-wide palette. Changes preview live across the workspace.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {THEMES.map((t) => {
            const active = activeTheme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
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
                  style={{
                    backgroundColor: t.swatches.bg,
                    borderColor: t.swatches.border,
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-5 w-8 rounded border"
                      style={{
                        backgroundColor: t.swatches.surface,
                        borderColor: t.swatches.border,
                      }}
                    />
                    <span
                      className="h-2 w-10 rounded-full"
                      style={{ backgroundColor: t.swatches.text, opacity: 0.85 }}
                    />
                  </div>
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: t.swatches.accent }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-100">
                    {t.name}
                  </span>
                  <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    {t.mode}
                  </span>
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

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-300">Density</span>
              <span className="font-mono text-zinc-400">{particlesCount}</span>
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
            onChange={(e) => onChange({ particles_links: e.target.checked })}
            className="h-3.5 w-3.5 accent-zinc-200 disabled:opacity-40"
          />
          Draw connecting link lines between nearby particles
        </label>
      </div>

      {/* Accent Color */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <h3 className="text-sm font-semibold text-zinc-100">Accent Color</h3>
        <p className="mt-1 text-xs text-zinc-400">
          Subtle tab underline and search focus ring accent across your workspace.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {accents.map((item) => {
            const active = prefs.theme_accent === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange({ theme_accent: item.id })}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
                  active
                    ? 'border-zinc-400 bg-zinc-800/80'
                    : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                }`}
              >
                <span className={`h-3.5 w-3.5 rounded-full ${item.swatch}`} />
                <span className="text-xs font-medium text-zinc-200">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Text & Icon Scale */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <h3 className="text-sm font-semibold text-zinc-100">
          Text &amp; Icon Scale
        </h3>
        <p className="mt-1 text-xs text-zinc-400">
          Adjust typography and card icon sizing across your Portal, Bookmarks, and utility bar.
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
            Live Card Preview ({CARD_SIZE_OPTIONS.find((o) => o.id === cardSize)?.label || 'Medium'})
          </div>
          <div className={cardSize === 'icon' ? 'max-w-[160px]' : cardSize === 'large' ? 'max-w-md' : 'max-w-xs'}>
            {cardSize === 'icon' ? (
              <div
                className={`relative flex flex-col items-center justify-center gap-2.5 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/90 text-center ${
                  compact ? 'px-2.5 py-3' : 'px-3 py-4'
                }`}
              >
                {isAdmin && prefs.show_health_dots !== false && (
                  <span
                    aria-hidden="true"
                    style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%)' }}
                    className="absolute right-0 top-0 h-4 w-4 bg-emerald-500"
                  />
                )}
                <AppIcon
                  icon="di:home-assistant"
                  name="Home Assistant"
                  size={compact ? 'md' : 'lg'}
                  scale={iconScale}
                />
                <div
                  style={{ fontSize: `${(0.8125 * textScale).toFixed(4)}rem` }}
                  className="w-full truncate font-medium text-zinc-100"
                >
                  Home Assistant
                </div>
              </div>
            ) : (
              <div
                className={`relative flex overflow-hidden border border-zinc-800 bg-zinc-950/90 ${
                  cardSize === 'large' ? 'gap-4 rounded-2xl' : 'gap-3.5 rounded-xl'
                } ${prefs.show_descriptions !== false ? 'items-start' : 'items-center'} ${
                  cardSize === 'large'
                    ? compact
                      ? 'p-4'
                      : 'p-5'
                    : compact
                      ? 'p-3.5'
                      : 'p-4'
                }`}
              >
                {isAdmin && prefs.show_health_dots !== false && (
                  <span
                    aria-hidden="true"
                    style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%)' }}
                    className={`absolute right-0 top-0 bg-emerald-500 ${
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
            )}
          </div>
        </div>
      </div>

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

      {/* Margin & Cards Per Row */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-6">
        <div>
          <h3 className="text-sm font-semibold text-zinc-100">
            Margin &amp; Cards Per Row
          </h3>
          <p className="mt-1 text-xs text-zinc-400">
            Control maximum horizontal cards per row on desktop and the outer viewport margin. Grids adapt automatically on smaller screens.
          </p>
        </div>

        {/* Max Cards Per Row */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-zinc-200">
                Max Cards Per Row
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-400">
                Desktop column cap (2 to 10 cards across)
              </div>
            </div>
            <span className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 font-mono text-xs text-zinc-200">
              {cardsPerRow} / row
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {[2, 3, 4, 5, 6, 8, 10].map((cols) => {
              const active = cardsPerRow === cols;
              return (
                <button
                  key={cols}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange({ cards_per_row: cols })}
                  className={`cursor-pointer rounded-lg border px-3 py-1 font-mono text-xs font-medium transition ${
                    active
                      ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                      : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                  }`}
                >
                  {cols}
                </button>
              );
            })}
          </div>

          <input
            type="range"
            aria-label="Cards Per Row Slider"
            min={2}
            max={10}
            step={1}
            value={cardsPerRow}
            onChange={(e) => onChange({ cards_per_row: Number(e.target.value) })}
            className="mt-3 w-full accent-zinc-200"
          />
        </div>

        {/* Horizontal Margin / Container Width */}
        <div>
          <div className="mb-3 text-xs font-semibold text-zinc-200">
            Horizontal Margin
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {GRID_MARGIN_OPTIONS.map((opt) => {
              const active = gridMargin === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange({ grid_margin: opt.id })}
                  className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-zinc-400 bg-zinc-800/80'
                      : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                  }`}
                >
                  <div className="text-xs font-semibold text-zinc-100">
                    {opt.label}
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-400">
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Card Density */}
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
    </div>
  );
}

export function UserPageWidgetsPanel({ prefs, onChange }) {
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

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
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
          </div>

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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300">
                Location Name
              </label>
              <input
                type="text"
                value={prefs.weather_location || ''}
                onChange={(e) => onChange({ weather_location: e.target.value })}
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
    </div>
  );
}
