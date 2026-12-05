import Link from 'next/link';
import LockIcon from '@/components/LockIcon';

export default function TopNav({ session, activeTab = 'portal' }) {
  const isAdmin = Boolean(session?.isAdmin);

  const navItems = [
    { id: 'portal', label: 'Portal', href: '/' },
    { id: 'services', label: 'Services', href: '/services' },
    ...(isAdmin
      ? [{ id: 'dashboard', label: 'Dashboard', href: '/dashboard' }]
      : []),
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800/90 bg-zinc-950/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1680px] items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-zinc-100 hover:text-white"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-100">
              <LockIcon className="h-4 w-4" />
            </span>
            <span>LockePortal</span>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={
                    active
                      ? 'rounded-lg border border-zinc-700/80 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-100'
                      : 'rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium text-zinc-400 transition hover:bg-zinc-900/60 hover:text-zinc-200'
                  }
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {session && (
            <div className="hidden items-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-900/70 px-2.5 py-1 sm:flex">
              <span className="text-xs font-medium text-zinc-200">
                {session.username}
              </span>
              <span
                className={
                  isAdmin
                    ? 'rounded bg-emerald-950/80 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-emerald-300'
                    : 'rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-zinc-400'
                }
              >
                {isAdmin ? 'Admin' : 'User'}
              </span>
            </div>
          )}

          <Link
            href="/settings"
            className={
              activeTab === 'settings'
                ? 'rounded-lg border border-zinc-600 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100'
                : 'rounded-lg border border-zinc-800 bg-zinc-900/80 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100'
            }
          >
            Settings
          </Link>

          {session && (
            <form action="/api/auth/logout" method="POST">
              <button
                type="submit"
                className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100"
              >
                Log out
              </button>
            </form>
          )}
        </div>
      </div>
    </header>
  );
}
