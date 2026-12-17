import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { reorderAdminDashboardCards } from '@/lib/db';

const NO_STORE_HEADERS = { 'cache-control': 'no-store' };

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

  if (!Array.isArray(body?.ids)) {
    return NextResponse.json(
      { error: 'ids must be an array' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const cards = reorderAdminDashboardCards(session.sub, body.ids);
  return NextResponse.json({ ok: true, cards }, { headers: NO_STORE_HEADERS });
}
