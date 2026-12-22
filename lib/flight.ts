import airlines from "./airlines.json";
import type { AircraftState, AirportPoint, FlightEndpoint, FlightSchedule } from "./types";

// Delay buckets match Contrail's FlightStatus.punctuality.
export type Tone = "ontime" | "minor" | "major" | "early";

const MIN = 60_000;

const AIRLINES = airlines as unknown as Record<string, [iata: string, name: string]>;
const CALLSIGN = /^([A-Z]{3})0*([1-9]\d{0,3})$/;

/** Airline behind an ICAO callsign prefix (KAL892 → Korean Air, KE). */
export function airlineOf(callsign: string | null | undefined): { iata: string; name: string } | null {
  const hit = AIRLINES[callsign?.trim().slice(0, 3).toUpperCase() ?? ""];
  return hit ? { iata: hit[0], name: hit[1] } : null;
}

/** KAL053 → KE53. Callsigns with letters after the number (BAW12X) are not flight numbers. */
export function iataFlightNumber(callsign: string | null | undefined): string | null {
  const m = CALLSIGN.exec(callsign?.trim().toUpperCase() ?? "");
  const airline = m && AIRLINES[m[1]];
  return airline ? airline[0] + m[2] : null;
}

/** IATA flight number (KE123) when known; charters and private flights only have a callsign. */
export const flightLabel = (ac: AircraftState) =>
  ac.flightNumber || iataFlightNumber(ac.callsign) || ac.callsign?.trim() || ac.icao24.toUpperCase();

export const bestTime = (e: FlightEndpoint) => e.runwayTime ?? e.revisedTime ?? e.scheduledTime;

export function delayMinutes(e: FlightEndpoint): number | null {
  const best = bestTime(e);
  if (!best || !e.scheduledTime) return null;
  return Math.round((Date.parse(best) - Date.parse(e.scheduledTime)) / MIN);
}

export function delayTone(delay: number | null): Tone | null {
  if (delay === null) return null;
  if (delay >= 45) return "major";
  if (delay >= 15) return "minor";
  return delay <= -5 ? "early" : "ontime";
}

export function delayLabel(delay: number): string {
  if (Math.abs(delay) < 5) return "On time";
  return `${duration(Math.abs(delay))} ${delay > 0 ? "late" : "early"}`;
}

export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function headline(s: FlightSchedule, now: number): { text: string; tone: Tone | null } {
  if (s.status.startsWith("Canceled")) return { text: "Canceled", tone: "major" };
  if (s.status === "Diverted") return { text: "Diverted", tone: "major" };

  const departed = ["Departed", "EnRoute", "Approaching", "Arrived"].includes(s.status);
  const end = departed ? s.arrival : s.departure;
  const best = bestTime(end);
  const delay = delayMinutes(end);
  const left = best ? Math.round((Date.parse(best) - now) / MIN) : null;
  const what =
    s.status === "Arrived"
      ? "Arrived"
      : left === null
        ? departed ? "En route" : "Scheduled"
        : left < 2
          ? departed ? "Landing soon" : "Departing soon"
          : `${departed ? "Lands" : "Departs"} in ${duration(left)}`;
  return { text: delay === null ? what : `${what}, ${delayLabel(delay).toLowerCase()}`, tone: delayTone(delay) };
}

type Point = Pick<AirportPoint, "lat" | "lng">;

export function distanceKm(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function routeProgress(dep: Point | null, cur: Point, arr: Point | null) {
  if (!arr) return null;
  const leftKm = distanceKm(cur, arr);
  if (!dep) return { leftKm, fraction: null };
  const flown = distanceKm(dep, cur);
  return { leftKm, fraction: flown + leftKm > 0 ? flown / (flown + leftKm) : 0 };
}
