'use client';

import { useEffect, useMemo, useState } from 'react';
import PortalOverlay from '@/components/PortalOverlay';
import WorkspaceShell from '@/components/WorkspaceShell';
import { buildSearchUrl } from '@/lib/search';

const RETENTION_OPTIONS = [7, 14, 30, 60, 90];

function isSafeHttpUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

function formatRelativeTime(isoString, nowMs = Date.now()) {
  if (!isoString) return '';
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  const diffMonth = Math.floor(diffDay / 30);
  if (diffMonth < 12) return `${diffMonth}mo ago`;
  return `${Math.floor(diffDay / 365)}y ago`;
}

function SourceAvatar({ favicon, name }) {
  const [failed, setFailed] = useState(false);
  const initial = (String(name || '?').trim()[0] || '?').toUpperCase();

  if (favicon && !failed) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={favicon}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-4 w-4 shrink-0 rounded-sm object-contain"
      />
    );
  }

  return (
    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-zinc-700 bg-zinc-800 font-mono text-[9px] font-semibold text-zinc-300">
      {initial}
    </span>
  );
}

function BookmarkIcon({ filled = false, className = 'h-3.5 w-3.5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function RefreshIcon({ spinning = false, className = 'h-3.5 w-3.5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`${className} ${spinning ? 'animate-spin' : ''}`}
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
      <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
      <path d="M16 16h5v5" />
    </svg>
  );
}

function ArticleCard({
  article,
  categoryName = '',
  isSaved = false,
  textScale = 1,
  uiScale = 1,
  nowMs,
  onToggleSave,
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const hasImage = Boolean(
    !imgFailed && article.image_url && isSafeHttpUrl(article.image_url)
  );
  const safeHref = isSafeHttpUrl(article.url) ? article.url : '#';
  const relTime = formatRelativeTime(
    article.published_at || article.saved_at,
    nowMs
  );

  return (
    <a
      href={safeHref}
      target="_blank"
      rel="noopener noreferrer"
      className="lp-card group flex flex-1 flex-col overflow-hidden rounded-2xl border border-zinc-800/80 bg-zinc-900/75 transition hover:border-zinc-700"
    >
      {hasImage && (
        <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-zinc-800/70 bg-zinc-950">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={article.image_url}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
          />
        </div>
      )}

      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <SourceAvatar
                favicon={article.source_favicon}
                name={article.source_name || article.feed_title}
              />
              <span
                style={{ fontSize: `${(0.72 * uiScale).toFixed(4)}rem` }}
                className="truncate font-medium text-zinc-400"
              >
                {article.source_name || article.feed_title || 'Feed'}
              </span>
              {relTime && (
                <span
                  style={{ fontSize: `${(0.6875 * uiScale).toFixed(4)}rem` }}
                  className="shrink-0 font-mono text-zinc-500"
                >
                  · {relTime}
                </span>
              )}
            </div>

            {categoryName && (
              <span className="shrink-0 rounded-md border border-zinc-800 bg-zinc-950/70 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                {categoryName}
              </span>
            )}
          </div>

          <h3
            style={{ fontSize: `${(0.95 * textScale).toFixed(4)}rem` }}
            className="line-clamp-2 font-semibold leading-snug text-zinc-100 transition group-hover:text-zinc-50"
          >
            {article.title}
          </h3>

          {article.summary && (
            <p
              style={{ fontSize: `${(0.8 * textScale).toFixed(4)}rem` }}
              className="line-clamp-3 leading-relaxed text-zinc-400"
            >
              {article.summary}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-zinc-800/60 pt-2.5">
          <span
            style={{ fontSize: `${(0.6875 * uiScale).toFixed(4)}rem` }}
            className="font-mono text-zinc-500"
          >
            Open article ↗
          </span>

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleSave(article);
            }}
            aria-pressed={isSaved}
            style={{ fontSize: `${(0.72 * uiScale).toFixed(4)}rem` }}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition ${
              isSaved
                ? 'border-amber-700/70 bg-amber-950/40 text-amber-300 hover:bg-amber-950/70'
                : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
            }`}
          >
            <BookmarkIcon filled={isSaved} className="h-3.5 w-3.5" />
            <span>{isSaved ? 'Saved' : 'Save'}</span>
          </button>
        </div>
      </div>
    </a>
  );
}

export default function RssFeedView({
  session,
  initialData = {},
  onDataChange,
  initialPreferences = {},
  systemSettings = {},
}) {
  const [categories, setCategories] = useState(initialData.categories || []);
  const [feeds, setFeeds] = useState(initialData.feeds || []);
  const [articles, setArticles] = useState(initialData.articles || []);
  const [savedArticles, setSavedArticles] = useState(
    initialData.savedArticles || []
  );
  const [savedKeys, setSavedKeys] = useState(
    () => new Set(initialData.savedKeys || [])
  );
  const [lastUpdatedAt, setLastUpdatedAt] = useState(
    initialData.lastUpdatedAt || null
  );
  const [retentionDays, setRetentionDays] = useState(
    initialData.retentionDays || initialPreferences?.rss_retention_days || 30
  );

  // Sub-tab selection: 'all', 'saved', or numeric category ID
  const [activeSubTab, setActiveSubTab] = useState('all');
  const [query, setQuery] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Refresh & status
  const [refreshing, setRefreshing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusError, setStatusError] = useState('');

  // Add Feed modal
  const [addFeedOpen, setAddFeedOpen] = useState(false);
  const [feedUrl, setFeedUrl] = useState('');
  const [feedTitle, setFeedTitle] = useState('');
  const [feedCategoryId, setFeedCategoryId] = useState('');
  const [savingFeed, setSavingFeed] = useState(false);
  const [feedError, setFeedError] = useState('');

  // Manage Categories modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [editingCatId, setEditingCatId] = useState(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [catBusy, setCatBusy] = useState(false);
  const [catError, setCatError] = useState('');

  // Manage Feeds modal
  const [feedsModalOpen, setFeedsModalOpen] = useState(false);
  const [showAllFeedsInModal, setShowAllFeedsInModal] = useState(true);
  const [editingFeedId, setEditingFeedId] = useState(null);
  const [editFeedTitle, setEditFeedTitle] = useState('');
  const [editFeedUrl, setEditFeedUrl] = useState('');
  const [editFeedCatId, setEditFeedCatId] = useState('');
  const [feedsModalBusy, setFeedsModalBusy] = useState(false);
  const [feedsModalError, setFeedsModalError] = useState('');
  const [savingRetention, setSavingRetention] = useState(false);

  // Periodically update relative timestamps every 60s
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    onDataChange?.({
      categories,
      feeds,
      articles,
      savedArticles,
      savedKeys: Array.from(savedKeys),
      lastUpdatedAt,
      retentionDays,
    });
  }, [
    categories,
    feeds,
    articles,
    savedArticles,
    savedKeys,
    lastUpdatedAt,
    retentionDays,
    onDataChange,
  ]);

  // Reset activeSubTab to 'all' if selected category is deleted
  useEffect(() => {
    if (typeof activeSubTab === 'number') {
      if (!categories.some((c) => c.id === activeSubTab)) {
        setActiveSubTab('all');
      }
    }
  }, [categories, activeSubTab]);

  const categoryNameById = useMemo(() => {
    const map = new Map();
    for (const c of categories) map.set(c.id, c.name);
    return map;
  }, [categories]);

  const visibleArticles = useMemo(() => {
    const sourceList =
      activeSubTab === 'saved'
        ? savedArticles
        : typeof activeSubTab === 'number'
          ? articles.filter((a) => a.category_id === activeSubTab)
          : articles;

    const needle = query.trim().toLowerCase();
    if (!needle) return sourceList;

    return sourceList.filter((a) => {
      return (
        (a.title || '').toLowerCase().includes(needle) ||
        (a.summary || '').toLowerCase().includes(needle) ||
        (a.source_name || a.feed_title || '').toLowerCase().includes(needle)
      );
    });
  }, [activeSubTab, articles, savedArticles, query]);

  const feedsInModal = useMemo(() => {
    if (showAllFeedsInModal || typeof activeSubTab !== 'number') return feeds;
    return feeds.filter((f) => f.category_id === activeSubTab);
  }, [feeds, showAllFeedsInModal, activeSubTab]);

  function applySnapshot(data) {
    if (!data || typeof data !== 'object') return;
    if (Array.isArray(data.categories)) setCategories(data.categories);
    if (Array.isArray(data.feeds)) setFeeds(data.feeds);
    if (Array.isArray(data.articles)) setArticles(data.articles);
    if (Array.isArray(data.savedArticles)) setSavedArticles(data.savedArticles);
    if (Array.isArray(data.savedKeys)) setSavedKeys(new Set(data.savedKeys));
    if ('lastUpdatedAt' in data) setLastUpdatedAt(data.lastUpdatedAt);
    if (typeof data.retentionDays === 'number') {
      setRetentionDays(data.retentionDays);
    }
  }

  function openAddFeedModal() {
    setFeedUrl('');
    setFeedTitle('');
    setFeedCategoryId(
      typeof activeSubTab === 'number' ? String(activeSubTab) : ''
    );
    setFeedError('');
    setAddFeedOpen(true);
  }

  async function handleRefresh() {
    setRefreshing(true);
    setStatusMessage('');
    setStatusError('');
    try {
      const categoryId =
        typeof activeSubTab === 'number' ? activeSubTab : null;
      const res = await fetch('/api/rss/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusError(data.error || 'Failed to refresh feeds.');
        return;
      }
      // Refresh returns filtered articles when categoryId is passed; load full snapshot if needed
      if (categoryId) {
        const fullRes = await fetch('/api/rss', { cache: 'no-store' });
        if (fullRes.ok) {
          applySnapshot(await fullRes.json());
        } else {
          applySnapshot(data);
        }
      } else {
        applySnapshot(data);
      }
      setNowMs(Date.now());
      if (data.failedCount > 0) {
        setStatusError(
          `Refreshed ${data.refreshedCount} feed(s), ${data.failedCount} failed (open Manage Feeds for details).`
        );
      } else if (data.refreshedCount > 0) {
        setStatusMessage(`Refreshed ${data.refreshedCount} feed(s).`);
      } else {
        setStatusMessage('No active feeds to refresh in this view.');
      }
    } catch {
      setStatusError('Network error refreshing feeds.');
    } finally {
      setRefreshing(false);
    }
  }

  async function handleToggleSave(article) {
    const key = article.dedupe_key || article.url;
    const wasSaved = savedKeys.has(key);

    // Optimistic state update
    setSavedKeys((prev) => {
      const next = new Set(prev);
      if (wasSaved) next.delete(key);
      else next.add(key);
      return next;
    });

    try {
      const res = await fetch('/api/rss/saved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dedupeKey: key,
          articleId: article.article_id ?? article.id,
          feedId: article.feed_id,
          title: article.title,
          url: article.url,
          summary: article.summary,
          imageUrl: article.image_url,
          sourceName: article.source_name || article.feed_title,
          sourceFavicon: article.source_favicon,
          publishedAt: article.published_at,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.savedArticles)) {
        setSavedArticles(data.savedArticles);
        setSavedKeys(new Set(data.savedKeys || []));
      }
    } catch {
      // Revert optimistic update on network error
      setSavedKeys((prev) => {
        const next = new Set(prev);
        if (wasSaved) next.add(key);
        else next.delete(key);
        return next;
      });
    }
  }

  async function handleAddFeed(e) {
    e.preventDefault();
    setSavingFeed(true);
    setFeedError('');
    try {
      const res = await fetch('/api/rss/feeds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: feedUrl,
          title: feedTitle,
          categoryId: feedCategoryId ? Number(feedCategoryId) : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedError(data.error || 'Failed to add RSS feed.');
        return;
      }
      applySnapshot(data);
      setAddFeedOpen(false);
      setStatusError('');
      setStatusMessage(
        `Added "${data.feed?.title}" (${data.entriesCount || 0} articles).`
      );
    } catch {
      setFeedError('Network error validating feed URL.');
    } finally {
      setSavingFeed(false);
    }
  }

  async function handleCreateCategory(e) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setCatBusy(true);
    setCatError('');
    try {
      const res = await fetch('/api/rss/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newCatName }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCatError(data.error || 'Failed to create category.');
        return;
      }
      setCategories(data.categories || []);
      setNewCatName('');
    } catch {
      setCatError('Network error creating category.');
    } finally {
      setCatBusy(false);
    }
  }

  async function handleSaveCategoryRename(id) {
    if (!editingCatName.trim()) return;
    setCatBusy(true);
    setCatError('');
    try {
      const res = await fetch(`/api/rss/categories/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editingCatName }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCatError(data.error || 'Failed to rename category.');
        return;
      }
      setCategories(data.categories || []);
      setEditingCatId(null);
    } catch {
      setCatError('Network error renaming category.');
    } finally {
      setCatBusy(false);
    }
  }

  async function handleMoveCategory(id, delta) {
    const idx = categories.findIndex((c) => c.id === id);
    const target = idx + delta;
    if (idx === -1 || target < 0 || target >= categories.length) return;
    const next = [...categories];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setCategories(next);
    try {
      await fetch('/api/rss/categories/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: next.map((c) => c.id) }),
      });
    } catch {
      // Non-fatal
    }
  }

  async function handleDeleteCategory(id) {
    setCatBusy(true);
    setCatError('');
    try {
      const res = await fetch(`/api/rss/categories/${id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCatError(data.error || 'Failed to delete category.');
        return;
      }
      setCategories(data.categories || []);
      setFeeds(data.feeds || []);
      if (activeSubTab === id) setActiveSubTab('all');
    } catch {
      setCatError('Network error deleting category.');
    } finally {
      setCatBusy(false);
    }
  }

  function startEditFeed(feed) {
    setEditingFeedId(feed.id);
    setEditFeedTitle(feed.title);
    setEditFeedUrl(feed.url);
    setEditFeedCatId(feed.category_id ? String(feed.category_id) : '');
    setFeedsModalError('');
  }

  async function handleSaveFeedEdit(id) {
    setFeedsModalBusy(true);
    setFeedsModalError('');
    try {
      const res = await fetch(`/api/rss/feeds/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editFeedTitle,
          url: editFeedUrl,
          categoryId: editFeedCatId ? Number(editFeedCatId) : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedsModalError(data.error || 'Failed to update feed.');
        return;
      }
      applySnapshot(data);
      setEditingFeedId(null);
    } catch {
      setFeedsModalError('Network error updating feed.');
    } finally {
      setFeedsModalBusy(false);
    }
  }

  async function handleToggleFeedEnabled(feed) {
    setFeedsModalBusy(true);
    setFeedsModalError('');
    try {
      const res = await fetch(`/api/rss/feeds/${feed.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !feed.enabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedsModalError(data.error || 'Failed to toggle feed.');
        return;
      }
      applySnapshot(data);
    } catch {
      setFeedsModalError('Network error updating feed.');
    } finally {
      setFeedsModalBusy(false);
    }
  }

  async function handleMoveFeedCategory(feed, nextCatValue) {
    setFeedsModalBusy(true);
    setFeedsModalError('');
    try {
      const res = await fetch(`/api/rss/feeds/${feed.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoryId: nextCatValue ? Number(nextCatValue) : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedsModalError(data.error || 'Failed to move feed.');
        return;
      }
      applySnapshot(data);
    } catch {
      setFeedsModalError('Network error moving feed.');
    } finally {
      setFeedsModalBusy(false);
    }
  }

  async function handleDeleteFeed(id) {
    setFeedsModalBusy(true);
    setFeedsModalError('');
    try {
      const res = await fetch(`/api/rss/feeds/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedsModalError(data.error || 'Failed to delete feed.');
        return;
      }
      applySnapshot(data);
      if (editingFeedId === id) setEditingFeedId(null);
    } catch {
      setFeedsModalError('Network error deleting feed.');
    } finally {
      setFeedsModalBusy(false);
    }
  }

  async function handleUpdateRetention(days) {
    setRetentionDays(days);
    setSavingRetention(true);
    try {
      await fetch('/api/prefs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rss_retention_days: days }),
      });
    } catch {
      // Non-fatal
    } finally {
      setSavingRetention(false);
    }
  }

  return (
    <WorkspaceShell
      session={session}
      activeTab="rss"
      initialPreferences={initialPreferences}
      systemSettings={systemSettings}
      query={query}
      onQueryChange={setQuery}
      searchPlaceholder="Filter articles by headline, summary, or source..."
      onSearchSubmit={(trimmed, engine) => {
        if (visibleArticles.length === 1 && isSafeHttpUrl(visibleArticles[0].url)) {
          window.open(visibleArticles[0].url, '_blank', 'noopener,noreferrer');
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
        const uiScale = Number(prefs.ui_scale) || 1;
        const textScale = Number(prefs.text_scale) || 1;
        const lastUpdatedText = lastUpdatedAt
          ? `Updated ${formatRelativeTime(lastUpdatedAt, nowMs)}`
          : 'Not synced yet';

        const subTabs = [
          { id: 'all', label: 'All' },
          {
            id: 'saved',
            label:
              savedArticles.length > 0
                ? `Saved (${savedArticles.length})`
                : 'Saved',
          },
          ...categories.map((cat) => ({ id: cat.id, label: cat.name })),
        ];

        return (
          <div>
            {/* Category Sub-Tabs & Feed Action Controls */}
            <div className="mb-7 flex flex-col gap-3 overflow-visible lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-h-[38px] flex-wrap items-center gap-6 overflow-visible pt-1 pb-2">
                {subTabs.map((tab) => {
                  const active = activeSubTab === tab.id;
                  return (
                    <button
                      key={String(tab.id)}
                      type="button"
                      onClick={() => setActiveSubTab(tab.id)}
                      style={{ fontSize: `${(0.75 * uiScale).toFixed(4)}rem` }}
                      className={`relative cursor-pointer pb-2.5 font-mono font-semibold tracking-wider transition ${
                        active
                          ? 'text-zinc-100'
                          : 'text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      {tab.label}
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

                <button
                  type="button"
                  onClick={() => {
                    setCatError('');
                    setCatModalOpen(true);
                  }}
                  style={{ fontSize: `${(0.72 * uiScale).toFixed(4)}rem` }}
                  className="mb-1.5 cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900/80 px-2.5 py-1 font-medium text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100"
                >
                  + Add Category
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  style={{ fontSize: `${(0.6875 * uiScale).toFixed(4)}rem` }}
                  className="mr-1 font-mono text-zinc-500"
                >
                  {lastUpdatedText}
                </span>

                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  style={{ fontSize: `${(0.75 * uiScale).toFixed(4)}rem` }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-60"
                >
                  <RefreshIcon spinning={refreshing} />
                  <span>{refreshing ? 'Syncing...' : 'Refresh'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFeedsModalError('');
                    setShowAllFeedsInModal(typeof activeSubTab !== 'number');
                    setFeedsModalOpen(true);
                  }}
                  style={{ fontSize: `${(0.75 * uiScale).toFixed(4)}rem` }}
                  className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
                >
                  Manage Feeds ({feeds.length})
                </button>

                <button
                  type="button"
                  onClick={openAddFeedModal}
                  style={{ fontSize: `${(0.75 * uiScale).toFixed(4)}rem` }}
                  className="cursor-pointer rounded-lg bg-zinc-100 px-3 py-1.5 font-semibold text-zinc-950 transition hover:bg-zinc-200"
                >
                  + Add Feed
                </button>
              </div>
            </div>

            {statusError && (
              <div className="mb-5 rounded-xl border border-red-900/70 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
                {statusError}
              </div>
            )}
            {statusMessage && (
              <div className="mb-5 rounded-xl border border-emerald-900/70 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200">
                {statusMessage}
              </div>
            )}

            {/* Article Stream or Empty State */}
            {visibleArticles.length === 0 ? (
              <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-10 text-center">
                <p
                  style={{ fontSize: `${(0.92 * textScale).toFixed(4)}rem` }}
                  className="font-medium text-zinc-200"
                >
                  {query.trim()
                    ? `No articles match "${query.trim()}".`
                    : activeSubTab === 'saved'
                      ? 'No saved articles yet.'
                      : typeof activeSubTab === 'number'
                        ? `No cached articles in "${categoryNameById.get(activeSubTab) || 'this category'}" yet.`
                        : feeds.length === 0
                          ? 'Your RSS reader is ready.'
                          : 'No cached articles yet.'}
                </p>
                <p
                  style={{ fontSize: `${(0.78 * textScale).toFixed(4)}rem` }}
                  className="mt-1.5 text-zinc-400"
                >
                  {query.trim()
                    ? 'Press Enter to search the web instead, or clear the search box.'
                    : activeSubTab === 'saved'
                      ? 'Click Save on any article card to keep it here permanently.'
                      : 'Add an RSS or Atom feed to populate this category stream.'}
                </p>
                {!query.trim() && activeSubTab !== 'saved' && (
                  <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={openAddFeedModal}
                      className="cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
                    >
                      + Add RSS Feed
                    </button>
                    {categories.length === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCatError('');
                          setCatModalOpen(true);
                        }}
                        className="cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                      >
                        Create Categories
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div
                key={String(activeSubTab)}
                className="lp-fade-up grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
              >
                {visibleArticles.map((article, articleIdx) => {
                  const key = article.dedupe_key || article.url;
                  const catName =
                    activeSubTab === 'all' && article.category_id
                      ? categoryNameById.get(article.category_id) || ''
                      : '';
                  return (
                    <div
                      key={`${activeSubTab}-${article.id}-${key}`}
                      style={{ '--lp-idx': articleIdx }}
                      className="lp-stagger-item flex flex-col"
                    >
                      <ArticleCard
                        article={article}
                        categoryName={catName}
                        isSaved={savedKeys.has(key)}
                        textScale={textScale}
                        uiScale={uiScale}
                        nowMs={nowMs}
                        onToggleSave={handleToggleSave}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {/* Modal 1: Add Feed */}
            {addFeedOpen && (
              <PortalOverlay>
              <div className="lp-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
                <div className="lp-modal-panel w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-zinc-100">
                      Add RSS / Atom Feed
                    </h2>
                    <button
                      type="button"
                      onClick={() => setAddFeedOpen(false)}
                      className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-400 hover:text-zinc-100"
                    >
                      Close
                    </button>
                  </div>

                  {feedError && (
                    <div className="mt-4 rounded-xl border border-red-900/70 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200">
                      {feedError}
                    </div>
                  )}

                  <form onSubmit={handleAddFeed} className="mt-5 space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Feed or Site URL <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="url"
                        required
                        value={feedUrl}
                        onChange={(e) => setFeedUrl(e.target.value)}
                        placeholder="https://hnrss.org/frontpage"
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
                      />
                      <p className="mt-1 text-[11px] text-zinc-500">
                        Supports RSS 2.0, Atom, or a webpage with an RSS/Atom
                        discovery tag.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Custom Display Name (optional)
                      </label>
                      <input
                        type="text"
                        value={feedTitle}
                        onChange={(e) => setFeedTitle(e.target.value)}
                        placeholder="Auto-detected from feed if left blank"
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Category
                      </label>
                      <select
                        value={feedCategoryId}
                        onChange={(e) => setFeedCategoryId(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-600 focus:outline-none"
                      >
                        <option value="">Uncategorized (All only)</option>
                        {categories.map((cat) => (
                          <option key={cat.id} value={String(cat.id)}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => setAddFeedOpen(false)}
                        className="cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingFeed}
                        className="cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
                      >
                        {savingFeed ? 'Validating & Fetching...' : 'Add Feed'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
              </PortalOverlay>
            )}

            {/* Modal 2: Manage Categories */}
            {catModalOpen && (
              <PortalOverlay>
              <div className="lp-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
                <div className="lp-modal-panel w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-zinc-100">
                        Manage Categories
                      </h2>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        Create, rename, reorder, or remove your RSS category
                        tabs.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCatModalOpen(false)}
                      className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-400 hover:text-zinc-100"
                    >
                      Done
                    </button>
                  </div>

                  {catError && (
                    <div className="mt-4 rounded-xl border border-red-900/70 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200">
                      {catError}
                    </div>
                  )}

                  <form
                    onSubmit={handleCreateCategory}
                    className="mt-4 flex gap-2"
                  >
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="e.g. Tech, Politics, Economy"
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={catBusy || !newCatName.trim()}
                      className="shrink-0 cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
                    >
                      Add
                    </button>
                  </form>

                  <div className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
                    {categories.length === 0 ? (
                      <p className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 py-6 text-center text-xs text-zinc-500">
                        No categories yet. Add one above to organize your feeds.
                      </p>
                    ) : (
                      categories.map((cat, idx) => {
                        const feedCount = feeds.filter(
                          (f) => f.category_id === cat.id
                        ).length;
                        const isEditing = editingCatId === cat.id;

                        return (
                          <div
                            key={cat.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2"
                          >
                            {isEditing ? (
                              <div className="flex flex-1 items-center gap-2">
                                <input
                                  type="text"
                                  maxLength={40}
                                  value={editingCatName}
                                  onChange={(e) =>
                                    setEditingCatName(e.target.value)
                                  }
                                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-100 focus:outline-none"
                                />
                                <button
                                  type="button"
                                  disabled={catBusy}
                                  onClick={() =>
                                    handleSaveCategoryRename(cat.id)
                                  }
                                  className="cursor-pointer rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-950"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCatId(null)}
                                  className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-2 py-1 text-[11px] text-zinc-300"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <>
                                <div className="min-w-0">
                                  <span className="text-xs font-medium text-zinc-100">
                                    {cat.name}
                                  </span>
                                  <span className="ml-2 font-mono text-[10px] text-zinc-500">
                                    {feedCount}{' '}
                                    {feedCount === 1 ? 'feed' : 'feeds'}
                                  </span>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() =>
                                      handleMoveCategory(cat.id, -1)
                                    }
                                    title="Move left"
                                    className="cursor-pointer rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-[11px] text-zinc-400 hover:text-zinc-100 disabled:opacity-30"
                                  >
                                    ↑
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === categories.length - 1}
                                    onClick={() =>
                                      handleMoveCategory(cat.id, 1)
                                    }
                                    title="Move right"
                                    className="cursor-pointer rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-[11px] text-zinc-400 hover:text-zinc-100 disabled:opacity-30"
                                  >
                                    ↓
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCatId(cat.id);
                                      setEditingCatName(cat.name);
                                    }}
                                    className="cursor-pointer rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-200 hover:bg-zinc-700"
                                  >
                                    Rename
                                  </button>
                                  <button
                                    type="button"
                                    disabled={catBusy}
                                    onClick={() => handleDeleteCategory(cat.id)}
                                    className="cursor-pointer rounded border border-red-900/60 bg-red-950/30 px-2 py-0.5 text-[11px] text-red-300 hover:bg-red-950/60"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
              </PortalOverlay>
            )}

            {/* Modal 3: Manage Feeds */}
            {feedsModalOpen && (
              <PortalOverlay>
              <div className="lp-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
                <div className="lp-modal-panel flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-zinc-100">
                        Manage RSS Feeds
                      </h2>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        Edit, move between categories, pause, or remove your
                        subscribed feeds.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setFeedsModalOpen(false);
                          openAddFeedModal();
                        }}
                        className="cursor-pointer rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
                      >
                        + Add Feed
                      </button>
                      <button
                        type="button"
                        onClick={() => setFeedsModalOpen(false)}
                        className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:text-zinc-100"
                      >
                        Done
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3 text-xs">
                    {typeof activeSubTab === 'number' ? (
                      <label className="inline-flex cursor-pointer items-center gap-2 text-zinc-400">
                        <input
                          type="checkbox"
                          checked={showAllFeedsInModal}
                          onChange={(e) =>
                            setShowAllFeedsInModal(e.target.checked)
                          }
                          className="h-3.5 w-3.5 accent-zinc-200"
                        />
                        Show feeds from all categories
                      </label>
                    ) : (
                      <span className="font-mono text-[11px] text-zinc-500">
                        {feeds.length} total{' '}
                        {feeds.length === 1 ? 'feed' : 'feeds'}
                      </span>
                    )}

                    <div className="flex items-center gap-2">
                      <span className="text-zinc-400">
                        Cache retention{savingRetention ? ' (saving...)' : ''}:
                      </span>
                      <select
                        value={retentionDays}
                        onChange={(e) =>
                          handleUpdateRetention(Number(e.target.value))
                        }
                        className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 font-mono text-xs text-zinc-200"
                      >
                        {RETENTION_OPTIONS.map((days) => (
                          <option key={days} value={days}>
                            {days} days
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {feedsModalError && (
                    <div className="mt-3 rounded-xl border border-red-900/70 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200">
                      {feedsModalError}
                    </div>
                  )}

                  <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-1">
                    {feedsInModal.length === 0 ? (
                      <p className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 py-8 text-center text-xs text-zinc-500">
                        No feeds in this view yet. Click &quot;+ Add Feed&quot;
                        to subscribe.
                      </p>
                    ) : (
                      feedsInModal.map((feed) => {
                        const isEditing = editingFeedId === feed.id;
                        return (
                          <div
                            key={feed.id}
                            className={`rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5 ${
                              feed.enabled ? '' : 'opacity-65'
                            }`}
                          >
                            {isEditing ? (
                              <div className="space-y-3">
                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                  <input
                                    type="text"
                                    value={editFeedTitle}
                                    onChange={(e) =>
                                      setEditFeedTitle(e.target.value)
                                    }
                                    placeholder="Feed title"
                                    className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none"
                                  />
                                  <select
                                    value={editFeedCatId}
                                    onChange={(e) =>
                                      setEditFeedCatId(e.target.value)
                                    }
                                    className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none"
                                  >
                                    <option value="">Uncategorized</option>
                                    {categories.map((cat) => (
                                      <option key={cat.id} value={String(cat.id)}>
                                        {cat.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <input
                                  type="url"
                                  value={editFeedUrl}
                                  onChange={(e) =>
                                    setEditFeedUrl(e.target.value)
                                  }
                                  placeholder="https://..."
                                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100 focus:outline-none"
                                />
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingFeedId(null)}
                                    className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1 text-xs text-zinc-300"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={feedsModalBusy}
                                    onClick={() => handleSaveFeedEdit(feed.id)}
                                    className="cursor-pointer rounded-lg bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-950 disabled:opacity-60"
                                  >
                                    {feedsModalBusy ? 'Saving...' : 'Save'}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div className="min-w-0 space-y-1">
                                  <div className="flex items-center gap-2">
                                    <SourceAvatar
                                      favicon={feed.favicon_url}
                                      name={feed.title}
                                    />
                                    <span className="truncate text-xs font-semibold text-zinc-100">
                                      {feed.title}
                                    </span>
                                    {!feed.enabled && (
                                      <span className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                                        Paused
                                      </span>
                                    )}
                                  </div>
                                  <p className="truncate font-mono text-[11px] text-zinc-500">
                                    {feed.url}
                                  </p>
                                  {feed.last_error ? (
                                    <p className="text-[11px] text-red-300">
                                      Sync error: {feed.last_error}
                                    </p>
                                  ) : feed.last_fetched_at ? (
                                    <p className="font-mono text-[10px] text-zinc-500">
                                      Last synced{' '}
                                      {formatRelativeTime(
                                        feed.last_fetched_at,
                                        nowMs
                                      )}
                                    </p>
                                  ) : null}
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <select
                                    value={
                                      feed.category_id
                                        ? String(feed.category_id)
                                        : ''
                                    }
                                    disabled={feedsModalBusy}
                                    onChange={(e) =>
                                      handleMoveFeedCategory(
                                        feed,
                                        e.target.value
                                      )
                                    }
                                    aria-label={`Category for ${feed.title}`}
                                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-300"
                                  >
                                    <option value="">Uncategorized</option>
                                    {categories.map((cat) => (
                                      <option key={cat.id} value={String(cat.id)}>
                                        {cat.name}
                                      </option>
                                    ))}
                                  </select>

                                  <button
                                    type="button"
                                    disabled={feedsModalBusy}
                                    onClick={() =>
                                      handleToggleFeedEnabled(feed)
                                    }
                                    className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
                                  >
                                    {feed.enabled ? 'Pause' : 'Resume'}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => startEditFeed(feed)}
                                    className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
                                  >
                                    Edit
                                  </button>

                                  <button
                                    type="button"
                                    disabled={feedsModalBusy}
                                    onClick={() => handleDeleteFeed(feed.id)}
                                    className="cursor-pointer rounded-lg border border-red-900/60 bg-red-950/30 px-2.5 py-1 text-[11px] font-medium text-red-300 hover:bg-red-950/60"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
              </PortalOverlay>
            )}
          </div>
        );
      }}
    </WorkspaceShell>
  );
}
