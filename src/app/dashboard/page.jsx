import Link from 'next/link';
import { redirect } from 'next/navigation';
import DashboardClient from '@/components/DashboardClient';
import ProfileMenu from '@/components/ProfileMenu';
import { loadAdminDashboardPayload } from '@/lib/dashboardData';
import { getSystemSettings, getUserPreferences } from '@/lib/db';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) {
    redirect('/');
  }

  if (!session.isAdmin) {
    return (
      <div className="min-h-screen bg-zinc-950">
        <div className="mx-auto flex max-w-7xl justify-end px-4 pt-4 sm:px-6">
          <ProfileMenu session={session} />
        </div>
        <div className="mx-auto max-w-lg px-4 py-16">
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-8">
            <h1 className="text-xl font-semibold text-zinc-100">
              Access Denied
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              The Operations Dashboard is restricted to administrators.
            </p>
            <div className="mt-6">
              <Link
                href="/portal"
                className="inline-flex rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
              >
                Return to Portal
              </Link>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const [initialData, preferences, systemSettings] = await Promise.all([
    loadAdminDashboardPayload(session),
    Promise.resolve(getUserPreferences(session.sub)),
    Promise.resolve(getSystemSettings()),
  ]);

  return (
    <DashboardClient
      session={session}
      initialData={initialData}
      initialPreferences={preferences}
      systemSettings={systemSettings}
    />
  );
}
