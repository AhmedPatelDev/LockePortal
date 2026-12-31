'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import AppIcon from '@/components/AppIcon';
import PortalOverlay from '@/components/PortalOverlay';
import { POPULAR_ICONS } from '@/lib/icons';
import {
  extractLocalIpFromCaddyConfig,
  validateLocalIpInput,
} from '@/lib/localRedirect';

export default function AppEditorDrawer({
  app,
  containers = [],
  dockerAvailable = false,
  onClose,
  onSaved,
}) {
  const isEdit = Boolean(app?.id);
  const [name, setName] = useState(app?.name || '');
  const [description, setDescription] = useState(app?.description || '');
  const [url, setUrl] = useState(app?.url || '');
  const [icon, setIcon] = useState(app?.icon || '');
  const [section, setSection] = useState(app?.section || 'portal');
  const [category, setCategory] = useState(app?.category || 'General');
  const [allowedGroupsText, setAllowedGroupsText] = useState(
    Array.isArray(app?.allowed_groups) ? app.allowed_groups.join(', ') : ''
  );
  const [enabled, setEnabled] = useState(
    app ? app.enabled !== false : true
  );
  const [healthCheckUrl, setHealthCheckUrl] = useState(
    app?.health_check_url || ''
  );
  const [healthCheckEnabled, setHealthCheckEnabled] = useState(
    app ? app.health_check_enabled !== false : true
  );
  const [caddyEnabled, setCaddyEnabled] = useState(Boolean(app?.caddy_enabled));
  const [caddyConfig, setCaddyConfig] = useState(app?.caddy_config || '');
  const [redirectLocally, setRedirectLocally] = useState(
    Boolean(app?.redirect_locally)
  );
  const [localIp, setLocalIp] = useState(app?.local_ip || '');
  const [localIpAutoStatus, setLocalIpAutoStatus] = useState('');

  const localIpValidation = useMemo(
    () =>
      redirectLocally
        ? validateLocalIpInput(localIp)
        : { ok: true, url: '', error: '' },
    [redirectLocally, localIp]
  );

  const [showIconPicker, setShowIconPicker] = useState(false);
  const [showDockerDropdown, setShowDockerDropdown] = useState(false);
  const [dockerCursor, setDockerCursor] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const healthInputRef = useRef(null);

  const isDockerPrefix = /^docker:\/\//i.test(healthCheckUrl.trim());
  const dockerQuery = isDockerPrefix
    ? healthCheckUrl.trim().replace(/^docker:\/\//i, '').toLowerCase()
    : '';

  const matchingContainers = useMemo(() => {
    if (!isDockerPrefix || containers.length === 0) return [];
    const list = dockerQuery
      ? containers.filter((c) => c.name.toLowerCase().includes(dockerQuery))
      : containers;
    return list.slice(0, 12);
  }, [isDockerPrefix, dockerQuery, containers]);

  useEffect(() => {
    setDockerCursor(0);
  }, [dockerQuery, matchingContainers.length]);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !showDockerDropdown) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, showDockerDropdown]);

  function selectContainer(containerName) {
    setHealthCheckUrl(`docker://${containerName}`);
    setShowDockerDropdown(false);
  }

  function handleHealthKeyDown(e) {
    if (!showDockerDropdown || matchingContainers.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setDockerCursor((prev) => (prev + 1) % matchingContainers.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setDockerCursor(
        (prev) =>
          (prev - 1 + matchingContainers.length) % matchingContainers.length
      );
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      const chosen = matchingContainers[dockerCursor];
      if (chosen) selectContainer(chosen.name);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setShowDockerDropdown(false);
    }
  }

  function handleRedirectLocallyChange(checked) {
    setRedirectLocally(checked);
    setError('');
    if (checked) {
      setCaddyEnabled(false);
      const currentValid = localIp.trim() && validateLocalIpInput(localIp).ok;
      if (!currentValid) {
        const parsed = extractLocalIpFromCaddyConfig(caddyConfig);
        if (parsed) {
          setLocalIp(parsed);
          setLocalIpAutoStatus('parsed');
        } else {
          setLocalIpAutoStatus('not_found');
        }
      } else {
        setLocalIpAutoStatus('');
      }
    } else {
      setLocalIpAutoStatus('');
    }
  }

  function handleReparseFromCaddy() {
    setError('');
    const parsed = extractLocalIpFromCaddyConfig(caddyConfig);
    if (parsed) {
      setLocalIp(parsed);
      setLocalIpAutoStatus('parsed');
    } else {
      setLocalIpAutoStatus('not_found');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (redirectLocally && !localIpValidation.ok) {
      setError(
        localIpAutoStatus === 'not_found' && !localIp.trim()
          ? 'Could not parse a local IP from the Caddy block. Enter a valid local IP address (e.g. 10.0.0.4:8096) to continue.'
          : localIpValidation.error
      );
      return;
    }

    setSaving(true);

    const payload = {
      name,
      description,
      url,
      icon,
      section,
      category,
      allowed_groups: allowedGroupsText,
      enabled,
      health_check_url: healthCheckUrl,
      health_check_enabled: healthCheckEnabled,
      redirect_locally: redirectLocally,
      local_ip: localIp.trim(),
      caddy_enabled: redirectLocally ? false : caddyEnabled,
      caddy_config: caddyConfig,
    };

    try {
      const endpoint = isEdit
        ? `/api/admin/apps/${app.id}`
        : '/api/admin/apps';
      const method = isEdit ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || `Failed to save (${res.status}).`);
        return;
      }

      onSaved(data.app);
    } catch {
      setError('Network error while saving app.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <PortalOverlay>
      <div
        className="lp-modal-backdrop fixed inset-0 z-50 flex h-dvh w-screen justify-end bg-black/70 backdrop-blur-xs"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="lp-drawer-panel flex h-full w-full max-w-2xl flex-col border-l border-zinc-800 bg-zinc-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              {isEdit ? `Edit ${app.name}` : 'Add App / Service'}
            </h2>
            <p className="text-xs text-zinc-400">
              Identity, target health check, and Caddy reverse proxy block
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
          >
            Close
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-6 overflow-y-auto px-6 py-6"
        >
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-900/70 bg-red-950/40 px-4 py-3 text-xs text-red-200"
            >
              {error}
            </div>
          )}

          {/* Section 1: Identity & Access */}
          <div className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  1. Identity &amp; Access
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {enabled
                    ? 'Visible in Portal/Services with active health checks and Caddy routes.'
                    : 'Disabled: hidden from Portal/Services with health checks & Caddy routes paused (settings preserved).'}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-medium text-zinc-400">
                  {enabled ? 'Enabled' : 'Disabled'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-label="Enable App or Service"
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
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Name <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Jellyfin"
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Section
                </label>
                <select
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-600 focus:outline-none"
                >
                  <option value="portal">Portal</option>
                  <option value="services">Services</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Category
                </label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Media"
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Allowed Single Sign-On Groups
                </label>
                <input
                  type="text"
                  value={allowedGroupsText}
                  onChange={(e) => setAllowedGroupsText(e.target.value)}
                  placeholder="Empty = all users (e.g. admins, media)"
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300">
                Description
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Self-hosted media server"
                className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-zinc-300">
                  Icon (`di:slug`, `si:slug`, `lucide:slug`, or URL)
                </label>
                <button
                  type="button"
                  onClick={() => setShowIconPicker((prev) => !prev)}
                  className="cursor-pointer text-xs font-medium text-zinc-400 underline underline-offset-4 hover:text-zinc-200"
                >
                  {showIconPicker ? 'Hide Quick Picker' : 'Browse Popular Icons'}
                </button>
              </div>
              <div className="mt-1.5 flex items-center gap-3">
                <AppIcon icon={icon} name={name || 'App'} size="md" />
                <input
                  type="text"
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  placeholder="di:jellyfin"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
                />
              </div>
              {showIconPicker && (
                <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3 sm:grid-cols-4">
                  {POPULAR_ICONS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => {
                        setIcon(item.value);
                        setShowIconPicker(false);
                      }}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-900/60 px-2 py-1.5 text-left text-xs text-zinc-300 hover:border-zinc-600 hover:text-zinc-100"
                    >
                      <AppIcon icon={item.value} name={item.label} size="sm" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Section 2: Target & Health Check */}
          <div className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  2. Target &amp; Health Check
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {healthCheckEnabled
                    ? 'Health polling runs automatically when a target is set.'
                    : 'Health check paused (saved target is preserved).'}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-medium text-zinc-400">
                  {healthCheckEnabled ? 'Health Check On' : 'Health Check Off'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-label="Enable Health Check"
                  aria-checked={healthCheckEnabled}
                  onClick={() => setHealthCheckEnabled((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
                    healthCheckEnabled
                      ? 'border-emerald-500/60 bg-emerald-600'
                      : 'border-zinc-700 bg-zinc-800'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                      healthCheckEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300">
                Target URL <span className="text-red-400">*</span>
              </label>
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://jellyfin.example.com"
                className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
              />
            </div>

            <div className="space-y-3 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3.5">
              <label
                htmlFor="redirect-locally"
                className="flex cursor-pointer items-start gap-2.5"
              >
                <input
                  id="redirect-locally"
                  type="checkbox"
                  checked={redirectLocally}
                  onChange={(e) =>
                    handleRedirectLocallyChange(e.target.checked)
                  }
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-zinc-700 bg-zinc-950 accent-amber-500"
                />
                <span className="min-w-0">
                  <span className="block text-xs font-medium text-zinc-200">
                    Redirect locally
                  </span>
                  <span className="mt-0.5 block text-[11px] text-zinc-500">
                    Turns off the Caddy block for this app and redirects the
                    portal shortcut to the local IP instead.
                  </span>
                </span>
              </label>

              {redirectLocally && (
                <div className="space-y-1.5 border-t border-zinc-800/80 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="local-ip-input"
                      className="block text-xs font-medium text-zinc-300"
                    >
                      Local IP <span className="text-red-400">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleReparseFromCaddy}
                      className="cursor-pointer font-mono text-[11px] text-sky-400 hover:text-sky-300"
                    >
                      Parse from Caddy
                    </button>
                  </div>
                  <input
                    id="local-ip-input"
                    type="text"
                    required={redirectLocally}
                    value={localIp}
                    onChange={(e) => {
                      setLocalIp(e.target.value);
                      if (localIpAutoStatus) setLocalIpAutoStatus('');
                    }}
                    placeholder="http://10.0.0.4:8096 or 10.0.0.4:8096"
                    className={`w-full rounded-xl border bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none ${
                      !localIpValidation.ok
                        ? 'border-red-700/80 focus:border-red-500'
                        : 'border-zinc-800 focus:border-zinc-600'
                    }`}
                  />
                  {!localIpValidation.ok ? (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-900/70 bg-red-950/40 px-3 py-2 text-[11px] text-red-200"
                    >
                      {localIpAutoStatus === 'not_found' && !localIp.trim()
                        ? 'Could not parse a local IP from the Caddy block. Enter a valid local IP address (e.g. 10.0.0.4:8096) to continue.'
                        : localIpValidation.error}
                    </div>
                  ) : localIpAutoStatus === 'parsed' ? (
                    <p className="text-[11px] text-emerald-400">
                      Parsed from Caddy block — portal shortcut will open{' '}
                      <code className="font-mono text-emerald-300">
                        {localIpValidation.url}
                      </code>
                      .
                    </p>
                  ) : (
                    <p className="text-[11px] text-zinc-400">
                      Portal shortcut will open{' '}
                      <code className="font-mono text-zinc-200">
                        {localIpValidation.url}
                      </code>
                      . Caddy block will be turned off.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="relative">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-zinc-300">
                  Health Check URL
                </label>
                {dockerAvailable && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!isDockerPrefix) setHealthCheckUrl('docker://');
                      setShowDockerDropdown(true);
                      healthInputRef.current?.focus();
                    }}
                    className="cursor-pointer font-mono text-[11px] text-emerald-400 hover:text-emerald-300"
                  >
                    + docker:// container ({containers.length})
                  </button>
                )}
              </div>

              <input
                ref={healthInputRef}
                type="text"
                value={healthCheckUrl}
                onChange={(e) => {
                  const val = e.target.value;
                  setHealthCheckUrl(val);
                  setShowDockerDropdown(/^docker:\/\//i.test(val.trim()));
                }}
                onFocus={() => {
                  if (isDockerPrefix) setShowDockerDropdown(true);
                }}
                onBlur={() => {
                  setTimeout(() => setShowDockerDropdown(false), 150);
                }}
                onKeyDown={handleHealthKeyDown}
                placeholder="http://192.168.1.10:8096 or docker://jellyfin"
                className={`mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs placeholder-zinc-600 focus:border-zinc-600 focus:outline-none ${
                  healthCheckEnabled ? 'text-zinc-100' : 'text-zinc-500'
                }`}
              />

              {showDockerDropdown && matchingContainers.length > 0 && (
                <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-zinc-700 bg-zinc-900 py-1 shadow-2xl">
                  {matchingContainers.map((c, idx) => (
                    <button
                      key={c.name}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        selectContainer(c.name);
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs ${
                        idx === dockerCursor
                          ? 'bg-zinc-800 text-white'
                          : 'text-zinc-300 hover:bg-zinc-800/60'
                      }`}
                    >
                      <span className="font-mono font-medium">
                        docker://{c.name}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                          c.state === 'running'
                            ? 'bg-emerald-950 text-emerald-300'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {c.state}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <p className="mt-1.5 text-[11px] text-zinc-500">
                Supports <code className="text-zinc-400">http(s)://...</code> or{' '}
                <code className="text-zinc-400">docker://container_name</code>.
                Use Up/Down/Enter/Tab to select a container.
              </p>
            </div>
          </div>

          {/* Section 3: Caddy Reverse Proxy */}
          <div className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  3. Caddy Reverse Proxy
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {redirectLocally
                    ? 'Turned off while "Redirect locally" is enabled (saved block is preserved).'
                    : 'Compiled directly into the single managed Caddyfile when Caddy integration is enabled.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Enable Caddy Reverse Proxy"
                aria-checked={redirectLocally ? false : caddyEnabled}
                disabled={redirectLocally}
                onClick={() => {
                  if (!redirectLocally) setCaddyEnabled((prev) => !prev);
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  !redirectLocally && caddyEnabled
                    ? 'cursor-pointer border-emerald-500/60 bg-emerald-600'
                    : 'cursor-pointer border-zinc-700 bg-zinc-800'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                    !redirectLocally && caddyEnabled
                      ? 'translate-x-5'
                      : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-zinc-300">
                  Raw Caddy Site Block
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setCaddyEnabled(false);
                    setCaddyConfig('');
                  }}
                  className="cursor-pointer text-xs text-red-400 hover:text-red-300"
                >
                  Clear Route
                </button>
              </div>
              <textarea
                rows={5}
                value={caddyConfig}
                onChange={(e) => setCaddyConfig(e.target.value)}
                placeholder={`jellyfin.example.com {\n  reverse_proxy jellyfin:8096\n}`}
                spellCheck={false}
                className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-100 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || (redirectLocally && !localIpValidation.ok)}
              className="cursor-pointer rounded-xl bg-zinc-100 px-5 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create App'}
            </button>
          </div>
        </form>
      </div>
    </div>
    </PortalOverlay>
  );
}
