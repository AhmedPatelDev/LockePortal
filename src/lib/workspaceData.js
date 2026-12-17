import { canViewApp, sanitizeAppForUser } from '@/lib/auth';
import { loadAdminDashboardFastPayload } from '@/lib/dashboardData';
import {
  getSystemSettings,
  getUserPreferences,
  listApps,
  listBookmarksByUser,
} from '@/lib/db';
import { getAppHealthMap } from '@/lib/health';
import { getRssSnapshotForUser, startRssPoller } from '@/lib/rss';

/**
 * Load all local user-scoped workspace data synchronously for the persistent
 * `(workspace)` SPA layout so switching between tabs has zero server round-trips.
 */
export function loadWorkspaceBootstrap(session) {
  if (!session?.sub) {
    throw new Error('Authenticated session is required.');
  }

  const isAdmin = Boolean(session.isAdmin);
  const preferences = getUserPreferences(session.sub);
  const systemSettings = getSystemSettings();

  const rawPortalApps = listApps({ section: 'portal', onlyEnabled: true }).filter(
    (app) => canViewApp(app, session)
  );
  const rawServiceApps = isAdmin
    ? listApps({ section: 'services', onlyEnabled: true })
    : [];

  const portalApps = rawPortalApps.map((app) =>
    sanitizeAppForUser(app, isAdmin)
  );
  const serviceApps = rawServiceApps.map((app) =>
    sanitizeAppForUser(app, isAdmin)
  );

  const initialHealth = isAdmin
    ? getAppHealthMap([...rawPortalApps, ...rawServiceApps])
    : {};

  const initialBookmarks = listBookmarksByUser(session.sub);
  startRssPoller();
  const initialRss = getRssSnapshotForUser(session.sub);
  const initialDashboard = isAdmin
    ? loadAdminDashboardFastPayload(session)
    : null;

  return {
    preferences,
    systemSettings,
    portalApps,
    serviceApps,
    initialHealth,
    initialBookmarks,
    initialRss,
    initialDashboard,
  };
}
