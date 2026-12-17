import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getRssSnapshotForUser, refreshUserFeeds } from '@/lib/rss';

export async function POST(request) {
  const { session, response } = await requireAuth();
  if (response) return response;

  let body = {};
  try {
    body = await request.json();
  } catch {
    // Allow empty body to refresh all feeds
  }

  const categoryId = body?.categoryId ?? null;
  const syncResult = await refreshUserFeeds(session.sub, {
    categoryId,
    force: true,
  });
  const snapshot = getRssSnapshotForUser(session.sub, { categoryId });

  return NextResponse.json(
    {
      ok: true,
      ...syncResult,
      ...snapshot,
    },
    { headers: { 'cache-control': 'no-store' } }
  );
}
