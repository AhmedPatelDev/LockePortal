import { headers } from 'next/headers';
import Link from 'next/link';
import LockIcon from '@/components/LockIcon';
import ProfileMenu from '@/components/ProfileMenu';
import SettingsWorkspace from '@/components/settings/SettingsWorkspace';
import {
  compileCaddyfile,
  inspectCaddyfile,
  readBaseCaddyfile,
} from '@/lib/caddy';
import {
  getCaddySettings,
  getDockerSettings,
  getPublicOidcConfig,
  getSystemSettings,
  getUserPreferences,
  listActiveCaddyApps,
  listApps,
  listDashboardWidgets,
} from '@/lib/db';
import { getAppHealthMap } from '@/lib/health';
import { getRequestOrigin } from '@/lib/request';
import { getSession } from '@/lib/session';
import { listWidgetProviders, redactWidgetForAdmin } from '@/lib/widgets';

export const dynamic = 'force-dynamic';

export default async function SettingsPage({ searchParams }) {
  const params = await searchParams;
  const oidcConfig = getPublicOidcConfig();
  const session = await getSession();
  const headersList = await headers();
  const origin = getRequestOrigin(headersList);
  const callbackUrl = `${origin}/api/auth/callback`;

  const isBootstrap = !oidcConfig.isConfigured;

  if (!isBootstrap && !session) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 py-12">
        <section className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/90 p-8 shadow-2xl">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-red-900/70 bg-red-950/50 text-red-200">
              <LockIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
                Authentication Required
              </h1>
              <p className="text-sm text-zinc-400">Sign in to access Settings</p>
            </div>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-zinc-300">
            Single Sign-On is already configured. Sign in to manage your preferences or administer the portal.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/"
              className="inline-flex flex-1 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800/80 px-4 py-2.5 text-sm font-medium text-zinc-100 hover:bg-zinc-800"
            >
              Back to Portal
            </Link>
            <a
              href="/api/auth/login"
              className="inline-flex flex-1 items-center justify-center rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-medium text-zinc-950 hover:bg-zinc-200"
            >
              Sign in with Single Sign-On
            </a>
          </div>
        </section>
      </div>
    );
  }

  const isAdmin = Boolean(session?.isAdmin);
  const initialTab = typeof params?.tab === 'string' ? params.tab : 'general';
  const initialMode = params?.mode === 'advanced' ? 'advanced' : 'basic';
  const initialPrefs = session ? getUserPreferences(session.sub) : {};

  let adminProps = {};
  if (isAdmin) {
    const apps = listApps();
    const appsById = new Map(apps.map((a) => [a.id, a]));
    const health = getAppHealthMap(apps);
    const widgets = listDashboardWidgets().map((w) =>
      redactWidgetForAdmin(w, appsById)
    );
    const providers = listWidgetProviders();
    const system = getSystemSettings();

    const caddySettings = getCaddySettings();
    const baseRead = readBaseCaddyfile(caddySettings.filePath);
    const activeApps = listActiveCaddyApps();

    adminProps = {
      initialOidc: oidcConfig,
      initialSystem: system,
      initialApps: apps,
      initialHealth: health,
      initialWidgets: widgets,
      providers,
      initialCaddy: {
        settings: caddySettings,
        baseCaddyfile: baseRead.content || '',
        baseReadError: baseRead.ok ? null : baseRead.error,
        file: inspectCaddyfile(caddySettings.filePath),
        activeRoutesCount: activeApps.length,
        compiledPreview: compileCaddyfile(baseRead.content || '', activeApps),
      },
      initialDocker: {
        settings: getDockerSettings(),
      },
    };
  } else if (isBootstrap) {
    adminProps = {
      initialOidc: oidcConfig,
    };
  }

  return (
    <div className="relative z-10 min-h-screen bg-transparent">
      <div className="mx-auto flex h-12 max-w-[1920px] items-center border-b border-zinc-800/80 bg-zinc-950/75 px-4 backdrop-blur-md sm:px-6">
        <Link
          href="/"
          className="text-xs font-medium text-zinc-400 transition hover:text-zinc-100"
        >
          ← Back
        </Link>
      </div>
      <SettingsWorkspace
        isBootstrap={isBootstrap}
        isAdmin={isAdmin}
        initialTab={isBootstrap ? 'auth' : initialTab}
        initialMode={initialMode}
        initialPrefs={initialPrefs}
        callbackUrl={callbackUrl}
        {...adminProps}
      />
      {session && <ProfileMenu session={session} />}
    </div>
  );
}
