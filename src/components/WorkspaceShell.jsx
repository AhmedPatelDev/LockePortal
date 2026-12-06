'use client';

import { useEffect, useState } from 'react';
import PrimaryTabs from '@/components/PrimaryTabs';
import ProfileMenu from '@/components/ProfileMenu';
import TopUtilityBar from '@/components/TopUtilityBar';

export default function WorkspaceShell({
  session,
  activeTab = 'portal',
  initialPreferences = {},
  systemSettings = {},
  query = '',
  onQueryChange,
  onSearchSubmit,
  searchPlaceholder,
  children,
}) {
  const [preferences, setPreferences] = useState(initialPreferences);

  useEffect(() => {
    setPreferences(initialPreferences);
  }, [initialPreferences]);

  useEffect(() => {
    const customTitle = (preferences?.page_title || '').trim();
    document.title = customTitle || 'Home';
  }, [preferences?.page_title]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-7xl px-4 pb-14 pt-4 sm:px-6">
        {/* Minimal top-right profile trigger (zero header bar or app branding) */}
        <div className="flex items-center justify-end">
          <ProfileMenu session={session} />
        </div>

        {/* Single-row 3-column utility bar: Time (Left) · Search (Center) · Weather (Right) */}
        <TopUtilityBar
          preferences={preferences}
          systemSettings={systemSettings}
          query={query}
          onQueryChange={onQueryChange}
          onSearchSubmit={onSearchSubmit}
          onPreferencesUpdated={(updated) => setPreferences(updated)}
          searchPlaceholder={searchPlaceholder}
        />

        {/* Centered primary tab headings */}
        <PrimaryTabs
          activeTab={activeTab}
          isAdmin={Boolean(session?.isAdmin)}
          accent={preferences?.theme_accent || 'zinc'}
        />

        <main className="mt-7">{children(preferences)}</main>
      </div>
    </div>
  );
}
