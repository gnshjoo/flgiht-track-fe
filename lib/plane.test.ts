// bun test lib/plane.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { aircraftKind } from "./plane";

test("ICAO type codes map to the silhouette family", () => {
  const cases: Record<string, string> = {
    B744: "heavy", A388: "heavy", A333: "heavy", B789: "heavy", B77W: "heavy", A359: "heavy",
    B752: "jet", B738: "jet", B38M: "jet", A320: "jet", A21N: "jet", A319: "jet",
    E190: "regional", E75L: "regional", CRJ9: "regional", BCS3: "regional",
    AT76: "prop", DH8D: "prop",
    C172: "light", PA28: "light", SR22: "light",
    H60: "heli", EC35: "heli", S76: "heli", A139: "heli", AS50: "heli", B06: "heli",
    TWR: "jet",
  };
  for (const [type, kind] of Object.entries(cases)) assert.equal(aircraftKind(type), kind, type);
  assert.equal(aircraftKind(null), "jet");
});
