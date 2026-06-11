# Nearest Boarding Finder

**React + Express + SQLite railway availability proof engine.**

Nearest Boarding Finder answers one focused question:

> What is the closest practical station I can board from to get a useful train ticket to my destination, and which closer practical stations were checked first?

It is built as a full-stack portfolio project: React frontend, Express backend, SQLite station database, Redis-capable cache, streaming proof logs, demo provider, live provider adapter, Docker orchestration, and automated tests.

![Desktop result](docs/screenshots/desktop-result.png)

[Watch the demo video](docs/demo.webm)

## 30-Second Demo Story

- Pick a destination, date, class, and start location.
- The backend builds practical boarding candidates in nearest-first order.
- The scan streams progress to the browser with Server-Sent Events.
- Confirmed availability wins immediately.
- If confirmed fails, nearest RAC is held as fallback.
- If RAC also fails, nearest low-WL is held as final fallback.
- Every checked station remains visible in the proof log and map.
- The final proof can be downloaded as JSON.

## Architecture

```mermaid
flowchart LR
  Browser["React + Vite UI\nTailwind + Leaflet"] -->|"GET /api/stations"| API["Express API"]
  Browser -->|"POST /api/search\nSSE stream"| API
  API --> DB["SQLite\n8,697 stations"]
  API --> Cache["Redis if available\nLRU fallback"]
  API --> Provider["Provider adapter\nDemo or ConfirmTkt"]
  Provider --> Live["ConfirmTkt public web endpoint"]
```

Key engineering points:

- The browser never calls the live train source directly.
- The search algorithm, provider calls, cache, and proof logic live on the backend.
- Autocomplete returns practical long-distance boarding stations by default, not every physical rail point.
- Demo mode gives a stable walkthrough without depending on the live provider.
- Docker Compose runs nginx, the Node API, and Redis together for a production-like local demo.

## Why It Is Not Publicly Deployed

The live provider uses a public, undocumented ConfirmTkt web endpoint. Public deployment would make that endpoint easy to abuse through this app and could get requests blocked or rate-limited. This repo is designed for:

- local Docker demo,
- recorded walkthroughs,
- interview discussion,
- source-code review.

That is intentional production judgment, not an accidental limitation.

## Tech Stack

- Frontend: React 19, Vite 7, Tailwind CSS 4, Leaflet, lucide-react
- Backend: Node.js, Express 5, Server-Sent Events
- Database: SQLite through `sql.js`
- Cache: Redis when configured, in-memory LRU fallback otherwise
- Tests: Vitest for backend, Playwright for browser flows
- Runtime: Docker Compose with nginx reverse proxy

## Run With Docker

Prerequisite: Docker Desktop must be running.

```bash
docker compose up --build
```

Open:

```text
http://localhost:8080
```

The frontend is served by nginx, `/api/*` is proxied to the backend, and Redis is available to the server through `REDIS_URL`.

## Run Locally For Development

Install dependencies:

```bash
npm run install:all
```

Seed or refresh the station database:

```bash
cd server
npm run seed
```

Start the backend and frontend together from the repo root:

```bash
npm run dev
```

Open:

```text
http://127.0.0.1:5173
```

## Test And Verification

Backend tests:

```bash
cd server
npm test
```

Frontend production build:

```bash
cd client
npm run build
```

Playwright against a running local dev app:

```bash
cd client
npx playwright test
```

Playwright against Docker:

```bash
cd client
$env:BASE_URL="http://localhost:8080"
npx playwright test
```

## API Surface

- `GET /api/health`
- `GET /api/stations?q=Delhi&limit=8`
- `GET /api/stations/:code`
- `POST /api/search`

`GET /api/stations` defaults to practical station results. For debugging only, pass:

```text
?practicalOnly=false
```

## Current Limitations

- "Nearest" means nearest among practical long-distance boarding stations after filtering, not every halt, cabin, yard, or operational rail point.
- The proof is limited by the selected candidate limit and the station dataset quality.
- Live availability depends on a third-party public endpoint that can change or fail.
- The live source may return cached availability data.
- Demo mode is deterministic and intended for interviews, tests, and walkthroughs.

## Portfolio Talking Points

- Nearest-first algorithm with detour filtering and exact boarding-station matching.
- Server-side SSE stream for long-running scans.
- Provider abstraction isolates a fragile upstream source.
- Redis-compatible cache with LRU fallback.
- SQLite seed pipeline from a pinned open dataset.
- Dockerized local demo with nginx proxying and SSE buffering disabled.
- Tests cover algorithm behavior, station ranking, API validation, provider cache behavior, and browser workflow.

## Screenshots

![Mobile result](docs/screenshots/mobile-result.png)
