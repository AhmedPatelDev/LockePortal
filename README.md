# LockePortal

[![Build and Publish Docker Image](https://github.com/AhmedPatelDev/LockePortal/actions/workflows/docker.yml/badge.svg)](https://github.com/AhmedPatelDev/LockePortal/actions/workflows/docker.yml)
[![Container Registry](https://img.shields.io/badge/ghcr.io-ahmedpateldev%2Flockeportal-18181b?logo=github)](https://github.com/AhmedPatelDev/LockePortal/pkgs/container/lockeportal)

**LockePortal** is a self-hosted OIDC authentication portal, application & services launcher, operations dashboard, and single-file Caddy reverse-proxy control plane.

Built with plain JavaScript on Next.js App Router, Tailwind CSS, `openid-client` v6, and SQLite (`better-sqlite3`), LockePortal stores all configuration, routes, encrypted credentials, and per-user preferences inside a single SQLite database (`data/lockeportal.db`)—with zero `config.yml` files to hand-edit or keep in sync.

![LockePortal Portal Launcher](docs/screenshots/portal.png)

---

## Key Features

- **OIDC-Native Authentication & Group RBAC**
  - Authorization Code Flow with **PKCE (`S256`)**, `state`, and `nonce` verification via `openid-client` v6.
  - AES-256-GCM encrypted HTTP-only session cookies (`lockeportal_session`) with automatic fallback secret persistence in `./data/.secret` (or `APP_SECRET`).
  - Per-app `allowed_groups` visibility filtering based on your OIDC `groups` claim, plus strict `isAdmin` enforcement across all admin routes and views.
- **100% SQLite-Driven State (No `config.yml`)**
  - All apps, services, dashboard widgets, Caddy routes, OIDC settings, and user preferences live in `./data/lockeportal.db` (WAL mode).
  - Sensitive values (OIDC client secret, service integration API keys/passwords) are encrypted at rest with AES-256-GCM.
  - One-click **JSON Backup Export & Import** in **Settings → Auth & System**.
- **Single-File Caddy Reverse Proxy Control Plane**
  - Manage your Base `Caddyfile` above `# --- MANAGED ROUTES (DO NOT EDIT BELOW THIS LINE) ---` and attach raw Caddy site blocks directly to individual apps/services.
  - Every app save, toggle, clear, or deletion runs an automated **Compile → Validate (`POST /adapt`) → `.bak` Backup → Atomic Write → Live Reload (`POST /load`)** pipeline with automatic rollback on failure and zero ghost routes.
- **Docker Discovery & Background Health Poller**
  - Inspects `/var/run/docker.sock` to provide keyboard-navigable `docker://` container autocomplete (`↑` / `↓` / `Enter` / `Tab` / `Esc`) when configuring health checks.
  - Background poller checks `docker://<container>`, `http(s)://...`, and TCP `host:port` targets every 15 seconds, surfacing live status dots and an offline breakdown.
- **Admin Operations Dashboard**
  - Configurable bento grid with **System Telemetry** (CPU, RAM, Disk, optional NVIDIA GPU via `nvidia-smi`, bars or SVG sparklines), **Service Health Summary**, and **25 built-in service integrations** (Immich, Jellyfin, Radarr, Sonarr, Prowlarr, Bazarr, Tdarr, SABnzbd, qBittorrent, Pi-hole, AdGuard Home, Gluetun, Uptime Kuma, Portainer, Caddy, Backrest, Seerr, Audiobookshelf, Homebox, Mealie, BookOrbit, Home Assistant, Dispatcharr, ESPHome, and Minecraft).
- **Strict User vs. Admin Separation**
  - Every authenticated user can customize their **General** (landing tab, new-tab behavior), **Appearance** (accent color, card density, descriptions, health dots), and **Page Widgets** (Clock, Weather, Search bar) without seeing admin infrastructure controls.

---

## Screenshots

### OIDC Sign-In
Clean, distraction-free dark-mode sign-in card with automatic first-run OIDC setup prompt before configuration.

![LockePortal OIDC Login](docs/screenshots/login.png)

### Portal & Services Launcher
Category-grouped cards filtered by OIDC `groups`, live health indicators, quick `/` search filter + web search fallback, and optional Clock / Weather header widgets.

![LockePortal Portal Launcher](docs/screenshots/portal.png)

### Operations Dashboard *(Admin Only)*
Real-time host telemetry, aggregate service health status, and encrypted server-side service integration widgets with drag-and-drop or arrow reordering.

![LockePortal Operations Dashboard](docs/screenshots/dashboard.png)

### Full-Viewport Control Plane — Apps & Services
Searchable, filterable inventory of Portal apps and Services with a slide-over editor for OIDC group access, `docker://` health checks, and per-app Caddy site blocks.

![LockePortal Apps and Services Manager](docs/screenshots/settings-apps.png)

### Full-Viewport Control Plane — Caddy
Single-file Base `Caddyfile` editor, Admin API connection tester (`http://` or `unix://`), compiled route preview, and live `POST /adapt` + `POST /load` deployment.

![LockePortal Caddy Control Plane](docs/screenshots/settings-caddy.png)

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

### 1. Configure OIDC Authentication
1. Visit `http://localhost:3000` on first boot and click **Configure OIDC Provider** (or navigate directly to `/settings`).
2. Copy the **Redirect / Callback URL** shown at the top of the form:
   ```text
   <your-origin>/api/auth/callback
   ```
   Register this exact URL in your OIDC provider (Authentik, Keycloak, Pocket ID, Authelia, etc.).
3. Enter your **OIDC Issuer URL**, **Client ID**, **Client Secret** (optional for public PKCE clients), **Admin Group** (e.g. `admins`), and **OIDC Scopes** (defaults to `openid profile email groups`).
4. Click **Save OIDC Settings**, then sign in with an account belonging to your configured Admin Group.
   > Once OIDC is configured, `/settings` admin panels and all `/api/admin/*` endpoints require an authenticated session whose `groups` claim includes the configured Admin Group.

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

# Or start offline local mock mode (mock OIDC + Caddy + seeded apps & widgets)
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
