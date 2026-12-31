import { NextResponse } from 'next/server';
import { requireAdminVault } from '@/lib/auth';
import { syncCaddyFromDb } from '@/lib/caddy';
import {
  createApp,
  deleteApp,
  getCaddySettings,
  listApps,
} from '@/lib/db';
import { getAppHealthMap, triggerHealthPoll } from '@/lib/health';
import { validateLocalIpInput } from '@/lib/localRedirect';

function validateAppInput(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const url = typeof body?.url === 'string' ? body.url.trim() : '';
  if (!name) return 'Name is required.';
  if (!url) return 'Target URL is required.';
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'Target URL must start with http:// or https://.';
    }
  } catch {
    return 'Target URL must be a valid URL.';
  }
  if (Boolean(body?.redirect_locally)) {
    const localIpCheck = validateLocalIpInput(body?.local_ip);
    if (!localIpCheck.ok) return localIpCheck.error;
  }
  return null;
}

export async function GET() {
  const { response } = await requireAdminVault();
  if (response) return response;

  const apps = listApps();
  const health = getAppHealthMap(apps);
  return NextResponse.json({ apps, health });
}

export async function POST(request) {
  const { response } = await requireAdminVault();
  if (response) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const validationError = validateAppInput(body);
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  const app = createApp(body);
  let caddyResult = null;

  const caddySettings = getCaddySettings();
  if (
    caddySettings.enabled &&
    app.enabled &&
    !app.redirect_locally &&
    app.caddy_enabled &&
    app.caddy_config.trim().length > 0
  ) {
    caddyResult = await syncCaddyFromDb();
    if (!caddyResult.ok) {
      deleteApp(app.id);
      return NextResponse.json(
        {
          error: caddyResult.error || 'Caddy validation/reload failed.',
          caddy: caddyResult,
        },
        { status: caddyResult.status || 422 }
      );
    }
  }

  triggerHealthPoll();
  return NextResponse.json(
    { ok: true, app, caddy: caddyResult },
    { status: 201 }
  );
}
