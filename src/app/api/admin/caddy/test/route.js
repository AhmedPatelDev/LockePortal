import { NextResponse } from 'next/server';
import { requireAdminVault } from '@/lib/auth';
import {
  CaddyApiError,
  compileCaddyfile,
  inspectCaddyfile,
  readBaseCaddyfile,
  testCaddyConnection,
} from '@/lib/caddy';
import { formatActiveRoutes } from '@/lib/caddyParser';
import { getCaddySettings, listActiveCaddyApps } from '@/lib/db';

export async function POST(request) {
  const { response } = await requireAdminVault();
  if (response) return response;

  let body = {};
  try {
    body = await request.json();
  } catch {
    // Allow empty body to test saved URL
  }

  const saved = getCaddySettings();
  const adminUrl =
    typeof body?.adminUrl === 'string' && body.adminUrl.trim()
      ? body.adminUrl.trim()
      : saved.adminUrl;
  const filePath =
    typeof body?.filePath === 'string' && body.filePath.trim()
      ? body.filePath.trim()
      : saved.filePath;

  const baseRead = readBaseCaddyfile(filePath);
  const fileInfo = inspectCaddyfile(filePath);
  const activeApps = listActiveCaddyApps();
  const filePayload = {
    baseCaddyfile: baseRead.content || '',
    baseReadError: baseRead.ok ? null : baseRead.error,
    file: fileInfo,
    activeRoutesCount: activeApps.length,
    activeRoutes: formatActiveRoutes(activeApps),
    compiledPreview: compileCaddyfile(baseRead.content || '', activeApps),
  };

  try {
    const result = await testCaddyConnection(adminUrl);
    return NextResponse.json({
      ...result,
      ...filePayload,
    });
  } catch (err) {
    const status = err instanceof CaddyApiError ? err.status : 502;
    return NextResponse.json(
      {
        ok: false,
        error: err?.message || 'Caddy connection test failed.',
        code: err?.code || 'CADDY_ERROR',
        ...filePayload,
      },
      { status }
    );
  }
}
