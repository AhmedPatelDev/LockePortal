'use client';

import { useEffect, useMemo, useState } from 'react';
import AppIcon from '@/components/AppIcon';
import AppEditorDrawer from './AppEditorDrawer';

export default function AdminAppsPanel({ initialApps = [], initialHealth = {} }) {
  const [apps, setApps] = useState(initialApps);
  const [health, setHealth] = useState(initialHealth);
  const [containers, setContainers] = useState([]);
  const [dockerAvailable, setDockerAvailable] = useState(false);

  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [drawerApp, setDrawerApp] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [banner, setBanner] = useState('');

  useEffect(() => {
    fetch('/api/admin/docker/containers', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setDockerAvailable(Boolean(d.available));
          setContainers(Array.isArray(d.containers) ? d.containers : []);
        }
      })
      .catch(() => {});
  }, []);

  async function refreshApps() {
    const res = await fetch('/api/admin/apps', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setApps(data.apps || []);
      setHealth(data.health || {});
    }
  }

  async function handleDelete(app) {
    setBanner('');
    const res = await fetch(`/api/admin/apps/${app.id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBanner(data.error || 'Failed to delete item.');
      return;
    }
    if (data.caddy && !data.caddy.ok) {
      setBanner(
        `Deleted "${app.name}", but Caddy reload reported: ${data.caddy.error}`
      );
    }
    await refreshApps();
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apps.filter((app) => {
      if (sectionFilter !== 'all' && app.section !== sectionFilter) return false;
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        (app.category || '').toLowerCase().includes(q) ||
        (app.url || '').toLowerCase().includes(q)
      );
    });
  }, [apps, search, sectionFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter apps & services..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-zinc-600 focus:outline-none sm:max-w-xs"
          />

          <div className="flex rounded-xl border border-zinc-800 bg-zinc-900 p-1">
            {[
              { id: 'all', label: 'All' },
              { id: 'portal', label: 'Portal' },
              { id: 'services', label: 'Services' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSectionFilter(tab.id)}
                className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition ${
                  sectionFilter === tab.id
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setDrawerApp(null);
            setDrawerOpen(true);
          }}
          className="cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200"
        >
          + Add App / Service
        </button>
      </div>

      {banner && (
        <div className="rounded-xl border border-amber-900/70 bg-amber-950/30 px-4 py-3 text-xs text-amber-200">
          {banner}
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/70">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-800 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              <th className="px-4 py-3">App / Service</th>
              <th className="px-4 py-3">Section</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Target URL</th>
              <th className="px-4 py-3">Health</th>
              <th className="px-4 py-3">Caddy</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/80">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-10 text-center text-xs text-zinc-500"
                >
                  No apps or services found. Click &quot;+ Add App / Service&quot; to create one.
                </td>
              </tr>
            ) : (
              filtered.map((app) => {
                const h = health[app.id];
                const hasCheck = Boolean(
                  app.health_check_url && app.health_check_url.trim()
                );
                const hasCaddy = Boolean(
                  app.caddy_enabled && app.caddy_config && app.caddy_config.trim()
                );

                return (
                  <tr
                    key={app.id}
                    onClick={() => {
                      setDrawerApp(app);
                      setDrawerOpen(true);
                    }}
                    className="cursor-pointer transition hover:bg-zinc-800/40"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <AppIcon icon={app.icon} name={app.name} size="sm" />
                        <div className="min-w-0">
                          <div className="font-medium text-zinc-100">
                            {app.name}
                          </div>
                          {app.allowed_groups?.length > 0 && (
                            <div className="font-mono text-[11px] text-zinc-500">
                              Groups: {app.allowed_groups.join(', ')}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-300">
                      {app.section}
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-300">
                      {app.category}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 font-mono text-xs text-zinc-400">
                      {app.url}
                    </td>
                    <td className="px-4 py-3">
                      {!hasCheck ? (
                        <span className="font-mono text-[11px] text-zinc-600">
                          Off
                        </span>
                      ) : h?.status === 'online' ? (
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-900/70 bg-emerald-950/60 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
                          Online
                        </span>
                      ) : h?.status === 'offline' ? (
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-red-900/70 bg-red-950/60 px-2 py-0.5 font-mono text-[11px] text-red-300">
                          Offline
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                          Configured
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {hasCaddy ? (
                        <span className="rounded-md border border-sky-900/70 bg-sky-950/60 px-2 py-0.5 font-mono text-[11px] text-sky-300">
                          Active
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] text-zinc-600">
                          Off
                        </span>
                      )}
                    </td>
                    <td
                      className="px-4 py-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDrawerApp(app);
                            setDrawerOpen(true);
                          }}
                          className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(app)}
                          className="cursor-pointer rounded-lg border border-red-900/60 bg-red-950/30 px-2.5 py-1 text-xs font-medium text-red-300 hover:bg-red-950/60"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {drawerOpen && (
        <AppEditorDrawer
          app={drawerApp}
          containers={containers}
          dockerAvailable={dockerAvailable}
          onClose={() => setDrawerOpen(false)}
          onSaved={async () => {
            setDrawerOpen(false);
            await refreshApps();
          }}
        />
      )}
    </div>
  );
}
