import { NextResponse } from 'next/server';
import { getRequestOrigin } from '@/lib/request';
import {
  clearAdminVaultCookie,
  clearOidcTxCookie,
  clearSessionCookie,
} from '@/lib/session';

function handleLogout(request, status) {
  const origin = getRequestOrigin(request.headers, request.url);
  const isSecure = origin.startsWith('https://');
  const response = NextResponse.redirect(new URL('/', origin), status);
  clearSessionCookie(response, isSecure);
  clearOidcTxCookie(response, isSecure);
  clearAdminVaultCookie(response, isSecure);
  return response;
}

export async function POST(request) {
  return handleLogout(request, 303);
}

export async function GET(request) {
  return handleLogout(request, 302);
}
