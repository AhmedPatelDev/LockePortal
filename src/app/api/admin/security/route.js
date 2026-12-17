import { NextResponse } from 'next/server';
import { loadAdminSettingsData } from '@/lib/adminData';
import { requireAdmin } from '@/lib/auth';
import {
  isAdminSecretConfigured,
  saveAdminSecretKey,
  verifyAdminSecretKey,
} from '@/lib/db';
import { isHttpsRequest } from '@/lib/request';
import {
  clearAdminVaultCookie,
  getAdminVaultSession,
  setAdminVaultCookie,
} from '@/lib/session';

const NO_STORE_HEADERS = { 'cache-control': 'no-store' };
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const MIN_SECRET_LENGTH = 8;
const MAX_SECRET_LENGTH = 128;

function getRateLimitStore() {
  if (!globalThis.__lockeportalVaultRateLimit) {
    globalThis.__lockeportalVaultRateLimit = new Map();
  }
  return globalThis.__lockeportalVaultRateLimit;
}

function checkRateLimit(sub) {
  const store = getRateLimitStore();
  const entry = store.get(sub);
  if (!entry) return { blocked: false, remaining: MAX_ATTEMPTS };

  if (Date.now() - entry.windowStart >= WINDOW_MS) {
    store.delete(sub);
    return { blocked: false, remaining: MAX_ATTEMPTS };
  }

  if (entry.failures >= MAX_ATTEMPTS) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((entry.windowStart + WINDOW_MS - Date.now()) / 1000)
    );
    return { blocked: true, retryAfterSeconds };
  }

  return { blocked: false, remaining: Math.max(0, MAX_ATTEMPTS - entry.failures) };
}

function recordFailure(sub) {
  const store = getRateLimitStore();
  const now = Date.now();
  const entry = store.get(sub);
  if (!entry || now - entry.windowStart >= WINDOW_MS) {
    store.set(sub, { failures: 1, windowStart: now });
    return MAX_ATTEMPTS - 1;
  }
  entry.failures += 1;
  return Math.max(0, MAX_ATTEMPTS - entry.failures);
}

function clearRateLimit(sub) {
  getRateLimitStore().delete(sub);
}

function validateSecretStrength(secret, confirmSecret) {
  if (typeof secret !== 'string' || secret.length < MIN_SECRET_LENGTH) {
    return `Secret key must be at least ${MIN_SECRET_LENGTH} characters long.`;
  }
  if (secret.length > MAX_SECRET_LENGTH) {
    return `Secret key must be ${MAX_SECRET_LENGTH} characters or fewer.`;
  }
  if (secret !== confirmSecret) {
    return 'Secret key confirmation does not match.';
  }
  return null;
}

export async function GET() {
  const { session, response } = await requireAdmin();
  if (response) return response;

  const configured = isAdminSecretConfigured();
  const vault = configured ? await getAdminVaultSession(session) : null;

  return NextResponse.json(
    {
      configured,
      unlocked: Boolean(vault),
      expiresAt: vault?.exp || null,
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request) {
  const { session, response } = await requireAdmin();
  if (response) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON body' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const action = typeof body?.action === 'string' ? body.action.trim() : '';
  const isSecure = isHttpsRequest(request.headers, request.url);
  const configured = isAdminSecretConfigured();

  if (action === 'setup') {
    if (configured) {
      return NextResponse.json(
        { error: 'Admin secret key is already configured.' },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const secret = typeof body?.secret === 'string' ? body.secret : '';
    const confirmSecret =
      typeof body?.confirmSecret === 'string' ? body.confirmSecret : '';
    const strengthErr = validateSecretStrength(secret, confirmSecret);
    if (strengthErr) {
      return NextResponse.json(
        { error: strengthErr },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { fingerprint } = saveAdminSecretKey(secret);
    clearRateLimit(session.sub);

    const res = NextResponse.json(
      {
        ok: true,
        configured: true,
        unlocked: true,
        adminData: loadAdminSettingsData(),
      },
      { headers: NO_STORE_HEADERS }
    );
    setAdminVaultCookie(res, { sub: session.sub, fp: fingerprint }, isSecure);
    return res;
  }

  if (action === 'unlock') {
    if (!configured) {
      return NextResponse.json(
        { error: 'Admin secret key has not been set up yet.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const limit = checkRateLimit(session.sub);
    if (limit.blocked) {
      return NextResponse.json(
        {
          error: `Too many failed attempts. Try again in ${limit.retryAfterSeconds}s.`,
          retryAfterSeconds: limit.retryAfterSeconds,
        },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const secret = typeof body?.secret === 'string' ? body.secret : '';
    if (!secret) {
      return NextResponse.json(
        { error: 'Admin secret key is required.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const verified = verifyAdminSecretKey(secret);
    if (!verified.valid) {
      const remainingAttempts = recordFailure(session.sub);
      return NextResponse.json(
        {
          error:
            remainingAttempts > 0
              ? `Invalid admin secret key (${remainingAttempts} ${remainingAttempts === 1 ? 'attempt' : 'attempts'} remaining).`
              : 'Invalid admin secret key. Too many failed attempts; temporarily locked.',
          remainingAttempts,
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    clearRateLimit(session.sub);
    const res = NextResponse.json(
      {
        ok: true,
        configured: true,
        unlocked: true,
        adminData: loadAdminSettingsData(),
      },
      { headers: NO_STORE_HEADERS }
    );
    setAdminVaultCookie(
      res,
      { sub: session.sub, fp: verified.fingerprint },
      isSecure
    );
    return res;
  }

  if (action === 'change') {
    if (!configured) {
      return NextResponse.json(
        { error: 'Admin secret key is not configured.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const vault = await getAdminVaultSession(session);
    if (!vault) {
      return NextResponse.json(
        {
          error: 'Unlock the admin area before changing the admin secret key.',
          code: 'ADMIN_VAULT_LOCKED',
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const limit = checkRateLimit(session.sub);
    if (limit.blocked) {
      return NextResponse.json(
        {
          error: `Too many failed attempts. Try again in ${limit.retryAfterSeconds}s.`,
          retryAfterSeconds: limit.retryAfterSeconds,
        },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const currentSecret =
      typeof body?.currentSecret === 'string' ? body.currentSecret : '';
    const newSecret = typeof body?.newSecret === 'string' ? body.newSecret : '';
    const confirmSecret =
      typeof body?.confirmSecret === 'string' ? body.confirmSecret : '';

    const currentCheck = verifyAdminSecretKey(currentSecret);
    if (!currentCheck.valid) {
      const remainingAttempts = recordFailure(session.sub);
      return NextResponse.json(
        {
          error: `Current admin secret key is incorrect (${remainingAttempts} ${remainingAttempts === 1 ? 'attempt' : 'attempts'} remaining).`,
          remainingAttempts,
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const strengthErr = validateSecretStrength(newSecret, confirmSecret);
    if (strengthErr) {
      return NextResponse.json(
        { error: strengthErr },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { fingerprint } = saveAdminSecretKey(newSecret);
    clearRateLimit(session.sub);

    const res = NextResponse.json(
      {
        ok: true,
        configured: true,
        unlocked: true,
      },
      { headers: NO_STORE_HEADERS }
    );
    setAdminVaultCookie(res, { sub: session.sub, fp: fingerprint }, isSecure);
    return res;
  }

  return NextResponse.json(
    { error: 'Unsupported action' },
    { status: 400, headers: NO_STORE_HEADERS }
  );
}

export async function DELETE(request) {
  const { response } = await requireAdmin();
  if (response) return response;

  const isSecure = isHttpsRequest(request.headers, request.url);
  const res = NextResponse.json(
    { ok: true, unlocked: false },
    { headers: NO_STORE_HEADERS }
  );
  clearAdminVaultCookie(res, isSecure);
  return res;
}
