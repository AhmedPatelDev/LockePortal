import path from 'node:path';
import Database from 'better-sqlite3';
import {
  decrypt,
  encrypt,
  ensureDataDir,
  hashFingerprint,
  hashSecretOneWay,
  verifySecretOneWay,
} from '@/lib/crypto';
import {
  GRID_COLUMNS,
  MAX_GRID_COLUMNS,
  VALID_CARD_TYPE_SET,
  canPlaceRect,
  clampColSpan,
  clampGridColumns,
  clampGridX,
  clampGridY,
  clampRowSpan,
  findFirstFreeSlot,
  resolveOverlappingCards,
} from '@/lib/dashboard';
import {
  DEFAULT_SIDE_MARGIN,
  VALID_CARD_SIZES,
  normalizeGridMargin,
  normalizeTabGridMargins,
} from '@/lib/layout';
import { VALID_THEME_IDS } from '@/lib/themes';

export const DEFAULT_OIDC_SCOPES = 'openid profile email groups';
export const DEFAULT_CADDY_ADMIN_URL = 'http://caddy:2019';
export const DEFAULT_CADDY_FILE_PATH = '/etc/caddy/Caddyfile';
export const DEFAULT_DOCKER_HOST = '/var/run/docker.sock';

export const DEFAULT_USER_PREFERENCES = {
  page_title: '',
  landing_tab: 'auto',
  open_in_new_tab: true,
  theme: 'dark',
  card_density: 'comfortable',
  card_size: 'icon',
  card_gap: 10,
  grid_margin: DEFAULT_SIDE_MARGIN,
  tab_grid_margins: {},
  show_descriptions: true,
  show_health_dots: true,
  show_corner_brackets: true,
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
  rss_retention_days: 30,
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
  tab_label_bookmarks: 'Bookmarks',
  tab_label_portal: 'Portal',
  tab_label_rss: 'RSS',
  tab_label_dashboard: 'Dashboard',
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
      redirect_locally INTEGER NOT NULL DEFAULT 0,
      local_ip TEXT NOT NULL DEFAULT '',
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

    CREATE TABLE IF NOT EXISTS rss_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_sub TEXT NOT NULL,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT,
      updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_rss_categories_user_sub ON rss_categories(user_sub);

    CREATE TABLE IF NOT EXISTS rss_feeds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_sub TEXT NOT NULL,
      category_id INTEGER,
      url TEXT NOT NULL,
      title TEXT NOT NULL,
      site_url TEXT DEFAULT '',
      favicon_url TEXT DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1,
      last_fetched_at TEXT,
      last_error TEXT DEFAULT '',
      created_at TEXT,
      updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_rss_feeds_user_sub ON rss_feeds(user_sub);
    CREATE INDEX IF NOT EXISTS idx_rss_feeds_category_id ON rss_feeds(category_id);

    CREATE TABLE IF NOT EXISTS rss_articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_sub TEXT NOT NULL,
      feed_id INTEGER NOT NULL,
      dedupe_key TEXT NOT NULL,
      guid TEXT DEFAULT '',
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      summary TEXT DEFAULT '',
      image_url TEXT DEFAULT '',
      source_name TEXT DEFAULT '',
      source_favicon TEXT DEFAULT '',
      published_at TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      UNIQUE(user_sub, feed_id, dedupe_key)
    );
    CREATE INDEX IF NOT EXISTS idx_rss_articles_user_pub ON rss_articles(user_sub, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_rss_articles_feed ON rss_articles(feed_id);

    CREATE TABLE IF NOT EXISTS rss_saved_articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_sub TEXT NOT NULL,
      dedupe_key TEXT NOT NULL,
      article_id INTEGER,
      feed_id INTEGER,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      summary TEXT DEFAULT '',
      image_url TEXT DEFAULT '',
      source_name TEXT DEFAULT '',
      source_favicon TEXT DEFAULT '',
      published_at TEXT,
      saved_at TEXT NOT NULL,
      UNIQUE(user_sub, dedupe_key)
    );
    CREATE INDEX IF NOT EXISTS idx_rss_saved_user_at ON rss_saved_articles(user_sub, saved_at DESC);

    CREATE TABLE IF NOT EXISTS admin_dashboard_state (
      user_sub TEXT PRIMARY KEY,
      initialized INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS admin_dashboard_cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_sub TEXT NOT NULL,
      card_type TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      config_json TEXT NOT NULL DEFAULT '{}',
      col_span INTEGER NOT NULL DEFAULT 4,
      row_span INTEGER NOT NULL DEFAULT 2,
      grid_x INTEGER NOT NULL DEFAULT -1,
      grid_y INTEGER NOT NULL DEFAULT -1,
      collapsed INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT,
      updated_at TEXT
    );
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
  if (!appCols.some((c) => c.name === 'redirect_locally')) {
    db.exec(
      'ALTER TABLE apps ADD COLUMN redirect_locally INTEGER NOT NULL DEFAULT 0;'
    );
  }
  if (!appCols.some((c) => c.name === 'local_ip')) {
    db.exec("ALTER TABLE apps ADD COLUMN local_ip TEXT NOT NULL DEFAULT '';");
  }

  // Idempotent migration for admin_dashboard_cards explicit 2D coordinates (`grid_x`, `grid_y`)
  const dashCardCols = db.prepare('PRAGMA table_info(admin_dashboard_cards)').all();
  if (!dashCardCols.some((c) => c.name === 'grid_x')) {
    db.exec('ALTER TABLE admin_dashboard_cards ADD COLUMN grid_x INTEGER NOT NULL DEFAULT -1;');
  }
  if (!dashCardCols.some((c) => c.name === 'grid_y')) {
    db.exec('ALTER TABLE admin_dashboard_cards ADD COLUMN grid_y INTEGER NOT NULL DEFAULT -1;');
  }
  db.exec(
    'CREATE INDEX IF NOT EXISTS idx_admin_dashboard_cards_user ON admin_dashboard_cards(user_sub, grid_y ASC, grid_x ASC, id ASC);'
  );
  const unplacedCards = db
    .prepare(
      'SELECT * FROM admin_dashboard_cards WHERE grid_x < 0 OR grid_y < 0 ORDER BY user_sub ASC, sort_order ASC, id ASC'
    )
    .all();
  if (unplacedCards.length > 0) {
    const migrateCoordsTx = db.transaction(() => {
      const updateCoordStmt = db.prepare(
        'UPDATE admin_dashboard_cards SET grid_x = ?, grid_y = ?, row_span = ? WHERE id = ?'
      );
      const placedByUser = new Map();
      const existingPlaced = db
        .prepare('SELECT * FROM admin_dashboard_cards WHERE grid_x >= 0 AND grid_y >= 0')
        .all();
      for (const row of existingPlaced) {
        if (!placedByUser.has(row.user_sub)) placedByUser.set(row.user_sub, []);
        placedByUser.get(row.user_sub).push(row);
      }

      for (const row of unplacedCards) {
        if (!placedByUser.has(row.user_sub)) placedByUser.set(row.user_sub, []);
        const userPlaced = placedByUser.get(row.user_sub);
        const w = clampColSpan(row.col_span, 4);
        const h =
          row.row_span < 2 && row.card_type !== 'portal_app'
            ? 2
            : clampRowSpan(row.row_span, 2);
        const slot = findFirstFreeSlot(userPlaced, w, h, GRID_COLUMNS);
        updateCoordStmt.run(slot.x, slot.y, h, row.id);
        userPlaced.push({
          ...row,
          col_span: w,
          row_span: h,
          grid_x: slot.x,
          grid_y: slot.y,
        });
      }
    });
    migrateCoordsTx();
  }

  // Repair any pre-existing overlapping or out-of-bounds cards without moving valid widgets
  const allDashCards = db
    .prepare('SELECT * FROM admin_dashboard_cards ORDER BY id ASC')
    .all();
  if (allDashCards.length > 1) {
    const byUser = new Map();
    for (const row of allDashCards) {
      if (!byUser.has(row.user_sub)) byUser.set(row.user_sub, []);
      byUser.get(row.user_sub).push(row);
    }
    const repairTx = db.transaction(() => {
      const fixStmt = db.prepare(
        'UPDATE admin_dashboard_cards SET grid_x = ?, grid_y = ? WHERE id = ?'
      );
      for (const rows of byUser.values()) {
        const userMaxCols = Math.min(
          MAX_GRID_COLUMNS,
          rows.reduce(
            (m, r) =>
              Math.max(
                m,
                Math.max(0, Number(r.grid_x) || 0) +
                  clampColSpan(r.col_span, 4, MAX_GRID_COLUMNS)
              ),
            GRID_COLUMNS
          )
        );
        const { relocated } = resolveOverlappingCards(rows, userMaxCols);
        for (const item of relocated) {
          fixStmt.run(item.grid_x, item.grid_y, item.id);
        }
      }
    });
    repairTx();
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

  // One-time migration: make Dashboard the default landing tab for existing admins
  const migratedLanding = db
    .prepare("SELECT value FROM settings WHERE key = 'migration_admin_dashboard_landing_v1'")
    .get();
  if (!migratedLanding || migratedLanding.value !== '1') {
    const migrateTx = db.transaction(() => {
      const adminUsers = db
        .prepare('SELECT id, preferences_json FROM users WHERE is_admin = 1')
        .all();
      const updatePrefsStmt = db.prepare(
        'UPDATE users SET preferences_json = ? WHERE id = ?'
      );
      for (const admin of adminUsers) {
        const parsed = safeJsonParse(admin.preferences_json, {});
        if (!parsed.landing_tab || parsed.landing_tab === 'portal') {
          parsed.landing_tab = 'dashboard';
          updatePrefsStmt.run(JSON.stringify(parsed), admin.id);
        }
      }
      db.prepare(
        `INSERT INTO settings (key, value) VALUES ('migration_admin_dashboard_landing_v1', '1')
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      ).run();
    });
    migrateTx();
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
// Admin Vault Secret Key (One-way scrypt hash encrypted at rest)
// ---------------------------------------------------------------------------

const ADMIN_VAULT_SETTING_KEY = 'admin_vault_secret_enc';

export function isAdminSecretConfigured() {
  const stored = getSetting(ADMIN_VAULT_SETTING_KEY);
  return Boolean(stored && stored.trim().length > 0);
}

export function saveAdminSecretKey(rawSecret) {
  const scryptHash = hashSecretOneWay(rawSecret);
  const encryptedHash = encrypt(scryptHash);
  setSetting(ADMIN_VAULT_SETTING_KEY, encryptedHash);
  return {
    configured: true,
    fingerprint: hashFingerprint(scryptHash),
  };
}

export function getAdminSecretFingerprint() {
  const stored = getSetting(ADMIN_VAULT_SETTING_KEY);
  if (!stored) return '';
  try {
    const scryptHash = decrypt(stored);
    return hashFingerprint(scryptHash);
  } catch {
    return '';
  }
}

export function verifyAdminSecretKey(rawSecret) {
  const stored = getSetting(ADMIN_VAULT_SETTING_KEY);
  if (!stored || typeof rawSecret !== 'string' || !rawSecret) {
    return { valid: false, fingerprint: '' };
  }
  try {
    const scryptHash = decrypt(stored);
    const valid = verifySecretOneWay(rawSecret, scryptHash);
    return {
      valid,
      fingerprint: valid ? hashFingerprint(scryptHash) : '',
    };
  } catch {
    return { valid: false, fingerprint: '' };
  }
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
    'tab_label_bookmarks',
    'tab_label_portal',
    'tab_label_rss',
    'tab_label_dashboard',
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
    tab_label_bookmarks:
      (map.get('tab_label_bookmarks') || '').trim() ||
      DEFAULT_SYSTEM_SETTINGS.tab_label_bookmarks,
    tab_label_portal:
      (map.get('tab_label_portal') || '').trim() ||
      DEFAULT_SYSTEM_SETTINGS.tab_label_portal,
    tab_label_rss:
      (map.get('tab_label_rss') || '').trim() ||
      DEFAULT_SYSTEM_SETTINGS.tab_label_rss,
    tab_label_dashboard:
      (map.get('tab_label_dashboard') || '').trim() ||
      DEFAULT_SYSTEM_SETTINGS.tab_label_dashboard,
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
    tab_label_bookmarks:
      typeof patch.tab_label_bookmarks === 'string'
        ? patch.tab_label_bookmarks.trim().slice(0, 32) ||
          DEFAULT_SYSTEM_SETTINGS.tab_label_bookmarks
        : current.tab_label_bookmarks,
    tab_label_portal:
      typeof patch.tab_label_portal === 'string'
        ? patch.tab_label_portal.trim().slice(0, 32) ||
          DEFAULT_SYSTEM_SETTINGS.tab_label_portal
        : current.tab_label_portal,
    tab_label_rss:
      typeof patch.tab_label_rss === 'string'
        ? patch.tab_label_rss.trim().slice(0, 32) ||
          DEFAULT_SYSTEM_SETTINGS.tab_label_rss
        : current.tab_label_rss,
    tab_label_dashboard:
      typeof patch.tab_label_dashboard === 'string'
        ? patch.tab_label_dashboard.trim().slice(0, 32) ||
          DEFAULT_SYSTEM_SETTINGS.tab_label_dashboard
        : current.tab_label_dashboard,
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

const VALID_LANDING = new Set(['auto', 'bookmarks', 'portal', 'rss', 'services', 'dashboard']);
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
    grid_margin: normalizeGridMargin(
      src.grid_margin,
      DEFAULT_USER_PREFERENCES.grid_margin
    ),
    tab_grid_margins: normalizeTabGridMargins(src.tab_grid_margins),
    show_descriptions:
      typeof src.show_descriptions === 'boolean'
        ? src.show_descriptions
        : DEFAULT_USER_PREFERENCES.show_descriptions,
    show_health_dots:
      typeof src.show_health_dots === 'boolean'
        ? src.show_health_dots
        : DEFAULT_USER_PREFERENCES.show_health_dots,
    show_corner_brackets:
      typeof src.show_corner_brackets === 'boolean'
        ? src.show_corner_brackets
        : DEFAULT_USER_PREFERENCES.show_corner_brackets,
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
    rss_retention_days: clampNumber(
      src.rss_retention_days,
      1,
      365,
      DEFAULT_USER_PREFERENCES.rss_retention_days,
      true
    ),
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
    redirect_locally:
      row.redirect_locally === 1 || row.redirect_locally === true,
    local_ip: row.local_ip || '',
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
      "SELECT * FROM apps WHERE enabled = 1 AND redirect_locally = 0 AND caddy_enabled = 1 AND TRIM(caddy_config) != '' ORDER BY sort_order ASC, id ASC"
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
  const redirectLocally =
    input.redirect_locally === true || input.redirect_locally === 1 ? 1 : 0;
  const localIp = String(input.local_ip || '').trim();
  const caddyEnabled = redirectLocally ? 0 : input.caddy_enabled ? 1 : 0;

  const info = db
    .prepare(
      `INSERT INTO apps (
        name, description, url, icon, section, category, sort_order,
        allowed_groups_json, health_check_url, health_check_enabled, enabled,
        redirect_locally, local_ip, caddy_enabled, caddy_config, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
      redirectLocally,
      localIp,
      caddyEnabled,
      String(input.caddy_config || '').replace(/\r\n/g, '\n'),
      now,
      now
    );

  return getAppById(info.lastInsertRowid);
}

export function updateApp(id, patch = {}) {
  const existing = getAppById(id);
  if (!existing) return null;

  const nextRedirectLocally =
    patch.redirect_locally !== undefined
      ? Boolean(patch.redirect_locally)
      : existing.redirect_locally;
  const nextLocalIp =
    patch.local_ip !== undefined
      ? String(patch.local_ip || '').trim()
      : existing.local_ip;
  const nextCaddyEnabled = nextRedirectLocally
    ? false
    : patch.caddy_enabled !== undefined
      ? Boolean(patch.caddy_enabled)
      : existing.caddy_enabled;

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
    redirect_locally: nextRedirectLocally,
    local_ip: nextLocalIp,
    caddy_enabled: nextCaddyEnabled,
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
      health_check_enabled = ?, enabled = ?, redirect_locally = ?, local_ip = ?,
      caddy_enabled = ?, caddy_config = ?, updated_at = ?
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
    next.redirect_locally ? 1 : 0,
    next.local_ip,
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
// Per-Admin Customizable Dashboard Cards
// ---------------------------------------------------------------------------

function formatAdminDashboardCardRow(row) {
  if (!row) return null;
  const colSpan = clampColSpan(row.col_span, 4, MAX_GRID_COLUMNS);
  return {
    id: row.id,
    user_sub: row.user_sub,
    card_type: row.card_type,
    title: row.title || '',
    config: safeJsonParse(row.config_json, {}),
    col_span: colSpan,
    row_span: clampRowSpan(row.row_span, 2),
    grid_x: Number(row.grid_x) >= 0 ? clampGridX(row.grid_x, colSpan, MAX_GRID_COLUMNS) : 0,
    grid_y: Number(row.grid_y) >= 0 ? clampGridY(row.grid_y) : 0,
    collapsed: row.collapsed === 1 || row.collapsed === true,
    sort_order: Number.isFinite(Number(row.sort_order))
      ? Number(row.sort_order)
      : 0,
    created_at: row.created_at || null,
    updated_at: row.updated_at || null,
  };
}

export function ensureAdminDashboardInitialized(userSub) {
  if (!userSub) return;
  const db = getDb();
  const existingState = db
    .prepare('SELECT user_sub FROM admin_dashboard_state WHERE user_sub = ?')
    .get(String(userSub));
  if (existingState) return;

  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    const again = db
      .prepare('SELECT user_sub FROM admin_dashboard_state WHERE user_sub = ?')
      .get(String(userSub));
    if (again) return;

    db.prepare(
      'INSERT INTO admin_dashboard_state (user_sub, initialized, updated_at) VALUES (?, 1, ?)'
    ).run(String(userSub), now);

    const insertCard = db.prepare(
      `INSERT INTO admin_dashboard_cards (
        user_sub, card_type, title, config_json, col_span, row_span,
        grid_x, grid_y, collapsed, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    // Seed only clean starter cards (never force service integrations onto all admins)
    insertCard.run(
      String(userSub),
      'telemetry',
      'System Telemetry',
      JSON.stringify({
        displayMode: 'bars',
        showCpu: true,
        showRam: true,
        showDisk: true,
        showGpu: true,
      }),
      6,
      2,
      0,
      0,
      0,
      0,
      now,
      now
    );

    insertCard.run(
      String(userSub),
      'service_health',
      'Service Health',
      JSON.stringify({ showOfflineList: true, section: 'all' }),
      6,
      2,
      6,
      0,
      0,
      1,
      now,
      now
    );
  });
  tx();
}

export function listAdminDashboardCards(userSub) {
  if (!userSub) return [];
  ensureAdminDashboardInitialized(userSub);
  const db = getDb();
  return db
    .prepare(
      'SELECT * FROM admin_dashboard_cards WHERE user_sub = ? ORDER BY grid_y ASC, grid_x ASC, id ASC'
    )
    .all(String(userSub))
    .map(formatAdminDashboardCardRow);
}

export function getAdminDashboardCardById(id, userSub) {
  if (!userSub) return null;
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM admin_dashboard_cards WHERE id = ? AND user_sub = ?')
    .get(Number(id), String(userSub));
  return formatAdminDashboardCardRow(row);
}

export function createAdminDashboardCard(userSub, input = {}) {
  if (!userSub) throw new Error('userSub is required.');
  const cardType = String(input.card_type || '').trim();
  if (!VALID_CARD_TYPE_SET.has(cardType)) {
    throw new Error(`Invalid dashboard card type "${cardType}".`);
  }

  ensureAdminDashboardInitialized(userSub);
  const db = getDb();

  const rowSpan = clampRowSpan(input.row_span, 2);
  const hasPreferredX =
    input.grid_x !== undefined &&
    input.grid_x !== null &&
    input.grid_x !== '' &&
    Number.isFinite(Number(input.grid_x));
  const hasPreferredY =
    input.grid_y !== undefined &&
    input.grid_y !== null &&
    input.grid_y !== '' &&
    Number.isFinite(Number(input.grid_y));
  const preferredX = hasPreferredX ? Math.trunc(Number(input.grid_x)) : null;
  const preferredY = hasPreferredY ? Math.trunc(Number(input.grid_y)) : null;

  const collapsed = input.collapsed ? 1 : 0;
  const title =
    typeof input.title === 'string' ? input.title.trim().slice(0, 80) : '';
  const config =
    input.config && typeof input.config === 'object' && !Array.isArray(input.config)
      ? input.config
      : {};
  const now = new Date().toISOString();

  const insertTx = db.transaction(() => {
    const existingCards = db
      .prepare(
        'SELECT * FROM admin_dashboard_cards WHERE user_sub = ? ORDER BY grid_y ASC, grid_x ASC, id ASC'
      )
      .all(String(userSub))
      .map(formatAdminDashboardCardRow);

    const maxExistingRight = existingCards.reduce(
      (m, c) => Math.max(m, (Number(c.grid_x) || 0) + (Number(c.col_span) || 1)),
      GRID_COLUMNS
    );
    const gridCols =
      input.grid_columns !== undefined && input.grid_columns !== null
        ? Math.min(MAX_GRID_COLUMNS, clampGridColumns(input.grid_columns, GRID_COLUMNS))
        : Math.min(MAX_GRID_COLUMNS, maxExistingRight);
    const placementCols = Math.min(MAX_GRID_COLUMNS, Math.max(gridCols, maxExistingRight));
    const colSpan = clampColSpan(input.col_span, 4, gridCols);

    const maxRow = db
      .prepare(
        'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM admin_dashboard_cards WHERE user_sub = ?'
      )
      .get(String(userSub));
    const sortOrder =
      input.sort_order !== undefined && Number.isFinite(Number(input.sort_order))
        ? Number(input.sort_order)
        : (maxRow?.max_order ?? -1) + 1;

    // Only accept preferred (x, y) if strictly free & in bounds; otherwise pick the first empty space
    const preferredValid =
      preferredX !== null &&
      preferredY !== null &&
      canPlaceRect(
        existingCards,
        { x: preferredX, y: preferredY, w: colSpan, h: rowSpan },
        null,
        placementCols
      );

    const slot = preferredValid
      ? { x: preferredX, y: preferredY }
      : findFirstFreeSlot(existingCards, colSpan, rowSpan, gridCols, null, null);

    if (
      !canPlaceRect(
        existingCards,
        { x: slot.x, y: slot.y, w: colSpan, h: rowSpan },
        null,
        placementCols
      )
    ) {
      const err = new Error('Unable to find a non-overlapping grid slot for this widget.');
      err.code = 'GRID_COLLISION';
      throw err;
    }

    const info = db
      .prepare(
        `INSERT INTO admin_dashboard_cards (
          user_sub, card_type, title, config_json, col_span, row_span,
          grid_x, grid_y, collapsed, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        String(userSub),
        cardType,
        title,
        JSON.stringify(config),
        colSpan,
        rowSpan,
        slot.x,
        slot.y,
        collapsed,
        sortOrder,
        now,
        now
      );

    return getAdminDashboardCardById(info.lastInsertRowid, userSub);
  });

  return insertTx();
}

export function updateAdminDashboardCard(id, userSub, patch = {}) {
  const existing = getAdminDashboardCardById(id, userSub);
  if (!existing) return null;

  const allCards = listAdminDashboardCards(userSub);
  const maxExistingRight = allCards.reduce(
    (m, c) => Math.max(m, (Number(c.grid_x) || 0) + (Number(c.col_span) || 1)),
    GRID_COLUMNS
  );
  const requestedCols =
    patch.grid_columns !== undefined && patch.grid_columns !== null
      ? clampGridColumns(patch.grid_columns, GRID_COLUMNS)
      : GRID_COLUMNS;
  const gridCols = Math.min(MAX_GRID_COLUMNS, Math.max(requestedCols, maxExistingRight));

  const nextColSpan =
    patch.col_span !== undefined
      ? clampColSpan(patch.col_span, existing.col_span, gridCols)
      : existing.col_span;
  const nextRowSpan =
    patch.row_span !== undefined
      ? clampRowSpan(patch.row_span, existing.row_span)
      : existing.row_span;
  const nextGridX =
    patch.grid_x !== undefined
      ? clampGridX(patch.grid_x, nextColSpan, gridCols)
      : clampGridX(existing.grid_x, nextColSpan, gridCols);
  const nextGridY =
    patch.grid_y !== undefined
      ? clampGridY(patch.grid_y)
      : existing.grid_y;

  const geometryChanged =
    nextColSpan !== existing.col_span ||
    nextRowSpan !== existing.row_span ||
    nextGridX !== existing.grid_x ||
    nextGridY !== existing.grid_y;

  if (geometryChanged) {
    const fits = canPlaceRect(
      allCards,
      { x: nextGridX, y: nextGridY, w: nextColSpan, h: nextRowSpan },
      existing.id,
      gridCols
    );
    if (!fits) {
      const err = new Error('That grid position or size overlaps another widget.');
      err.code = 'GRID_COLLISION';
      throw err;
    }
  }

  const next = {
    title:
      patch.title !== undefined
        ? String(patch.title || '').trim().slice(0, 80)
        : existing.title,
    config:
      patch.config !== undefined &&
      typeof patch.config === 'object' &&
      patch.config !== null &&
      !Array.isArray(patch.config)
        ? patch.config
        : existing.config,
    col_span: nextColSpan,
    row_span: nextRowSpan,
    grid_x: nextGridX,
    grid_y: nextGridY,
    collapsed:
      patch.collapsed !== undefined
        ? Boolean(patch.collapsed)
        : existing.collapsed,
    sort_order:
      patch.sort_order !== undefined && Number.isFinite(Number(patch.sort_order))
        ? Number(patch.sort_order)
        : existing.sort_order,
  };

  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE admin_dashboard_cards SET
      title = ?, config_json = ?, col_span = ?, row_span = ?,
      grid_x = ?, grid_y = ?, collapsed = ?, sort_order = ?, updated_at = ?
     WHERE id = ? AND user_sub = ?`
  ).run(
    next.title,
    JSON.stringify(next.config),
    next.col_span,
    next.row_span,
    next.grid_x,
    next.grid_y,
    next.collapsed ? 1 : 0,
    next.sort_order,
    now,
    existing.id,
    String(userSub)
  );

  return getAdminDashboardCardById(existing.id, userSub);
}

export function deleteAdminDashboardCard(id, userSub) {
  const existing = getAdminDashboardCardById(id, userSub);
  if (!existing) return null;
  const db = getDb();
  db.prepare('DELETE FROM admin_dashboard_cards WHERE id = ? AND user_sub = ?').run(
    existing.id,
    String(userSub)
  );
  return existing;
}

export function reorderAdminDashboardCards(userSub, orderedIds = []) {
  if (!userSub) return [];
  ensureAdminDashboardInitialized(userSub);
  if (!Array.isArray(orderedIds)) return listAdminDashboardCards(userSub);

  const db = getDb();
  const stmt = db.prepare(
    'UPDATE admin_dashboard_cards SET sort_order = ?, updated_at = ? WHERE id = ? AND user_sub = ?'
  );
  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    orderedIds.forEach((id, index) => {
      const numericId = Number(id);
      if (Number.isInteger(numericId) && numericId > 0) {
        stmt.run(index, now, numericId, String(userSub));
      }
    });
  });
  tx();
  return listAdminDashboardCards(userSub);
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
  'tab_label_bookmarks',
  'tab_label_portal',
  'tab_label_rss',
  'tab_label_dashboard',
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
    redirect_locally: app.redirect_locally,
    local_ip: app.local_ip,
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
        redirect_locally, local_ip, caddy_enabled, caddy_config, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const now = new Date().toISOString();
    payload.apps.forEach((app, idx) => {
      if (!app || typeof app.name !== 'string' || typeof app.url !== 'string') {
        throw new Error(`Invalid app entry at index ${idx}.`);
      }
      const redirectLocally =
        app.redirect_locally === true || app.redirect_locally === 1 ? 1 : 0;
      const localIp = String(app.local_ip || '').trim();
      const caddyEnabled = redirectLocally ? 0 : app.caddy_enabled ? 1 : 0;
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
        redirectLocally,
        localIp,
        caddyEnabled,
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

// ---------------------------------------------------------------------------
// Per-User RSS Categories, Feeds, Cached Articles & Saved Articles
// ---------------------------------------------------------------------------

function formatRssCategoryRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_sub: row.user_sub,
    name: row.name,
    sort_order: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0,
    created_at: row.created_at || null,
    updated_at: row.updated_at || null,
  };
}

function formatRssFeedRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_sub: row.user_sub,
    category_id:
      row.category_id !== null && row.category_id !== undefined
        ? Number(row.category_id)
        : null,
    url: row.url,
    title: row.title,
    site_url: row.site_url || '',
    favicon_url: row.favicon_url || '',
    enabled: row.enabled === undefined || row.enabled === null ? true : row.enabled === 1 || row.enabled === true,
    last_fetched_at: row.last_fetched_at || null,
    last_error: row.last_error || '',
    created_at: row.created_at || null,
    updated_at: row.updated_at || null,
  };
}

function formatRssArticleRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_sub: row.user_sub,
    feed_id: Number(row.feed_id),
    category_id:
      row.category_id !== null && row.category_id !== undefined
        ? Number(row.category_id)
        : null,
    feed_title: row.feed_title || row.source_name || '',
    dedupe_key: row.dedupe_key,
    guid: row.guid || '',
    title: row.title,
    url: row.url,
    summary: row.summary || '',
    image_url: row.image_url || '',
    source_name: row.source_name || row.feed_title || '',
    source_favicon: row.source_favicon || '',
    published_at: row.published_at,
    fetched_at: row.fetched_at,
  };
}

function formatRssSavedRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_sub: row.user_sub,
    dedupe_key: row.dedupe_key,
    article_id:
      row.article_id !== null && row.article_id !== undefined
        ? Number(row.article_id)
        : null,
    feed_id:
      row.feed_id !== null && row.feed_id !== undefined
        ? Number(row.feed_id)
        : null,
    title: row.title,
    url: row.url,
    summary: row.summary || '',
    image_url: row.image_url || '',
    source_name: row.source_name || '',
    source_favicon: row.source_favicon || '',
    published_at: row.published_at || row.saved_at,
    saved_at: row.saved_at,
  };
}

export function listRssCategoriesByUser(userSub) {
  if (!userSub) return [];
  const db = getDb();
  return db
    .prepare(
      'SELECT * FROM rss_categories WHERE user_sub = ? ORDER BY sort_order ASC, id ASC'
    )
    .all(userSub)
    .map(formatRssCategoryRow);
}

export function getRssCategoryById(id, userSub) {
  if (!userSub) return null;
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM rss_categories WHERE id = ? AND user_sub = ?')
    .get(Number(id), userSub);
  return formatRssCategoryRow(row);
}

export function createRssCategory(userSub, { name } = {}) {
  const db = getDb();
  const now = new Date().toISOString();
  const maxRow = db
    .prepare(
      'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM rss_categories WHERE user_sub = ?'
    )
    .get(userSub);
  const sortOrder = (maxRow?.max_order ?? -1) + 1;
  const info = db
    .prepare(
      `INSERT INTO rss_categories (user_sub, name, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(userSub, String(name || '').trim().slice(0, 40), sortOrder, now, now);
  return getRssCategoryById(info.lastInsertRowid, userSub);
}

export function updateRssCategory(id, userSub, { name } = {}) {
  const existing = getRssCategoryById(id, userSub);
  if (!existing) return null;
  const db = getDb();
  const nextName =
    name !== undefined ? String(name).trim().slice(0, 40) : existing.name;
  db.prepare(
    'UPDATE rss_categories SET name = ?, updated_at = ? WHERE id = ? AND user_sub = ?'
  ).run(nextName, new Date().toISOString(), existing.id, userSub);
  return getRssCategoryById(existing.id, userSub);
}

export function deleteRssCategory(id, userSub) {
  const existing = getRssCategoryById(id, userSub);
  if (!existing) return null;
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare(
      'UPDATE rss_feeds SET category_id = NULL, updated_at = ? WHERE category_id = ? AND user_sub = ?'
    ).run(new Date().toISOString(), existing.id, userSub);
    db.prepare(
      'DELETE FROM rss_categories WHERE id = ? AND user_sub = ?'
    ).run(existing.id, userSub);
  });
  tx();
  return existing;
}

export function reorderRssCategories(userSub, orderedIds = []) {
  if (!userSub || !Array.isArray(orderedIds)) {
    return listRssCategoriesByUser(userSub);
  }
  const db = getDb();
  const stmt = db.prepare(
    'UPDATE rss_categories SET sort_order = ? WHERE id = ? AND user_sub = ?'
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
  return listRssCategoriesByUser(userSub);
}

export function listRssFeedsByUser(userSub) {
  if (!userSub) return [];
  const db = getDb();
  return db
    .prepare('SELECT * FROM rss_feeds WHERE user_sub = ? ORDER BY id ASC')
    .all(userSub)
    .map(formatRssFeedRow);
}

export function listAllEnabledRssFeeds() {
  const db = getDb();
  return db
    .prepare('SELECT * FROM rss_feeds WHERE enabled = 1 ORDER BY id ASC')
    .all()
    .map(formatRssFeedRow);
}

export function getRssFeedById(id, userSub) {
  if (!userSub) return null;
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM rss_feeds WHERE id = ? AND user_sub = ?')
    .get(Number(id), userSub);
  return formatRssFeedRow(row);
}

export function createRssFeed(
  userSub,
  {
    category_id = null,
    url,
    title,
    site_url = '',
    favicon_url = '',
    enabled = true,
  } = {}
) {
  const db = getDb();
  const now = new Date().toISOString();
  const catId =
    category_id !== null && category_id !== undefined && Number(category_id) > 0
      ? Number(category_id)
      : null;

  const info = db
    .prepare(
      `INSERT INTO rss_feeds (
        user_sub, category_id, url, title, site_url, favicon_url, enabled,
        last_fetched_at, last_error, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userSub,
      catId,
      String(url || '').trim(),
      String(title || '').trim(),
      String(site_url || '').trim(),
      String(favicon_url || '').trim(),
      enabled === false || enabled === 0 ? 0 : 1,
      null,
      '',
      now,
      now
    );
  return getRssFeedById(info.lastInsertRowid, userSub);
}

export function updateRssFeed(id, userSub, patch = {}) {
  const existing = getRssFeedById(id, userSub);
  if (!existing) return null;

  let nextCategoryId = existing.category_id;
  if (patch.category_id !== undefined) {
    nextCategoryId =
      patch.category_id !== null &&
      patch.category_id !== '' &&
      Number(patch.category_id) > 0
        ? Number(patch.category_id)
        : null;
  }

  const next = {
    category_id: nextCategoryId,
    url: patch.url !== undefined ? String(patch.url).trim() : existing.url,
    title: patch.title !== undefined ? String(patch.title).trim() : existing.title,
    site_url:
      patch.site_url !== undefined
        ? String(patch.site_url).trim()
        : existing.site_url,
    favicon_url:
      patch.favicon_url !== undefined
        ? String(patch.favicon_url).trim()
        : existing.favicon_url,
    enabled:
      patch.enabled !== undefined ? Boolean(patch.enabled) : existing.enabled,
  };

  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE rss_feeds SET
      category_id = ?, url = ?, title = ?, site_url = ?, favicon_url = ?,
      enabled = ?, updated_at = ?
     WHERE id = ? AND user_sub = ?`
  ).run(
    next.category_id,
    next.url,
    next.title,
    next.site_url,
    next.favicon_url,
    next.enabled ? 1 : 0,
    now,
    existing.id,
    userSub
  );

  return getRssFeedById(existing.id, userSub);
}

export function updateRssFeedFetchStatus(
  feedId,
  {
    last_fetched_at,
    last_error = '',
    title = undefined,
    site_url = undefined,
    favicon_url = undefined,
  } = {}
) {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM rss_feeds WHERE id = ?')
    .get(Number(feedId));
  if (!row) return null;

  const now = new Date().toISOString();
  const nextTitle =
    typeof title === 'string' && title.trim() && !row.title?.trim()
      ? title.trim()
      : row.title;
  const nextSiteUrl =
    typeof site_url === 'string' && site_url.trim()
      ? site_url.trim()
      : row.site_url || '';
  const nextFaviconUrl =
    typeof favicon_url === 'string' && favicon_url.trim()
      ? favicon_url.trim()
      : row.favicon_url || '';

  db.prepare(
    `UPDATE rss_feeds SET
      title = ?, site_url = ?, favicon_url = ?, last_fetched_at = ?, last_error = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    nextTitle,
    nextSiteUrl,
    nextFaviconUrl,
    last_fetched_at || now,
    String(last_error || '').slice(0, 500),
    now,
    Number(feedId)
  );
  return formatRssFeedRow(
    db.prepare('SELECT * FROM rss_feeds WHERE id = ?').get(Number(feedId))
  );
}

export function deleteRssFeed(id, userSub) {
  const existing = getRssFeedById(id, userSub);
  if (!existing) return null;
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare(
      'DELETE FROM rss_articles WHERE feed_id = ? AND user_sub = ?'
    ).run(existing.id, userSub);
    db.prepare('DELETE FROM rss_feeds WHERE id = ? AND user_sub = ?').run(
      existing.id,
      userSub
    );
  });
  tx();
  return existing;
}

export function upsertRssArticles(userSub, feedId, articles = []) {
  if (!userSub || !feedId || !Array.isArray(articles) || articles.length === 0) {
    return 0;
  }
  const db = getDb();
  const feed = getRssFeedById(feedId, userSub);
  if (!feed) return 0;

  const now = new Date().toISOString();
  const stmt = db.prepare(
    `INSERT INTO rss_articles (
      user_sub, feed_id, dedupe_key, guid, title, url, summary, image_url,
      source_name, source_favicon, published_at, fetched_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_sub, feed_id, dedupe_key) DO UPDATE SET
      guid = excluded.guid,
      title = excluded.title,
      url = excluded.url,
      summary = excluded.summary,
      image_url = CASE
        WHEN excluded.image_url != '' THEN excluded.image_url
        ELSE rss_articles.image_url
      END,
      source_name = excluded.source_name,
      source_favicon = excluded.source_favicon,
      published_at = excluded.published_at,
      fetched_at = excluded.fetched_at`
  );

  let count = 0;
  const tx = db.transaction(() => {
    for (const item of articles) {
      if (!item || !item.dedupeKey || !item.url || !item.title) continue;
      stmt.run(
        userSub,
        feed.id,
        String(item.dedupeKey),
        String(item.guid || ''),
        String(item.title),
        String(item.url),
        String(item.summary || ''),
        String(item.imageUrl || ''),
        String(item.sourceName || feed.title || ''),
        String(item.sourceFavicon || feed.favicon_url || ''),
        String(item.publishedAt || now),
        now
      );
      count += 1;
    }
  });
  tx();
  return count;
}

export function listRssArticlesByUser(
  userSub,
  { categoryId = null, limit = 200 } = {}
) {
  if (!userSub) return [];
  const db = getDb();
  const parsedCat =
    categoryId !== null && categoryId !== undefined && categoryId !== ''
      ? Number(categoryId)
      : null;
  const hasCategory = Number.isInteger(parsedCat) && parsedCat > 0;
  const numericLimit = Math.max(1, Math.min(500, Number(limit) || 200));

  const sql = hasCategory
    ? `SELECT a.*, f.category_id AS category_id, f.title AS feed_title
       FROM rss_articles a
       INNER JOIN rss_feeds f ON f.id = a.feed_id
       WHERE a.user_sub = ? AND f.user_sub = ? AND f.enabled = 1 AND f.category_id = ?
       ORDER BY a.published_at DESC, a.id DESC
       LIMIT ?`
    : `SELECT a.*, f.category_id AS category_id, f.title AS feed_title
       FROM rss_articles a
       INNER JOIN rss_feeds f ON f.id = a.feed_id
       WHERE a.user_sub = ? AND f.user_sub = ? AND f.enabled = 1
       ORDER BY a.published_at DESC, a.id DESC
       LIMIT ?`;

  const rows = hasCategory
    ? db.prepare(sql).all(userSub, userSub, parsedCat, numericLimit * 2)
    : db.prepare(sql).all(userSub, userSub, numericLimit * 2);

  // Deduplicate across multiple feeds using dedupe_key while preserving newest-first order
  const seen = new Set();
  const deduped = [];
  for (const row of rows) {
    if (seen.has(row.dedupe_key)) continue;
    seen.add(row.dedupe_key);
    deduped.push(formatRssArticleRow(row));
    if (deduped.length >= numericLimit) break;
  }
  return deduped;
}

export function pruneExpiredRssArticles(userSub, retentionDays = 30) {
  if (!userSub) return 0;
  const days = clampNumber(
    retentionDays,
    1,
    365,
    DEFAULT_USER_PREFERENCES.rss_retention_days,
    true
  );
  const cutoffIso = new Date(Date.now() - days * 86_400_000).toISOString();
  const db = getDb();
  const info = db
    .prepare(
      'DELETE FROM rss_articles WHERE user_sub = ? AND published_at < ? AND fetched_at < ?'
    )
    .run(userSub, cutoffIso, cutoffIso);
  return info.changes || 0;
}

export function getRssLastUpdatedByUser(userSub) {
  if (!userSub) return null;
  const db = getDb();
  const row = db
    .prepare(
      'SELECT MAX(last_fetched_at) AS latest FROM rss_feeds WHERE user_sub = ?'
    )
    .get(userSub);
  return row?.latest || null;
}

export function listSavedRssArticlesByUser(userSub) {
  if (!userSub) return [];
  const db = getDb();
  return db
    .prepare(
      'SELECT * FROM rss_saved_articles WHERE user_sub = ? ORDER BY saved_at DESC, id DESC'
    )
    .all(userSub)
    .map(formatRssSavedRow);
}

export function toggleSavedRssArticle(userSub, articlePayload = {}) {
  if (!userSub) return { saved: false, article: null };
  const dedupeKey = String(articlePayload.dedupeKey || articlePayload.dedupe_key || '').trim();
  const url = String(articlePayload.url || '').trim();
  const key = dedupeKey || url;
  if (!key) {
    throw new Error('Article key or URL is required.');
  }

  const db = getDb();
  const existing = db
    .prepare(
      'SELECT * FROM rss_saved_articles WHERE user_sub = ? AND dedupe_key = ?'
    )
    .get(userSub, key);

  if (existing) {
    db.prepare(
      'DELETE FROM rss_saved_articles WHERE id = ? AND user_sub = ?'
    ).run(existing.id, userSub);
    return { saved: false, article: null };
  }

  const now = new Date().toISOString();
  const articleId = Number.isInteger(Number(articlePayload.articleId ?? articlePayload.article_id))
    ? Number(articlePayload.articleId ?? articlePayload.article_id)
    : null;
  const feedId = Number.isInteger(Number(articlePayload.feedId ?? articlePayload.feed_id))
    ? Number(articlePayload.feedId ?? articlePayload.feed_id)
    : null;

  const info = db
    .prepare(
      `INSERT INTO rss_saved_articles (
        user_sub, dedupe_key, article_id, feed_id, title, url, summary,
        image_url, source_name, source_favicon, published_at, saved_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userSub,
      key,
      articleId,
      feedId,
      String(articlePayload.title || url).trim(),
      url,
      String(articlePayload.summary || '').trim(),
      String(articlePayload.imageUrl ?? articlePayload.image_url ?? '').trim(),
      String(articlePayload.sourceName ?? articlePayload.source_name ?? '').trim(),
      String(articlePayload.sourceFavicon ?? articlePayload.source_favicon ?? '').trim(),
      String(articlePayload.publishedAt ?? articlePayload.published_at ?? now),
      now
    );

  const inserted = db
    .prepare('SELECT * FROM rss_saved_articles WHERE id = ? AND user_sub = ?')
    .get(info.lastInsertRowid, userSub);
  return { saved: true, article: formatRssSavedRow(inserted) };
}

export function deleteSavedRssArticle(id, userSub) {
  if (!userSub) return null;
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM rss_saved_articles WHERE id = ? AND user_sub = ?')
    .get(Number(id), userSub);
  if (!existing) return null;
  db.prepare(
    'DELETE FROM rss_saved_articles WHERE id = ? AND user_sub = ?'
  ).run(existing.id, userSub);
  return formatRssSavedRow(existing);
}
