import path from 'node:path';
import Database from 'better-sqlite3';
import { decrypt, encrypt, ensureDataDir } from '@/lib/crypto';
import { VALID_CARD_SIZES, VALID_GRID_MARGINS } from '@/lib/layout';
import { VALID_THEME_IDS } from '@/lib/themes';

export const DEFAULT_OIDC_SCOPES = 'openid profile email groups';
export const DEFAULT_CADDY_ADMIN_URL = 'http://caddy:2019';
export const DEFAULT_CADDY_FILE_PATH = '/etc/caddy/Caddyfile';
export const DEFAULT_DOCKER_HOST = '/var/run/docker.sock';

export const DEFAULT_USER_PREFERENCES = {
  page_title: '',
  landing_tab: 'portal',
  open_in_new_tab: true,
  theme: 'dark',
  theme_accent: 'zinc',
  card_density: 'comfortable',
  card_size: 'icon',
  card_gap: 10,
  grid_margin: 'md',
  show_descriptions: true,
  show_health_dots: true,
  ui_scale: 1,
  text_scale: 1,
  icon_scale: 1,
  particles_enabled: true,
  particles_count: 60,
  particles_speed: 0.6,
  particles_opacity: 0.45,
  particles_links: true,
  clock_enabled: true,
  clock_format: '24h',
  clock_show_seconds: false,
  clock_timezone: '',
  weather_enabled: true,
  weather_unit: 'C',
  weather_location: '',
  weather_lat: '',
  weather_lon: '',
  search_enabled: true,
  search_focus_mode: 'manual',
  search_style: 'bar',
  search_engine: 'default',
  search_engine_url: '',
  search_engine_param: 'q',
};

export const DEFAULT_SYSTEM_SETTINGS = {
  search_engine_url: 'https://duckduckgo.com/',
  search_query_param: 'q',
  search_label: 'DuckDuckGo',
  search_icon: 'si:duckduckgo',
  weather_lat: '',
  weather_lon: '',
  weather_unit: 'C',
  site_icon: '',
  site_icon_mime: '',
  site_icon_updated_at: '',
};

function safeJsonParse(raw, fallback) {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/**
 * Lazily open and initialize `./data/lockeportal.db` in WAL mode with idempotent
 * schema migrations and built-in dashboard widget seeding.
 */
export function getDb() {
  const dataDir = ensureDataDir();
  const dbPath = path.join(dataDir, 'lockeportal.db');

  if (
    globalThis.__lockeportalDb &&
    globalThis.__lockeportalDbPath === dbPath
  ) {
    return globalThis.__lockeportalDb;
  }

  if (globalThis.__lockeportalDb) {
    try {
      globalThis.__lockeportalDb.close();
    } catch {
      // Ignore close error when switching DB paths
    }
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sub TEXT UNIQUE,
      username TEXT,
      email TEXT,
      groups_json TEXT,
      is_admin INTEGER,
      last_login TEXT,
      preferences_json TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS apps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      url TEXT NOT NULL,
      icon TEXT DEFAULT '',
      section TEXT NOT NULL DEFAULT 'portal',
      category TEXT NOT NULL DEFAULT 'General',
      sort_order INTEGER NOT NULL DEFAULT 0,
      allowed_groups_json TEXT NOT NULL DEFAULT '[]',
      health_check_url TEXT DEFAULT '',
      health_check_enabled INTEGER NOT NULL DEFAULT 1,
      enabled INTEGER NOT NULL DEFAULT 1,
      caddy_enabled INTEGER NOT NULL DEFAULT 0,
      caddy_config TEXT NOT NULL DEFAULT '',
      created_at TEXT,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS dashboard_widgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      provider TEXT DEFAULT '',
      title TEXT NOT NULL,
      url TEXT DEFAULT '',
      encrypted_credentials TEXT DEFAULT '',
      config_json TEXT NOT NULL DEFAULT '{}',
      grid_span INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_sub TEXT NOT NULL,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      description TEXT DEFAULT '',
      icon TEXT DEFAULT '',
      category TEXT NOT NULL DEFAULT 'General',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT,
      updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_bookmarks_user_sub ON bookmarks(user_sub);
  `);

  // Idempotent migration for Stage 1 databases missing users.preferences_json
  const userCols = db.prepare('PRAGMA table_info(users)').all();
  if (!userCols.some((c) => c.name === 'preferences_json')) {
    db.exec("ALTER TABLE users ADD COLUMN preferences_json TEXT NOT NULL DEFAULT '{}';");
  }

  // Idempotent migrations for apps.enabled and apps.health_check_enabled
  const appCols = db.prepare('PRAGMA table_info(apps)').all();
  if (!appCols.some((c) => c.name === 'enabled')) {
    db.exec('ALTER TABLE apps ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1;');
  }
  if (!appCols.some((c) => c.name === 'health_check_enabled')) {
    db.exec(
      'ALTER TABLE apps ADD COLUMN health_check_enabled INTEGER NOT NULL DEFAULT 1;'
    );
  }

  // Seed built-in dashboard widgets once if absent
  const telemetryRow = db
    .prepare("SELECT id FROM dashboard_widgets WHERE type = 'telemetry' LIMIT 1")
    .get();
  if (!telemetryRow) {
    db.prepare(
      `INSERT INTO dashboard_widgets (type, provider, title, url, encrypted_credentials, config_json, grid_span, sort_order, enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'telemetry',
      '',
      'System Telemetry',
      '',
      '',
      JSON.stringify({
        displayMode: 'bars',
        showCpu: true,
        showRam: true,
        showDisk: true,
        showGpu: true,
      }),
      2,
      0,
      1
    );
  }

  const healthRow = db
    .prepare("SELECT id FROM dashboard_widgets WHERE type = 'service_health' LIMIT 1")
    .get();
  if (!healthRow) {
    db.prepare(
      `INSERT INTO dashboard_widgets (type, provider, title, url, encrypted_credentials, config_json, grid_span, sort_order, enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'service_health',
      '',
      'Service Health',
      '',
      '',
      JSON.stringify({ showOfflineList: true }),
      2,
      1,
      1
    );
  }

  globalThis.__lockeportalDb = db;
  globalThis.__lockeportalDbPath = dbPath;
  return db;
}

// ---------------------------------------------------------------------------
// Key-Value Settings
// ---------------------------------------------------------------------------

export function getSetting(key) {
  const db = getDb();
  const row = db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .get(key);
  return row ? row.value : null;
}

export function getSettingsMap(keys) {
  const db = getDb();
  if (!Array.isArray(keys) || keys.length === 0) {
    const rows = db.prepare('SELECT key, value FROM settings').all();
    return new Map(rows.map((r) => [r.key, r.value]));
  }
  const placeholders = keys.map(() => '?').join(', ');
  const rows = db
    .prepare(`SELECT key, value FROM settings WHERE key IN (${placeholders})`)
    .all(...keys);
  return new Map(rows.map((r) => [r.key, r.value]));
}

export function setSetting(key, value) {
  const db = getDb();
  db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(key, value == null ? '' : String(value));
}

export function deleteSetting(key) {
  const db = getDb();
  db.prepare('DELETE FROM settings WHERE key = ?').run(key);
}

// ---------------------------------------------------------------------------
// OIDC Configuration
// ---------------------------------------------------------------------------

export function isOidcConfigured() {
  const issuerUrl = getSetting('oidc_issuer_url');
  return Boolean(issuerUrl && issuerUrl.trim().length > 0);
}

export function getOidcConfig() {
  const map = getSettingsMap([
    'oidc_issuer_url',
    'oidc_client_id',
    'oidc_client_secret_enc',
    'oidc_admin_group',
    'oidc_scopes',
  ]);

  const issuerUrl = (map.get('oidc_issuer_url') || '').trim();
  const clientId = (map.get('oidc_client_id') || '').trim();
  const adminGroup = (map.get('oidc_admin_group') || '').trim();
  const scopes = (map.get('oidc_scopes') || '').trim() || DEFAULT_OIDC_SCOPES;
  const encryptedSecret = map.get('oidc_client_secret_enc') || '';

  let clientSecret = '';
  if (encryptedSecret) {
    try {
      clientSecret = decrypt(encryptedSecret);
    } catch (err) {
      console.error('Failed to decrypt stored OIDC client secret:', err);
      clientSecret = '';
    }
  }

  return {
    issuerUrl,
    clientId,
    clientSecret,
    hasClientSecret: Boolean(encryptedSecret),
    adminGroup,
    scopes,
    isConfigured: Boolean(issuerUrl),
  };
}

export function getPublicOidcConfig() {
  const config = getOidcConfig();
  return {
    issuerUrl: config.issuerUrl,
    clientId: config.clientId,
    hasClientSecret: config.hasClientSecret,
    adminGroup: config.adminGroup,
    scopes: config.scopes,
    isConfigured: config.isConfigured,
  };
}

export function saveOidcConfig({
  issuerUrl,
  clientId,
  clientSecret,
  clearClientSecret = false,
  adminGroup = '',
  scopes = DEFAULT_OIDC_SCOPES,
}) {
  const db = getDb();
  const upsertStmt = db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  );
  const deleteStmt = db.prepare('DELETE FROM settings WHERE key = ?');

  const saveTx = db.transaction(() => {
    upsertStmt.run('oidc_issuer_url', issuerUrl);
    upsertStmt.run('oidc_client_id', clientId);
    upsertStmt.run('oidc_admin_group', adminGroup);
    upsertStmt.run('oidc_scopes', scopes || DEFAULT_OIDC_SCOPES);

    if (clearClientSecret) {
      deleteStmt.run('oidc_client_secret_enc');
    } else if (typeof clientSecret === 'string' && clientSecret.length > 0) {
      upsertStmt.run('oidc_client_secret_enc', encrypt(clientSecret));
    }
  });

  saveTx();
}

// ---------------------------------------------------------------------------
// Caddy & Global System Settings
// ---------------------------------------------------------------------------

export function getCaddySettings() {
  const map = getSettingsMap([
    'caddy_enabled',
    'caddy_admin_url',
    'caddy_file_path',
  ]);
  const rawEnabled = map.get('caddy_enabled');
  return {
    enabled: rawEnabled === '1' || rawEnabled === 'true',
    adminUrl: (map.get('caddy_admin_url') || '').trim() || DEFAULT_CADDY_ADMIN_URL,
    filePath: (map.get('caddy_file_path') || '').trim() || DEFAULT_CADDY_FILE_PATH,
  };
}

export function saveCaddySettings({ enabled, adminUrl, filePath }) {
  const db = getDb();
  const upsertStmt = db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  );
  const tx = db.transaction(() => {
    upsertStmt.run('caddy_enabled', enabled ? '1' : '0');
    upsertStmt.run(
      'caddy_admin_url',
      (adminUrl || '').trim() || DEFAULT_CADDY_ADMIN_URL
    );
    upsertStmt.run(
      'caddy_file_path',
      (filePath || '').trim() || DEFAULT_CADDY_FILE_PATH
    );
  });
  tx();
  return getCaddySettings();
}

export function getDockerSettings() {
  const savedHost = (getSetting('docker_host') || '').trim();
  const envHost = (
    process.env.DOCKER_SOCKET ||
    process.env.DOCKER_HOST ||
    ''
  ).trim();
  return {
    host: savedHost,
    effectiveHost: savedHost || envHost || DEFAULT_DOCKER_HOST,
    envHost,
    source: savedHost ? 'database' : envHost ? 'env' : 'default',
  };
}

export function saveDockerSettings({ host = '' } = {}) {
  const normalized = typeof host === 'string' ? host.trim() : '';
  if (normalized) {
    setSetting('docker_host', normalized);
  } else {
    deleteSetting('docker_host');
  }
  return getDockerSettings();
}

export function getSystemSettings() {
  const map = getSettingsMap([
    'search_engine_url',
    'search_query_param',
    'search_label',
    'search_icon',
    'weather_lat',
    'weather_lon',
    'weather_unit',
    'site_icon',
    'site_icon_mime',
    'site_icon_updated_at',
  ]);
  return {
    search_engine_url:
      map.get('search_engine_url') ?? DEFAULT_SYSTEM_SETTINGS.search_engine_url,
    search_query_param:
      (map.get('search_query_param') || '').trim() ||
      DEFAULT_SYSTEM_SETTINGS.search_query_param,
    search_label:
      map.get('search_label') ?? DEFAULT_SYSTEM_SETTINGS.search_label,
    search_icon:
      map.get('search_icon') ?? DEFAULT_SYSTEM_SETTINGS.search_icon,
    weather_lat: map.get('weather_lat') ?? DEFAULT_SYSTEM_SETTINGS.weather_lat,
    weather_lon: map.get('weather_lon') ?? DEFAULT_SYSTEM_SETTINGS.weather_lon,
    weather_unit:
      map.get('weather_unit') === 'F'
        ? 'F'
        : DEFAULT_SYSTEM_SETTINGS.weather_unit,
    site_icon: map.get('site_icon') ?? DEFAULT_SYSTEM_SETTINGS.site_icon,
    site_icon_mime:
      map.get('site_icon_mime') ?? DEFAULT_SYSTEM_SETTINGS.site_icon_mime,
    site_icon_updated_at:
      map.get('site_icon_updated_at') ??
      DEFAULT_SYSTEM_SETTINGS.site_icon_updated_at,
  };
}

export function getSiteIconData() {
  const map = getSettingsMap([
    'site_icon',
    'site_icon_mime',
    'site_icon_data',
    'site_icon_updated_at',
  ]);
  return {
    icon: (map.get('site_icon') || '').trim(),
    mime: (map.get('site_icon_mime') || '').trim(),
    dataBase64: map.get('site_icon_data') || '',
    updatedAt: (map.get('site_icon_updated_at') || '').trim(),
  };
}

export function saveSiteIcon({ icon = '', mime = '', dataBase64 = '' } = {}) {
  const db = getDb();
  const upsertStmt = db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  );
  const now = String(Date.now());
  const tx = db.transaction(() => {
    upsertStmt.run('site_icon', String(icon || '').trim());
    upsertStmt.run('site_icon_mime', String(mime || '').trim());
    upsertStmt.run('site_icon_data', String(dataBase64 || ''));
    upsertStmt.run('site_icon_updated_at', now);
  });
  tx();
  return getSystemSettings();
}

export function resetSiteIcon() {
  return saveSiteIcon({ icon: '', mime: '', dataBase64: '' });
}

export function saveSystemSettings(patch = {}) {
  const current = getSystemSettings();
  const next = {
    search_engine_url:
      typeof patch.search_engine_url === 'string'
        ? patch.search_engine_url.trim()
        : current.search_engine_url,
    search_query_param:
      typeof patch.search_query_param === 'string' && patch.search_query_param.trim()
        ? patch.search_query_param.trim()
        : current.search_query_param,
    search_label:
      typeof patch.search_label === 'string'
        ? patch.search_label.trim()
        : current.search_label,
    search_icon:
      typeof patch.search_icon === 'string'
        ? patch.search_icon.trim()
        : current.search_icon,
    weather_lat:
      patch.weather_lat !== undefined
        ? String(patch.weather_lat ?? '').trim()
        : current.weather_lat,
    weather_lon:
      patch.weather_lon !== undefined
        ? String(patch.weather_lon ?? '').trim()
        : current.weather_lon,
    weather_unit:
      patch.weather_unit === 'F' || patch.weather_unit === 'C'
        ? patch.weather_unit
        : current.weather_unit,
  };

  const db = getDb();
  const upsertStmt = db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  );
  const tx = db.transaction(() => {
    for (const [k, v] of Object.entries(next)) {
      upsertStmt.run(k, v);
    }
  });
  tx();
  return getSystemSettings();
}

// ---------------------------------------------------------------------------
// Users & Per-User Preferences
// ---------------------------------------------------------------------------

export function upsertUser({ sub, username, email, groups, isAdmin }) {
  const db = getDb();
  const now = new Date().toISOString();
  const groupsJson = JSON.stringify(Array.isArray(groups) ? groups : []);

  db.prepare(
    `INSERT INTO users (sub, username, email, groups_json, is_admin, last_login, preferences_json)
     VALUES (?, ?, ?, ?, ?, ?, '{}')
     ON CONFLICT(sub) DO UPDATE SET
       username = excluded.username,
       email = excluded.email,
       groups_json = excluded.groups_json,
       is_admin = excluded.is_admin,
       last_login = excluded.last_login`
  ).run(sub, username, email || null, groupsJson, isAdmin ? 1 : 0, now);
}

const VALID_ACCENTS = new Set(['zinc', 'emerald', 'sky', 'amber', 'rose', 'indigo']);
const VALID_LANDING = new Set(['bookmarks', 'portal', 'services', 'dashboard']);
const VALID_DENSITY = new Set(['compact', 'comfortable']);
const VALID_CLOCK_FORMAT = new Set(['24h', '12h']);
const VALID_WEATHER_UNIT = new Set(['C', 'F']);
const VALID_FOCUS_MODE = new Set(['manual', 'auto']);
const VALID_SEARCH_STYLE = new Set(['bar', 'minimal']);
const VALID_SEARCH_ENGINES = new Set([
  'default',
  'duckduckgo',
  'google',
  'brave',
  'kagi',
  'custom',
]);

function clampNumber(val, min, max, fallback, isInt = false) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(min, Math.min(max, n));
  return isInt ? Math.round(clamped) : Math.round(clamped * 100) / 100;
}

export function normalizeUserPreferences(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    page_title:
      typeof src.page_title === 'string'
        ? src.page_title.trim().slice(0, 60)
        : DEFAULT_USER_PREFERENCES.page_title,
    landing_tab: VALID_LANDING.has(src.landing_tab)
      ? src.landing_tab
      : DEFAULT_USER_PREFERENCES.landing_tab,
    open_in_new_tab:
      typeof src.open_in_new_tab === 'boolean'
        ? src.open_in_new_tab
        : DEFAULT_USER_PREFERENCES.open_in_new_tab,
    theme: VALID_THEME_IDS.has(src.theme)
      ? src.theme
      : DEFAULT_USER_PREFERENCES.theme,
    theme_accent: VALID_ACCENTS.has(src.theme_accent)
      ? src.theme_accent
      : DEFAULT_USER_PREFERENCES.theme_accent,
    card_density: VALID_DENSITY.has(src.card_density)
      ? src.card_density
      : DEFAULT_USER_PREFERENCES.card_density,
    card_size: VALID_CARD_SIZES.has(src.card_size)
      ? src.card_size
      : DEFAULT_USER_PREFERENCES.card_size,
    card_gap: clampNumber(
      src.card_gap,
      4,
      28,
      DEFAULT_USER_PREFERENCES.card_gap,
      true
    ),
    grid_margin: VALID_GRID_MARGINS.has(src.grid_margin)
      ? src.grid_margin
      : DEFAULT_USER_PREFERENCES.grid_margin,
    show_descriptions:
      typeof src.show_descriptions === 'boolean'
        ? src.show_descriptions
        : DEFAULT_USER_PREFERENCES.show_descriptions,
    show_health_dots:
      typeof src.show_health_dots === 'boolean'
        ? src.show_health_dots
        : DEFAULT_USER_PREFERENCES.show_health_dots,
    ui_scale: clampNumber(
      src.ui_scale,
      0.85,
      1.35,
      DEFAULT_USER_PREFERENCES.ui_scale
    ),
    text_scale: clampNumber(
      src.text_scale,
      0.85,
      1.35,
      DEFAULT_USER_PREFERENCES.text_scale
    ),
    icon_scale: clampNumber(
      src.icon_scale,
      0.75,
      1.5,
      DEFAULT_USER_PREFERENCES.icon_scale
    ),
    particles_enabled:
      typeof src.particles_enabled === 'boolean'
        ? src.particles_enabled
        : DEFAULT_USER_PREFERENCES.particles_enabled,
    particles_count: clampNumber(
      src.particles_count,
      15,
      140,
      DEFAULT_USER_PREFERENCES.particles_count,
      true
    ),
    particles_speed: clampNumber(
      src.particles_speed,
      0.1,
      2.0,
      DEFAULT_USER_PREFERENCES.particles_speed
    ),
    particles_opacity: clampNumber(
      src.particles_opacity,
      0.1,
      1.0,
      DEFAULT_USER_PREFERENCES.particles_opacity
    ),
    particles_links:
      typeof src.particles_links === 'boolean'
        ? src.particles_links
        : DEFAULT_USER_PREFERENCES.particles_links,
    clock_enabled:
      typeof src.clock_enabled === 'boolean'
        ? src.clock_enabled
        : DEFAULT_USER_PREFERENCES.clock_enabled,
    clock_format: VALID_CLOCK_FORMAT.has(src.clock_format)
      ? src.clock_format
      : DEFAULT_USER_PREFERENCES.clock_format,
    clock_show_seconds:
      typeof src.clock_show_seconds === 'boolean'
        ? src.clock_show_seconds
        : DEFAULT_USER_PREFERENCES.clock_show_seconds,
    clock_timezone:
      typeof src.clock_timezone === 'string'
        ? src.clock_timezone.trim().slice(0, 80)
        : DEFAULT_USER_PREFERENCES.clock_timezone,
    weather_enabled:
      typeof src.weather_enabled === 'boolean'
        ? src.weather_enabled
        : DEFAULT_USER_PREFERENCES.weather_enabled,
    weather_unit: VALID_WEATHER_UNIT.has(src.weather_unit)
      ? src.weather_unit
      : DEFAULT_USER_PREFERENCES.weather_unit,
    weather_location:
      typeof src.weather_location === 'string'
        ? src.weather_location.trim().slice(0, 80)
        : DEFAULT_USER_PREFERENCES.weather_location,
    weather_lat:
      src.weather_lat !== undefined && src.weather_lat !== null
        ? String(src.weather_lat).trim().slice(0, 24)
        : DEFAULT_USER_PREFERENCES.weather_lat,
    weather_lon:
      src.weather_lon !== undefined && src.weather_lon !== null
        ? String(src.weather_lon).trim().slice(0, 24)
        : DEFAULT_USER_PREFERENCES.weather_lon,
    search_enabled:
      typeof src.search_enabled === 'boolean'
        ? src.search_enabled
        : DEFAULT_USER_PREFERENCES.search_enabled,
    search_focus_mode: VALID_FOCUS_MODE.has(src.search_focus_mode)
      ? src.search_focus_mode
      : DEFAULT_USER_PREFERENCES.search_focus_mode,
    search_style: VALID_SEARCH_STYLE.has(src.search_style)
      ? src.search_style
      : DEFAULT_USER_PREFERENCES.search_style,
    search_engine: VALID_SEARCH_ENGINES.has(src.search_engine)
      ? src.search_engine
      : DEFAULT_USER_PREFERENCES.search_engine,
    search_engine_url:
      typeof src.search_engine_url === 'string'
        ? src.search_engine_url.trim().slice(0, 256)
        : DEFAULT_USER_PREFERENCES.search_engine_url,
    search_engine_param:
      typeof src.search_engine_param === 'string' && src.search_engine_param.trim()
        ? src.search_engine_param.trim().slice(0, 40)
        : DEFAULT_USER_PREFERENCES.search_engine_param,
  };
}

export function getUserPreferences(sub) {
  if (!sub) return { ...DEFAULT_USER_PREFERENCES };
  const db = getDb();
  const row = db
    .prepare('SELECT preferences_json FROM users WHERE sub = ?')
    .get(sub);
  if (!row) return { ...DEFAULT_USER_PREFERENCES };
  return normalizeUserPreferences(safeJsonParse(row.preferences_json, {}));
}

export function saveUserPreferences(sub, patch = {}) {
  const db = getDb();
  const current = getUserPreferences(sub);
  const merged = normalizeUserPreferences({ ...current, ...(patch || {}) });
  db.prepare('UPDATE users SET preferences_json = ? WHERE sub = ?').run(
    JSON.stringify(merged),
    sub
  );
  return merged;
}

// ---------------------------------------------------------------------------
// Apps & Services
// ---------------------------------------------------------------------------

function formatAppRow(row) {
  if (!row) return null;
  const parsedGroups = safeJsonParse(row.allowed_groups_json, []);
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    url: row.url,
    icon: row.icon || '',
    section: row.section === 'services' ? 'services' : 'portal',
    category: row.category || 'General',
    sort_order: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0,
    allowed_groups: Array.isArray(parsedGroups)
      ? parsedGroups.map((g) => String(g).trim()).filter(Boolean)
      : [],
    health_check_url: row.health_check_url || '',
    health_check_enabled:
      row.health_check_enabled === undefined || row.health_check_enabled === null
        ? true
        : row.health_check_enabled === 1 || row.health_check_enabled === true,
    enabled:
      row.enabled === undefined || row.enabled === null
        ? true
        : row.enabled === 1 || row.enabled === true,
    caddy_enabled: row.caddy_enabled === 1 || row.caddy_enabled === true,
    caddy_config: row.caddy_config || '',
    created_at: row.created_at || null,
    updated_at: row.updated_at || null,
  };
}

export function normalizeAllowedGroups(input) {
  if (Array.isArray(input)) {
    return Array.from(
      new Set(input.map((item) => String(item).trim()).filter(Boolean))
    );
  }
  if (typeof input === 'string') {
    return Array.from(
      new Set(
        input
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      )
    );
  }
  return [];
}

export function listApps({ section, onlyEnabled = false } = {}) {
  const db = getDb();
  const enabledClause = onlyEnabled ? 'enabled = 1' : '';
  if (section === 'portal' || section === 'services') {
    const where = enabledClause ? `section = ? AND ${enabledClause}` : 'section = ?';
    return db
      .prepare(`SELECT * FROM apps WHERE ${where} ORDER BY sort_order ASC, id ASC`)
      .all(section)
      .map(formatAppRow);
  }
  const where = enabledClause ? `WHERE ${enabledClause}` : '';
  return db
    .prepare(`SELECT * FROM apps ${where} ORDER BY sort_order ASC, id ASC`)
    .all()
    .map(formatAppRow);
}

export function getAppById(id) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM apps WHERE id = ?').get(Number(id));
  return formatAppRow(row);
}

export function listActiveCaddyApps() {
  const db = getDb();
  return db
    .prepare(
      "SELECT * FROM apps WHERE enabled = 1 AND caddy_enabled = 1 AND TRIM(caddy_config) != '' ORDER BY sort_order ASC, id ASC"
    )
    .all()
    .map(formatAppRow);
}

export function createApp(input = {}) {
  const db = getDb();
  const now = new Date().toISOString();
  const section = input.section === 'services' ? 'services' : 'portal';
  const allowedGroups = normalizeAllowedGroups(input.allowed_groups);
  const maxRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM apps')
    .get();
  const sortOrder =
    input.sort_order !== undefined && Number.isFinite(Number(input.sort_order))
      ? Number(input.sort_order)
      : (maxRow?.max_order ?? -1) + 1;
  const enabled = input.enabled === false || input.enabled === 0 ? 0 : 1;
  const healthCheckEnabled =
    input.health_check_enabled === false || input.health_check_enabled === 0
      ? 0
      : 1;

  const info = db
    .prepare(
      `INSERT INTO apps (
        name, description, url, icon, section, category, sort_order,
        allowed_groups_json, health_check_url, health_check_enabled, enabled,
        caddy_enabled, caddy_config, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(input.name || '').trim(),
      String(input.description || '').trim(),
      String(input.url || '').trim(),
      String(input.icon || '').trim(),
      section,
      String(input.category || 'General').trim() || 'General',
      sortOrder,
      JSON.stringify(allowedGroups),
      String(input.health_check_url || '').trim(),
      healthCheckEnabled,
      enabled,
      input.caddy_enabled ? 1 : 0,
      String(input.caddy_config || '').replace(/\r\n/g, '\n'),
      now,
      now
    );

  return getAppById(info.lastInsertRowid);
}

export function updateApp(id, patch = {}) {
  const existing = getAppById(id);
  if (!existing) return null;

  const next = {
    name:
      patch.name !== undefined ? String(patch.name).trim() : existing.name,
    description:
      patch.description !== undefined
        ? String(patch.description).trim()
        : existing.description,
    url: patch.url !== undefined ? String(patch.url).trim() : existing.url,
    icon: patch.icon !== undefined ? String(patch.icon).trim() : existing.icon,
    section:
      patch.section !== undefined
        ? patch.section === 'services'
          ? 'services'
          : 'portal'
        : existing.section,
    category:
      patch.category !== undefined
        ? String(patch.category).trim() || 'General'
        : existing.category,
    sort_order:
      patch.sort_order !== undefined && Number.isFinite(Number(patch.sort_order))
        ? Number(patch.sort_order)
        : existing.sort_order,
    allowed_groups:
      patch.allowed_groups !== undefined
        ? normalizeAllowedGroups(patch.allowed_groups)
        : existing.allowed_groups,
    health_check_url:
      patch.health_check_url !== undefined
        ? String(patch.health_check_url).trim()
        : existing.health_check_url,
    health_check_enabled:
      patch.health_check_enabled !== undefined
        ? Boolean(patch.health_check_enabled)
        : existing.health_check_enabled,
    enabled:
      patch.enabled !== undefined ? Boolean(patch.enabled) : existing.enabled,
    caddy_enabled:
      patch.caddy_enabled !== undefined
        ? Boolean(patch.caddy_enabled)
        : existing.caddy_enabled,
    caddy_config:
      patch.caddy_config !== undefined
        ? String(patch.caddy_config).replace(/\r\n/g, '\n')
        : existing.caddy_config,
  };

  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE apps SET
      name = ?, description = ?, url = ?, icon = ?, section = ?, category = ?,
      sort_order = ?, allowed_groups_json = ?, health_check_url = ?,
      health_check_enabled = ?, enabled = ?, caddy_enabled = ?, caddy_config = ?,
      updated_at = ?
     WHERE id = ?`
  ).run(
    next.name,
    next.description,
    next.url,
    next.icon,
    next.section,
    next.category,
    next.sort_order,
    JSON.stringify(next.allowed_groups),
    next.health_check_url,
    next.health_check_enabled ? 1 : 0,
    next.enabled ? 1 : 0,
    next.caddy_enabled ? 1 : 0,
    next.caddy_config,
    now,
    existing.id
  );

  return getAppById(existing.id);
}

export function deleteApp(id) {
  const existing = getAppById(id);
  if (!existing) return null;
  const db = getDb();
  db.prepare('DELETE FROM apps WHERE id = ?').run(existing.id);
  return existing;
}

// ---------------------------------------------------------------------------
// Dashboard Widgets
// ---------------------------------------------------------------------------

function formatWidgetRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    type: row.type,
    provider: row.provider || '',
    title: row.title,
    url: row.url || '',
    encrypted_credentials: row.encrypted_credentials || '',
    has_credentials: Boolean(row.encrypted_credentials),
    config: safeJsonParse(row.config_json, {}),
    grid_span: Math.max(1, Math.min(4, Number(row.grid_span) || 1)),
    sort_order: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0,
    enabled: row.enabled === 1 || row.enabled === true,
  };
}

export function listDashboardWidgets({ onlyEnabled = false } = {}) {
  const db = getDb();
  const sql = onlyEnabled
    ? 'SELECT * FROM dashboard_widgets WHERE enabled = 1 ORDER BY sort_order ASC, id ASC'
    : 'SELECT * FROM dashboard_widgets ORDER BY sort_order ASC, id ASC';
  return db.prepare(sql).all().map(formatWidgetRow);
}

export function getDashboardWidgetById(id) {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM dashboard_widgets WHERE id = ?')
    .get(Number(id));
  return formatWidgetRow(row);
}

export function createDashboardWidget(input = {}) {
  const db = getDb();
  const maxRow = db
    .prepare(
      'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM dashboard_widgets'
    )
    .get();
  const sortOrder =
    input.sort_order !== undefined && Number.isFinite(Number(input.sort_order))
      ? Number(input.sort_order)
      : (maxRow?.max_order ?? -1) + 1;

  const gridSpan = Math.max(1, Math.min(4, Number(input.grid_span) || 1));

  const info = db
    .prepare(
      `INSERT INTO dashboard_widgets (
        type, provider, title, url, encrypted_credentials, config_json,
        grid_span, sort_order, enabled
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(input.type || 'service_integration'),
      String(input.provider || '').trim(),
      String(input.title || '').trim(),
      String(input.url || '').trim(),
      String(input.encrypted_credentials || ''),
      JSON.stringify(input.config && typeof input.config === 'object' ? input.config : {}),
      gridSpan,
      sortOrder,
      input.enabled === false || input.enabled === 0 ? 0 : 1
    );

  return getDashboardWidgetById(info.lastInsertRowid);
}

export function updateDashboardWidget(id, patch = {}) {
  const existing = getDashboardWidgetById(id);
  if (!existing) return null;

  const next = {
    type: existing.type,
    provider:
      patch.provider !== undefined
        ? String(patch.provider).trim()
        : existing.provider,
    title:
      patch.title !== undefined ? String(patch.title).trim() : existing.title,
    url: patch.url !== undefined ? String(patch.url).trim() : existing.url,
    encrypted_credentials:
      patch.encrypted_credentials !== undefined
        ? String(patch.encrypted_credentials)
        : existing.encrypted_credentials,
    config:
      patch.config !== undefined && typeof patch.config === 'object' && patch.config !== null
        ? patch.config
        : existing.config,
    grid_span:
      patch.grid_span !== undefined
        ? Math.max(1, Math.min(4, Number(patch.grid_span) || 1))
        : existing.grid_span,
    sort_order:
      patch.sort_order !== undefined && Number.isFinite(Number(patch.sort_order))
        ? Number(patch.sort_order)
        : existing.sort_order,
    enabled:
      patch.enabled !== undefined ? Boolean(patch.enabled) : existing.enabled,
  };

  const db = getDb();
  db.prepare(
    `UPDATE dashboard_widgets SET
      provider = ?, title = ?, url = ?, encrypted_credentials = ?,
      config_json = ?, grid_span = ?, sort_order = ?, enabled = ?
     WHERE id = ?`
  ).run(
    next.provider,
    next.title,
    next.url,
    next.encrypted_credentials,
    JSON.stringify(next.config),
    next.grid_span,
    next.sort_order,
    next.enabled ? 1 : 0,
    existing.id
  );

  return getDashboardWidgetById(existing.id);
}

export function deleteDashboardWidget(id) {
  const existing = getDashboardWidgetById(id);
  if (!existing) return null;
  const db = getDb();
  db.prepare('DELETE FROM dashboard_widgets WHERE id = ?').run(existing.id);
  return existing;
}

export function reorderDashboardWidgets(orderedIds = []) {
  if (!Array.isArray(orderedIds)) return listDashboardWidgets();
  const db = getDb();
  const stmt = db.prepare('UPDATE dashboard_widgets SET sort_order = ? WHERE id = ?');
  const tx = db.transaction(() => {
    orderedIds.forEach((id, index) => {
      const numericId = Number(id);
      if (Number.isInteger(numericId) && numericId > 0) {
        stmt.run(index, numericId);
      }
    });
  });
  tx();
  return listDashboardWidgets();
}

// ---------------------------------------------------------------------------
// JSON Backup Export & Import (100% SQLite, zero config.yml)
// ---------------------------------------------------------------------------

const BACKUP_SETTING_KEYS = [
  'oidc_issuer_url',
  'oidc_client_id',
  'oidc_admin_group',
  'oidc_scopes',
  'caddy_enabled',
  'caddy_admin_url',
  'caddy_file_path',
  'docker_host',
  'search_engine_url',
  'search_query_param',
  'search_label',
  'search_icon',
  'weather_lat',
  'weather_lon',
  'weather_unit',
  'site_icon',
  'site_icon_mime',
  'site_icon_data',
  'site_icon_updated_at',
];

export function exportBackupData() {
  const map = getSettingsMap(BACKUP_SETTING_KEYS);
  const settings = {};
  for (const key of BACKUP_SETTING_KEYS) {
    if (map.has(key)) {
      settings[key] = map.get(key);
    }
  }

  const apps = listApps().map((app) => ({
    name: app.name,
    description: app.description,
    url: app.url,
    icon: app.icon,
    section: app.section,
    category: app.category,
    sort_order: app.sort_order,
    allowed_groups: app.allowed_groups,
    health_check_url: app.health_check_url,
    health_check_enabled: app.health_check_enabled,
    enabled: app.enabled,
    caddy_enabled: app.caddy_enabled,
    caddy_config: app.caddy_config,
  }));

  const dashboard_widgets = listDashboardWidgets().map((widget) => ({
    type: widget.type,
    provider: widget.provider,
    title: widget.title,
    url: widget.url,
    config: widget.config,
    grid_span: widget.grid_span,
    sort_order: widget.sort_order,
    enabled: widget.enabled,
  }));

  return {
    format: 'lockeportal-backup',
    version: 1,
    exported_at: new Date().toISOString(),
    settings,
    apps,
    dashboard_widgets,
  };
}

export function importBackupData(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Backup payload must be a JSON object.');
  }
  if (!Array.isArray(payload.apps)) {
    throw new Error('Backup payload must contain an apps array.');
  }

  const db = getDb();
  const upsertSetting = db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  );

  // Preserve encrypted credentials for matching provider+title+url widgets if present
  const existingWidgets = listDashboardWidgets();
  const credLookup = new Map(
    existingWidgets
      .filter((w) => w.encrypted_credentials)
      .map((w) => [`${w.type}:${w.provider}:${w.title}:${w.url}`, w.encrypted_credentials])
  );

  const tx = db.transaction(() => {
    if (payload.settings && typeof payload.settings === 'object') {
      for (const key of BACKUP_SETTING_KEYS) {
        if (payload.settings[key] !== undefined && payload.settings[key] !== null) {
          upsertSetting.run(key, String(payload.settings[key]));
        }
      }
    }

    db.prepare('DELETE FROM apps').run();
    const insertApp = db.prepare(
      `INSERT INTO apps (
        name, description, url, icon, section, category, sort_order,
        allowed_groups_json, health_check_url, health_check_enabled, enabled,
        caddy_enabled, caddy_config, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const now = new Date().toISOString();
    payload.apps.forEach((app, idx) => {
      if (!app || typeof app.name !== 'string' || typeof app.url !== 'string') {
        throw new Error(`Invalid app entry at index ${idx}.`);
      }
      insertApp.run(
        app.name.trim(),
        String(app.description || '').trim(),
        app.url.trim(),
        String(app.icon || '').trim(),
        app.section === 'services' ? 'services' : 'portal',
        String(app.category || 'General').trim() || 'General',
        Number.isFinite(Number(app.sort_order)) ? Number(app.sort_order) : idx,
        JSON.stringify(normalizeAllowedGroups(app.allowed_groups)),
        String(app.health_check_url || '').trim(),
        app.health_check_enabled === false || app.health_check_enabled === 0 ? 0 : 1,
        app.enabled === false || app.enabled === 0 ? 0 : 1,
        app.caddy_enabled ? 1 : 0,
        String(app.caddy_config || '').replace(/\r\n/g, '\n'),
        now,
        now
      );
    });

    if (Array.isArray(payload.dashboard_widgets)) {
      db.prepare('DELETE FROM dashboard_widgets').run();
      const insertWidget = db.prepare(
        `INSERT INTO dashboard_widgets (
          type, provider, title, url, encrypted_credentials, config_json,
          grid_span, sort_order, enabled
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      payload.dashboard_widgets.forEach((w, idx) => {
        if (!w || typeof w.type !== 'string' || typeof w.title !== 'string') {
          return;
        }
        const credKey = `${w.type}:${w.provider || ''}:${w.title}:${w.url || ''}`;
        insertWidget.run(
          w.type,
          String(w.provider || '').trim(),
          w.title.trim(),
          String(w.url || '').trim(),
          credLookup.get(credKey) || '',
          JSON.stringify(w.config && typeof w.config === 'object' ? w.config : {}),
          Math.max(1, Math.min(4, Number(w.grid_span) || 1)),
          Number.isFinite(Number(w.sort_order)) ? Number(w.sort_order) : idx,
          w.enabled === false || w.enabled === 0 ? 0 : 1
        );
      });
    }
  });

  tx();

  // Ensure built-in widgets still exist even if an imported backup omitted them
  const hasTelemetry = db
    .prepare("SELECT id FROM dashboard_widgets WHERE type = 'telemetry' LIMIT 1")
    .get();
  if (!hasTelemetry) {
    createDashboardWidget({
      type: 'telemetry',
      title: 'System Telemetry',
      config: { displayMode: 'bars', showCpu: true, showRam: true, showDisk: true, showGpu: true },
      grid_span: 2,
      sort_order: 0,
      enabled: true,
    });
  }
  const hasHealth = db
    .prepare("SELECT id FROM dashboard_widgets WHERE type = 'service_health' LIMIT 1")
    .get();
  if (!hasHealth) {
    createDashboardWidget({
      type: 'service_health',
      title: 'Service Health',
      config: { showOfflineList: true },
      grid_span: 2,
      sort_order: 1,
      enabled: true,
    });
  }

  return {
    appsCount: listApps().length,
    widgetsCount: listDashboardWidgets().length,
  };
}

// ---------------------------------------------------------------------------
// Per-User Bookmarks
// ---------------------------------------------------------------------------

function formatBookmarkRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_sub: row.user_sub,
    title: row.title,
    url: row.url,
    description: row.description || '',
    icon: row.icon || '',
    category: row.category || 'General',
    sort_order: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0,
    created_at: row.created_at || null,
    updated_at: row.updated_at || null,
  };
}

export function listBookmarksByUser(userSub) {
  if (!userSub) return [];
  const db = getDb();
  return db
    .prepare(
      'SELECT * FROM bookmarks WHERE user_sub = ? ORDER BY sort_order ASC, id ASC'
    )
    .all(userSub)
    .map(formatBookmarkRow);
}

export function getBookmarkById(id, userSub) {
  if (!userSub) return null;
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM bookmarks WHERE id = ? AND user_sub = ?')
    .get(Number(id), userSub);
  return formatBookmarkRow(row);
}

export function createBookmark(userSub, input = {}) {
  const db = getDb();
  const now = new Date().toISOString();
  const maxRow = db
    .prepare(
      'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM bookmarks WHERE user_sub = ?'
    )
    .get(userSub);
  const sortOrder =
    input.sort_order !== undefined && Number.isFinite(Number(input.sort_order))
      ? Number(input.sort_order)
      : (maxRow?.max_order ?? -1) + 1;

  const info = db
    .prepare(
      `INSERT INTO bookmarks (
        user_sub, title, url, description, icon, category, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userSub,
      String(input.title || '').trim(),
      String(input.url || '').trim(),
      String(input.description || '').trim(),
      String(input.icon || '').trim(),
      String(input.category || 'General').trim() || 'General',
      sortOrder,
      now,
      now
    );

  return getBookmarkById(info.lastInsertRowid, userSub);
}

export function updateBookmark(id, userSub, patch = {}) {
  const existing = getBookmarkById(id, userSub);
  if (!existing) return null;

  const next = {
    title:
      patch.title !== undefined ? String(patch.title).trim() : existing.title,
    url: patch.url !== undefined ? String(patch.url).trim() : existing.url,
    description:
      patch.description !== undefined
        ? String(patch.description).trim()
        : existing.description,
    icon: patch.icon !== undefined ? String(patch.icon).trim() : existing.icon,
    category:
      patch.category !== undefined
        ? String(patch.category).trim() || 'General'
        : existing.category,
    sort_order:
      patch.sort_order !== undefined && Number.isFinite(Number(patch.sort_order))
        ? Number(patch.sort_order)
        : existing.sort_order,
  };

  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE bookmarks SET
      title = ?, url = ?, description = ?, icon = ?, category = ?, sort_order = ?, updated_at = ?
     WHERE id = ? AND user_sub = ?`
  ).run(
    next.title,
    next.url,
    next.description,
    next.icon,
    next.category,
    next.sort_order,
    now,
    existing.id,
    userSub
  );

  return getBookmarkById(existing.id, userSub);
}

export function deleteBookmark(id, userSub) {
  const existing = getBookmarkById(id, userSub);
  if (!existing) return null;
  const db = getDb();
  db.prepare('DELETE FROM bookmarks WHERE id = ? AND user_sub = ?').run(
    existing.id,
    userSub
  );
  return existing;
}

export function reorderBookmarks(userSub, orderedIds = []) {
  if (!userSub || !Array.isArray(orderedIds)) {
    return listBookmarksByUser(userSub);
  }
  const db = getDb();
  const stmt = db.prepare(
    'UPDATE bookmarks SET sort_order = ? WHERE id = ? AND user_sub = ?'
  );
  const tx = db.transaction(() => {
    orderedIds.forEach((id, index) => {
      const numericId = Number(id);
      if (Number.isInteger(numericId) && numericId > 0) {
        stmt.run(index, numericId, userSub);
      }
    });
  });
  tx();
  return listBookmarksByUser(userSub);
}

export function renameBookmarkCategory(userSub, oldCategory, newCategory) {
  if (!userSub) return [];
  const from = String(oldCategory || '').trim();
  const to = String(newCategory || '').trim() || 'General';
  if (!from || from === to) return listBookmarksByUser(userSub);
  const db = getDb();
  db.prepare(
    'UPDATE bookmarks SET category = ?, updated_at = ? WHERE user_sub = ? AND category = ?'
  ).run(to, new Date().toISOString(), userSub, from);
  return listBookmarksByUser(userSub);
}
