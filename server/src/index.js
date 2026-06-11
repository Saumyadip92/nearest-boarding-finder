// Server entry point and Express app factory.
//
// Runtime behavior stays simple: initialize the SQLite database, mount API
// routes, and listen on PORT. The exported createApp/app functions let tests
// exercise real HTTP routes without starting the production listener.

import express from "express";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { fileURLToPath } from "url";
import { stationsRouter } from "./routes/stations.js";
import { searchRouter } from "./routes/search.js";
import { initDb } from "./db.js";

const PORT = process.env.PORT || 3001;

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  const searchLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many search requests. Try again in a minute." },
  });

  app.use("/api/stations", stationsRouter);
  app.use("/api/search", searchLimiter, searchRouter);

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  return app;
}

export const app = createApp();

export async function start() {
  await initDb();
  app.listen(PORT, () => {
    console.log(`[server] listening on http://localhost:${PORT}`);
    console.log(`[server] health check: http://localhost:${PORT}/api/health`);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  start().catch((err) => {
    console.error("[server] failed to start:", err);
    process.exit(1);
  });
}
