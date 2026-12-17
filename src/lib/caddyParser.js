export const MANAGED_ROUTES_MARKER =
  '# --- MANAGED ROUTES (DO NOT EDIT BELOW THIS LINE) ---';

export const LEGACY_MARKERS = [
  '# --- AUTOPORTAL MANAGED ROUTES ---',
  '# --- LOCKEPORTAL MANAGED ROUTES ---',
];

/**
 * Strip the managed routes section (and any legacy markers) from raw Caddyfile text.
 */
export function stripManagedRoutesText(raw = '') {
  if (!raw || typeof raw !== 'string') return '';
  let cutIndex = raw.indexOf(MANAGED_ROUTES_MARKER);
  for (const legacy of LEGACY_MARKERS) {
    const idx = raw.indexOf(legacy);
    if (idx !== -1 && (cutIndex === -1 || idx < cutIndex)) {
      cutIndex = idx;
    }
  }
  const base = cutIndex === -1 ? raw : raw.slice(0, cutIndex);
  return base.replace(/\s+$/, '');
}

/**
 * Split a Caddyfile directive line into tokens, respecting quotes and backticks.
 */
export function tokenizeDirectiveLine(line = '') {
  const tokens = [];
  let current = '';
  let quote = null;
  let escaped = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];

    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }

    if (quote === '"') {
      if (ch === '\\') {
        escaped = true;
        current += ch;
      } else if (ch === '"') {
        quote = null;
        current += ch;
      } else {
        current += ch;
      }
      continue;
    }

    if (quote === '`') {
      current += ch;
      if (ch === '`') {
        quote = null;
      }
      continue;
    }

    if (ch === '#') {
      break;
    }

    if (ch === '"' || ch === '`') {
      quote = ch;
      current += ch;
      continue;
    }

    if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current);
        current = '';
      }
      continue;
    }

    current += ch;
  }

  if (current) {
    tokens.push(current);
  }

  return tokens;
}

/**
 * Strip inline comments outside quotes and backticks from a single line.
 */
function stripInlineComment(line = '') {
  let quote = null;
  let escaped = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (quote === '"') {
      if (ch === '\\') escaped = true;
      else if (ch === '"') quote = null;
      continue;
    }
    if (quote === '`') {
      if (ch === '`') quote = null;
      continue;
    }
    if (ch === '"' || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '#') {
      return line.slice(0, i);
    }
  }
  return line;
}

/**
 * Scan lines of Caddyfile text into top-level statements/blocks, preserving line numbers
 * and tracking brace depth accurately across strings, backticks, comments, and `{args[...]}` placeholders.
 */
function scanBlocks(text = '', startLineOffset = 1) {
  const statements = [];
  const lines = text.replace(/\r\n/g, '\n').split('\n');

  let depth = 0;
  let headerLines = [];
  let bodyLines = [];
  let rawLines = [];
  let stmtStartLine = null;
  let pendingBlockStart = false;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineNum = startLineOffset + idx;
    const rawLine = lines[idx];
    const codeOnly = stripInlineComment(rawLine);
    const trimmedCode = codeOnly.trim();

    if (depth === 0 && !pendingBlockStart) {
      if (!trimmedCode) {
        continue;
      }

      stmtStartLine = lineNum;
      rawLines = [rawLine];

      // Inspect brace balance on this opening line
      const { openIdx, netDepth, closedSameLine } = inspectLineBraces(rawLine, 0);

      if (openIdx !== -1 && netDepth > 0) {
        headerLines = [rawLine.slice(0, openIdx)];
        bodyLines = [];
        const afterOpen = rawLine.slice(openIdx + 1);
        if (afterOpen.trim()) {
          bodyLines.push(afterOpen);
        }
        depth = netDepth;
      } else if (openIdx !== -1 && closedSameLine) {
        // Inline single-line block, e.g. `header { X-Test 1 }`
        const closeIdx = findMatchingCloseOnLine(rawLine, openIdx);
        const headerPart = rawLine.slice(0, openIdx).trim();
        const bodyPart =
          closeIdx !== -1 ? rawLine.slice(openIdx + 1, closeIdx).trim() : '';
        statements.push({
          hasBlock: true,
          header: headerPart,
          body: bodyPart,
          raw: rawLine.trim(),
          lineStart: stmtStartLine,
          lineEnd: lineNum,
        });
        stmtStartLine = null;
        rawLines = [];
      } else {
        // Check if next non-empty line might start with `{`? Standard Caddyfile puts `{` on header line,
        // or `{` alone for root block. Single-line directive ends here.
        statements.push({
          hasBlock: false,
          header: stripInlineComment(rawLine).trim(),
          body: '',
          raw: rawLine.trim(),
          lineStart: stmtStartLine,
          lineEnd: lineNum,
        });
        stmtStartLine = null;
        rawLines = [];
      }
      continue;
    }

    // Inside a block (depth > 0)
    rawLines.push(rawLine);
    const prevDepth = depth;
    const { netDepth, closeToZeroIdx } = inspectLineBraces(rawLine, prevDepth);
    depth = netDepth;

    if (depth <= 0) {
      depth = 0;
      const beforeClose =
        closeToZeroIdx !== -1 ? rawLine.slice(0, closeToZeroIdx) : '';
      if (beforeClose.trim()) {
        bodyLines.push(beforeClose);
      }

      const header = stripInlineComment(headerLines.join(' ')).trim();
      const body = dedentBlock(bodyLines.join('\n'));
      statements.push({
        hasBlock: true,
        header,
        body,
        raw: rawLines.join('\n').trim(),
        lineStart: stmtStartLine,
        lineEnd: lineNum,
      });

      stmtStartLine = null;
      headerLines = [];
      bodyLines = [];
      rawLines = [];
    } else {
      bodyLines.push(rawLine);
    }
  }

  // Handle unclosed block gracefully
  if (depth > 0 && rawLines.length > 0) {
    statements.push({
      hasBlock: true,
      header: stripInlineComment(headerLines.join(' ')).trim(),
      body: dedentBlock(bodyLines.join('\n')),
      raw: rawLines.join('\n').trim(),
      lineStart: stmtStartLine || startLineOffset,
      lineEnd: startLineOffset + lines.length - 1,
      unclosed: true,
    });
  }

  return statements;
}

/**
 * Inspect braces in a line starting at initialDepth, ignoring quotes, backticks,
 * escapes, and comments. Returns the first top-level block `{` index (if initialDepth === 0),
 * resulting netDepth, whether a `{...}` opened and closed on the same line,
 * and the index where depth dropped back to 0.
 */
function inspectLineBraces(line = '', initialDepth = 0) {
  let depth = initialDepth;
  let quote = null;
  let escaped = false;
  let firstOpenAtZero = -1;
  let closeToZeroIdx = -1;
  let sawTopLevelBlockOpen = false;
  let closedSameLine = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (quote === '"') {
      if (ch === '\\') escaped = true;
      else if (ch === '"') quote = null;
      continue;
    }

    if (quote === '`') {
      if (ch === '`') quote = null;
      continue;
    }

    if (ch === '#') {
      break;
    }

    if (ch === '"' || ch === '`') {
      quote = ch;
      continue;
    }

    if (ch === '\\') {
      escaped = true;
      continue;
    }

    if (ch === '{') {
      // Distinguish block opener `{` from inline placeholder `{args[0]}`:
      // At depth === 0, `{` at line start (no preceding token) is global options block,
      // or `{` preceded by whitespace (and followed by whitespace/comment/EOL) is block opener.
      // Inline placeholders like `{args[0]}` or `{$FOO}` still increment+decrement cleanly on the same line.
      if (depth === 0 && firstOpenAtZero === -1 && isBlockOpenBrace(line, i)) {
        firstOpenAtZero = i;
        sawTopLevelBlockOpen = true;
      }
      depth += 1;
    } else if (ch === '}') {
      if (depth > 0) {
        depth -= 1;
        if (depth === 0) {
          if (initialDepth === 0 && sawTopLevelBlockOpen) {
            closedSameLine = true;
          }
          if (closeToZeroIdx === -1) {
            closeToZeroIdx = i;
          }
        }
      }
    }
  }

  return {
    openIdx: firstOpenAtZero,
    netDepth: depth,
    closedSameLine,
    closeToZeroIdx,
  };
}

/**
 * Determine whether `{` at index `idx` on a line is a block opener rather than an inline placeholder.
 */
function isBlockOpenBrace(line, idx) {
  const before = idx === 0 ? ' ' : line[idx - 1];
  const after = idx + 1 >= line.length ? ' ' : line[idx + 1];
  // Global options block: `{` preceded only by whitespace
  if (!line.slice(0, idx).trim()) {
    return /\s|#|$/.test(after);
  }
  // Site / scope / directive block: preceded by whitespace, followed by whitespace or comment or EOL
  return /\s/.test(before) && /\s|#/.test(after);
}

function findMatchingCloseOnLine(line, openIdx) {
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let i = openIdx; i < line.length; i += 1) {
    const ch = line[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (quote === '"') {
      if (ch === '\\') escaped = true;
      else if (ch === '"') quote = null;
      continue;
    }
    if (quote === '`') {
      if (ch === '`') quote = null;
      continue;
    }
    if (ch === '#') break;
    if (ch === '"' || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Remove common leading indentation from a block's inner lines.
 */
function dedentBlock(body = '') {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  while (lines.length > 0 && !lines[0].trim()) lines.shift();
  while (lines.length > 0 && !lines[lines.length - 1].trim()) lines.pop();
  if (lines.length === 0) return '';

  let minIndent = Infinity;
  for (const l of lines) {
    if (!l.trim()) continue;
    const match = l.match(/^(\s*)/);
    if (match) {
      minIndent = Math.min(minIndent, match[1].length);
    }
  }
  if (!Number.isFinite(minIndent) || minIndent === 0) {
    return lines.join('\n');
  }
  return lines.map((l) => (l.trim() ? l.slice(minIndent) : '')).join('\n');
}

/**
 * Recursively parse directives inside a block body.
 */
export function parseDirectives(body = '', startLineOffset = 1) {
  if (!body || !body.trim()) return [];
  const statements = scanBlocks(body, startLineOffset);

  return statements.map((stmt) => {
    const tokens = tokenizeDirectiveLine(stmt.header);
    const name = tokens[0] || '';
    const args = tokens.slice(1);
    const children = stmt.hasBlock
      ? parseDirectives(stmt.body, stmt.lineStart + 1)
      : [];

    return {
      name,
      args,
      hasBlock: stmt.hasBlock,
      raw: stmt.raw,
      body: stmt.body,
      children,
      lineStart: stmt.lineStart,
      lineEnd: stmt.lineEnd,
    };
  });
}

/**
 * Recursively collect `import <scopeName>` references and `{args...}` placeholders inside directives.
 */
function collectMetadataFromDirectives(directives = []) {
  const imports = [];
  const argsUsed = [];

  function visit(list) {
    for (const dir of list) {
      if (dir.name === 'import' && dir.args.length > 0) {
        const target = dir.args[0];
        if (target && !imports.includes(target)) {
          imports.push(target);
        }
      }
      const matches = (dir.raw || '').match(/\{args(?:\[[^\]]*\]|\.[^}\s]+)?\}/g);
      if (matches) {
        for (const m of matches) {
          if (!argsUsed.includes(m)) {
            argsUsed.push(m);
          }
        }
      }
      if (dir.children && dir.children.length > 0) {
        visit(dir.children);
      }
    }
  }

  visit(directives);
  return { imports, argsUsed };
}

/**
 * Split top-level site block header into normalized host/address tokens.
 */
function parseSiteAddresses(header = '') {
  return tokenizeDirectiveLine(header)
    .map((t) => t.replace(/,+$/, ''))
    .filter(Boolean);
}

/**
 * Parse a single managed route snippet (`route.caddy_config`) into addresses, imports, and directives.
 */
export function parseManagedRouteSummary(route = {}) {
  const config = typeof route === 'string' ? route : route?.caddy_config || '';
  const statements = scanBlocks(config, 1);
  const blocks = [];
  const addresses = [];
  const imports = [];

  for (const stmt of statements) {
    if (!stmt.hasBlock) continue;
    const directives = parseDirectives(stmt.body, stmt.lineStart + 1);
    const meta = collectMetadataFromDirectives(directives);
    const blockAddresses = parseSiteAddresses(stmt.header);
    for (const addr of blockAddresses) {
      if (!addresses.includes(addr)) addresses.push(addr);
    }
    for (const imp of meta.imports) {
      if (!imports.includes(imp)) imports.push(imp);
    }
    blocks.push({
      header: stmt.header,
      addresses: blockAddresses,
      directives,
      imports: meta.imports,
      body: stmt.body,
      raw: stmt.raw,
    });
  }

  return {
    addresses,
    imports,
    blocks,
  };
}

/**
 * Normalize raw DB app/service rows into the read-only managed route payload shape.
 */
export function formatActiveRoutes(activeApps = []) {
  return (activeApps || []).map((a) => ({
    id: a.id,
    name: a.name,
    section: a.section,
    category: a.category,
    url: a.url,
    caddy_config: a.caddy_config,
  }));
}

/**
 * Client-safe compilation of Base Caddyfile + active managed routes.
 * Mirrors server `compileCaddyfile` output format.
 */
export function compileCaddyfilePreview(baseCaddyfile = '', activeRoutes = []) {
  const base = stripManagedRoutesText(baseCaddyfile);
  const blocks = (activeRoutes || [])
    .map((r) => (r?.caddy_config || '').trim())
    .filter(Boolean);

  if (blocks.length === 0) {
    return base ? `${base}\n` : '';
  }

  const managedSection = `${MANAGED_ROUTES_MARKER}\n\n${blocks.join('\n\n')}`;
  if (!base) {
    return `${managedSection}\n`;
  }
  return `${base}\n\n${managedSection}\n`;
}

/**
 * Parse a Caddyfile (stripping any managed-routes footer) into:
 * - `rootBlock`: global `{ ... }` block or `null`
 * - `scopes`: reusable `(name) { ... }` snippets with directives, placeholders, imports, and usage counts
 * - `siteBlocks`: any non-scope site blocks present in the base Caddyfile itself
 */
export function parseCaddyfile(rawBase = '', managedRoutes = []) {
  const cleanBase = stripManagedRoutesText(rawBase);
  if (!cleanBase.trim()) {
    return {
      rootBlock: null,
      scopes: [],
      siteBlocks: [],
    };
  }

  const statements = scanBlocks(cleanBase, 1);
  let rootBlock = null;
  const scopes = [];
  const siteBlocks = [];

  for (const stmt of statements) {
    if (!stmt.hasBlock) {
      continue;
    }

    // 1. Global options block `{ ... }` (empty header before `{`)
    if (stmt.header === '' && rootBlock === null) {
      const directives = parseDirectives(stmt.body, stmt.lineStart + 1);
      rootBlock = {
        raw: stmt.raw,
        body: stmt.body,
        directives,
        lineStart: stmt.lineStart,
        lineEnd: stmt.lineEnd,
      };
      continue;
    }

    // 2. Reusable snippet / scope `(name) { ... }`
    const scopeMatch = stmt.header.match(/^\(\s*([^)\s]+)\s*\)$/);
    if (scopeMatch) {
      const scopeName = scopeMatch[1];
      const directives = parseDirectives(stmt.body, stmt.lineStart + 1);
      const { imports, argsUsed } = collectMetadataFromDirectives(directives);
      scopes.push({
        name: scopeName,
        raw: stmt.raw,
        body: stmt.body,
        directives,
        imports,
        argsUsed,
        lineStart: stmt.lineStart,
        lineEnd: stmt.lineEnd,
        usedByScopes: [],
        usedBySites: [],
        usedByRoutes: [],
        usedByCount: 0,
      });
      continue;
    }

    // 3. Site block defined directly in base Caddyfile
    const addresses = parseSiteAddresses(stmt.header);
    const directives = parseDirectives(stmt.body, stmt.lineStart + 1);
    const { imports } = collectMetadataFromDirectives(directives);
    siteBlocks.push({
      header: stmt.header,
      addresses,
      raw: stmt.raw,
      body: stmt.body,
      directives,
      imports,
      lineStart: stmt.lineStart,
      lineEnd: stmt.lineEnd,
    });
  }

  // Cross-reference scope usage across scopes, base site blocks, and managed routes
  const scopeMap = new Map(scopes.map((s) => [s.name, s]));

  for (const scope of scopes) {
    for (const imp of scope.imports) {
      const target = scopeMap.get(imp);
      if (target && !target.usedByScopes.includes(scope.name)) {
        target.usedByScopes.push(scope.name);
      }
    }
  }

  for (const site of siteBlocks) {
    const label = site.addresses.join(', ') || site.header;
    for (const imp of site.imports) {
      const target = scopeMap.get(imp);
      if (target && !target.usedBySites.includes(label)) {
        target.usedBySites.push(label);
      }
    }
  }

  for (const route of managedRoutes || []) {
    const summary = parseManagedRouteSummary(route);
    const routeRef = {
      id: route.id,
      name: route.name || summary.addresses[0] || `Route #${route.id}`,
      addresses: summary.addresses,
    };
    for (const imp of summary.imports) {
      const target = scopeMap.get(imp);
      if (target && !target.usedByRoutes.some((r) => r.id === routeRef.id)) {
        target.usedByRoutes.push(routeRef);
      }
    }
  }

  for (const scope of scopes) {
    scope.usedByCount =
      scope.usedByScopes.length +
      scope.usedBySites.length +
      scope.usedByRoutes.length;
  }

  return {
    rootBlock,
    scopes,
    siteBlocks,
  };
}
