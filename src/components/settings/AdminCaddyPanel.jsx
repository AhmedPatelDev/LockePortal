'use client';

import { useEffect, useRef, useState } from 'react';

export default function AdminCaddyPanel({ initialCaddy }) {
  const initialSettings = {
    enabled: Boolean(initialCaddy?.settings?.enabled),
    adminUrl: initialCaddy?.settings?.adminUrl || 'http://caddy:2019',
    filePath: initialCaddy?.settings?.filePath || '/etc/caddy/Caddyfile',
  };

  const [savedSettings, setSavedSettings] = useState(initialSettings);
  const [enabled, setEnabled] = useState(initialSettings.enabled);
  const [adminUrl, setAdminUrl] = useState(initialSettings.adminUrl);
  const [filePath, setFilePath] = useState(initialSettings.filePath);

  const initialBase = initialCaddy?.baseCaddyfile || '';
  const [baseCaddyfile, setBaseCaddyfile] = useState(initialBase);
  const [savedBaseCaddyfile, setSavedBaseCaddyfile] = useState(initialBase);
  const [fileInfo, setFileInfo] = useState(initialCaddy?.file || null);
  const [baseReadError, setBaseReadError] = useState(
    initialCaddy?.baseReadError || null
  );
  const [activeRoutesCount, setActiveRoutesCount] = useState(
    initialCaddy?.activeRoutesCount || 0
  );
  const [compiledPreview, setCompiledPreview] = useState(
    initialCaddy?.compiledPreview || ''
  );

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsResult, setSettingsResult] = useState(null);

  const [loadingFile, setLoadingFile] = useState(false);
  const [savingFile, setSavingFile] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [editorResult, setEditorResult] = useState(null);

  const userInteractedRef = useRef(false);

  const integrationDirty =
    enabled !== savedSettings.enabled ||
    adminUrl.trim() !== savedSettings.adminUrl ||
    filePath.trim() !== savedSettings.filePath;
  const pathOrUrlDirty =
    adminUrl.trim() !== savedSettings.adminUrl ||
    filePath.trim() !== savedSettings.filePath;
  const editorDirty = baseCaddyfile !== savedBaseCaddyfile;

  // Refresh latest saved state when mounting (e.g., switching back from Apps tab)
  useEffect(() => {
    let active = true;
    async function hydrateLatest() {
      try {
        const res = await fetch('/api/admin/caddy', { cache: 'no-store' });
        if (!res.ok || !active || userInteractedRef.current) return;
        const data = await res.json().catch(() => null);
        if (!data || !active || userInteractedRef.current) return;

        if (data.settings) {
          const next = {
            enabled: Boolean(data.settings.enabled),
            adminUrl: data.settings.adminUrl || 'http://caddy:2019',
            filePath: data.settings.filePath || '/etc/caddy/Caddyfile',
          };
          setSavedSettings(next);
          setEnabled(next.enabled);
          setAdminUrl(next.adminUrl);
          setFilePath(next.filePath);
        }
        if (typeof data.baseCaddyfile === 'string') {
          setBaseCaddyfile(data.baseCaddyfile);
          setSavedBaseCaddyfile(data.baseCaddyfile);
        }
        setBaseReadError(data.baseReadError || null);
        if (data.file) setFileInfo(data.file);
        if (typeof data.activeRoutesCount === 'number') {
          setActiveRoutesCount(data.activeRoutesCount);
        }
        if (typeof data.compiledPreview === 'string') {
          setCompiledPreview(data.compiledPreview);
        }
      } catch {
        // Keep initial SSR props on transient network error
      }
    }
    hydrateLatest();
    return () => {
      active = false;
    };
  }, []);

  async function handleTestConnection() {
    userInteractedRef.current = true;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/admin/caddy/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminUrl, filePath }),
      });
      const data = await res.json().catch(() => ({}));

      if (data.file) setFileInfo(data.file);
      if ('baseReadError' in data) {
        setBaseReadError(data.baseReadError || null);
      }
      if (typeof data.activeRoutesCount === 'number') {
        setActiveRoutesCount(data.activeRoutesCount);
      }

      let fileNote = '';
      if (data.baseReadError) {
        fileNote = data.baseReadError;
      } else if (data.file?.exists) {
        if (!editorDirty && typeof data.baseCaddyfile === 'string') {
          setBaseCaddyfile(data.baseCaddyfile);
          setSavedBaseCaddyfile(data.baseCaddyfile);
          if (typeof data.compiledPreview === 'string') {
            setCompiledPreview(data.compiledPreview);
          }
          fileNote = `Loaded Base Caddyfile from ${data.file.path}.`;
        } else if (editorDirty) {
          fileNote = `Found Caddyfile at ${data.file.path} (kept your unsaved editor edits).`;
        }
      } else if (data.file && !data.file.exists) {
        if (!editorDirty && typeof data.baseCaddyfile === 'string') {
          setBaseCaddyfile(data.baseCaddyfile);
          setSavedBaseCaddyfile(data.baseCaddyfile);
          if (typeof data.compiledPreview === 'string') {
            setCompiledPreview(data.compiledPreview);
          }
        }
        fileNote = `No Caddyfile found at ${data.file.path} yet.`;
      }

      const apiOk = res.ok && data.ok;
      setTestResult({
        ok: apiOk,
        message: data.message || data.error || 'Test failed.',
        fileNote,
        fileError: Boolean(data.baseReadError),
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

  async function handleSaveSettings(e) {
    e.preventDefault();
    userInteractedRef.current = true;
    setSavingSettings(true);
    setSettingsResult(null);
    try {
      const res = await fetch('/api/admin/caddy', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled,
          adminUrl,
          filePath,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        setSettingsResult({
          ok: false,
          message: data.error || 'Failed to save Caddy integration settings.',
        });
        return;
      }

      if (data.settings) {
        const next = {
          enabled: Boolean(data.settings.enabled),
          adminUrl: data.settings.adminUrl || 'http://caddy:2019',
          filePath: data.settings.filePath || '/etc/caddy/Caddyfile',
        };
        setSavedSettings(next);
        setEnabled(next.enabled);
        setAdminUrl(next.adminUrl);
        setFilePath(next.filePath);
      }

      if (data.file) setFileInfo(data.file);
      setBaseReadError(data.baseReadError || null);
      if (typeof data.activeRoutesCount === 'number') {
        setActiveRoutesCount(data.activeRoutesCount);
      }

      let message = 'Caddy integration settings saved.';
      if (editorDirty) {
        message =
          'Caddy integration settings saved (your unsaved editor changes were left untouched).';
      } else {
        if (typeof data.baseCaddyfile === 'string') {
          setBaseCaddyfile(data.baseCaddyfile);
          setSavedBaseCaddyfile(data.baseCaddyfile);
        }
        if (typeof data.compiledPreview === 'string') {
          setCompiledPreview(data.compiledPreview);
        }
        if (data.baseReadError) {
          message = `Caddy integration settings saved, but the Caddyfile could not be read: ${data.baseReadError}`;
        } else if (data.file?.exists) {
          message = `Caddy integration settings saved and Base Caddyfile loaded from ${data.file.path}.`;
        } else if (data.file) {
          message = `Caddy integration settings saved. No Caddyfile found at ${data.file.path} yet.`;
        }
      }

      setSettingsResult({
        ok: true,
        message,
      });
    } catch {
      setSettingsResult({
        ok: false,
        message: 'Network error while saving Caddy integration settings.',
      });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleLoadFromDisk() {
    userInteractedRef.current = true;
    setLoadingFile(true);
    setEditorResult(null);
    try {
      const res = await fetch('/api/admin/caddy', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEditorResult({
          ok: false,
          message: data.error || 'Failed to read Caddyfile from disk.',
        });
        return;
      }

      if (data.file) setFileInfo(data.file);
      setBaseReadError(data.baseReadError || null);
      if (typeof data.activeRoutesCount === 'number') {
        setActiveRoutesCount(data.activeRoutesCount);
      }
      if (typeof data.baseCaddyfile === 'string') {
        setBaseCaddyfile(data.baseCaddyfile);
        setSavedBaseCaddyfile(data.baseCaddyfile);
      }
      if (typeof data.compiledPreview === 'string') {
        setCompiledPreview(data.compiledPreview);
      }

      if (data.baseReadError) {
        setEditorResult({
          ok: false,
          message: data.baseReadError,
        });
      } else if (data.file?.exists) {
        setEditorResult({
          ok: true,
          message: `Loaded Base Caddyfile from ${data.file.path}.`,
        });
      } else {
        setEditorResult({
          ok: false,
          message: `No Caddyfile found at ${data.file?.path || savedSettings.filePath}.`,
        });
      }
    } catch {
      setEditorResult({
        ok: false,
        message: 'Network error while reading Caddyfile from disk.',
      });
    } finally {
      setLoadingFile(false);
    }
  }

  async function handleSaveCaddyfile() {
    userInteractedRef.current = true;
    if (filePath.trim() !== savedSettings.filePath) {
      setEditorResult({
        ok: false,
        message:
          'You have an unsaved Caddyfile Path change above. Click "Save Integration" first so changes are written to the intended file.',
      });
      return;
    }

    setSavingFile(true);
    setEditorResult(null);
    try {
      const res = await fetch('/api/admin/caddy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_file',
          baseCaddyfile,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        setEditorResult({
          ok: false,
          message: data.error || 'Failed to save Caddyfile to disk.',
          errors: data.errors || [],
          warnings: data.warnings || [],
        });
        if (data.file) setFileInfo(data.file);
        return;
      }

      if (typeof data.baseCaddyfile === 'string') {
        setBaseCaddyfile(data.baseCaddyfile);
        setSavedBaseCaddyfile(data.baseCaddyfile);
      }
      if (typeof data.compiledPreview === 'string') {
        setCompiledPreview(data.compiledPreview);
      }
      if (typeof data.activeRoutesCount === 'number') {
        setActiveRoutesCount(data.activeRoutesCount);
      }
      if (data.file) setFileInfo(data.file);
      setBaseReadError(null);

      setEditorResult({
        ok: true,
        message: data.written
          ? `Caddyfile saved to ${data.file?.path || savedSettings.filePath} (${data.activeRoutesCount} managed ${data.activeRoutesCount === 1 ? 'route' : 'routes'}). Caddy was not reloaded.`
          : 'Caddyfile on disk is already up to date (Caddy was not reloaded).',
        warnings: data.warnings || [],
      });
    } catch {
      setEditorResult({
        ok: false,
        message: 'Network error while saving Caddyfile.',
      });
    } finally {
      setSavingFile(false);
    }
  }

  async function handleReloadCaddy() {
    userInteractedRef.current = true;
    if (pathOrUrlDirty) {
      setEditorResult({
        ok: false,
        message:
          'You have unsaved Caddy Admin API URL or Caddyfile Path changes above. Click "Save Integration" first before reloading Caddy.',
      });
      return;
    }

    setReloading(true);
    setEditorResult(null);
    try {
      const res = await fetch('/api/admin/caddy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reload' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        setEditorResult({
          ok: false,
          message: data.error || 'Failed to reload Caddy.',
          errors: data.errors || [],
          warnings: data.warnings || [],
        });
        if (data.file) setFileInfo(data.file);
        return;
      }

      if (data.file) setFileInfo(data.file);
      setBaseReadError(null);
      if (typeof data.activeRoutesCount === 'number') {
        setActiveRoutesCount(data.activeRoutesCount);
      }
      if (typeof data.compiledPreview === 'string') {
        setCompiledPreview(data.compiledPreview);
      }
      if (!editorDirty && typeof data.baseCaddyfile === 'string') {
        setBaseCaddyfile(data.baseCaddyfile);
        setSavedBaseCaddyfile(data.baseCaddyfile);
      }

      setEditorResult({
        ok: true,
        message: editorDirty
          ? `Caddy validated and reloaded from disk (${data.activeRoutesCount} active routes). Note: your unsaved editor edits were not included—click "Save Caddyfile" first, then "Reload Caddy".`
          : `Caddy validated and reloaded (${data.activeRoutesCount} active routes).`,
        warnings: data.warnings || [],
      });
    } catch {
      setEditorResult({
        ok: false,
        message: 'Network error while reloading Caddy.',
      });
    } finally {
      setReloading(false);
    }
  }

  const fileStatusBadge = (() => {
    if (baseReadError || fileInfo?.isDirectory) {
      return {
        label: fileInfo?.isDirectory ? 'Path is a directory' : 'Read error',
        className: 'border-red-900/70 bg-red-950/50 text-red-300',
      };
    }
    if (fileInfo && !fileInfo.exists) {
      return {
        label: 'File not found',
        className: 'border-amber-900/70 bg-amber-950/40 text-amber-300',
      };
    }
    if (fileInfo?.exists && !fileInfo.writable) {
      return {
        label: 'Read-only',
        className: 'border-amber-900/70 bg-amber-950/40 text-amber-300',
      };
    }
    if (fileInfo?.exists) {
      return {
        label: savedBaseCaddyfile.trim() ? 'Loaded' : 'Empty file',
        className: 'border-emerald-900/70 bg-emerald-950/40 text-emerald-300',
      };
    }
    return null;
  })();

  const busyEditor = savingFile || reloading || loadingFile;

  return (
    <div className="space-y-6">
      {/* Card 1: Caddy Integration Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Enable Caddy Integration
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Automatically compile, validate (
              <code className="text-zinc-300">/adapt</code>), write, and
              live-reload (<code className="text-zinc-300">/load</code>) the
              single Caddyfile when apps change.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => {
              userInteractedRef.current = true;
              setEnabled((prev) => !prev);
            }}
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
                onChange={(e) => {
                  userInteractedRef.current = true;
                  setAdminUrl(e.target.value);
                }}
                placeholder="http://caddy:2019"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 focus:border-zinc-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testing || savingSettings}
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
              onChange={(e) => {
                userInteractedRef.current = true;
                setFilePath(e.target.value);
              }}
              placeholder="/etc/caddy/Caddyfile"
              className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 focus:border-zinc-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 pt-4">
          <p className="text-xs text-zinc-400">
            {integrationDirty ? (
              <span className="font-medium text-amber-300">
                Unsaved integration changes. Saving updates connection settings
                without modifying your Caddyfile.
              </span>
            ) : (
              'Saves the toggle, Admin API URL, and Caddyfile path without modifying the Caddyfile on disk.'
            )}
          </p>
          <button
            type="submit"
            disabled={savingSettings || testing}
            className="cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
          >
            {savingSettings ? 'Saving...' : 'Save Integration'}
          </button>
        </div>

        {testResult && (
          <div
            className={`mt-4 rounded-xl border px-4 py-2.5 text-xs ${
              testResult.ok
                ? 'border-emerald-900/70 bg-emerald-950/30 text-emerald-200'
                : 'border-red-900/70 bg-red-950/40 text-red-200'
            }`}
          >
            <p className="font-medium">{testResult.message}</p>
            {testResult.fileNote && (
              <p
                className={`mt-1 ${
                  testResult.fileError
                    ? 'text-red-300'
                    : testResult.ok
                      ? 'text-emerald-300/90'
                      : 'text-zinc-300'
                }`}
              >
                {testResult.fileNote}
              </p>
            )}
          </div>
        )}

        {settingsResult && (
          <div
            className={`mt-4 rounded-xl border px-4 py-2.5 text-xs ${
              settingsResult.ok
                ? 'border-emerald-900/70 bg-emerald-950/30 text-emerald-200'
                : 'border-red-900/70 bg-red-950/40 text-red-200'
            }`}
          >
            {settingsResult.message}
          </div>
        )}
      </form>

      {/* Card 2: Base Caddyfile Editor */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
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
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveCaddyfile}
              disabled={busyEditor}
              className="cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-100 hover:bg-zinc-700 disabled:opacity-60"
            >
              {savingFile ? 'Saving...' : 'Save Caddyfile'}
            </button>
            <button
              type="button"
              onClick={handleReloadCaddy}
              disabled={busyEditor}
              className="cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
            >
              {reloading ? 'Reloading...' : 'Reload Caddy'}
            </button>
          </div>
        </div>

        {/* File Path & Status Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800/90 bg-zinc-950/70 px-3.5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="truncate font-mono text-[11px] text-zinc-300">
              {fileInfo?.path || savedSettings.filePath}
            </span>
            {fileStatusBadge && (
              <span
                className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${fileStatusBadge.className}`}
              >
                {fileStatusBadge.label}
              </span>
            )}
            {editorDirty && (
              <span className="rounded-md border border-amber-900/70 bg-amber-950/40 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                Unsaved edits
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleLoadFromDisk}
            disabled={busyEditor}
            className="shrink-0 cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-50"
          >
            {loadingFile ? 'Loading...' : 'Load from Disk'}
          </button>
        </div>

        {baseReadError && (
          <div className="mt-3 rounded-xl border border-red-900/70 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
            {baseReadError}
          </div>
        )}

        {!baseReadError && fileInfo && !fileInfo.exists && (
          <div className="mt-3 rounded-xl border border-amber-900/60 bg-amber-950/25 px-4 py-2.5 text-xs text-amber-200">
            No file currently exists at{' '}
            <code className="font-mono">{fileInfo.path}</code>. Check your
            Caddyfile path (and Docker volume mount), or enter a base config
            below and click <span className="font-semibold">Save Caddyfile</span>{' '}
            to create it.
          </div>
        )}

        {editorResult && (
          <div
            className={`mt-4 rounded-xl border px-4 py-3 text-xs ${
              editorResult.ok
                ? 'border-emerald-900/70 bg-emerald-950/30 text-emerald-200'
                : 'border-red-900/70 bg-red-950/40 text-red-200'
            }`}
          >
            <p className="font-medium">{editorResult.message}</p>
            {editorResult.errors?.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-4 font-mono text-[11px]">
                {editorResult.errors.map((err, i) => (
                  <li key={i}>
                    {err.line ? `Line ${err.line}: ` : ''}
                    {err.message}
                  </li>
                ))}
              </ul>
            )}
            {editorResult.warnings?.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-4 font-mono text-[11px] text-amber-300">
                {editorResult.warnings.map((warn, i) => (
                  <li key={i}>
                    Warning{warn.line ? ` (Line ${warn.line})` : ''}:{' '}
                    {warn.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <textarea
          rows={14}
          value={baseCaddyfile}
          onChange={(e) => {
            userInteractedRef.current = true;
            setBaseCaddyfile(e.target.value);
          }}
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
    </div>
  );
}
