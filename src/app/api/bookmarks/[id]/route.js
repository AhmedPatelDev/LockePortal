import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { deleteBookmark, getBookmarkById, updateBookmark } from '@/lib/db';

export async function PATCH(request, { params }) {
  const { session, response } = await requireAuth();
  if (response) return response;

  const { id } = await params;
  const existing = getBookmarkById(id, session.sub);
  if (!existing) {
    return NextResponse.json({ error: 'Bookmark not found' }, { status: 404 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (body.title !== undefined && !String(body.title).trim()) {
    return NextResponse.json({ error: 'Title is required.' }, { status: 400 });
  }
  if (body.url !== undefined) {
    const rawUrl = String(body.url).trim();
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return NextResponse.json(
          { error: 'URL must start with http:// or https://.' },
          { status: 400 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: 'URL must be a valid URL.' },
        { status: 400 }
      );
    }
  }

  const bookmark = updateBookmark(id, session.sub, body);
  return NextResponse.json({ ok: true, bookmark });
}

export async function DELETE(_request, { params }) {
  const { session, response } = await requireAuth();
  if (response) return response;

  const { id } = await params;
  const deleted = deleteBookmark(id, session.sub);
  if (!deleted) {
    return NextResponse.json({ error: 'Bookmark not found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, deleted });
}
