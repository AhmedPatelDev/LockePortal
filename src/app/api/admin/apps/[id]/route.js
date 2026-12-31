import { NextResponse } from 'next/server';
import { requireAdminVault } from '@/lib/auth';
import { syncCaddyFromDb } from '@/lib/caddy';
import {
  deleteApp,
  getAppById,
  getCaddySettings,
  updateApp,
} from '@/lib/db';
import { triggerHealthPoll } from '@/lib/health';
import { validateLocalIpInput } from '@/lib/localRedirect';

export async function GET(_request, { params }) {
  const { response } = await requireAdminVault();
  if (response) return response;

  const { id } = await params;
  const app = getAppById(id);
  if (!app) {
    return NextResponse.json({ error: 'App not found' }, { status: 404 });
  }
  return NextResponse.json({ app });
}

export async function PATCH(request, { params }) {
  const { response } = await requireAdminVault();
  if (response) return response;

  const { id } = await params;
  const existing = getAppById(id);
  if (!existing) {
    return NextResponse.json({ error: 'App not found' }, { status: 404 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (body.name !== undefined && !String(body.name).trim()) {
    return NextResponse.json({ error: 'Name is required.' }, { status: 400 });
  }
  if (body.url !== undefined) {
    const rawUrl = String(body.url).trim();
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return NextResponse.json(
          { error: 'Target URL must start with http:// or https://.' },
          { status: 400 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: 'Target URL must be a valid URL.' },
        { status: 400 }
      );
    }
  }

  const nextRedirectLocally =
    body.redirect_locally !== undefined
      ? Boolean(body.redirect_locally)
      : existing.redirect_locally;
  const nextLocalIp =
    body.local_ip !== undefined
      ? String(body.local_ip || '').trim()
      : existing.local_ip;
  if (nextRedirectLocally) {
    const localIpCheck = validateLocalIpInput(nextLocalIp);
    if (!localIpCheck.ok) {
      return NextResponse.json({ error: localIpCheck.error }, { status: 400 });
    }
  }

  const updated = updateApp(id, body);
  let caddyResult = null;

  const caddySettings = getCaddySettings();
  const hadRoute =
    existing.enabled &&
    !existing.redirect_locally &&
    existing.caddy_enabled &&
    existing.caddy_config.trim().length > 0;
  const hasRoute =
    updated.enabled &&
    !updated.redirect_locally &&
    updated.caddy_enabled &&
    updated.caddy_config.trim().length > 0;

  if (caddySettings.enabled && (hadRoute || hasRoute)) {
    caddyResult = await syncCaddyFromDb();
    if (!caddyResult.ok) {
      updateApp(id, existing);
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
  return NextResponse.json({ ok: true, app: updated, caddy: caddyResult });
}

export async function DELETE(_request, { params }) {
  const { response } = await requireAdminVault();
  if (response) return response;

  const { id } = await params;
  const deleted = deleteApp(id);
  if (!deleted) {
    return NextResponse.json({ error: 'App not found' }, { status: 404 });
  }

  let caddyResult = null;
  const caddySettings = getCaddySettings();
  if (
    caddySettings.enabled &&
    deleted.enabled &&
    !deleted.redirect_locally &&
    deleted.caddy_enabled &&
    deleted.caddy_config.trim().length > 0
  ) {
    caddyResult = await syncCaddyFromDb();
  }

  triggerHealthPoll();
  return NextResponse.json({ ok: true, deleted, caddy: caddyResult });
}
