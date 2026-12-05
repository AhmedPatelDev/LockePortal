/**
 * Resolve an icon specifier (`di:jellyfin`, `si:github`, `lucide:server`,
 * bare slug `jellyfin`, or `http(s)://...` / `/...`) into a safe image URL.
 */
const SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,80}$/i;

export function resolveIconUrl(rawIcon) {
  const value = typeof rawIcon === 'string' ? rawIcon.trim() : '';
  if (!value) return '';

  if (value.startsWith('https://') || value.startsWith('http://') || value.startsWith('/')) {
    return value;
  }

  const colonIdx = value.indexOf(':');
  if (colonIdx > 0) {
    const source = value.slice(0, colonIdx).toLowerCase();
    const name = value.slice(colonIdx + 1).trim().replace(/\.svg$/i, '');
    if ((source === 'di' || source === 'si' || source === 'lucide') && SLUG_RE.test(name)) {
      return `/api/icon/${source}/${encodeURIComponent(name)}`;
    }
    return '';
  }

  const slug = value.replace(/\.svg$/i, '');
  if (SLUG_RE.test(slug)) {
    return `/api/icon/di/${encodeURIComponent(slug)}`;
  }

  return '';
}

export const POPULAR_ICONS = [
  { label: 'Jellyfin', value: 'di:jellyfin' },
  { label: 'Plex', value: 'di:plex' },
  { label: 'Immich', value: 'di:immich' },
  { label: 'Home Assistant', value: 'di:home-assistant' },
  { label: 'Nextcloud', value: 'di:nextcloud' },
  { label: 'Vaultwarden', value: 'di:vaultwarden' },
  { label: 'Radarr', value: 'di:radarr' },
  { label: 'Sonarr', value: 'di:sonarr' },
  { label: 'Prowlarr', value: 'di:prowlarr' },
  { label: 'Bazarr', value: 'di:bazarr' },
  { label: 'qBittorrent', value: 'di:qbittorrent' },
  { label: 'SABnzbd', value: 'di:sabnzbd' },
  { label: 'Portainer', value: 'di:portainer' },
  { label: 'Pi-hole', value: 'di:pi-hole' },
  { label: 'AdGuard', value: 'di:adguard-home' },
  { label: 'Caddy', value: 'di:caddy' },
  { label: 'Uptime Kuma', value: 'di:uptime-kuma' },
  { label: 'Grafana', value: 'di:grafana' },
  { label: 'Mealie', value: 'di:mealie' },
  { label: 'Paperless', value: 'di:paperless-ngx' },
  { label: 'Audiobookshelf', value: 'di:audiobookshelf' },
  { label: 'Gitea', value: 'di:gitea' },
  { label: 'Proxmox', value: 'di:proxmox' },
  { label: 'Docker', value: 'di:docker' },
];
