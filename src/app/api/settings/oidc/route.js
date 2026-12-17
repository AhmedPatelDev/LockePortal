import { NextResponse } from 'next/server';
import { requireAdminVault } from '@/lib/auth';
import {
  DEFAULT_OIDC_SCOPES,
  getPublicOidcConfig,
  isOidcConfigured,
  saveOidcConfig,
} from '@/lib/db';

const NO_STORE_HEADERS = { 'cache-control': 'no-store' };

async function checkSettingsAccess() {
  if (!isOidcConfigured()) {
    return null;
  }
  const { response } = await requireAdminVault();
  return response || null;
}

export async function GET() {
  const denied = await checkSettingsAccess();
  if (denied) return denied;

  return NextResponse.json(
    { config: getPublicOidcConfig() },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request) {
  const denied = await checkSettingsAccess();
  if (denied) return denied;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const issuerUrl =
    typeof body.issuerUrl === 'string' ? body.issuerUrl.trim() : '';
  const clientId =
    typeof body.clientId === 'string' ? body.clientId.trim() : '';
  const clientSecret =
    typeof body.clientSecret === 'string' ? body.clientSecret.trim() : '';
  const clearClientSecret = Boolean(body.clearClientSecret);
  const adminGroup =
    typeof body.adminGroup === 'string' ? body.adminGroup.trim() : '';
  const scopes =
    typeof body.scopes === 'string' && body.scopes.trim()
      ? body.scopes.trim()
      : DEFAULT_OIDC_SCOPES;

  if (!issuerUrl) {
    return NextResponse.json(
      { error: 'Single Sign-On Issuer URL is required.' },
      { status: 400 }
    );
  }

  let parsedIssuer;
  try {
    parsedIssuer = new URL(issuerUrl);
  } catch {
    return NextResponse.json(
      { error: 'Single Sign-On Issuer URL must be a valid URL.' },
      { status: 400 }
    );
  }

  if (parsedIssuer.protocol !== 'http:' && parsedIssuer.protocol !== 'https:') {
    return NextResponse.json(
      { error: 'Single Sign-On Issuer URL must start with http:// or https://.' },
      { status: 400 }
    );
  }

  if (!clientId) {
    return NextResponse.json(
      { error: 'Client ID is required.' },
      { status: 400 }
    );
  }

  saveOidcConfig({
    issuerUrl,
    clientId,
    clientSecret,
    clearClientSecret,
    adminGroup,
    scopes,
  });

  return NextResponse.json(
    {
      ok: true,
      config: getPublicOidcConfig(),
    },
    { headers: NO_STORE_HEADERS }
  );
}
