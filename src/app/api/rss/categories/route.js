import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { createRssCategory, listRssCategoriesByUser } from '@/lib/db';

export async function POST(request) {
  const { session, response } = await requireAuth();
  if (response) return response;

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

  const category = createRssCategory(session.sub, { name });
  const categories = listRssCategoriesByUser(session.sub);

  return NextResponse.json(
    { ok: true, category, categories },
    { status: 201, headers: { 'cache-control': 'no-store' } }
  );
}
