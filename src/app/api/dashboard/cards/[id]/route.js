import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import {
  deleteAdminDashboardCard,
  getAdminDashboardCardById,
  updateAdminDashboardCard,
} from '@/lib/db';

const NO_STORE_HEADERS = { 'cache-control': 'no-store' };

export async function PATCH(request, { params }) {
  const { session, response } = await requireAdmin();
  if (response) return response;

  const { id } = await params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return NextResponse.json(
      { error: 'Invalid card id' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const existing = getAdminDashboardCardById(numericId, session.sub);
  if (!existing) {
    return NextResponse.json(
      { error: 'Card not found' },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON body' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const patch = {};
  if (body?.title !== undefined) {
    patch.title = typeof body.title === 'string' ? body.title : '';
  }
  if (
    body?.config !== undefined &&
    typeof body.config === 'object' &&
    body.config !== null &&
    !Array.isArray(body.config)
  ) {
    patch.config = body.config;
  }
  if (body?.col_span !== undefined) {
    patch.col_span = body.col_span;
  }
  if (body?.row_span !== undefined) {
    patch.row_span = body.row_span;
  }
  if (body?.grid_x !== undefined) {
    patch.grid_x = body.grid_x;
  }
  if (body?.grid_y !== undefined) {
    patch.grid_y = body.grid_y;
  }
  if (body?.grid_columns !== undefined) {
    patch.grid_columns = body.grid_columns;
  }
  if (body?.collapsed !== undefined) {
    patch.collapsed = Boolean(body.collapsed);
  }
  if (body?.sort_order !== undefined) {
    patch.sort_order = body.sort_order;
  }

  try {
    const updated = updateAdminDashboardCard(existing.id, session.sub, patch);
    if (!updated) {
      return NextResponse.json(
        { error: 'Card not found' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json({ ok: true, card: updated }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    const status = err?.code === 'GRID_COLLISION' ? 409 : 400;
    return NextResponse.json(
      { error: err?.message || 'Failed to update card.' },
      { status, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(_request, { params }) {
  const { session, response } = await requireAdmin();
  if (response) return response;

  const { id } = await params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return NextResponse.json(
      { error: 'Invalid card id' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const deleted = deleteAdminDashboardCard(numericId, session.sub);
  if (!deleted) {
    return NextResponse.json(
      { error: 'Card not found' },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
