import Link from 'next/link';
import { redirect } from 'next/navigation';
import LockIcon from '@/components/LockIcon';
import PortalView from '@/components/PortalView';
import { canViewApp, sanitizeAppForUser } from '@/lib/auth';
import { resolveLandingTab } from '@/lib/dashboard';
import {
  getOidcConfig,
  getSystemSettings,
  getUserPreferences,
  listApps,
} from '@/lib/db';
import { getAppHealthMap } from '@/lib/health';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

const ERROR_MESSAGES = {
  oidc_not_configured:
    'Single Sign-On has not been configured yet. Complete setup in Settings first.',
  oidc_discovery_failed:
    'Unable to reach or validate the Single Sign-On provider discovery document.',
  invalid_state:
    'Your sign-in session expired or did not match the expected state. Please try again.',
  provider_error:
    'The identity provider declined or aborted the sign-in request.',
  auth_failed:
    'Authentication could not be completed while exchanging the authorization code.',
};

export default async function HomePage({ searchParams }) {
  const params = await searchParams;
  const oidcConfig = getOidcConfig();
  const session = await getSession();

  const errorCode = typeof params?.error === 'string' ? params.error : '';
  const errorDetail = typeof params?.detail === 'string' ? params.detail : '';
  const errorMessage = errorCode
    ? ERROR_MESSAGES[errorCode] || 'Authentication failed. Please try again.'
    : '';

  if (!oidcConfig.isConfigured) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 py-12">
        <section className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/90 p-8 shadow-2xl shadow-black/50">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-700/80 bg-zinc-800/80 text-zinc-100">
              <LockIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
                Initial Setup Required
              </h1>
              <p className="text-sm text-zinc-400">Single Sign-On Portal</p>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
            <p className="text-sm leading-relaxed text-zinc-300">
              No Single Sign-On provider has been configured yet. Configure your
              issuer URL, client credentials, and admin group to enable sign-in.
            </p>
          </div>

          <div className="mt-6">
            <Link
              href="/settings"
              className="inline-flex w-full items-center justify-center rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-medium text-zinc-950 transition hover:bg-zinc-200 focus:outline-none focus:ring-2 focus:ring-zinc-400 focus:ring-offset-2 focus:ring-offset-zinc-900"
            >
              Configure Single Sign-On
            </Link>
          </div>
        </section>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 py-12">
        <section className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/90 p-8 shadow-2xl shadow-black/50">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-700/80 bg-zinc-800/80 text-zinc-100 shadow-inner">
              <LockIcon className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight text-zinc-100">
              Sign In
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400">
              Authenticate with your Single Sign-On identity provider
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mt-6 rounded-xl border border-red-900/70 bg-red-950/40 px-4 py-3 text-sm text-red-200"
            >
              <p className="font-medium text-red-100">{errorMessage}</p>
              {errorDetail && (
                <p className="mt-1 break-words font-mono text-xs text-red-300/90">
                  {errorDetail}
                </p>
              )}
            </div>
          )}

          <div className="mt-7">
            <a
              href="/api/auth/login"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-100 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-200 focus:outline-none focus:ring-2 focus:ring-zinc-400 focus:ring-offset-2 focus:ring-offset-zinc-900"
            >
              <LockIcon className="h-4 w-4" />
              Sign in with Single Sign-On
            </a>
          </div>
        </section>
      </div>
    );
  }

  const preferences = getUserPreferences(session.sub);
  const landing = resolveLandingTab(preferences, session.isAdmin);
  if (landing === 'dashboard' && session.isAdmin) {
    redirect('/dashboard');
  }
  if (landing === 'bookmarks') {
    redirect('/bookmarks');
  }
  if (landing === 'rss') {
    redirect('/rss');
  }
  if (landing === 'services' && session.isAdmin) {
    redirect('/services');
  }

  const rawPortalApps = listApps({ section: 'portal', onlyEnabled: true }).filter(
    (app) => canViewApp(app, session)
  );
  const rawServiceApps = session.isAdmin
    ? listApps({ section: 'services', onlyEnabled: true })
    : [];

  const portalApps = rawPortalApps.map((app) =>
    sanitizeAppForUser(app, session.isAdmin)
  );
  const serviceApps = rawServiceApps.map((app) =>
    sanitizeAppForUser(app, session.isAdmin)
  );
  const initialHealth = session.isAdmin
    ? getAppHealthMap([...rawPortalApps, ...rawServiceApps])
    : {};
  const systemSettings = getSystemSettings();

  return (
    <PortalView
      session={session}
      portalApps={portalApps}
      serviceApps={serviceApps}
      initialSubSection="apps"
      initialHealth={initialHealth}
      initialPreferences={preferences}
      systemSettings={systemSettings}
    />
  );
}
