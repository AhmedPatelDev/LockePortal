import { cookies } from 'next/headers';
import { decryptJson, encryptJson } from '@/lib/crypto';

export const SESSION_COOKIE_NAME = 'lockeportal_session';
export const OIDC_TX_COOKIE_NAME = 'lockeportal_oidc_tx';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days
export const OIDC_TX_MAX_AGE_SECONDS = 60 * 10; // 10 minutes

/**
 * Create an AES-256-GCM encrypted session token for an authenticated user.
 */
export function createSessionToken({ sub, username, email, groups, isAdmin }) {
  const now = Date.now();
  return encryptJson({
    sub,
    username,
    email: email || null,
    groups: Array.isArray(groups) ? groups : [],
    isAdmin: Boolean(isAdmin),
    iat: now,
    exp: now + SESSION_MAX_AGE_SECONDS * 1000,
  });
}

/**
 * Decrypt and validate a session token, returning null if invalid or expired.
 */
export function parseSessionToken(token) {
  if (!token) return null;
  try {
    const payload = decryptJson(token);
    if (
      !payload ||
      typeof payload.sub !== 'string' ||
      typeof payload.username !== 'string' ||
      typeof payload.isAdmin !== 'boolean' ||
      typeof payload.exp !== 'number' ||
      payload.exp <= Date.now()
    ) {
      return null;
    }

    return {
      sub: payload.sub,
      username: payload.username,
      email: typeof payload.email === 'string' ? payload.email : null,
      groups: Array.isArray(payload.groups) ? payload.groups : [],
      isAdmin: payload.isAdmin,
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

/**
 * Read the current authenticated session from Next.js request cookies.
 */
export async function getSession() {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return parseSessionToken(raw);
}

/**
 * Attach the encrypted HTTP-only session cookie to a NextResponse.
 */
export function setSessionCookie(response, user, isSecure) {
  const token = createSessionToken(user);
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: Boolean(isSecure),
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

/**
 * Clear the session cookie on a NextResponse.
 */
export function clearSessionCookie(response, isSecure) {
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: Boolean(isSecure),
    maxAge: 0,
  });
}

/**
 * Store short-lived OIDC PKCE/state transaction data in an encrypted HTTP-only cookie.
 */
export function setOidcTxCookie(response, txData, isSecure) {
  const token = encryptJson({
    ...txData,
    exp: Date.now() + OIDC_TX_MAX_AGE_SECONDS * 1000,
  });
  response.cookies.set(OIDC_TX_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: Boolean(isSecure),
    maxAge: OIDC_TX_MAX_AGE_SECONDS,
  });
}

/**
 * Read and validate the short-lived OIDC transaction cookie from a NextRequest.
 */
export function readOidcTxCookie(request) {
  const raw = request.cookies.get(OIDC_TX_COOKIE_NAME)?.value;
  if (!raw) return null;
  try {
    const data = decryptJson(raw);
    if (!data || typeof data.exp !== 'number' || data.exp <= Date.now()) {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

/**
 * Clear the temporary OIDC transaction cookie.
 */
export function clearOidcTxCookie(response, isSecure) {
  response.cookies.set(OIDC_TX_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: Boolean(isSecure),
    maxAge: 0,
  });
}
