import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function ServicesPage() {
  const session = await getSession();
  if (!session || !session.isAdmin) {
    redirect('/portal');
  }

  return null;
}
