import { NextResponse } from 'next/server';
import { requireAdminVault } from '@/lib/auth';
import { getSystemSettings, saveSystemSettings } from '@/lib/db';

export async function GET() {
  const { response } = await requireAdminVault();
  if (response) return response;

  return NextResponse.json({ system: getSystemSettings() });
}

export async function POST(request) {
  const { response } = await requireAdminVault();
  if (response) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (
    typeof body?.search_engine_url === 'string' &&
    body.search_engine_url.trim()
  ) {
    try {
      const parsed = new URL(body.search_engine_url.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return NextResponse.json(
          { error: 'Search Engine URL must start with http:// or https://.' },
          { status: 400 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: 'Search Engine URL must be a valid URL.' },
        { status: 400 }
      );
    }
  }

  const system = saveSystemSettings(body);
  return NextResponse.json({ ok: true, system });
}
