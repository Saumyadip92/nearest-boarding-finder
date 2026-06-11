// Seed script — populates the SQLite database with full Indian Railways station data.
//
// Run with: npm run seed (from the server/ directory)
// Run with: npm run seed -- --refresh (to force redownload)
//
// This reads the station list from a pinned open-source GeoJSON dataset,
// saves a cached copy locally, and inserts each valid row into the stations table.
// It's idempotent — running it again replaces existing data.

import initSqlJs from "sql.js";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dirname, "..", "data", "stations.db");
const DATA_DIR = join(__dirname, "..", "data");
const SOURCES_DIR = join(DATA_DIR, "sources");
const CACHE_FILE = join(SOURCES_DIR, "stations.geojson");

// We pin to a specific commit so that builds are reproducible.
const PINNED_COMMIT = "e0c538a1e41ae5eace454d2818902e1065608e16";
const DOWNLOAD_URL = `https://raw.githubusercontent.com/datameet/railways/${PINNED_COMMIT}/stations.json`;

async function fetchDataset(forceRefresh) {
  if (!existsSync(SOURCES_DIR)) {
    mkdirSync(SOURCES_DIR, { recursive: true });
  }

  // 1. If we shouldn't force refresh, try to read from local cache first
  if (!forceRefresh && existsSync(CACHE_FILE)) {
    console.log(`[seed] Loading dataset from local cache: ${CACHE_FILE}`);
    return JSON.parse(readFileSync(CACHE_FILE, "utf-8"));
  }

  // 2. Try to download from the network
  console.log(`[seed] Downloading dataset from ${DOWNLOAD_URL}...`);
  try {
    const response = await fetch(DOWNLOAD_URL);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }
    const data = await response.json();
    
    // Save to local cache
    writeFileSync(CACHE_FILE, JSON.stringify(data, null, 2), "utf-8");
    console.log(`[seed] Download successful. Cached to ${CACHE_FILE}`);
    return data;
  } catch (error) {
    console.warn(`[seed] Network download failed: ${error.message}`);
    
    // 3. Fallback to cache if network failed but cache exists
    if (existsSync(CACHE_FILE)) {
      console.log(`[seed] Falling back to existing local cache: ${CACHE_FILE}`);
      return JSON.parse(readFileSync(CACHE_FILE, "utf-8"));
    }
    
    // 4. Fatal error
    throw new Error("Download failed and no local cache exists. Cannot proceed.");
  }
}

async function seed() {
  const forceRefresh = process.argv.includes("--refresh");
  
  const geojson = await fetchDataset(forceRefresh);
  const features = geojson.features || [];
  
  console.log(`[seed] Dataset loaded. Total raw features: ${features.length}`);
  
  // Filter valid stations
  const stations = [];
  let skippedNoGeometry = 0;
  let skippedNoCode = 0;

  for (const feature of features) {
    const props = feature.properties || {};
    const geom = feature.geometry;

    if (!geom || !geom.coordinates || geom.coordinates.length < 2) {
      skippedNoGeometry++;
      continue;
    }

    if (!props.code || !props.name) {
      skippedNoCode++;
      continue;
    }

    stations.push({
      code: props.code.trim().toUpperCase(),
      name: props.name.trim(),
      state: props.state ? props.state.trim() : "Unknown",
      lat: geom.coordinates[1],
      lng: geom.coordinates[0]
    });
  }

  console.log(`[seed] Filtering complete.`);
  console.log(`       - Skipped (no geometry): ${skippedNoGeometry}`);
  console.log(`       - Skipped (no code/name): ${skippedNoCode}`);
  console.log(`       - Valid stations kept: ${stations.length}`);

  if (stations.length === 0) {
    throw new Error("No valid stations found after filtering!");
  }

  // Initialize SQLite
  const SQL = await initSqlJs();
  const db = new SQL.Database(); // Always start fresh

  db.run(`
    CREATE TABLE IF NOT EXISTS stations (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      state TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_stations_name ON stations(name)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_stations_state ON stations(state)`);

  const insert = db.prepare(
    "INSERT OR REPLACE INTO stations (code, name, state, lat, lng) VALUES (?, ?, ?, ?, ?)"
  );

  let inserted = 0;
  for (const s of stations) {
    try {
      insert.run([s.code, s.name, s.state, s.lat, s.lng]);
      inserted++;
    } catch (err) {
      console.warn(`[seed] Failed to insert ${s.code}: ${err.message}`);
    }
  }
  insert.free();

  const data = db.export();
  writeFileSync(DB_PATH, Buffer.from(data));
  console.log(`[seed] Successfully wrote ${inserted} stations to ${DB_PATH}`);
  db.close();
}

seed().catch((err) => {
  console.error("\n[seed] FATAL ERROR:", err.message);
  process.exit(1);
});
