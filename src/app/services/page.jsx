import { redirect } from 'next/navigation';
import LauncherView from '@/components/LauncherView';
import TopNav from '@/components/TopNav';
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
  if (!session) {
    redirect('/');
  }

  const rawApps = listApps({ section: 'services' }).filter((app) =>
    canViewApp(app, session)
  );
  const apps = rawApps.map((app) => sanitizeAppForUser(app, session.isAdmin));
  const initialHealth = getAppHealthMap(rawApps);
  const preferences = getUserPreferences(session.sub);
  const systemSettings = getSystemSettings();

  return (
    <div className="min-h-screen bg-zinc-950">
      <TopNav session={session} activeTab="services" />
      <LauncherView
        section="services"
        apps={apps}
        initialHealth={initialHealth}
        preferences={preferences}
        systemSettings={systemSettings}
        username={session.username}
        isAdmin={session.isAdmin}
      />
    </div>
  );
}
