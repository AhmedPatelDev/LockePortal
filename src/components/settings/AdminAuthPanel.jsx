'use client';

import Link from 'next/link';
import { useState } from 'react';

export default function AdminAuthPanel({
  initialOidc,
  callbackUrl,
  isBootstrap = false,
  advancedMode = false,
}) {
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

  // Admin Secret Key rotation state
  const [currentVaultKey, setCurrentVaultKey] = useState('');
  const [newVaultKey, setNewVaultKey] = useState('');
  const [confirmVaultKey, setConfirmVaultKey] = useState('');
  const [showVaultKeys, setShowVaultKeys] = useState(false);
  const [savingVaultKey, setSavingVaultKey] = useState(false);
  const [vaultKeyError, setVaultKeyError] = useState('');
  const [vaultKeySaved, setVaultKeySaved] = useState(false);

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

  async function handleChangeVaultKey(e) {
    e.preventDefault();
    setSavingVaultKey(true);
    setVaultKeyError('');
    setVaultKeySaved(false);
    try {
      const res = await fetch('/api/admin/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'change',
          currentSecret: currentVaultKey,
          newSecret: newVaultKey,
          confirmSecret: confirmVaultKey,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setVaultKeyError(
          data.error || `Failed to update admin secret key (${res.status}).`
        );
        return;
      }
      setCurrentVaultKey('');
      setNewVaultKey('');
      setConfirmVaultKey('');
      setVaultKeySaved(true);
    } catch {
      setVaultKeyError('Network error updating admin secret key.');
    } finally {
      setSavingVaultKey(false);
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
                <a
                  href="/api/auth/login"
                  className="font-semibold text-zinc-50 underline underline-offset-4"
                >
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
                Single Sign-On Issuer URL{' '}
                <span className="text-red-400">*</span>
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
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Admin Secret Key (2nd-Layer Vault)
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Rotate the one-way hashed secret key protecting all Admin tabs
                and APIs. Rotating invalidates any other unlocked admin
                sessions.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowVaultKeys((prev) => !prev)}
              className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-700"
            >
              {showVaultKeys ? 'Hide Keys' : 'Show Keys'}
            </button>
          </div>

          {vaultKeyError && (
            <div className="mt-4 rounded-xl border border-red-900/70 bg-red-950/40 px-4 py-3 text-xs text-red-200">
              {vaultKeyError}
            </div>
          )}
          {vaultKeySaved && (
            <div className="mt-4 rounded-xl border border-emerald-900/70 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-200">
              Admin secret key updated. Other unlocked admin sessions have been
              invalidated.
            </div>
          )}

          <form onSubmit={handleChangeVaultKey} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300">
                Current Admin Secret Key
              </label>
              <input
                type={showVaultKeys ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentVaultKey}
                onChange={(e) => setCurrentVaultKey(e.target.value)}
                placeholder="Enter current secret key"
                className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  New Admin Secret Key
                </label>
                <input
                  type={showVaultKeys ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  value={newVaultKey}
                  onChange={(e) => setNewVaultKey(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300">
                  Confirm New Secret Key
                </label>
                <input
                  type={showVaultKeys ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirmVaultKey}
                  onChange={(e) => setConfirmVaultKey(e.target.value)}
                  placeholder="Re-enter new secret key"
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingVaultKey}
              className="cursor-pointer rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
            >
              {savingVaultKey ? 'Updating...' : 'Rotate Admin Secret Key'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
