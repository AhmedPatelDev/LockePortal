import { NextResponse } from 'next/server';
import { requireAdminVault } from '@/lib/auth';
import { listDockerContainers } from '@/lib/docker';

export async function GET() {
  const { response } = await requireAdminVault();
  if (response) return response;

  const result = await listDockerContainers();
  return NextResponse.json(result, {
    headers: { 'cache-control': 'no-store' },
  });
}
