// POST /api/search  — streams the nearest-first scan as Server-Sent Events.
//
// Why SSE here:
// The scan checks stations one by one over several seconds. We want the
// browser to see each result the instant it happens, not wait for the whole
// thing. SSE keeps the HTTP response open and writes one "data:" message per
// event. The browser reads them as a stream and updates the UI live.
//
// Request body (JSON):
//   {
//     destination: "ERS",            // station code
//     date: "2026-06-15",            // yyyy-mm-dd
//     travelClass: "SL",
//     location: { lat, lng },
//     provider: "live" | "demo",
//     options: { candidateMode, maxStations, lowWlLimit, delayMs,
//                allowNearbyDestination, cacheTtlMin, forceFresh,
//                clusterSkipThreshold }
//   }

import { Router } from "express";
import { getStationByCode } from "../db.js";
import { runNearestSearch } from "../lib/searchEngine.js";

export const searchRouter = Router();

searchRouter.post("/", async (req, res) => {
  const { destination, date, travelClass, location, provider, options } = req.body || {};

  // --- Validate before opening the stream ---
  if (!destination) return res.status(400).json({ error: "destination is required" });
  if (!date) return res.status(400).json({ error: "date is required" });
  if (!location || typeof location.lat !== "number" || typeof location.lng !== "number") {
    return res.status(400).json({ error: "location { lat, lng } is required" });
  }

  const destStation = getStationByCode(destination);
  if (!destStation) {
    return res.status(404).json({ error: `Unknown destination code: ${destination}` });
  }

  // --- Open the SSE stream ---
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    // Disable proxy buffering (nginx) so events flush immediately.
    "X-Accel-Buffering": "no",
  });

  // Each event becomes one SSE message: "data: <json>\n\n".
  const emit = (event) => {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  // If the client closes the tab/connection, abort the scan so we stop
  // calling the upstream provider for a browser that's no longer listening.
  const abortController = new AbortController();
  req.on("close", () => abortController.abort());

  const opts = options || {};
  const cacheTtlMin = opts.cacheTtlMin ?? 5;

  try {
    await runNearestSearch({
      destination: destStation,
      travelDate: date,
      travelClass: travelClass || "SL",
      provider: provider === "demo" ? "demo" : "live",
      userLocation: { lat: location.lat, lng: location.lng },
      candidateMode: opts.candidateMode || "strict",
      maxStations: opts.maxStations || 80,
      lowWlLimit: opts.lowWlLimit || 10,
      delayMs: opts.delayMs ?? 450,
      allowNearbyDestination: opts.allowNearbyDestination ?? true,
      cacheTtlMs: cacheTtlMin * 60 * 1000,
      forceFresh: Boolean(opts.forceFresh),
      clusterSkipThreshold: opts.clusterSkipThreshold ?? 3,
      signal: abortController.signal,
      emit,
    });
  } catch (error) {
    emit({ type: "log", level: "error", text: `Server error: ${error.message}` });
    emit({ type: "done", result: null, reports: [], fallbacks: { rac: null, lowWl: null }, abortedReason: "server-error" });
  } finally {
    res.end();
  }
});
