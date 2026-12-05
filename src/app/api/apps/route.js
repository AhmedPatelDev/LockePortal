import { NextResponse } from 'next/server';
import { canViewApp, requireAuth, sanitizeAppForUser } from '@/lib/auth';
import { listApps } from '@/lib/db';
import { getAppHealthMap } from '@/lib/health';

export async function GET(request) {
  const { session, response } = await requireAuth();
  if (response) return response;

  const section = request.nextUrl.searchParams.get('section') || undefined;
  const visible = listApps({ section })
    .filter((app) => canViewApp(app, session))
    .map((app) => sanitizeAppForUser(app, session.isAdmin));

  const health = getAppHealthMap(listApps({ section }).filter((app) => canViewApp(app, session)));

  return NextResponse.json({
    apps: visible,
    health,
  });
}
