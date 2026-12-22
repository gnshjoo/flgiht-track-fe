import type { AircraftInfo, AircraftState, FlightEndpoint, Route } from "@/lib/types";
import { PLANE_PATH } from "@/lib/plane";
import { useI18n } from "@/lib/i18n-context";
import type { Locale } from "@/lib/messages";
import { bestTime, delayMinutes, delayTone, flightLabel, headline, routeProgress, type Tone } from "@/lib/flight";

// Full class names so Tailwind can find them.
const TEXT: Record<Tone, string> = { ontime: "text-ontime", minor: "text-minor", major: "text-major", early: "text-early" };

interface Props {
  aircraft: AircraftState;
  info: AircraftInfo | null | undefined;
  route: Route | null;
  onClose: () => void;
}

export default function FlightPanel({ aircraft: ac, info, route, onClose }: Props) {
  const { locale, t } = useI18n();
  const schedule = route?.schedule;
  // The live feed may only carry the ICAO callsign (KAL892); the schedule knows the IATA number (KE892).
  const title = schedule?.flightNumber.replace(/\s/g, "") || flightLabel(ac);
  const callsign = ac.callsign?.trim();
  const head = schedule ? headline(schedule, Date.now(), t) : null;
  const progress = routeProgress(
    route?.departureAirport ?? null,
    { lat: ac.latitude, lng: ac.longitude },
    route?.arrivalAirport ?? null
  );
  const arrived = schedule?.status === "Arrived";
  const subtitle = schedule?.airline ?? info?.operator;

  return (
    <section
      aria-label={t.flightLabel(title)}
      className="panel absolute z-[1000] bottom-0 inset-x-0 max-h-[58dvh] md:bottom-auto md:right-auto md:top-[84px] md:left-4 md:w-[380px] md:max-h-[calc(100dvh-108px)] overflow-y-auto overscroll-contain scrollbar-thin rounded-t-[14px] md:rounded-[14px] animate-slide-up md:animate-slide-in"
    >
      <header className="sticky top-0 z-10 flex items-start gap-3 px-5 pt-4 pb-3 bg-surface">
        <div className="min-w-0 flex-1">
          <h2 className="text-[26px] font-bold leading-8">
            {title}
            {callsign && callsign !== title && <span className="ml-2 text-[14px] font-normal text-label2">{callsign}</span>}
          </h2>
          <p className="truncate text-[14px] text-label2">{subtitle || t.aircraft}</p>
        </div>
        <button
          onClick={onClose}
          aria-label={t.close}
          className="shrink-0 -mr-2 -mt-1 w-11 h-11 grid place-items-center rounded-[8px] hover:bg-fill/10 text-label2 transition-colors"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <path d="m2 2 10 10M12 2 2 12" />
          </svg>
        </button>
      </header>

      <div className="px-5 pb-[calc(20px+env(safe-area-inset-bottom))] space-y-5">
        {route?.status === "loading" && <p className="text-[14px] text-label2 animate-pulse">{t.loadingPath}</p>}
        {route?.status === "failed" && <p className="text-[14px] text-label2">{t.pathUnavailable}</p>}

        {route?.status === "ready" && (route.departure || route.arrival) && (
          <div>
            {head ? (
              <p className={`mb-3 text-[17px] font-bold tabular-nums ${head.tone ? TEXT[head.tone] : ""}`}>{head.text}</p>
            ) : (
              progress && <p className="mb-3 text-[17px] font-bold tabular-nums">{t.kmToGo(km(progress.leftKm, locale))}</p>
            )}
            <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-4">
              <span className="text-[34px] font-bold leading-none">{route.departure ?? "—"}</span>
              <ProgressLine label={t.routeFlown} fraction={arrived ? 1 : progress?.fraction ?? null} />
              <span className="text-[34px] font-bold leading-none">{route.arrival ?? "—"}</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-4">
              <Endpoint name={schedule?.departure.airportName ?? route.departureAirport?.name} end={schedule?.departure} />
              <Endpoint name={schedule?.arrival.airportName ?? route.arrivalAirport?.name} end={schedule?.arrival} right />
            </div>
            {schedule ? (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Stand title={t.departure} end={schedule.departure} extra={[t.checkIn, schedule.departure.checkInDesk, CHECK_IN]} />
                <Stand title={t.arrival} end={schedule.arrival} extra={[t.baggageBelt, schedule.arrival.baggageBelt, BELT]} />
              </div>
            ) : (
              <p className="mt-4 text-[14px] text-label2">{t.noGateInfo}</p>
            )}
          </div>
        )}

        <details className="group border-t border-line/15 text-[14px]">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between font-bold [&::-webkit-details-marker]:hidden">
            {t.aircraftDetails}
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-label2 transition-transform group-open:rotate-180" aria-hidden>
              <path d="m2 4 4 4 4-4" />
            </svg>
          </summary>
          <dl className="border-t border-line/15 divide-y divide-line/15">
            <Row k={t.altitude} v={unit(ac.altitude, 3.281, "ft", locale)} />
            <Row k={t.groundSpeed} v={unit(ac.velocity, 1.944, "kt", locale)} />
            <Row k={t.verticalSpeed} v={unit(ac.verticalRate, 196.85, "ft/min", locale)} />
            <Row k={t.heading} v={ac.heading === null ? null : `${Math.round(ac.heading)}°`} />
            <Row k={t.model} v={info?.model ?? schedule?.aircraftModel ?? null} />
            <Row k={t.registration} v={info?.registration ?? null} />
            <Row k={t.owner} v={info?.owner ?? null} />
            <Row k={t.built} v={info?.built ?? null} />
            <Row k={t.icao24} v={ac.icao24.toUpperCase()} />
          </dl>
        </details>

        <p className="text-[12px] text-label2">
          {t.positionsSource}
          {schedule && ` ${t.scheduleSource}`}
        </p>
      </div>
    </section>
  );
}

const km = (v: number, locale: Locale) => `${Math.round(v).toLocaleString(locale)} km`;
const unit = (v: number | null, factor: number, suffix: string, locale: Locale) =>
  v === null ? null : `${Math.round(v * factor).toLocaleString(locale)} ${suffix}`;
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

function ProgressLine({ fraction, label }: { fraction: number | null; label: (pct: string) => string }) {
  const pct = `${Math.round((fraction ?? 0) * 100)}%`;
  return (
    <div
      className="relative h-6 mx-3"
      {...(fraction !== null && { role: "img", "aria-label": label(pct) })}
    >
      <svg className="absolute inset-0 w-full h-full overflow-visible" aria-hidden>
        <line x1={pct} x2="100%" y1="50%" y2="50%" strokeWidth="2" strokeDasharray="2 8" strokeLinecap="round" className="stroke-label2" />
        {fraction !== null && <line x1="0" x2={pct} y1="50%" y2="50%" strokeWidth="3" className="stroke-accent" />}
      </svg>
      {fraction !== null && (
        <svg
          viewBox="0 0 32 32"
          className="plane plane-selected absolute top-0 w-6 h-6 -translate-x-1/2 rotate-90"
          style={{ left: pct }}
          aria-hidden
        >
          <path d={PLANE_PATH} />
        </svg>
      )}
    </div>
  );
}

function Endpoint({ name, end, right }: { name?: string | null; end?: FlightEndpoint; right?: boolean }) {
  const { t } = useI18n();
  const best = end && bestTime(end);
  // Runway time is wheels-off/on, not leaving or reaching the gate, so say which one is shown.
  const basis = !end ? null : end.runwayTime ? (right ? t.landed : t.tookOff) : end.revisedTime ? t.estimated : t.scheduled;
  const delay = end ? delayMinutes(end) : null;
  const tone = delayTone(delay);
  return (
    <div className={`min-w-0 ${right ? "text-right" : ""}`}>
      <p className="text-[13px] leading-[18px] text-label2 line-clamp-2">{name}</p>
      {best && (
        <p className="mt-1 text-[20px] font-bold tabular-nums">
          {!!delay && end?.scheduledTime && (
            <s className="mr-1.5 text-[14px] font-normal text-label2">{hhmm(end.scheduledTime)}</s>
          )}
          <span className={tone ? TEXT[tone] : ""}>{hhmm(best)}</span>
        </p>
      )}
      {best && <p className="text-[12px] text-label2">{basis}</p>}
    </div>
  );
}

/** Where to go at the airport: the biggest thing in the panel. */
function Stand({ title, end, extra: [extraLabel, extra, extraIcon] }: { title: string; end: FlightEndpoint; extra: [string, string | null, string] }) {
  const { t } = useI18n();
  return (
    <div className="min-w-0 rounded-[8px] bg-fill/[0.08] px-3.5 py-3">
      <h3 className="text-[13px] text-label2">{title}</h3>
      <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
        {end.terminal && <Big k={t.terminal} v={end.terminal} />}
        <Big k={t.gate} v={end.gate} icon={GATE} />
      </dl>
      {/* Always shown so a missing belt reads as "not announced", not as a broken panel. */}
      <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-label2">
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <Icon d={extraIcon} />
          {extraLabel}
        </span>
        <span className={`whitespace-nowrap font-bold ${extra ? "text-label" : "text-label2/50"}`}>{extra ?? "—"}</span>
      </p>
    </div>
  );
}

function Big({ k, v, icon }: { k: string; v: string | null; icon?: string }) {
  return (
    <div>
      <dt className="flex items-center gap-1 whitespace-nowrap text-[12px] text-label2">
        {icon && <Icon d={icon} />}
        {k}
      </dt>
      <dd className={`whitespace-nowrap text-[36px] font-bold leading-10 tabular-nums ${!v ? "text-label2/50" : ""}`}>{v ?? "—"}</dd>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string | null }) {
  if (!v) return null;
  return (
    <div className="flex justify-between gap-4 py-2.5 text-[14px]">
      <dt className="text-label2 shrink-0">{k}</dt>
      <dd className="text-right tabular-nums">{v}</dd>
    </div>
  );
}

const GATE = "M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M3 21h18M14.5 12.5v.01";
const BELT = "M7 8V6a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v2M5 8h14v9H5zM9 8v9M15 8v9M3 20h18";
const CHECK_IN = "M3 7h18v10H3zM15 7v10M6.5 11h5M6.5 13.5h3";

function Icon({ d }: { d: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden>
      <path d={d} />
    </svg>
  );
}
