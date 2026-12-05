import { NextResponse } from 'next/server';
import { canViewApp, requireAuth } from '@/lib/auth';
import { listApps } from '@/lib/db';
import { getAppHealthMap, getHealthSummary } from '@/lib/health';

export async function GET() {
  const { session, response } = await requireAuth();
  if (response) return response;

  const allApps = listApps();
  const visibleApps = allApps.filter((app) => canViewApp(app, session));
  const health = getAppHealthMap(visibleApps);

  const payload = { health };
  if (session.isAdmin) {
    payload.summary = await getHealthSummary(allApps);
  }

  return NextResponse.json(payload, {
    headers: { 'cache-control': 'no-store' },
  });
}
