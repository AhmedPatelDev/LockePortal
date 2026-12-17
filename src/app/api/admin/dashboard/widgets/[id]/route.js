import { NextResponse } from 'next/server';
import { requireAdminVault } from '@/lib/auth';
import {
  deleteDashboardWidget,
  getAppById,
  getDashboardWidgetById,
  updateDashboardWidget,
} from '@/lib/db';
import {
  decryptWidgetCredentials,
  encryptWidgetCredentials,
  getWidgetProvider,
  normalizeVisibleMetrics,
  redactWidgetForAdmin,
  splitAndValidateWidgetInput,
} from '@/lib/widgets';
import { WidgetError } from '@/lib/widgets/http';

export async function PATCH(request, { params }) {
  const { response } = await requireAdminVault();
  if (response) return response;

  const { id } = await params;
  const existing = getDashboardWidgetById(id);
  if (!existing) {
    return NextResponse.json({ error: 'Widget not found' }, { status: 404 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (existing.type === 'telemetry' || existing.type === 'service_health') {
    const nextConfig = {
      ...(existing.config || {}),
      ...(body?.config && typeof body.config === 'object' ? body.config : {}),
    };
    const updated = updateDashboardWidget(existing.id, {
      title:
        typeof body?.title === 'string' && body.title.trim()
          ? body.title.trim()
          : existing.title,
      grid_span:
        body?.grid_span !== undefined ? body.grid_span : existing.grid_span,
      enabled: body?.enabled !== undefined ? Boolean(body.enabled) : existing.enabled,
      config: nextConfig,
    });
    return NextResponse.json({ ok: true, widget: redactWidgetForAdmin(updated) });
  }

  const provider = getWidgetProvider(existing.provider);
  if (!provider) {
    return NextResponse.json(
      { error: `Unknown provider "${existing.provider}"` },
      { status: 400 }
    );
  }

  try {
    let url = existing.url;
    let fields = existing.config?.fields || {};
    let encryptedCredentials = existing.encrypted_credentials;

    if (body?.fields !== undefined || body?.url !== undefined) {
      const existingCreds = decryptWidgetCredentials(existing.encrypted_credentials);
      const rawFields = {
        url: body?.url !== undefined ? body.url : existing.url,
        ...(existing.config?.fields || {}),
        ...(body?.fields && typeof body.fields === 'object' ? body.fields : {}),
      };
      const parsed = splitAndValidateWidgetInput(provider, rawFields, existingCreds);
      url = parsed.url;
      fields = parsed.fields;
      encryptedCredentials = encryptWidgetCredentials(parsed.credentials);
    }

    const metrics =
      body?.metrics !== undefined
        ? normalizeVisibleMetrics(provider, body.metrics)
        : existing.config?.metrics || provider.defaultFields;

    let linkedAppId = existing.config?.linked_app_id ?? null;
    if (body?.linked_app_id !== undefined) {
      if (body.linked_app_id === null || body.linked_app_id === '') {
        linkedAppId = null;
      } else {
        const parsedId = Number(body.linked_app_id);
        if (!Number.isInteger(parsedId) || parsedId <= 0 || !getAppById(parsedId)) {
          return NextResponse.json(
            { error: 'Selected linked app does not exist.' },
            { status: 400 }
          );
        }
        linkedAppId = parsedId;
      }
    }

    const updated = updateDashboardWidget(existing.id, {
      title:
        typeof body?.title === 'string' && body.title.trim()
          ? body.title.trim()
          : existing.title,
      url,
      encrypted_credentials: encryptedCredentials,
      config: {
        ...(existing.config || {}),
        fields,
        metrics,
        linked_app_id: linkedAppId,
      },
      grid_span:
        body?.grid_span !== undefined ? body.grid_span : existing.grid_span,
      enabled: body?.enabled !== undefined ? Boolean(body.enabled) : existing.enabled,
    });

    return NextResponse.json({ ok: true, widget: redactWidgetForAdmin(updated) });
  } catch (err) {
    const status = err instanceof WidgetError ? 400 : 500;
    return NextResponse.json(
      { error: err?.message || 'Could not update widget.' },
      { status }
    );
  }
}

export async function DELETE(_request, { params }) {
  const { response } = await requireAdminVault();
  if (response) return response;

  const { id } = await params;
  const existing = getDashboardWidgetById(id);
  if (!existing) {
    return NextResponse.json({ error: 'Widget not found' }, { status: 404 });
  }

  if (existing.type === 'telemetry' || existing.type === 'service_health') {
    return NextResponse.json(
      { error: 'Built-in telemetry and service health widgets can only be disabled.' },
      { status: 400 }
    );
  }

  deleteDashboardWidget(existing.id);
  return NextResponse.json({ ok: true });
}
