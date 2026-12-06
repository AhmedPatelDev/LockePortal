import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { listApps } from '@/lib/db';
import { getAppHealthMap, getHealthSummary } from '@/lib/health';

export async function GET() {
  const { response } = await requireAdmin();
  if (response) return response;

  const allApps = listApps();
  const health = getAppHealthMap(allApps);
  const summary = await getHealthSummary(allApps);

  return NextResponse.json(
    { health, summary },
    { headers: { 'cache-control': 'no-store' } }
  );
}
