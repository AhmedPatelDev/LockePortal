import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { listDockerContainers } from '@/lib/docker';

export async function GET() {
  const { response } = await requireAdmin();
  if (response) return response;

  const result = await listDockerContainers();
  return NextResponse.json(result, {
    headers: { 'cache-control': 'no-store' },
  });
}
