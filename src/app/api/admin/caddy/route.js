import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import {
  compileAndDeployCaddy,
  compileCaddyfile,
  inspectCaddyfile,
  readBaseCaddyfile,
} from '@/lib/caddy';
import {
  getCaddySettings,
  listActiveCaddyApps,
  saveCaddySettings,
} from '@/lib/db';

export async function GET() {
  const { response } = await requireAdmin();
  if (response) return response;

  const settings = getCaddySettings();
  const baseRead = readBaseCaddyfile(settings.filePath);
  const fileInfo = inspectCaddyfile(settings.filePath);
  const activeApps = listActiveCaddyApps();
  const compiledPreview = compileCaddyfile(baseRead.content || '', activeApps);

  return NextResponse.json({
    settings,
    baseCaddyfile: baseRead.content || '',
    baseReadError: baseRead.ok ? null : baseRead.error,
    file: fileInfo,
    activeRoutesCount: activeApps.length,
    activeRoutes: activeApps.map((a) => ({
      id: a.id,
      name: a.name,
      section: a.section,
      caddy_config: a.caddy_config,
    })),
    compiledPreview,
  });
}

export async function POST(request) {
  const { response } = await requireAdmin();
  if (response) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const enabled = Boolean(body?.enabled);
  const adminUrl =
    typeof body?.adminUrl === 'string' ? body.adminUrl.trim() : '';
  const filePath =
    typeof body?.filePath === 'string' ? body.filePath.trim() : '';
  const hasBaseText = typeof body?.baseCaddyfile === 'string';
  const reload = body?.reload !== false;

  const previousSettings = getCaddySettings();
  const savedSettings = saveCaddySettings({
    enabled,
    adminUrl: adminUrl || previousSettings.adminUrl,
    filePath: filePath || previousSettings.filePath,
  });

  if (!reload || !savedSettings.enabled) {
    const baseRead = readBaseCaddyfile(savedSettings.filePath);
    const activeApps = listActiveCaddyApps();
    const effectiveBase = hasBaseText ? body.baseCaddyfile : baseRead.content || '';
    return NextResponse.json({
      ok: true,
      settings: savedSettings,
      baseCaddyfile: effectiveBase,
      file: inspectCaddyfile(savedSettings.filePath),
      activeRoutesCount: activeApps.length,
      compiledPreview: compileCaddyfile(effectiveBase, activeApps),
      reloaded: false,
    });
  }

  const activeApps = listActiveCaddyApps();
  const result = await compileAndDeployCaddy({
    baseCaddyfile: hasBaseText ? body.baseCaddyfile : undefined,
    routes: activeApps,
    adminUrl: savedSettings.adminUrl,
    filePath: savedSettings.filePath,
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: result.error,
        stage: result.stage,
        errors: result.errors || [],
        warnings: result.warnings || [],
        rolledBack: result.rolledBack,
        settings: savedSettings,
        compiledPreview: result.compiled,
      },
      { status: result.status || 422 }
    );
  }

  return NextResponse.json({
    ok: true,
    reloaded: true,
    settings: savedSettings,
    baseCaddyfile: result.baseCaddyfile,
    file: result.file,
    backupPath: result.backupPath,
    warnings: result.warnings || [],
    activeRoutesCount: activeApps.length,
    compiledPreview: result.compiled,
  });
}
