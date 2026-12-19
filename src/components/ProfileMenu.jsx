'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

export default function ProfileMenu({ session, uiScale = 1 }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const scale = Number(uiScale) || 1;

  useEffect(() => {
    function handlePointerDown(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  if (!session) return null;

  const buttonPx = Math.round(40 * scale);
  const iconPx = Math.round(16 * scale);
  const menuFontStyle = { fontSize: `${(0.75 * scale).toFixed(4)}rem` };

  return (
    <div ref={containerRef} className="lp-profile-anchor fixed z-40">
      {open && (
        <div
          role="menu"
          className="lp-popover-enter absolute bottom-full right-0 mb-2.5 w-52 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/95 p-1.5 shadow-2xl shadow-black/60 backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2 border-b border-zinc-800/90 px-3 py-2">
            <span
              style={menuFontStyle}
              className="truncate font-medium text-zinc-100"
            >
              {session.username}
            </span>
            {session.isAdmin && (
              <span className="shrink-0 rounded bg-emerald-950/80 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-emerald-300">
                Admin
              </span>
            )}
          </div>

          <div className="mt-1 space-y-0.5">
            <Link
              href="/settings"
              role="menuitem"
              onClick={() => setOpen(false)}
              style={menuFontStyle}
              className="flex w-full items-center rounded-lg px-3 py-2 font-medium text-zinc-300 transition hover:bg-zinc-800 hover:text-zinc-100"
            >
              Settings
            </Link>

            <form action="/api/auth/logout" method="POST">
              <button
                type="submit"
                role="menuitem"
                style={menuFontStyle}
                className="flex w-full cursor-pointer items-center rounded-lg px-3 py-2 text-left font-medium text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                Log out
              </button>
            </form>
          </div>
        </div>
      )}

      <button
        type="button"
        aria-label="Account menu"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
        style={{ width: `${buttonPx}px`, height: `${buttonPx}px` }}
        className="flex cursor-pointer items-center justify-center rounded-full border border-zinc-800 bg-zinc-900/90 text-zinc-400 shadow-lg shadow-black/30 backdrop-blur-md transition-all duration-200 hover:scale-105 hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100 active:scale-95 focus:outline-none focus:ring-2 focus:ring-zinc-600"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ width: `${iconPx}px`, height: `${iconPx}px` }}
          aria-hidden="true"
        >
          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      </button>
    </div>
  );
}
