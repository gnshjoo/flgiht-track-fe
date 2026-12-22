// bun test lib/flight.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { airlineOf, delayLabel, delayTone, headline, iataFlightNumber, routeProgress } from "./flight";
import type { FlightEndpoint, FlightSchedule } from "./types";

const end = (scheduledTime: string | null, revisedTime: string | null = null) =>
  ({ scheduledTime, revisedTime, runwayTime: null }) as FlightEndpoint;
const flight = (status: string) =>
  ({
    status,
    departure: end("2026-12-18T03:00:00Z", "2026-12-18T03:31:00Z"),
    arrival: end("2026-12-18T05:00:00Z", "2026-12-18T04:50:00Z"),
  }) as FlightSchedule;
const now = Date.parse("2026-12-18T03:20:00Z");

test("delay buckets", () => {
  assert.deepEqual([-5, -4, 14, 15, 45].map(delayTone), ["early", "ontime", "ontime", "minor", "major"]);
  assert.equal(delayLabel(4), "On time");
  assert.equal(delayLabel(61), "1h 1m late");
});

test("headline follows the leg that matters", () => {
  assert.deepEqual(headline(flight("EnRoute"), now), { text: "Lands in 1h 30m, 10m early", tone: "early" });
  assert.deepEqual(headline(flight("Expected"), now), { text: "Departs in 11m, 31m late", tone: "minor" });
  assert.equal(headline(flight("CanceledUncertain"), now).text, "Canceled");
});

test("progress across the date line", () => {
  const p = routeProgress({ lat: 0, lng: 170 }, { lat: 0, lng: 180 }, { lat: 0, lng: -170 });
  assert.ok(Math.abs(p!.fraction! - 0.5) < 1e-9);
  assert.equal(routeProgress(null, { lat: 0, lng: 0 }, null), null);
});

test("callsigns become IATA flight numbers", () => {
  assert.equal(iataFlightNumber("KAL053 "), "KE53");
  assert.equal(iataFlightNumber("AAR8231"), "OZ8231");
  assert.equal(iataFlightNumber("BAW12X"), null);
  assert.equal(iataFlightNumber("N123AB"), null);
  assert.deepEqual(airlineOf("JNA842"), { iata: "LJ", name: "Jin Air" });
});
