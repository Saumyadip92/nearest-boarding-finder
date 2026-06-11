# Code Changelog

This document tracks all code changes made during the implementation of the Nearest Boarding Finder flagship features.

## Stage 5: Leaflet Map Visualization

- `client/package.json`: Installed `leaflet` and `react-leaflet`.
- `client/src/index.css`: Added Leaflet CSS overrides for dark theme. Styled `.leaflet-container` and custom dark popups.
- `client/src/components/MapPanel.jsx`: Created a new map component using `MapContainer`. Handles dynamic re-centering. Renders origin, destination, and dynamically color-coded checked stations using `reports` array.
- `client/src/main.jsx`: Imported `MapPanel` and placed it full-width at the bottom of the grid.
- `client/tests/map.spec.js`: Created a Playwright test to verify that the map renders without errors.

## Stage 6: Docker Orchestration & Redis

*(Execution complete)*

- `docker-compose.yml`: Created master orchestration file defining `redis`, `server`, and `client` services (backend port mapping removed for security & conflict avoidance).
- `server/Dockerfile`: Created Node.js 22 alpine image for the backend, running `npm run seed` during build and starting the Express server.
- `client/Dockerfile`: Created multi-stage build using Node.js 22 alpine for building the React app and NGINX alpine for serving the built assets.
- `client/nginx.conf`: Created custom NGINX configuration to serve static files on port 80 and proxy `/api/` requests to the backend (with SSE buffering disabled).
- `.dockerignore`: Added to both `client/` and `server/` to exclude `node_modules` and other unnecessary artifacts from images.

## Stage 7: Algorithm Tests

- `server/package.json`: Installed `vitest` as a dev dependency and added `"test": "vitest run"` and `"test:watch": "vitest"` scripts.
- `server/tests/searchEngine.spec.js`: Created a comprehensive test suite to mathematically prove the correctness of the search algorithm. It covers:
  - Nearest-first station sorting.
  - Rejecting massive detour stations (e.g. NJP for Delhi to Chennai).
  - Proper fallback ladder prioritization (Confirmed > RAC > Low-WL > High-WL).
  - Cluster skipping integrity and API call reductions.

## Stage 8: Larger Station Database

- `server/src/seed.js`: Completely rewritten to dynamically download the full Indian Railways dataset from an open-source GitHub repository (`datameet/railways`).
  - Implemented reproducible builds by pinning the download URL to a specific commit (`e0c538a`).
  - Added robust offline caching logic: downloaded data is cached to `server/data/sources/stations.geojson`. Subsequent runs use the cache unless `--refresh` is passed.
  - Implemented data sanitization: filtered out 293 administrative nodes (missing GPS coordinates) and successfully seeded the SQLite database with **8,697 physical stations** (up from 142).

## Stage 9: Flagship GitHub Readiness

- `README.md`: Rewritten as a public portfolio README with problem statement, architecture diagram, Docker/local setup, API surface, limitations, and screenshots.
- `PROGRESS.md`: Replaced stale stage notes with current completion status and remaining push checklist.
- `LICENSE` and `.env.example`: Added repository hygiene files for public GitHub readiness.
- `docs/`: Added desktop/mobile result screenshots and a short `demo.webm` walkthrough for the README.
- `client/src/components/MapPanel.jsx`: Added a compact marker legend for origin, destination, confirmed, RAC, low-WL, failed, and skipped states.
- `client/src/components/ResultPanel.jsx`: Added downloadable proof JSON and clearer live-provider failure copy.
- `server/src/index.js`: Exported the Express app factory so HTTP routes can be tested without changing runtime behavior.
- `server/tests/api.spec.js` and `server/tests/providerCache.spec.js`: Added API and provider/cache coverage.
- `client/tests/map.spec.js`: Expanded Playwright coverage to run a full demo search and assert result/map evidence.
