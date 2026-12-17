import { NextResponse } from 'next/server';
import { requireAdminVault } from '@/lib/auth';
import { testWidgetProvider } from '@/lib/widgets';
import { WidgetError } from '@/lib/widgets/http';

export async function POST(request) {
  const { response } = await requireAdminVault();
  if (response) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const providerId = String(body?.provider || '').trim();
  const existingWidgetId = body?.widgetId ? Number(body.widgetId) : null;
  const rawFields = {
    ...(body?.fields && typeof body.fields === 'object' ? body.fields : {}),
    ...(body?.url !== undefined ? { url: body.url } : {}),
  };

  try {
    const result = await testWidgetProvider(
      providerId,
      rawFields,
      existingWidgetId
    );
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const status = err instanceof WidgetError ? 400 : 502;
    return NextResponse.json(
      { ok: false, error: err?.message || 'Connection test failed.' },
      { status }
    );
  }
}
