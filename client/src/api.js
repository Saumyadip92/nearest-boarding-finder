// The only module that talks to the backend.
//
// Two jobs:
//   searchStations(query)  -> GET /api/stations?q=...   (autocomplete)
//   runSearch(params, ...)  -> POST /api/search          (SSE stream)
//
// Everything else in the client is pure UI now. The algorithm, the provider,
// the cache, and the station database all live on the server.

// --- Autocomplete ---------------------------------------------------------

export async function searchStations(query) {
  if (!query || query.trim().length < 2) return [];
  const res = await fetch(`/api/stations?q=${encodeURIComponent(query.trim())}&limit=8`);
  if (!res.ok) throw new Error(`stations lookup failed: HTTP ${res.status}`);
  const data = await res.json();
  return data.stations || [];
}

export async function getStationByCode(code) {
  const res = await fetch(`/api/stations/${encodeURIComponent(code)}`);
  if (!res.ok) return null;
  const data = await res.json();
  return data.station || null;
}

// --- Streaming search -----------------------------------------------------

// runSearch sends the search params as a POST body and reads the Server-Sent
// Events stream the server writes back. For every event in the stream it calls
// onEvent(event). It resolves when the stream ends and rejects on network
// failure or abort.
//
// WHY a manual reader instead of the browser's EventSource?
// EventSource can only do GET requests. We need a POST body (location, options),
// so we use fetch() + a ReadableStream reader and parse the "data:" frames
// ourselves. The wire format is simple: each event is "data: <json>\n\n".
export async function runSearch(params, onEvent, signal) {
  const res = await fetch("/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    signal,
  });

  if (!res.ok) {
    // Validation errors and rate-limit responses come back as JSON, not a stream.
    let message = `search failed: HTTP ${res.status}`;
    try {
      const err = await res.json();
      if (err?.error) message = err.error;
    } catch {
      // ignore parse failure, keep generic message
    }
    throw new Error(message);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  // Read the stream chunk by chunk. Chunks don't align to event boundaries,
  // so we accumulate into `buffer` and split off complete events (terminated
  // by a blank line "\n\n") as they become available.
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    let separatorIndex;
    while ((separatorIndex = buffer.indexOf("\n\n")) !== -1) {
      const rawEvent = buffer.slice(0, separatorIndex);
      buffer = buffer.slice(separatorIndex + 2);

      // Each event may have multiple "data:" lines; we only ever send one.
      const dataLine = rawEvent
        .split("\n")
        .find((line) => line.startsWith("data:"));
      if (!dataLine) continue;

      const json = dataLine.slice("data:".length).trim();
      if (!json) continue;

      try {
        const event = JSON.parse(json);
        onEvent(event);
      } catch {
        // Ignore malformed frame; keep reading.
      }
    }
  }
}
