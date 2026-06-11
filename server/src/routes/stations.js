// GET /api/stations?q=ernakulam&limit=10
//
// This endpoint replaces the frontend's hardcoded station list.
// The frontend will call this for autocomplete suggestions.
//
// WHY a separate endpoint instead of shipping all 8000 stations to the browser?
// - 8000 stations × ~100 bytes each = ~800KB of JSON. Too heavy for initial load.
// - Autocomplete only needs 8-10 results at a time.
// - The database can do the filtering faster than JavaScript in the browser.
// - Later you can add fuzzy matching, phonetic search, etc. server-side.

import { Router } from "express";
import { searchStations, getAllStations, getStationByCode } from "../db.js";

export const stationsRouter = Router();

stationsRouter.get("/", (req, res) => {
  const { q, limit, all, practicalOnly } = req.query;

  // If ?all=true, return the full station list (used by the search algorithm
  // to build candidates). This is fine for 130 stations; when we have 8000+
  // we'll add spatial filtering server-side.
  if (all === "true") {
    const stations = getAllStations();
    return res.json({ stations });
  }

  if (!q || q.trim().length < 2) {
    return res.json({ stations: [] });
  }

  const results = searchStations(q.trim(), Number(limit) || 10, {
    practicalOnly: practicalOnly !== "false",
  });
  res.json({ stations: results });
});

stationsRouter.get("/:code", (req, res) => {
  const station = getStationByCode(req.params.code);
  if (!station) {
    return res.status(404).json({ error: `Unknown station code: ${req.params.code}` });
  }
  return res.json({ station });
});
