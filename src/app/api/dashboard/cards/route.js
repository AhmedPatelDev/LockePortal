import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { CARD_TYPE_META, VALID_CARD_TYPE_SET } from '@/lib/dashboard';
import {
  createAdminDashboardCard,
  listAdminDashboardCards,
} from '@/lib/db';

const NO_STORE_HEADERS = { 'cache-control': 'no-store' };

export async function GET() {
  const { session, response } = await requireAdmin();
  if (response) return response;

  const cards = listAdminDashboardCards(session.sub);
  return NextResponse.json({ cards }, { headers: NO_STORE_HEADERS });
}

export async function POST(request) {
  const { session, response } = await requireAdmin();
  if (response) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON body' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const cardType = String(body?.card_type || '').trim();
  if (!VALID_CARD_TYPE_SET.has(cardType)) {
    return NextResponse.json(
      { error: `Invalid card_type "${cardType}".` },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const meta = CARD_TYPE_META[cardType] || {};
  const title =
    typeof body?.title === 'string' && body.title.trim()
      ? body.title.trim()
      : meta.defaultTitle || 'Widget';

  const config =
    body?.config && typeof body.config === 'object' && !Array.isArray(body.config)
      ? body.config
      : {};

  try {
    const card = createAdminDashboardCard(session.sub, {
      card_type: cardType,
      title,
      config,
      col_span: body?.col_span ?? meta.defaultColSpan ?? 4,
      row_span: body?.row_span ?? meta.defaultRowSpan ?? 2,
      grid_x: body?.grid_x,
      grid_y: body?.grid_y,
      grid_columns: body?.grid_columns,
      collapsed: Boolean(body?.collapsed),
      sort_order: body?.sort_order,
    });
    return NextResponse.json(
      { ok: true, card },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || 'Failed to create dashboard card.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}
