import { NextResponse } from 'next/server';
import { requireAdminVault } from '@/lib/auth';
import {
  createDashboardWidget,
  getAppById,
  listDashboardWidgets,
} from '@/lib/db';
import {
  encryptWidgetCredentials,
  getWidgetProvider,
  listWidgetProviders,
  normalizeVisibleMetrics,
  redactWidgetForAdmin,
  splitAndValidateWidgetInput,
} from '@/lib/widgets';
import { WidgetError } from '@/lib/widgets/http';

export async function GET() {
  const { response } = await requireAdminVault();
  if (response) return response;

  const widgets = listDashboardWidgets().map((w) => redactWidgetForAdmin(w));
  const providers = listWidgetProviders();

  return NextResponse.json({ widgets, providers });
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

  const providerId = String(body?.provider || '').trim();
  const provider = getWidgetProvider(providerId);
  if (!provider) {
    return NextResponse.json(
      { error: `Unknown service integration provider "${providerId}".` },
      { status: 400 }
    );
  }

  const title =
    typeof body?.title === 'string' && body.title.trim()
      ? body.title.trim()
      : provider.name;

  try {
    const rawFields = {
      ...(body?.fields && typeof body.fields === 'object' ? body.fields : {}),
      ...(body?.url !== undefined ? { url: body.url } : {}),
    };
    const { url, fields, credentials } = splitAndValidateWidgetInput(
      provider,
      rawFields
    );
    const metrics = normalizeVisibleMetrics(provider, body?.metrics);

    let linkedAppId = null;
    if (body?.linked_app_id !== undefined && body.linked_app_id !== null && body.linked_app_id !== '') {
      const parsedId = Number(body.linked_app_id);
      if (!Number.isInteger(parsedId) || parsedId <= 0 || !getAppById(parsedId)) {
        return NextResponse.json(
          { error: 'Selected linked app does not exist.' },
          { status: 400 }
        );
      }
      linkedAppId = parsedId;
    }

    const created = createDashboardWidget({
      type: 'service_integration',
      provider: provider.id,
      title,
      url,
      encrypted_credentials: encryptWidgetCredentials(credentials),
      config: {
        fields,
        metrics,
        linked_app_id: linkedAppId,
      },
      grid_span: body?.grid_span ?? 1,
      enabled: body?.enabled !== false,
    });

    return NextResponse.json(
      { ok: true, widget: redactWidgetForAdmin(created) },
      { status: 201 }
    );
  } catch (err) {
    const status = err instanceof WidgetError ? 400 : 500;
    return NextResponse.json(
      { error: err?.message || 'Could not create widget.' },
      { status }
    );
  }
}
