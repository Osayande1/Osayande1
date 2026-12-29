import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { placeLabel } from "./data";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
const FIELDS = actionFields<typeof Actions>();
import { ErrorLine, Panel, errMsg, ghostBtn, inputCls, labelCls, primaryBtn } from "./ui";

export type WeatherData = ApiResponse<typeof api, "getProjectWeather">;

const fmt = (value: number | null | undefined, digits = 0, suffix = "") =>
  value == null ? "Not reported" : `${value.toFixed(digits)}${suffix}`;
/* Imperial equivalents, shown only for imperial-unit projects (US, Liberia,
   Myanmar). The source data stays metric; these are conversions of it. */
const toF = (c: number | null | undefined) => c == null ? null : (c * 9) / 5 + 32;
const toMph = (kmh: number | null | undefined) => kmh == null ? null : kmh * 0.621371;
const toIn = (mm: number | null | undefined) => mm == null ? null : mm / 25.4;
const isImperial = (data: WeatherData) => data.project.unitSystem === "imperial";
const impTemp = (data: WeatherData, c: number | null | undefined, digits = 1) =>
  isImperial(data) && c != null ? ` (${fmt(toF(c), digits, "°F")})` : "";
const impSpeed = (data: WeatherData, kmh: number | null | undefined, digits = 0) =>
  isImperial(data) && kmh != null ? ` (${fmt(toMph(kmh), digits, " mph")})` : "";
const impRain = (data: WeatherData, mm: number | null | undefined, digits = 2) =>
  isImperial(data) && mm != null ? ` (${fmt(toIn(mm), digits, " in")})` : "";
const dateTime = (value: string | null | undefined) => {
  if (!value) return "not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};
const localTime = (value: string) => value ? value.replace("T", " ").slice(0, 16) : "—";

function severityClass(severity: string) {
  return severity === "act"
    ? "border-[color-mix(in_srgb,var(--danger)_40%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] text-[var(--danger-soft)]"
    : severity === "watch"
      ? "border-[color-mix(in_srgb,var(--amber)_40%,transparent)] bg-[color-mix(in_srgb,var(--amber)_8%,transparent)] text-[var(--warning-text)]"
      : "border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[var(--accent)]/[0.06] text-[var(--text)]";
}

export function useProjectWeather(projectId: number) {
  return useQuery({
    queryKey: ["weather", projectId],
    queryFn: () => api.getProjectWeather({ projectId, refresh: false }),
    staleTime: 5 * 60 * 1000,
    // Active weather: keep the place current while the app is open and
    // whenever the user returns to it. The server caches the Open-Meteo
    // forecast for about an hour, so this never hammers the source.
    refetchInterval: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}

/** Plain-language verdict: is the weather favourable for building here? */
export function buildingVerdict(data: WeatherData): {
  tone: "good" | "watch" | "poor" | "unknown";
  headline: string;
  detail: string;
  favourable: string[];
  unfavourable: string[];
  actions: string[];
} {
  if (data.status === "needs_location" || !data.current) {
    return {
      tone: "unknown",
      headline: "Location needed before weather can be judged",
      detail: data.message || "Pick the project place so live weather can load for those exact coordinates. No weather is invented.",
      favourable: [], unfavourable: ["Exact place/coordinates not recorded yet"],
      actions: ["Search the place below and pick the correct result"],
    };
  }
  const poor = data.daily.filter((d) => d.workability === "poor");
  const watch = data.daily.filter((d) => d.workability === "watch");
  const good = data.daily.filter((d) => d.workability === "good");
  const act = data.implications.filter((i) => i.severity === "act");
  const watchImp = data.implications.filter((i) => i.severity === "watch");
  const info = data.implications.filter((i) => i.severity === "info");
  const tone = poor.length >= 2 || act.length >= 2 ? "poor"
    : poor.length || watch.length >= 3 || act.length ? "watch" : "good";
  const headline = tone === "good"
    ? "Favourable for building here this week"
    : tone === "watch"
      ? "Buildable, with weather to plan around"
      : "Not favourable for exposed building work right now";
  const detail = `${data.current.condition}, ${fmt(data.current.temperatureC, 1, "°C")}, humidity ${fmt(data.current.humidityPct, 0, "%")}, wind ${fmt(data.current.windSpeedKmh, 0, " km/h")} ${data.current.windDirection} gusting ${fmt(data.current.windGustKmh, 0, " km/h")}. Next 7 days: ${good.length} good, ${watch.length} watch, ${poor.length} poor workability day${poor.length === 1 ? "" : "s"}.${data.climate ? ` Typical climate ${data.climate.period}: ${data.climate.climateZone.code} ${data.climate.climateZone.name}; wettest ${data.climate.annual.wettestMonth}, driest ${data.climate.annual.driestMonth}.` : ""}`;
  return {
    tone, headline, detail,
    favourable: [
      ...good.slice(0, 3).map((d) => `${new Date(`${d.date}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}: ${d.condition}, ${fmt(d.tempMin, 0, "°")}–${fmt(d.tempMax, 0, "°C")}, rain ${fmt(d.precipitationMm, 1, " mm")}`),
      ...info.slice(0, 2).map((i) => i.title),
    ],
    unfavourable: [
      ...poor.map((d) => `${new Date(`${d.date}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}: ${d.workabilityNote}`),
      ...act.map((i) => i.title),
    ].slice(0, 5),
    actions: [...act, ...watchImp].slice(0, 4).map((i) => `${i.area}: ${i.detail}`),
  };
}

function VerdictBanner({ data }: { data: WeatherData }) {
  const v = buildingVerdict(data);
  const cls = v.tone === "good"
    ? "border-[color-mix(in_srgb,var(--success)_45%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)]"
    : v.tone === "watch"
      ? "border-[color-mix(in_srgb,var(--amber)_45%,transparent)] bg-[color-mix(in_srgb,var(--amber)_8%,transparent)]"
      : v.tone === "poor"
        ? "border-[color-mix(in_srgb,var(--danger)_45%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)]"
        : "border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[var(--accent)]/[0.06]";
  const dot = v.tone === "good" ? "bg-[var(--success)]" : v.tone === "watch" ? "bg-[var(--amber)]" : v.tone === "poor" ? "bg-[var(--danger)]" : "bg-[var(--accent)]";
  return (
    <section aria-label="Is the weather favourable for building here" className={`mt-3 rounded-md border px-4 py-3.5 ${cls}`}>
      <p className="flex items-center gap-2 text-xs font-semibold text-[var(--dim)]">
        <span className={`app-live-dot h-2 w-2 rounded-full ${dot}`} aria-hidden />
        Live location weather · building verdict
      </p>
      <h4 className="mt-1 text-lg font-extrabold tracking-tight">{v.headline}</h4>
      <p className="mt-1 text-sm leading-relaxed text-[var(--text)]">{v.detail}</p>
      {(v.favourable.length > 0 || v.unfavourable.length > 0) && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div>
            <p className="text-xs font-semibold text-[var(--success)]">Favourable</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-[var(--text)]">
              {(v.favourable.length ? v.favourable : ["Nothing clearly favourable in the forecast window"]).map((x) => <li key={x}>{x}</li>)}
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold text-[var(--warning-text)]">Not favourable / watch</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-[var(--text)]">
              {(v.unfavourable.length ? v.unfavourable : ["No major rain, wind, heat or cold flag this week"]).map((x) => <li key={x}>{x}</li>)}
            </ul>
          </div>
        </div>
      )}
      {v.actions.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">What to do about it</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-[var(--text)]">
            {v.actions.map((x) => <li key={x}>{x}</li>)}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Search any place on Earth and set it as the project location. */
export function PlaceSearch({ projectId, currentLabel }: { projectId: number; currentLabel?: string }) {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const search = useMutation({
    mutationFn: () => api.searchPlaces({ query: query.trim(), countryCode: "" }),
    onError: (e) => setError(errMsg(e, "Place search is unavailable right now.")),
  });
  const pick = useMutation({
    mutationFn: (place: ApiResponse<typeof api, "searchPlaces">["candidates"][number]) => api.setProjectLocation({
      projectId, location: place.name, country: place.country, countryCode: place.countryCode,
      jurisdiction: [place.admin2, place.admin1].filter(Boolean).join(", "),
      latitude: place.latitude, longitude: place.longitude, timezone: place.timezone,
    }),
    onSuccess: async () => {
      setQuery(""); setError("");
      await queryClient.invalidateQueries({ queryKey: ["weather", projectId] });
      await queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e) => setError(errMsg(e, "Couldn't record that place.")),
  });
  const places = search.data?.candidates ?? [];
  return (
    <div className="mt-3 rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3">
      <p className="text-sm font-bold">{currentLabel ? `Change project place — currently ${currentLabel}` : "Set the project place"}</p>
      <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
        Search any city, town or area in any country and pick the correct result. Coordinates and
        timezone are recorded with it, and live Open-Meteo weather loads for that exact place.
      </p>
      <form className="mt-2 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => {
        e.preventDefault();
        if (query.trim().length < 2) { setError("Type at least two letters of the place name."); return; }
        setError(""); search.mutate();
      }}>
        <input aria-label="Search project place" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="City / town anywhere in the world" className={`${inputCls} min-w-0 flex-1`} {...FIELDS.searchPlaces.query} />
        <button type="submit" disabled={search.isPending} className={primaryBtn}>
          {search.isPending ? "Searching…" : "Search place"}
        </button>
      </form>
      {search.data && !places.length && (
        <p role="alert" className="mt-2 text-sm text-[var(--warning-text)]">
          {search.data.error || "No matching place found. Try the nearest city/town."}
        </p>
      )}
      {places.length > 0 && (
        <ul className="mt-2 divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
          {places.map((place) => (
            <li key={`${place.latitude}-${place.longitude}-${place.name}`}>
              <button type="button" disabled={pick.isPending} onClick={() => pick.mutate(place)}
                className="flex w-full flex-wrap items-center gap-2 px-3 py-3 text-left hover:bg-[var(--surface-3)] disabled:opacity-60">
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{place.name}</span>
                  <span className="block text-xs text-[var(--dim)]">
                    {[place.admin2, place.admin1, place.country].filter(Boolean).join(", ")} · {place.latitude.toFixed(4)}, {place.longitude.toFixed(4)} · {place.timezone}
                  </span>
                </span>
                <span className="font-mono text-[11px] font-bold text-[var(--accent-soft)]">Use this place</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <ErrorLine error={error} />
    </div>
  );
}

/**
 * The prominent Command Centre / overview card: exact place, live weather,
 * building verdict, next days, climate zone — always visible, never buried.
 */
export function LocationWeatherCard({ projectId, onOpenSite }: {
  projectId: number; onOpenSite?: () => void;
}) {
  const weather = useProjectWeather(projectId);
  const [changing, setChanging] = useState(false);
  if (weather.isPending) {
    return (
      <Panel title="Location & live weather" sub="Loading sourced weather for the recorded coordinates…">
        <p className="mt-3 text-sm text-[var(--dim)]">Contacting the Open-Meteo weather server…</p>
      </Panel>
    );
  }
  if (weather.isError || !weather.data) {
    return (
      <Panel title="Location & live weather" sub="Weather could not be loaded. No substitute values are shown.">
        <ErrorLine error={errMsg(weather.error, "Weather service unavailable.")} />
        <div className="mt-3 flex flex-wrap gap-2">
          <RefreshButton projectId={projectId} compact />
          {onOpenSite && <button type="button" onClick={onOpenSite} className={ghostBtn}>Open Site weather</button>}
        </div>
        <PlaceSearch projectId={projectId} />
      </Panel>
    );
  }
  const data = weather.data;
  const place = placeLabel(data.project.location, data.project.country);
  const coords = data.project.latitude != null && data.project.longitude != null
    ? `${data.project.latitude.toFixed(4)}, ${data.project.longitude.toFixed(4)}` : "coordinates not recorded";
  return (
    <Panel
      title="Location & live weather"
      sub={`${place || "Place not recorded"} · ${coords}${data.project.timezone ? ` · ${data.project.timezone}` : ""}. Connected to the Open-Meteo weather server and refreshed automatically while you work.`}
      action={<RefreshButton projectId={projectId} compact />}
    >
      <VerdictBanner data={data} />
      <CurrentCards data={data} />
      {data.daily.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
          {data.daily.map((day) => (
            <div key={day.date} className={`rounded-md border px-2.5 py-2 ${day.workability === "poor" ? "border-[color-mix(in_srgb,var(--danger)_40%,transparent)] bg-[color-mix(in_srgb,var(--danger)_6%,transparent)]" : day.workability === "watch" ? "border-[color-mix(in_srgb,var(--amber)_40%,transparent)] bg-[color-mix(in_srgb,var(--amber)_6%,transparent)]" : "border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[color-mix(in_srgb,var(--success)_5%,transparent)]"}`}>
              <p className="text-xs font-semibold text-[var(--dim)]">
                {new Date(`${day.date}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
              </p>
              <p className="mt-1 text-sm font-extrabold">{fmt(day.tempMin, 0, "°")}–{fmt(day.tempMax, 0, "°C")}</p>
              <p className="text-[11px] leading-snug text-[var(--dim)]">
                {day.condition}<br />Rain {fmt(day.precipitationMm, 1, " mm")} · gust {fmt(day.gustMaxKmh, 0, " km/h")}<br />
                Solar {fmt(day.solarMjM2, 1, " MJ/m²")} · {day.workability}
              </p>
            </div>
          ))}
        </div>
      )}
      {data.climate && (
        <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
          Seasons & typical climate {data.climate.period}: <strong className="text-[var(--text)]">{data.climate.climateZone.code} — {data.climate.climateZone.name}</strong>.
          {" "}{data.climate.seasonSummary}
        </p>
      )}
      <div className="mt-3"><SourceLine data={data} /></div>
      <CandidatePicker data={data} projectId={projectId} />
      {(data.status === "needs_location" || changing) && (
        <PlaceSearch projectId={projectId} currentLabel={place || undefined} />
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {data.status !== "needs_location" && (
          <button type="button" onClick={() => setChanging((c) => !c)} className={ghostBtn} aria-expanded={changing}>
            {changing ? "Close place search" : "Change project place"}
          </button>
        )}
        {onOpenSite && (
          <button type="button" onClick={onOpenSite} className={ghostBtn}>
            Full weather, climate & site feasibility
          </button>
        )}
      </div>
    </Panel>
  );
}

function RefreshButton({ projectId, compact = false }: { projectId: number; compact?: boolean }) {
  const queryClient = useQueryClient();
  const refresh = useMutation({
    mutationFn: () => api.getProjectWeather({ projectId, refresh: true }),
    onSuccess: (data) => queryClient.setQueryData(["weather", projectId], data),
  });
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" disabled={refresh.isPending} onClick={() => refresh.mutate()} className={compact ? ghostBtn : primaryBtn}>
        {refresh.isPending ? "Refreshing weather…" : "Refresh weather"}
      </button>
      {refresh.isError && <ErrorLine error={errMsg(refresh.error, "Weather refresh failed; the last sourced snapshot remains shown.")} />}
    </span>
  );
}

function SourceLine({ data }: { data: WeatherData }) {
  return (
    <p className="text-[13px] leading-relaxed text-[var(--dim)]">
      Source: {data.source.name}. Forecast fetched {dateTime(data.source.forecastFetchedAt)}; typical climate fetched {dateTime(data.source.climateFetchedAt)}.
      {data.resolved ? ` Model grid ${data.resolved.latitude ?? "?"}, ${data.resolved.longitude ?? "?"} · ${data.resolved.timezone || "timezone not recorded"}${data.resolved.elevation != null ? ` · elevation ${data.resolved.elevation} m` : ""}.` : ""}
      {" "}Forecast/archive values are model data for planning — not a site station observation and not design wind, rainfall or temperature values.
      {data.source.forecastUrl && <> <a className="font-semibold text-[var(--accent-soft)] underline" href={data.source.forecastUrl} target="_blank" rel="noreferrer">Forecast source</a></>}
      {data.source.climateUrl && <> · <a className="font-semibold text-[var(--accent-soft)] underline" href={data.source.climateUrl} target="_blank" rel="noreferrer">Climate archive source</a></>}
    </p>
  );
}

function CandidatePicker({ data, projectId }: { data: WeatherData; projectId: number }) {
  const queryClient = useQueryClient();
  const pick = useMutation({
    mutationFn: (place: WeatherData["candidates"][number]) => api.setProjectLocation({
      projectId,
      location: place.name,
      country: place.country,
      countryCode: place.countryCode,
      jurisdiction: [place.admin2, place.admin1].filter(Boolean).join(", "),
      latitude: place.latitude,
      longitude: place.longitude,
      timezone: place.timezone,
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["weather", projectId] });
      await queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
  if (!data.candidates.length) return null;
  return (
    <div className="mt-4">
      <p className="text-sm font-bold">Pick the correct place</p>
      <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">Weather will only load after you choose. If none is the project place, edit the project foundation and search again or enter coordinates manually.</p>
      <ul className="mt-2 divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
        {data.candidates.map((place) => (
          <li key={`${place.latitude}-${place.longitude}-${place.name}`}>
            <button type="button" disabled={pick.isPending} onClick={() => pick.mutate(place)} className="flex w-full flex-wrap items-center gap-2 px-3 py-3 text-left hover:bg-[var(--surface-3)] disabled:opacity-60">
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{place.name}</span>
                <span className="block text-xs text-[var(--dim)]">{[place.admin2, place.admin1, place.country].filter(Boolean).join(", ")} · {place.latitude.toFixed(4)}, {place.longitude.toFixed(4)} · {place.timezone}</span>
              </span>
              <span className="font-mono text-[11px] font-bold text-[var(--accent-soft)]">Use this place</span>
            </button>
          </li>
        ))}
      </ul>
      {pick.isError && <ErrorLine error={errMsg(pick.error, "Couldn't record that place.")} />}
    </div>
  );
}

function CurrentCards({ data }: { data: WeatherData }) {
  const c = data.current;
  if (!c) return null;
  const cards: [string, string, string][] = [
    ["Temperature", `${fmt(c.temperatureC, 1, "°C")}${impTemp(data, c.temperatureC)}`, `Feels ${fmt(c.apparentTemperatureC, 1, "°C")}${impTemp(data, c.apparentTemperatureC)} · ${c.condition}`],
    ["Humidity", fmt(c.humidityPct, 0, "%"), `Cloud ${fmt(c.cloudCoverPct, 0, "%")} · pressure ${fmt(c.pressureHpa, 0, " hPa")}`],
    ["Precipitation now", `${fmt(c.precipitationMm, 2, " mm")}${impRain(data, c.precipitationMm)}`, `Rain ${fmt(c.rainMm, 2, " mm")}${impRain(data, c.rainMm)} · showers ${fmt(c.showersMm, 2, " mm")} · snow ${fmt(c.snowfallCm, 2, " cm")}`],
    ["Wind", `${fmt(c.windSpeedKmh, 1, " km/h")}${impSpeed(data, c.windSpeedKmh, 1)} ${c.windDirection}`, `From ${fmt(c.windDirectionDeg, 0, "°")} · gusts ${fmt(c.windGustKmh, 1, " km/h")}${impSpeed(data, c.windGustKmh, 1)}`],
  ];
  return (
    <div className="mt-4 grid gap-px overflow-hidden rounded-md bg-[var(--surface-3)] sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(([label, value, note]) => (
        <div key={label} className="bg-[var(--surface-2)] px-3.5 py-3">
          <p className="text-xs font-semibold text-[var(--dim)]">{label}</p>
          <p className="mt-1 text-xl font-extrabold tracking-tight">{value}</p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">{note}</p>
        </div>
      ))}
    </div>
  );
}

function ForecastTable({ data }: { data: WeatherData }) {
  if (!data.daily.length) return null;
  return (
    <div className="mt-5">
      <h4 className="font-bold tracking-tight">7-day forecast &amp; workability</h4>
      <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">Workability is a planning flag from forecast rain, gusts, heat, cold, snow and thunderstorm code. Site limits in the contract, lift plan and method statement govern.</p>
      <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {data.daily.map((day) => (
          <article key={day.date} className={`rounded-md border px-3 py-3 ${day.workability === "poor" ? "border-[color-mix(in_srgb,var(--danger)_40%,transparent)] bg-[color-mix(in_srgb,var(--danger)_6%,transparent)]" : day.workability === "watch" ? "border-[color-mix(in_srgb,var(--amber)_40%,transparent)] bg-[color-mix(in_srgb,var(--amber)_6%,transparent)]" : "border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[color-mix(in_srgb,var(--success)_5%,transparent)]"}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-bold">{new Date(`${day.date}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</p>
              <span className="text-xs font-semibold">{day.workability}</span>
            </div>
            <p className="mt-1 text-sm">{day.condition} · {fmt(day.tempMin, 0, "°")}–{fmt(day.tempMax, 0, "°C")}{isImperial(data) && day.tempMin != null && day.tempMax != null ? ` (${fmt(toF(day.tempMin), 0, "°")}–${fmt(toF(day.tempMax), 0, "°F")})` : ""} (feels to {fmt(day.apparentMax, 0, "°C")}{impTemp(data, day.apparentMax, 0)})</p>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
              Rain {fmt(day.precipitationMm, 1, " mm")}{impRain(data, day.precipitationMm, 1)} · chance {fmt(day.precipitationProbability, 0, "%")} · {fmt(day.precipitationHours, 1, " h")}
              {day.snowfallCm ? ` · snow ${fmt(day.snowfallCm, 1, " cm")}` : ""}<br />
              Wind to {fmt(day.windMaxKmh, 0, " km/h")}{impSpeed(data, day.windMaxKmh)} {day.windDirection}, gusts {fmt(day.gustMaxKmh, 0, " km/h")}{impSpeed(data, day.gustMaxKmh)}<br />
              Solar {fmt(day.solarMjM2, 1, " MJ/m²")} · sunshine {fmt(day.sunshineHours, 1, " h")} · UV {fmt(day.uvMax, 1)} · daylight {fmt(day.daylightHours, 1, " h")}
            </p>
            <p className="mt-2 text-[13px] leading-relaxed">{day.workabilityNote}</p>
          </article>
        ))}
      </div>
      {data.hourly.length > 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {data.hourly.slice(0, 8).map((hour) => (
            <div key={hour.time} className="rounded-md bg-[var(--surface-3)] px-3 py-2.5">
              <p className="font-mono text-[11px] font-bold text-[var(--dim)]">{localTime(hour.time)}</p>
              <p className="mt-1 text-sm font-bold">{fmt(hour.temperatureC, 1, "°C")} · {hour.condition}</p>
              <p className="text-xs text-[var(--dim)]">Humidity {fmt(hour.humidityPct, 0, "%")} · rain chance {fmt(hour.precipitationProbability, 0, "%")} · wind {fmt(hour.windSpeedKmh, 0, " km/h")} {hour.windDirection} · solar {fmt(hour.solarWm2, 0, " W/m²")}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ClimatePanel({ data }: { data: WeatherData }) {
  const climate = data.climate;
  if (!climate) return null;
  const maxRain = Math.max(1, ...climate.months.map((m) => m.precipitationMm ?? 0));
  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="font-bold tracking-tight">Typical climate · {climate.period}</h4>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">{climate.seasonSummary}</p>
        </div>
        <div className="rounded-md border border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[var(--accent)]/[0.08] px-3 py-2">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">Indicative climate zone</p>
          <p className="mt-0.5 font-extrabold">{climate.climateZone.code} — {climate.climateZone.name}</p>
        </div>
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">{climate.climateZone.method} {climate.humidityNote}</p>
      <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-md bg-[var(--surface-3)] lg:grid-cols-4">
        {[
          ["Annual precipitation", fmt(climate.annual.precipitationMm, 0, " mm"), `${fmt(climate.annual.wetDays, 0)} wet days`],
          ["Mean temperature", fmt(climate.annual.meanTempC, 1, "°C"), `${climate.annual.coldestMonth} coldest · ${climate.annual.hottestMonth} hottest`],
          ["Wind", `${fmt(climate.annual.meanDailyMaxWindKmh, 0, " km/h")}`, `Mean daily max; gusts ${fmt(climate.annual.meanDailyMaxGustKmh, 0, " km/h")}`],
          ["Solar", `${fmt(climate.annual.solarMjM2Day, 1, " MJ/m²/day")}`, `${fmt(climate.annual.sunshineHoursDay, 1, " h/day")} sunshine`],
        ].map(([label, value, note]) => (
          <div key={label} className="bg-[var(--surface-2)] px-3.5 py-3">
            <dt className="text-xs font-semibold text-[var(--dim)]">{label}</dt>
            <dd className="mt-1 text-lg font-extrabold">{value}</dd>
            <dd className="text-xs text-[var(--dim)]">{note}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {climate.months.map((month) => (
          <article key={month.month} className="rounded-md bg-[var(--surface-3)] px-3 py-3">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-bold">{month.name}</p>
              <p className="font-mono text-xs text-[var(--accent-soft)]">{fmt(month.meanTempC, 1, "°C")}</p>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface-3)]" aria-hidden>
              <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.max(2, ((month.precipitationMm ?? 0) / maxRain) * 100)}%` }} />
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
              {fmt(month.meanDailyMinC, 1, "°")}–{fmt(month.meanDailyMaxC, 1, "°C")} · rain {fmt(month.precipitationMm, 0, " mm")} · {fmt(month.wetDays, 1)} wet days
              {month.snowfallCm ? ` · snow ${fmt(month.snowfallCm, 1, " cm")}` : ""}<br />
              Wind {fmt(month.meanDailyMaxWindKmh, 0, " km/h")} {month.prevailingWind}, gusts {fmt(month.meanDailyMaxGustKmh, 0, " km/h")} · solar {fmt(month.solarMjM2Day, 1, " MJ/m²/day")} · sun {fmt(month.sunshineHoursDay, 1, " h/day")}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}

function Implications({ data, division }: { data: WeatherData; division?: string }) {
  const items = division ? data.implications.filter((item) => item.division === division) : data.implications;
  const shown = items.length ? items : data.implications.slice(0, 4);
  if (!shown.length) return null;
  return (
    <div className="mt-5">
      <h4 className="font-bold tracking-tight">What this means for building here</h4>
      <div className="mt-3 grid gap-2 lg:grid-cols-2">
        {shown.map((item) => (
          <article key={`${item.area}-${item.title}`} className={`rounded-md border px-3.5 py-3 ${severityClass(item.severity)}`}>
            <p className="text-xs font-semibold opacity-75">{item.area} · {item.division} · {item.severity}</p>
            <p className="mt-1 font-bold">{item.title}</p>
            <p className="mt-1 text-sm leading-relaxed opacity-90">{item.detail}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

function ObservationForm({ projectId }: { projectId: number }) {
  const queryClient = useQueryClient();
  const [observedAt, setObservedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [conditions, setConditions] = useState("");
  const [temperature, setTemperature] = useState("");
  const [humidity, setHumidity] = useState("");
  const [rainfall, setRainfall] = useState("");
  const [wind, setWind] = useState("");
  const [direction, setDirection] = useState("");
  const [solar, setSolar] = useState("");
  const [source, setSource] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveWeatherObservation({
      projectId,
      observedAt,
      conditions: conditions.trim(),
      temperatureC: temperature === "" ? null : Number(temperature),
      humidityPct: humidity === "" ? null : Number(humidity),
      rainfallMm: rainfall === "" ? null : Number(rainfall),
      windSpeedKmh: wind === "" ? null : Number(wind),
      windDirectionDeg: direction === "" ? null : Number(direction),
      solarWm2: solar === "" ? null : Number(solar),
      source: source.trim(),
      notes: notes.trim(),
    }),
    onSuccess: async () => {
      setConditions(""); setTemperature(""); setHumidity(""); setRainfall(""); setWind(""); setDirection(""); setSolar(""); setNotes("");
      await queryClient.invalidateQueries({ queryKey: ["weather", projectId] });
    },
    onError: (e) => setError(errMsg(e, "Couldn't record the observation.")),
  });
  const numberField = (label: string, value: string, set: (v: string) => void, placeholder: string) => (
    <label className="block">
      <span className={labelCls}>{label}</span>
      <input aria-label={label} inputMode="decimal" step="any" value={value} onChange={(e) => set(e.target.value)} placeholder={placeholder} className={`${inputCls} mt-1`} />
    </label>
  );
  return (
    <form
      className="mt-4 rounded-md border border-[var(--border)] bg-[var(--surface-3)] p-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!observedAt) { setError("Record when the weather was observed."); return; }
        if (!source.trim()) { setError("Name the observation source — site instrument, station, or who observed it."); return; }
        setError("");
        save.mutate();
      }}
    >
      <p className="font-bold">Record observed site weather</p>
      <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">Team observations stay separate from forecast/model data. Record only what was measured or directly observed, with its source.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className={labelCls}>Observed at</span>
          <input aria-label="Observed at" type="datetime-local" value={observedAt} onChange={(e) => setObservedAt(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
        <label className="block">
          <span className={labelCls}>Conditions</span>
          <input aria-label="Observed conditions" value={conditions} onChange={(e) => setConditions(e.target.value)} placeholder="Heavy rain, standing water…" className={`${inputCls} mt-1`} {...FIELDS.saveWeatherObservation.conditions} />
        </label>
        {numberField("Temperature °C", temperature, setTemperature, "Optional")}
        {numberField("Humidity %", humidity, setHumidity, "Optional")}
        {numberField("Rainfall mm", rainfall, setRainfall, "Optional")}
        {numberField("Wind km/h", wind, setWind, "Optional")}
        {numberField("Wind direction °", direction, setDirection, "0–360")}
        {numberField("Solar W/m²", solar, setSolar, "Optional")}
        <label className="block sm:col-span-2">
          <span className={labelCls}>Source</span>
          <input aria-label="Observation source" value={source} onChange={(e) => setSource(e.target.value)} placeholder="Site rain gauge / station name / observer" className={`${inputCls} mt-1`} {...FIELDS.saveWeatherObservation.source} />
        </label>
        <label className="block sm:col-span-2">
          <span className={labelCls}>Notes / impact</span>
          <input aria-label="Observation notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Work stopped, curing protected, drainage surcharged…" className={`${inputCls} mt-1`} {...FIELDS.saveWeatherObservation.notes} />
        </label>
      </div>
      {error && <ErrorLine error={error} />}
      <button type="submit" disabled={save.isPending} className={`${primaryBtn} mt-3`}>
        {save.isPending ? "Recording…" : "Record observation"}
      </button>
    </form>
  );
}

function Observations({ data, projectId }: { data: WeatherData; projectId: number }) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteWeatherObservation({ id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["weather", projectId] }),
  });
  return (
    <div className="mt-6">
      <h4 className="font-bold tracking-tight">Recorded site observations</h4>
      {data.observations.length ? (
        <ul className="mt-3 divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
          {data.observations.map((o) => (
            <li key={o.id} className="flex flex-wrap items-start gap-3 px-3.5 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-bold">{localTime(o.observedAt)} · {o.conditions || "Conditions not described"}</p>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
                  {[
                    o.temperatureC != null ? `${o.temperatureC}°C` : "",
                    o.humidityPct != null ? `humidity ${o.humidityPct}%` : "",
                    o.rainfallMm != null ? `rain ${o.rainfallMm} mm` : "",
                    o.windSpeedKmh != null ? `wind ${o.windSpeedKmh} km/h ${o.windDirection}` : "",
                    o.solarWm2 != null ? `solar ${o.solarWm2} W/m²` : "",
                  ].filter(Boolean).join(" · ") || "No measured values recorded"}
                  {o.notes ? ` · ${o.notes}` : ""}<br />Source: {o.source || "not recorded"}
                </p>
              </div>
              <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(o.id)} className="min-h-10 rounded-md border border-[var(--border)] px-3 text-xs font-bold">
                Delete observation
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">None recorded yet. Forecast and typical climate are shown above; actual site weather belongs here with its source.</p>
      )}
      {remove.isError && <ErrorLine error={errMsg(remove.error, "Couldn't delete that observation.")} />}
      <ObservationForm projectId={projectId} />
    </div>
  );
}

export function WeatherPanel({ projectId }: { projectId: number }) {
  const weather = useProjectWeather(projectId);
  if (weather.isPending) {
    return <Panel title="Weather & climate" sub="Loading sourced weather for the recorded coordinates…"><p className="mt-4 text-sm text-[var(--dim)]">Contacting Open-Meteo…</p></Panel>;
  }
  if (weather.isError || !weather.data) {
    return (
      <Panel title="Weather & climate" sub="Weather could not be loaded. No substitute values are shown.">
        <ErrorLine error={errMsg(weather.error, "Weather service unavailable.")} />
        <div className="mt-3"><RefreshButton projectId={projectId} /></div>
      </Panel>
    );
  }
  const data = weather.data;
  const place = placeLabel(data.project.location, data.project.country);
  return (
    <Panel
      title="Weather & climate for building here"
      sub={`${place || "Place not recorded"}. ${data.message}`}
      action={<RefreshButton projectId={projectId} />}
    >
      <VerdictBanner data={data} />
      <div className="mt-3"><SourceLine data={data} /></div>
      <CandidatePicker data={data} projectId={projectId} />
      {data.status === "needs_location" && <PlaceSearch projectId={projectId} />}
      <CurrentCards data={data} />
      <ForecastTable data={data} />
      <ClimatePanel data={data} />
      <Implications data={data} />
      <div className="mt-6 grid gap-3 lg:grid-cols-2">
        <section className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3">
          <h4 className="font-bold">Recorded in Site</h4>
          <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
            Climate: {data.recorded.climate || "not recorded"}<br />
            Prevailing wind: {data.recorded.prevailingWind || "not recorded"}<br />
            Rainfall note: {data.recorded.rainfall || "not recorded"}<br />
            Elevation: {data.recorded.elevation || "not recorded"}<br />
            Source: {data.recorded.sourceName || "not recorded"}{data.recorded.sourceDate ? ` · ${data.recorded.sourceDate}` : ""} · confidence {data.recorded.confidence}
          </p>
        </section>
        <section className="rounded-md border border-[color-mix(in_srgb,var(--amber)_35%,transparent)] bg-[color-mix(in_srgb,var(--amber)_5%,transparent)] px-3.5 py-3">
          <h4 className="font-bold">Not yet known — do not assume</h4>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-[var(--dim)]">
            {data.unknowns.map((unknown) => <li key={unknown}>{unknown}</li>)}
          </ul>
        </section>
      </div>
      <Observations data={data} projectId={projectId} />
    </Panel>
  );
}

export function WeatherStrip({
  projectId,
  division,
  title = "Weather & climate",
  action,
  onOpenSite,
}: {
  projectId: number;
  division: string;
  title?: string;
  action?: ReactNode;
  onOpenSite?: () => void;
}) {
  const weather = useProjectWeather(projectId);
  if (weather.isPending) {
    return <Panel title={title} sub="Loading sourced weather for the recorded coordinates…"><p className="mt-3 text-sm text-[var(--dim)]">Contacting Open-Meteo…</p></Panel>;
  }
  if (weather.isError || !weather.data) {
    return (
      <Panel title={title} sub="Weather could not be loaded; no substitute values are shown.">
        <ErrorLine error={errMsg(weather.error, "Weather service unavailable.")} />
        <div className="mt-3 flex flex-wrap gap-2"><RefreshButton projectId={projectId} compact />{onOpenSite && <button type="button" onClick={onOpenSite} className={ghostBtn}>Open Site weather</button>}</div>
      </Panel>
    );
  }
  const data = weather.data;
  const relevant = data.implications.filter((item) => item.division === division);
  const shown = (relevant.length ? relevant : data.implications).slice(0, 3);
  return (
    <Panel
      title={title}
      sub={`${placeLabel(data.project.location, data.project.country) || "Place not recorded"} · ${data.status === "needs_location" ? "coordinates needed before weather can load" : data.current ? `${data.current.condition}, ${fmt(data.current.temperatureC, 1, "°C")}, humidity ${fmt(data.current.humidityPct, 0, "%")}, wind ${fmt(data.current.windSpeedKmh, 0, " km/h")} ${data.current.windDirection}` : data.message}`}
      action={<RefreshButton projectId={projectId} compact />}
    >
      <VerdictBanner data={data} />
      <div className="mt-3"><SourceLine data={data} /></div>
      <CandidatePicker data={data} projectId={projectId} />
      {data.status === "needs_location" && <PlaceSearch projectId={projectId} />}
      {data.daily.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
          {data.daily.map((day) => (
            <div key={day.date} className={`rounded-md border px-2.5 py-2 ${day.workability === "poor" ? "border-[color-mix(in_srgb,var(--danger)_40%,transparent)] bg-[color-mix(in_srgb,var(--danger)_6%,transparent)]" : day.workability === "watch" ? "border-[color-mix(in_srgb,var(--amber)_40%,transparent)] bg-[color-mix(in_srgb,var(--amber)_6%,transparent)]" : "border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[color-mix(in_srgb,var(--success)_5%,transparent)]"}`}>
              <p className="text-xs font-semibold text-[var(--dim)]">{new Date(`${day.date}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</p>
              <p className="mt-1 text-sm font-extrabold">{fmt(day.tempMin, 0, "°")}–{fmt(day.tempMax, 0, "°C")}</p>
              <p className="text-[11px] leading-snug text-[var(--dim)]">Rain {fmt(day.precipitationMm, 1, " mm")} · gust {fmt(day.gustMaxKmh, 0, " km/h")}<br />{day.workability}</p>
            </div>
          ))}
        </div>
      )}
      {data.climate && (
        <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
          Typical climate {data.climate.period}: <strong className="text-[var(--text)]">{data.climate.climateZone.code} — {data.climate.climateZone.name}</strong>;
          annual precipitation {fmt(data.climate.annual.precipitationMm, 0, " mm")}, wettest {data.climate.annual.wettestMonth},
          driest {data.climate.annual.driestMonth}, hottest {data.climate.annual.hottestMonth}, coldest {data.climate.annual.coldestMonth}.
        </p>
      )}
      <div className="mt-3 grid gap-2 lg:grid-cols-3">
        {shown.map((item) => (
          <article key={`${item.area}-${item.title}`} className={`rounded-md border px-3 py-2.5 ${severityClass(item.severity)}`}>
            <p className="text-xs font-semibold opacity-75">{item.area} · {item.severity}</p>
            <p className="mt-1 text-sm font-bold">{item.title}</p>
            <p className="mt-1 text-[13px] leading-relaxed opacity-90">{item.detail}</p>
          </article>
        ))}
      </div>
      {(action || onOpenSite) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {action}
          {onOpenSite && <button type="button" onClick={onOpenSite} className={ghostBtn}>Open full Site weather</button>}
        </div>
      )}
    </Panel>
  );
}
