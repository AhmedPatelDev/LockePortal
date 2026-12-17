import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import {
  createRssFeed,
  getRssCategoryById,
  getUserPreferences,
  pruneExpiredRssArticles,
  updateRssFeedFetchStatus,
  upsertRssArticles,
} from '@/lib/db';
import { getRssSnapshotForUser, validateAndFetchFeed } from '@/lib/rss';

export async function POST(request) {
  const { session, response } = await requireAuth();
  if (response) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
  const customTitle =
    typeof body?.title === 'string' ? body.title.trim().slice(0, 120) : '';
  const rawCategoryId = body?.categoryId ?? body?.category_id ?? null;

  let categoryId = null;
  if (
    rawCategoryId !== null &&
    rawCategoryId !== undefined &&
    rawCategoryId !== ''
  ) {
    const cat = getRssCategoryById(rawCategoryId, session.sub);
    if (!cat) {
      return NextResponse.json(
        { error: 'Selected category was not found.' },
        { status: 400 }
      );
    }
    categoryId = cat.id;
  }

  if (!rawUrl) {
    return NextResponse.json(
      { error: 'Feed URL is required.' },
      { status: 400 }
    );
  }

  const validated = await validateAndFetchFeed(rawUrl);
  if (!validated.ok) {
    return NextResponse.json(
      { error: validated.error || 'Could not validate RSS/Atom feed URL.' },
      { status: 422 }
    );
  }

  const feedTitle = customTitle || validated.title || validated.url;
  const created = createRssFeed(session.sub, {
    category_id: categoryId,
    url: validated.url,
    title: feedTitle,
    site_url: validated.siteUrl,
    favicon_url: validated.faviconUrl,
    enabled: true,
  });

  const enrichedEntries = validated.entries.map((entry) => ({
    ...entry,
    sourceName: feedTitle,
    sourceFavicon: validated.faviconUrl,
  }));
  const entriesCount = upsertRssArticles(
    session.sub,
    created.id,
    enrichedEntries
  );
  const feed = updateRssFeedFetchStatus(created.id, {
    last_fetched_at: new Date().toISOString(),
    last_error: '',
    site_url: validated.siteUrl,
    favicon_url: validated.faviconUrl,
  });

  const prefs = getUserPreferences(session.sub);
  pruneExpiredRssArticles(session.sub, prefs.rss_retention_days);

  const snapshot = getRssSnapshotForUser(session.sub);
  return NextResponse.json(
    {
      ok: true,
      feed,
      entriesCount,
      ...snapshot,
    },
    { status: 201, headers: { 'cache-control': 'no-store' } }
  );
}
