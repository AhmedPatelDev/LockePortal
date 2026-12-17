import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { listSavedRssArticlesByUser, toggleSavedRssArticle } from '@/lib/db';

export async function POST(request) {
  const { session, response } = await requireAuth();
  if (response) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const url = typeof body?.url === 'string' ? body.url.trim() : '';
  const dedupeKey =
    typeof (body?.dedupeKey ?? body?.dedupe_key) === 'string'
      ? String(body?.dedupeKey ?? body?.dedupe_key).trim()
      : '';

  if (!dedupeKey && !url) {
    return NextResponse.json(
      { error: 'Article key or URL is required.' },
      { status: 400 }
    );
  }

  if (url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return NextResponse.json(
          { error: 'Article URL must start with http:// or https://.' },
          { status: 400 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: 'Article URL must be valid.' },
        { status: 400 }
      );
    }
  }

  const result = toggleSavedRssArticle(session.sub, body);
  const savedArticles = listSavedRssArticlesByUser(session.sub);
  const savedKeys = savedArticles.map((item) => item.dedupe_key);

  return NextResponse.json(
    {
      ok: true,
      saved: result.saved,
      article: result.article,
      savedArticles,
      savedKeys,
    },
    { headers: { 'cache-control': 'no-store' } }
  );
}
