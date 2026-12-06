# LockePortal

[![Build and Publish Docker Image](https://github.com/AhmedPatelDev/LockePortal/actions/workflows/docker.yml/badge.svg)](https://github.com/AhmedPatelDev/LockePortal/actions/workflows/docker.yml)
[![Container Registry](https://img.shields.io/badge/ghcr.io-ahmedpateldev%2Flockeportal-18181b?logo=github)](https://github.com/AhmedPatelDev/LockePortal/pkgs/container/lockeportal)

**LockePortal** is a self-hosted Single Sign-On portal, application & services launcher, personal bookmarks workspace, compact operations dashboard, and single-file Caddy reverse-proxy control plane.

Built with plain JavaScript on Next.js App Router, Tailwind CSS v4, **Plus Jakarta Sans** & **JetBrains Mono** typography, `openid-client` v6, and SQLite (`better-sqlite3`), LockePortal stores all configuration, routes, custom favicons, encrypted credentials, bookmarks, and per-user preferences inside a single SQLite database (`data/lockeportal.db`)—with zero `config.yml` files to hand-edit or keep in sync.

![LockePortal Portal Launcher](docs/screenshots/portal.png)

---

## Key Features

- **Single Sign-On (OIDC PKCE) & Group RBAC**
  - Authorization Code Flow with **PKCE (`S256`)**, `state`, and `nonce` verification via `openid-client` v6.
  - AES-256-GCM encrypted HTTP-only session cookies (`lockeportal_session`) with automatic secret persistence in `./data/.secret` (or `APP_SECRET`).
  - Per-app `allowed_groups` visibility filtering based on your OIDC `groups` claim, plus strict `isAdmin` enforcement across Services, Dashboard, Caddy, and Admin Settings.
- **Brandless Launcher Chrome & 3-Column Utility Bar**
  - Clean 3-column utility header featuring a live **Clock** (`12h`/`24h`, optional seconds & IANA timezone override), centered **Search Bar** with the active search engine's icon and instant `/` filtering + web search fallback, and **Weather** widget with an interactive Open-Meteo city/unit picker.
  - Glowing accent-matched underlines on active tabs (**Bookmarks** | **Portal** | **Dashboard**) and floating bottom-right profile menu.
- **9 Built-in Themes, Particles & Independent Scaling**
  - Choose from **9 themes**: Dynamic (follows OS), Dark, Light, Obsidian, Amethyst, OLED Velvet, Tokyo Night, Emerald Noir, and Cyber-Glass—plus customizable ambient **Background Particles**.
  - Per-user layout controls: **Card Size** (**Icon Only** compact squircle tiles, **Medium**, **Large**), **Card Spacing**, **Side Margin**, **UI Scale** (scales utility widgets, tabs, headers, and dashboard without affecting app cards), and **Card Text & Icon Scale**.
  - Clean **Basic / Advanced** settings mode toggle slider so everyday controls stay simple while power-user options remain one click away.
- **Personal Bookmarks Directory**
  - Each user gets an isolated `/bookmarks` workspace with category grouping, automatic hostname favicon resolution (plus `di:`/`si:`/`lucide:` slug support), descriptions, and drag-and-drop or arrow reordering.
- **Alert-Only Admin Health Indicators & Docker Discovery**
  - Inspects `/var/run/docker.sock` for keyboard-navigable `docker://` container autocomplete (`↑` / `↓` / `Enter` / `Tab` / `Esc`) and monitors `docker://`, `http(s)://`, and TCP `host:port` endpoints every 15 seconds.
  - Administrators see an understated curved top-right corner indicator **only when a monitored card is offline or unhealthy**, keeping healthy grids visually clean (and hidden from non-admins).
- **Compact Operations Dashboard & Linked-App Widgets**
  - High-density up to 6-column bento grid displaying **System Telemetry** (CPU, RAM, Disk, optional NVIDIA GPU via `nvidia-smi`, bars or SVG sparklines), **Service Health Summary**, and **25 built-in service integrations** (Immich, Jellyfin, Radarr, Sonarr, Prowlarr, Bazarr, Tdarr, SABnzbd, qBittorrent, Pi-hole, AdGuard Home, Gluetun, Uptime Kuma, Portainer, Caddy, Backrest, Seerr, Audiobookshelf, Homebox, Mealie, BookOrbit, Home Assistant, Dispatcharr, ESPHome, and Minecraft).
  - Optionally link any integration widget to a Portal/Service app to display a subtle `Open ↗` button pointing directly to that app's URL.
- **100% SQLite-Driven State & Custom Tab Icon**
  - Store everything in `./data/lockeportal.db` (WAL mode) with AES-256-GCM encryption at rest for secrets, custom browser tab icon customization (URL, slug, or uploaded `.png`/`.svg`/`.ico`/`.webp`), and one-click **JSON Backup Export & Import**.
- **Single-File Caddy Reverse Proxy Control Plane**
  - Manage your Base `Caddyfile` above `# --- MANAGED ROUTES (DO NOT EDIT BELOW THIS LINE) ---` and attach raw Caddy site blocks directly to individual apps/services with automated **Compile → Validate (`POST /adapt`) → `.bak` Backup → Atomic Write → Live Reload (`POST /load`)** and automatic rollback on errors.

---

## Screenshots

### Single Sign-On Login
Clean dark-mode sign-in card with first-run Single Sign-On setup flow before configuration.

![Single Sign-On Login](docs/screenshots/login.png)

### Portal & Services Launcher
Compact square tiles with subtle tonal squircle icons, alert-only top-right health wedges for offline services, active search engine icon, glowing tab underlines, ambient particles, and Clock / Weather widgets.

![Portal Launcher](docs/screenshots/portal.png)

### Personal Bookmarks
Per-user categorized bookmarks with automatic favicon resolution, quick `/` search, and drag-and-drop ordering.

![Personal Bookmarks](docs/screenshots/bookmarks.png)

### Operations Dashboard *(Admin Only)*
Compact multi-column grid with host telemetry, service health alerts, and encrypted service integration widgets (`Open ↗` shown only on widgets linked to an app).

![Operations Dashboard](docs/screenshots/dashboard.png)

### Appearance & Customization Control Plane
Basic/Advanced toggle slider, 9 live themes, customizable particles, Card Size / Spacing / Margin, independent UI Scale, and Card Text & Icon Scale.

![Appearance Settings](docs/screenshots/settings-appearance.png)

### Apps & Services Manager *(Admin Only)*
Searchable, filterable inventory of Portal apps and Services with a slide-over editor for group RBAC, `docker://` health checks, and per-app Caddy site blocks.

![Apps and Services Manager](docs/screenshots/settings-apps.png)

### Caddy Control Plane *(Admin Only)*
Single-file Base `Caddyfile` editor, Admin API connection tester (`http://` or `unix://`), compiled route preview, and live reload pipeline.

![Caddy Control Plane](docs/screenshots/settings-caddy.png)

---

## Quick Start (Docker Compose)

Pre-built multi-architecture images (`linux/amd64`, `linux/arm64`) are published automatically to GitHub Container Registry on every push.

Create a `docker-compose.yml` file:

```yaml
services:
  lockeportal:
    image: ghcr.io/ahmedpateldev/lockeportal:latest
    container_name: lockeportal
    ports:
      - "3000:3000"
    volumes:
      - ./data:/app/data
      # Optional: enable docker:// container autocomplete & container health checks
      # - /var/run/docker.sock:/var/run/docker.sock:ro
      # Optional: mount your single Caddyfile (create ./Caddyfile as a file before starting)
      # - ./Caddyfile:/etc/caddy/Caddyfile
    extra_hosts:
      - "host.docker.internal:host-gateway"
    # Optional: match your host's docker group GID if mounting /var/run/docker.sock
    # group_add:
    #   - "999"
    environment:
      - NODE_ENV=production
      # Optional: explicit secret key for session & credential encryption
      # (if omitted, LockePortal generates and persists ./data/.secret automatically)
      # - APP_SECRET=replace-with-a-long-random-secret
    restart: unless-stopped
```

Start LockePortal:

```bash
docker compose up -d
```

Open `http://localhost:3000` in your browser.

### Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port listened on by the standalone server. |
| `HOSTNAME` | `0.0.0.0` | Bind address inside the container. |
| `DATA_DIR` | `./data` | Directory storing `lockeportal.db` and `.secret`. |
| `APP_SECRET` | Auto (`./data/.secret`) | Secret key used to derive the AES-256-GCM encryption key for sessions and stored credentials. |
| `DOCKER_SOCKET` | `/var/run/docker.sock` | Unix socket path queried for container discovery and `docker://` health checks. |

---

## First-Run Setup Guide

### 1. Configure Single Sign-On
1. Visit `http://localhost:3000` on first boot and click **Configure Single Sign-On** (or navigate directly to `/settings`).
2. Copy the **Redirect / Callback URL** shown at the top of the form:
   ```text
   <your-origin>/api/auth/callback
   ```
   Register this exact URL in your OIDC provider (Authelia, Authentik, Keycloak, Pocket ID, etc.).
3. Enter your **Single Sign-On Issuer URL**, **Client ID**, **Client Secret** (optional for public PKCE clients), **Admin Group** (e.g. `admins`), and **Single Sign-On Scopes** (visible in Advanced mode; defaults to `openid profile email groups`).
4. Click **Save Single Sign-On Settings**, then sign in with an account belonging to your configured Admin Group.
   > Once configured, `/settings` admin panels and all `/api/admin/*` endpoints require an authenticated session whose `groups` claim includes the configured Admin Group.

### 2. Connect Caddy *(Optional)*
1. Ensure your Caddy instance exposes its Admin API (`admin 0.0.0.0:2019` or a Unix socket) and shares access to the same `Caddyfile` mounted into LockePortal (e.g. `/etc/caddy/Caddyfile`).
2. Open **Settings → Caddy**, toggle **Enable Caddy Integration**, set your **Caddy Admin API URL** (e.g. `http://caddy:2019` or `http://host.docker.internal:2019`) and **Caddyfile Path**, and click **Test Connection**.
3. Paste your global options and core site blocks into the **Base Caddyfile Editor** and click **Save & Reload Caddy**.
4. Add per-app site blocks inside **Settings → Apps & Services**—LockePortal automatically appends active routes below `# --- MANAGED ROUTES (DO NOT EDIT BELOW THIS LINE) ---` and removes them cleanly whenever a route is disabled or deleted.

---

## Local Development

Requirements: Node.js `>= 22` and npm.

```bash
# Install dependencies
npm install

# Start development server on http://localhost:3000
npm run dev

# Or start offline local mock mode (mock Single Sign-On + Caddy + seeded apps & widgets)
npm run dev:mock

# Reset seeded mock data in ./data-mock
npm run dev:mock -- --reset

# Build standalone production bundle
npm run build
```

You can also build and run the local Dockerfile directly via:

```bash
docker compose up -d --build
```
