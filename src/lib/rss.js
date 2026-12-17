import {
  getRssLastUpdatedByUser,
  getUserPreferences,
  listAllEnabledRssFeeds,
  listRssArticlesByUser,
  listRssCategoriesByUser,
  listRssFeedsByUser,
  listSavedRssArticlesByUser,
  pruneExpiredRssArticles,
  updateRssFeedFetchStatus,
  upsertRssArticles,
} from '@/lib/db';

export const RSS_POLL_INTERVAL_MS = 20 * 60 * 1000; // 20 minutes
const FETCH_TIMEOUT_MS = 12_000;
const MAX_FEED_BYTES = 4 * 1024 * 1024; // 4 MB
const MIN_MANUAL_REFRESH_GAP_MS = 60_000;
const MAX_SUMMARY_LENGTH = 240;

const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'mkt_tok',
  'ref',
  'ref_src',
]);

function getStore() {
  if (!globalThis.__lockeportalRss) {
    globalThis.__lockeportalRss = {
      inFlight: new Map(),
      timer: null,
      pollPromise: null,
      lastPolledAt: null,
    };
  }
  return globalThis.__lockeportalRss;
}

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
};

export function decodeXmlEntities(str) {
  if (typeof str !== 'string' || !str) return '';
  return str.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (full, entity) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : full;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : full;
    }
    const mapped = NAMED_ENTITIES[entity.toLowerCase()];
    return mapped !== undefined ? mapped : full;
  });
}

function unwrapCdata(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

export function stripHtml(str, maxLength = MAX_SUMMARY_LENGTH) {
  if (typeof str !== 'string' || !str) return '';
  let text = decodeXmlEntities(unwrapCdata(str));
  text = text
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  text = decodeXmlEntities(text).replace(/\s+/g, ' ').trim();
  if (maxLength > 0 && text.length > maxLength) {
    return `${text.slice(0, maxLength - 1).trimEnd()}…`;
  }
  return text;
}

function safeHttpUrl(rawUrl, baseUrl = '') {
  if (typeof rawUrl !== 'string') return '';
  const cleaned = decodeXmlEntities(rawUrl).trim();
  if (!cleaned || /^data:/i.test(cleaned) || /^javascript:/i.test(cleaned)) {
    return '';
  }
  try {
    const parsed = baseUrl ? new URL(cleaned, baseUrl) : new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.href;
  } catch {
    return '';
  }
}

export function buildArticleDedupeKey({ url = '', guid = '', title = '' } = {}) {
  const safeUrl = safeHttpUrl(url);
  if (safeUrl) {
    try {
      const parsed = new URL(safeUrl);
      parsed.hash = '';
      for (const key of [...parsed.searchParams.keys()]) {
        const lower = key.toLowerCase();
        if (lower.startsWith('utm_') || TRACKING_PARAMS.has(lower)) {
          parsed.searchParams.delete(key);
        }
      }
      parsed.searchParams.sort();
      const pathname =
        parsed.pathname.length > 1
          ? parsed.pathname.replace(/\/+$/, '')
          : parsed.pathname;
      return `${parsed.protocol}//${parsed.hostname.toLowerCase()}${parsed.port ? `:${parsed.port}` : ''}${pathname}${parsed.search}`;
    } catch {
      return safeUrl;
    }
  }
  const cleanGuid = String(guid || '').trim();
  if (cleanGuid) return `guid:${cleanGuid}`;
  const cleanTitle = String(title || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return cleanTitle ? `title:${cleanTitle}` : '';
}

function parseAttributes(attrString) {
  const attrs = {};
  if (!attrString) return attrs;
  const re = /([a-zA-Z0-9:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  let match;
  while ((match = re.exec(attrString)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeXmlEntities(val).trim();
  }
  return attrs;
}

function extractTagBlocks(xml, tagNames) {
  const blocks = [];
  for (const tag of tagNames) {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'gi');
    let match;
    while ((match = re.exec(xml)) !== null) {
      blocks.push(match[0]);
    }
    if (blocks.length > 0) break;
  }
  return blocks;
}

function extractFirstTagText(xml, tagNames) {
  for (const tag of tagNames) {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
    const match = xml.match(re);
    if (match) {
      const inner = unwrapCdata(match[1]).trim();
      if (inner) return inner;
    }
  }
  return '';
}

function extractAllTags(xml, tagName) {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<${escaped}(\\s[^>]*)?(?:\\/>|>([\\s\\S]*?)<\\/${escaped}>)`, 'gi');
  const items = [];
  let match;
  while ((match = re.exec(xml)) !== null) {
    items.push({
      attrs: parseAttributes(match[1] || ''),
      inner: unwrapCdata(match[2] || '').trim(),
    });
  }
  return items;
}

function isLikelyTrackingPixel(attrs, url) {
  const width = Number(attrs.width);
  const height = Number(attrs.height);
  if ((Number.isFinite(width) && width <= 2) || (Number.isFinite(height) && height <= 2)) {
    return true;
  }
  if (/(\/pixel|1x1|spacer\.gif|beacon|analytics)/i.test(url)) {
    return true;
  }
  return false;
}

export function extractImageUrl(itemXml, htmlContent = '', baseUrl = '') {
  // 1. <media:content>
  for (const tag of extractAllTags(itemXml, 'media:content')) {
    const url = safeHttpUrl(tag.attrs.url, baseUrl);
    if (!url) continue;
    const type = (tag.attrs.type || '').toLowerCase();
    const medium = (tag.attrs.medium || '').toLowerCase();
    if (
      medium === 'image' ||
      type.startsWith('image/') ||
      /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(url)
    ) {
      if (!isLikelyTrackingPixel(tag.attrs, url)) return url;
    }
  }

  // 2. <media:thumbnail>
  for (const tag of extractAllTags(itemXml, 'media:thumbnail')) {
    const url = safeHttpUrl(tag.attrs.url, baseUrl);
    if (url && !isLikelyTrackingPixel(tag.attrs, url)) return url;
  }

  // 3. <enclosure type="image/...">
  for (const tag of extractAllTags(itemXml, 'enclosure')) {
    const url = safeHttpUrl(tag.attrs.url, baseUrl);
    if (!url) continue;
    const type = (tag.attrs.type || '').toLowerCase();
    if (type.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(url)) {
      return url;
    }
  }

  // 4. <itunes:image href="...">
  for (const tag of extractAllTags(itemXml, 'itunes:image')) {
    const url = safeHttpUrl(tag.attrs.href, baseUrl);
    if (url) return url;
  }

  // 5. First <img src="..."> inside content/summary HTML
  const decodedHtml = decodeXmlEntities(unwrapCdata(htmlContent));
  const imgRe = /<img\s+([^>]*?)>/gi;
  let match;
  while ((match = imgRe.exec(decodedHtml)) !== null) {
    const attrs = parseAttributes(match[1]);
    const url = safeHttpUrl(attrs.src || attrs['data-src'], baseUrl);
    if (url && !isLikelyTrackingPixel(attrs, url)) {
      return url;
    }
  }

  return '';
}

function normalizePublishedDate(rawDate, fallbackIso) {
  const cleaned = decodeXmlEntities(unwrapCdata(String(rawDate || ''))).trim();
  if (!cleaned) return fallbackIso;
  const parsed = Date.parse(cleaned);
  if (!Number.isFinite(parsed)) return fallbackIso;
  const now = Date.now();
  const clamped = parsed > now + 5 * 60_000 ? now : parsed;
  return new Date(clamped).toISOString();
}

function pickAtomLink(xml, baseUrl) {
  const links = extractAllTags(xml, 'link');
  let fallback = '';
  for (const link of links) {
    const rel = (link.attrs.rel || 'alternate').toLowerCase();
    const href = safeHttpUrl(link.attrs.href || link.inner, baseUrl);
    if (!href) continue;
    if (rel === 'alternate') return href;
    if (!fallback && rel !== 'self' && rel !== 'enclosure') {
      fallback = href;
    }
  }
  return fallback;
}

function buildFaviconFallback(targetUrl) {
  try {
    const host = new URL(targetUrl).hostname.replace(/^www\./, '');
    return host ? `/api/favicon?host=${encodeURIComponent(host)}` : '';
  } catch {
    return '';
  }
}

export function parseFeedXml(xmlText, feedUrl) {
  if (typeof xmlText !== 'string' || !xmlText.trim()) {
    throw new Error('Feed returned an empty response.');
  }

  const xml = xmlText.replace(/^\uFEFF/, '').trim();
  const isAtom = /<feed(?:\s|>)/i.test(xml);
  const isRss = /<rss(?:\s|>)/i.test(xml) || /<rdf:RDF(?:\s|>)/i.test(xml) || /<channel(?:\s|>)/i.test(xml);

  if (!isAtom && !isRss) {
    throw new Error('URL does not appear to be a valid RSS or Atom feed.');
  }

  const nowIso = new Date().toISOString();

  if (isAtom && !/<rss(?:\s|>)/i.test(xml)) {
    const headerXml = xml.split(/<entry(?:\s|>)/i)[0] || xml;
    const feedTitle =
      stripHtml(extractFirstTagText(headerXml, ['title']), 120) ||
      new URL(feedUrl).hostname;
    const siteUrl = pickAtomLink(headerXml, feedUrl) || feedUrl;
    const rawIcon =
      extractFirstTagText(headerXml, ['icon', 'logo']) || '';
    const faviconUrl =
      safeHttpUrl(rawIcon, siteUrl) || buildFaviconFallback(siteUrl || feedUrl);

    const entryBlocks = extractTagBlocks(xml, ['entry']);
    const entries = [];
    const seenKeys = new Set();

    for (const block of entryBlocks) {
      const title = stripHtml(extractFirstTagText(block, ['title']), 220);
      const url = pickAtomLink(block, siteUrl || feedUrl);
      const guid = stripHtml(extractFirstTagText(block, ['id']), 300);
      if (!title || !url) continue;

      const rawContent =
        extractFirstTagText(block, ['content', 'summary']) || '';
      const summary = stripHtml(rawContent, MAX_SUMMARY_LENGTH);
      const imageUrl = extractImageUrl(block, rawContent, url || siteUrl);
      const publishedAt = normalizePublishedDate(
        extractFirstTagText(block, ['published', 'updated']),
        nowIso
      );
      const dedupeKey = buildArticleDedupeKey({ url, guid, title });
      if (!dedupeKey || seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      entries.push({
        dedupeKey,
        guid,
        title,
        url,
        summary,
        imageUrl,
        publishedAt,
      });
    }

    return { title: feedTitle, siteUrl, faviconUrl, entries };
  }

  // RSS 2.0 or RSS 1.0 / RDF
  const headerXml = xml.split(/<item(?:\s|>)/i)[0] || xml;
  const feedTitle =
    stripHtml(extractFirstTagText(headerXml, ['title']), 120) ||
    new URL(feedUrl).hostname;
  const rawSiteLink = stripHtml(extractFirstTagText(headerXml, ['link']), 500);
  const siteUrl = safeHttpUrl(rawSiteLink, feedUrl) || feedUrl;

  const imageBlock = extractTagBlocks(headerXml, ['image'])[0] || '';
  const imageBlockUrl = imageBlock
    ? stripHtml(extractFirstTagText(imageBlock, ['url']), 500)
    : '';
  const faviconUrl =
    safeHttpUrl(imageBlockUrl, siteUrl) || buildFaviconFallback(siteUrl || feedUrl);

  const itemBlocks = extractTagBlocks(xml, ['item']);
  const entries = [];
  const seenKeys = new Set();

  for (const block of itemBlocks) {
    const title = stripHtml(extractFirstTagText(block, ['title']), 220);
    const rawLink = decodeXmlEntities(
      unwrapCdata(extractFirstTagText(block, ['link']))
    ).trim();
    const rawGuid = decodeXmlEntities(
      unwrapCdata(extractFirstTagText(block, ['guid', 'dc:identifier']))
    ).trim();
    const url =
      safeHttpUrl(rawLink, siteUrl || feedUrl) ||
      safeHttpUrl(rawGuid, siteUrl || feedUrl);

    if (!title || !url) continue;

    const rawContent =
      extractFirstTagText(block, ['content:encoded', 'description', 'summary']) ||
      '';
    const summary = stripHtml(
      extractFirstTagText(block, ['description', 'summary', 'content:encoded']),
      MAX_SUMMARY_LENGTH
    );
    const imageUrl = extractImageUrl(block, rawContent, url || siteUrl);
    const publishedAt = normalizePublishedDate(
      extractFirstTagText(block, ['pubDate', 'dc:date', 'published', 'updated']),
      nowIso
    );
    const dedupeKey = buildArticleDedupeKey({ url, guid: rawGuid, title });
    if (!dedupeKey || seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    entries.push({
      dedupeKey,
      guid: rawGuid,
      title,
      url,
      summary,
      imageUrl,
      publishedAt,
    });
  }

  return { title: feedTitle, siteUrl, faviconUrl, entries };
}

function discoverFeedUrlFromHtml(html, baseUrl) {
  const linkRe = /<link\s+([^>]*?)>/gi;
  let match;
  while ((match = linkRe.exec(html)) !== null) {
    const attrs = parseAttributes(match[1]);
    const rel = (attrs.rel || '').toLowerCase();
    const type = (attrs.type || '').toLowerCase();
    if (
      rel.split(/\s+/).includes('alternate') &&
      (type.includes('rss+xml') ||
        type.includes('atom+xml') ||
        type.includes('xml'))
    ) {
      const candidate = safeHttpUrl(attrs.href, baseUrl);
      if (candidate) return candidate;
    }
  }
  return '';
}

async function fetchTextWithLimit(targetUrl) {
  const res = await fetch(targetUrl, {
    method: 'GET',
    redirect: 'follow',
    headers: {
      'user-agent': 'LockePortal-RSS/1.0 (+https://github.com/AhmedPatelDev/LockePortal)',
      accept:
        'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, text/html;q=0.5, */*;q=0.3',
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`Feed returned HTTP ${res.status}.`);
  }

  const reader = res.body?.getReader?.();
  if (!reader) {
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > MAX_FEED_BYTES) {
      throw new Error('Feed response exceeded 4 MB limit.');
    }
    return { text, contentType: res.headers.get('content-type') || '', finalUrl: res.url || targetUrl };
  }

  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > MAX_FEED_BYTES) {
        await reader.cancel();
        throw new Error('Feed response exceeded 4 MB limit.');
      }
      chunks.push(value);
    }
  }

  return {
    text: Buffer.concat(chunks).toString('utf8'),
    contentType: res.headers.get('content-type') || '',
    finalUrl: res.url || targetUrl,
  };
}

export async function validateAndFetchFeed(rawUrl) {
  const normalizedUrl = safeHttpUrl(rawUrl);
  if (!normalizedUrl) {
    return {
      ok: false,
      error: 'Please enter a valid http:// or https:// feed URL.',
    };
  }

  try {
    let fetched = await fetchTextWithLimit(normalizedUrl);
    let activeUrl = fetched.finalUrl || normalizedUrl;

    const looksHtml =
      /text\/html/i.test(fetched.contentType) ||
      /^\s*(?:<!doctype\s+html|<html[\s>])/i.test(fetched.text);
    const hasFeedRoot = /<(?:rss|feed|rdf:RDF)(?:\s|>)/i.test(fetched.text);

    if (looksHtml && !hasFeedRoot) {
      const discovered = discoverFeedUrlFromHtml(fetched.text, activeUrl);
      if (!discovered) {
        return {
          ok: false,
          error: 'No RSS or Atom feed was found at that webpage URL.',
        };
      }
      fetched = await fetchTextWithLimit(discovered);
      activeUrl = fetched.finalUrl || discovered;
    }

    const parsed = parseFeedXml(fetched.text, activeUrl);
    return {
      ok: true,
      url: activeUrl,
      title: parsed.title,
      siteUrl: parsed.siteUrl,
      faviconUrl: parsed.faviconUrl,
      entries: parsed.entries,
    };
  } catch (err) {
    return {
      ok: false,
      error: err?.message || 'Failed to fetch or parse RSS/Atom feed.',
    };
  }
}

export async function refreshSingleFeed(feed) {
  if (!feed || !feed.id) return { ok: false, error: 'Invalid feed.' };
  const store = getStore();
  if (store.inFlight.has(feed.id)) {
    return store.inFlight.get(feed.id);
  }

  const promise = (async () => {
    const now = new Date().toISOString();
    const res = await validateAndFetchFeed(feed.url);
    if (!res.ok) {
      updateRssFeedFetchStatus(feed.id, {
        last_fetched_at: now,
        last_error: res.error || 'Fetch failed',
      });
      return { ok: false, feedId: feed.id, error: res.error };
    }

    const enriched = res.entries.map((entry) => ({
      ...entry,
      sourceName: feed.title || res.title,
      sourceFavicon: feed.favicon_url || res.faviconUrl,
    }));
    const count = upsertRssArticles(feed.user_sub, feed.id, enriched);
    updateRssFeedFetchStatus(feed.id, {
      last_fetched_at: now,
      last_error: '',
      title: res.title,
      site_url: res.siteUrl,
      favicon_url: res.faviconUrl,
    });
    return { ok: true, feedId: feed.id, entriesCount: count };
  })()
    .catch((err) => ({
      ok: false,
      feedId: feed.id,
      error: err?.message || 'Feed refresh failed',
    }))
    .finally(() => {
      store.inFlight.delete(feed.id);
    });

  store.inFlight.set(feed.id, promise);
  return promise;
}

async function runWithConcurrency(items, concurrency, fn) {
  const results = [];
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const current = items[index++];
      results.push(await fn(current));
    }
  }
  const workers = Array.from(
    { length: Math.min(concurrency, Math.max(1, items.length)) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}

export async function refreshUserFeeds(
  userSub,
  { categoryId = null, force = false } = {}
) {
  if (!userSub) {
    return { refreshedCount: 0, failedCount: 0, errors: [] };
  }

  const parsedCat =
    categoryId !== null && categoryId !== undefined && categoryId !== ''
      ? Number(categoryId)
      : null;
  const hasCategory = Number.isInteger(parsedCat) && parsedCat > 0;

  const feeds = listRssFeedsByUser(userSub).filter((f) => {
    if (!f.enabled) return false;
    if (hasCategory && f.category_id !== parsedCat) return false;
    if (!force && f.last_fetched_at) {
      const age = Date.now() - Date.parse(f.last_fetched_at);
      if (Number.isFinite(age) && age < MIN_MANUAL_REFRESH_GAP_MS) return false;
    }
    return true;
  });

  const results = await runWithConcurrency(feeds, 4, refreshSingleFeed);
  const prefs = getUserPreferences(userSub);
  pruneExpiredRssArticles(userSub, prefs.rss_retention_days);

  const errors = results
    .filter((r) => !r.ok)
    .map((r) => ({ feedId: r.feedId, error: r.error }));

  return {
    refreshedCount: results.filter((r) => r.ok).length,
    failedCount: errors.length,
    errors,
  };
}

export async function triggerBackgroundRssSync() {
  const store = getStore();
  if (store.pollPromise) return store.pollPromise;

  store.pollPromise = (async () => {
    const allFeeds = listAllEnabledRssFeeds();
    const staleFeeds = allFeeds.filter((feed) => {
      if (!feed.last_fetched_at) return true;
      const age = Date.now() - Date.parse(feed.last_fetched_at);
      return !Number.isFinite(age) || age >= RSS_POLL_INTERVAL_MS - 60_000;
    });

    await runWithConcurrency(staleFeeds, 4, refreshSingleFeed);

    const userSubs = new Set(allFeeds.map((f) => f.user_sub));
    for (const sub of userSubs) {
      const prefs = getUserPreferences(sub);
      pruneExpiredRssArticles(sub, prefs.rss_retention_days);
    }

    store.lastPolledAt = Date.now();
  })()
    .catch((err) => {
      console.warn('Background RSS sync error:', err?.message || err);
    })
    .finally(() => {
      store.pollPromise = null;
    });

  return store.pollPromise;
}

export function startRssPoller() {
  const store = getStore();
  if (!store.timer) {
    triggerBackgroundRssSync();
    store.timer = setInterval(triggerBackgroundRssSync, RSS_POLL_INTERVAL_MS);
    store.timer.unref?.();
  }
}

export function getRssSnapshotForUser(userSub, { categoryId = null } = {}) {
  const categories = listRssCategoriesByUser(userSub);
  const feeds = listRssFeedsByUser(userSub);
  const articles = listRssArticlesByUser(userSub, { categoryId });
  const savedArticles = listSavedRssArticlesByUser(userSub);
  const savedKeys = savedArticles.map((item) => item.dedupe_key);
  const lastUpdatedAt = getRssLastUpdatedByUser(userSub);
  const prefs = getUserPreferences(userSub);

  return {
    categories,
    feeds,
    articles,
    savedArticles,
    savedKeys,
    lastUpdatedAt,
    retentionDays: prefs.rss_retention_days,
  };
}
