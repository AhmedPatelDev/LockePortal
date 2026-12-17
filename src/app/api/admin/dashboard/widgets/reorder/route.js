import { NextResponse } from 'next/server';
import { requireAdminVault } from '@/lib/auth';
import { reorderDashboardWidgets } from '@/lib/db';
import { redactWidgetForAdmin } from '@/lib/widgets';

export async function POST(request) {
  const { response } = await requireAdminVault();
  if (response) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!Array.isArray(body?.ids)) {
    return NextResponse.json(
      { error: 'Expected an array of widget IDs.' },
      { status: 400 }
    );
  }

  const widgets = reorderDashboardWidgets(body.ids).map((w) =>
    redactWidgetForAdmin(w)
  );
  return NextResponse.json({ ok: true, widgets });
}
