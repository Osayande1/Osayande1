import { and, desc, eq } from "drizzle-orm";
import type { Ctx } from "./vercel-shim.js";
import * as schema from "./schema.js";
import { projectFamily } from "./projectTypes.js";

/**
 * Real weather and typical climate for a project's recorded coordinates.
 *
 * Sources (tested 22 Dec 2026):
 * - Open-Meteo forecast API: current, hourly and 7-day forecast.
 * - Open-Meteo archive API: daily 2015-2024 reanalysis/archive values,
 *   aggregated here into monthly typical climate.
 * - Open-Meteo geocoding API: place candidates the user explicitly picks.
 *
 * Forecast/model values are never presented as site observations or design
 * values. Missing coordinates or a failed source produce an honest state;
 * no weather is invented to fill a panel.
 */

type Project = typeof schema.projects.$inferSelect;
type Site = typeof schema.siteAnalyses.$inferSelect;
type Snapshot = typeof schema.weatherSnapshots.$inferSelect;

export type PlaceCandidate = {
  name: string;
  admin1: string;
  admin2: string;
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  timezone: string;
  elevation: number | null;
};

export type WeatherImplication = {
  area: string;
  division: string;
  severity: "info" | "watch" | "act";
  title: string;
  detail: string;
};

const FORECAST_HOST = "https://api.open-meteo.com/v1/forecast";
const ARCHIVE_HOST = "https://archive-api.open-meteo.com/v1/archive";
const GEOCODING_HOST = "https://geocoding-api.open-meteo.com/v1/search";
export const WEATHER_SOURCE_NAME = "Open-Meteo forecast and archive (model/reanalysis data)";

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}
function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
function round(value: number | null, digits = 1): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
function mean(values: (number | null)[]): number | null {
  const clean = values.filter((v): v is number => v != null && Number.isFinite(v));
  return clean.length ? clean.reduce((a, b) => a + b, 0) / clean.length : null;
}
function sum(values: (number | null)[]): number | null {
  const clean = values.filter((v): v is number => v != null && Number.isFinite(v));
  return clean.length ? clean.reduce((a, b) => a + b, 0) : null;
}

async function fetchJson(url: string): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { accept: "application/json", "user-agent": "ARCHSPHERE weather (project coordinates)" },
    });
    if (!response.ok) throw new Error(`Weather source returned HTTP ${response.status}.`);
    const data = (await response.json()) as unknown;
    if (!isRecord(data)) throw new Error("Weather source returned an unreadable response.");
    if (data.error === true) throw new Error(str(data.reason) || "Weather source rejected the request.");
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchPlaces(query: string, countryCode = ""): Promise<PlaceCandidate[]> {
  const params = new URLSearchParams({
    name: query,
    count: "8",
    language: "en",
    format: "json",
  });
  if (/^[A-Za-z]{2}$/.test(countryCode)) params.set("countryCode", countryCode.toUpperCase());
  const data = await fetchJson(`${GEOCODING_HOST}?${params.toString()}`);
  return arr(data.results).flatMap((raw) => {
    if (!isRecord(raw)) return [];
    const latitude = num(raw.latitude);
    const longitude = num(raw.longitude);
    if (latitude == null || longitude == null || !str(raw.name)) return [];
    return [{
      name: str(raw.name),
      admin1: str(raw.admin1),
      admin2: str(raw.admin2),
      country: str(raw.country),
      countryCode: str(raw.country_code).toUpperCase(),
      latitude,
      longitude,
      timezone: str(raw.timezone),
      elevation: round(num(raw.elevation), 0),
    }];
  });
}

export function weatherCodeLabel(code: number | null): string {
  if (code == null) return "Not reported";
  const labels: Record<number, string> = {
    0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
    45: "Fog", 48: "Depositing rime fog",
    51: "Light drizzle", 53: "Moderate drizzle", 55: "Dense drizzle",
    56: "Light freezing drizzle", 57: "Dense freezing drizzle",
    61: "Slight rain", 63: "Moderate rain", 65: "Heavy rain",
    66: "Light freezing rain", 67: "Heavy freezing rain",
    71: "Slight snow", 73: "Moderate snow", 75: "Heavy snow", 77: "Snow grains",
    80: "Slight rain showers", 81: "Moderate rain showers", 82: "Violent rain showers",
    85: "Slight snow showers", 86: "Heavy snow showers",
    95: "Thunderstorm", 96: "Thunderstorm with slight hail", 99: "Thunderstorm with heavy hail",
  };
  return labels[code] ?? `Weather code ${code}`;
}

export function compass(degrees: number | null): string {
  if (degrees == null) return "—";
  const points = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  return points[Math.round(((degrees % 360) + 360) % 360 / 22.5) % 16] ?? "—";
}

function forecastUrl(latitude: number, longitude: number) {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    timezone: "auto",
    forecast_days: "7",
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m",
    hourly: "temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,shortwave_radiation,direct_radiation,diffuse_radiation",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,sunrise,sunset,daylight_duration,sunshine_duration,uv_index_max,precipitation_sum,rain_sum,snowfall_sum,precipitation_hours,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,shortwave_radiation_sum",
  });
  return `${FORECAST_HOST}?${params.toString()}`;
}

function archiveUrl(latitude: number, longitude: number) {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    start_date: "2015-01-01",
    end_date: "2024-12-31",
    timezone: "auto",
    daily: "temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum,rain_sum,snowfall_sum,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,shortwave_radiation_sum,sunshine_duration",
  });
  return `${ARCHIVE_HOST}?${params.toString()}`;
}

type DailyForecast = {
  date: string;
  code: number | null;
  condition: string;
  tempMax: number | null;
  tempMin: number | null;
  apparentMax: number | null;
  apparentMin: number | null;
  sunrise: string;
  sunset: string;
  daylightHours: number | null;
  sunshineHours: number | null;
  uvMax: number | null;
  precipitationMm: number | null;
  rainMm: number | null;
  snowfallCm: number | null;
  precipitationHours: number | null;
  precipitationProbability: number | null;
  windMaxKmh: number | null;
  gustMaxKmh: number | null;
  windDirectionDeg: number | null;
  windDirection: string;
  solarMjM2: number | null;
  workability: "good" | "watch" | "poor";
  workabilityNote: string;
};

function workability(day: Omit<DailyForecast, "workability" | "workabilityNote">) {
  const notes: string[] = [];
  let score = 0;
  if ((day.precipitationMm ?? 0) >= 10 || (day.precipitationProbability ?? 0) >= 80) { score += 2; notes.push("rain likely to disrupt outdoor work"); }
  else if ((day.precipitationMm ?? 0) >= 2 || (day.precipitationProbability ?? 0) >= 50) { score += 1; notes.push("showers possible"); }
  if ((day.gustMaxKmh ?? 0) >= 60) { score += 2; notes.push("strong gusts — lifting/facade/roof work needs a specific limit check"); }
  else if ((day.gustMaxKmh ?? 0) >= 40) { score += 1; notes.push("gusty — check crane and sheet-material limits"); }
  if ((day.apparentMax ?? day.tempMax ?? 0) >= 38) { score += 2; notes.push("extreme heat stress risk"); }
  else if ((day.apparentMax ?? day.tempMax ?? 0) >= 32) { score += 1; notes.push("heat controls and curing protection"); }
  if ((day.tempMin ?? 99) <= 0) { score += 2; notes.push("frost/freezing risk for concrete and water systems"); }
  else if ((day.tempMin ?? 99) <= 5) { score += 1; notes.push("cold curing / early-strength controls"); }
  if ((day.snowfallCm ?? 0) >= 2) { score += 2; notes.push("snow disruption"); }
  if (day.code != null && day.code >= 95) { score += 3; notes.push("thunderstorm — stop exposed/high work under the site lightning plan"); }
  return {
    workability: score >= 3 ? "poor" as const : score >= 1 ? "watch" as const : "good" as const,
    workabilityNote: notes.length ? notes.join("; ") : "No major rain, wind, heat or cold flag in the forecast.",
  };
}

function parseForecast(raw: Record<string, unknown>) {
  const currentRaw = isRecord(raw.current) ? raw.current : {};
  const hourlyRaw = isRecord(raw.hourly) ? raw.hourly : {};
  const dailyRaw = isRecord(raw.daily) ? raw.daily : {};
  const currentCode = num(currentRaw.weather_code);
  const currentDirection = num(currentRaw.wind_direction_10m);
  const current = {
    time: str(currentRaw.time),
    temperatureC: round(num(currentRaw.temperature_2m)),
    apparentTemperatureC: round(num(currentRaw.apparent_temperature)),
    humidityPct: round(num(currentRaw.relative_humidity_2m), 0),
    precipitationMm: round(num(currentRaw.precipitation), 2),
    rainMm: round(num(currentRaw.rain), 2),
    showersMm: round(num(currentRaw.showers), 2),
    snowfallCm: round(num(currentRaw.snowfall), 2),
    code: currentCode,
    condition: weatherCodeLabel(currentCode),
    cloudCoverPct: round(num(currentRaw.cloud_cover), 0),
    pressureHpa: round(num(currentRaw.pressure_msl), 0),
    windSpeedKmh: round(num(currentRaw.wind_speed_10m)),
    windDirectionDeg: round(currentDirection, 0),
    windDirection: compass(currentDirection),
    windGustKmh: round(num(currentRaw.wind_gusts_10m)),
    isDay: num(currentRaw.is_day) === 1,
  };
  const hourlyTimes = arr(hourlyRaw.time).map(str);
  const hourly = hourlyTimes.slice(0, 72).map((time, i) => {
    const code = num(arr(hourlyRaw.weather_code)[i]);
    const direction = num(arr(hourlyRaw.wind_direction_10m)[i]);
    return {
      time,
      temperatureC: round(num(arr(hourlyRaw.temperature_2m)[i])),
      humidityPct: round(num(arr(hourlyRaw.relative_humidity_2m)[i]), 0),
      precipitationProbability: round(num(arr(hourlyRaw.precipitation_probability)[i]), 0),
      precipitationMm: round(num(arr(hourlyRaw.precipitation)[i]), 2),
      code,
      condition: weatherCodeLabel(code),
      windSpeedKmh: round(num(arr(hourlyRaw.wind_speed_10m)[i])),
      windDirectionDeg: round(direction, 0),
      windDirection: compass(direction),
      windGustKmh: round(num(arr(hourlyRaw.wind_gusts_10m)[i])),
      solarWm2: round(num(arr(hourlyRaw.shortwave_radiation)[i]), 0),
      directSolarWm2: round(num(arr(hourlyRaw.direct_radiation)[i]), 0),
      diffuseSolarWm2: round(num(arr(hourlyRaw.diffuse_radiation)[i]), 0),
    };
  });
  const dates = arr(dailyRaw.time).map(str);
  const daily: DailyForecast[] = dates.map((date, i) => {
    const code = num(arr(dailyRaw.weather_code)[i]);
    const direction = num(arr(dailyRaw.wind_direction_10m_dominant)[i]);
    const base = {
      date,
      code,
      condition: weatherCodeLabel(code),
      tempMax: round(num(arr(dailyRaw.temperature_2m_max)[i])),
      tempMin: round(num(arr(dailyRaw.temperature_2m_min)[i])),
      apparentMax: round(num(arr(dailyRaw.apparent_temperature_max)[i])),
      apparentMin: round(num(arr(dailyRaw.apparent_temperature_min)[i])),
      sunrise: str(arr(dailyRaw.sunrise)[i]),
      sunset: str(arr(dailyRaw.sunset)[i]),
      daylightHours: round((num(arr(dailyRaw.daylight_duration)[i]) ?? 0) / 3600),
      sunshineHours: round((num(arr(dailyRaw.sunshine_duration)[i]) ?? 0) / 3600),
      uvMax: round(num(arr(dailyRaw.uv_index_max)[i])),
      precipitationMm: round(num(arr(dailyRaw.precipitation_sum)[i])),
      rainMm: round(num(arr(dailyRaw.rain_sum)[i])),
      snowfallCm: round(num(arr(dailyRaw.snowfall_sum)[i])),
      precipitationHours: round(num(arr(dailyRaw.precipitation_hours)[i])),
      precipitationProbability: round(num(arr(dailyRaw.precipitation_probability_max)[i]), 0),
      windMaxKmh: round(num(arr(dailyRaw.wind_speed_10m_max)[i])),
      gustMaxKmh: round(num(arr(dailyRaw.wind_gusts_10m_max)[i])),
      windDirectionDeg: round(direction, 0),
      windDirection: compass(direction),
      solarMjM2: round(num(arr(dailyRaw.shortwave_radiation_sum)[i])),
    };
    return { ...base, ...workability(base) };
  });
  return {
    timezone: str(raw.timezone),
    latitude: round(num(raw.latitude), 5),
    longitude: round(num(raw.longitude), 5),
    elevation: round(num(raw.elevation), 0),
    current,
    hourly,
    daily,
  };
}

type MonthClimate = {
  month: number;
  name: string;
  meanTempC: number | null;
  meanDailyMaxC: number | null;
  meanDailyMinC: number | null;
  precipitationMm: number | null;
  rainMm: number | null;
  snowfallCm: number | null;
  wetDays: number | null;
  meanDailyMaxWindKmh: number | null;
  meanDailyMaxGustKmh: number | null;
  prevailingWindDeg: number | null;
  prevailingWind: string;
  solarMjM2Day: number | null;
  sunshineHoursDay: number | null;
};

function circularMean(points: { degrees: number | null; weight: number | null }[]): number | null {
  let x = 0;
  let y = 0;
  let total = 0;
  for (const point of points) {
    if (point.degrees == null) continue;
    const weight = Math.max(0.1, point.weight ?? 1);
    const radians = (point.degrees * Math.PI) / 180;
    x += Math.cos(radians) * weight;
    y += Math.sin(radians) * weight;
    total += weight;
  }
  if (!total) return null;
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function climateZone(months: MonthClimate[], latitude: number) {
  const temps = months.map((m) => m.meanTempC ?? 0);
  const precip = months.map((m) => m.precipitationMm ?? 0);
  const annualTemp = mean(temps) ?? 0;
  const annualPrecip = sum(precip) ?? 0;
  const coldest = Math.min(...temps);
  const warmest = Math.max(...temps);
  const driest = Math.min(...precip);
  const northern = latitude >= 0;
  const summerMonths = northern ? [5, 6, 7, 8, 9] : [11, 0, 1, 2, 3];
  const winterMonths = northern ? [11, 0, 1, 2, 3] : [5, 6, 7, 8, 9];
  const summerPrecip = summerMonths.reduce((total, i) => total + (precip[i] ?? 0), 0);
  const winterPrecip = winterMonths.reduce((total, i) => total + (precip[i] ?? 0), 0);
  const aridThreshold = 20 * annualTemp + (summerPrecip >= annualPrecip * 0.7 ? 280 : winterPrecip >= annualPrecip * 0.7 ? 140 : 0);
  let code = "—";
  let name = "Not classified from the available monthly means";
  if (warmest < 10) {
    code = warmest >= 0 ? "ET" : "EF";
    name = warmest >= 0 ? "Polar tundra" : "Polar ice cap";
  } else if (annualPrecip < aridThreshold) {
    const desert = annualPrecip < aridThreshold / 2;
    code = `${desert ? "BW" : "BS"}${annualTemp >= 18 ? "h" : "k"}`;
    name = `${annualTemp >= 18 ? "Hot" : "Cold"} ${desert ? "desert" : "semi-arid steppe"}`;
  } else if (coldest >= 18) {
    if (driest >= 60) { code = "Af"; name = "Tropical rainforest"; }
    else if (driest >= 100 - annualPrecip / 25) { code = "Am"; name = "Tropical monsoon"; }
    else {
      const driestMonth = precip.indexOf(driest);
      const dryInWinter = winterMonths.includes(driestMonth);
      code = dryInWinter ? "Aw" : "As";
      name = "Tropical savanna";
    }
  } else {
    const continental = coldest <= 0;
    const drySummer = Math.min(...summerMonths.map((i) => precip[i] ?? 0)) < 40 &&
      Math.min(...summerMonths.map((i) => precip[i] ?? 0)) < Math.max(...winterMonths.map((i) => precip[i] ?? 0)) / 3;
    const dryWinter = Math.min(...winterMonths.map((i) => precip[i] ?? 0)) < Math.max(...summerMonths.map((i) => precip[i] ?? 0)) / 10;
    const season = drySummer ? "s" : dryWinter ? "w" : "f";
    const warmMonths = temps.filter((t) => t >= 10).length;
    const heat = warmest >= 22 ? "a" : warmMonths >= 4 ? "b" : "c";
    code = `${continental ? "D" : "C"}${season}${heat}`;
    name = `${continental ? "Continental" : "Temperate"}${drySummer ? ", dry summer" : dryWinter ? ", dry winter" : ", no dry season"}${heat === "a" ? ", hot summer" : heat === "b" ? ", warm summer" : ", cool summer"}`;
  }
  return {
    code,
    name,
    method: "Indicative Köppen-Geiger-style class calculated by ARCHSPHERE from 2015–2024 Open-Meteo archive monthly means. It is not an official station normal or a regulatory design classification; verify locally.",
  };
}

function parseClimate(raw: Record<string, unknown>, latitude: number) {
  const daily = isRecord(raw.daily) ? raw.daily : {};
  const dates = arr(daily.time).map(str);
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const buckets = Array.from({ length: 12 }, () => ({
    years: new Set<string>(),
    meanTemp: [] as (number | null)[],
    maxTemp: [] as (number | null)[],
    minTemp: [] as (number | null)[],
    precip: [] as (number | null)[],
    rain: [] as (number | null)[],
    snow: [] as (number | null)[],
    wetDays: 0,
    wind: [] as (number | null)[],
    gust: [] as (number | null)[],
    directions: [] as { degrees: number | null; weight: number | null }[],
    solar: [] as (number | null)[],
    sunshine: [] as (number | null)[],
  }));
  dates.forEach((date, i) => {
    const month = Number(date.slice(5, 7)) - 1;
    const bucket = buckets[month];
    if (!bucket) return;
    bucket.years.add(date.slice(0, 4));
    bucket.meanTemp.push(num(arr(daily.temperature_2m_mean)[i]));
    bucket.maxTemp.push(num(arr(daily.temperature_2m_max)[i]));
    bucket.minTemp.push(num(arr(daily.temperature_2m_min)[i]));
    const precip = num(arr(daily.precipitation_sum)[i]);
    bucket.precip.push(precip);
    if ((precip ?? 0) >= 1) bucket.wetDays += 1;
    bucket.rain.push(num(arr(daily.rain_sum)[i]));
    bucket.snow.push(num(arr(daily.snowfall_sum)[i]));
    const wind = num(arr(daily.wind_speed_10m_max)[i]);
    bucket.wind.push(wind);
    bucket.gust.push(num(arr(daily.wind_gusts_10m_max)[i]));
    bucket.directions.push({ degrees: num(arr(daily.wind_direction_10m_dominant)[i]), weight: wind });
    bucket.solar.push(num(arr(daily.shortwave_radiation_sum)[i]));
    const sunshine = num(arr(daily.sunshine_duration)[i]);
    bucket.sunshine.push(sunshine == null ? null : sunshine / 3600);
  });
  const months: MonthClimate[] = buckets.map((bucket, i) => {
    const years = Math.max(1, bucket.years.size);
    const direction = circularMean(bucket.directions);
    return {
      month: i + 1,
      name: monthNames[i] ?? `Month ${i + 1}`,
      meanTempC: round(mean(bucket.meanTemp)),
      meanDailyMaxC: round(mean(bucket.maxTemp)),
      meanDailyMinC: round(mean(bucket.minTemp)),
      precipitationMm: round((sum(bucket.precip) ?? 0) / years, 0),
      rainMm: round((sum(bucket.rain) ?? 0) / years, 0),
      snowfallCm: round((sum(bucket.snow) ?? 0) / years),
      wetDays: round(bucket.wetDays / years),
      meanDailyMaxWindKmh: round(mean(bucket.wind)),
      meanDailyMaxGustKmh: round(mean(bucket.gust)),
      prevailingWindDeg: round(direction, 0),
      prevailingWind: compass(direction),
      solarMjM2Day: round(mean(bucket.solar)),
      sunshineHoursDay: round(mean(bucket.sunshine)),
    };
  });
  const hottest = months.reduce((best, m) => ((m.meanTempC ?? -999) > (best.meanTempC ?? -999) ? m : best), months[0]!);
  const coldest = months.reduce((best, m) => ((m.meanTempC ?? 999) < (best.meanTempC ?? 999) ? m : best), months[0]!);
  const wettest = months.reduce((best, m) => ((m.precipitationMm ?? -1) > (best.precipitationMm ?? -1) ? m : best), months[0]!);
  const driest = months.reduce((best, m) => ((m.precipitationMm ?? 99999) < (best.precipitationMm ?? 99999) ? m : best), months[0]!);
  const northern = latitude >= 0;
  const seasonSummary = northern
    ? `Northern hemisphere: warmest typical month ${hottest.name}, coldest ${coldest.name}; wettest ${wettest.name}, driest ${driest.name}.`
    : `Southern hemisphere: warmest typical month ${hottest.name}, coldest ${coldest.name}; wettest ${wettest.name}, driest ${driest.name}. Seasons are reversed against northern-hemisphere programme assumptions.`;
  return {
    period: "2015–2024",
    timezone: str(raw.timezone),
    latitude: round(num(raw.latitude), 5),
    longitude: round(num(raw.longitude), 5),
    elevation: round(num(raw.elevation), 0),
    months,
    annual: {
      meanTempC: round(mean(months.map((m) => m.meanTempC))),
      precipitationMm: round(sum(months.map((m) => m.precipitationMm)), 0),
      rainMm: round(sum(months.map((m) => m.rainMm)), 0),
      snowfallCm: round(sum(months.map((m) => m.snowfallCm))),
      wetDays: round(sum(months.map((m) => m.wetDays)), 0),
      meanDailyMaxWindKmh: round(mean(months.map((m) => m.meanDailyMaxWindKmh))),
      meanDailyMaxGustKmh: round(mean(months.map((m) => m.meanDailyMaxGustKmh))),
      solarMjM2Day: round(mean(months.map((m) => m.solarMjM2Day))),
      sunshineHoursDay: round(mean(months.map((m) => m.sunshineHoursDay))),
      hottestMonth: hottest.name,
      coldestMonth: coldest.name,
      wettestMonth: wettest.name,
      driestMonth: driest.name,
    },
    seasonSummary,
    climateZone: climateZone(months, latitude),
    humidityNote: "Typical humidity is not calculated from the daily archive variables used here; current/forecast humidity is shown separately and site humidity remains to be recorded or sourced from a station.",
  };
}

function implications(
  project: Project,
  forecast: ReturnType<typeof parseForecast> | null,
  climate: ReturnType<typeof parseClimate> | null,
): WeatherImplication[] {
  const family = projectFamily(project.type);
  const out: WeatherImplication[] = [];
  const add = (area: string, division: string, severity: WeatherImplication["severity"], title: string, detail: string) =>
    out.push({ area, division, severity, title, detail });
  const daily = forecast?.daily ?? [];
  const maxRain = Math.max(0, ...daily.map((d) => d.precipitationMm ?? 0));
  const maxGust = Math.max(0, ...daily.map((d) => d.gustMaxKmh ?? 0));
  const maxApparent = Math.max(-999, ...daily.map((d) => d.apparentMax ?? d.tempMax ?? -999));
  const minTemp = Math.min(999, ...daily.map((d) => d.tempMin ?? 999));
  const poorDays = daily.filter((d) => d.workability === "poor");
  const watchDays = daily.filter((d) => d.workability === "watch");

  if (forecast) {
    add("Concrete curing", "build", maxApparent >= 32 || minTemp <= 5 ? "act" : "watch",
      maxApparent >= 32 ? "Hot-weather curing controls" : minTemp <= 5 ? "Cold-weather curing controls" : "Curing conditions to confirm each pour",
      maxApparent >= 32
        ? `Forecast apparent temperature reaches ${maxApparent.toFixed(0)}°C. Plan shade/wind protection, evaporation control, curing water/membrane, pour timing and strength/maturity checks under the project specification.`
        : minTemp <= 5
          ? `Forecast minimum falls to ${minTemp.toFixed(0)}°C. Confirm minimum concrete/ambient limits, insulation/heating, formwork striking and strength-gain evidence under the project specification.`
          : "No extreme heat or cold flag in the 7-day forecast; still record ambient conditions, curing method and test results for each pour.");
    add("Rain delays", "build", maxRain >= 10 ? "act" : maxRain >= 2 ? "watch" : "info",
      maxRain >= 10 ? "Material rain disruption is forecast" : maxRain >= 2 ? "Showers may interrupt outdoor work" : "Little forecast rain this week",
      `Highest forecast daily precipitation is ${maxRain.toFixed(1)} mm. Protect fresh concrete, earthworks, excavations, roofing/deck waterproofing and deliveries; record actual lost time separately from the forecast.`);
    add("Wind", "engineering", maxGust >= 60 ? "act" : maxGust >= 40 ? "watch" : "info",
      maxGust >= 60 ? "Strong gusts forecast" : maxGust >= 40 ? "Gusty periods forecast" : "No strong-gust flag this week",
      `Highest forecast gust is ${maxGust.toFixed(0)} km/h. This is an operational forecast, not a design wind load. Check crane, lifting, facade, roofing, scaffold and ${family === "bridge" ? "deck erection" : family === "tower" ? "tower crane/hoist" : "temporary works"} limits before work.`);
    add("Heat & safety", "build", maxApparent >= 38 ? "act" : maxApparent >= 32 ? "watch" : "info",
      maxApparent >= 32 ? "Heat-stress controls needed" : "Monitor heat, UV and hydration",
      `Highest forecast apparent temperature is ${maxApparent.toFixed(0)}°C${daily.some((d) => (d.uvMax ?? 0) >= 8) ? " and UV reaches a high level" : ""}. Use the site heat plan, shade, water, rest cycles and material-storage controls.`);
    add("Scheduling", "build", poorDays.length ? "act" : watchDays.length ? "watch" : "info",
      poorDays.length ? `${poorDays.length} poor-workability day${poorDays.length === 1 ? "" : "s"} in the next 7` : watchDays.length ? `${watchDays.length} watch day${watchDays.length === 1 ? "" : "s"} in the next 7` : "7-day workability looks favourable",
      poorDays.length || watchDays.length
        ? [...poorDays, ...watchDays].map((d) => `${d.date}: ${d.workabilityNote}`).join(" · ")
        : "Sequence weather-sensitive work while conditions hold, and keep checking the refreshed forecast.");
  }
  if (climate) {
    const annual = climate.annual;
    add("Drainage", "engineering", (annual.precipitationMm ?? 0) >= 1200 ? "act" : (annual.precipitationMm ?? 0) >= 700 ? "watch" : "info",
      `${annual.wettestMonth} is typically wettest`,
      `Typical annual precipitation is about ${annual.precipitationMm ?? "unknown"} mm over ${annual.wetDays ?? "unknown"} wet days (2015–2024 archive mean). Size drainage from local design rainfall intensity, catchment and outfall evidence — monthly totals alone are not a drainage design.`);
    add("Seasonal programme", "site", "watch",
      `${annual.driestMonth} is typically driest; ${annual.hottestMonth} hottest`,
      `${climate.seasonSummary} Put earthworks, foundations, roofing/deck, paving and external finishes in the least exposed seasonal window the contract allows, with explicit weather contingency.`);
    add("Materials", "engineering", "watch",
      `Indicative climate: ${climate.climateZone.code} — ${climate.climateZone.name}`,
      family === "bridge"
        ? "Check coating/corrosion, bearings and joints, deck waterproofing, drainage, thermal movement and inspection access for this exposure. Confirm coastal/de-icing exposure separately; the climate class does not prove it."
        : family === "road"
          ? "Check pavement binder/aggregate, drainage, frost/heat deformation, markings, signs and winter maintenance for this exposure."
          : family === "tower"
            ? "Check facade thermal movement, wind-driven rain, sealants, roof drainage, lift/plant cooling and corrosion exposure."
            : "Check envelope, roof drainage, thermal movement, moisture, corrosion, freeze-thaw/UV exposure and HVAC assumptions for this climate.");
    add("Solar & energy", "studio", "info",
      `Typical solar resource ${annual.solarMjM2Day ?? "unknown"} MJ/m²/day`,
      `Typical sunshine averages ${annual.sunshineHoursDay ?? "unknown"} hours/day. Use orientation, shading, daylight, PV and cooling studies with local design weather files; this archive mean is a planning indicator, not an energy model.`);
    add("Twin operations", "twin", "watch",
      "Weather exposure becomes an operating regime",
      family === "bridge"
        ? "Schedule drainage clearing, bearing/joint inspection, coating checks and post-storm/scour inspections around the wet and windy seasons."
        : family === "road"
          ? "Plan drainage, pavement, sign/lighting and winter/storm response around seasonal peaks."
          : "Plan roof/drainage clearing, facade and plant checks, freeze/heat protection and post-storm inspections around seasonal peaks.");
  }
  if (!forecast && !climate) {
    add("Weather evidence", "site", "act", "Weather not loaded yet",
      "Record coordinates or pick the project place, then load sourced forecast and typical climate. ARCHSPHERE will not substitute another city's weather.");
  }
  return out;
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function getProjectWeather(ctx: Ctx, project: Project, site: Site | null, refresh = false) {
  const db = ctx.db<typeof schema>();
  const latitude = project.latitude ?? site?.latitude ?? null;
  const longitude = project.longitude ?? site?.longitude ?? null;
  const observations = await db.select().from(schema.weatherObservations)
    .where(eq(schema.weatherObservations.projectId, project.id))
    .orderBy(desc(schema.weatherObservations.observedAt), desc(schema.weatherObservations.id));
  const recorded = {
    climate: site?.climate ?? "",
    prevailingWind: site?.prevailingWind ?? "",
    rainfall: site?.rainfall ?? "",
    elevation: site?.elevation ?? "",
    sourceName: site?.sourceName ?? "",
    sourceDate: site?.sourceDate ?? null,
    confidence: site?.confidence ?? "unknown",
  };
  const base = {
    project: {
      id: project.id,
      name: project.name,
      type: project.type,
      family: projectFamily(project.type),
      location: project.location,
      country: project.country,
      countryCode: project.countryCode,
      jurisdiction: project.jurisdiction,
      timezone: project.timezone,
      unitSystem: project.unitSystem,
      latitude,
      longitude,
    },
    recorded,
    observations: observations.map((o) => ({
      id: o.id,
      projectId: o.projectId,
      observedAt: o.observedAt,
      temperatureC: o.temperatureC,
      humidityPct: o.humidityPct,
      rainfallMm: o.rainfallMm,
      windSpeedKmh: o.windSpeedKmh,
      windDirectionDeg: o.windDirectionDeg,
      windDirection: compass(o.windDirectionDeg),
      solarWm2: o.solarWm2,
      conditions: o.conditions,
      source: o.source,
      notes: o.notes,
      createdAt: o.createdAt.toISOString(),
    })),
  };

  if (latitude == null || longitude == null) {
    let candidates: PlaceCandidate[] = [];
    let candidateError = "";
    const query = [project.location, project.jurisdiction].filter(Boolean).join(", ") || project.country;
    if (query) {
      try {
        candidates = await searchPlaces(query, project.countryCode);
      } catch (error) {
        candidateError = error instanceof Error ? error.message : "Place search unavailable.";
      }
    }
    return {
      ...base,
      status: "needs_location" as const,
      message: "Coordinates are not recorded for this project, so no weather has been fetched. Pick the correct place below or enter latitude/longitude in the project foundation — ARCHSPHERE will not guess a nearby city.",
      source: {
        name: WEATHER_SOURCE_NAME,
        forecastUrl: "",
        climateUrl: "",
        fetchedAt: null,
        forecastFetchedAt: null,
        climateFetchedAt: null,
        stale: false,
        error: candidateError,
      },
      resolved: null,
      current: null,
      hourly: [],
      daily: [],
      climate: null,
      candidates,
      unknowns: [
        "Project coordinates and timezone",
        "Current and forecast weather",
        "Typical monthly climate and climate zone",
        "Local design rainfall, wind and flood values",
      ],
      implications: implications(project, null, null),
    };
  }

  const cacheKey = `${latitude.toFixed(4)},${longitude.toFixed(4)}|2015-2024`;
  const [existing] = await db.select().from(schema.weatherSnapshots)
    .where(and(eq(schema.weatherSnapshots.projectId, project.id), eq(schema.weatherSnapshots.cacheKey, cacheKey)))
    .orderBy(desc(schema.weatherSnapshots.updatedAt));
  const now = Date.now();
  const forecastStale = !existing?.forecastJson || !existing.forecastFetchedAt ||
    now - existing.forecastFetchedAt.getTime() > 60 * 60 * 1000;
  const climateStale = !existing?.climateJson || !existing.climateFetchedAt ||
    now - existing.climateFetchedAt.getTime() > 30 * 24 * 60 * 60 * 1000;
  let snapshot: Snapshot | undefined = existing;
  let fetchError = "";
  const fUrl = forecastUrl(latitude, longitude);
  const cUrl = archiveUrl(latitude, longitude);

  if (refresh || forecastStale || climateStale) {
    const [forecastResult, climateResult] = await Promise.allSettled([
      refresh || forecastStale ? fetchJson(fUrl) : Promise.resolve(null),
      refresh || climateStale ? fetchJson(cUrl) : Promise.resolve(null),
    ]);
    const forecastJson = forecastResult.status === "fulfilled" && forecastResult.value
      ? JSON.stringify(forecastResult.value)
      : existing?.forecastJson ?? "";
    const climateJson = climateResult.status === "fulfilled" && climateResult.value
      ? JSON.stringify(climateResult.value)
      : existing?.climateJson ?? "";
    const errors = [forecastResult, climateResult]
      .filter((r): r is PromiseRejectedResult => r.status === "rejected")
      .map((r) => r.reason instanceof Error ? r.reason.message : "Weather source unavailable.");
    fetchError = errors.join(" ");
    if (forecastJson || climateJson) {
      const values = {
        projectId: project.id,
        cacheKey,
        latitude,
        longitude,
        timezone: project.timezone,
        sourceName: WEATHER_SOURCE_NAME,
        sourceUrl: fUrl,
        forecastJson,
        climateJson,
        forecastFetchedAt: forecastResult.status === "fulfilled" && forecastResult.value
          ? new Date()
          : existing?.forecastFetchedAt ?? null,
        climateFetchedAt: climateResult.status === "fulfilled" && climateResult.value
          ? new Date()
          : existing?.climateFetchedAt ?? null,
        updatedAt: new Date(),
      };
      if (existing) {
        const [updated] = await db.update(schema.weatherSnapshots).set(values)
          .where(eq(schema.weatherSnapshots.id, existing.id)).returning();
        snapshot = updated ?? existing;
      } else {
        const [inserted] = await db.insert(schema.weatherSnapshots).values(values).returning();
        snapshot = inserted;
      }
    }
  }

  const forecastRaw = parseJsonObject(snapshot?.forecastJson ?? "");
  const climateRaw = parseJsonObject(snapshot?.climateJson ?? "");
  const forecast = forecastRaw ? parseForecast(forecastRaw) : null;
  const climate = climateRaw ? parseClimate(climateRaw, latitude) : null;
  const stale = !!fetchError && (!!forecast || !!climate);
  const unavailable = !forecast && !climate;
  const fetchedAt = snapshot?.forecastFetchedAt ?? snapshot?.climateFetchedAt ?? null;
  const unknowns = [
    ...(site?.floodRisk === "unknown" || !site ? ["Recorded flood assessment and design flood level"] : []),
    ...(!site?.soil ? ["Ground/geotechnical conditions in wet, dry, hot or frozen weather"] : []),
    "Local regulatory design wind, rainfall intensity and temperature values",
    "Station-observed weather at the exact site (forecast/archive data are model-grid values)",
    ...(climate ? ["Typical humidity from a sourced station/normal"] : ["Typical monthly climate"]),
    ...(!observations.length ? ["Team-recorded site weather observations"] : []),
  ];
  return {
    ...base,
    status: unavailable ? "unavailable" as const : stale ? "stale" as const : "ready" as const,
    message: unavailable
      ? `Weather could not be loaded from Open-Meteo for ${latitude.toFixed(4)}, ${longitude.toFixed(4)}. ${fetchError || "Try refresh; no substitute weather has been shown."}`
      : stale
        ? `Showing the last sourced weather snapshot because refresh failed. ${fetchError}`
        : "Current/forecast values and 2015–2024 typical climate are loaded for the recorded coordinates, with source and fetch time.",
    source: {
      name: WEATHER_SOURCE_NAME,
      forecastUrl: fUrl,
      climateUrl: cUrl,
      fetchedAt: fetchedAt?.toISOString() ?? null,
      forecastFetchedAt: snapshot?.forecastFetchedAt?.toISOString() ?? null,
      climateFetchedAt: snapshot?.climateFetchedAt?.toISOString() ?? null,
      stale,
      error: fetchError,
    },
    resolved: forecast || climate ? {
      latitude: forecast?.latitude ?? climate?.latitude ?? latitude,
      longitude: forecast?.longitude ?? climate?.longitude ?? longitude,
      timezone: forecast?.timezone || climate?.timezone || project.timezone,
      elevation: forecast?.elevation ?? climate?.elevation ?? null,
    } : null,
    current: forecast?.current ?? null,
    hourly: forecast?.hourly ?? [],
    daily: forecast?.daily ?? [],
    climate,
    candidates: [] as PlaceCandidate[],
    unknowns,
    implications: implications(project, forecast, climate),
  };
}

export async function weatherContextSummary(ctx: Ctx, project: Project): Promise<{ facts: string; source: string | null }> {
  const db = ctx.db<typeof schema>();
  const [snapshot] = await db.select().from(schema.weatherSnapshots)
    .where(eq(schema.weatherSnapshots.projectId, project.id))
    .orderBy(desc(schema.weatherSnapshots.updatedAt));
  const observations = await db.select().from(schema.weatherObservations)
    .where(eq(schema.weatherObservations.projectId, project.id))
    .orderBy(desc(schema.weatherObservations.observedAt));
  if (!snapshot && !observations.length) {
    return {
      facts: project.latitude != null && project.longitude != null
        ? `Weather: coordinates ${project.latitude}, ${project.longitude} are recorded but no sourced weather snapshot has been loaded in Site yet. Do not invent current weather or climate values.`
        : "Weather: coordinates are not recorded and no sourced weather snapshot exists. Do not invent weather or climate for this project.",
      source: null,
    };
  }
  const forecastRaw = parseJsonObject(snapshot?.forecastJson ?? "");
  const climateRaw = parseJsonObject(snapshot?.climateJson ?? "");
  const forecast = forecastRaw ? parseForecast(forecastRaw) : null;
  const climate = climateRaw && project.latitude != null ? parseClimate(climateRaw, project.latitude) : null;
  const parts: string[] = [];
  if (forecast?.current) {
    const c = forecast.current;
    parts.push(`Weather snapshot current/forecast (${forecast.timezone || project.timezone || "timezone not recorded"}): ${c.condition}, ${c.temperatureC ?? "?"}°C (feels ${c.apparentTemperatureC ?? "?"}°C), humidity ${c.humidityPct ?? "?"}%, precipitation ${c.precipitationMm ?? "?"} mm, wind ${c.windSpeedKmh ?? "?"} km/h from ${c.windDirection} gusting ${c.windGustKmh ?? "?"} km/h. Next 7 days: ${forecast.daily.map((d) => `${d.date} ${d.tempMin ?? "?"}–${d.tempMax ?? "?"}°C, rain ${d.precipitationMm ?? "?"} mm/${d.precipitationProbability ?? "?"}%, gust ${d.gustMaxKmh ?? "?"} km/h, ${d.workability}`).join("; ")}. Forecast is operational guidance, never a design wind/rainfall value.`);
  }
  if (climate) {
    parts.push(`Typical climate 2015–2024 archive mean: indicative ${climate.climateZone.code} ${climate.climateZone.name}; annual precipitation ${climate.annual.precipitationMm ?? "?"} mm, wettest ${climate.annual.wettestMonth}, driest ${climate.annual.driestMonth}, hottest ${climate.annual.hottestMonth}, coldest ${climate.annual.coldestMonth}, solar ${climate.annual.solarMjM2Day ?? "?"} MJ/m²/day. ${climate.seasonSummary} Typical values are not local code/design values.`);
  }
  if (observations.length) {
    parts.push(`Team-recorded weather observations: ${observations.slice(0, 10).map((o) => `${o.observedAt} ${o.conditions || "conditions not described"}${o.temperatureC != null ? `, ${o.temperatureC}°C` : ""}${o.rainfallMm != null ? `, rain ${o.rainfallMm} mm` : ""}${o.windSpeedKmh != null ? `, wind ${o.windSpeedKmh} km/h` : ""} (source ${o.source || "not recorded"})`).join("; ")}.`);
  }
  return {
    facts: parts.join("\n"),
    source: snapshot
      ? `Open-Meteo weather/climate snapshot for ${snapshot.latitude}, ${snapshot.longitude} — forecast fetched ${snapshot.forecastFetchedAt?.toISOString() ?? "not recorded"}, climate fetched ${snapshot.climateFetchedAt?.toISOString() ?? "not recorded"}. Model/reanalysis data, not a site station or design value`
      : `Team-recorded weather observations — ${observations.length} records`,
  };
}
