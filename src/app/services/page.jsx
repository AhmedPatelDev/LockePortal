import { redirect } from 'next/navigation';
import PortalView from '@/components/PortalView';
import { canViewApp, sanitizeAppForUser } from '@/lib/auth';
import {
  getSystemSettings,
  getUserPreferences,
  listApps,
} from '@/lib/db';
import { getAppHealthMap } from '@/lib/health';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function ServicesPage() {
  const session = await getSession();
  if (!session || !session.isAdmin) {
    redirect('/');
  }

  const rawPortalApps = listApps({ section: 'portal', onlyEnabled: true }).filter(
    (app) => canViewApp(app, session)
  );
  const rawServiceApps = listApps({ section: 'services', onlyEnabled: true });

  const portalApps = rawPortalApps.map((app) =>
    sanitizeAppForUser(app, session.isAdmin)
  );
  const serviceApps = rawServiceApps.map((app) =>
    sanitizeAppForUser(app, session.isAdmin)
  );
  const initialHealth = getAppHealthMap([...rawPortalApps, ...rawServiceApps]);
  const preferences = getUserPreferences(session.sub);
  const systemSettings = getSystemSettings();

  return (
    <PortalView
      session={session}
      portalApps={portalApps}
      serviceApps={serviceApps}
      initialSubSection="services"
      initialHealth={initialHealth}
      initialPreferences={preferences}
      systemSettings={systemSettings}
    />
  );
}
