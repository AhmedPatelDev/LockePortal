'use client';

import { useEffect, useMemo, useState } from 'react';
import AppIcon from '@/components/AppIcon';
import PortalOverlay from '@/components/PortalOverlay';
import WorkspaceShell from '@/components/WorkspaceShell';
import { getCardGridStyle } from '@/lib/layout';
import { buildSearchUrl } from '@/lib/search';

function extractHostname(rawUrl) {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function BookmarkCardIcon({ bookmark, size = 'sm', scale = 1 }) {
  const customIcon = (bookmark.icon || '').trim();
  const host = extractHostname(bookmark.url);
  const resolved = customIcon || (host ? `/api/favicon?host=${encodeURIComponent(host)}` : '');
  return (
    <AppIcon
      icon={resolved}
      name={bookmark.title}
      size={size}
      scale={scale}
      variant="soft"
    />
  );
}

export default function BookmarksView({
  session,
  initialBookmarks = [],
  onBookmarksChange,
  initialPreferences = {},
  systemSettings = {},
}) {
  const [bookmarks, setBookmarks] = useState(initialBookmarks);

  useEffect(() => {
    onBookmarksChange?.(bookmarks);
  }, [bookmarks, onBookmarksChange]);
  const [query, setQuery] = useState('');
  const [reordering, setReordering] = useState(false);
  const [dragId, setDragId] = useState(null);

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('General');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const existingCategories = useMemo(() => {
    const set = new Set(['General', 'Development', 'Documentation', 'Reference']);
    for (const b of bookmarks) {
      if (b.category) set.add(b.category);
    }
    return Array.from(set);
  }, [bookmarks]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return bookmarks;
    return bookmarks.filter((b) => {
      return (
        b.title.toLowerCase().includes(needle) ||
        (b.description || '').toLowerCase().includes(needle) ||
        (b.category || '').toLowerCase().includes(needle) ||
        (b.url || '').toLowerCase().includes(needle)
      );
    });
  }, [bookmarks, query]);

  const grouped = useMemo(() => {
    const map = new Map();
    for (const b of filtered) {
      const cat = b.category || 'General';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(b);
    }
    return Array.from(map.entries());
  }, [filtered]);

  function openNewModal() {
    setEditing(null);
    setTitle('');
    setUrl('https://');
    setCategory('General');
    setDescription('');
    setIcon('');
    setError('');
    setModalOpen(true);
  }

  function openEditModal(bookmark) {
    setEditing(bookmark);
    setTitle(bookmark.title);
    setUrl(bookmark.url);
    setCategory(bookmark.category || 'General');
    setDescription(bookmark.description || '');
    setIcon(bookmark.icon || '');
    setError('');
    setModalOpen(true);
  }

  async function refreshBookmarks() {
    const res = await fetch('/api/bookmarks', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setBookmarks(data.bookmarks || []);
    }
  }

  async function handleSaveBookmark(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const endpoint = editing
        ? `/api/bookmarks/${editing.id}`
        : '/api/bookmarks';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          url,
          category,
          description,
          icon,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Failed to save bookmark.');
        return;
      }
      setModalOpen(false);
      await refreshBookmarks();
    } catch {
      setError('Network error saving bookmark.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteBookmark(id) {
    const res = await fetch(`/api/bookmarks/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
    }
  }

  async function persistOrder(nextList) {
    setBookmarks(nextList);
    try {
      await fetch('/api/bookmarks/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: nextList.map((b) => b.id) }),
      });
    } catch {}
  }

  function moveBookmark(id, delta) {
    const idx = bookmarks.findIndex((b) => b.id === id);
    const target = idx + delta;
    if (idx === -1 || target < 0 || target >= bookmarks.length) return;
    const next = [...bookmarks];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    persistOrder(next);
  }

  function handleDrop(targetId) {
    if (!dragId || dragId === targetId) return;
    const fromIdx = bookmarks.findIndex((b) => b.id === dragId);
    const toIdx = bookmarks.findIndex((b) => b.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...bookmarks];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setDragId(null);
    persistOrder(next);
  }

  return (
    <WorkspaceShell
      session={session}
      activeTab="bookmarks"
      initialPreferences={initialPreferences}
      systemSettings={systemSettings}
      query={query}
      onQueryChange={setQuery}
      searchPlaceholder="Filter bookmarks or press Enter to search {engine}..."
      onSearchSubmit={(trimmed, engine) => {
        if (filtered.length === 1) {
          const target = filtered[0].url;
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
            {/* Compact user action row */}
            <div className="mb-6 flex items-center justify-between gap-3">
              <div
                style={{ fontSize: `${(0.6875 * uiScale).toFixed(4)}rem` }}
                className="font-mono uppercase tracking-wider text-zinc-500"
              >
                Personal Bookmarks · {bookmarks.length}
              </div>

              <div className="flex items-center gap-2">
                {bookmarks.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setReordering((prev) => !prev)}
                    style={{ fontSize: `${(0.75 * uiScale).toFixed(4)}rem` }}
                    className={
                      reordering
                        ? 'cursor-pointer rounded-lg border border-zinc-600 bg-zinc-800 px-3 py-1.5 font-medium text-zinc-100'
                        : 'cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100'
                    }
                  >
                    {reordering ? 'Done' : 'Reorder'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={openNewModal}
                  style={{ fontSize: `${(0.75 * uiScale).toFixed(4)}rem` }}
                  className="cursor-pointer rounded-lg bg-zinc-100 px-3 py-1.5 font-semibold text-zinc-950 transition hover:bg-zinc-200"
                >
                  + Add Bookmark
                </button>
              </div>
            </div>

            {grouped.length === 0 ? (
              <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-10 text-center">
                <p className="text-sm font-medium text-zinc-200">
                  {query.trim()
                    ? `No bookmarks match "${query.trim()}".`
                    : 'Your personal bookmarks directory is empty.'}
                </p>
                <p className="mt-1.5 text-xs text-zinc-400">
                  {query.trim()
                    ? 'Press Enter to search the web instead.'
                    : 'Save documentation, tools, and quick-reference links organized by category.'}
                </p>
                {!query.trim() && (
                  <div className="mt-5">
                    <button
                      type="button"
                      onClick={openNewModal}
                      className="cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
                    >
                      + Add Your First Bookmark
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-8">
                {grouped.map(([cat, items]) => (
                  <section key={cat}>
                    <div className="mb-3 flex items-center">
                      <h2
                        style={{ fontSize: `${(0.6875 * uiScale).toFixed(4)}rem` }}
                        className="font-mono font-semibold uppercase tracking-wider text-zinc-400"
                      >
                        {cat}
                      </h2>
                    </div>

                    <div
                      data-card-size={cardSize}
                      data-card-gap={cardGap}
                      style={gridStyle}
                      className="grid"
                    >
                      {items.map((bookmark, itemIdx) => {
                        const host = extractHostname(bookmark.url);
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

                        const wrapperRadius =
                          cardSize === 'icon' || cardSize === 'large'
                            ? 'rounded-2xl'
                            : 'rounded-xl';
                        const wrapperSurface =
                          cardSize === 'icon'
                            ? 'border-zinc-800/35 bg-zinc-900/80 hover:border-zinc-700/50'
                            : 'border-zinc-800/35 bg-zinc-900/75 hover:border-zinc-700/50';
                        const wrapperPadding =
                          cardSize === 'icon'
                            ? compact
                              ? 'aspect-square px-1 py-1.5'
                              : 'aspect-square px-1.5 py-2'
                            : cardSize === 'large'
                              ? compact
                                ? 'p-4'
                                : 'p-5'
                              : compact
                                ? 'p-3'
                                : 'p-3.5';

                        return (
                          <div
                            key={bookmark.id}
                            draggable={reordering}
                            onDragStart={() => setDragId(bookmark.id)}
                            onDragOver={(e) => {
                              if (reordering) e.preventDefault();
                            }}
                            onDrop={() => {
                              if (reordering) handleDrop(bookmark.id);
                            }}
                            style={{ '--lp-idx': itemIdx }}
                            className={`lp-card lp-stagger-item group relative overflow-hidden border transition ${wrapperRadius} ${
                              reordering
                                ? 'cursor-grab border-dashed border-zinc-600 bg-zinc-900/75 hover:border-zinc-400'
                                : `${wrapperSurface} hover:bg-zinc-900`
                            } ${wrapperPadding}`}
                          >
                            <a
                              href={bookmark.url}
                              target={openNewTab ? '_blank' : undefined}
                              rel={openNewTab ? 'noopener noreferrer' : undefined}
                              className={
                                cardSize === 'icon'
                                  ? 'flex h-full w-full flex-col items-center justify-center gap-1.5 text-center'
                                  : `flex items-start ${cardSize === 'large' ? 'gap-4' : 'gap-3'}`
                              }
                            >
                              <BookmarkCardIcon
                                bookmark={bookmark}
                                size={iconSize}
                                scale={iconScale}
                              />
                              {cardSize === 'icon' ? (
                                <h3
                                  style={{
                                    fontSize: `${(0.75 * textScale).toFixed(4)}rem`,
                                  }}
                                  className="w-full truncate font-medium leading-tight text-zinc-100 group-hover:text-zinc-50"
                                >
                                  {bookmark.title}
                                </h3>
                              ) : (
                                <div className="min-w-0 flex-1 pr-10">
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
                                    {bookmark.title}
                                  </h3>
                                  {showDescriptions && bookmark.description && (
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
                                      {bookmark.description}
                                    </p>
                                  )}
                                  <p
                                    style={{
                                      fontSize: `${(0.6875 * textScale).toFixed(4)}rem`,
                                    }}
                                    className="mt-1 truncate font-mono text-zinc-500"
                                  >
                                    {host || bookmark.url}
                                  </p>
                                </div>
                              )}
                            </a>

                            {reordering ? (
                              <div className="mt-3 flex justify-end gap-1 border-t border-zinc-800 pt-2">
                                <button
                                  type="button"
                                  onClick={() => moveBookmark(bookmark.id, -1)}
                                  className="cursor-pointer rounded border border-zinc-700 px-2 py-0.5 font-mono text-[11px] text-zinc-300 hover:bg-zinc-800"
                                >
                                  ←
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveBookmark(bookmark.id, 1)}
                                  className="cursor-pointer rounded border border-zinc-700 px-2 py-0.5 font-mono text-[11px] text-zinc-300 hover:bg-zinc-800"
                                >
                                  →
                                </button>
                              </div>
                            ) : (
                              <div className="absolute right-2.5 top-2.5 flex items-center gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                                <button
                                  type="button"
                                  aria-label={`Edit ${bookmark.title}`}
                                  onClick={() => openEditModal(bookmark)}
                                  className="cursor-pointer rounded-md border border-zinc-700 bg-zinc-950/90 px-1.5 py-0.5 text-[11px] text-zinc-300 hover:bg-zinc-800"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${bookmark.title}`}
                                  onClick={() => handleDeleteBookmark(bookmark.id)}
                                  className="cursor-pointer rounded-md border border-red-900/60 bg-zinc-950/90 px-1.5 py-0.5 text-[11px] text-red-300 hover:bg-red-950/60"
                                >
                                  ×
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}

            {/* Add / Edit Bookmark Modal */}
            {modalOpen && (
              <PortalOverlay>
              <div
                className="lp-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 py-8 backdrop-blur-xs"
                onMouseDown={(e) => {
                  if (e.target === e.currentTarget) setModalOpen(false);
                }}
              >
                <div className="lp-modal-panel w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
                  <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                    <h2 className="text-base font-semibold text-zinc-100">
                      {editing ? 'Edit Bookmark' : 'Add Bookmark'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300"
                    >
                      Close
                    </button>
                  </div>

                  <form onSubmit={handleSaveBookmark} className="mt-5 space-y-4">
                    {error && (
                      <div className="rounded-xl border border-red-900/70 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200">
                        {error}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Title <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Next.js Docs"
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        URL <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="url"
                        required
                        value={url}
                        onChange={(e) => setUrl(e.target.value)}
                        placeholder="https://nextjs.org/docs"
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Category
                      </label>
                      <input
                        type="text"
                        list="bookmark-categories"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        placeholder="Development"
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                      />
                      <datalist id="bookmark-categories">
                        {existingCategories.map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Description (optional)
                      </label>
                      <input
                        type="text"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="App Router reference and guides"
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Custom Icon (optional — auto-fetches site favicon if blank)
                      </label>
                      <input
                        type="text"
                        value={icon}
                        onChange={(e) => setIcon(e.target.value)}
                        placeholder="si:github or https://..."
                        className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100"
                      />
                    </div>

                    <div className="flex justify-end gap-2.5 border-t border-zinc-800 pt-4">
                      <button
                        type="button"
                        onClick={() => setModalOpen(false)}
                        className="cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
                      >
                        {saving ? 'Saving...' : editing ? 'Save' : 'Add'}
                      </button>
                    </div>
                  </form>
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
