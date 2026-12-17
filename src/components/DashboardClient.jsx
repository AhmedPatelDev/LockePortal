'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import WorkspaceShell from '@/components/WorkspaceShell';
import { DashboardCardBody } from '@/components/dashboard/DashboardCards';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CloseIcon,
  PencilIcon,
  PlusIcon,
  RefreshIcon,
  SlidersIcon,
} from '@/components/dashboard/DashboardIcons';
import WidgetModal from '@/components/dashboard/WidgetModal';
import {
  CARD_TYPE_META,
  COL_SPAN_CLASSES,
  COL_SPAN_STEPS,
  ROW_SPAN_CLASSES,
  clampColSpan,
  clampRowSpan,
} from '@/lib/dashboard';

function stepColSpan(current, delta) {
  if (delta > 0) {
    const next = COL_SPAN_STEPS.find((s) => s > current);
    return next || 12;
  }
  const prev = [...COL_SPAN_STEPS].reverse().find((s) => s < current);
  return prev || 2;
}

export default function DashboardClient({
  session,
  initialData,
  initialPreferences = {},
  systemSettings = {},
}) {
  const [data, setData] = useState(initialData);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [dragId, setDragId] = useState(null);
  const [modalState, setModalState] = useState(null); // null | { mode: 'add' } | { mode: 'edit', card }
  const [undoCard, setUndoCard] = useState(null);
  const [rssRefreshing, setRssRefreshing] = useState(false);

  // Interactive pointer drag-resize state: { cardId, startX, startY, origCol, origRow, liveCol, liveRow, colWidth, rowHeight }
  const [resizeState, setResizeState] = useState(null);
  const resizeRef = useRef(null);
  const gridRef = useRef(null);
  const undoTimerRef = useRef(null);

  const fetchData = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/dashboard/data', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch {
      // Ignore transient error
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      if (
        document.visibilityState !== 'hidden' &&
        !modalState &&
        !resizeRef.current &&
        !dragId
      ) {
        fetchData();
      }
    }, 15_000);
    return () => clearInterval(timer);
  }, [fetchData, modalState, dragId]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  async function patchCard(cardId, patch) {
    setData((prev) => ({
      ...prev,
      cards: (prev.cards || []).map((c) =>
        c.id === cardId ? { ...c, ...patch } : c
      ),
    }));

    const res = await fetch(`/api/dashboard/cards/${cardId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });

    if (res.ok) {
      const json = await res.json().catch(() => ({}));
      if (json.card) {
        setData((prev) => ({
          ...prev,
          cards: (prev.cards || []).map((c) =>
            c.id === cardId ? json.card : c
          ),
        }));
      }
    }
    return res;
  }

  async function handleSaveModal(payload) {
    if (modalState?.mode === 'edit' && payload.id) {
      const res = await fetch(`/api/dashboard/cards/${payload.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: payload.title,
          config: payload.config,
          col_span: payload.col_span,
          row_span: payload.row_span,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Failed to update card.');
    } else {
      const res = await fetch('/api/dashboard/cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Failed to create card.');
    }
    setModalState(null);
    await fetchData();
  }

  async function handleDeleteCard(card) {
    setData((prev) => ({
      ...prev,
      cards: (prev.cards || []).filter((c) => c.id !== card.id),
    }));
    setUndoCard(card);
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => setUndoCard(null), 6000);

    try {
      await fetch(`/api/dashboard/cards/${card.id}`, { method: 'DELETE' });
    } catch {
      await fetchData();
    }
  }

  async function handleUndoDelete() {
    if (!undoCard) return;
    const restored = undoCard;
    setUndoCard(null);
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);

    await fetch('/api/dashboard/cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        card_type: restored.card_type,
        title: restored.title,
        config: restored.config,
        col_span: restored.col_span,
        row_span: restored.row_span,
        collapsed: restored.collapsed,
      }),
    });
    await fetchData();
  }

  async function persistOrder(nextCards) {
    setData((prev) => ({ ...prev, cards: nextCards }));
    try {
      await fetch('/api/dashboard/cards/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: nextCards.map((c) => c.id) }),
      });
    } catch {
      // Ignore
    }
  }

  function moveCard(index, delta) {
    const list = [...(data.cards || [])];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const [item] = list.splice(index, 1);
    list.splice(target, 0, item);
    persistOrder(list);
  }

  function handleDrop(targetId) {
    if (!dragId || dragId === targetId) return;
    const list = [...(data.cards || [])];
    const fromIdx = list.findIndex((c) => c.id === dragId);
    const toIdx = list.findIndex((c) => c.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    setDragId(null);
    persistOrder(list);
  }

  // Interactive pointer drag-resize handle
  function beginResize(e, card) {
    e.preventDefault();
    e.stopPropagation();

    const gridWidth = gridRef.current?.clientWidth || 1200;
    const colWidth = Math.max(60, gridWidth / 12);
    const rowHeight = 160;

    const initial = {
      cardId: card.id,
      startX: e.clientX,
      startY: e.clientY,
      origCol: card.col_span,
      origRow: card.row_span,
      liveCol: card.col_span,
      liveRow: card.row_span,
      colWidth,
      rowHeight,
    };

    resizeRef.current = initial;
    setResizeState(initial);

    function onPointerMove(moveEvent) {
      const curr = resizeRef.current;
      if (!curr) return;
      const dx = moveEvent.clientX - curr.startX;
      const dy = moveEvent.clientY - curr.startY;
      const nextCol = clampColSpan(
        curr.origCol + Math.round(dx / curr.colWidth),
        curr.origCol
      );
      const nextRow = clampRowSpan(
        curr.origRow + Math.round(dy / curr.rowHeight),
        curr.origRow
      );
      if (nextCol !== curr.liveCol || nextRow !== curr.liveRow) {
        const updated = { ...curr, liveCol: nextCol, liveRow: nextRow };
        resizeRef.current = updated;
        setResizeState(updated);
      }
    }

    async function onPointerUp() {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      const curr = resizeRef.current;
      resizeRef.current = null;
      setResizeState(null);
      if (curr && (curr.liveCol !== curr.origCol || curr.liveRow !== curr.origRow)) {
        await patchCard(curr.cardId, {
          col_span: curr.liveCol,
          row_span: curr.liveRow,
          ...(curr.liveRow !== curr.origRow ? { collapsed: false } : {}),
        });
      }
    }

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }

  async function handleToggleRssSave(article) {
    try {
      const res = await fetch('/api/rss/saved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dedupe_key: article.dedupe_key,
          article_id: article.id,
          feed_id: article.feed_id,
          title: article.title,
          url: article.url,
          summary: article.summary,
          image_url: article.image_url,
          source_name: article.source_name,
          source_favicon: article.source_favicon,
          published_at: article.published_at,
        }),
      });
      if (res.ok) {
        await fetchData();
      }
    } catch {
      // Ignore
    }
  }

  async function handleRefreshRss(cfg) {
    setRssRefreshing(true);
    try {
      const payload = {};
      if (cfg?.mode === 'category' && cfg?.categoryId) {
        payload.categoryId = Number(cfg.categoryId);
      } else if (cfg?.mode === 'feed' && cfg?.feedId) {
        payload.feedId = Number(cfg.feedId);
      }
      await fetch('/api/rss/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      await fetchData();
    } catch {
      // Ignore
    } finally {
      setRssRefreshing(false);
    }
  }

  const cards = data?.cards || [];
  const apps = data?.apps || [];
  const bookmarks = data?.bookmarks || [];
  const rssArticles = data?.rss?.articles || [];
  const availableIntegrations = data?.availableIntegrations || [];

  const filteredCards = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return cards;
    return cards.filter((card) => {
      if ((card.title || '').toLowerCase().includes(needle)) return true;
      if ((card.card_type || '').toLowerCase().includes(needle)) return true;
      const metaLabel = CARD_TYPE_META[card.card_type]?.label || '';
      if (metaLabel.toLowerCase().includes(needle)) return true;

      if (card.card_type === 'integration') {
        const intg = availableIntegrations.find(
          (a) => Number(a.id) === Number(card.config?.integrationId)
        );
        if (
          intg &&
          (`${intg.title} ${intg.providerName}`.toLowerCase().includes(needle))
        ) {
          return true;
        }
      }
      if (card.card_type === 'custom_metrics') {
        const items = card.config?.items || [];
        if (
          items.some((i) =>
            `${i.label || ''} ${i.metricKey || ''}`.toLowerCase().includes(needle)
          )
        ) {
          return true;
        }
      }
      if (card.card_type === 'portal_app') {
        const app = apps.find((a) => Number(a.id) === Number(card.config?.appId));
        if (app && app.name.toLowerCase().includes(needle)) return true;
      }
      if (card.card_type === 'portal_group') {
        const cat = (card.config?.category || '').toLowerCase();
        if (cat.includes(needle)) return true;
        if (apps.some((a) => a.name.toLowerCase().includes(needle))) return true;
      }
      if (card.card_type === 'bookmarks') {
        if (bookmarks.some((b) => b.title.toLowerCase().includes(needle))) {
          return true;
        }
      }
      if (card.card_type === 'rss') {
        if (rssArticles.some((a) => a.title.toLowerCase().includes(needle))) {
          return true;
        }
      }
      return false;
    });
  }, [cards, query, availableIntegrations, apps, bookmarks, rssArticles]);

  return (
    <WorkspaceShell
      session={session}
      activeTab="dashboard"
      initialPreferences={initialPreferences}
      systemSettings={systemSettings}
      query={query}
      onQueryChange={setQuery}
      searchPlaceholder="Filter cards or press Enter to search {engine}..."
    >
      {(prefs) => {
        const uiScale = Number(prefs?.ui_scale) || 1;
        const openInNewTab = prefs?.open_in_new_tab !== false;

        return (
          <div
            data-ui-scale={uiScale}
            style={uiScale !== 1 ? { zoom: uiScale } : undefined}
          >
            {/* Top Dashboard Action Bar */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                <span>Dashboard · {filteredCards.length} cards</span>
                {customizing && (
                  <span className="rounded border border-amber-500/40 bg-amber-950/40 px-1.5 py-0.5 text-[10px] text-amber-300">
                    Customize Mode
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setModalState({ mode: 'add' })}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 transition hover:bg-zinc-200"
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  Add Widget
                </button>

                <button
                  type="button"
                  onClick={() => setCustomizing((prev) => !prev)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    customizing
                      ? 'border-zinc-500 bg-zinc-800 text-zinc-100'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100'
                  }`}
                >
                  <SlidersIcon className="h-3.5 w-3.5" />
                  {customizing ? 'Done' : 'Customize'}
                </button>

                <button
                  type="button"
                  onClick={fetchData}
                  disabled={refreshing}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-60"
                >
                  <RefreshIcon
                    className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                  />
                  {refreshing ? 'Refreshing...' : 'Refresh'}
                </button>

                <Link
                  href="/settings?tab=dashboard"
                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
                >
                  Integrations
                </Link>
              </div>
            </div>

            {undoCard && (
              <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/90 px-4 py-2.5 text-xs text-zinc-200">
                <span>
                  Removed <strong>{undoCard.title}</strong> from your dashboard.
                </span>
                <button
                  type="button"
                  onClick={handleUndoDelete}
                  className="cursor-pointer rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-zinc-200"
                >
                  Undo
                </button>
              </div>
            )}

            {filteredCards.length === 0 ? (
              <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-8 text-center">
                <p className="text-sm font-medium text-zinc-200">
                  {query.trim()
                    ? `No dashboard widgets match "${query.trim()}".`
                    : 'Your personal admin dashboard is empty.'}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Add Portal icons, grouped apps, Bookmarks, RSS streams, Service Integrations, or custom cross-metric cards.
                </p>
                {!query.trim() && (
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() => setModalState({ mode: 'add' })}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
                    >
                      <PlusIcon className="h-3.5 w-3.5" />
                      Add Your First Widget
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div
                ref={gridRef}
                className="grid grid-flow-row-dense grid-cols-1 gap-3 md:grid-cols-6 xl:grid-cols-12"
              >
                {filteredCards.map((card, idx) => {
                  const isResizingThis = resizeState?.cardId === card.id;
                  const effectiveCol = isResizingThis
                    ? resizeState.liveCol
                    : card.col_span;
                  const effectiveRow = card.collapsed
                    ? 1
                    : isResizingThis
                      ? resizeState.liveRow
                      : card.row_span;

                  const colClass =
                    COL_SPAN_CLASSES[effectiveCol] || COL_SPAN_CLASSES[4];
                  const rowClass = card.collapsed
                    ? 'row-span-1 self-start'
                    : ROW_SPAN_CLASSES[effectiveRow] || ROW_SPAN_CLASSES[1];

                  const minHeightStyle =
                    !card.collapsed && effectiveRow > 1
                      ? { minHeight: `${effectiveRow * 165}px` }
                      : undefined;

                  return (
                    <section
                      key={card.id}
                      draggable={customizing}
                      onDragStart={() => setDragId(card.id)}
                      onDragOver={(e) => {
                        if (customizing) e.preventDefault();
                      }}
                      onDrop={() => {
                        if (customizing) handleDrop(card.id);
                      }}
                      style={minHeightStyle}
                      className={`lp-panel group/card relative flex flex-col rounded-xl border bg-zinc-900/80 p-3 transition ${colClass} ${rowClass} ${
                        customizing
                          ? 'cursor-grab border-dashed border-zinc-600 hover:border-zinc-400'
                          : isResizingThis
                            ? 'border-sky-500/70 ring-1 ring-sky-500/40'
                            : 'border-zinc-800/80'
                      }`}
                    >
                      {/* Card Header */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <h2 className="truncate text-xs font-semibold text-zinc-100">
                            {card.title ||
                              CARD_TYPE_META[card.card_type]?.defaultTitle ||
                              'Widget'}
                          </h2>
                          {isResizingThis && (
                            <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                              {effectiveCol}×{effectiveRow}
                            </span>
                          )}
                        </div>

                        {/* Header Action Buttons */}
                        <div className="flex shrink-0 items-center gap-1">
                          {customizing && (
                            <div className="mr-1 hidden items-center gap-0.5 sm:flex">
                              <button
                                type="button"
                                onClick={() => moveCard(idx, -1)}
                                disabled={idx === 0}
                                title="Move left"
                                className="cursor-pointer rounded border border-zinc-800 bg-zinc-950 p-1 text-zinc-400 hover:text-zinc-100 disabled:opacity-30"
                              >
                                <ArrowLeftIcon className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveCard(idx, 1)}
                                disabled={idx === filteredCards.length - 1}
                                title="Move right"
                                className="cursor-pointer rounded border border-zinc-800 bg-zinc-950 p-1 text-zinc-400 hover:text-zinc-100 disabled:opacity-30"
                              >
                                <ArrowRightIcon className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  patchCard(card.id, {
                                    col_span: stepColSpan(card.col_span, -1),
                                  })
                                }
                                title="Narrower"
                                className="cursor-pointer rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 hover:text-zinc-100"
                              >
                                W−
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  patchCard(card.id, {
                                    col_span: stepColSpan(card.col_span, 1),
                                  })
                                }
                                title="Wider"
                                className="cursor-pointer rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 hover:text-zinc-100"
                              >
                                W+
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  patchCard(card.id, {
                                    row_span: Math.max(1, card.row_span - 1),
                                  })
                                }
                                title="Shorter"
                                className="cursor-pointer rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 hover:text-zinc-100"
                              >
                                H−
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  patchCard(card.id, {
                                    row_span: Math.min(4, card.row_span + 1),
                                    collapsed: false,
                                  })
                                }
                                title="Taller"
                                className="cursor-pointer rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 hover:text-zinc-100"
                              >
                                H+
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setModalState({ mode: 'edit', card })
                            }
                            title="Edit widget"
                            aria-label={`Edit ${card.title}`}
                            className="cursor-pointer rounded-md p-1 text-zinc-500 opacity-80 transition hover:bg-zinc-800 hover:text-zinc-100 sm:opacity-0 sm:group-hover/card:opacity-100"
                          >
                            <PencilIcon className="h-3 w-3" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              patchCard(card.id, {
                                collapsed: !card.collapsed,
                              })
                            }
                            title={
                              card.collapsed ? 'Open widget' : 'Minimize widget'
                            }
                            aria-label={
                              card.collapsed ? 'Open widget' : 'Minimize widget'
                            }
                            className="cursor-pointer rounded-md p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                          >
                            {card.collapsed ? (
                              <ChevronDownIcon className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronUpIcon className="h-3.5 w-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteCard(card)}
                            title="Remove widget from dashboard"
                            aria-label={`Remove ${card.title}`}
                            className="cursor-pointer rounded-md p-1 text-zinc-500 opacity-80 transition hover:bg-red-950/60 hover:text-red-300 sm:opacity-0 sm:group-hover/card:opacity-100"
                          >
                            <CloseIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Card Body */}
                      {!card.collapsed && (
                        <div className="mt-2.5 flex-1 overflow-y-auto">
                          <DashboardCardBody
                            card={card}
                            data={data}
                            openInNewTab={openInNewTab}
                            onToggleRssSave={handleToggleRssSave}
                            onRefreshRss={handleRefreshRss}
                            rssRefreshing={rssRefreshing}
                          />
                        </div>
                      )}

                      {/* Interactive Bottom-Right Resize Handle */}
                      {!card.collapsed && (
                        <div
                          role="separator"
                          aria-label="Drag to resize widget"
                          title="Drag to resize width & height"
                          onPointerDown={(e) => beginResize(e, card)}
                          className="absolute bottom-1 right-1 flex h-4 w-4 cursor-nwse-resize items-end justify-end rounded p-0.5 text-zinc-600 opacity-60 transition hover:text-zinc-300 group-hover/card:opacity-100"
                        >
                          <svg
                            viewBox="0 0 12 12"
                            className="h-2.5 w-2.5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                          >
                            <path d="M11 6L6 11M11 2L2 11" />
                          </svg>
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            )}

            {modalState && (
              <WidgetModal
                mode={modalState.mode}
                initialCard={modalState.card || null}
                data={data}
                onClose={() => setModalState(null)}
                onSave={handleSaveModal}
              />
            )}
          </div>
        );
      }}
    </WorkspaceShell>
  );
}
