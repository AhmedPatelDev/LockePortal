import { NextResponse } from 'next/server';
import { getOidcConfig } from '@/lib/db';
import { createAuthorizationRequest } from '@/lib/oidc';
import { getRequestOrigin } from '@/lib/request';
import { setOidcTxCookie } from '@/lib/session';

export async function GET(request) {
  const origin = getRequestOrigin(request.headers, request.url);
  const isSecure = origin.startsWith('https://');
  const oidcConfig = getOidcConfig();

  if (!oidcConfig.isConfigured || !oidcConfig.clientId) {
    return NextResponse.redirect(
      new URL('/?error=oidc_not_configured', origin)
    );
  }

  const redirectUri = `${origin}/api/auth/callback`;

  try {
    const { authorizationUrl, state, codeVerifier, nonce } =
      await createAuthorizationRequest(oidcConfig, redirectUri);

    const response = NextResponse.redirect(authorizationUrl);
    setOidcTxCookie(
      response,
      {
        state,
        codeVerifier,
        nonce,
        redirectUri,
      },
      isSecure
    );
    return response;
  } catch (err) {
    console.error('OIDC login initiation failed:', err);
    const errorUrl = new URL('/', origin);
    errorUrl.searchParams.set('error', 'oidc_discovery_failed');
    if (err && typeof err.message === 'string' && err.message) {
      errorUrl.searchParams.set('detail', err.message.slice(0, 160));
    }
    return NextResponse.redirect(errorUrl);
  }
}
