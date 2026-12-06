import { NextResponse } from 'next/server';
import { canViewApp, requireAuth, sanitizeAppForUser } from '@/lib/auth';
import { listApps } from '@/lib/db';
import { getAppHealthMap } from '@/lib/health';

export async function GET(request) {
  const { session, response } = await requireAuth();
  if (response) return response;

  const section = request.nextUrl.searchParams.get('section') || undefined;
  const rawVisible = listApps({ section, onlyEnabled: true }).filter((app) =>
    canViewApp(app, session)
  );
  const visible = rawVisible.map((app) => sanitizeAppForUser(app, session.isAdmin));
  const health = session.isAdmin ? getAppHealthMap(rawVisible) : {};

  return NextResponse.json({
    apps: visible,
    health,
  });
}
