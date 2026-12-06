import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';

/**
 * Require an authenticated session. Returns `{ session }` or `{ response }` (401).
 */
export async function requireAuth() {
  const session = await getSession();
  if (!session) {
    return {
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }
  return { session };
}

/**
 * Require an authenticated administrator session. Returns `{ session }` or `{ response }` (401/403).
 */
export async function requireAdmin() {
  const session = await getSession();
  if (!session) {
    return {
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }
  if (!session.isAdmin) {
    return {
      response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
    };
  }
  return { session };
}

/**
 * Check whether a user session is allowed to view an app/service.
 * Empty `allowed_groups` means visible to all authenticated users; admins see everything.
 */
export function canViewApp(app, session) {
  if (!session) return false;
  if (app?.enabled === false) return false;
  if (session.isAdmin) return true;
  if (app?.section === 'services') return false;
  const allowed = Array.isArray(app?.allowed_groups) ? app.allowed_groups : [];
  if (allowed.length === 0) return true;
  const userGroups = Array.isArray(session.groups) ? session.groups : [];
  return allowed.some((group) => userGroups.includes(group));
}

/**
 * Strip admin-only infrastructure fields before returning app records to non-admin clients.
 */
export function sanitizeAppForUser(app, isAdmin) {
  if (isAdmin) return app;
  return {
    id: app.id,
    name: app.name,
    description: app.description,
    url: app.url,
    icon: app.icon,
    section: app.section,
    category: app.category,
    sort_order: app.sort_order,
    has_health_check: Boolean(
      app.enabled !== false &&
        app.health_check_enabled !== false &&
        app.health_check_url &&
        app.health_check_url.trim()
    ),
  };
}
