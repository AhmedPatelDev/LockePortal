'use client';

import { useEffect, useState } from 'react';
import PortalOverlay from '@/components/PortalOverlay';
import AppIcon from '@/components/AppIcon';

export default function AdminDashboardPanel({
  initialWidgets = [],
  providers = [],
  apps = [],
}) {
  const [widgets, setWidgets] = useState(initialWidgets);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Modal/Drawer state for adding or editing a service integration widget
  const [editingWidget, setEditingWidget] = useState(null);
  const [showIntegrationForm, setShowIntegrationForm] = useState(false);
  const [providerId, setProviderId] = useState(providers[0]?.id || 'immich');
  const [title, setTitle] = useState('');
  const [fields, setFields] = useState({});
  const [metrics, setMetrics] = useState([]);
  const [gridSpan, setGridSpan] = useState(1);
  const [linkedAppId, setLinkedAppId] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [savingWidget, setSavingWidget] = useState(false);

  const sortedApps = [...apps].sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''))
  );
  const appsById = new Map(apps.map((a) => [a.id, a]));

  const telemetryWidget = widgets.find((w) => w.type === 'telemetry');
  const healthWidget = widgets.find((w) => w.type === 'service_health');
  const integrationWidgets = widgets.filter(
    (w) => w.type === 'service_integration'
  );
  const activeProvider = providers.find((p) => p.id === providerId) || providers[0];

  useEffect(() => {
    if (!showIntegrationForm) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setShowIntegrationForm(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showIntegrationForm]);

  async function refreshWidgets() {
    const res = await fetch('/api/admin/dashboard/widgets', {
      cache: 'no-store',
    });
    if (res.ok) {
      const data = await res.json();
      setWidgets(data.widgets || []);
    }
  }

  async function patchBuiltInWidget(widget, patch) {
    setErrorMsg('');
    setStatusMsg('');
    const res = await fetch(`/api/admin/dashboard/widgets/${widget.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErrorMsg(data.error || 'Failed to update widget.');
      return;
    }
    setStatusMsg(`Updated ${widget.title}.`);
    await refreshWidgets();
  }

  function openNewIntegration() {
    const def = providers[0];
    setEditingWidget(null);
    setProviderId(def?.id || 'immich');
    setTitle(def?.name || '');
    setFields({});
    setMetrics(def?.defaultFields || []);
    setGridSpan(1);
    setLinkedAppId('');
    setTestResult(null);
    setErrorMsg('');
    setShowIntegrationForm(true);
  }

  function openEditIntegration(widget) {
    const def = providers.find((p) => p.id === widget.provider);
    setEditingWidget(widget);
    setProviderId(widget.provider);
    setTitle(widget.title);
    setFields({
      url: widget.url || '',
      ...(widget.config?.fields || {}),
    });
    setMetrics(widget.config?.metrics || def?.defaultFields || []);
    setGridSpan(widget.grid_span || 1);
    setLinkedAppId(
      widget.config?.linked_app_id ? String(widget.config.linked_app_id) : ''
    );
    setTestResult(null);
    setErrorMsg('');
    setShowIntegrationForm(true);
  }

  function handleProviderChange(newId) {
    const def = providers.find((p) => p.id === newId);
    setProviderId(newId);
    setTitle(def?.name || '');
    setFields({});
    setMetrics(def?.defaultFields || []);
    setTestResult(null);
  }

  async function handleTestConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/admin/dashboard/widgets/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: providerId,
          widgetId: editingWidget?.id || null,
          fields,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setTestResult({
        ok: res.ok && data.ok,
        message: data.message || data.error || 'Connection test finished.',
      });
    } catch {
      setTestResult({ ok: false, message: 'Network error testing connection.' });
    } finally {
      setTesting(false);
    }
  }

  async function handleSaveIntegration(e) {
    e.preventDefault();
    setSavingWidget(true);
    setErrorMsg('');

    try {
      const url = editingWidget
        ? `/api/admin/dashboard/widgets/${editingWidget.id}`
        : '/api/admin/dashboard/widgets';
      const method = editingWidget ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: providerId,
          title,
          fields,
          metrics,
          grid_span: gridSpan,
          linked_app_id: linkedAppId ? Number(linkedAppId) : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to save integration widget.');
        return;
      }

      setShowIntegrationForm(false);
      setStatusMsg(`Saved ${title} widget.`);
      await refreshWidgets();
    } catch {
      setErrorMsg('Network error saving widget.');
    } finally {
      setSavingWidget(false);
    }
  }

  async function handleDeleteIntegration(widget) {
    setErrorMsg('');
    const res = await fetch(`/api/admin/dashboard/widgets/${widget.id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setStatusMsg(`Removed ${widget.title}.`);
      await refreshWidgets();
    }
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="rounded-xl border border-red-900/70 bg-red-950/40 px-4 py-3 text-xs text-red-200">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-emerald-900/70 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-200">
          {statusMsg}
        </div>
      )}

      <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 px-5 py-4 text-xs leading-relaxed text-zinc-400">
        <strong className="font-semibold text-zinc-200">
          Per-Admin Dashboards:
        </strong>{' '}
        Service integrations configured here act as shared data sources for every admin&apos;s{' '}
        <span className="font-medium text-zinc-200">+ Add Widget</span> library and{' '}
        <span className="font-medium text-zinc-200">Custom Metric Card</span> builder. Adding or enabling an integration does{' '}
        <strong className="font-medium text-zinc-200">not</strong> force it onto anyone&apos;s Dashboard automatically.
      </div>

      {/* System Telemetry */}
      {telemetryWidget && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                System Telemetry
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Admin Operations Dashboard host CPU, RAM, Disk, and GPU metrics.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={telemetryWidget.enabled}
              onClick={() =>
                patchBuiltInWidget(telemetryWidget, {
                  enabled: !telemetryWidget.enabled,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
                telemetryWidget.enabled
                  ? 'border-emerald-500/60 bg-emerald-600'
                  : 'border-zinc-700 bg-zinc-800'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                  telemetryWidget.enabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-zinc-300">
                Display Mode
              </label>
              <div className="mt-2 flex gap-2">
                {[
                  { id: 'bars', label: 'Percentages & Bars' },
                  { id: 'sparklines', label: 'Sparklines & Values' },
                ].map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() =>
                      patchBuiltInWidget(telemetryWidget, {
                        config: { displayMode: mode.id },
                      })
                    }
                    className={`flex-1 cursor-pointer rounded-xl border px-3 py-2 text-xs font-medium transition ${
                      (telemetryWidget.config?.displayMode || 'bars') ===
                      mode.id
                        ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300">
                Grid Span (Columns)
              </label>
              <div className="mt-2 flex gap-2">
                {[1, 2, 3, 4].map((span) => (
                  <button
                    key={span}
                    type="button"
                    onClick={() =>
                      patchBuiltInWidget(telemetryWidget, { grid_span: span })
                    }
                    className={`flex-1 cursor-pointer rounded-xl border py-2 font-mono text-xs font-medium transition ${
                      telemetryWidget.grid_span === span
                        ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    {span}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-4 border-t border-zinc-800 pt-4">
            {[
              { key: 'showCpu', label: 'CPU' },
              { key: 'showRam', label: 'RAM' },
              { key: 'showDisk', label: 'Disk' },
              { key: 'showGpu', label: 'GPU (NVIDIA)' },
            ].map((item) => {
              const checked = telemetryWidget.config?.[item.key] !== false;
              return (
                <label
                  key={item.key}
                  className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      patchBuiltInWidget(telemetryWidget, {
                        config: { [item.key]: e.target.checked },
                      })
                    }
                    className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-950 accent-zinc-200"
                  />
                  {item.label}
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Service Health Summary */}
      {healthWidget && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Service Health / Uptime Summary
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Aggregate online/offline health check counts and offline alerts on the Dashboard.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={healthWidget.enabled}
              onClick={() =>
                patchBuiltInWidget(healthWidget, {
                  enabled: !healthWidget.enabled,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
                healthWidget.enabled
                  ? 'border-emerald-500/60 bg-emerald-600'
                  : 'border-zinc-700 bg-zinc-800'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                  healthWidget.enabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-zinc-800 pt-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={healthWidget.config?.showOfflineList !== false}
                onChange={(e) =>
                  patchBuiltInWidget(healthWidget, {
                    config: { showOfflineList: e.target.checked },
                  })
                }
                className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-950 accent-zinc-200"
              />
              Show offline service breakdown list
            </label>

            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-400">Width:</span>
              {[1, 2, 3, 4].map((span) => (
                <button
                  key={span}
                  type="button"
                  onClick={() =>
                    patchBuiltInWidget(healthWidget, { grid_span: span })
                  }
                  className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-xs ${
                    healthWidget.grid_span === span
                      ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                  }`}
                >
                  {span}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Service Integration Widgets */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Service Integration Widgets
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Connect self-hosted services (credentials encrypted at rest in SQLite).
            </p>
          </div>
          <button
            type="button"
            onClick={openNewIntegration}
            className="cursor-pointer rounded-xl bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
          >
            + Add Widget
          </button>
        </div>

        {integrationWidgets.length === 0 ? (
          <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/60 p-6 text-center text-xs text-zinc-500">
            No service integration widgets added yet.
          </div>
        ) : (
          <div className="mt-4 divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-950/60">
            {integrationWidgets.map((w) => {
              const def = providers.find((p) => p.id === w.provider);
              return (
                <div
                  key={w.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <AppIcon
                      icon={def?.icon || `di:${w.provider}`}
                      name={w.title}
                      size="sm"
                    />
                    <div>
                      <div className="text-sm font-medium text-zinc-100">
                        {w.title}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500">
                        {def?.name || w.provider} · {w.url || '—'} · Span {w.grid_span}
                        {(() => {
                          const linked = w.config?.linked_app_id
                            ? appsById.get(Number(w.config.linked_app_id))
                            : null;
                          return linked ? ` · Linked: ${linked.name}` : '';
                        })()}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={w.enabled}
                      title={
                        w.enabled
                          ? 'Integration enabled for dashboard widgets'
                          : 'Integration paused (credentials preserved)'
                      }
                      onClick={() =>
                        patchBuiltInWidget(w, { enabled: !w.enabled })
                      }
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border transition ${
                        w.enabled
                          ? 'border-emerald-500/60 bg-emerald-600'
                          : 'border-zinc-700 bg-zinc-800'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                          w.enabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditIntegration(w)}
                      className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs text-zinc-200 hover:bg-zinc-700"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteIntegration(w)}
                      className="cursor-pointer rounded-lg border border-red-900/60 bg-red-950/30 px-2.5 py-1 text-xs text-red-300 hover:bg-red-950/60"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add/Edit Integration Drawer */}
      {showIntegrationForm && activeProvider && (
        <PortalOverlay>
          <div
            className="lp-modal-backdrop fixed inset-0 z-50 flex h-dvh w-screen justify-end bg-black/70 backdrop-blur-xs"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShowIntegrationForm(false);
            }}
          >
            <div className="lp-drawer-panel flex h-full w-full max-w-xl flex-col border-l border-zinc-800 bg-zinc-950 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
              <h3 className="text-base font-semibold text-zinc-100">
                {editingWidget ? `Edit ${editingWidget.title}` : 'Add Service Widget'}
              </h3>
              <button
                type="button"
                onClick={() => setShowIntegrationForm(false)}
                className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300"
              >
                Close
              </button>
            </div>

            <form
              onSubmit={handleSaveIntegration}
              className="flex-1 space-y-4 overflow-y-auto px-6 py-6"
            >
              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Service Provider
                </label>
                <select
                  value={providerId}
                  disabled={Boolean(editingWidget)}
                  onChange={(e) => handleProviderChange(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 disabled:opacity-60"
                >
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-zinc-500">
                  {activeProvider.description}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Card Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                />
              </div>

              {activeProvider.fields.map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-medium text-zinc-300">
                    {field.label}{' '}
                    {field.required && <span className="text-red-400">*</span>}
                  </label>
                  {field.type === 'select' ? (
                    <select
                      value={fields[field.key] ?? field.default ?? ''}
                      onChange={(e) =>
                        setFields((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                      className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                    >
                      {(field.options || []).map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : field.type === 'boolean' ? (
                    <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                      <input
                        type="checkbox"
                        checked={
                          fields[field.key] !== undefined
                            ? Boolean(fields[field.key])
                            : Boolean(field.default)
                        }
                        onChange={(e) =>
                          setFields((prev) => ({
                            ...prev,
                            [field.key]: e.target.checked,
                          }))
                        }
                        className="h-3.5 w-3.5 accent-zinc-200"
                      />
                      Enabled
                    </label>
                  ) : field.type === 'textarea' ? (
                    <textarea
                      rows={3}
                      value={fields[field.key] ?? ''}
                      onChange={(e) =>
                        setFields((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                      placeholder={field.placeholder || ''}
                      className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 p-2.5 font-mono text-xs text-zinc-100"
                    />
                  ) : (
                    <input
                      type={field.type === 'password' ? 'password' : 'text'}
                      required={Boolean(field.required)}
                      value={fields[field.key] ?? ''}
                      onChange={(e) =>
                        setFields((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                      placeholder={field.placeholder || ''}
                      className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                    />
                  )}
                  {field.help && (
                    <p className="mt-1 text-[11px] text-zinc-500">{field.help}</p>
                  )}
                </div>
              ))}

              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Visible Metrics
                </label>
                <div className="mt-2 flex flex-wrap gap-3">
                  {activeProvider.metrics.map((m) => {
                    const checked = metrics.includes(m.key);
                    return (
                      <label
                        key={m.key}
                        className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-300"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setMetrics((prev) =>
                              e.target.checked
                                ? [...prev, m.key]
                                : prev.filter((k) => k !== m.key)
                            );
                          }}
                          className="h-3.5 w-3.5 accent-zinc-200"
                        />
                        {m.label}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Linked App (Optional)
                </label>
                <select
                  value={linkedAppId}
                  onChange={(e) => setLinkedAppId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                >
                  <option value="">None (hide Open button)</option>
                  {sortedApps.map((app) => (
                    <option key={app.id} value={String(app.id)}>
                      {app.name} ({app.section === 'services' ? 'Service' : app.category})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Link an app or service to show an Open button on this Dashboard widget pointing to its URL.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Grid Span (1-4 columns)
                </label>
                <div className="mt-1.5 flex gap-2">
                  {[1, 2, 3, 4].map((span) => (
                    <button
                      key={span}
                      type="button"
                      onClick={() => setGridSpan(span)}
                      className={`flex-1 cursor-pointer rounded-lg border py-1.5 font-mono text-xs ${
                        gridSpan === span
                          ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      {span}
                    </button>
                  ))}
                </div>
              </div>

              {testResult && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                    testResult.ok
                      ? 'border-emerald-900/70 bg-emerald-950/30 text-emerald-200'
                      : 'border-red-900/70 bg-red-950/40 text-red-200'
                  }`}
                >
                  {testResult.message}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={testing}
                  className="cursor-pointer rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-60"
                >
                  {testing ? 'Testing...' : 'Test Connection'}
                </button>

                <button
                  type="submit"
                  disabled={savingWidget}
                  className="cursor-pointer rounded-xl bg-zinc-100 px-5 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
                >
                  {savingWidget ? 'Saving...' : 'Save Widget'}
                </button>
              </div>
            </form>
          </div>
        </div>
        </PortalOverlay>
      )}
    </div>
  );
}
