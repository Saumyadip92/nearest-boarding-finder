# Nearest Boarding Finder - Current Project Status

Last updated: 2026-06-11

## Overall Status

The project is now a working full-stack portfolio application.

Approximate readiness:

- Functional app: 90%+
- Public GitHub portfolio polish: 80%+
- Production SaaS readiness: intentionally out of scope for v1

The app is intended to be demonstrated locally through Docker or local dev, not deployed publicly, because the live provider depends on a fragile third-party public endpoint.

## Completed

### Full-Stack Architecture

- Monorepo with `client/` and `server/`.
- React + Vite frontend.
- Express backend with JSON parsing, CORS, route modules, and rate limiting.
- SQLite station database through `sql.js`.
- Root scripts for installing and running both apps.

### Backend Search Engine

- Backend-owned nearest-first search algorithm.
- Strict and corridor candidate modes.
- Haversine distance, bearing, angle difference, and detour filtering.
- Exact boarding station matching.
- Confirmed > RAC > low-WL priority ladder.
- Cluster skip for repeated dead checks in a station cluster.
- Abort handling when the browser disconnects.
- Upstream error budget for live-provider failure.

### Provider And Cache Layer

- Demo provider for deterministic walkthroughs and tests.
- Live ConfirmTkt provider adapter isolated from the core algorithm.
- Cache key based on provider, source, destination, and date.
- Travel class intentionally excluded because provider responses contain class-wise availability.
- Redis support when `REDIS_URL` is configured.
- In-memory LRU fallback when Redis is unavailable.

### Station Dataset And Autocomplete

- Seed script downloads a pinned open railway station dataset.
- SQLite database currently contains 8,697 physical stations.
- Autocomplete defaults to practical long-distance boarding stations only.
- Relevance ranking prioritizes major city terminals, exact codes, and practical boarding stations.
- Exact station lookup route supports saved preferences and direct code recovery.

### Frontend Product Experience

- Setup panel for destination, journey date, class, provider, start location, and scan options.
- Live proof log streamed through Server-Sent Events.
- Result panel with confirmed/RAC/low-WL priority explanation.
- Leaflet map with origin, destination, checked stations, and marker legend.
- Downloadable proof JSON for completed or attempted scans.
- Clear live-provider failure message that recommends retrying or using demo mode.
- Responsive dark UI with desktop and mobile verification screenshots.

### Docker And Local Demo

- Docker Compose defines client, server, and Redis services.
- Client image builds React and serves it through nginx.
- nginx proxies `/api/*` to the backend and disables buffering for SSE.
- Server image seeds the SQLite database during build.

### Tests

- Backend Vitest coverage for:
  - candidate sorting,
  - detour rejection,
  - practical station filtering,
  - fallback priority,
  - cluster skip behavior,
  - autocomplete ranking,
  - API validation,
  - provider/cache behavior.
- Playwright coverage for:
  - Leaflet map rendering,
  - full demo search workflow.

## Verification Record

All items verified on 2026-06-11 before initial commit:

- `npm run install:all` — 0 vulnerabilities.
- `cd server && npm test` — 19/19 tests pass.
- `cd client && npm run build` — clean production build.
- Local dev smoke test — health, frontend, and API confirmed.
- `docker compose up --build` — all three containers built and started.
- `/api/health` through nginx — confirmed.
- `BASE_URL=http://localhost:8080 npx playwright test` — 2/2 pass.
- Git initialized, committed, branch set to `main`.

## Future Enhancements

- Persist shareable proof pages, for example `/proof/:id`.
- Add an admin/health dashboard with cache hit rate, average scan latency, and provider error rate.
- Add SQLite R-Tree or bounding-box prefiltering if station volume grows beyond the current dataset.
- Add provider fallback options if the current live source changes or becomes restricted.
- Add a curated station alias table for more city names and renamed station codes.
