import { NextResponse } from 'next/server';
import { resolveLandingTab } from '@/lib/dashboard';
import { getOidcConfig, getUserPreferences, upsertUser } from '@/lib/db';
import { exchangeCallbackCode } from '@/lib/oidc';
import { getRequestOrigin } from '@/lib/request';
import {
  clearOidcTxCookie,
  readOidcTxCookie,
  setSessionCookie,
} from '@/lib/session';

export async function GET(request) {
  const origin = getRequestOrigin(request.headers, request.url);
  const isSecure = origin.startsWith('https://');

  function failRedirect(code, detail) {
    const errorUrl = new URL('/', origin);
    errorUrl.searchParams.set('error', code);
    if (detail) {
      errorUrl.searchParams.set('detail', String(detail).slice(0, 160));
    }
    const response = NextResponse.redirect(errorUrl);
    clearOidcTxCookie(response, isSecure);
    return response;
  }

  const providerError = request.nextUrl.searchParams.get('error');
  if (providerError) {
    const errorDescription =
      request.nextUrl.searchParams.get('error_description') || providerError;
    return failRedirect('provider_error', errorDescription);
  }

  const tx = readOidcTxCookie(request);
  if (!tx || !tx.state || !tx.codeVerifier || !tx.redirectUri) {
    return failRedirect('invalid_state');
  }

  const oidcConfig = getOidcConfig();
  if (!oidcConfig.isConfigured || !oidcConfig.clientId) {
    return failRedirect('oidc_not_configured');
  }

  const currentUrl = new URL(tx.redirectUri);
  currentUrl.search = request.nextUrl.search;

  try {
    const user = await exchangeCallbackCode(oidcConfig, currentUrl, tx);
    upsertUser(user);

    const prefs = getUserPreferences(user.sub);
    const landing = resolveLandingTab(prefs, user.isAdmin);
    let landingPath = '/portal';
    if (landing === 'bookmarks') {
      landingPath = '/bookmarks';
    } else if (landing === 'rss') {
      landingPath = '/rss';
    } else if (landing === 'dashboard' && user.isAdmin) {
      landingPath = '/dashboard';
    } else if (landing === 'services' && user.isAdmin) {
      landingPath = '/services';
    } else {
      landingPath = user.isAdmin ? '/dashboard' : '/portal';
    }

    const response = NextResponse.redirect(new URL(landingPath, origin));
    clearOidcTxCookie(response, isSecure);
    setSessionCookie(response, user, isSecure);
    return response;
  } catch (err) {
    console.error('OIDC callback failed:', err);
    return failRedirect(
      'auth_failed',
      err && typeof err.message === 'string' ? err.message : undefined
    );
  }
}
