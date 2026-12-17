import Link from 'next/link';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const session = await getSession();
  if (!session?.isAdmin) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <section className="lp-panel rounded-2xl border border-zinc-800 bg-zinc-900/90 p-8">
          <h1 className="text-xl font-semibold text-zinc-100">
            Access Denied
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            The Operations Dashboard is restricted to administrators.
          </p>
          <div className="mt-6">
            <Link
              href="/portal"
              className="inline-flex rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200"
            >
              Return to Portal
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return null;
}
