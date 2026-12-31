import { NextResponse } from 'next/server';
import { isAdminSecretConfigured } from '@/lib/db';
import { isAppLocalOnly, resolveAppShortcutUrl } from '@/lib/localRedirect';
import { getAdminVaultSession, getSession } from '@/lib/session';

const NO_STORE_HEADERS = { 'cache-control': 'no-store' };

/**
 * Require an authenticated session. Returns `{ session }` or `{ response }` (401).
 */
export async function requireAuth() {
  const session = await getSession();
  if (!session) {
    return {
      response: NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401, headers: NO_STORE_HEADERS }
      ),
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
      response: NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401, headers: NO_STORE_HEADERS }
      ),
    };
  }
  if (!session.isAdmin) {
    return {
      response: NextResponse.json(
        { error: 'Forbidden' },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }
  return { session };
}

/**
 * Require both an authenticated OIDC administrator session AND an unlocked
 * 2nd-layer Admin Secret Key vault cookie.
 */
export async function requireAdminVault() {
  const { session, response } = await requireAdmin();
  if (response) return { response };

  if (!isAdminSecretConfigured()) {
    return {
      response: NextResponse.json(
        {
          error:
            'Admin secret key must be configured before accessing admin settings.',
          code: 'ADMIN_VAULT_SETUP_REQUIRED',
        },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const vault = await getAdminVaultSession(session);
  if (!vault) {
    return {
      response: NextResponse.json(
        {
          error: 'Admin area is locked. Enter your admin secret key to continue.',
          code: 'ADMIN_VAULT_LOCKED',
        },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  return { session, vault };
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
  const effectiveUrl = resolveAppShortcutUrl(app);
  const isLocalOnly = isAppLocalOnly(app);
  if (isAdmin) return { ...app, url: effectiveUrl, is_local_only: isLocalOnly };
  return {
    id: app.id,
    name: app.name,
    description: app.description,
    url: effectiveUrl,
    icon: app.icon,
    section: app.section,
    category: app.category,
    sort_order: app.sort_order,
    is_local_only: isLocalOnly,
    has_health_check: Boolean(
      app.enabled !== false &&
        app.health_check_enabled !== false &&
        app.health_check_url &&
        app.health_check_url.trim()
    ),
  };
}
