import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getRssSnapshotForUser, startRssPoller } from '@/lib/rss';

export async function GET(request) {
  const { session, response } = await requireAuth();
  if (response) return response;

  startRssPoller();
  const categoryId = request.nextUrl?.searchParams?.get('categoryId') || null;
  const snapshot = getRssSnapshotForUser(session.sub, { categoryId });

  return NextResponse.json(snapshot, {
    headers: { 'cache-control': 'no-store' },
  });
}
