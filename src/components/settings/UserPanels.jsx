'use client';

export function UserGeneralPanel({ prefs, onChange, isAdmin }) {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <h3 className="text-sm font-semibold text-zinc-100">
          Default Landing View
        </h3>
        <p className="mt-1 text-xs text-zinc-400">
          Choose which workspace LockePortal opens right after OIDC sign-in.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            { id: 'portal', label: 'Portal', desc: 'Primary apps launcher' },
            { id: 'services', label: 'Services', desc: 'Infrastructure & tools' },
            ...(isAdmin
              ? [
                  {
                    id: 'dashboard',
                    label: 'Dashboard',
                    desc: 'Operations telemetry',
                  },
                ]
              : []),
          ].map((opt) => {
            const active = prefs.landing_tab === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ landing_tab: opt.id })}
                className={`cursor-pointer rounded-xl border p-4 text-left transition ${
                  active
                    ? 'border-zinc-400 bg-zinc-800/80'
                    : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                }`}
              >
                <div className="text-sm font-medium text-zinc-100">
                  {opt.label}
                </div>
                <div className="mt-1 text-xs text-zinc-400">{opt.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Open Links in New Tab
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Launch Portal and Services cards in a new browser tab.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.open_in_new_tab}
            onClick={() =>
              onChange({ open_in_new_tab: !prefs.open_in_new_tab })
            }
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
              prefs.open_in_new_tab
                ? 'border-emerald-500/60 bg-emerald-600'
                : 'border-zinc-700 bg-zinc-800'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                prefs.open_in_new_tab ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
}

export function UserAppearancePanel({ prefs, onChange }) {
  const accents = [
    { id: 'zinc', label: 'Neutral Zinc', swatch: 'bg-zinc-400' },
    { id: 'emerald', label: 'Emerald', swatch: 'bg-emerald-400' },
    { id: 'sky', label: 'Sky', swatch: 'bg-sky-400' },
    { id: 'amber', label: 'Amber', swatch: 'bg-amber-400' },
    { id: 'rose', label: 'Rose', swatch: 'bg-rose-400' },
    { id: 'indigo', label: 'Indigo', swatch: 'bg-indigo-400' },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <h3 className="text-sm font-semibold text-zinc-100">Accent Color</h3>
        <p className="mt-1 text-xs text-zinc-400">
          Subtle focus ring and badge accent across your Portal &amp; Services views.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {accents.map((item) => {
            const active = prefs.theme_accent === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange({ theme_accent: item.id })}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
                  active
                    ? 'border-zinc-400 bg-zinc-800/80'
                    : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                }`}
              >
                <span className={`h-3.5 w-3.5 rounded-full ${item.swatch}`} />
                <span className="text-xs font-medium text-zinc-200">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <h3 className="text-sm font-semibold text-zinc-100">Card Density</h3>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {[
            {
              id: 'comfortable',
              label: 'Comfortable',
              desc: 'Spacious padding and standard icons',
            },
            {
              id: 'compact',
              label: 'Compact',
              desc: 'Tighter spacing for large app grids',
            },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange({ card_density: opt.id })}
              className={`cursor-pointer rounded-xl border p-4 text-left transition ${
                prefs.card_density === opt.id
                  ? 'border-zinc-400 bg-zinc-800/80'
                  : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
              }`}
            >
              <div className="text-sm font-medium text-zinc-100">
                {opt.label}
              </div>
              <div className="mt-1 text-xs text-zinc-400">{opt.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/70">
        {[
          {
            key: 'show_descriptions',
            title: 'Show Card Descriptions',
            desc: 'Display short service descriptions under each title.',
          },
          {
            key: 'show_health_dots',
            title: 'Show Live Health Dots',
            desc: 'Render online/offline status indicators on monitored cards.',
          },
        ].map((item) => (
          <div
            key={item.key}
            className="flex items-center justify-between gap-4 p-6"
          >
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                {item.title}
              </h3>
              <p className="mt-1 text-xs text-zinc-400">{item.desc}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs[item.key]}
              onClick={() => onChange({ [item.key]: !prefs[item.key] })}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
                prefs[item.key]
                  ? 'border-emerald-500/60 bg-emerald-600'
                  : 'border-zinc-700 bg-zinc-800'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                  prefs[item.key] ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function UserPageWidgetsPanel({ prefs, onChange }) {
  return (
    <div className="space-y-6">
      {/* Clock */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">Clock</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Show current local time in the Portal and Services header.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.clock_enabled}
            onClick={() => onChange({ clock_enabled: !prefs.clock_enabled })}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
              prefs.clock_enabled
                ? 'border-emerald-500/60 bg-emerald-600'
                : 'border-zinc-700 bg-zinc-800'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                prefs.clock_enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="mt-4 flex gap-3">
          {['24h', '12h'].map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => onChange({ clock_format: fmt })}
              className={`cursor-pointer rounded-xl border px-4 py-2 font-mono text-xs font-medium transition ${
                prefs.clock_format === fmt
                  ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                  : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
              }`}
            >
              {fmt === '24h' ? '24-hour' : '12-hour'}
            </button>
          ))}
        </div>
      </div>

      {/* Weather */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">Weather</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Display local weather conditions when coordinates are configured in Admin -&gt; Auth &amp; System.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.weather_enabled}
            onClick={() =>
              onChange({ weather_enabled: !prefs.weather_enabled })
            }
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
              prefs.weather_enabled
                ? 'border-emerald-500/60 bg-emerald-600'
                : 'border-zinc-700 bg-zinc-800'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                prefs.weather_enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="mt-4 flex gap-3">
          {[
            { id: 'C', label: 'Celsius (°C)' },
            { id: 'F', label: 'Fahrenheit (°F)' },
          ].map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => onChange({ weather_unit: u.id })}
              className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-medium transition ${
                prefs.weather_unit === u.id
                  ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                  : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
              }`}
            >
              {u.label}
            </button>
          ))}
        </div>
      </div>

      {/* Search */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">Search Bar</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Filter Portal &amp; Services cards or press Enter to search the web.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.search_enabled}
            onClick={() => onChange({ search_enabled: !prefs.search_enabled })}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
              prefs.search_enabled
                ? 'border-emerald-500/60 bg-emerald-600'
                : 'border-zinc-700 bg-zinc-800'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                prefs.search_enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-zinc-300">
              Focus Behavior
            </label>
            <div className="mt-2 flex gap-2">
              {[
                { id: 'manual', label: 'Manual (/ key)' },
                { id: 'auto', label: 'Auto-focus on load' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ search_focus_mode: opt.id })}
                  className={`flex-1 cursor-pointer rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    prefs.search_focus_mode === opt.id
                      ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300">
              Bar Style
            </label>
            <div className="mt-2 flex gap-2">
              {[
                { id: 'bar', label: 'Elevated Box' },
                { id: 'minimal', label: 'Minimal Line' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ search_style: opt.id })}
                  className={`flex-1 cursor-pointer rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    prefs.search_style === opt.id
                      ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
