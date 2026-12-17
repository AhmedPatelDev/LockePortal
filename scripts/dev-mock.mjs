import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const WORKSPACE = process.cwd();
const APP_PORT = Number(process.env.PORT || 3000);
const PREFERRED_MOCK_PORT = Number(process.env.MOCK_PORT || 4199);
const DATA_DIR = path.resolve(WORKSPACE, 'data-mock');
const DB_PATH = path.join(DATA_DIR, 'lockeportal.db');
const CADDYFILE_PATH = path.join(DATA_DIR, 'Caddyfile');
const RESET = process.argv.includes('--reset');

const MOCK_USERS = {
  admin: {
    sub: 'mock-admin-ahmed',
    preferred_username: 'ahmed',
    email: 'ahmed@local.dev',
    groups: ['admins', 'media'],
  },
  user: {
    sub: 'mock-user-guest',
    preferred_username: 'guest',
    email: 'guest@local.dev',
    groups: ['users'],
  },
};

function base64Url(input) {
  return Buffer.from(input).toString('base64url');
}

function signJwt(payload, privateKey, kid = 'dev-mock-key-1') {
  const header = { alg: 'RS256', typ: 'JWT', kid };
  const signingInput = `${base64Url(JSON.stringify(header))}.${base64Url(
    JSON.stringify(payload)
  )}`;
  const signature = crypto.sign(
    'RSA-SHA256',
    Buffer.from(signingInput),
    privateKey
  );
  return `${signingInput}.${signature.toString('base64url')}`;
}

function mergeCookies(jar, setCookieHeaders) {
  for (const raw of setCookieHeaders || []) {
    const [pair] = raw.split(';');
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const name = pair.slice(0, eqIdx).trim();
    const val = pair.slice(eqIdx + 1).trim();
    if (val === '' || raw.toLowerCase().includes('max-age=0')) {
      jar.delete(name);
    } else {
      jar.set(name, val);
    }
  }
}

function formatCookieHeader(jar) {
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderMockAuthorizePage(reqUrl) {
  const clientId = reqUrl.searchParams.get('client_id') || 'lockeportal';
  const redirectUri = reqUrl.searchParams.get('redirect_uri') || '';
  const state = reqUrl.searchParams.get('state') || '';
  const nonce = reqUrl.searchParams.get('nonce') || '';
  const codeChallenge = reqUrl.searchParams.get('code_challenge') || '';

  const buildLink = (role) => {
    const u = new URL(reqUrl.pathname, reqUrl.origin);
    u.searchParams.set('redirect_uri', redirectUri);
    u.searchParams.set('state', state);
    u.searchParams.set('nonce', nonce);
    u.searchParams.set('code_challenge', codeChallenge);
    u.searchParams.set('client_id', clientId);
    u.searchParams.set('auto', role);
    return u.pathname + u.search;
  };

  return `<!doctype html>
<html lang="en" class="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Mock Single Sign-On</title>
  <style>
    body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #09090b; color: #f4f4f5; font-family: system-ui, -apple-system, sans-serif; padding: 16px; }
    .card { width: 100%; max-width: 420px; background: #18181b; border: 1px solid #27272a; border-radius: 16px; padding: 28px; box-shadow: 0 24px 48px rgba(0,0,0,0.5); }
    h1 { margin: 0; font-size: 18px; font-weight: 600; }
    p { margin: 6px 0 20px; font-size: 13px; color: #a1a1aa; }
    .btn { display: block; width: 100%; box-sizing: border-box; text-decoration: none; border-radius: 12px; padding: 12px 14px; margin-bottom: 10px; border: 1px solid #3f3f46; background: #09090b; color: #f4f4f5; transition: border-color 0.15s, background 0.15s; }
    .btn:hover { border-color: #71717a; background: #27272a; }
    .btn.primary { background: #f4f4f5; color: #09090b; border-color: #f4f4f5; }
    .btn.primary:hover { background: #e4e4e7; }
    .title { font-size: 14px; font-weight: 600; display: flex; align-items: center; justify-content: space-between; }
    .meta { font-size: 12px; opacity: 0.75; margin-top: 3px; font-family: ui-monospace, monospace; }
    .badge { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; padding: 2px 6px; border-radius: 6px; background: #10b98133; color: #059669; }
    .badge.user { background: #27272a; color: #a1a1aa; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Mock Single Sign-On Provider</h1>
    <p>Choose a local test account to sign in to <code>${escapeHtml(clientId)}</code>.</p>
    <a class="btn primary" href="${escapeHtml(buildLink('admin'))}">
      <div class="title"><span>Sign in as ahmed</span><span class="badge">Admin</span></div>
      <div class="meta">groups: admins, media</div>
    </a>
    <a class="btn" href="${escapeHtml(buildLink('user'))}">
      <div class="title"><span>Sign in as guest</span><span class="badge user">Standard User</span></div>
      <div class="meta">groups: users</div>
    </a>
  </div>
</body>
</html>`;
}

async function startMockServer() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const publicJwk = publicKey.export({ format: 'jwk' });
  const codes = new Map();
  const accessTokens = new Map();
  let mockBase = '';

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url, mockBase);

    // Drain request body
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const bodyText = Buffer.concat(chunks).toString('utf8');

    // --- Mock OIDC ---
    if (
      req.method === 'GET' &&
      reqUrl.pathname === '/.well-known/openid-configuration'
    ) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          issuer: mockBase,
          authorization_endpoint: `${mockBase}/authorize`,
          token_endpoint: `${mockBase}/token`,
          userinfo_endpoint: `${mockBase}/userinfo`,
          jwks_uri: `${mockBase}/jwks`,
          response_types_supported: ['code'],
          subject_types_supported: ['public'],
          id_token_signing_alg_values_supported: ['RS256'],
          code_challenge_methods_supported: ['S256'],
          token_endpoint_auth_methods_supported: [
            'client_secret_post',
            'client_secret_basic',
            'none',
          ],
        })
      );
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/jwks') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          keys: [{ ...publicJwk, kid: 'dev-mock-key-1', use: 'sig', alg: 'RS256' }],
        })
      );
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/authorize') {
      const auto = reqUrl.searchParams.get('auto');
      if (!auto || !MOCK_USERS[auto]) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(renderMockAuthorizePage(reqUrl));
        return;
      }

      const code = crypto.randomBytes(12).toString('hex');
      const redirectUri = reqUrl.searchParams.get('redirect_uri');
      codes.set(code, {
        nonce: reqUrl.searchParams.get('nonce'),
        redirectUri,
        profile: MOCK_USERS[auto],
      });
      const target = new URL(redirectUri);
      target.searchParams.set('code', code);
      target.searchParams.set('state', reqUrl.searchParams.get('state'));
      res.writeHead(302, { Location: target.href });
      res.end();
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/token') {
      const form = new URLSearchParams(bodyText);
      const code = form.get('code');
      const record = codes.get(code);
      codes.delete(code);
      if (!record) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'invalid_grant' }));
        return;
      }
      const now = Math.floor(Date.now() / 1000);
      const idToken = signJwt(
        {
          iss: mockBase,
          sub: record.profile.sub,
          aud: 'lockeportal-mock',
          iat: now,
          exp: now + 3600,
          nonce: record.nonce,
          preferred_username: record.profile.preferred_username,
          email: record.profile.email,
          groups: record.profile.groups,
        },
        privateKey
      );
      const accessToken = crypto.randomBytes(12).toString('hex');
      accessTokens.set(accessToken, record.profile);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          access_token: accessToken,
          token_type: 'Bearer',
          expires_in: 3600,
          id_token: idToken,
        })
      );
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/userinfo') {
      const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(accessTokens.get(token) || {}));
      return;
    }

    // --- Mock Caddy Admin API ---
    if (req.method === 'GET' && reqUrl.pathname === '/config/') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ apps: { http: { servers: { srv0: {} } } } }));
      return;
    }
    if (req.method === 'POST' && reqUrl.pathname === '/adapt') {
      if (bodyText.includes('INVALID_CADDY_DIRECTIVE')) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            error: 'adapt: Caddyfile:1: unrecognized directive INVALID_CADDY_DIRECTIVE',
          })
        );
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ result: { apps: {} } }));
      return;
    }
    if (req.method === 'POST' && reqUrl.pathname === '/load') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{}');
      return;
    }

    // --- Mock Health Targets ---
    if (reqUrl.pathname === '/ok') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('ok');
      return;
    }
    if (reqUrl.pathname === '/fail') {
      res.writeHead(503, { 'Content-Type': 'text/plain' });
      res.end('unavailable');
      return;
    }

    // --- Mock Service Widgets (Radarr, Sonarr, Prowlarr, Pi-hole) ---
    if (reqUrl.pathname === '/api/v3/movie') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify([
          ...Array.from({ length: 412 }, () => ({
            monitored: true,
            hasFile: true,
            isAvailable: true,
          })),
          ...Array.from({ length: 7 }, () => ({
            monitored: true,
            hasFile: false,
            isAvailable: true,
          })),
        ])
      );
      return;
    }
    if (reqUrl.pathname === '/api/v3/queue/status') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ totalCount: 3 }));
      return;
    }
    if (reqUrl.pathname === '/api/v3/wanted/missing') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ totalRecords: 14 }));
      return;
    }
    if (reqUrl.pathname === '/api/v3/queue') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ totalRecords: 2 }));
      return;
    }
    if (reqUrl.pathname === '/api/v3/series') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify(Array.from({ length: 68 }, (_, i) => ({ id: i + 1 })))
      );
      return;
    }
    if (reqUrl.pathname === '/api/v1/indexerstats') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          indexers: [
            {
              numberOfGrabs: 184,
              numberOfQueries: 2940,
              numberOfFailedGrabs: 2,
              numberOfFailedQueries: 5,
            },
          ],
        })
      );
      return;
    }
    if (reqUrl.pathname === '/api/auth') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ session: { sid: 'mock-sid' } }));
      return;
    }
    if (reqUrl.pathname === '/api/stats/summary') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          queries: { total: 48320, blocked: 9412, percent_blocked: 19.5 },
          gravity: { domains_being_blocked: 184520 },
        })
      );
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve, reject) => {
    server.once('error', (err) => {
      if (err && err.code === 'EADDRINUSE') {
        server.listen(0, '127.0.0.1', resolve);
      } else {
        reject(err);
      }
    });
    server.listen(PREFERRED_MOCK_PORT, '127.0.0.1', resolve);
  });

  const { port } = server.address();
  mockBase = `http://127.0.0.1:${port}`;
  return { server, mockBase };
}

async function waitForApp(appUrl) {
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(`${appUrl}/`, { redirect: 'manual' });
      if (res.status < 500) return;
    } catch {
      // Wait for next dev to compile & listen
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for Next.js dev server');
}

async function seedMockDatabase(appUrl, mockBase) {
  // 1. Bootstrap OIDC
  const oidcRes = await fetch(`${appUrl}/api/settings/oidc`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      issuerUrl: mockBase,
      clientId: 'lockeportal-mock',
      clientSecret: 'mock-client-secret',
      adminGroup: 'admins',
      scopes: 'openid profile email groups',
    }),
  });
  if (!oidcRes.ok) {
    throw new Error(`Failed seeding OIDC (${oidcRes.status})`);
  }

  // 2. Authenticate automatically as Admin to obtain session cookie
  const jar = new Map();
  const loginRes = await fetch(`${appUrl}/api/auth/login`, {
    redirect: 'manual',
    headers: { Host: new URL(appUrl).host },
  });
  mergeCookies(jar, loginRes.headers.getSetCookie());

  const authUrl = new URL(loginRes.headers.get('location'));
  authUrl.searchParams.set('auto', 'admin');

  const idpRes = await fetch(authUrl.href, { redirect: 'manual' });
  const cbRes = await fetch(idpRes.headers.get('location'), {
    redirect: 'manual',
    headers: {
      Cookie: formatCookieHeader(jar),
      Host: new URL(appUrl).host,
    },
  });
  mergeCookies(jar, cbRes.headers.getSetCookie());

  // 2.5. Set up and unlock Admin Vault secret key for mock seeding
  const vaultRes = await fetch(`${appUrl}/api/admin/security`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: formatCookieHeader(jar),
    },
    body: JSON.stringify({
      action: 'setup',
      secret: 'mock-admin-secret',
      confirmSecret: 'mock-admin-secret',
    }),
  });
  mergeCookies(jar, vaultRes.headers.getSetCookie());

  const adminHeaders = {
    'Content-Type': 'application/json',
    Cookie: formatCookieHeader(jar),
  };

  // 3. Configure Caddy
  await fetch(`${appUrl}/api/admin/caddy`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({
      enabled: true,
      adminUrl: mockBase,
      filePath: CADDYFILE_PATH,
      baseCaddyfile: `{\n  email admin@local.dev\n}\n\nportal.local.dev {\n  reverse_proxy lockeportal:3000\n}`,
    }),
  });

  // 4. Seed Portal & Services apps
  const seedApps = [
    {
      name: 'Jellyfin',
      description: 'Movies, TV shows & music library',
      url: 'https://jellyfin.local.dev',
      icon: 'di:jellyfin',
      section: 'portal',
      category: 'Media',
      health_check_url: `${mockBase}/ok`,
      caddy_enabled: true,
      caddy_config: `jellyfin.local.dev {\n  reverse_proxy jellyfin:8096\n}`,
    },
    {
      name: 'Immich',
      description: 'Self-hosted photo & video backup',
      url: 'https://photos.local.dev',
      icon: 'di:immich',
      section: 'portal',
      category: 'Media',
      health_check_url: `${mockBase}/ok`,
      caddy_enabled: true,
      caddy_config: `photos.local.dev {\n  reverse_proxy immich-server:2283\n}`,
    },
    {
      name: 'Audiobookshelf',
      description: 'Audiobooks and podcasts server',
      url: 'https://books.local.dev',
      icon: 'di:audiobookshelf',
      section: 'portal',
      category: 'Media',
      health_check_url: `${mockBase}/ok`,
    },
    {
      name: 'Home Assistant',
      description: 'Home automation & energy dashboard',
      url: 'https://home.local.dev',
      icon: 'di:home-assistant',
      section: 'portal',
      category: 'Smart Home',
      health_check_url: `${mockBase}/ok`,
      caddy_enabled: true,
      caddy_config: `home.local.dev {\n  reverse_proxy homeassistant:8123\n}`,
    },
    {
      name: 'Nextcloud',
      description: 'Files, calendar & private cloud sync',
      url: 'https://cloud.local.dev',
      icon: 'di:nextcloud',
      section: 'portal',
      category: 'Productivity',
      allowed_groups: ['admins'],
      health_check_url: `${mockBase}/ok`,
    },
    {
      name: 'Paperless-ngx',
      description: 'Document scanning, OCR & archive',
      url: 'https://docs.local.dev',
      icon: 'di:paperless-ngx',
      section: 'portal',
      category: 'Productivity',
      health_check_url: `${mockBase}/ok`,
    },
    {
      name: 'Mealie',
      description: 'Household recipes & meal planner',
      url: 'https://recipes.local.dev',
      icon: 'di:mealie',
      section: 'portal',
      category: 'Productivity',
      health_check_url: `${mockBase}/fail`,
    },
    {
      name: 'Prowlarr',
      description: 'Indexer manager & search proxy',
      url: 'https://prowlarr.local.dev',
      icon: 'di:prowlarr',
      section: 'services',
      category: 'Automation',
      health_check_url: `${mockBase}/ok`,
    },
    {
      name: 'Radarr',
      description: 'Movie collection management',
      url: 'https://radarr.local.dev',
      icon: 'di:radarr',
      section: 'services',
      category: 'Automation',
      health_check_url: `${mockBase}/ok`,
    },
    {
      name: 'Sonarr',
      description: 'TV series automation',
      url: 'https://sonarr.local.dev',
      icon: 'di:sonarr',
      section: 'services',
      category: 'Automation',
      health_check_url: `${mockBase}/ok`,
    },
    {
      name: 'Pi-hole',
      description: 'Network-wide DNS ad blocking',
      url: 'https://dns.local.dev',
      icon: 'di:pi-hole',
      section: 'services',
      category: 'Infrastructure',
      health_check_url: `${mockBase}/ok`,
    },
  ];

  for (const item of seedApps) {
    await fetch(`${appUrl}/api/admin/apps`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify(item),
    });
  }

  // 5. Seed Dashboard Integration Widgets
  for (const w of [
    {
      provider: 'radarr',
      title: 'Radarr',
      fields: { url: mockBase, key: 'radarr-mock-key', enableQueue: true },
      metrics: ['wanted', 'missing', 'queued', 'movies'],
      grid_span: 1,
    },
    {
      provider: 'sonarr',
      title: 'Sonarr',
      fields: { url: mockBase, key: 'sonarr-mock-key', enableQueue: true },
      metrics: ['wanted', 'queued', 'series'],
      grid_span: 1,
    },
    {
      provider: 'prowlarr',
      title: 'Prowlarr',
      fields: { url: mockBase, key: 'prowlarr-mock-key' },
      metrics: ['grabs', 'queries', 'failedGrabs', 'failedQueries'],
      grid_span: 1,
    },
    {
      provider: 'pihole',
      title: 'Pi-hole',
      fields: { url: mockBase, key: 'pihole-mock-pass', version: '6' },
      metrics: ['queries', 'blocked', 'blockedPct', 'gravity'],
      grid_span: 1,
    },
  ]) {
    await fetch(`${appUrl}/api/admin/dashboard/widgets`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify(w),
    });
  }

  // 6. Seed default weather location & personal bookmarks for ahmed
  await fetch(`${appUrl}/api/prefs`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({
      weather_enabled: true,
      weather_location: 'London, GB',
      weather_lat: '51.5072',
      weather_lon: '-0.1276',
      clock_timezone: 'Europe/London',
    }),
  });

  for (const bm of [
    {
      title: 'GitHub',
      url: 'https://github.com',
      category: 'Development',
      description: 'Repositories, pull requests, and CI workflows',
      icon: 'si:github',
    },
    {
      title: 'Next.js Documentation',
      url: 'https://nextjs.org/docs',
      category: 'Documentation',
      description: 'App Router, server components, and deployment',
      icon: 'si:nextdotjs',
    },
    {
      title: 'Caddy Docs',
      url: 'https://caddyserver.com/docs/',
      category: 'Documentation',
      description: 'Caddyfile directives and Admin API reference',
      icon: 'di:caddy',
    },
    {
      title: 'Docker Hub',
      url: 'https://hub.docker.com',
      category: 'Reference',
      description: 'Container images and tags',
      icon: 'di:docker',
    },
  ]) {
    await fetch(`${appUrl}/api/bookmarks`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify(bm),
    });
  }
}

// --- Entrypoint ---
if (RESET && fs.existsSync(DATA_DIR)) {
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  console.log('[dev:mock] Cleared ./data-mock for a fresh seed.');
}

const needsSeed = !fs.existsSync(DB_PATH);
fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(CADDYFILE_PATH)) {
  fs.writeFileSync(
    CADDYFILE_PATH,
    `{\n  email admin@local.dev\n}\n\nportal.local.dev {\n  reverse_proxy lockeportal:3000\n}\n`,
    'utf8'
  );
}

const { server: mockServer, mockBase } = await startMockServer();
const nextBin = path.join(WORKSPACE, 'node_modules', 'next', 'dist', 'bin', 'next');
const nextChild = spawn(
  process.execPath,
  [nextBin, 'dev', '-p', String(APP_PORT)],
  {
    cwd: WORKSPACE,
    env: {
      ...process.env,
      DATA_DIR,
    },
    stdio: 'inherit',
  }
);

function shutdown() {
  if (!nextChild.killed) nextChild.kill();
  mockServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
nextChild.on('exit', (code) => {
  mockServer.close(() => process.exit(code ?? 0));
});

const appUrl = `http://127.0.0.1:${APP_PORT}`;
await waitForApp(appUrl);

if (needsSeed) {
  await seedMockDatabase(appUrl, mockBase);
}

console.log('');
console.log('==============================================================');
console.log(`  LockePortal Mock Mode Ready -> http://localhost:${APP_PORT}`);
console.log(`  Mock OIDC / Caddy / Widgets -> ${mockBase}`);
console.log(`  Mock Data Directory         -> ./data-mock`);
console.log('  Sign in as ahmed (Admin) or guest (Standard User).');
console.log('  Run `npm run dev:mock -- --reset` to re-seed demo data.');
console.log('==============================================================');
console.log('');
