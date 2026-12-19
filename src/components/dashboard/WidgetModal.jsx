'use client';

import Link from 'next/link';
import { useState } from 'react';
import AppIcon from '@/components/AppIcon';
import PortalOverlay from '@/components/PortalOverlay';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CloseIcon,
  PlusIcon,
} from '@/components/dashboard/DashboardIcons';
import {
  BUILTIN_METRIC_SOURCES,
  CARD_TYPE_META,
  GRID_COLUMNS,
  MAX_ROW_SPAN,
  METRIC_ACCENTS,
  SIZE_PRESETS,
  VALID_CARD_TYPES,
  canPlaceRect,
  clampColSpan,
  clampGridX,
  clampGridY,
  clampRowSpan,
  findFirstFreeSlot,
} from '@/lib/dashboard';

function makeDefaultConfig(cardType, data) {
  const apps = data?.apps || [];
  const bookmarks = data?.bookmarks || [];
  const rssCats = data?.rss?.categories || [];
  const rssFeeds = data?.rss?.feeds || [];
  const integrations = data?.availableIntegrations || [];

  switch (cardType) {
    case 'telemetry':
      return {
        displayMode: 'bars',
        showCpu: true,
        showRam: true,
        showDisk: true,
        showGpu: true,
      };
    case 'service_health':
      return { showOfflineList: true };
    case 'integration': {
      const first = integrations[0];
      return {
        integrationId: first?.id || null,
        visibleMetrics: first?.defaultMetrics || [],
        layout: 'grid',
      };
    }
    case 'custom_metrics':
      return {
        subtitle: '',
        icon: '',
        linkUrl: '',
        linkedAppId: '',
        layout: 'grid',
        columns: 'auto',
        items: [],
      };
    case 'portal_app':
      return {
        appId: apps[0]?.id || '',
        style: 'tile',
      };
    case 'portal_group': {
      const categories = Array.from(
        new Set(apps.map((a) => a.category).filter(Boolean))
      );
      return {
        mode: 'category',
        category: categories[0] || '',
        section: '',
        appIds: [],
        columns: 'auto',
        iconSize: 'md',
        showDescriptions: false,
      };
    }
    case 'bookmarks': {
      const categories = Array.from(
        new Set(bookmarks.map((b) => b.category).filter(Boolean))
      );
      return {
        mode: 'all',
        category: categories[0] || '',
        bookmarkIds: [],
        layout: 'list',
        maxItems: 10,
        showUrl: true,
      };
    }
    case 'rss':
      return {
        mode: 'all',
        categoryId: rssCats[0]?.id || '',
        feedId: rssFeeds[0]?.id || '',
        maxItems: 6,
        showImages: true,
        showSummary: true,
      };
    default:
      return {};
  }
}

export default function WidgetModal({
  mode = 'add', // 'add' | 'edit'
  initialCard = null,
  initialSlot = null,
  gridColumns = GRID_COLUMNS,
  data,
  onClose,
  onSave,
}) {
  const effectiveCols = Math.max(
    gridColumns || GRID_COLUMNS,
    initialCard ? (Number(initialCard.grid_x) || 0) + (Number(initialCard.col_span) || 1) : 0
  );
  const availableIntegrations = data?.availableIntegrations || [];
  const apps = data?.apps || [];
  const bookmarks = data?.bookmarks || [];
  const rssCats = data?.rss?.categories || [];
  const rssFeeds = data?.rss?.feeds || [];

  const [step, setStep] = useState(mode === 'edit' ? 'configure' : 'pick');
  const [cardType, setCardType] = useState(
    initialCard?.card_type || 'custom_metrics'
  );
  const [title, setTitle] = useState(initialCard?.title || '');
  const [colSpan, setColSpan] = useState(initialCard?.col_span || 4);
  const [rowSpan, setRowSpan] = useState(initialCard?.row_span || 2);
  const [gridX, setGridX] = useState(
    initialCard?.grid_x !== undefined
      ? initialCard.grid_x
      : initialSlot?.grid_x !== undefined
        ? initialSlot.grid_x
        : null
  );
  const [gridY, setGridY] = useState(
    initialCard?.grid_y !== undefined
      ? initialCard.grid_y
      : initialSlot?.grid_y !== undefined
        ? initialSlot.grid_y
        : null
  );
  const [config, setConfig] = useState(
    initialCard?.config || makeDefaultConfig(cardType, data)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const appCategories = Array.from(
    new Set(apps.map((a) => a.category).filter(Boolean))
  ).sort();
  const bookmarkCategories = Array.from(
    new Set(bookmarks.map((b) => b.category).filter(Boolean))
  ).sort();

  function selectCardType(nextType, overrides = {}) {
    const meta = CARD_TYPE_META[nextType] || {};
    const baseConfig = makeDefaultConfig(nextType, data);
    setCardType(nextType);
    setTitle(overrides.title || meta.defaultTitle || 'Widget');
    setColSpan(meta.defaultColSpan || 4);
    setRowSpan(meta.defaultRowSpan || 2);
    setConfig({ ...baseConfig, ...(overrides.config || {}) });
    setError('');
    setStep('configure');
  }

  function addCustomMetric(item) {
    const id = `${item.sourceType}:${item.integrationId || ''}:${item.metricKey}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`;
    setConfig((prev) => ({
      ...prev,
      items: [
        ...(Array.isArray(prev.items) ? prev.items : []),
        {
          id,
          sourceType: item.sourceType,
          integrationId: item.integrationId || null,
          metricKey: item.metricKey,
          label: item.label,
          prefix: '',
          suffix: '',
          accent: 'default',
          showSource: true,
        },
      ],
    }));
  }

  function updateCustomMetric(idx, patch) {
    setConfig((prev) => {
      const next = [...(prev.items || [])];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, items: next };
    });
  }

  function moveCustomMetric(idx, delta) {
    setConfig((prev) => {
      const list = [...(prev.items || [])];
      const target = idx + delta;
      if (target < 0 || target >= list.length) return prev;
      const [item] = list.splice(idx, 1);
      list.splice(target, 0, item);
      return { ...prev, items: list };
    });
  }

  function removeCustomMetric(idx) {
    setConfig((prev) => ({
      ...prev,
      items: (prev.items || []).filter((_, i) => i !== idx),
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const nextW = clampColSpan(colSpan, 4, effectiveCols);
      const nextH = clampRowSpan(rowSpan, 2);
      const payload = {
        id: initialCard?.id || null,
        card_type: cardType,
        title: title.trim() || CARD_TYPE_META[cardType]?.defaultTitle || 'Widget',
        col_span: nextW,
        row_span: nextH,
        config,
      };
      if (mode === 'edit' && gridX !== null && gridY !== null) {
        payload.grid_x = clampGridX(gridX, nextW, effectiveCols);
        payload.grid_y = clampGridY(gridY);
      } else if (
        mode === 'add' &&
        initialSlot?.grid_x !== undefined &&
        initialSlot?.grid_y !== undefined &&
        canPlaceRect(
          data?.cards || [],
          {
            x: initialSlot.grid_x,
            y: initialSlot.grid_y,
            w: nextW,
            h: nextH,
          },
          null,
          effectiveCols
        )
      ) {
        payload.grid_x = initialSlot.grid_x;
        payload.grid_y = initialSlot.grid_y;
      }
      await onSave(payload);
    } catch (err) {
      setError(err?.message || 'Failed to save widget.');
      setSaving(false);
    }
  }

  return (
    <PortalOverlay>
    <div className="lp-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="lp-modal-panel flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              {mode === 'edit'
                ? `Edit ${initialCard?.title || CARD_TYPE_META[cardType]?.label || 'Widget'}`
                : step === 'pick'
                  ? 'Add Dashboard Widget'
                  : `Configure ${CARD_TYPE_META[cardType]?.label || 'Widget'}`}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Changes apply only to your personal admin dashboard.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100"
            aria-label="Close modal"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        {step === 'pick' ? (
          <div className="flex-1 space-y-6 overflow-y-auto p-6">
            <div>
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Widget Types
              </h3>
              <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {VALID_CARD_TYPES.filter((t) => t !== 'integration').map((typeId) => {
                  const meta = CARD_TYPE_META[typeId];
                  return (
                    <button
                      key={typeId}
                      type="button"
                      onClick={() => selectCardType(typeId)}
                      className="group cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 text-left transition hover:border-zinc-600 hover:bg-zinc-900"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-zinc-100 group-hover:text-white">
                          {meta.label}
                        </span>
                        <span className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
                          {meta.defaultColSpan}×{meta.defaultRowSpan}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                        {meta.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Configured Service Integrations
                </h3>
                <Link
                  href="/settings?tab=dashboard"
                  className="text-xs text-zinc-400 hover:text-zinc-200 underline"
                >
                  Manage in Settings → Integrations
                </Link>
              </div>

              {availableIntegrations.length === 0 ? (
                <div className="mt-2.5 rounded-xl border border-dashed border-zinc-800 bg-zinc-900/40 p-4 text-xs text-zinc-500">
                  No service integrations configured yet. Add connections like Sonarr, Radarr, Jellyfin, or Portainer under{' '}
                  <Link href="/settings?tab=dashboard" className="text-zinc-300 underline">
                    Settings → Integrations
                  </Link>
                  .
                </div>
              ) : (
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {availableIntegrations.map((intg) => (
                    <button
                      key={intg.id}
                      type="button"
                      onClick={() =>
                        selectCardType('integration', {
                          title: intg.title,
                          config: {
                            integrationId: intg.id,
                            visibleMetrics: intg.defaultMetrics,
                            layout: 'grid',
                          },
                        })
                      }
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 text-left transition hover:border-zinc-600 hover:bg-zinc-900"
                    >
                      <AppIcon
                        icon={intg.icon}
                        name={intg.title}
                        size="sm"
                        scale={0.8}
                        variant="soft"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-zinc-100">
                          {intg.title}
                        </div>
                        <div className="truncate font-mono text-[10px] text-zinc-500">
                          {intg.providerName} · {intg.metrics.length} metrics
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="flex flex-1 flex-col overflow-hidden"
          >
            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {error && (
                <div className="rounded-xl border border-red-900/70 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
                  {error}
                </div>
              )}

              {/* Common Card Title */}
              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Card Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={80}
                  placeholder={CARD_TYPE_META[cardType]?.defaultTitle || 'Card Title'}
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-600 focus:outline-none"
                />
              </div>

              {/* Custom Metrics Card Builder */}
              {cardType === 'custom_metrics' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Subtitle (Optional)
                      </label>
                      <input
                        type="text"
                        value={config.subtitle || ''}
                        onChange={(e) =>
                          setConfig((p) => ({ ...p, subtitle: e.target.value }))
                        }
                        placeholder="e.g. Sonarr & Radarr Library"
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Icon (Optional)
                      </label>
                      <input
                        type="text"
                        value={config.icon || ''}
                        onChange={(e) =>
                          setConfig((p) => ({ ...p, icon: e.target.value }))
                        }
                        placeholder="di:plex, si:jellyfin, or https://..."
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Layout
                      </label>
                      <select
                        value={config.layout || 'grid'}
                        onChange={(e) =>
                          setConfig((p) => ({ ...p, layout: e.target.value }))
                        }
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                      >
                        <option value="grid">Metric Tiles (Grid)</option>
                        <option value="hero">Large Hero Tiles</option>
                        <option value="list">Compact Rows (List)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Grid Columns
                      </label>
                      <select
                        value={String(config.columns || 'auto')}
                        onChange={(e) =>
                          setConfig((p) => ({ ...p, columns: e.target.value }))
                        }
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                      >
                        <option value="auto">Auto</option>
                        <option value="1">1 column</option>
                        <option value="2">2 columns</option>
                        <option value="3">3 columns</option>
                        <option value="4">4 columns</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Open Link URL (Optional)
                      </label>
                      <input
                        type="text"
                        value={config.linkUrl || ''}
                        onChange={(e) =>
                          setConfig((p) => ({ ...p, linkUrl: e.target.value }))
                        }
                        placeholder="https://..."
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                      />
                    </div>
                  </div>

                  {/* Pick Metrics Pool */}
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
                    <h4 className="text-xs font-semibold text-zinc-200">
                      1. Pick Metrics to Combine
                    </h4>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      Combine metrics from any configured integration (e.g., Sonarr Series + Radarr Movies), Telemetry, or Health.
                    </p>

                    <div className="mt-3 max-h-52 space-y-3 overflow-y-auto pr-1">
                      {availableIntegrations.map((intg) => (
                        <div key={intg.id}>
                          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-zinc-300">
                            <AppIcon
                              icon={intg.icon}
                              name={intg.title}
                              size="sm"
                              scale={0.6}
                              variant="soft"
                            />
                            <span>{intg.title}</span>
                            <span className="font-mono text-[10px] text-zinc-500">
                              ({intg.providerName})
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {intg.metrics.map((m) => (
                              <button
                                key={`${intg.id}:${m.key}`}
                                type="button"
                                onClick={() =>
                                  addCustomMetric({
                                    sourceType: 'integration',
                                    integrationId: intg.id,
                                    metricKey: m.key,
                                    label: m.label,
                                  })
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100"
                              >
                                <PlusIcon className="h-3 w-3 text-emerald-400" />
                                {m.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}

                      <div>
                        <div className="mb-1.5 text-[11px] font-medium text-zinc-300">
                          System Telemetry
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {BUILTIN_METRIC_SOURCES.telemetry.map((m) => (
                            <button
                              key={`tel:${m.key}`}
                              type="button"
                              onClick={() =>
                                addCustomMetric({
                                  sourceType: 'telemetry',
                                  metricKey: m.key,
                                  label: m.label,
                                })
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100"
                            >
                              <PlusIcon className="h-3 w-3 text-sky-400" />
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="mb-1.5 text-[11px] font-medium text-zinc-300">
                          Service Health
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {BUILTIN_METRIC_SOURCES.health.map((m) => (
                            <button
                              key={`hl:${m.key}`}
                              type="button"
                              onClick={() =>
                                addCustomMetric({
                                  sourceType: 'health',
                                  metricKey: m.key,
                                  label: m.label,
                                })
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100"
                            >
                              <PlusIcon className="h-3 w-3 text-amber-400" />
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Selected Metrics Editor */}
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
                    <h4 className="text-xs font-semibold text-zinc-200">
                      2. Selected Metrics ({(config.items || []).length})
                    </h4>

                    {(config.items || []).length === 0 ? (
                      <p className="mt-2 text-xs text-zinc-500">
                        Click metrics above to add them to this card.
                      </p>
                    ) : (
                      <div className="mt-3 space-y-2.5">
                        {(config.items || []).map((item, idx) => {
                          const sourceMeta =
                            item.sourceType === 'integration'
                              ? availableIntegrations.find(
                                  (a) => Number(a.id) === Number(item.integrationId)
                                )?.title || `Integration #${item.integrationId}`
                              : item.sourceType === 'telemetry'
                                ? 'Telemetry'
                                : 'Health';

                          return (
                            <div
                              key={item.id || idx}
                              className="rounded-xl border border-zinc-800 bg-zinc-950 p-3"
                            >
                              <div className="mb-2 flex items-center justify-between gap-2">
                                <span className="font-mono text-[10px] text-zinc-400">
                                  {sourceMeta} · {item.metricKey}
                                </span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => moveCustomMetric(idx, -1)}
                                    className="cursor-pointer rounded border border-zinc-800 p-1 text-zinc-400 hover:text-zinc-100 disabled:opacity-30"
                                  >
                                    <ArrowUpIcon className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === (config.items || []).length - 1}
                                    onClick={() => moveCustomMetric(idx, 1)}
                                    className="cursor-pointer rounded border border-zinc-800 p-1 text-zinc-400 hover:text-zinc-100 disabled:opacity-30"
                                  >
                                    <ArrowDownIcon className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeCustomMetric(idx)}
                                    className="cursor-pointer rounded border border-red-900/50 px-2 py-0.5 text-[10px] text-red-300 hover:bg-red-950/40"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                <input
                                  type="text"
                                  value={item.label || ''}
                                  onChange={(e) =>
                                    updateCustomMetric(idx, { label: e.target.value })
                                  }
                                  placeholder="Label"
                                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-100"
                                />
                                <input
                                  type="text"
                                  value={item.prefix || ''}
                                  onChange={(e) =>
                                    updateCustomMetric(idx, { prefix: e.target.value })
                                  }
                                  placeholder="Prefix"
                                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-100"
                                />
                                <input
                                  type="text"
                                  value={item.suffix || ''}
                                  onChange={(e) =>
                                    updateCustomMetric(idx, { suffix: e.target.value })
                                  }
                                  placeholder="Suffix"
                                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-100"
                                />
                                <select
                                  value={item.accent || 'default'}
                                  onChange={(e) =>
                                    updateCustomMetric(idx, { accent: e.target.value })
                                  }
                                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-100"
                                >
                                  {Object.values(METRIC_ACCENTS).map((acc) => (
                                    <option key={acc.id} value={acc.id}>
                                      {acc.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-400">
                                <input
                                  type="checkbox"
                                  checked={item.showSource !== false}
                                  onChange={(e) =>
                                    updateCustomMetric(idx, {
                                      showSource: e.target.checked,
                                    })
                                  }
                                  className="h-3 w-3 accent-zinc-200"
                                />
                                Show source label
                              </label>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Service Integration Card Config */}
              {cardType === 'integration' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300">
                      Configured Service Integration
                    </label>
                    <select
                      value={config.integrationId || ''}
                      onChange={(e) => {
                        const nextId = Number(e.target.value);
                        const found = availableIntegrations.find(
                          (a) => Number(a.id) === nextId
                        );
                        setConfig((p) => ({
                          ...p,
                          integrationId: nextId || null,
                          visibleMetrics: found?.defaultMetrics || [],
                        }));
                        if (found && mode === 'add') {
                          setTitle(found.title);
                        }
                      }}
                      className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                    >
                      <option value="">Select integration...</option>
                      {availableIntegrations.map((intg) => (
                        <option key={intg.id} value={intg.id}>
                          {intg.title} ({intg.providerName})
                        </option>
                      ))}
                    </select>
                  </div>

                  {(() => {
                    const selectedIntg = availableIntegrations.find(
                      (a) => Number(a.id) === Number(config.integrationId)
                    );
                    if (!selectedIntg) return null;
                    const visible = Array.isArray(config.visibleMetrics)
                      ? config.visibleMetrics
                      : selectedIntg.defaultMetrics || [];
                    return (
                      <div>
                        <label className="block text-xs font-medium text-zinc-300">
                          Visible Metrics on This Card
                        </label>
                        <div className="mt-2 flex flex-wrap gap-3">
                          {selectedIntg.metrics.map((m) => (
                            <label
                              key={m.key}
                              className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-300"
                            >
                              <input
                                type="checkbox"
                                checked={visible.includes(m.key)}
                                onChange={(e) => {
                                  const next = e.target.checked
                                    ? [...visible, m.key]
                                    : visible.filter((k) => k !== m.key);
                                  setConfig((p) => ({
                                    ...p,
                                    visibleMetrics: next,
                                  }));
                                }}
                                className="h-3.5 w-3.5 accent-zinc-200"
                              />
                              {m.label}
                            </label>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  <div>
                    <label className="block text-xs font-medium text-zinc-300">
                      Layout
                    </label>
                    <select
                      value={config.layout || 'grid'}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, layout: e.target.value }))
                      }
                      className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                    >
                      <option value="grid">Metric Tiles (Grid)</option>
                      <option value="list">Compact Rows (List)</option>
                    </select>
                  </div>
                </div>
              )}

              {/* System Telemetry Config */}
              {cardType === 'telemetry' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300">
                      Display Mode
                    </label>
                    <select
                      value={config.displayMode || 'bars'}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, displayMode: e.target.value }))
                      }
                      className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                    >
                      <option value="bars">Percentages &amp; Progress Bars</option>
                      <option value="sparklines">Sparklines &amp; Values</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-4">
                    {[
                      { key: 'showCpu', label: 'CPU' },
                      { key: 'showRam', label: 'RAM' },
                      { key: 'showDisk', label: 'Disk' },
                      { key: 'showGpu', label: 'GPU (NVIDIA)' },
                    ].map((sensor) => (
                      <label
                        key={sensor.key}
                        className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300"
                      >
                        <input
                          type="checkbox"
                          checked={config[sensor.key] !== false}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              [sensor.key]: e.target.checked,
                            }))
                          }
                          className="h-3.5 w-3.5 accent-zinc-200"
                        />
                        {sensor.label}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Service Health Config */}
              {cardType === 'service_health' && (
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={config.showOfflineList !== false}
                    onChange={(e) =>
                      setConfig((p) => ({
                        ...p,
                        showOfflineList: e.target.checked,
                      }))
                    }
                    className="h-3.5 w-3.5 accent-zinc-200"
                  />
                  Show offline services breakdown list
                </label>
              )}

              {/* Singular Portal App Config */}
              {cardType === 'portal_app' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300">
                      Portal App or Service
                    </label>
                    <select
                      value={config.appId || ''}
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        const app = apps.find((a) => Number(a.id) === id);
                        setConfig((p) => ({ ...p, appId: id || '' }));
                        if (app && mode === 'add') setTitle(app.name);
                      }}
                      className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                    >
                      <option value="">Select app...</option>
                      {apps.map((app) => (
                        <option key={app.id} value={app.id}>
                          {app.name} ({app.section === 'services' ? 'Service' : app.category})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300">
                      Card Style
                    </label>
                    <select
                      value={config.style || 'tile'}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, style: e.target.value }))
                      }
                      className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                    >
                      <option value="tile">Centered Icon Tile</option>
                      <option value="banner">Horizontal Banner + Description</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Grouped Portal Apps Config */}
              {cardType === 'portal_group' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Grouping Mode
                      </label>
                      <select
                        value={config.mode || 'category'}
                        onChange={(e) =>
                          setConfig((p) => ({ ...p, mode: e.target.value }))
                        }
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                      >
                        <option value="category">By Category</option>
                        <option value="section">By Section (Portal / Services)</option>
                        <option value="custom">Hand-Picked Apps</option>
                      </select>
                    </div>

                    {config.mode === 'category' && (
                      <div>
                        <label className="block text-xs font-medium text-zinc-300">
                          Category
                        </label>
                        <select
                          value={config.category || ''}
                          onChange={(e) =>
                            setConfig((p) => ({ ...p, category: e.target.value }))
                          }
                          className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                        >
                          <option value="">All Categories</option>
                          {appCategories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {config.mode === 'section' && (
                      <div>
                        <label className="block text-xs font-medium text-zinc-300">
                          Section
                        </label>
                        <select
                          value={config.section || 'portal'}
                          onChange={(e) =>
                            setConfig((p) => ({ ...p, section: e.target.value }))
                          }
                          className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                        >
                          <option value="portal">Portal Apps</option>
                          <option value="services">Services</option>
                        </select>
                      </div>
                    )}
                  </div>

                  {config.mode === 'custom' && (
                    <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
                      {apps.map((app) => {
                        const selectedIds = Array.isArray(config.appIds)
                          ? config.appIds.map(Number)
                          : [];
                        const checked = selectedIds.includes(Number(app.id));
                        return (
                          <label
                            key={app.id}
                            className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...selectedIds, Number(app.id)]
                                  : selectedIds.filter((id) => id !== Number(app.id));
                                setConfig((p) => ({ ...p, appIds: next }));
                              }}
                              className="h-3.5 w-3.5 accent-zinc-200"
                            />
                            <span>{app.name}</span>
                            <span className="font-mono text-[10px] text-zinc-500">
                              ({app.category})
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Columns
                      </label>
                      <select
                        value={String(config.columns || 'auto')}
                        onChange={(e) =>
                          setConfig((p) => ({ ...p, columns: e.target.value }))
                        }
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                      >
                        <option value="auto">Auto</option>
                        <option value="2">2 columns</option>
                        <option value="3">3 columns</option>
                        <option value="4">4 columns</option>
                        <option value="6">6 columns</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Icon Size
                      </label>
                      <select
                        value={config.iconSize || 'md'}
                        onChange={(e) =>
                          setConfig((p) => ({ ...p, iconSize: e.target.value }))
                        }
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                      >
                        <option value="md">Medium</option>
                        <option value="sm">Compact</option>
                      </select>
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                        <input
                          type="checkbox"
                          checked={Boolean(config.showDescriptions)}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              showDescriptions: e.target.checked,
                            }))
                          }
                          className="h-3.5 w-3.5 accent-zinc-200"
                        />
                        Show descriptions
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* Bookmarks Config */}
              {cardType === 'bookmarks' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Filter Mode
                      </label>
                      <select
                        value={config.mode || 'all'}
                        onChange={(e) =>
                          setConfig((p) => ({ ...p, mode: e.target.value }))
                        }
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                      >
                        <option value="all">All Bookmarks</option>
                        <option value="category">By Category</option>
                        <option value="custom">Hand-Picked Bookmarks</option>
                      </select>
                    </div>

                    {config.mode === 'category' && (
                      <div>
                        <label className="block text-xs font-medium text-zinc-300">
                          Category
                        </label>
                        <select
                          value={config.category || ''}
                          onChange={(e) =>
                            setConfig((p) => ({ ...p, category: e.target.value }))
                          }
                          className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                        >
                          <option value="">All Categories</option>
                          {bookmarkCategories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {config.mode === 'custom' && (
                    <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
                      {bookmarks.map((bm) => {
                        const selectedIds = Array.isArray(config.bookmarkIds)
                          ? config.bookmarkIds.map(Number)
                          : [];
                        return (
                          <label
                            key={bm.id}
                            className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300"
                          >
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(Number(bm.id))}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...selectedIds, Number(bm.id)]
                                  : selectedIds.filter((id) => id !== Number(bm.id));
                                setConfig((p) => ({ ...p, bookmarkIds: next }));
                              }}
                              className="h-3.5 w-3.5 accent-zinc-200"
                            />
                            <span className="truncate">{bm.title}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Layout
                      </label>
                      <select
                        value={config.layout || 'list'}
                        onChange={(e) =>
                          setConfig((p) => ({ ...p, layout: e.target.value }))
                        }
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                      >
                        <option value="list">List</option>
                        <option value="grid">Compact Grid</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Max Items
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={40}
                        value={config.maxItems ?? 10}
                        onChange={(e) =>
                          setConfig((p) => ({
                            ...p,
                            maxItems: Number(e.target.value) || 10,
                          }))
                        }
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                      />
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                        <input
                          type="checkbox"
                          checked={config.showUrl !== false}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              showUrl: e.target.checked,
                            }))
                          }
                          className="h-3.5 w-3.5 accent-zinc-200"
                        />
                        Show URL host
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* RSS Config */}
              {cardType === 'rss' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Feed Source
                      </label>
                      <select
                        value={config.mode || 'all'}
                        onChange={(e) =>
                          setConfig((p) => ({ ...p, mode: e.target.value }))
                        }
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                      >
                        <option value="all">All Feeds</option>
                        <option value="saved">Saved Articles</option>
                        <option value="category">Single Category</option>
                        <option value="feed">Single Feed</option>
                      </select>
                    </div>

                    {config.mode === 'category' && (
                      <div>
                        <label className="block text-xs font-medium text-zinc-300">
                          Category
                        </label>
                        <select
                          value={config.categoryId || ''}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              categoryId: Number(e.target.value) || '',
                            }))
                          }
                          className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                        >
                          <option value="">Select category...</option>
                          {rssCats.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {config.mode === 'feed' && (
                      <div>
                        <label className="block text-xs font-medium text-zinc-300">
                          Feed
                        </label>
                        <select
                          value={config.feedId || ''}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              feedId: Number(e.target.value) || '',
                            }))
                          }
                          className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                        >
                          <option value="">Select feed...</option>
                          {rssFeeds.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Max Articles
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={config.maxItems ?? 6}
                        onChange={(e) =>
                          setConfig((p) => ({
                            ...p,
                            maxItems: Number(e.target.value) || 6,
                          }))
                        }
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                      />
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                        <input
                          type="checkbox"
                          checked={config.showImages !== false}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              showImages: e.target.checked,
                            }))
                          }
                          className="h-3.5 w-3.5 accent-zinc-200"
                        />
                        Show thumbnails
                      </label>
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                        <input
                          type="checkbox"
                          checked={config.showSummary !== false}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              showSummary: e.target.checked,
                            }))
                          }
                          className="h-3.5 w-3.5 accent-zinc-200"
                        />
                        Show summaries
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* Card Grid Size & Position */}
              <div className="space-y-4 border-t border-zinc-800 pt-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-zinc-300">
                      Grid Size (Width × Height on 12-column grid)
                    </label>
                    <span className="font-mono text-[11px] text-zinc-400">
                      {clampColSpan(colSpan, 4, effectiveCols)}×{clampRowSpan(rowSpan)}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {SIZE_PRESETS.filter((p) => p.w <= effectiveCols).map((preset) => {
                      const active =
                        Number(colSpan) === preset.w &&
                        Number(rowSpan) === preset.h;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setColSpan(preset.w);
                            setRowSpan(preset.h);
                          }}
                          className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-xs transition ${
                            active
                              ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-400">
                      Width (1–{effectiveCols} cols)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={effectiveCols}
                      value={colSpan}
                      onChange={(e) =>
                        setColSpan(clampColSpan(e.target.value, 1, effectiveCols))
                      }
                      className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-100"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-zinc-400">
                      Height (1–{MAX_ROW_SPAN} rows)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={MAX_ROW_SPAN}
                      value={rowSpan}
                      onChange={(e) =>
                        setRowSpan(clampRowSpan(e.target.value, 1))
                      }
                      className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-100"
                    />
                  </div>

                  {(mode === 'edit' && gridX !== null && gridY !== null) && (
                    <>
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-400">
                          Column (1–{Math.max(1, effectiveCols - clampColSpan(colSpan, 1, effectiveCols) + 1)})
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, effectiveCols - clampColSpan(colSpan, 1, effectiveCols) + 1)}
                          value={clampGridX(gridX, colSpan, effectiveCols) + 1}
                          onChange={(e) =>
                            setGridX(
                              clampGridX(Number(e.target.value) - 1, colSpan, effectiveCols)
                            )
                          }
                          className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-100"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-zinc-400">
                          Row (1+)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={clampGridY(gridY) + 1}
                          onChange={(e) =>
                            setGridY(clampGridY(Number(e.target.value) - 1))
                          }
                          className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-100"
                        />
                      </div>
                    </>
                  )}
                </div>

                {mode === 'add' &&
                  (() => {
                    const nextW = clampColSpan(colSpan, 4, effectiveCols);
                    const nextH = clampRowSpan(rowSpan, 2);
                    const existing = data?.cards || [];
                    const clickedFits =
                      initialSlot?.grid_x !== undefined &&
                      initialSlot?.grid_y !== undefined &&
                      canPlaceRect(
                        existing,
                        {
                          x: initialSlot.grid_x,
                          y: initialSlot.grid_y,
                          w: nextW,
                          h: nextH,
                        },
                        null,
                        effectiveCols
                      );
                    const target = findFirstFreeSlot(
                      existing,
                      nextW,
                      nextH,
                      gridColumns || GRID_COLUMNS,
                      clickedFits ? initialSlot.grid_x : null,
                      clickedFits ? initialSlot.grid_y : null
                    );
                    return (
                      <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/60 px-3 py-2 font-mono text-[11px] text-zinc-400">
                        {clickedFits
                          ? `Placing at selected cell: Col ${target.x + 1}, Row ${target.y + 1}`
                          : `Will place in first empty space: Col ${target.x + 1}, Row ${target.y + 1}`}
                      </div>
                    );
                  })()}
              </div>

              {/* Card Chrome / Appearance */}
              <div className="space-y-3 border-t border-zinc-800 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300">
                      Card Appearance
                    </label>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      Hide the header bar, border outline, or background for a clean frameless look.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const isFrameless =
                        Boolean(config.hideHeader) &&
                        Boolean(config.hideBorder) &&
                        Boolean(config.transparentBg);
                      setConfig((p) => ({
                        ...p,
                        hideHeader: !isFrameless,
                        hideBorder: !isFrameless,
                        transparentBg: !isFrameless,
                      }));
                    }}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      config.hideHeader &&
                      config.hideBorder &&
                      config.transparentBg
                        ? 'border-sky-500/60 bg-sky-950/40 text-sky-200'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    {config.hideHeader &&
                    config.hideBorder &&
                    config.transparentBg
                      ? 'Frameless Active'
                      : 'Set Frameless'}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3 py-2 text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={Boolean(config.hideHeader)}
                      onChange={(e) =>
                        setConfig((p) => ({
                          ...p,
                          hideHeader: e.target.checked,
                        }))
                      }
                      className="h-3.5 w-3.5 accent-zinc-200"
                    />
                    Hide header &amp; title bar
                  </label>

                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3 py-2 text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={Boolean(config.hideBorder)}
                      onChange={(e) =>
                        setConfig((p) => ({
                          ...p,
                          hideBorder: e.target.checked,
                        }))
                      }
                      className="h-3.5 w-3.5 accent-zinc-200"
                    />
                    Hide outline / border
                  </label>

                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3 py-2 text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={Boolean(config.transparentBg)}
                      onChange={(e) =>
                        setConfig((p) => ({
                          ...p,
                          transparentBg: e.target.checked,
                        }))
                      }
                      className="h-3.5 w-3.5 accent-zinc-200"
                    />
                    Transparent background
                  </label>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-zinc-800 px-6 py-4">
              {mode === 'add' ? (
                <button
                  type="button"
                  onClick={() => setStep('pick')}
                  className="cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  ← Back
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="cursor-pointer rounded-xl bg-zinc-100 px-5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-60"
                >
                  {saving
                    ? 'Saving...'
                    : mode === 'edit'
                      ? 'Save Changes'
                      : 'Add to Dashboard'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
    </PortalOverlay>
  );
}
