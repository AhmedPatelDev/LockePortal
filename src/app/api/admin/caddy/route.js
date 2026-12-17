import { NextResponse } from 'next/server';
import { requireAdminVault } from '@/lib/auth';
import {
  compileAndDeployCaddy,
  compileCaddyfile,
  inspectCaddyfile,
  readBaseCaddyfile,
  saveCompiledCaddyfile,
} from '@/lib/caddy';
import { formatActiveRoutes } from '@/lib/caddyParser';
import {
  getCaddySettings,
  listActiveCaddyApps,
  saveCaddySettings,
} from '@/lib/db';

function buildSettingsSnapshot(settings) {
  const baseRead = readBaseCaddyfile(settings.filePath);
  const fileInfo = inspectCaddyfile(settings.filePath);
  const activeApps = listActiveCaddyApps();
  const compiledPreview = compileCaddyfile(baseRead.content || '', activeApps);

  return {
    settings,
    baseCaddyfile: baseRead.content || '',
    baseReadError: baseRead.ok ? null : baseRead.error,
    file: fileInfo,
    activeRoutesCount: activeApps.length,
    activeRoutes: formatActiveRoutes(activeApps),
    compiledPreview,
  };
}

function persistIntegrationSettings(body) {
  const previousSettings = getCaddySettings();
  const enabled =
    typeof body?.enabled === 'boolean' ? body.enabled : previousSettings.enabled;
  const adminUrl =
    typeof body?.adminUrl === 'string' ? body.adminUrl.trim() : '';
  const filePath =
    typeof body?.filePath === 'string' ? body.filePath.trim() : '';

  return saveCaddySettings({
    enabled,
    adminUrl: adminUrl || previousSettings.adminUrl,
    filePath: filePath || previousSettings.filePath,
  });
}

export async function GET() {
  const { response } = await requireAdminVault();
  if (response) return response;

  const settings = getCaddySettings();
  return NextResponse.json(buildSettingsSnapshot(settings));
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

  const savedSettings = persistIntegrationSettings(body);
  return NextResponse.json({
    ok: true,
    reloaded: false,
    ...buildSettingsSnapshot(savedSettings),
  });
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

  const action = typeof body?.action === 'string' ? body.action.trim() : '';

  // 1. Save integration settings only (never writes Caddyfile or reloads Caddy)
  if (action === 'save_settings') {
    const savedSettings = persistIntegrationSettings(body);
    return NextResponse.json({
      ok: true,
      reloaded: false,
      ...buildSettingsSnapshot(savedSettings),
    });
  }

  // 2. Save Base Caddyfile to disk only (compiles with active routes, does not reload Caddy)
  if (action === 'save_file') {
    if (typeof body?.baseCaddyfile !== 'string') {
      return NextResponse.json(
        { ok: false, error: 'baseCaddyfile must be a string.' },
        { status: 400 }
      );
    }

    const savedSettings = getCaddySettings();
    const activeApps = listActiveCaddyApps();
    const result = await saveCompiledCaddyfile({
      baseCaddyfile: body.baseCaddyfile,
      routes: activeApps,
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
          settings: savedSettings,
          file: inspectCaddyfile(savedSettings.filePath),
          compiledPreview: result.compiled,
        },
        { status: result.status || 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      saved: true,
      reloaded: false,
      written: result.written,
      settings: savedSettings,
      baseCaddyfile: result.baseCaddyfile,
      baseReadError: null,
      file: result.file,
      backupPath: result.backupPath,
      warnings: result.warnings || [],
      activeRoutesCount: activeApps.length,
      activeRoutes: formatActiveRoutes(activeApps),
      compiledPreview: result.compiled,
    });
  }

  // 3. Validate (/adapt) and live-reload (/load) Caddy from the saved Caddyfile on disk
  if (action === 'reload') {
    const savedSettings = getCaddySettings();
    const activeApps = listActiveCaddyApps();
    const result = await compileAndDeployCaddy({
      baseCaddyfile: undefined,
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
          file: inspectCaddyfile(savedSettings.filePath),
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
      baseReadError: null,
      file: result.file,
      backupPath: result.backupPath,
      warnings: result.warnings || [],
      activeRoutesCount: activeApps.length,
      activeRoutes: formatActiveRoutes(activeApps),
      compiledPreview: result.compiled,
    });
  }

  // Legacy combined endpoint (used by scripts/dev-mock.mjs and backwards-compatible callers)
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
      baseReadError: baseRead.ok ? null : baseRead.error,
      file: inspectCaddyfile(savedSettings.filePath),
      activeRoutesCount: activeApps.length,
      activeRoutes: formatActiveRoutes(activeApps),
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
        file: inspectCaddyfile(savedSettings.filePath),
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
    baseReadError: null,
    file: result.file,
    backupPath: result.backupPath,
    warnings: result.warnings || [],
    activeRoutesCount: activeApps.length,
    activeRoutes: formatActiveRoutes(activeApps),
    compiledPreview: result.compiled,
  });
}
