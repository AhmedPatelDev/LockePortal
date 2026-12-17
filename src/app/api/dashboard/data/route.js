import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { loadAdminDashboardPayload } from '@/lib/dashboardData';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'cache-control': 'no-store' };

export async function GET() {
  const { session, response } = await requireAdmin();
  if (response) return response;

  try {
    const payload = await loadAdminDashboardPayload(session);
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('Failed to load dashboard payload:', err);
    return NextResponse.json(
      { error: 'Failed to load dashboard data.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
