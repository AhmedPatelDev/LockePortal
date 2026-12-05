import Link from 'next/link';
import { redirect } from 'next/navigation';
import DashboardClient from '@/components/DashboardClient';
import TopNav from '@/components/TopNav';
import { listApps, listDashboardWidgets } from '@/lib/db';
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
        <TopNav session={session} activeTab="dashboard" />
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
  const hasTelemetry = widgets.some((w) => w.type === 'telemetry');
  const hasHealth = widgets.some((w) => w.type === 'service_health');
  const integrationRows = widgets.filter(
    (w) => w.type === 'service_integration'
  );

  const [telemetry, serviceHealth, integrationResults] = await Promise.all([
    hasTelemetry ? getSystemTelemetry() : Promise.resolve(null),
    hasHealth ? getHealthSummary(listApps()) : Promise.resolve(null),
    Promise.all(
      integrationRows.map(async (row) => [
        row.id,
        await fetchIntegrationWidgetData(row),
      ])
    ),
  ]);

  const initialData = {
    widgets: widgets.map((w) => redactWidgetForAdmin(w)),
    telemetry,
    serviceHealth,
    integrations: Object.fromEntries(integrationResults),
    fetchedAt: Date.now(),
  };

  return (
    <div className="min-h-screen bg-zinc-950">
      <TopNav session={session} activeTab="dashboard" />
      <DashboardClient initialData={initialData} />
    </div>
  );
}
