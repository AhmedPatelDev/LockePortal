import Link from 'next/link';
import { redirect } from 'next/navigation';
import DashboardClient from '@/components/DashboardClient';
import ProfileMenu from '@/components/ProfileMenu';
import {
  getSystemSettings,
  getUserPreferences,
  listApps,
  listDashboardWidgets,
} from '@/lib/db';
import { getHealthSummary } from '@/lib/health';
import { getSession } from '@/lib/session';
import { getSystemTelemetry } from '@/lib/telemetry';
import {
  fetchIntegrationWidgetData,
  redactWidgetForAdmin,
} from '@/lib/widgets';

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
                href="/"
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

  const widgets = listDashboardWidgets({ onlyEnabled: true });
  const allApps = listApps();
  const appsById = new Map(allApps.map((a) => [a.id, a]));
  const hasTelemetry = widgets.some((w) => w.type === 'telemetry');
  const hasHealth = widgets.some((w) => w.type === 'service_health');
  const integrationRows = widgets.filter(
    (w) => w.type === 'service_integration'
  );

  const [telemetry, serviceHealth, integrationResults] = await Promise.all([
    hasTelemetry ? getSystemTelemetry() : Promise.resolve(null),
    hasHealth ? getHealthSummary(allApps) : Promise.resolve(null),
    Promise.all(
      integrationRows.map(async (row) => [
        row.id,
        await fetchIntegrationWidgetData(row),
      ])
    ),
  ]);

  const initialData = {
    widgets: widgets.map((w) => redactWidgetForAdmin(w, appsById)),
    telemetry,
    serviceHealth,
    integrations: Object.fromEntries(integrationResults),
    fetchedAt: Date.now(),
  };

  const preferences = getUserPreferences(session.sub);
  const systemSettings = getSystemSettings();

  return (
    <DashboardClient
      session={session}
      initialData={initialData}
      initialPreferences={preferences}
      systemSettings={systemSettings}
    />
  );
}
