// Regenerates lib/airlines.json from the backend's OpenFlights table:
//   node scripts/gen-airlines.mjs ../flight-track/src/main/resources/openflights/iata_airlines.csv
import { readFileSync, writeFileSync } from "node:fs";

const [, , csvPath] = process.argv;
if (!csvPath) throw new Error("usage: node scripts/gen-airlines.mjs <iata_airlines.csv>");

const byIcao = {};
for (const line of readFileSync(csvPath, "utf8").split("\n").slice(1)) {
  const [iata, icao, name] = line.split("^").map((c) => c?.trim());
  if (iata && icao && name) byIcao[icao] = [iata, name];
}
writeFileSync(new URL("../lib/airlines.json", import.meta.url), JSON.stringify(byIcao) + "\n");
console.log(`${Object.keys(byIcao).length} airlines`);
