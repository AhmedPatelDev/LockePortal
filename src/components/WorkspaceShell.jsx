'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import ParticleBackground from '@/components/ParticleBackground';
import PrimaryTabs from '@/components/PrimaryTabs';
import ProfileMenu from '@/components/ProfileMenu';
import TopUtilityBar from '@/components/TopUtilityBar';
import {
  getContainerMarginStyle,
  getContainerWidthClass,
  resolveContainerMargin,
} from '@/lib/layout';

export const WorkspaceContext = createContext(null);

export function useWorkspaceContext() {
  return useContext(WorkspaceContext);
}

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
  const workspaceCtx = useWorkspaceContext();
  const [preferences, setPreferences] = useState(initialPreferences);

  useEffect(() => {
    setPreferences(initialPreferences);
  }, [initialPreferences]);

  useEffect(() => {
    if (!workspaceCtx) return;
    workspaceCtx.registerTabHandlers(activeTab, {
      searchPlaceholder,
      onSearchSubmit,
    });
  }, [workspaceCtx, activeTab, searchPlaceholder, onSearchSubmit]);

  useEffect(() => {
    if (!workspaceCtx) return;
    if (workspaceCtx.activeTab === activeTab && workspaceCtx.query !== query) {
      onQueryChange?.(workspaceCtx.query);
    }
  }, [workspaceCtx, activeTab, query, onQueryChange]);

  useEffect(() => {
    if (workspaceCtx) return;
    const customTitle = (preferences?.page_title || '').trim();
    document.title = customTitle || 'Home';
  }, [workspaceCtx, preferences?.page_title]);

  useEffect(() => {
    if (workspaceCtx) return;
    document.documentElement.dataset.theme = preferences?.theme || 'dark';
  }, [workspaceCtx, preferences?.theme]);

  if (workspaceCtx) {
    return <>{children(workspaceCtx.preferences)}</>;
  }

  const gridMargin = resolveContainerMargin(preferences, activeTab);
  const uiScale = Number(preferences?.ui_scale) || 1;

  return (
    <div
      data-ui-scale={uiScale}
      className="relative min-h-screen bg-transparent text-zinc-100"
    >
      <ParticleBackground
        enabled={preferences?.particles_enabled !== false}
        count={preferences?.particles_count ?? 60}
        speed={preferences?.particles_speed ?? 0.6}
        opacity={preferences?.particles_opacity ?? 0.45}
        links={preferences?.particles_links !== false}
      />

      <div
        data-grid-margin={gridMargin}
        style={getContainerMarginStyle(gridMargin)}
        className={`relative z-10 mx-auto pb-20 pt-6 ${getContainerWidthClass(gridMargin)}`}
      >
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
          uiScale={uiScale}
          systemSettings={systemSettings}
        />

        <main className="mt-7">{children(preferences)}</main>
      </div>

      {/* Floating bottom-right profile menu */}
      <ProfileMenu session={session} uiScale={uiScale} />
    </div>
  );
}
