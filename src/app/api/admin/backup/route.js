import { NextResponse } from 'next/server';
import { requireAdminVault } from '@/lib/auth';
import { syncCaddyFromDb } from '@/lib/caddy';
import {
  exportBackupData,
  getCaddySettings,
  importBackupData,
} from '@/lib/db';

export async function GET() {
  const { response } = await requireAdminVault();
  if (response) return response;

  const backup = exportBackupData();
  const filename = `lockeportal-backup-${new Date().toISOString().slice(0, 10)}.json`;
  return new NextResponse(JSON.stringify(backup, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}

export async function POST(request) {
  const { response } = await requireAdminVault();
  if (response) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON backup file' }, { status: 400 });
  }

  try {
    const result = importBackupData(body);
    let caddyResult = null;
    if (getCaddySettings().enabled) {
      caddyResult = await syncCaddyFromDb();
    }
    return NextResponse.json({ ok: true, ...result, caddy: caddyResult });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || 'Failed to import backup.' },
      { status: 400 }
    );
  }
}
