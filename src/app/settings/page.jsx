import { headers } from 'next/headers';
import Link from 'next/link';
import LockIcon from '@/components/LockIcon';
import ProfileMenu from '@/components/ProfileMenu';
import SettingsWorkspace from '@/components/settings/SettingsWorkspace';
import { loadAdminSettingsData } from '@/lib/adminData';
import {
  getPublicOidcConfig,
  getSystemSettings,
  getUserPreferences,
  isAdminSecretConfigured,
  listAdminDashboardCards,
} from '@/lib/db';
import { getRequestOrigin } from '@/lib/request';
import { getAdminVaultSession, getSession } from '@/lib/session';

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
  const publicSystem = getSystemSettings();
  const tabLabels = {
    bookmarks: publicSystem.tab_label_bookmarks,
    portal: publicSystem.tab_label_portal,
    rss: publicSystem.tab_label_rss,
    dashboard: publicSystem.tab_label_dashboard,
  };

  const adminVaultConfigured = isAdminSecretConfigured();
  const adminVaultUnlocked =
    isAdmin && Boolean(await getAdminVaultSession(session));

  const dashboardCards =
    isAdmin && session?.sub
      ? listAdminDashboardCards(session.sub).map((c) => ({
          id: c.id,
          title: c.title || c.card_type,
          grid_x: c.grid_x,
          grid_y: c.grid_y,
          col_span: c.col_span,
          row_span: c.row_span,
        }))
      : [];

  // Only load admin configuration/secrets when BOTH OIDC admin and Admin Vault are verified
  let adminProps = {};
  if (isAdmin && adminVaultUnlocked) {
    adminProps = loadAdminSettingsData();
  } else if (isBootstrap) {
    adminProps = {
      initialOidc: oidcConfig,
    };
  }

  return (
    <div className="relative z-10 flex min-h-dvh flex-col bg-transparent lg:h-dvh lg:overflow-hidden">
      <div className="shrink-0 border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-md">
        <div className="mx-auto flex h-12 w-full max-w-[1920px] items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="text-xs font-medium text-zinc-400 transition hover:text-zinc-100"
          >
            ← Back
          </Link>
        </div>
      </div>
      <SettingsWorkspace
        isBootstrap={isBootstrap}
        isAdmin={isAdmin}
        initialTab={isBootstrap ? 'auth' : initialTab}
        initialMode={initialMode}
        initialPrefs={initialPrefs}
        tabLabels={tabLabels}
        dashboardCards={dashboardCards}
        callbackUrl={callbackUrl}
        initialAdminVault={{
          configured: adminVaultConfigured,
          unlocked: adminVaultUnlocked,
        }}
        {...adminProps}
      />
      {session && <ProfileMenu session={session} />}
    </div>
  );
}
