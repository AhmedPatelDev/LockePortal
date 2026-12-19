'use client';

import { useEffect, useRef, useState } from 'react';
import AdminAppsPanel from './AdminAppsPanel';
import AdminAuthPanel from './AdminAuthPanel';
import AdminCaddyPanel from './AdminCaddyPanel';
import AdminDashboardPanel from './AdminDashboardPanel';
import AdminDockerPanel from './AdminDockerPanel';
import AdminSystemPanel from './AdminSystemPanel';
import AdminVaultGate from './AdminVaultGate';
import {
  UserAppearancePanel,
  UserGeneralPanel,
  UserPageWidgetsPanel,
} from './UserPanels';

const USER_TABS = [
  {
    id: 'general',
    label: 'General',
    subtitle: 'Landing page and link opening behavior',
  },
  {
    id: 'appearance',
    label: 'Appearance',
    subtitle: 'Theme, background particles, card layout, and scaling',
  },
  {
    id: 'page-widgets',
    label: 'Page Widgets',
    subtitle: 'User-only Clock, Weather, and Search bar chrome',
  },
];

const ADMIN_TABS = [
  {
    id: 'apps',
    label: 'Apps & Services',
    subtitle: 'Manage Portal apps, Services, health checks, and Caddy routes',
  },
  {
    id: 'dashboard',
    label: 'Integrations',
    subtitle:
      'Connect service integrations available to admin dashboards and custom metric cards',
  },
  {
    id: 'caddy',
    label: 'Caddy',
    subtitle: 'Single-file Caddyfile editor and Admin API reload pipeline',
  },
  {
    id: 'docker',
    label: 'Docker',
    subtitle: 'Docker socket connection, diagnostics, and detected containers',
  },
  {
    id: 'auth',
    label: 'Authentication',
    subtitle: 'Single Sign-On provider and admin group access',
  },
  {
    id: 'system',
    label: 'System',
    subtitle:
      'Browser tab icon, navigation tab names, global search & weather defaults, and JSON backups',
  },
];

// Only show the Basic/Advanced toggle on tabs that actually expose additional controls in Advanced mode
const ADVANCED_MODE_TABS = new Set(['appearance', 'page-widgets', 'auth', 'system']);

export default function SettingsWorkspace({
  isBootstrap = false,
  isAdmin = false,
  initialTab = 'general',
  initialMode = 'basic',
  initialPrefs = {},
  tabLabels: initialTabLabels = {},
  dashboardCards = [],
  callbackUrl = '',
  initialOidc = {},
  initialSystem = {},
  initialApps = [],
  initialHealth = {},
  initialWidgets = [],
  providers = [],
  initialCaddy = {},
  initialDocker = {},
  initialAdminVault = { configured: false, unlocked: false },
}) {
  const allowedTabIds = isBootstrap
    ? ['auth']
    : [
        ...USER_TABS.map((t) => t.id),
        ...(isAdmin ? ADMIN_TABS.map((t) => t.id) : []),
      ];

  const startingTab = allowedTabIds.includes(initialTab)
    ? initialTab
    : isBootstrap
      ? 'auth'
      : 'general';

  const [activeTab, setActiveTab] = useState(startingTab);
  const [advancedMode, setAdvancedMode] = useState(initialMode === 'advanced');
  const [adminVault, setAdminVault] = useState(initialAdminVault);
  const [tabLabels, setTabLabels] = useState(initialTabLabels);
  const [adminData, setAdminData] = useState(() => ({
    initialOidc,
    initialSystem,
    initialApps,
    initialHealth,
    initialWidgets,
    providers,
    initialCaddy,
    initialDocker,
  }));
  const [lockingVault, setLockingVault] = useState(false);
  const contentScrollRef = useRef(null);

  useEffect(() => {
    if (contentScrollRef.current) {
      contentScrollRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  useEffect(() => {
    if (initialMode === 'advanced') return;
    try {
      if (localStorage.getItem('lp_settings_mode') === 'advanced') {
        setAdvancedMode(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, [initialMode]);

  function handleSetMode(nextAdvanced) {
    setAdvancedMode(nextAdvanced);
    try {
      localStorage.setItem(
        'lp_settings_mode',
        nextAdvanced ? 'advanced' : 'basic'
      );
    } catch {
      // Ignore storage errors
    }
  }

  // User preferences state with dirty tracking for the sticky save bar
  const [savedPrefs, setSavedPrefs] = useState(initialPrefs);
  const [draftPrefs, setDraftPrefs] = useState(initialPrefs);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsNotice, setPrefsNotice] = useState('');
  const [prefsError, setPrefsError] = useState('');

  useEffect(() => {
    if (draftPrefs?.theme) {
      document.documentElement.dataset.theme = draftPrefs.theme;
    }
  }, [draftPrefs?.theme]);

  const isUserTab = USER_TABS.some((t) => t.id === activeTab);
  const hasUnsavedPrefs =
    isUserTab && JSON.stringify(draftPrefs) !== JSON.stringify(savedPrefs);

  function updateDraftPrefs(patch) {
    setPrefsNotice('');
    setPrefsError('');
    setDraftPrefs((prev) => ({ ...prev, ...patch }));
  }

  async function handleSavePrefs() {
    setSavingPrefs(true);
    setPrefsError('');
    setPrefsNotice('');
    try {
      const res = await fetch('/api/prefs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draftPrefs),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPrefsError(data.error || 'Failed to save preferences.');
        return;
      }
      setSavedPrefs(data.preferences);
      setDraftPrefs(data.preferences);
      setPrefsNotice('Preferences saved.');
    } catch {
      setPrefsError('Network error saving preferences.');
    } finally {
      setSavingPrefs(false);
    }
  }

  const allTabs = [...USER_TABS, ...ADMIN_TABS];
  const currentMeta = allTabs.find((t) => t.id === activeTab) || ADMIN_TABS[3];
  const isAdminTab = ADMIN_TABS.some((t) => t.id === activeTab);
  const isAdminVaultLocked =
    !isBootstrap && isAdmin && isAdminTab && !adminVault.unlocked;
  const showModeToggle =
    !isBootstrap && ADVANCED_MODE_TABS.has(activeTab) && !isAdminVaultLocked;

  async function handleLockAdminVault() {
    setLockingVault(true);
    try {
      await fetch('/api/admin/security', { method: 'DELETE' });
    } catch {
      // Clear local state regardless
    } finally {
      setAdminVault((prev) => ({ ...prev, unlocked: false }));
      setAdminData({});
      setLockingVault(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-[1920px] flex-1 flex-col lg:flex-row lg:overflow-hidden">
      {/* Fixed Left Navigation Sidebar */}
      <aside className="lp-scroll w-full shrink-0 border-b border-zinc-800/90 bg-zinc-950/70 px-4 py-5 backdrop-blur-md lg:w-64 lg:overflow-y-auto lg:border-b-0 lg:border-r lg:px-5 lg:py-6">
        {!isBootstrap && (
          <div className="mb-6">
            <div className="px-2.5 font-mono text-[11px] font-semibold uppercase tracking-widest text-zinc-500">
              USER
            </div>
            <nav className="mt-2 flex flex-wrap gap-1 lg:flex-col">
              {USER_TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`cursor-pointer rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                      active
                        ? 'bg-zinc-900 text-zinc-100 ring-1 ring-zinc-700/80'
                        : 'text-zinc-400 hover:bg-zinc-900/50 hover:text-zinc-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>
        )}

        {(isAdmin || isBootstrap) && (
          <div>
            <div className="flex items-center justify-between px-2.5">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-zinc-500">
                ADMIN
              </span>
              {!isBootstrap && isAdmin && (
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider ${
                    adminVault.unlocked
                      ? 'bg-emerald-950/60 text-emerald-300'
                      : 'bg-amber-950/50 text-amber-300'
                  }`}
                >
                  {adminVault.unlocked ? 'Unlocked' : 'Locked'}
                </span>
              )}
            </div>
            <nav className="mt-2 flex flex-wrap gap-1 lg:flex-col">
              {(isBootstrap
                ? ADMIN_TABS.filter((t) => t.id === 'auth')
                : ADMIN_TABS
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`cursor-pointer rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                      active
                        ? 'bg-zinc-900 text-zinc-100 ring-1 ring-zinc-700/80'
                        : 'text-zinc-400 hover:bg-zinc-900/50 hover:text-zinc-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {!isBootstrap && isAdmin && adminVault.unlocked && (
              <button
                type="button"
                disabled={lockingVault}
                onClick={handleLockAdminVault}
                className="mt-3 w-full cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-1.5 text-left font-mono text-[11px] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200 disabled:opacity-50"
              >
                {lockingVault ? 'Locking...' : 'Lock Admin Area'}
              </button>
            )}
          </div>
        )}
      </aside>

      {/* Single-Scroll Right Control Plane Workspace */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:overflow-hidden">
        <div className="shrink-0 border-b border-zinc-800/90 bg-zinc-950/85 px-6 py-4 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
                {currentMeta.label}
              </h1>
              <p className="mt-0.5 text-xs text-zinc-400">
                {currentMeta.subtitle}
              </p>
            </div>

            {showModeToggle && (
              <div className="flex items-center gap-2.5 rounded-full border border-zinc-800 bg-zinc-900/90 px-3 py-1.5">
                <button
                  type="button"
                  onClick={() => handleSetMode(false)}
                  className={`cursor-pointer text-xs font-medium transition ${
                    !advancedMode
                      ? 'text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  Basic
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={advancedMode}
                  aria-label="Toggle Advanced Settings Mode"
                  onClick={() => handleSetMode(!advancedMode)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition ${
                    advancedMode
                      ? 'border-emerald-500/60 bg-emerald-600'
                      : 'border-zinc-700 bg-zinc-800'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                      advancedMode ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => handleSetMode(true)}
                  className={`cursor-pointer text-xs font-medium transition ${
                    advancedMode
                      ? 'text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  Advanced
                </button>
              </div>
            )}
          </div>
        </div>

        <div
          ref={contentScrollRef}
          className="lp-scroll min-h-0 flex-1 px-6 py-6 pb-20 lg:overflow-y-auto"
        >
          <div
            key={activeTab}
            className={`lp-fade-up ${activeTab === 'apps' && !isAdminVaultLocked ? 'w-full' : 'w-full max-w-6xl'}`}
          >
            {prefsError && isUserTab && (
              <div className="mb-4 rounded-xl border border-red-900/70 bg-red-950/40 px-4 py-3 text-xs text-red-200">
                {prefsError}
              </div>
            )}
            {prefsNotice && isUserTab && (
              <div className="mb-4 rounded-xl border border-emerald-900/70 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-200">
                {prefsNotice}
              </div>
            )}

            {activeTab === 'general' && (
              <UserGeneralPanel
                prefs={draftPrefs}
                onChange={updateDraftPrefs}
                isAdmin={isAdmin}
                tabLabels={tabLabels}
              />
            )}

            {activeTab === 'appearance' && (
              <UserAppearancePanel
                prefs={draftPrefs}
                onChange={updateDraftPrefs}
                isAdmin={isAdmin}
                tabLabels={tabLabels}
                dashboardCards={dashboardCards}
                advancedMode={advancedMode}
                onToggleAdvanced={() => handleSetMode(!advancedMode)}
              />
            )}

            {activeTab === 'page-widgets' && (
              <UserPageWidgetsPanel
                prefs={draftPrefs}
                onChange={updateDraftPrefs}
                advancedMode={advancedMode}
                onToggleAdvanced={() => handleSetMode(!advancedMode)}
              />
            )}

            {isAdminVaultLocked && (
              <AdminVaultGate
                configured={adminVault.configured}
                onUnlocked={({ configured, unlocked, adminData: nextData }) => {
                  setAdminVault({ configured, unlocked });
                  if (nextData && typeof nextData === 'object') {
                    setAdminData(nextData);
                  }
                }}
              />
            )}

            {!isAdminVaultLocked && activeTab === 'apps' && isAdmin && (
              <AdminAppsPanel
                initialApps={adminData.initialApps || []}
                initialHealth={adminData.initialHealth || {}}
              />
            )}

            {!isAdminVaultLocked && activeTab === 'dashboard' && isAdmin && (
              <AdminDashboardPanel
                initialWidgets={adminData.initialWidgets || []}
                providers={adminData.providers || []}
                apps={adminData.initialApps || []}
              />
            )}

            {!isAdminVaultLocked && activeTab === 'caddy' && isAdmin && (
              <AdminCaddyPanel initialCaddy={adminData.initialCaddy || {}} />
            )}

            {!isAdminVaultLocked && activeTab === 'docker' && isAdmin && (
              <AdminDockerPanel initialDocker={adminData.initialDocker || {}} />
            )}

            {!isAdminVaultLocked && activeTab === 'auth' && (isAdmin || isBootstrap) && (
              <AdminAuthPanel
                initialOidc={adminData.initialOidc || {}}
                callbackUrl={callbackUrl}
                isBootstrap={isBootstrap}
                advancedMode={advancedMode}
              />
            )}

            {!isAdminVaultLocked && activeTab === 'system' && isAdmin && (
              <AdminSystemPanel
                initialSystem={adminData.initialSystem || {}}
                advancedMode={advancedMode}
                onSystemUpdated={(nextSystem) => {
                  if (!nextSystem) return;
                  setAdminData((prev) => ({
                    ...prev,
                    initialSystem: nextSystem,
                  }));
                  setTabLabels({
                    bookmarks: nextSystem.tab_label_bookmarks || 'Bookmarks',
                    portal: nextSystem.tab_label_portal || 'Portal',
                    rss: nextSystem.tab_label_rss || 'RSS',
                    dashboard: nextSystem.tab_label_dashboard || 'Dashboard',
                  });
                }}
              />
            )}
          </div>
        </div>

        {/* Sticky Unsaved Changes Bar for User Preferences */}
        {hasUnsavedPrefs && (
          <div className="shrink-0 border-t border-zinc-800 bg-zinc-900/95 px-6 py-3.5 pr-20 backdrop-blur-md">
            <div className="flex w-full max-w-6xl items-center justify-between gap-4">
              <span className="text-xs font-medium text-amber-300">
                You have unsaved preference changes.
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setDraftPrefs(savedPrefs);
                    document.documentElement.dataset.theme =
                      savedPrefs?.theme || 'dark';
                  }}
                  className="cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={handleSavePrefs}
                  disabled={savingPrefs}
                  className="cursor-pointer rounded-xl bg-zinc-100 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
                >
                  {savingPrefs ? 'Saving...' : 'Save Preferences'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
