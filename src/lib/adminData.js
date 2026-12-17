import {
  compileCaddyfile,
  inspectCaddyfile,
  readBaseCaddyfile,
} from '@/lib/caddy';
import { formatActiveRoutes } from '@/lib/caddyParser';
import {
  getCaddySettings,
  getDockerSettings,
  getPublicOidcConfig,
  getSystemSettings,
  listActiveCaddyApps,
  listApps,
  listDashboardWidgets,
} from '@/lib/db';
import { getAppHealthMap } from '@/lib/health';
import { listWidgetProviders, redactWidgetForAdmin } from '@/lib/widgets';

/**
 * Load all admin-only settings datasets.
 * Must ONLY be called after verifying both OIDC admin role and unlocked Admin Vault.
 */
export function loadAdminSettingsData() {
  const oidcConfig = getPublicOidcConfig();
  const apps = listApps();
  const appsById = new Map(apps.map((a) => [a.id, a]));
  const health = getAppHealthMap(apps);
  const widgets = listDashboardWidgets().map((w) =>
    redactWidgetForAdmin(w, appsById)
  );
  const providers = listWidgetProviders();
  const system = getSystemSettings();

  const caddySettings = getCaddySettings();
  const baseRead = readBaseCaddyfile(caddySettings.filePath);
  const activeApps = listActiveCaddyApps();

  return {
    initialOidc: oidcConfig,
    initialSystem: system,
    initialApps: apps,
    initialHealth: health,
    initialWidgets: widgets,
    providers,
    initialCaddy: {
      settings: caddySettings,
      baseCaddyfile: baseRead.content || '',
      baseReadError: baseRead.ok ? null : baseRead.error,
      file: inspectCaddyfile(caddySettings.filePath),
      activeRoutesCount: activeApps.length,
      activeRoutes: formatActiveRoutes(activeApps),
      compiledPreview: compileCaddyfile(baseRead.content || '', activeApps),
    },
    initialDocker: {
      settings: getDockerSettings(),
    },
  };
}
