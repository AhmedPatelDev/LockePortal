import { NextResponse } from 'next/server';
import { requireAdminVault } from '@/lib/auth';
import { getDockerSettings, listApps, saveDockerSettings } from '@/lib/db';
import { inspectDockerContainer, testDockerConnection } from '@/lib/docker';
import { triggerHealthPoll } from '@/lib/health';

function listDockerApps() {
  return listApps()
    .filter(
      (app) =>
        typeof app.health_check_url === 'string' &&
        /^docker:\/\//i.test(app.health_check_url.trim())
    )
    .map((app) => ({
      id: app.id,
      name: app.name,
      section: app.section,
      enabled: app.enabled !== false,
      healthCheckEnabled: app.health_check_enabled !== false,
      target: app.health_check_url.trim(),
      containerName: app.health_check_url
        .trim()
        .replace(/^docker:\/\//i, '')
        .replace(/^\/+/, '')
        .trim(),
    }));
}

export async function GET() {
  const { response } = await requireAdminVault();
  if (response) return response;

  const settings = getDockerSettings();
  const result = await testDockerConnection();

  return NextResponse.json(
    {
      settings,
      ...result,
      dockerApps: listDockerApps(),
    },
    { headers: { 'cache-control': 'no-store' } }
  );
}

export async function PATCH(request) {
  const { response } = await requireAdminVault();
  if (response) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const host = typeof body?.host === 'string' ? body.host : '';
  const settings = saveDockerSettings({ host });
  triggerHealthPoll();
  const result = await testDockerConnection();

  return NextResponse.json(
    {
      ok: true,
      settings,
      ...result,
      dockerApps: listDockerApps(),
    },
    { headers: { 'cache-control': 'no-store' } }
  );
}

export async function POST(request) {
  const { response } = await requireAdminVault();
  if (response) return response;

  let body = {};
  try {
    body = await request.json();
  } catch {
    // Allow empty body to test currently configured Docker endpoint
  }

  const host = typeof body?.host === 'string' ? body.host : undefined;
  const containerName =
    typeof body?.containerName === 'string'
      ? body.containerName.replace(/^docker:\/\//i, '').trim()
      : '';

  if (containerName) {
    const result = await inspectDockerContainer(containerName, { host });
    return NextResponse.json(
      {
        ok: true,
        containerName,
        result,
      },
      { headers: { 'cache-control': 'no-store' } }
    );
  }

  const settings = getDockerSettings();
  const result = await testDockerConnection({ host });

  return NextResponse.json(
    {
      settings,
      ...result,
      dockerApps: listDockerApps(),
    },
    { headers: { 'cache-control': 'no-store' } }
  );
}
