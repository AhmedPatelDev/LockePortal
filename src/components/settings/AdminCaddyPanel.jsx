'use client';

import { useState } from 'react';

export default function AdminCaddyPanel({ initialCaddy }) {
  const [enabled, setEnabled] = useState(Boolean(initialCaddy?.settings?.enabled));
  const [adminUrl, setAdminUrl] = useState(
    initialCaddy?.settings?.adminUrl || 'http://caddy:2019'
  );
  const [filePath, setFilePath] = useState(
    initialCaddy?.settings?.filePath || '/etc/caddy/Caddyfile'
  );
  const [baseCaddyfile, setBaseCaddyfile] = useState(
    initialCaddy?.baseCaddyfile || ''
  );
  const [activeRoutesCount, setActiveRoutesCount] = useState(
    initialCaddy?.activeRoutesCount || 0
  );
  const [compiledPreview, setCompiledPreview] = useState(
    initialCaddy?.compiledPreview || ''
  );

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveResult, setSaveResult] = useState(null);

  async function handleTestConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/admin/caddy/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminUrl }),
      });
      const data = await res.json().catch(() => ({}));
      setTestResult({
        ok: res.ok && data.ok,
        message: data.message || data.error || 'Test failed.',
      });
    } catch {
      setTestResult({
        ok: false,
        message: 'Network error contacting Caddy Admin API.',
      });
    } finally {
      setTesting(false);
    }
  }

  async function handleSaveAndReload(e) {
    e.preventDefault();
    setSaving(true);
    setSaveResult(null);
    try {
      const res = await fetch('/api/admin/caddy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled,
          adminUrl,
          filePath,
          baseCaddyfile,
          reload: enabled,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        setSaveResult({
          ok: false,
          message: data.error || 'Failed to save/reload Caddyfile.',
          errors: data.errors || [],
        });
        return;
      }

      if (typeof data.baseCaddyfile === 'string') {
        setBaseCaddyfile(data.baseCaddyfile);
      }
      if (typeof data.compiledPreview === 'string') {
        setCompiledPreview(data.compiledPreview);
      }
      if (typeof data.activeRoutesCount === 'number') {
        setActiveRoutesCount(data.activeRoutesCount);
      }

      setSaveResult({
        ok: true,
        message: data.reloaded
          ? `Caddyfile validated, written, and reloaded (${data.activeRoutesCount} active routes).`
          : 'Caddy settings saved (live reload skipped because integration is disabled).',
      });
    } catch {
      setSaveResult({
        ok: false,
        message: 'Network error while deploying Caddyfile.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSaveAndReload} className="space-y-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Enable Caddy Integration
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Automatically compile, validate (<code className="text-zinc-300">/adapt</code>), write, and live-reload (<code className="text-zinc-300">/load</code>) the single Caddyfile when apps change.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => setEnabled((prev) => !prev)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
              enabled
                ? 'border-emerald-500/60 bg-emerald-600'
                : 'border-zinc-700 bg-zinc-800'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-zinc-300">
              Caddy Admin API URL
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                type="text"
                value={adminUrl}
                onChange={(e) => setAdminUrl(e.target.value)}
                placeholder="http://caddy:2019"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 focus:border-zinc-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testing}
                className="shrink-0 cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-60"
              >
                {testing ? 'Testing...' : 'Test Connection'}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300">
              Caddyfile Path
            </label>
            <input
              type="text"
              value={filePath}
              onChange={(e) => setFilePath(e.target.value)}
              placeholder="/etc/caddy/Caddyfile"
              className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 focus:border-zinc-600 focus:outline-none"
            />
          </div>
        </div>

        {testResult && (
          <div
            className={`mt-4 rounded-xl border px-4 py-2.5 text-xs ${
              testResult.ok
                ? 'border-emerald-900/70 bg-emerald-950/30 text-emerald-200'
                : 'border-red-900/70 bg-red-950/40 text-red-200'
            }`}
          >
            {testResult.message}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Base Caddyfile Editor
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Everything above{' '}
              <code className="text-zinc-300">
                # --- MANAGED ROUTES (DO NOT EDIT BELOW THIS LINE) ---
              </code>{' '}
              ({activeRoutesCount} active managed{' '}
              {activeRoutesCount === 1 ? 'route' : 'routes'} appended below).
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
          >
            {saving ? 'Deploying...' : 'Save & Reload Caddy'}
          </button>
        </div>

        {saveResult && (
          <div
            className={`mt-4 rounded-xl border px-4 py-3 text-xs ${
              saveResult.ok
                ? 'border-emerald-900/70 bg-emerald-950/30 text-emerald-200'
                : 'border-red-900/70 bg-red-950/40 text-red-200'
            }`}
          >
            <p className="font-medium">{saveResult.message}</p>
            {saveResult.errors?.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-4 font-mono text-[11px]">
                {saveResult.errors.map((err, i) => (
                  <li key={i}>
                    {err.line ? `Line ${err.line}: ` : ''}
                    {err.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <textarea
          rows={14}
          value={baseCaddyfile}
          onChange={(e) => setBaseCaddyfile(e.target.value)}
          spellCheck={false}
          placeholder={`{\n  email admin@example.com\n}\n\nportal.example.com {\n  reverse_proxy lockeportal:3000\n}`}
          className="mt-4 w-full rounded-xl border border-zinc-800 bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-100 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
        />

        {compiledPreview && (
          <details className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
            <summary className="cursor-pointer font-mono text-xs text-zinc-400 hover:text-zinc-200">
              Preview Compiled Caddyfile ({activeRoutesCount} managed routes)
            </summary>
            <pre className="mt-3 overflow-x-auto font-mono text-[11px] leading-relaxed text-zinc-300">
              {compiledPreview}
            </pre>
          </details>
        )}
      </div>
    </form>
  );
}
