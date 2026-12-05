import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { CaddyApiError, testCaddyConnection } from '@/lib/caddy';
import { getCaddySettings } from '@/lib/db';

export async function POST(request) {
  const { response } = await requireAdmin();
  if (response) return response;

  let body = {};
  try {
    body = await request.json();
  } catch {
    // Allow empty body to test saved URL
  }

  const adminUrl =
    typeof body?.adminUrl === 'string' && body.adminUrl.trim()
      ? body.adminUrl.trim()
      : getCaddySettings().adminUrl;

  try {
    const result = await testCaddyConnection(adminUrl);
    return NextResponse.json(result);
  } catch (err) {
    const status = err instanceof CaddyApiError ? err.status : 502;
    return NextResponse.json(
      {
        ok: false,
        error: err?.message || 'Caddy connection test failed.',
        code: err?.code || 'CADDY_ERROR',
      },
      { status }
    );
  }
}
