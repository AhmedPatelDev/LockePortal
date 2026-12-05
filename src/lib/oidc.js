import * as client from 'openid-client';
import { DEFAULT_OIDC_SCOPES } from '@/lib/db';

function normalizeGroups(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) {
    return [value.trim()];
  }
  return [];
}

/**
 * Run OIDC discovery against the configured issuer using openid-client v6.
 * Allows plain HTTP discovery/requests only when the configured issuer URL uses http:.
 */
export async function discoverOidcConfiguration(oidcConfig) {
  const serverUrl = new URL(oidcConfig.issuerUrl);
  const secret = oidcConfig.clientSecret || undefined;
  const clientAuth = secret ? undefined : client.None();
  const options =
    serverUrl.protocol === 'http:'
      ? { execute: [client.allowInsecureRequests] }
      : undefined;

  return client.discovery(
    serverUrl,
    oidcConfig.clientId,
    secret,
    clientAuth,
    options
  );
}

/**
 * Generate PKCE code verifier, state, nonce, and authorization URL.
 */
export async function createAuthorizationRequest(oidcConfig, redirectUri) {
  const config = await discoverOidcConfiguration(oidcConfig);
  const state = client.randomState();
  const codeVerifier = client.randomPKCECodeVerifier();
  const codeChallenge = await client.calculatePKCECodeChallenge(codeVerifier);
  const nonce = client.randomNonce();

  const authUrl = client.buildAuthorizationUrl(config, {
    redirect_uri: redirectUri,
    scope: oidcConfig.scopes || DEFAULT_OIDC_SCOPES,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    state,
    nonce,
  });

  return {
    authorizationUrl: authUrl.href,
    state,
    codeVerifier,
    nonce,
  };
}

/**
 * Exchange the authorization code for tokens, fetch UserInfo if supported,
 * and resolve username, groups, and admin status.
 */
export async function exchangeCallbackCode(oidcConfig, currentUrl, tx) {
  const config = await discoverOidcConfiguration(oidcConfig);

  const tokens = await client.authorizationCodeGrant(config, currentUrl, {
    pkceCodeVerifier: tx.codeVerifier,
    expectedState: tx.state,
    expectedNonce: tx.nonce,
    idTokenExpected: true,
  });

  const idClaims = tokens.claims() || {};
  let userInfo = {};

  if (
    tokens.access_token &&
    config.serverMetadata().userinfo_endpoint &&
    idClaims.sub
  ) {
    try {
      userInfo = await client.fetchUserInfo(
        config,
        tokens.access_token,
        idClaims.sub
      );
    } catch (err) {
      console.warn('OIDC UserInfo fetch failed, falling back to ID token claims:', err);
    }
  }

  const sub = userInfo.sub || idClaims.sub;
  if (!sub) {
    throw new Error('OIDC response did not include a subject (sub) claim');
  }

  const username =
    userInfo.preferred_username ||
    idClaims.preferred_username ||
    userInfo.name ||
    idClaims.name ||
    userInfo.email ||
    idClaims.email ||
    sub;

  const email = userInfo.email || idClaims.email || null;

  const groups = Array.from(
    new Set([
      ...normalizeGroups(idClaims.groups),
      ...normalizeGroups(userInfo.groups),
    ])
  );

  const adminGroup = (oidcConfig.adminGroup || '').trim();
  const isAdmin = Boolean(adminGroup) && groups.includes(adminGroup);

  return {
    sub: String(sub),
    username: String(username),
    email: email ? String(email) : null,
    groups,
    isAdmin,
  };
}
