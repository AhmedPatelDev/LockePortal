import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getUserPreferences, saveUserPreferences } from '@/lib/db';

export async function GET() {
  const { session, response } = await requireAuth();
  if (response) return response;

  return NextResponse.json({
    preferences: getUserPreferences(session.sub),
  });
}

export async function PATCH(request) {
  const { session, response } = await requireAuth();
  if (response) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const preferences = saveUserPreferences(session.sub, body);
  return NextResponse.json({ ok: true, preferences });
}
