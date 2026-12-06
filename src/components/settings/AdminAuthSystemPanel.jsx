'use client';

import Link from 'next/link';
import { useState } from 'react';

const SEARCH_PRESETS = [
  {
    label: 'DuckDuckGo',
    url: 'https://duckduckgo.com/',
    param: 'q',
    icon: 'si:duckduckgo',
  },
  {
    label: 'Google',
    url: 'https://www.google.com/search',
    param: 'q',
    icon: 'si:google',
  },
  {
    label: 'Brave Search',
    url: 'https://search.brave.com/search',
    param: 'q',
    icon: 'si:brave',
  },
  {
    label: 'Kagi',
    url: 'https://kagi.com/search',
    param: 'q',
    icon: 'si:kagi',
  },
];

export default function AdminAuthSystemPanel({
  initialOidc,
  initialSystem,
  callbackUrl,
  isBootstrap,
  advancedMode = false,
}) {
  // OIDC state
  const [issuerUrl, setIssuerUrl] = useState(initialOidc?.issuerUrl || '');
  const [clientId, setClientId] = useState(initialOidc?.clientId || '');
  const [clientSecret, setClientSecret] = useState('');
  const [hasClientSecret, setHasClientSecret] = useState(
    Boolean(initialOidc?.hasClientSecret)
  );
  const [clearClientSecret, setClearClientSecret] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [adminGroup, setAdminGroup] = useState(initialOidc?.adminGroup || '');
  const [scopes, setScopes] = useState(
    initialOidc?.scopes || 'openid profile email groups'
  );
  const [copied, setCopied] = useState(false);
  const [savingOidc, setSavingOidc] = useState(false);
  const [oidcError, setOidcError] = useState('');
  const [oidcSaved, setOidcSaved] = useState(false);

  // Global search & weather state
  const [searchUrl, setSearchUrl] = useState(
    initialSystem?.search_engine_url || 'https://duckduckgo.com/'
  );
  const [searchParam, setSearchParam] = useState(
    initialSystem?.search_query_param || 'q'
  );
  const [searchLabel, setSearchLabel] = useState(
    initialSystem?.search_label || 'DuckDuckGo'
  );
  const [searchIcon, setSearchIcon] = useState(
    initialSystem?.search_icon || 'si:duckduckgo'
  );
  const [weatherLat, setWeatherLat] = useState(
    initialSystem?.weather_lat || ''
  );
  const [weatherLon, setWeatherLon] = useState(
    initialSystem?.weather_lon || ''
  );
  const [weatherUnit, setWeatherUnit] = useState(
    initialSystem?.weather_unit || 'C'
  );
  const [placeQuery, setPlaceQuery] = useState('');
  const [places, setPlaces] = useState([]);
  const [savingSystem, setSavingSystem] = useState(false);
  const [systemStatus, setSystemStatus] = useState('');
  const [systemError, setSystemError] = useState('');

  // Custom browser tab icon state
  const [siteIconInput, setSiteIconInput] = useState(
    initialSystem?.site_icon === 'upload'
      ? ''
      : initialSystem?.site_icon || ''
  );
  const [siteIconMode, setSiteIconMode] = useState(
    initialSystem?.site_icon || ''
  );
  const [siteIconPreview, setSiteIconPreview] = useState(
    initialSystem?.site_icon_updated_at
      ? `/api/site-icon?v=${encodeURIComponent(initialSystem.site_icon_updated_at)}`
      : '/api/site-icon'
  );
  const [savingIcon, setSavingIcon] = useState(false);
  const [iconStatus, setIconStatus] = useState('');
  const [iconError, setIconError] = useState('');

  // Backup import state
  const [importing, setImporting] = useState(false);
  const [backupMsg, setBackupMsg] = useState('');
  const [backupErr, setBackupErr] = useState('');

  async function handleCopyCallback() {
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const input = document.createElement('input');
      input.value = callbackUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  async function handleSaveOidc(e) {
    e.preventDefault();
    setSavingOidc(true);
    setOidcError('');
    setOidcSaved(false);

    try {
      const res = await fetch('/api/settings/oidc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issuerUrl,
          clientId,
          clientSecret,
          clearClientSecret,
          adminGroup,
          scopes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setOidcError(
          data.error || `Failed to save Single Sign-On (${res.status}).`
        );
        return;
      }
      if (data.config) {
        setHasClientSecret(Boolean(data.config.hasClientSecret));
      }
      setClientSecret('');
      setClearClientSecret(false);
      setOidcSaved(true);
    } catch {
      setOidcError('Network error saving Single Sign-On settings.');
    } finally {
      setSavingOidc(false);
    }
  }

  async function handlePlaceSearch() {
    if (!placeQuery.trim()) return;
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(placeQuery.trim())}&count=5&format=json`
      );
      const data = await res.json();
      setPlaces(Array.isArray(data?.results) ? data.results : []);
    } catch {
      setPlaces([]);
    }
  }

  async function handleSaveSystem(e) {
    e.preventDefault();
    setSavingSystem(true);
    setSystemError('');
    setSystemStatus('');
    try {
      const res = await fetch('/api/admin/system', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          search_engine_url: searchUrl,
          search_query_param: searchParam,
          search_label: searchLabel,
          search_icon: searchIcon,
          weather_lat: weatherLat,
          weather_lon: weatherLon,
          weather_unit: weatherUnit,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSystemError(data.error || 'Failed to save system defaults.');
        return;
      }
      setSystemStatus('Search engine & weather defaults saved.');
    } catch {
      setSystemError('Network error saving system defaults.');
    } finally {
      setSavingSystem(false);
    }
  }

  async function handleImportFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setBackupMsg('');
    setBackupErr('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/admin/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBackupErr(data.error || 'Backup import failed.');
        return;
      }
      setBackupMsg(
        `Imported ${data.appsCount} apps/services and ${data.widgetsCount} dashboard widgets.`
      );
    } catch {
      setBackupErr('Selected file is not valid backup JSON.');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  }

  function syncDocumentFavicon(url) {
    if (typeof document === 'undefined' || !url) return;
    const links = document.querySelectorAll(
      'link[rel="icon"], link[rel="shortcut icon"]'
    );
    if (links.length === 0) {
      const link = document.createElement('link');
      link.rel = 'icon';
      link.href = url;
      document.head.appendChild(link);
    } else {
      links.forEach((el) => {
        el.setAttribute('href', url);
      });
    }
  }

  async function handleSaveSiteIcon(e) {
    e.preventDefault();
    setSavingIcon(true);
    setIconError('');
    setIconStatus('');
    try {
      const res = await fetch('/api/admin/site-icon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ icon: siteIconInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setIconError(data.error || 'Failed to update browser tab icon.');
        return;
      }
      const nextMode = data.system?.site_icon || '';
      setSiteIconMode(nextMode);
      setSiteIconInput(nextMode === 'upload' ? '' : nextMode);
      if (data.previewUrl) {
        setSiteIconPreview(data.previewUrl);
        syncDocumentFavicon(data.previewUrl);
      }
      setIconStatus(
        nextMode ? 'Browser tab icon updated.' : 'Reset to default icon.'
      );
    } catch {
      setIconError('Network error saving browser tab icon.');
    } finally {
      setSavingIcon(false);
    }
  }

  async function handleUploadSiteIcon(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSavingIcon(true);
    setIconError('');
    setIconStatus('');
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/admin/site-icon', {
        method: 'POST',
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setIconError(data.error || 'Failed to upload browser tab icon.');
        return;
      }
      setSiteIconMode('upload');
      setSiteIconInput('');
      if (data.previewUrl) {
        setSiteIconPreview(data.previewUrl);
        syncDocumentFavicon(data.previewUrl);
      }
      setIconStatus(`Uploaded "${file.name}" as browser tab icon.`);
    } catch {
      setIconError('Network error uploading browser tab icon.');
    } finally {
      setSavingIcon(false);
      e.target.value = '';
    }
  }

  async function handleResetSiteIcon() {
    setSavingIcon(true);
    setIconError('');
    setIconStatus('');
    try {
      const res = await fetch('/api/admin/site-icon', { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setIconError(data.error || 'Failed to reset browser tab icon.');
        return;
      }
      setSiteIconMode('');
      setSiteIconInput('');
      if (data.previewUrl) {
        setSiteIconPreview(data.previewUrl);
        syncDocumentFavicon(data.previewUrl);
      }
      setIconStatus('Browser tab icon reset to default.');
    } catch {
      setIconError('Network error resetting browser tab icon.');
    } finally {
      setSavingIcon(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Single Sign-On Configuration */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <h3 className="text-sm font-semibold text-zinc-100">
          Single Sign-On Configuration
        </h3>
        <p className="mt-1 text-xs text-zinc-400">
          Authorization Code Flow with PKCE via OpenID Connect discovery.
        </p>

        <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/80 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              Redirect / Callback URL
            </span>
            <button
              type="button"
              onClick={handleCopyCallback}
              className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
            >
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <p className="mt-2 break-all font-mono text-xs text-zinc-200">
            {callbackUrl}
          </p>
        </div>

        {oidcError && (
          <div className="mt-4 rounded-xl border border-red-900/70 bg-red-950/40 px-4 py-3 text-xs text-red-200">
            {oidcError}
          </div>
        )}
        {oidcSaved && (
          <div className="mt-4 rounded-xl border border-emerald-900/70 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-200">
            <p className="font-medium">Single Sign-On configuration saved.</p>
            <div className="mt-2 flex gap-4">
              <Link href="/" className="underline underline-offset-4">
                Return to Portal
              </Link>
              {isBootstrap && (
                <a href="/api/auth/login" className="font-semibold text-zinc-50 underline underline-offset-4">
                  Sign in with Single Sign-On now
                </a>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleSaveOidc} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-zinc-300">
                Single Sign-On Issuer URL <span className="text-red-400">*</span>
              </label>
              <input
                type="url"
                required
                value={issuerUrl}
                onChange={(e) => setIssuerUrl(e.target.value)}
                placeholder="https://auth.example.com"
                className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300">
                Client ID <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                required
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="lockeportal"
                className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-zinc-300">
                Client Secret
              </label>
              {hasClientSecret && !clearClientSecret && (
                <span className="rounded bg-emerald-950 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                  Saved (encrypted)
                </span>
              )}
            </div>
            <div className="relative mt-1.5">
              <input
                type={showSecret ? 'text' : 'password'}
                disabled={clearClientSecret}
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                placeholder={
                  hasClientSecret
                    ? 'Leave blank to keep existing secret'
                    : 'Optional for public PKCE clients'
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 pr-16 text-sm text-zinc-100 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowSecret((p) => !p)}
                className="absolute inset-y-1.5 right-1.5 cursor-pointer rounded px-2 text-xs text-zinc-400 hover:text-zinc-200"
              >
                {showSecret ? 'Hide' : 'Show'}
              </button>
            </div>
            {hasClientSecret && (
              <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
                <input
                  type="checkbox"
                  checked={clearClientSecret}
                  onChange={(e) => {
                    setClearClientSecret(e.target.checked);
                    if (e.target.checked) setClientSecret('');
                  }}
                  className="h-3.5 w-3.5 accent-zinc-200"
                />
                Clear saved secret
              </label>
            )}
          </div>

          <div
            className={`grid grid-cols-1 gap-4 ${
              advancedMode || isBootstrap ? 'sm:grid-cols-2' : ''
            }`}
          >
            <div>
              <label className="block text-xs font-medium text-zinc-300">
                Admin Group
              </label>
              <input
                type="text"
                value={adminGroup}
                onChange={(e) => setAdminGroup(e.target.value)}
                placeholder="admins"
                className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              />
            </div>
            {(advancedMode || isBootstrap) && (
              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Single Sign-On Scopes
                </label>
                <input
                  type="text"
                  value={scopes}
                  onChange={(e) => setScopes(e.target.value)}
                  placeholder="openid profile email groups"
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={savingOidc}
            className="cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
          >
            {savingOidc ? 'Saving...' : 'Save Single Sign-On Settings'}
          </button>
        </form>
      </div>

      {!isBootstrap && (
        <>
          {/* Browser Tab Icon (Favicon) */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  Browser Tab Icon (Favicon)
                </h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Customize the favicon served across all pages using an image URL, a Dashboard Icons slug, or an uploaded icon file.
                </p>
              </div>

              <div className="flex items-center gap-3">
                {/* Mock browser tab preview */}
                <div className="flex items-center gap-2 rounded-t-lg border border-b-0 border-zinc-700 bg-zinc-950 px-3 py-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={siteIconPreview}
                    alt="Active browser tab icon preview"
                    className="h-4 w-4 shrink-0 object-contain"
                  />
                  <span className="text-xs font-medium text-zinc-200">
                    Home
                  </span>
                </div>

                {/* Large preview tile */}
                <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={siteIconPreview}
                    alt="Tab icon preview"
                    className="h-7 w-7 object-contain"
                  />
                </div>
              </div>
            </div>

            {iconError && (
              <div className="rounded-xl border border-red-900/70 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
                {iconError}
              </div>
            )}
            {iconStatus && (
              <div className="rounded-xl border border-emerald-900/70 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200">
                {iconStatus}
              </div>
            )}

            <form onSubmit={handleSaveSiteIcon} className="space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-zinc-300">
                    Icon URL or Slug
                  </label>
                  <span className="font-mono text-[10px] text-zinc-500">
                    {siteIconMode === 'upload'
                      ? 'Active: Custom uploaded file'
                      : siteIconMode
                        ? `Active: ${siteIconMode}`
                        : 'Active: Default lock icon'}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={siteIconInput}
                    onChange={(e) => setSiteIconInput(e.target.value)}
                    placeholder="di:home-assistant, si:caddy, or https://example.com/favicon.png"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100"
                  />
                  <button
                    type="submit"
                    disabled={savingIcon}
                    className="shrink-0 cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
                  >
                    {savingIcon ? 'Saving...' : 'Save Icon'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] text-zinc-500">
                  Quick picks:
                </span>
                {[
                  'di:home-assistant',
                  'di:docker',
                  'di:proxmox',
                  'di:caddy',
                  'di:grafana',
                  'lucide:shield',
                ].map((slug) => (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => setSiteIconInput(slug)}
                    className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-[11px] text-zinc-300 hover:border-zinc-700"
                  >
                    {slug}
                  </button>
                ))}
              </div>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-4">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700">
                  {savingIcon ? 'Uploading...' : 'Upload Icon File'}
                  <input
                    type="file"
                    accept=".png,.svg,.ico,.webp,image/png,image/svg+xml,image/x-icon,image/vnd.microsoft.icon,image/webp"
                    disabled={savingIcon}
                    onChange={handleUploadSiteIcon}
                    className="hidden"
                  />
                </label>
                <span className="text-[11px] text-zinc-500">
                  Supports .png, .svg, .ico, .webp (max 256 KB)
                </span>
              </div>

              <button
                type="button"
                disabled={savingIcon || !siteIconMode}
                onClick={handleResetSiteIcon}
                className="cursor-pointer rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Reset to Default
              </button>
            </div>
          </div>

          {/* Global Web Search & Weather Defaults */}
          <form
            onSubmit={handleSaveSystem}
            className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-5"
          >
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Web Search &amp; Weather Defaults
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Fallback web search target and coordinates for the user Weather page widget.
              </p>
            </div>

            {systemError && (
              <div className="rounded-xl border border-red-900/70 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
                {systemError}
              </div>
            )}
            {systemStatus && (
              <div className="rounded-xl border border-emerald-900/70 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200">
                {systemStatus}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {SEARCH_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setSearchUrl(preset.url);
                    setSearchParam(preset.param);
                    setSearchLabel(preset.label);
                    setSearchIcon(preset.icon);
                  }}
                  className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1 text-xs text-zinc-300 hover:border-zinc-700"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className={advancedMode ? 'sm:col-span-2' : 'sm:col-span-3'}>
                <label className="block text-xs font-medium text-zinc-300">
                  Search Engine URL
                </label>
                <input
                  type="url"
                  value={searchUrl}
                  onChange={(e) => setSearchUrl(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100"
                />
              </div>
              {advancedMode && (
                <div>
                  <label className="block text-xs font-medium text-zinc-300">
                    Query Param &amp; Label
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="text"
                      value={searchParam}
                      onChange={(e) => setSearchParam(e.target.value)}
                      placeholder="q"
                      className="w-20 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100"
                    />
                    <input
                      type="text"
                      value={searchLabel}
                      onChange={(e) => setSearchLabel(e.target.value)}
                      placeholder="SearXNG"
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-zinc-800 pt-4">
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-xs font-medium text-zinc-300">
                    Lookup City Coordinates (Open-Meteo)
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="text"
                      value={placeQuery}
                      onChange={(e) => setPlaceQuery(e.target.value)}
                      placeholder="e.g. London"
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                    />
                    <button
                      type="button"
                      onClick={handlePlaceSearch}
                      className="cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs text-zinc-200 hover:bg-zinc-700"
                    >
                      Find
                    </button>
                  </div>
                </div>
                {advancedMode && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Latitude
                      </label>
                      <input
                        type="text"
                        value={weatherLat}
                        onChange={(e) => setWeatherLat(e.target.value)}
                        placeholder="51.5072"
                        className="mt-1.5 w-28 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Longitude
                      </label>
                      <input
                        type="text"
                        value={weatherLon}
                        onChange={(e) => setWeatherLon(e.target.value)}
                        placeholder="-0.1276"
                        className="mt-1.5 w-28 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100"
                      />
                    </div>
                  </>
                )}
                <div>
                  <label className="block text-xs font-medium text-zinc-300">
                    Default Unit
                  </label>
                  <select
                    value={weatherUnit}
                    onChange={(e) => setWeatherUnit(e.target.value)}
                    className="mt-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                  >
                    <option value="C">°C</option>
                    <option value="F">°F</option>
                  </select>
                </div>
              </div>

              {places.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {places.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setWeatherLat(String(p.latitude));
                        setWeatherLon(String(p.longitude));
                        setPlaces([]);
                      }}
                      className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-600"
                    >
                      {p.name}
                      {p.country ? `, ${p.country}` : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={savingSystem}
              className="cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
            >
              {savingSystem ? 'Saving...' : 'Save Search & Weather Defaults'}
            </button>
          </form>

          {/* JSON Backup Export & Import */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
            <h3 className="text-sm font-semibold text-zinc-100">
              SQLite JSON Backup &amp; Restore
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Export or restore all apps, services, dashboard widgets, and system settings as JSON (secrets are omitted from exports and preserved on matching widgets).
            </p>

            {backupErr && (
              <div className="mt-4 rounded-xl border border-red-900/70 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
                {backupErr}
              </div>
            )}
            {backupMsg && (
              <div className="mt-4 rounded-xl border border-emerald-900/70 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200">
                {backupMsg}
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <a
                href="/api/admin/backup"
                className="inline-flex items-center rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
              >
                Export JSON Backup
              </a>

              <label className="inline-flex cursor-pointer items-center rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200">
                {importing ? 'Importing...' : 'Import JSON Backup'}
                <input
                  type="file"
                  accept="application/json,.json"
                  disabled={importing}
                  onChange={handleImportFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
