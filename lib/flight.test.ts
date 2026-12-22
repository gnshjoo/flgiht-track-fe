// bun test lib/flight.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { airlineOf, delayLabel, delayTone, headline, iataFlightNumber, routeProgress } from "./flight";
import { messages } from "./messages";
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
const { en, ko } = messages;

test("delay buckets", () => {
  assert.deepEqual([-5, -4, 14, 15, 45].map(delayTone), ["early", "ontime", "ontime", "minor", "major"]);
  assert.equal(delayLabel(4, en), "On time");
  assert.equal(delayLabel(61, en), "1h 1m late");
  assert.equal(delayLabel(4, ko), "정시");
  assert.equal(delayLabel(61, ko), "1시간 1분 지연");
  assert.equal(delayLabel(-60, ko), "1시간 일찍");
});

test("headline follows the leg that matters", () => {
  assert.deepEqual(headline(flight("EnRoute"), now, en), { text: "Lands in 1h 30m, 10m early", tone: "early" });
  assert.deepEqual(headline(flight("Expected"), now, en), { text: "Departs in 11m, 31m late", tone: "minor" });
  assert.equal(headline(flight("CanceledUncertain"), now, en).text, "Canceled");
});

test("headline in Korean", () => {
  assert.equal(headline(flight("EnRoute"), now, ko).text, "착륙까지 1시간 30분, 10분 일찍");
  assert.equal(headline(flight("Expected"), now, ko).text, "출발까지 11분, 31분 지연");
  assert.equal(headline(flight("EnRoute"), Date.parse("2026-12-18T04:49:00Z"), ko).text, "곧 착륙, 10분 일찍");
  assert.equal(headline(flight("CanceledUncertain"), now, ko).text, "결항");
  assert.equal(headline(flight("Diverted"), now, ko).text, "회항");
  assert.equal(headline({ ...flight("Arrived"), arrival: end("2026-12-18T05:00:00Z") }, now, ko).text, "도착, 정시");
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
