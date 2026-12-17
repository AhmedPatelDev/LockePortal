'use client';

import { useMemo, useState } from 'react';
import {
  Blocks,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileCode2,
  Lock,
  Route,
  Search,
} from 'lucide-react';
import {
  compileCaddyfilePreview,
  parseCaddyfile,
  parseManagedRouteSummary,
} from '@/lib/caddyParser';

function CopyTextButton({ text, label = 'Copy' }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={!text}
      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-900/90 px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-500 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-40"
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 text-emerald-400" />
          Copied
        </>
      ) : (
        <>
          <Copy className="h-3 w-3" />
          {label}
        </>
      )}
    </button>
  );
}

function renderDirectiveArg(arg, idx) {
  if (/^\{args(?:\[[^\]]*\]|\.[^}\s]+)?\}$/.test(arg)) {
    return (
      <span
        key={idx}
        className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[11px] text-amber-300"
      >
        {arg}
      </span>
    );
  }
  return (
    <span key={idx} className="text-zinc-300">
      {arg}
    </span>
  );
}

function DirectiveTree({ directives, depth = 0 }) {
  if (!directives || directives.length === 0) {
    return (
      <p className="text-xs italic text-zinc-500">Empty block (no directives)</p>
    );
  }

  return (
    <ul
      className={
        depth > 0
          ? 'mt-1.5 space-y-1 border-l border-zinc-800 pl-3.5'
          : 'space-y-1.5'
      }
    >
      {directives.map((dir, index) => {
        const isMatcher = dir.name.startsWith('@');
        const isImport = dir.name === 'import';
        const hasChildren = dir.hasBlock && dir.children?.length > 0;

        return (
          <li key={`${dir.lineStart}-${dir.name}-${index}`} className="font-mono text-xs">
            <div className="flex flex-wrap items-baseline gap-1.5 leading-relaxed">
              <span
                className={
                  isMatcher
                    ? 'rounded bg-violet-500/15 px-1.5 py-0.5 font-semibold text-violet-300'
                    : isImport
                      ? 'rounded bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-300'
                      : 'font-semibold text-sky-300'
                }
              >
                {dir.name || '{}'}
              </span>

              {dir.args.map((arg, argIdx) =>
                isImport && argIdx === 0 ? (
                  <span
                    key={argIdx}
                    className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-200"
                  >
                    ({arg})
                  </span>
                ) : (
                  renderDirectiveArg(arg, argIdx)
                )
              )}

              {dir.hasBlock && (
                <span className="text-zinc-500">
                  {hasChildren ? '{' : '{ }'}
                </span>
              )}
            </div>

            {hasChildren && (
              <>
                <DirectiveTree directives={dir.children} depth={depth + 1} />
                <div className="mt-0.5 font-mono text-xs text-zinc-500">{'}'}</div>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function CaddyInspectorSection({
  baseCaddyfile = '',
  activeRoutes = [],
  editorDirty = false,
  filePath = '',
}) {
  const [rawViewScopes, setRawViewScopes] = useState({});
  const [showRawRoot, setShowRawRoot] = useState(false);
  const [routeQuery, setRouteQuery] = useState('');
  const [expandedUsageScope, setExpandedUsageScope] = useState(null);

  const parsed = useMemo(
    () => parseCaddyfile(baseCaddyfile, activeRoutes),
    [baseCaddyfile, activeRoutes]
  );

  const compiledOutput = useMemo(
    () => compileCaddyfilePreview(baseCaddyfile, activeRoutes),
    [baseCaddyfile, activeRoutes]
  );

  const routeSummaries = useMemo(
    () =>
      (activeRoutes || []).map((route) => ({
        route,
        summary: parseManagedRouteSummary(route),
      })),
    [activeRoutes]
  );

  const filteredRoutes = useMemo(() => {
    const q = routeQuery.trim().toLowerCase();
    if (!q) return routeSummaries;
    return routeSummaries.filter(({ route, summary }) => {
      const haystack = [
        route.name,
        route.category,
        route.section,
        route.url,
        route.caddy_config,
        ...summary.addresses,
        ...summary.imports,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [routeSummaries, routeQuery]);

  const compiledStats = useMemo(() => {
    const lines = compiledOutput ? compiledOutput.split('\n').length : 0;
    const chars = compiledOutput ? compiledOutput.length : 0;
    return { lines, chars };
  }, [compiledOutput]);

  function toggleScopeRaw(name) {
    setRawViewScopes((prev) => ({
      ...prev,
      [name]: !prev[name],
    }));
  }

  return (
    <div className="space-y-6">
      {/* Live Structure Summary Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Root Block
          </p>
          <p className="mt-1 text-sm font-semibold text-zinc-100">
            {parsed.rootBlock
              ? `${parsed.rootBlock.directives.length} ${
                  parsed.rootBlock.directives.length === 1
                    ? 'directive'
                    : 'directives'
                }`
              : 'Not defined'}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Scopes
          </p>
          <p className="mt-1 text-sm font-semibold text-zinc-100">
            {parsed.scopes.length}{' '}
            {parsed.scopes.length === 1 ? 'snippet' : 'snippets'}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Managed Routes
          </p>
          <p className="mt-1 text-sm font-semibold text-zinc-100">
            {activeRoutes.length}{' '}
            {activeRoutes.length === 1 ? 'active route' : 'active routes'}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Compiled Output
          </p>
          <p className="mt-1 text-sm font-semibold text-zinc-100">
            {compiledStats.lines} lines
          </p>
        </div>
      </div>

      {/* Card: Root Block ({ }) */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <Braces className="h-4 w-4 text-sky-400" />
              <h3 className="text-base font-semibold text-zinc-100">
                Root Block <span className="font-mono text-zinc-400">{'{}'}</span>
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-400">
                <Lock className="h-2.5 w-2.5" />
                Read-only
              </span>
              {parsed.rootBlock && (
                <span className="rounded-full border border-zinc-800 bg-zinc-950 px-2 py-0.5 font-mono text-[11px] text-zinc-400">
                  L{parsed.rootBlock.lineStart}–L{parsed.rootBlock.lineEnd}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              Global Caddy options parsed from the top-level{' '}
              <code className="font-mono text-zinc-300">{'{ ... }'}</code> block
              in the Base Caddyfile.
            </p>
          </div>

          {parsed.rootBlock && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowRawRoot((v) => !v)}
                className="rounded-lg border border-zinc-700/80 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-500 hover:bg-zinc-800 hover:text-zinc-100"
              >
                {showRawRoot ? 'Structured View' : 'Raw Block'}
              </button>
              <CopyTextButton text={parsed.rootBlock.raw} />
            </div>
          )}
        </div>

        <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/90 p-4">
          {!parsed.rootBlock ? (
            <p className="text-xs text-zinc-500">
              No global options <code className="font-mono">{'{}'}</code> block
              found in the current Base Caddyfile.
            </p>
          ) : showRawRoot ? (
            <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-zinc-200">
              {parsed.rootBlock.raw}
            </pre>
          ) : (
            <DirectiveTree directives={parsed.rootBlock.directives} />
          )}
        </div>
      </div>

      {/* Card: Scopes ((name) { ... }) */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <Blocks className="h-4 w-4 text-emerald-400" />
              <h3 className="text-base font-semibold text-zinc-100">Scopes</h3>
              <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                {parsed.scopes.length}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-400">
                <Lock className="h-2.5 w-2.5" />
                Read-only
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              Reusable Caddyfile snippets such as{' '}
              <code className="font-mono text-zinc-300">(logging)</code>,{' '}
              <code className="font-mono text-zinc-300">(authelia)</code>,{' '}
              <code className="font-mono text-zinc-300">(proxy)</code>,{' '}
              <code className="font-mono text-zinc-300">(protected_proxy)</code>,
              and{' '}
              <code className="font-mono text-zinc-300">(tls_insecure)</code>{' '}
              parsed from the Base Caddyfile.
            </p>
          </div>
        </div>

        {parsed.scopes.length === 0 ? (
          <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/90 p-4 text-xs text-zinc-500">
            No reusable <code className="font-mono">(scope)</code> blocks found
            in the Base Caddyfile.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {parsed.scopes.map((scope) => {
              const isRaw = Boolean(rawViewScopes[scope.name]);
              const isUsageOpen = expandedUsageScope === scope.name;

              return (
                <div
                  key={`${scope.name}-${scope.lineStart}`}
                  className="flex flex-col rounded-xl border border-zinc-800 bg-zinc-950/90 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-sky-300">
                        ({scope.name})
                      </span>
                      <span className="rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
                        L{scope.lineStart}–L{scope.lineEnd}
                      </span>
                      {scope.argsUsed.map((arg) => (
                        <span
                          key={arg}
                          className="rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-300"
                        >
                          {arg}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleScopeRaw(scope.name)}
                        className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100"
                      >
                        {isRaw ? 'Tree' : 'Raw'}
                      </button>
                      <CopyTextButton text={scope.raw} label="Copy" />
                    </div>
                  </div>

                  {/* Scope dependencies & references */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                    {scope.imports.length > 0 && (
                      <span className="text-zinc-500">
                        Imports:{' '}
                        {scope.imports.map((imp, i) => (
                          <span key={imp}>
                            {i > 0 && ', '}
                            <code className="font-mono text-emerald-300">
                              ({imp})
                            </code>
                          </span>
                        ))}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedUsageScope(isUsageOpen ? null : scope.name)
                      }
                      disabled={scope.usedByCount === 0}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition ${
                        scope.usedByCount > 0
                          ? 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500'
                          : 'border-zinc-800/80 bg-zinc-900/40 text-zinc-500'
                      }`}
                    >
                      {scope.usedByCount > 0 &&
                        (isUsageOpen ? (
                          <ChevronDown className="h-3 w-3" />
                        ) : (
                          <ChevronRight className="h-3 w-3" />
                        ))}
                      {scope.usedByCount === 0
                        ? 'Unused'
                        : `Used by ${scope.usedByCount}`}
                    </button>
                  </div>

                  {isUsageOpen && scope.usedByCount > 0 && (
                    <div className="mt-2 rounded-lg border border-zinc-800/80 bg-zinc-900/60 px-3 py-2 text-[11px] text-zinc-400">
                      {scope.usedByScopes.length > 0 && (
                        <div>
                          <span className="text-zinc-500">Scopes: </span>
                          {scope.usedByScopes.map((s) => `(${s})`).join(', ')}
                        </div>
                      )}
                      {scope.usedBySites.length > 0 && (
                        <div>
                          <span className="text-zinc-500">Base sites: </span>
                          {scope.usedBySites.join(', ')}
                        </div>
                      )}
                      {scope.usedByRoutes.length > 0 && (
                        <div>
                          <span className="text-zinc-500">
                            Managed routes:{' '}
                          </span>
                          {scope.usedByRoutes
                            .map((r) => r.name || r.addresses[0])
                            .join(', ')}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-3 flex-1 overflow-x-auto rounded-lg border border-zinc-800/70 bg-zinc-950 p-3">
                    {isRaw ? (
                      <pre className="font-mono text-[11px] leading-relaxed text-zinc-200">
                        {scope.raw}
                      </pre>
                    ) : (
                      <DirectiveTree directives={scope.directives} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Optional: Base Site Blocks if defined directly in Base Caddyfile */}
      {parsed.siteBlocks.length > 0 && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
          <div className="flex items-center gap-2.5">
            <FileCode2 className="h-4 w-4 text-amber-400" />
            <h3 className="text-base font-semibold text-zinc-100">
              Base Caddyfile Site Blocks
            </h3>
            <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
              {parsed.siteBlocks.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Static site blocks defined directly in the Base Caddyfile outside
            Apps &amp; Services.
          </p>

          <div className="mt-4 space-y-3">
            {parsed.siteBlocks.map((site, idx) => (
              <div
                key={`${site.header}-${idx}`}
                className="rounded-xl border border-zinc-800 bg-zinc-950/90 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-zinc-100">
                      {site.addresses.join(', ') || site.header}
                    </span>
                    <span className="rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
                      L{site.lineStart}–L{site.lineEnd}
                    </span>
                  </div>
                  <CopyTextButton text={site.raw} />
                </div>
                <pre className="mt-3 overflow-x-auto rounded-lg border border-zinc-800/70 bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                  {site.raw}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Card: Managed Routes (Read-Only) */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <Route className="h-4 w-4 text-violet-400" />
              <h3 className="text-base font-semibold text-zinc-100">
                Managed Routes
              </h3>
              <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                {activeRoutes.length}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-400">
                <Lock className="h-2.5 w-2.5" />
                Read-only
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              Active Caddy routes automatically sourced from enabled items in{' '}
              <span className="font-medium text-zinc-300">
                Apps &amp; Services
              </span>
              . Edit individual route blocks there.
            </p>
          </div>

          {activeRoutes.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={routeQuery}
                onChange={(e) => setRouteQuery(e.target.value)}
                placeholder="Filter routes, hosts, scopes..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-zinc-600 focus:outline-none"
              />
            </div>
          )}
        </div>

        {activeRoutes.length === 0 ? (
          <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/90 p-4 text-xs text-zinc-500">
            No active managed routes. Enable Caddy Routing and configure a route
            block on any enabled item under Apps &amp; Services.
          </div>
        ) : filteredRoutes.length === 0 ? (
          <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/90 p-4 text-xs text-zinc-500">
            No managed routes match &ldquo;{routeQuery}&rdquo;.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {filteredRoutes.map(({ route, summary }) => (
              <div
                key={route.id}
                className="rounded-xl border border-zinc-800 bg-zinc-950/90 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-zinc-100">
                        {route.name}
                      </span>
                      <span className="rounded-full border border-zinc-700/80 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-400">
                        {route.section === 'service' ? 'Service' : 'App'}
                      </span>
                      {route.category && (
                        <span className="rounded-full border border-zinc-800 bg-zinc-900/70 px-2 py-0.5 text-[10px] text-zinc-400">
                          {route.category}
                        </span>
                      )}
                      {summary.imports.map((imp) => (
                        <span
                          key={imp}
                          className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300"
                        >
                          import ({imp})
                        </span>
                      ))}
                    </div>

                    {summary.addresses.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs text-sky-300">
                        {summary.addresses.map((addr) => (
                          <span key={addr}>{addr}</span>
                        ))}
                      </div>
                    )}
                  </div>

                  <CopyTextButton text={route.caddy_config} />
                </div>

                <pre
                  aria-readonly="true"
                  className="mt-3 select-all overflow-x-auto rounded-lg border border-zinc-800/70 bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-300"
                >
                  {route.caddy_config.trim()}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Card: Compiled Caddyfile (Read-Only) */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <FileCode2 className="h-4 w-4 text-zinc-300" />
              <h3 className="text-base font-semibold text-zinc-100">
                Compiled Caddyfile
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-400">
                <Lock className="h-2.5 w-2.5" />
                Read-only
              </span>
              {editorDirty && (
                <span className="rounded-full border border-amber-500/40 bg-amber-950/50 px-2 py-0.5 text-[11px] text-amber-300">
                  Live preview (unsaved editor edits)
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              Full output compiled from your Base Caddyfile and{' '}
              {activeRoutes.length} managed{' '}
              {activeRoutes.length === 1 ? 'route' : 'routes'}
              {filePath ? (
                <>
                  {' '}
                  for{' '}
                  <code className="font-mono text-zinc-300">{filePath}</code>
                </>
              ) : null}
              .
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-zinc-500">
              {compiledStats.lines} lines · {compiledStats.chars} chars
            </span>
            <CopyTextButton text={compiledOutput} label="Copy Compiled" />
          </div>
        </div>

        <pre
          aria-readonly="true"
          className="mt-4 max-h-[34rem] overflow-auto rounded-xl border border-zinc-800 bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-200"
        >
          {compiledOutput || '# Empty Caddyfile'}
        </pre>
      </div>
    </div>
  );
}
