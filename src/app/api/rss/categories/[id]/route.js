import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import {
  deleteRssCategory,
  getRssCategoryById,
  listRssCategoriesByUser,
  listRssFeedsByUser,
  updateRssCategory,
} from '@/lib/db';

export async function PATCH(request, { params }) {
  const { session, response } = await requireAuth();
  if (response) return response;

  const { id } = await params;
  const existing = getRssCategoryById(id, session.sub);
  if (!existing) {
    return NextResponse.json({ error: 'Category not found' }, { status: 404 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (!name) {
    return NextResponse.json(
      { error: 'Category name is required.' },
      { status: 400 }
    );
  }
  if (name.length > 40) {
    return NextResponse.json(
      { error: 'Category name must be 40 characters or fewer.' },
      { status: 400 }
    );
  }

  const category = updateRssCategory(id, session.sub, { name });
  const categories = listRssCategoriesByUser(session.sub);
  const feeds = listRssFeedsByUser(session.sub);

  return NextResponse.json(
    { ok: true, category, categories, feeds },
    { headers: { 'cache-control': 'no-store' } }
  );
}

export async function DELETE(_request, { params }) {
  const { session, response } = await requireAuth();
  if (response) return response;

  const { id } = await params;
  const deleted = deleteRssCategory(id, session.sub);
  if (!deleted) {
    return NextResponse.json({ error: 'Category not found' }, { status: 404 });
  }

  const categories = listRssCategoriesByUser(session.sub);
  const feeds = listRssFeedsByUser(session.sub);

  return NextResponse.json(
    { ok: true, deleted, categories, feeds },
    { headers: { 'cache-control': 'no-store' } }
  );
}
