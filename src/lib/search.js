export const SEARCH_ENGINE_OPTIONS = [
  { id: 'default', label: 'Server Default' },
  {
    id: 'duckduckgo',
    label: 'DuckDuckGo',
    url: 'https://duckduckgo.com/',
    param: 'q',
    icon: 'si:duckduckgo',
  },
  {
    id: 'google',
    label: 'Google',
    url: 'https://www.google.com/search',
    param: 'q',
    icon: 'si:google',
  },
  {
    id: 'brave',
    label: 'Brave Search',
    url: 'https://search.brave.com/search',
    param: 'q',
    icon: 'si:brave',
  },
  {
    id: 'kagi',
    label: 'Kagi',
    url: 'https://kagi.com/search',
    param: 'q',
    icon: 'si:kagi',
  },
  { id: 'custom', label: 'Custom / SearXNG' },
];

const PRESETS = Object.fromEntries(
  SEARCH_ENGINE_OPTIONS.filter((o) => o.url).map((o) => [o.id, o])
);

function faviconFallback(rawUrl) {
  try {
    const host = new URL(rawUrl).hostname.replace(/^www\./, '');
    return host ? `/api/favicon?host=${encodeURIComponent(host)}` : '';
  } catch {
    return '';
  }
}

export function resolveSearchEngine(preferences = {}, systemSettings = {}) {
  const fallbackUrl = (systemSettings?.search_engine_url || '').trim();
  const fallback = {
    id: 'default',
    label: (systemSettings?.search_label || '').trim() || 'Web',
    url: fallbackUrl,
    param: (systemSettings?.search_query_param || '').trim() || 'q',
    icon:
      (systemSettings?.search_icon || '').trim() ||
      faviconFallback(fallbackUrl) ||
      'si:duckduckgo',
  };

  const selected = preferences?.search_engine || 'default';
  if (selected === 'custom') {
    const customUrl = (preferences?.search_engine_url || '').trim();
    if (!customUrl) return fallback;
    let hostLabel = 'Custom';
    try {
      hostLabel = new URL(customUrl).hostname.replace(/^www\./, '');
    } catch {}
    return {
      id: 'custom',
      label: hostLabel,
      url: customUrl,
      param: (preferences?.search_engine_param || '').trim() || 'q',
      icon: faviconFallback(customUrl),
    };
  }

  if (PRESETS[selected]) {
    return PRESETS[selected];
  }

  return fallback;
}

export function buildSearchUrl(engine, query) {
  const raw = (engine?.url || '').trim();
  if (!raw) return null;
  const param = (engine?.param || 'q').trim() || 'q';
  try {
    const u = new URL(raw);
    u.searchParams.set(param, query);
    return u.toString();
  } catch {
    return `${raw}${raw.includes('?') ? '&' : '?'}${encodeURIComponent(param)}=${encodeURIComponent(query)}`;
  }
}
