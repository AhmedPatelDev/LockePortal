'use client';

import { useState } from 'react';
import LockIcon from '@/components/LockIcon';

export default function AdminVaultGate({
  configured = false,
  onUnlocked,
}) {
  const [secret, setSecret] = useState('');
  const [confirmSecret, setConfirmSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const action = configured ? 'unlock' : 'setup';
      const payload = configured
        ? { action, secret }
        : { action, secret, confirmSecret };

      const res = await fetch('/api/admin/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok) {
        setError(
          data.error ||
            (configured
              ? 'Failed to unlock admin area.'
              : 'Failed to set admin secret key.')
        );
        return;
      }

      setSecret('');
      setConfirmSecret('');
      onUnlocked?.({
        configured: Boolean(data.configured),
        unlocked: Boolean(data.unlocked),
        adminData: data.adminData || {},
      });
    } catch {
      setError('Network error communicating with Admin Security API.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg py-6">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-7 shadow-2xl">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-800/60 bg-amber-950/40 text-amber-200">
            <LockIcon className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">
              {configured
                ? 'Admin Secret Key Required'
                : 'Set Admin Secret Key'}
            </h2>
            <p className="text-xs text-zinc-400">
              {configured
                ? 'Enter your second-factor admin key to unlock admin settings.'
                : 'First-time setup: create a secret key to protect all admin panels.'}
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-zinc-800 bg-zinc-950/75 p-4 text-xs leading-relaxed text-zinc-300">
          {configured ? (
            <p>
              All administrative panels (Apps, Dashboard Integrations, Caddy,
              Docker, Authentication, and System) and their API endpoints stay
              locked server-side until verified.
            </p>
          ) : (
            <p>
              Your secret key is hashed one-way with salted{' '}
              <code className="text-zinc-200">scrypt</code> and encrypted at
              rest using AES-256-GCM. It can never be viewed or recovered—store
              it safely in your password manager.
            </p>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-900/70 bg-red-950/40 px-4 py-3 text-xs text-red-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300">
              Admin Secret Key
            </label>
            <div className="relative mt-1.5">
              <input
                type={showSecret ? 'text' : 'password'}
                required
                minLength={configured ? 1 : 8}
                maxLength={128}
                autoFocus
                autoComplete={configured ? 'current-password' : 'new-password'}
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder={
                  configured
                    ? 'Enter your admin secret key'
                    : 'Minimum 8 characters'
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 pr-16 text-sm text-zinc-100 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowSecret((prev) => !prev)}
                className="absolute inset-y-1.5 right-1.5 cursor-pointer rounded px-2 text-xs text-zinc-400 hover:text-zinc-200"
              >
                {showSecret ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {!configured && (
            <div>
              <label className="block text-xs font-medium text-zinc-300">
                Confirm Admin Secret Key
              </label>
              <input
                type={showSecret ? 'text' : 'password'}
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={confirmSecret}
                onChange={(e) => setConfirmSecret(e.target.value)}
                placeholder="Re-enter your admin secret key"
                className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full cursor-pointer rounded-xl bg-zinc-100 px-4 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-60"
          >
            {submitting
              ? configured
                ? 'Verifying...'
                : 'Hashing & Encrypting...'
              : configured
                ? 'Unlock Admin Settings'
                : 'Set Secret Key & Unlock'}
          </button>
        </form>
      </section>
    </div>
  );
}
