import { decryptJson, encryptJson } from '@/lib/crypto';
import { getDashboardWidgetById } from '@/lib/db';
import { resolveAppShortcutUrl } from '@/lib/localRedirect';
import definitions from './definitions.js';
import { WidgetError, normalizeBaseUrl } from './http.js';

export const REDACTED = '••••••••';

const byId = new Map(Object.entries(definitions));

export function getWidgetProvider(id) {
  return byId.get(String(id || '')) || null;
}

/**
 * Return client-safe provider catalog metadata (never includes fetch handlers).
 */
export function listWidgetProviders() {
  return Object.values(definitions).map((def) => ({
    id: def.id,
    name: def.name,
    icon: def.icon || `di:${def.id}`,
    description: def.description,
    fields: def.fields.map((f) => ({ ...f })),
    metrics: def.metrics.map((m) => ({ ...m })),
    defaultFields: [...(def.defaultFields || [])],
  }));
}

export function normalizeVisibleMetrics(provider, selected) {
  const allowed = new Set(provider.metrics.map((m) => m.key));
  const requested = Array.isArray(selected)
    ? selected.filter((key) => allowed.has(key))
    : [];
  if (!requested.length) {
    return [
      ...(provider.defaultFields || provider.metrics.map((m) => m.key)),
    ];
  }
  return Array.from(new Set(requested));
}

/**
 * Validate incoming provider fields and split into public config (`url`, non-secret fields)
 * and secret credentials object (to encrypt at rest).
 */
export function splitAndValidateWidgetInput(provider, input = {}, existingCredentials = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new WidgetError('Widget configuration must be an object');
  }

  const publicFields = {};
  const secretFields = {};
  let resolvedUrl = '';

  for (const field of provider.fields) {
    let value = input[field.key];

    if (field.type === 'boolean') {
      publicFields[field.key] =
        value === true || value === 'true' || value === 'on' || value === 1;
      continue;
    }

    if (value == null) value = '';
    value = String(value);

    if (field.secret && value === REDACTED) {
      value = existingCredentials?.[field.key] ?? '';
    }

    if (field.type === 'select') {
      const allowed = new Set((field.options || []).map((opt) => opt.value));
      if (!allowed.has(value)) {
        value = field.default ?? [...allowed][0] ?? '';
      }
    }

    if (field.type === 'url' && value.trim()) {
      value = normalizeBaseUrl(value);
    }

    if (field.required && !value.trim()) {
      throw new WidgetError(`${field.label || field.key} is required`);
    }

    if (field.key === 'url') {
      resolvedUrl = value.trim();
    } else if (field.secret) {
      secretFields[field.key] = value;
    } else {
      publicFields[field.key] = value;
    }
  }

  return {
    url: resolvedUrl,
    fields: publicFields,
    credentials: secretFields,
  };
}

export function encryptWidgetCredentials(credentials) {
  return encryptJson(credentials || {});
}

export function decryptWidgetCredentials(encryptedStr) {
  if (!encryptedStr) return {};
  try {
    const parsed = decryptJson(encryptedStr);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    console.error('Failed to decrypt widget credentials:', err);
    return {};
  }
}

export function redactWidgetForAdmin(widgetRow, appsById = null) {
  const provider = getWidgetProvider(widgetRow.provider);
  const fields = { ...(widgetRow.config?.fields || {}) };
  const creds = decryptWidgetCredentials(widgetRow.encrypted_credentials);
  if (provider) {
    for (const f of provider.fields) {
      if (f.secret && creds[f.key]) {
        fields[f.key] = REDACTED;
      }
    }
  }
  const rawLinkedId = Number(widgetRow.config?.linked_app_id);
  const linkedAppId =
    Number.isInteger(rawLinkedId) && rawLinkedId > 0 ? rawLinkedId : null;
  const linkedApp =
    linkedAppId && appsById && typeof appsById.get === 'function'
      ? appsById.get(linkedAppId) || null
      : null;

  return {
    id: widgetRow.id,
    type: widgetRow.type,
    provider: widgetRow.provider,
    title: widgetRow.title,
    url: widgetRow.url,
    has_credentials: Boolean(widgetRow.encrypted_credentials),
    linked_app_id: linkedAppId,
    linked_app_url: linkedApp ? resolveAppShortcutUrl(linkedApp) : '',
    linked_app_name: linkedApp?.name || '',
    config: {
      ...(widgetRow.config || {}),
      fields,
      linked_app_id: linkedAppId,
    },
    grid_span: widgetRow.grid_span,
    sort_order: widgetRow.sort_order,
    enabled: widgetRow.enabled,
  };
}

function buildRuntimeConfig(widgetRow) {
  const creds = decryptWidgetCredentials(widgetRow.encrypted_credentials);
  return {
    url: widgetRow.url,
    ...(widgetRow.config?.fields || {}),
    ...creds,
  };
}

function extractMetrics(provider, visibleMetrics, result) {
  const values = result?.values || {};
  const labels = result?.labels || {};
  const visible = normalizeVisibleMetrics(provider, visibleMetrics);
  const out = [];
  for (const metric of provider.metrics) {
    if (!visible.includes(metric.key)) continue;
    const val = values[metric.key];
    if (val === undefined || val === null || val === '') continue;
    out.push({
      key: metric.key,
      label: labels[metric.key] || metric.label,
      value: String(val),
    });
  }
  return out;
}

function extractAllMetrics(provider, result) {
  const values = result?.values || {};
  const labels = result?.labels || {};
  const map = {};
  for (const metric of provider.metrics) {
    const val = values[metric.key];
    if (val === undefined || val === null || val === '') continue;
    map[metric.key] = {
      key: metric.key,
      label: labels[metric.key] || metric.label,
      value: String(val),
    };
  }
  return map;
}

function getWidgetCache() {
  if (!globalThis.__lockeportalWidgetCache) {
    globalThis.__lockeportalWidgetCache = new Map();
  }
  return globalThis.__lockeportalWidgetCache;
}

export function getCachedIntegrationWidgetData(widgetId) {
  if (widgetId === undefined || widgetId === null) return null;
  return getWidgetCache().get(String(widgetId)) || null;
}

export async function fetchIntegrationWidgetData(widgetRow) {
  const provider = getWidgetProvider(widgetRow?.provider);
  const cache = getWidgetCache();
  if (!provider) {
    const unknownResult = {
      ok: false,
      error: `Unknown provider "${widgetRow?.provider || ''}"`,
      metrics: [],
      allMetrics: {},
      fetchedAt: Date.now(),
    };
    if (widgetRow?.id != null) cache.set(String(widgetRow.id), unknownResult);
    return unknownResult;
  }

  try {
    const runtimeConfig = buildRuntimeConfig(widgetRow);
    const result = await provider.fetch({
      config: runtimeConfig,
      fetch: globalThis.fetch,
    });
    const metrics = extractMetrics(
      provider,
      widgetRow.config?.metrics,
      result
    );
    const allMetrics = extractAllMetrics(provider, result);
    const payload = {
      ok: true,
      icon: provider.icon || `di:${provider.id}`,
      providerName: provider.name,
      metrics,
      allMetrics,
      fetchedAt: Date.now(),
    };
    if (widgetRow?.id != null) cache.set(String(widgetRow.id), payload);
    return payload;
  } catch (err) {
    const errPayload = {
      ok: false,
      icon: provider.icon || `di:${provider.id}`,
      providerName: provider.name,
      error: err instanceof WidgetError ? err.message : 'Widget request failed',
      metrics: [],
      allMetrics: {},
      fetchedAt: Date.now(),
    };
    if (widgetRow?.id != null) cache.set(String(widgetRow.id), errPayload);
    return errPayload;
  }
}

export async function testWidgetProvider(
  providerId,
  rawFields,
  existingWidgetId = null
) {
  const provider = getWidgetProvider(providerId);
  if (!provider) {
    throw new WidgetError(`Unknown widget provider "${providerId}"`);
  }

  let existingCredentials = {};
  if (existingWidgetId) {
    const existing = getDashboardWidgetById(existingWidgetId);
    if (existing?.encrypted_credentials) {
      existingCredentials = decryptWidgetCredentials(existing.encrypted_credentials);
    }
  }

  const { url, fields, credentials } = splitAndValidateWidgetInput(
    provider,
    rawFields,
    existingCredentials
  );
  const runtimeConfig = { url, ...fields, ...credentials };

  if (typeof provider.test === 'function') {
    return provider.test({ config: runtimeConfig, fetch: globalThis.fetch });
  }

  const result = await provider.fetch({
    config: runtimeConfig,
    fetch: globalThis.fetch,
  });
  const metrics = extractMetrics(provider, provider.defaultFields, result);
  return {
    message: metrics.length
      ? `Connected. Retrieved ${metrics.length} metric${metrics.length === 1 ? '' : 's'}.`
      : 'Connected.',
    metrics,
  };
}
