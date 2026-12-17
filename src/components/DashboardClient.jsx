'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import WorkspaceShell from '@/components/WorkspaceShell';
import { DashboardCardBody } from '@/components/dashboard/DashboardCards';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  CloseIcon,
  GripIcon,
  PencilIcon,
  PlusIcon,
  RefreshIcon,
  SlidersIcon,
} from '@/components/dashboard/DashboardIcons';
import WidgetModal from '@/components/dashboard/WidgetModal';
import {
  CARD_TYPE_META,
  GRID_CELL_SIZE,
  GRID_CELL_STEP,
  GRID_COLUMNS,
  GRID_GAP,
  GRID_ROW_HEIGHT,
  canPlaceRect,
  clampColSpan,
  clampGridX,
  clampGridY,
  clampRowSpan,
  computeGridColumnsForWidth,
  computeGridPixelWidth,
  computeMobileLayout,
  getGridTotalRows,
} from '@/lib/dashboard';

export default function DashboardClient({
  session,
  initialData,
  onDataChange,
  managedHydration = false,
  initialPreferences = {},
  systemSettings = {},
}) {
  const [data, setData] = useState(initialData);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [modalState, setModalState] = useState(null);
  const [undoCard, setUndoCard] = useState(null);
  const [layoutError, setLayoutError] = useState('');
  const [rssRefreshing, setRssRefreshing] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);

  // Interactive 2D pointer drag-to-move and drag-to-resize states
  const [dragState, setDragState] = useState(null);
  const [resizeState, setResizeState] = useState(null);
  const dragRef = useRef(null);
  const resizeRef = useRef(null);
  const containerRef = useRef(null);
  const gridRef = useRef(null);
  const undoTimerRef = useRef(null);
  const visibleColsRef = useRef(GRID_COLUMNS);
  const renderColsRef = useRef(GRID_COLUMNS);
  const hydratedLiveRef = useRef(false);
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    setIsDesktop(mq.matches);
    const handler = (e) => setIsDesktop(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof window === 'undefined') return;
    const measure = () => {
      const nextWidth = Math.round(el.getBoundingClientRect().width || el.clientWidth || 0);
      if (nextWidth > 0) {
        setContainerWidth((prev) => (prev !== nextWidth ? nextWidth : prev));
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver((entries) => {
        const entry = entries[0];
        const w = Math.round(entry?.contentRect?.width || el.clientWidth || 0);
        if (w > 0) {
          setContainerWidth((prev) => (prev !== w ? w : prev));
        }
      });
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const fetchData = useCallback(async () => {
    setRefreshing(true);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12_000);
    try {
      const res = await fetch('/api/dashboard/data', {
        cache: 'no-store',
        signal: controller.signal,
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json && typeof json === 'object') {
        setData(json);
      } else {
        setData((prev) =>
          prev
            ? {
                ...prev,
                isHydratingLive: false,
                loadError:
                  json?.error || `Dashboard data request failed (HTTP ${res.status}).`,
              }
            : prev
        );
      }
    } catch (err) {
      const msg =
        err?.name === 'AbortError'
          ? 'Dashboard metrics request timed out.'
          : 'Network error loading live dashboard metrics.';
      setData((prev) =>
        prev ? { ...prev, isHydratingLive: false, loadError: msg } : prev
      );
    } finally {
      clearTimeout(timeoutId);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!initialData) return;
    setData((prev) => {
      if (!prev) return initialData;
      if (initialData === prev) return prev;
      if (
        (initialData.fetchedAt && initialData.fetchedAt !== prev.fetchedAt) ||
        (initialData.isHydratingLive === false && prev.isHydratingLive === true) ||
        (initialData.loadError && initialData.loadError !== prev.loadError)
      ) {
        return initialData;
      }
      return prev;
    });
  }, [initialData]);

  useEffect(() => {
    if (!managedHydration && data?.isHydratingLive && !hydratedLiveRef.current) {
      hydratedLiveRef.current = true;
      fetchData();
    }
  }, [managedHydration, data?.isHydratingLive, fetchData]);

  useEffect(() => {
    if (data) {
      onDataChange?.(data);
    }
  }, [data, onDataChange]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (
        document.visibilityState !== 'hidden' &&
        !modalState &&
        !dragRef.current &&
        !resizeRef.current
      ) {
        fetchData();
      }
    }, 15_000);
    return () => clearInterval(timer);
  }, [fetchData, modalState]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  async function patchCard(cardId, patch) {
    setLayoutError('');
    const prevCards = data?.cards || [];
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

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setData((prev) => ({ ...prev, cards: prevCards }));
      setLayoutError(json.error || 'Failed to update widget layout.');
      return res;
    }

    if (json.card) {
      setData((prev) => ({
        ...prev,
        cards: (prev.cards || []).map((c) =>
          c.id === cardId ? json.card : c
        ),
      }));
    }
    return res;
  }

  async function handleSaveModal(payload) {
    setLayoutError('');
    if (modalState?.mode === 'edit' && payload.id) {
      const res = await fetch(`/api/dashboard/cards/${payload.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: payload.title,
          config: payload.config,
          col_span: payload.col_span,
          row_span: payload.row_span,
          grid_x: payload.grid_x,
          grid_y: payload.grid_y,
          grid_columns: visibleColsRef.current,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Failed to update card.');
    } else {
      const res = await fetch('/api/dashboard/cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          grid_columns: visibleColsRef.current,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Failed to create card.');
      if (json.card) {
        setData((prev) => ({
          ...prev,
          cards: [...(prev.cards || []), json.card],
        }));
      }
    }
    setModalState(null);
    await fetchData();
  }

  async function handleDeleteCard(card) {
    setLayoutError('');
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
        grid_x: restored.grid_x,
        grid_y: restored.grid_y,
        grid_columns: Math.max(
          visibleColsRef.current,
          (Number(restored.grid_x) || 0) + (Number(restored.col_span) || 1)
        ),
        collapsed: restored.collapsed,
      }),
    });
    await fetchData();
  }

  // Free 2D Drag-to-Move on fixed-cell desktop grid (equal cells at every margin)
  function beginDrag(e, card) {
    if (!isDesktop) return;
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setLayoutError('');

    const cellStepX = GRID_CELL_STEP;
    const cellStepY = GRID_CELL_STEP;
    const currentCards = data?.cards || [];
    const visibleColsNow = visibleColsRef.current || GRID_COLUMNS;
    const activeCols = Math.max(visibleColsNow, renderColsRef.current || GRID_COLUMNS);
    const dragColsLimit = card.col_span <= visibleColsNow ? Math.max(visibleColsNow, card.grid_x + card.col_span) : activeCols;

    const initial = {
      cardId: card.id,
      startX: e.clientX,
      startY: e.clientY,
      dxPx: 0,
      dyPx: 0,
      origX: card.grid_x,
      origY: card.grid_y,
      targetX: card.grid_x,
      targetY: card.grid_y,
      w: card.col_span,
      h: card.row_span,
      valid: true,
    };

    dragRef.current = initial;
    setDragState(initial);

    function onPointerMove(moveEvent) {
      const curr = dragRef.current;
      if (!curr) return;
      const dxPx = moveEvent.clientX - curr.startX;
      const dyPx = moveEvent.clientY - curr.startY;
      const nextX = clampGridX(
        curr.origX + Math.round(dxPx / cellStepX),
        curr.w,
        dragColsLimit
      );
      const nextY = clampGridY(curr.origY + Math.round(dyPx / cellStepY));
      const valid = canPlaceRect(
        currentCards,
        { x: nextX, y: nextY, w: curr.w, h: curr.h },
        curr.cardId,
        dragColsLimit
      );

      const updated = {
        ...curr,
        dxPx,
        dyPx,
        targetX: nextX,
        targetY: nextY,
        valid,
      };
      dragRef.current = updated;
      setDragState(updated);
    }

    async function onPointerUp() {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      const curr = dragRef.current;
      dragRef.current = null;
      setDragState(null);

      if (!curr) return;
      if (curr.targetX === curr.origX && curr.targetY === curr.origY) return;
      if (!curr.valid) {
        setLayoutError(
          'Cannot place widget there because it overlaps another widget.'
        );
        return;
      }

      await patchCard(curr.cardId, {
        grid_x: curr.targetX,
        grid_y: curr.targetY,
        grid_columns: Math.max(visibleColsNow, curr.targetX + curr.w),
      });
    }

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }

  // Free 2D Drag-to-Resize on fixed-cell desktop grid (equal 104x104px cells at every margin)
  function beginResize(e, card) {
    if (!isDesktop) return;
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setLayoutError('');

    const cellStepX = GRID_CELL_STEP;
    const cellStepY = GRID_CELL_STEP;
    const currentCards = data?.cards || [];
    const visibleColsNow = visibleColsRef.current || GRID_COLUMNS;
    const maxW = Math.max(
      card.col_span,
      visibleColsNow - card.grid_x
    );

    const initial = {
      cardId: card.id,
      startX: e.clientX,
      startY: e.clientY,
      origW: card.col_span,
      origH: card.row_span,
      liveW: card.col_span,
      liveH: card.row_span,
      x: card.grid_x,
      y: card.grid_y,
      valid: true,
    };

    resizeRef.current = initial;
    setResizeState(initial);

    function onPointerMove(moveEvent) {
      const curr = resizeRef.current;
      if (!curr) return;
      const dxPx = moveEvent.clientX - curr.startX;
      const dyPx = moveEvent.clientY - curr.startY;
      const liveW = Math.max(
        1,
        Math.min(maxW, curr.origW + Math.round(dxPx / cellStepX))
      );
      const liveH = clampRowSpan(
        curr.origH + Math.round(dyPx / cellStepY),
        curr.origH
      );
      const valid = canPlaceRect(
        currentCards,
        { x: curr.x, y: curr.y, w: liveW, h: liveH },
        curr.cardId,
        Math.max(visibleColsNow, curr.x + liveW)
      );

      if (
        liveW !== curr.liveW ||
        liveH !== curr.liveH ||
        valid !== curr.valid
      ) {
        const updated = { ...curr, liveW, liveH, valid };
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

      if (!curr) return;
      if (curr.liveW === curr.origW && curr.liveH === curr.origH) return;
      if (!curr.valid) {
        setLayoutError(
          'Cannot resize widget to that size because it overlaps a neighboring widget.'
        );
        return;
      }

      await patchCard(curr.cardId, {
        col_span: curr.liveW,
        row_span: curr.liveH,
        grid_columns: Math.max(visibleColsNow, curr.x + curr.liveW),
        collapsed: false,
      });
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
          `${intg.title} ${intg.providerName}`.toLowerCase().includes(needle)
        ) {
          return true;
        }
      }
      if (card.card_type === 'custom_metrics') {
        const items = card.config?.items || [];
        if (
          items.some((i) =>
            `${i.label || ''} ${i.metricKey || ''}`
              .toLowerCase()
              .includes(needle)
          )
        ) {
          return true;
        }
      }
      if (card.card_type === 'portal_app') {
        const app = apps.find(
          (a) => Number(a.id) === Number(card.config?.appId)
        );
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

  const totalRows = useMemo(
    () =>
      getGridTotalRows(
        cards,
        customizing || dragState || resizeState ? 4 : 1,
        customizing ? 6 : 4
      ),
    [cards, customizing, dragState, resizeState]
  );

  const mobileItems = useMemo(
    () => computeMobileLayout(filteredCards),
    [filteredCards]
  );

  const showDesktopGrid = isDesktop && !query.trim();
  const showBackdropCells =
    showDesktopGrid && (customizing || Boolean(dragState) || Boolean(resizeState));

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
        const openInNewTab = prefs?.open_in_new_tab !== false;
        const effectiveWidth =
          containerWidth > 0
            ? containerWidth
            : typeof window !== 'undefined'
              ? Math.max(480, window.innerWidth - 288)
              : 1380;
        const visibleCols = computeGridColumnsForWidth(effectiveWidth);
        visibleColsRef.current = visibleCols;
        const maxWidgetRight = cards.reduce(
          (m, c) => Math.max(m, (Number(c.grid_x) || 0) + (Number(c.col_span) || 1)),
          0
        );
        const renderCols = Math.max(visibleCols, maxWidgetRight);
        renderColsRef.current = renderCols;
        const gridPixelWidth = computeGridPixelWidth(renderCols);
        const backdropCells = [];
        if (showBackdropCells) {
          for (let y = 0; y < totalRows; y += 1) {
            for (let x = 0; x < renderCols; x += 1) {
              backdropCells.push({ x, y });
            }
          }
        }

        return (
          <div ref={containerRef} className="w-full">
            <div>
              {/* Top Dashboard Action Bar */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                  <span>Dashboard · {filteredCards.length} widgets</span>
                  {isDesktop && (
                    <span className="rounded border border-zinc-800/80 bg-zinc-900/70 px-1.5 py-0.5 text-[10px] normal-case tracking-normal text-zinc-400">
                      {visibleCols} cols · {GRID_CELL_SIZE}×{GRID_CELL_SIZE}px cells
                    </span>
                  )}
                  {isDesktop && renderCols > visibleCols && (
                    <span className="rounded border border-amber-800/60 bg-amber-950/40 px-2 py-0.5 text-[10px] normal-case tracking-normal text-amber-300">
                      Widgets extend to col {maxWidgetRight} · scroll or narrow margin
                    </span>
                  )}
                  {!isDesktop && (
                    <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] normal-case tracking-normal text-zinc-400">
                      Mobile layout · Desktop grid positions preserved
                    </span>
                  )}
                  {customizing && isDesktop && (
                    <span className="rounded border border-sky-500/40 bg-sky-950/40 px-2 py-0.5 text-[10px] normal-case tracking-normal text-sky-300">
                      Edit Grid: Drag headers to move · Drag corners to resize · Click empty cells to place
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

                {isDesktop && (
                  <button
                    type="button"
                    onClick={() => setCustomizing((prev) => !prev)}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      customizing
                        ? 'border-sky-500/60 bg-sky-950/50 text-sky-200'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100'
                    }`}
                  >
                    <SlidersIcon className="h-3.5 w-3.5" />
                    {customizing ? 'Done Editing' : 'Edit Grid'}
                  </button>
                )}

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

            {layoutError && (
              <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-red-900/70 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
                <span>{layoutError}</span>
                <button
                  type="button"
                  onClick={() => setLayoutError('')}
                  className="cursor-pointer rounded border border-red-800/70 px-2 py-0.5 text-[11px] text-red-200 hover:bg-red-900/40"
                >
                  Dismiss
                </button>
              </div>
            )}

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

            {filteredCards.length === 0 && !customizing ? (
              <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-8 text-center">
                <p className="text-sm font-medium text-zinc-200">
                  {query.trim()
                    ? `No dashboard widgets match "${query.trim()}".`
                    : 'Your personal admin dashboard is empty.'}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Place widgets freely on the equal-cell grid ({visibleCols} columns fit inside your current margin) with sizes like 1×1, 1×2, 2×4, or 2×5.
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
            ) : showDesktopGrid ? (
              /* DESKTOP: Equal Fixed-Unit 2D Coordinate Grid (Cell size never changes with side margin) */
              <div className={renderCols > visibleCols ? 'overflow-x-auto lp-scroll pb-2' : ''}>
                <div
                  ref={gridRef}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(${renderCols}, ${GRID_CELL_SIZE}px)`,
                    gridTemplateRows: `repeat(${totalRows}, ${GRID_CELL_SIZE}px)`,
                    gridAutoRows: `${GRID_CELL_SIZE}px`,
                    gap: `${GRID_GAP}px`,
                    width: `${gridPixelWidth}px`,
                    marginInline: 'auto',
                  }}
                  className="relative select-none"
                >
                  {/* Optional Grid Cell Guides + Click-to-Place Empty Slot */}
                  {showBackdropCells &&
                    backdropCells.map((cell) => {
                      const occupied = !canPlaceRect(
                        cards,
                        { x: cell.x, y: cell.y, w: 1, h: 1 },
                        dragState?.cardId ?? resizeState?.cardId ?? null,
                        renderCols
                      );
                      return (
                        <div
                          key={`cell-${cell.x}-${cell.y}`}
                          style={{
                            gridColumn: `${cell.x + 1} / span 1`,
                            gridRow: `${cell.y + 1} / span 1`,
                          }}
                          onClick={() => {
                            if (!occupied && customizing && !dragState && !resizeState) {
                              setModalState({
                                mode: 'add',
                                initialSlot: { grid_x: cell.x, grid_y: cell.y },
                              });
                            }
                          }}
                          title={
                            !occupied && customizing
                              ? `Click to add widget at Col ${cell.x + 1}, Row ${cell.y + 1}`
                              : undefined
                          }
                          className={`z-0 flex items-center justify-center rounded-xl border border-dashed transition ${
                            occupied
                              ? 'pointer-events-none border-zinc-800/30 bg-transparent'
                              : customizing
                                ? 'cursor-pointer border-zinc-800/80 bg-zinc-950/35 text-zinc-700 hover:border-sky-500/50 hover:bg-sky-950/20 hover:text-sky-400'
                                : 'pointer-events-none border-zinc-800/50 bg-zinc-950/20'
                          }`}
                        >
                          {!occupied && customizing && (
                            <PlusIcon className="h-3.5 w-3.5 opacity-40" />
                          )}
                        </div>
                      );
                    })}

                {/* Live Drop Ghost during Drag */}
                {dragState && (
                  <div
                    style={{
                      gridColumn: `${dragState.targetX + 1} / span ${dragState.w}`,
                      gridRow: `${dragState.targetY + 1} / span ${dragState.h}`,
                    }}
                    className={`pointer-events-none z-20 flex items-center justify-center rounded-xl border-2 border-dashed font-mono text-xs font-semibold ${
                      dragState.valid
                        ? 'border-emerald-400/80 bg-emerald-500/10 text-emerald-200'
                        : 'border-red-400/80 bg-red-500/15 text-red-200'
                    }`}
                  >
                    {dragState.valid
                      ? `${dragState.w}×${dragState.h} @ (${dragState.targetX + 1},${dragState.targetY + 1})`
                      : 'Space occupied'}
                  </div>
                )}

                {/* Live Resize Ghost during Corner Resize */}
                {resizeState && (
                  <div
                    style={{
                      gridColumn: `${resizeState.x + 1} / span ${resizeState.liveW}`,
                      gridRow: `${resizeState.y + 1} / span ${resizeState.liveH}`,
                    }}
                    className={`pointer-events-none z-30 flex items-end justify-end rounded-xl border-2 border-dashed p-2 font-mono text-xs font-semibold ${
                      resizeState.valid
                        ? 'border-sky-400/85 bg-sky-500/10 text-sky-200'
                        : 'border-red-400/85 bg-red-500/15 text-red-200'
                    }`}
                  >
                    {resizeState.liveW}×{resizeState.liveH}
                    {!resizeState.valid ? ' · Blocked' : ''}
                  </div>
                )}

                {/* Explicit 2D Positioned Widget Cards */}
                {cards.map((card) => {
                  const isDraggingThis = dragState?.cardId === card.id;
                  const isResizingThis = resizeState?.cardId === card.id;
                  const isNarrow = card.col_span <= 1;
                  const effectiveRows = card.collapsed ? 1 : card.row_span;
                  const hideHeader = Boolean(card.config?.hideHeader) && !card.collapsed;
                  const hideBorder = Boolean(card.config?.hideBorder);
                  const transparentBg = Boolean(card.config?.transparentBg);
                  const isFrameless = hideHeader && hideBorder && transparentBg;

                  return (
                    <section
                      key={card.id}
                      onPointerDown={(e) => {
                        if (!customizing || !hideHeader) return;
                        if (e.target.closest('button, a, input, select')) return;
                        beginDrag(e, card);
                      }}
                      style={{
                        gridColumn: `${card.grid_x + 1} / span ${card.col_span}`,
                        gridRow: `${card.grid_y + 1} / span ${effectiveRows}`,
                        transform: isDraggingThis
                          ? `translate3d(${dragState.dxPx}px, ${dragState.dyPx}px, 0)`
                          : undefined,
                      }}
                      className={`${
                        !hideBorder && !transparentBg ? 'lp-panel ' : ''
                      }group/card relative min-w-0 min-h-0 flex flex-col overflow-hidden rounded-xl border transition-colors ${
                        card.collapsed ? 'self-start' : 'h-full'
                      } ${isFrameless && !customizing ? 'p-1' : isNarrow ? 'p-2' : 'p-3'} ${
                        transparentBg && !customizing && !isDraggingThis
                          ? 'lp-transparent bg-transparent'
                          : 'bg-zinc-900/85'
                      } ${
                        hideBorder && !customizing && !isDraggingThis && !isResizingThis
                          ? 'z-10 lp-borderless border-transparent'
                          : isDraggingThis
                            ? 'z-40 scale-[1.01] border-sky-400/80 shadow-2xl shadow-black/70'
                            : isResizingThis
                              ? 'z-10 border-sky-500/60 opacity-75'
                              : customizing
                                ? 'z-10 border-dashed border-zinc-700/90 hover:border-zinc-500'
                                : 'z-10 border-zinc-800/80'
                      } ${customizing && hideHeader ? 'cursor-grab active:cursor-grabbing' : ''}`}
                    >
                      {hideHeader ? (
                        /* Floating hover / customizing action pill when header bar is hidden */
                        <div
                          className={`absolute right-1.5 top-1.5 z-30 flex items-center gap-0.5 rounded-lg border border-zinc-800/90 bg-zinc-950/90 px-1 py-0.5 shadow-lg backdrop-blur-xs transition ${
                            customizing
                              ? 'opacity-100'
                              : 'opacity-0 group-hover/card:opacity-100'
                          }`}
                        >
                          <button
                            type="button"
                            onPointerDown={(e) => beginDrag(e, card)}
                            title="Drag to move widget anywhere on grid"
                            aria-label={`Move ${card.title}`}
                            className="cursor-grab rounded p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 active:cursor-grabbing"
                          >
                            <GripIcon className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setModalState({ mode: 'edit', card })
                            }
                            title="Edit widget"
                            aria-label={`Edit ${card.title}`}
                            className="cursor-pointer rounded p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                          >
                            <PencilIcon className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchCard(card.id, { collapsed: true })
                            }
                            title="Minimize widget"
                            aria-label={`Minimize ${card.title}`}
                            className="cursor-pointer rounded p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                          >
                            <ChevronUpIcon className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCard(card)}
                            title="Remove widget from dashboard"
                            aria-label={`Remove ${card.title}`}
                            className="cursor-pointer rounded p-1 text-zinc-400 transition hover:bg-red-950/60 hover:text-red-300"
                          >
                            <CloseIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        /* Card Header (Drag handle area) */
                        <div
                          onPointerDown={(e) => {
                            if (!customizing) return;
                            if (e.target.closest('button, a, input, select')) return;
                            beginDrag(e, card);
                          }}
                          className={`flex items-center justify-between gap-1.5 ${
                            customizing ? 'cursor-grab active:cursor-grabbing' : ''
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-1">
                            <button
                              type="button"
                              onPointerDown={(e) => beginDrag(e, card)}
                              title="Drag to move widget anywhere on grid"
                              aria-label={`Move ${card.title}`}
                              className={`shrink-0 cursor-grab rounded p-0.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200 active:cursor-grabbing ${
                                customizing
                                  ? 'opacity-100'
                                  : 'opacity-0 group-hover/card:opacity-100'
                              }`}
                            >
                              <GripIcon className="h-3 w-3" />
                            </button>

                            <h2
                              className={`truncate font-semibold text-zinc-100 ${
                                isNarrow ? 'text-[11px]' : 'text-xs'
                              }`}
                            >
                              {card.title ||
                                CARD_TYPE_META[card.card_type]?.defaultTitle ||
                                'Widget'}
                            </h2>

                            {customizing && !isNarrow && (
                              <span className="shrink-0 rounded border border-zinc-800 bg-zinc-950 px-1 py-0.5 font-mono text-[9px] text-zinc-500">
                                {card.col_span}×{card.row_span}
                              </span>
                            )}
                          </div>

                          {/* Header Action Buttons */}
                          <div
                            className={`flex shrink-0 items-center gap-0.5 ${
                              isNarrow
                                ? 'absolute right-1.5 top-1.5 z-20 rounded-lg border border-zinc-800/90 bg-zinc-950/90 px-0.5 py-0.5 opacity-0 shadow-lg backdrop-blur-xs transition group-hover/card:opacity-100'
                                : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setModalState({ mode: 'edit', card })
                              }
                              title="Edit widget"
                              aria-label={`Edit ${card.title}`}
                              className={`cursor-pointer rounded-md p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 ${
                                customizing || isNarrow
                                  ? 'opacity-100'
                                  : 'opacity-0 group-hover/card:opacity-100'
                              }`}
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
                              className={`cursor-pointer rounded-md p-1 text-zinc-400 transition hover:bg-red-950/60 hover:text-red-300 ${
                                customizing || isNarrow
                                  ? 'opacity-100'
                                  : 'opacity-0 group-hover/card:opacity-100'
                              }`}
                            >
                              <CloseIcon className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Strictly Bounded Card Body (Fills 100% available space, uses sleek scrollbar only if needed) */}
                      {!card.collapsed && (
                        <div
                          className={`${
                            hideHeader ? 'mt-0' : 'mt-1.5'
                          } min-h-0 flex-1 select-text overflow-y-auto lp-scroll`}
                        >
                          <DashboardCardBody
                            card={card}
                            data={data}
                            isHydrating={Boolean(data?.isHydratingLive)}
                            onRetry={fetchData}
                            openInNewTab={openInNewTab}
                            onToggleRssSave={handleToggleRssSave}
                            onRefreshRss={handleRefreshRss}
                            rssRefreshing={rssRefreshing}
                          />
                        </div>
                      )}

                      {/* Corner Drag-to-Resize Handle */}
                      {!card.collapsed && (
                        <div
                          role="separator"
                          aria-label="Drag to resize widget"
                          title={`Drag to resize (${card.col_span}×${card.row_span})`}
                          onPointerDown={(e) => beginResize(e, card)}
                          className={`absolute bottom-1 right-1 z-20 flex h-4 w-4 cursor-nwse-resize items-end justify-end rounded p-0.5 text-zinc-500 transition hover:text-zinc-200 ${
                            customizing
                              ? 'opacity-100'
                              : 'opacity-0 group-hover/card:opacity-100'
                          }`}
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
              </div>
            ) : (
              /* MOBILE / TABLET / SEARCH FILTERED VIEW: Smart non-destructive 2-col responsive conversion */
              <div className="grid grid-cols-2 gap-3">
                {mobileItems.map(({ card, spanClass, maxBodyHeightClass }) => {
                  const hideHeader =
                    Boolean(card.config?.hideHeader) && !card.collapsed;
                  const hideBorder = Boolean(card.config?.hideBorder);
                  const transparentBg = Boolean(card.config?.transparentBg);
                  const isFrameless = hideHeader && hideBorder && transparentBg;

                  return (
                    <section
                      key={card.id}
                      className={`${
                        !hideBorder && !transparentBg ? 'lp-panel ' : ''
                      }group/card relative flex flex-col rounded-xl border ${
                        isFrameless ? 'p-1.5' : 'p-3'
                      } ${
                        transparentBg ? 'lp-transparent bg-transparent' : 'bg-zinc-900/85'
                      } ${
                        hideBorder
                          ? 'lp-borderless border-transparent'
                          : 'border-zinc-800/80'
                      } ${spanClass}`}
                    >
                      {hideHeader ? (
                        <div className="absolute right-1.5 top-1.5 z-20 flex items-center gap-0.5 rounded-lg border border-zinc-800/90 bg-zinc-950/90 px-1 py-0.5 opacity-80 backdrop-blur-xs transition group-hover/card:opacity-100">
                          <button
                            type="button"
                            onClick={() => setModalState({ mode: 'edit', card })}
                            title="Edit widget"
                            className="cursor-pointer rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                          >
                            <PencilIcon className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchCard(card.id, { collapsed: true })
                            }
                            title="Minimize"
                            className="cursor-pointer rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                          >
                            <ChevronUpIcon className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCard(card)}
                            title="Remove widget"
                            className="cursor-pointer rounded p-1 text-zinc-400 hover:bg-red-950/60 hover:text-red-300"
                          >
                            <CloseIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="truncate text-xs font-semibold text-zinc-100">
                            {card.title ||
                              CARD_TYPE_META[card.card_type]?.defaultTitle ||
                              'Widget'}
                          </h2>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => setModalState({ mode: 'edit', card })}
                              title="Edit widget"
                              className="cursor-pointer rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                            >
                              <PencilIcon className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                patchCard(card.id, { collapsed: !card.collapsed })
                              }
                              title={card.collapsed ? 'Open' : 'Minimize'}
                              className="cursor-pointer rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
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
                              title="Remove widget"
                              className="cursor-pointer rounded-md p-1 text-zinc-400 hover:bg-red-950/60 hover:text-red-300"
                            >
                              <CloseIcon className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}

                      {!card.collapsed && (
                        <div
                          className={`${
                            hideHeader ? 'mt-0' : 'mt-2.5'
                          } overflow-y-auto lp-scroll ${maxBodyHeightClass}`}
                        >
                          <DashboardCardBody
                            card={card}
                            data={data}
                            isHydrating={Boolean(data?.isHydratingLive)}
                            onRetry={fetchData}
                            openInNewTab={openInNewTab}
                            onToggleRssSave={handleToggleRssSave}
                            onRefreshRss={handleRefreshRss}
                            rssRefreshing={rssRefreshing}
                          />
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
                initialSlot={modalState.initialSlot || null}
                gridColumns={visibleCols}
                data={data}
                onClose={() => setModalState(null)}
                onSave={handleSaveModal}
              />
            )}
            </div>
          </div>
        );
      }}
    </WorkspaceShell>
  );
}
