'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import CornerFrameBrackets from '@/components/CornerFrameBrackets';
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
  const showCornerBrackets = preferences?.show_corner_brackets !== false;

  return (
    <div
      data-ui-scale={uiScale}
      className="lp-viewport-shell relative flex flex-col bg-transparent text-zinc-100"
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
        className={`lp-workspace-viewport-pad relative z-10 mx-auto flex min-h-0 flex-1 flex-col pt-4 sm:pt-5 ${getContainerWidthClass(gridMargin)}`}
      >
        <div className="shrink-0">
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
        </div>

        <div className="mt-4 flex min-h-0 flex-1 flex-col">
          <div className="relative flex min-h-0 max-h-full w-full flex-col">
            {showCornerBrackets && <CornerFrameBrackets />}
            <main className="lp-scroll lp-inner-scroll min-h-0 overflow-y-auto overflow-x-clip py-4 pb-8">
              {children(preferences)}
            </main>
          </div>
        </div>
      </div>

      {/* Floating bottom-right profile menu */}
      <ProfileMenu session={session} uiScale={uiScale} />
    </div>
  );
}
