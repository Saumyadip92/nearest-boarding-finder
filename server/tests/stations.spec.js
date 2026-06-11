import { beforeAll, describe, expect, it } from "vitest";
import { getStationByCode, initDb, searchStations } from "../src/db.js";

describe("station autocomplete", () => {
  beforeAll(async () => {
    await initDb();
  });

  it("ranks Delhi terminal stations ahead of local matches", () => {
    const codes = searchStations("Delhi", 8).map((station) => station.code);

    expect(codes.slice(0, 2)).toEqual(["NDLS", "DLI"]);
    expect(codes).toContain("NZM");
    expect(codes).not.toContain("CNKP");
    expect(codes).not.toContain("DLPI");
  });

  it("keeps metro hub stations visible even when the station name omits the city", () => {
    const codes = searchStations("Mumbai", 8).map((station) => station.code);

    expect(codes[0]).toBe("CSTM");
    expect(codes).toContain("LTT");
  });

  it("supports case-insensitive exact code lookup", () => {
    expect(getStationByCode("ndls")).toMatchObject({
      code: "NDLS",
      name: "NEW DELHI",
    });
  });
});
