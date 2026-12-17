import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { deleteSavedRssArticle, listSavedRssArticlesByUser } from '@/lib/db';

export async function DELETE(_request, { params }) {
  const { session, response } = await requireAuth();
  if (response) return response;

  const { id } = await params;
  const deleted = deleteSavedRssArticle(id, session.sub);
  if (!deleted) {
    return NextResponse.json(
      { error: 'Saved article not found' },
      { status: 404 }
    );
  }

  const savedArticles = listSavedRssArticlesByUser(session.sub);
  const savedKeys = savedArticles.map((item) => item.dedupe_key);

  return NextResponse.json(
    { ok: true, deleted, savedArticles, savedKeys },
    { headers: { 'cache-control': 'no-store' } }
  );
}
