import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { reorderRssCategories } from '@/lib/db';

export async function POST(request) {
  const { session, response } = await requireAuth();
  if (response) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!Array.isArray(body?.ids)) {
    return NextResponse.json(
      { error: 'ids array is required' },
      { status: 400 }
    );
  }

  const categories = reorderRssCategories(session.sub, body.ids);
  return NextResponse.json(
    { ok: true, categories },
    { headers: { 'cache-control': 'no-store' } }
  );
}
