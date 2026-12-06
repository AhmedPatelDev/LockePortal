import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { renameBookmarkCategory, reorderBookmarks } from '@/lib/db';

export async function POST(request) {
  const { session, response } = await requireAuth();
  if (response) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (
    body?.renameCategory &&
    typeof body.renameCategory.from === 'string' &&
    typeof body.renameCategory.to === 'string'
  ) {
    const bookmarks = renameBookmarkCategory(
      session.sub,
      body.renameCategory.from,
      body.renameCategory.to
    );
    return NextResponse.json({ ok: true, bookmarks });
  }

  if (!Array.isArray(body?.ids)) {
    return NextResponse.json(
      { error: 'Expected an array of bookmark IDs.' },
      { status: 400 }
    );
  }

  const bookmarks = reorderBookmarks(session.sub, body.ids);
  return NextResponse.json({ ok: true, bookmarks });
}
