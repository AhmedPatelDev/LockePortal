'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BookmarksView from '@/components/BookmarksView';
import CornerFrameBrackets from '@/components/CornerFrameBrackets';
import DashboardClient from '@/components/DashboardClient';
import ParticleBackground from '@/components/ParticleBackground';
import PortalView from '@/components/PortalView';
import PrimaryTabs from '@/components/PrimaryTabs';
import ProfileMenu from '@/components/ProfileMenu';
import RssFeedView from '@/components/RssFeedView';
import TopUtilityBar from '@/components/TopUtilityBar';
import { WorkspaceContext } from '@/components/WorkspaceShell';
import {
  getContainerMarginStyle,
  getContainerWidthClass,
  resolveContainerMargin,
} from '@/lib/layout';

const TAB_ORDER = ['bookmarks', 'portal', 'rss', 'dashboard'];

function resolveRouteState(pathname = '/portal', isAdmin = false) {
  const clean = (pathname || '/portal').toLowerCase();
  if (clean.startsWith('/bookmarks')) {
    return { tab: 'bookmarks', portalSub: 'apps' };
  }
  if (clean.startsWith('/rss')) {
    return { tab: 'rss', portalSub: 'apps' };
  }
  if (clean.startsWith('/dashboard')) {
    return { tab: 'dashboard', portalSub: 'apps' };
  }
  if (clean.startsWith('/services')) {
    return { tab: 'portal', portalSub: isAdmin ? 'services' : 'apps' };
  }
  return { tab: 'portal', portalSub: 'apps' };
}

export default function WorkspaceApp({ session, bootstrap, children }) {
  const pathname = usePathname();
  const isAdmin = Boolean(session?.isAdmin);
  const initialRoute = resolveRouteState(pathname, isAdmin);

  const [activeTab, setActiveTab] = useState(initialRoute.tab);
  const [transitionDir, setTransitionDir] = useState('none');
  const [portalSubSection, setPortalSubSection] = useState(
    initialRoute.portalSub
  );

  // Persistent client workspace state preserved across 0ms tab switches
  const [preferences, setPreferences] = useState(
    () => bootstrap?.preferences || {}
  );
  const [queriesByTab, setQueriesByTab] = useState({
    bookmarks: '',
    portal: '',
    rss: '',
    dashboard: '',
  });
  const [searchPlaceholder, setSearchPlaceholder] = useState(
    'Filter or press Enter to search {engine}...'
  );

  const [bookmarks, setBookmarks] = useState(
    () => bootstrap?.initialBookmarks || []
  );
  const [healthMap, setHealthMap] = useState(
    () => bootstrap?.initialHealth || {}
  );
  const [rssData, setRssData] = useState(
    () => bootstrap?.initialRss || {}
  );
  const [dashboardData, setDashboardData] = useState(
    () => bootstrap?.initialDashboard || null
  );

  const searchSubmitHandlersRef = useRef(new Map());
  const prevTabRef = useRef(initialRoute.tab);
  const dashboardPrewarmStartedRef = useRef(false);
  const scrollContainerRef = useRef(null);

  const applyRouteChange = useCallback(
    (nextTab, nextPortalSub = null) => {
      const prevTab = prevTabRef.current;
      if (nextTab !== prevTab) {
        const prevIdx = TAB_ORDER.indexOf(prevTab);
        const nextIdx = TAB_ORDER.indexOf(nextTab);
        setTransitionDir(
          prevIdx !== -1 && nextIdx !== -1
            ? nextIdx > prevIdx
              ? 'forward'
              : 'backward'
            : 'fade'
        );
        prevTabRef.current = nextTab;
        setActiveTab(nextTab);
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = 0;
        }
      }
      if (nextPortalSub !== null) {
        setPortalSubSection(nextPortalSub);
      }
    },
    []
  );

  // Keep in sync with Next.js navigation (e.g., returning from /settings)
  useEffect(() => {
    const route = resolveRouteState(pathname, isAdmin);
    applyRouteChange(
      route.tab,
      route.tab === 'portal' ? route.portalSub : null
    );
  }, [pathname, isAdmin, applyRouteChange]);

  // Keep in sync with browser Back / Forward buttons
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const route = resolveRouteState(window.location.pathname, isAdmin);
      applyRouteChange(
        route.tab,
        route.tab === 'portal' ? route.portalSub : null
      );
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [isAdmin, applyRouteChange]);

  // Background-hydrate live Dashboard telemetry/integrations at workspace level so switching tabs never drops in-flight loads
  useEffect(() => {
    if (!isAdmin || dashboardPrewarmStartedRef.current) return;
    if (!bootstrap?.initialDashboard?.isHydratingLive) return;
    dashboardPrewarmStartedRef.current = true;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12_000);
    let active = true;
    let completed = false;

    fetch('/api/dashboard/data', {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!active) return;
        completed = true;
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setDashboardData((prev) =>
            prev
              ? {
                  ...prev,
                  isHydratingLive: false,
                  loadError:
                    json?.error || `Dashboard refresh failed (HTTP ${res.status}).`,
                }
              : prev
          );
          return;
        }
        setDashboardData(json);
      })
      .catch((err) => {
        if (!active) return;
        completed = true;
        const msg =
          err?.name === 'AbortError'
            ? 'Live metrics request timed out.'
            : 'Unable to reach dashboard data endpoint.';
        setDashboardData((prev) =>
          prev ? { ...prev, isHydratingLive: false, loadError: msg } : prev
        );
      })
      .finally(() => {
        clearTimeout(timeoutId);
      });

    return () => {
      active = false;
      clearTimeout(timeoutId);
      if (!completed) {
        dashboardPrewarmStartedRef.current = false;
      }
      controller.abort();
    };
  }, [isAdmin, bootstrap?.initialDashboard?.isHydratingLive]);

  useEffect(() => {
    const customTitle = (preferences?.page_title || '').trim();
    document.title = customTitle || 'Home';
  }, [preferences?.page_title]);

  useEffect(() => {
    document.documentElement.dataset.theme = preferences?.theme || 'dark';
  }, [preferences?.theme]);

  const handleTabSelect = useCallback(
    (nextTab, href) => {
      if (nextTab === activeTab) {
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const resolvedHref =
        nextTab === 'portal' && portalSubSection === 'services' && isAdmin
          ? '/services'
          : href;

      applyRouteChange(nextTab);
      if (
        typeof window !== 'undefined' &&
        window.location.pathname !== resolvedHref
      ) {
        window.history.pushState(null, '', resolvedHref);
      }
    },
    [activeTab, portalSubSection, isAdmin, applyRouteChange]
  );

  const handlePortalSubSectionChange = useCallback(
    (nextSub) => {
      const normalized = nextSub === 'services' && isAdmin ? 'services' : 'apps';
      setPortalSubSection(normalized);
      const targetPath = normalized === 'services' ? '/services' : '/portal';
      if (
        typeof window !== 'undefined' &&
        activeTab === 'portal' &&
        window.location.pathname !== targetPath
      ) {
        window.history.replaceState(null, '', targetPath);
      }
    },
    [activeTab, isAdmin]
  );

  const registerTabHandlers = useCallback((tabId, handlers) => {
    if (handlers?.onSearchSubmit) {
      searchSubmitHandlersRef.current.set(tabId, handlers.onSearchSubmit);
    }
    if (handlers?.searchPlaceholder) {
      setSearchPlaceholder((prev) =>
        prev !== handlers.searchPlaceholder ? handlers.searchPlaceholder : prev
      );
    }
  }, []);

  const currentQuery = queriesByTab[activeTab] || '';

  const handleActiveQueryChange = useCallback(
    (val) => {
      setQueriesByTab((prev) => {
        if (prev[activeTab] === val) return prev;
        return { ...prev, [activeTab]: val };
      });
    },
    [activeTab]
  );

  const handleActiveSearchSubmit = useCallback(
    (trimmed, engine) => {
      const fn = searchSubmitHandlersRef.current.get(activeTab);
      return fn ? fn(trimmed, engine) : false;
    },
    [activeTab]
  );

  const contextValue = useMemo(
    () => ({
      activeTab,
      preferences,
      query: currentQuery,
      registerTabHandlers,
    }),
    [activeTab, preferences, currentQuery, registerTabHandlers]
  );

  const gridMargin = resolveContainerMargin(preferences, activeTab);
  const uiScale = Number(preferences?.ui_scale) || 1;
  const showCornerBrackets = preferences?.show_corner_brackets !== false;
  const systemSettings = bootstrap?.systemSettings || {};
  const animClass =
    transitionDir === 'forward'
      ? 'lp-tab-enter-forward'
      : transitionDir === 'backward'
        ? 'lp-tab-enter-backward'
        : transitionDir === 'fade'
          ? 'lp-fade-up'
          : '';

  return (
    <WorkspaceContext.Provider value={contextValue}>
      <div
        data-ui-scale={uiScale}
        className="lp-viewport-shell relative flex flex-col bg-transparent text-zinc-100"
      >
        {/* Permanently mounted canvas & header chrome — zero flicker across tab switches */}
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
            <TopUtilityBar
              preferences={preferences}
              systemSettings={systemSettings}
              query={currentQuery}
              onQueryChange={handleActiveQueryChange}
              onSearchSubmit={handleActiveSearchSubmit}
              onPreferencesUpdated={(updated) => setPreferences(updated)}
              searchPlaceholder={searchPlaceholder}
            />

            <PrimaryTabs
              activeTab={activeTab}
              isAdmin={isAdmin}
              uiScale={uiScale}
              systemSettings={systemSettings}
              onTabSelect={handleTabSelect}
            />
          </div>

          {/* Framed inner viewport: hugs short content and caps cleanly at the bottom of the profile icon */}
          <div className="mt-4 flex min-h-0 flex-1 flex-col">
            <div className="relative flex min-h-0 max-h-full w-full flex-col">
              {showCornerBrackets && <CornerFrameBrackets />}

              <main
                ref={scrollContainerRef}
                className="lp-scroll lp-inner-scroll min-h-0 overflow-y-auto overflow-x-clip py-4 pb-8"
              >
              <div key={activeTab} className={animClass}>
                {activeTab === 'bookmarks' && (
                  <BookmarksView
                    session={session}
                    initialBookmarks={bookmarks}
                    onBookmarksChange={setBookmarks}
                    initialPreferences={preferences}
                    systemSettings={systemSettings}
                  />
                )}

                {activeTab === 'portal' && (
                  <PortalView
                    session={session}
                    portalApps={bootstrap?.portalApps || []}
                    serviceApps={bootstrap?.serviceApps || []}
                    initialSubSection={portalSubSection}
                    onSubSectionChange={handlePortalSubSectionChange}
                    initialHealth={healthMap}
                    onHealthChange={setHealthMap}
                    initialPreferences={preferences}
                    systemSettings={systemSettings}
                  />
                )}

                {activeTab === 'rss' && (
                  <RssFeedView
                    session={session}
                    initialData={rssData}
                    onDataChange={setRssData}
                    initialPreferences={preferences}
                    systemSettings={systemSettings}
                  />
                )}

                {activeTab === 'dashboard' &&
                  (isAdmin ? (
                    <DashboardClient
                      session={session}
                      initialData={dashboardData}
                      onDataChange={setDashboardData}
                      managedHydration
                      initialPreferences={preferences}
                      systemSettings={systemSettings}
                    />
                  ) : (
                    children
                  ))}
              </div>
              </main>
            </div>
          </div>
        </div>

        <ProfileMenu session={session} uiScale={uiScale} />
      </div>
    </WorkspaceContext.Provider>
  );
}
