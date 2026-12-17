import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import {
  deleteRssFeed,
  getRssCategoryById,
  getRssFeedById,
  updateRssFeed,
  updateRssFeedFetchStatus,
  upsertRssArticles,
} from '@/lib/db';
import { getRssSnapshotForUser, validateAndFetchFeed } from '@/lib/rss';

export async function PATCH(request, { params }) {
  const { session, response } = await requireAuth();
  if (response) return response;

  const { id } = await params;
  const existing = getRssFeedById(id, session.sub);
  if (!existing) {
    return NextResponse.json({ error: 'Feed not found' }, { status: 404 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const patch = {};

  if (body.title !== undefined) {
    const cleanTitle = String(body.title).trim().slice(0, 120);
    if (!cleanTitle) {
      return NextResponse.json(
        { error: 'Feed title cannot be empty.' },
        { status: 400 }
      );
    }
    patch.title = cleanTitle;
  }

  if (body.categoryId !== undefined || body.category_id !== undefined) {
    const rawCat = body.categoryId !== undefined ? body.categoryId : body.category_id;
    if (rawCat === null || rawCat === '' || Number(rawCat) === 0) {
      patch.category_id = null;
    } else {
      const cat = getRssCategoryById(rawCat, session.sub);
      if (!cat) {
        return NextResponse.json(
          { error: 'Selected category was not found.' },
          { status: 400 }
        );
      }
      patch.category_id = cat.id;
    }
  }

  if (body.enabled !== undefined) {
    patch.enabled = Boolean(body.enabled);
  }

  let validated = null;
  if (body.url !== undefined) {
    const nextUrl = String(body.url).trim();
    if (!nextUrl) {
      return NextResponse.json(
        { error: 'Feed URL is required.' },
        { status: 400 }
      );
    }
    if (nextUrl !== existing.url) {
      validated = await validateAndFetchFeed(nextUrl);
      if (!validated.ok) {
        return NextResponse.json(
          { error: validated.error || 'Could not validate RSS/Atom feed URL.' },
          { status: 422 }
        );
      }
      patch.url = validated.url;
      patch.site_url = validated.siteUrl;
      patch.favicon_url = validated.faviconUrl;
    }
  }

  let feed = updateRssFeed(id, session.sub, patch);
  if (validated) {
    const enriched = validated.entries.map((entry) => ({
      ...entry,
      sourceName: feed.title || validated.title,
      sourceFavicon: feed.favicon_url || validated.faviconUrl,
    }));
    upsertRssArticles(session.sub, feed.id, enriched);
    feed = updateRssFeedFetchStatus(feed.id, {
      last_fetched_at: new Date().toISOString(),
      last_error: '',
      site_url: validated.siteUrl,
      favicon_url: validated.faviconUrl,
    });
  }

  const snapshot = getRssSnapshotForUser(session.sub);
  return NextResponse.json(
    { ok: true, feed, ...snapshot },
    { headers: { 'cache-control': 'no-store' } }
  );
}

export async function DELETE(_request, { params }) {
  const { session, response } = await requireAuth();
  if (response) return response;

  const { id } = await params;
  const deleted = deleteRssFeed(id, session.sub);
  if (!deleted) {
    return NextResponse.json({ error: 'Feed not found' }, { status: 404 });
  }

  const snapshot = getRssSnapshotForUser(session.sub);
  return NextResponse.json(
    { ok: true, deleted, ...snapshot },
    { headers: { 'cache-control': 'no-store' } }
  );
}
