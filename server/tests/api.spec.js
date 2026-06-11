import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/index.js";
import { initDb } from "../src/db.js";

describe("API routes", () => {
  let server;
  let baseUrl;

  beforeAll(async () => {
    await initDb();
    server = createApp().listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  it("returns ranked practical station autocomplete results", async () => {
    const response = await fetch(`${baseUrl}/api/stations?q=Delhi&limit=6`);
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.stations[0]).toMatchObject({
      code: "NDLS",
      name: "NEW DELHI",
    });
  });

  it("looks up station codes case-insensitively", async () => {
    const response = await fetch(`${baseUrl}/api/stations/ndls`);
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.station).toMatchObject({
      code: "NDLS",
      name: "NEW DELHI",
    });
  });

  it.each([
    ["destination", { date: "2026-10-10", location: { lat: 28.6, lng: 77.2 } }],
    ["date", { destination: "ERS", location: { lat: 28.6, lng: 77.2 } }],
    ["location", { destination: "ERS", date: "2026-10-10" }],
  ])("rejects missing %s before opening the search stream", async (_field, body) => {
    const response = await fetch(`${baseUrl}/api/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.error).toBeTruthy();
  });
});
