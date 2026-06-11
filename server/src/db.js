// Database layer using sql.js (SQLite compiled to WASM).
//
// WHY SQLite?
// - Zero infrastructure. No separate database server.
// - A single .db file holds all station data. Ships with the project.
// - Read-only workload (station lookups) is SQLite's sweet spot.
// - In Docker, the .db file is baked into the image. No volume mounts needed.
//
// WHY sql.js instead of better-sqlite3?
// - sql.js needs no native compilation (no node-gyp, no C++ toolchain).
// - Same SQL engine, same queries. Just runs in WASM instead of native.
// - Trade-off: slightly slower for huge datasets. For 8000 rows, irrelevant.
//
// The db module exports:
// - initDb() — loads or creates the database file
// - getDb() — returns the initialized database instance
// - searchStations(query, limit) — fuzzy station search
// - getAllStations() — returns every station (for candidate building)
// - getStationByCode(code) — single station lookup

import initSqlJs from "sql.js";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { getBoardingStationScore, isLikelyBoardingStation } from "./lib/majorStations.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dirname, "..", "data", "stations.db");

let db = null;

const CITY_HUB_CODES = {
  DELHI: ["NDLS", "DLI", "NZM", "ANVT", "DEE"],
  MUMBAI: ["CSTM", "CSMT", "LTT", "BCT", "BDTS", "DR"],
  CHENNAI: ["MAS", "MS"],
  KOLKATA: ["HWH", "SDAH", "KOAA"],
  HOWRAH: ["HWH", "SDAH", "KOAA"],
  BENGALURU: ["SBC", "YPR", "BNC"],
  BANGALORE: ["SBC", "YPR", "BNC"],
  HYDERABAD: ["HYB", "SC", "KCG"],
  SECUNDERABAD: ["SC", "HYB", "KCG"],
  ERNAKULAM: ["ERS", "ERN"],
  KOCHI: ["ERS", "ERN"],
  PUNE: ["PUNE"],
};

export async function initDb() {
  const SQL = await initSqlJs();

  if (existsSync(DB_PATH)) {
    const buffer = readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
    console.log("[db] loaded existing database from", DB_PATH);
  } else {
    db = new SQL.Database();
    createSchema();
    console.log("[db] created new empty database at", DB_PATH);
    persist();
  }

  const count = db.exec("SELECT COUNT(*) as c FROM stations")[0]?.values[0][0] || 0;
  console.log(`[db] ${count} stations in database`);
}

export function getDb() {
  if (!db) throw new Error("Database not initialized. Call initDb() first.");
  return db;
}

function createSchema() {
  db.run(`
    CREATE TABLE IF NOT EXISTS stations (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      state TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL
    )
  `);
  // Index for text search
  db.run(`CREATE INDEX IF NOT EXISTS idx_stations_name ON stations(name)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_stations_state ON stations(state)`);
}

export function persist() {
  const data = db.export();
  const buffer = Buffer.from(data);
  writeFileSync(DB_PATH, buffer);
}

export function searchStations(query, limit = 10, options = {}) {
  if (!query || query.trim().length < 2) return [];
  const { practicalOnly = true } = options;
  const cleanQuery = query.trim();
  const q = `%${cleanQuery}%`;
  const stmt = db.prepare(`
    SELECT code, name, state, lat, lng FROM stations
    WHERE code LIKE ? OR name LIKE ? OR state LIKE ?
  `);
  stmt.bind([q, q, q]);

  const results = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();

  for (const code of getCityHubCodes(cleanQuery)) {
    if (results.some((station) => station.code === code)) continue;
    const station = getStationByCode(code);
    if (station) results.push(station);
  }

  return results
    .map((station) => ({
      ...station,
      boardingScore: getBoardingStationScore(station),
      relevanceScore: getStationSearchScore(station, cleanQuery),
    }))
    .filter((station) => station.relevanceScore > 0)
    .filter((station) => !practicalOnly || isLikelyBoardingStation(station))
    .sort((a, b) =>
      b.relevanceScore - a.relevanceScore ||
      b.boardingScore - a.boardingScore ||
      a.name.localeCompare(b.name),
    )
    .slice(0, limit)
    .map(({ boardingScore, relevanceScore, ...station }) => station);
}

export function getAllStations() {
  const results = db.exec("SELECT code, name, state, lat, lng FROM stations");
  if (!results.length) return [];
  const columns = results[0].columns;
  return results[0].values.map((row) => {
    const obj = {};
    columns.forEach((col, i) => { obj[col] = row[i]; });
    return obj;
  });
}

export function getStationByCode(code) {
  const stmt = db.prepare("SELECT code, name, state, lat, lng FROM stations WHERE code = ?");
  stmt.bind([String(code || "").trim().toUpperCase()]);
  let result = null;
  if (stmt.step()) {
    result = stmt.getAsObject();
  }
  stmt.free();
  return result;
}

function getStationSearchScore(station, query) {
  const q = normalize(query);
  const compactQ = q.replace(/\s+/g, "");
  const code = normalize(station.code);
  const name = normalize(station.name);
  const state = normalize(station.state);
  const boardingScore = getBoardingStationScore(station);
  const nameWords = name.split(" ").filter(Boolean);

  let score = 0;

  if (code === compactQ) score += 10000;
  else if (code.startsWith(compactQ)) score += 8500;

  if (name === q) score += 7500;
  else if (name.endsWith(` ${q}`)) score += 6800;
  else if (name.startsWith(q)) score += 6500;
  else if (nameWords.some((word) => word === q)) score += 5600;
  else if (nameWords.some((word) => word.startsWith(q))) score += 4700;
  else if (name.includes(q)) score += 3600;

  if (state === q) score += 1600;
  else if (state.startsWith(q)) score += 1000;
  else if (state.includes(q)) score += 650;

  const cityHubBoost = getCityHubBoost(code, q);
  if (score === 0 && cityHubBoost === 0) return 0;
  return score + boardingScore * 8 + cityHubBoost;
}

function normalize(value) {
  return String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

function getCityHubBoost(code, query) {
  const codes = getCityHubCodes(query);
  const index = codes.indexOf(code);
  if (index === -1) return 0;
    return 12000 - index * 2000;
}

function getCityHubCodes(query) {
  const q = normalize(query);
  if (q.length < 3) return [];

  for (const [city, codes] of Object.entries(CITY_HUB_CODES)) {
    if (city === q || city.startsWith(q)) return codes;
  }

  return [];
}
