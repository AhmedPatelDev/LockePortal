import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { createBookmark, listBookmarksByUser } from '@/lib/db';

function validateBookmarkInput(body) {
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  const url = typeof body?.url === 'string' ? body.url.trim() : '';
  if (!title) return 'Title is required.';
  if (!url) return 'URL is required.';
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'URL must start with http:// or https://.';
    }
  } catch {
    return 'URL must be a valid URL.';
  }
  return null;
}

export async function GET() {
  const { session, response } = await requireAuth();
  if (response) return response;

  return NextResponse.json({
    bookmarks: listBookmarksByUser(session.sub),
  });
}

export async function POST(request) {
  const { session, response } = await requireAuth();
  if (response) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const err = validateBookmarkInput(body);
  if (err) {
    return NextResponse.json({ error: err }, { status: 400 });
  }

  const bookmark = createBookmark(session.sub, body);
  return NextResponse.json({ ok: true, bookmark }, { status: 201 });
}
