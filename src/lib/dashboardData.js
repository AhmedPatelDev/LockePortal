import {
  listAdminDashboardCards,
  listApps,
  listBookmarksByUser,
  listDashboardWidgets,
} from '@/lib/db';
import { getAppHealthMap, getHealthSummary } from '@/lib/health';
import { getRssSnapshotForUser, startRssPoller } from '@/lib/rss';
import { getSystemTelemetry } from '@/lib/telemetry';
import { fetchIntegrationWidgetData, getWidgetProvider } from '@/lib/widgets';

function buildDashboardStaticContext(session) {
  const userSub = session?.sub;
  const cards = listAdminDashboardCards(userSub);

  const allApps = listApps({ onlyEnabled: true });
  const appsById = new Map(allApps.map((a) => [a.id, a]));
  const apps = allApps.map((app) => ({
    id: app.id,
    name: app.name,
    description: app.description || '',
    url: app.url,
    icon: app.icon || '',
    section: app.section,
    category: app.category || 'General',
    has_health_check: Boolean(
      app.enabled !== false &&
        app.health_check_enabled !== false &&
        app.health_check_url &&
        app.health_check_url.trim()
    ),
  }));

  const rawIntegrationRows = listDashboardWidgets().filter(
    (w) => w.type === 'service_integration'
  );
  const enabledIntegrationRows = rawIntegrationRows.filter((w) => w.enabled);
  const enabledIntegrationMap = new Map(
    enabledIntegrationRows.map((w) => [w.id, w])
  );

  const availableIntegrations = enabledIntegrationRows.map((w) => {
    const provider = getWidgetProvider(w.provider);
    const rawLinkedId = Number(w.config?.linked_app_id);
    const linkedAppId =
      Number.isInteger(rawLinkedId) && rawLinkedId > 0 ? rawLinkedId : null;
    const linkedApp = linkedAppId ? appsById.get(linkedAppId) || null : null;

    return {
      id: w.id,
      provider: w.provider,
      providerName: provider?.name || w.provider,
      title: w.title,
      icon: provider?.icon || `di:${w.provider}`,
      linked_app_id: linkedAppId,
      linked_app_name: linkedApp?.name || '',
      linked_app_url: linkedApp?.url || '',
      metrics: provider
        ? provider.metrics.map((m) => ({ key: m.key, label: m.label }))
        : [],
      defaultMetrics:
        Array.isArray(w.config?.metrics) && w.config.metrics.length
          ? w.config.metrics
          : provider?.defaultFields || [],
    };
  });

  const needsTelemetry = cards.some(
    (c) =>
      c.card_type === 'telemetry' ||
      (c.card_type === 'custom_metrics' &&
        Array.isArray(c.config?.items) &&
        c.config.items.some((item) => item?.sourceType === 'telemetry'))
  );

  const needsHealthSummary = cards.some(
    (c) =>
      c.card_type === 'service_health' ||
      (c.card_type === 'custom_metrics' &&
        Array.isArray(c.config?.items) &&
        c.config.items.some((item) => item?.sourceType === 'health'))
  );

  const needsAppHealth = cards.some(
    (c) => c.card_type === 'portal_app' || c.card_type === 'portal_group'
  );

  const neededIntegrationIds = new Set();
  for (const card of cards) {
    if (card.card_type === 'integration') {
      const id = Number(card.config?.integrationId);
      if (Number.isInteger(id) && id > 0) neededIntegrationIds.add(id);
    } else if (
      card.card_type === 'custom_metrics' &&
      Array.isArray(card.config?.items)
    ) {
      for (const item of card.config.items) {
        if (item?.sourceType === 'integration') {
          const id = Number(item.integrationId);
          if (Number.isInteger(id) && id > 0) neededIntegrationIds.add(id);
        }
      }
    }
  }

  const integrationRowsToFetch = [];
  for (const id of neededIntegrationIds) {
    const row = enabledIntegrationMap.get(id);
    if (row) integrationRowsToFetch.push(row);
  }

  if (cards.some((c) => c.card_type === 'rss')) {
    startRssPoller();
  }

  const healthMap = needsAppHealth ? getAppHealthMap(allApps) : {};
  const bookmarks = listBookmarksByUser(userSub);
  const rss = getRssSnapshotForUser(userSub);

  return {
    cards,
    allApps,
    apps,
    availableIntegrations,
    needsTelemetry,
    needsHealthSummary,
    integrationRowsToFetch,
    healthMap,
    bookmarks,
    rss,
  };
}

/**
 * Synchronously build the instant local Dashboard payload from SQLite + cached health
 * so SSR and initial mount render at 0ms while live metrics hydrate asynchronously.
 */
export function loadAdminDashboardFastPayload(session) {
  const ctx = buildDashboardStaticContext(session);
  const hasLiveSources =
    ctx.needsTelemetry ||
    ctx.needsHealthSummary ||
    ctx.integrationRowsToFetch.length > 0;

  return {
    cards: ctx.cards,
    telemetry: null,
    serviceHealth: null,
    healthMap: ctx.healthMap,
    integrations: {},
    availableIntegrations: ctx.availableIntegrations,
    apps: ctx.apps,
    bookmarks: ctx.bookmarks,
    rss: ctx.rss,
    fetchedAt: null,
    isHydratingLive: hasLiveSources,
  };
}

/**
 * Load the full per-admin Dashboard payload, fetching only the live telemetry,
 * service health, and integrations actually referenced by this admin's cards.
 */
export async function loadAdminDashboardPayload(session) {
  const ctx = buildDashboardStaticContext(session);

  const [telemetry, serviceHealth, integrationResults] = await Promise.all([
    ctx.needsTelemetry ? getSystemTelemetry() : Promise.resolve(null),
    ctx.needsHealthSummary ? getHealthSummary(ctx.allApps) : Promise.resolve(null),
    Promise.all(
      ctx.integrationRowsToFetch.map(async (row) => [
        String(row.id),
        await fetchIntegrationWidgetData(row),
      ])
    ),
  ]);

  return {
    cards: ctx.cards,
    telemetry,
    serviceHealth,
    healthMap: ctx.healthMap,
    integrations: Object.fromEntries(integrationResults),
    availableIntegrations: ctx.availableIntegrations,
    apps: ctx.apps,
    bookmarks: ctx.bookmarks,
    rss: ctx.rss,
    fetchedAt: Date.now(),
    isHydratingLive: false,
  };
}
