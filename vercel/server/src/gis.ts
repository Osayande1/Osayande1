/**
 * Live GIS from open sources that genuinely work — no key, no account.
 *
 * - OpenStreetMap raster tiles are drawn by the client (tile math, no
 *   library); this module fetches the data behind the map.
 * - Nominatim reverse-geocodes the project coordinates into a real place
 *   name and address parts (OpenStreetMap data, community-maintained).
 * - Overpass finds real nearby features (roads, buildings, water, rail,
 *   amenities, shops) within a radius of the site, with a real bearing
 *   and distance for each, and the administrative boundaries that
 *   contain the site (is_in), including the boundary polygon of the
 *   most local area when Overpass returns its geometry.
 * - Open-Meteo elevation gives real terrain: site elevation, the range
 *   across the plot, an approximate gradient and aspect.
 * - Open-Meteo current weather gives real wind, rain and humidity now.
 * - Sunrise, sunset, solar noon and maximum solar altitude are
 *   astronomy from the coordinates (NOAA declination / equation-of-time
 *   approximation, standard 90.833° sunrise zenith); cross-checked
 *   against client/src/solar.ts in the acceptance tests.
 *
 * What is NOT here, and is labelled unavailable in the UI with the exact
 * source that would be needed: zoning/planning maps (the planning
 * authority's map for the jurisdiction), land registry / cadastral
 * boundaries (the national or state land registry), and floodplain maps
 * (the national flood authority's floodplain data). OpenStreetMap is
 * community data, not an authoritative survey — the panel says so.
 * A per-country table names the authority for the common markets; every
 * other country falls back to a generic "ask this authority" line.
 *
 * A project can also register an external GeoJSON layer (a public URL
 * from a real provider — e.g. a planning authority's open-data feed).
 * fetchExternalGeoJsonLayer validates that the URL really serves a
 * GeoJSON FeatureCollection and reports what it contains; it never
 * invents features. The layer record itself lives in the database
 * (migration 0029); no key or secret is stored.
 *
 * Sources are named with their fetch date on every snapshot; a failed
 * source produces a partial/failed snapshot, never invented data.
 */

export type GisPlace = {
  displayName: string;
  address: Record<string, string>;
  placeType: string;
  importance: number | null;
};

export type GisNearbyFeature = {
  kind: "road" | "building" | "water" | "rail" | "amenity" | "shop";
  name: string;
  detail: string;
  distanceM: number;
  /** Degrees clockwise from north, site → feature. */
  bearingDeg: number;
  /** Compass word for the bearing, e.g. "north-east". */
  direction: string;
  lat: number;
  lon: number;
};

export type GisUnavailable = { layer: string; neededSource: string; note: string };

export type GisTerrain = {
  /** Elevation at the site coordinates (m above sea level). */
  elevationM: number | null;
  minM: number | null;
  maxM: number | null;
  /** Approximate fall across the sampled points, as a percentage. */
  gradientPct: number | null;
  /** Downhill direction, e.g. "south-west", or null when flat/unknown. */
  aspect: string | null;
  source: string;
};

export type GisBoundary = {
  name: string;
  adminLevel: number | null;
  type: string;
  /** Polygon area (m²) when Overpass returned the boundary geometry. */
  areaM2: number | null;
  perimeterM: number | null;
};

export type GisWeatherNow = {
  temperatureC: number | null;
  windKmh: number | null;
  windDirectionDeg: number | null;
  windCompass: string | null;
  precipitationMm: number | null;
  humidityPct: number | null;
  source: string;
};

export type GisSun = {
  sunrise: string | null;
  sunset: string | null;
  solarNoon: string | null;
  maxAltitudeDeg: number | null;
  dayLengthMin: number | null;
  timezone: string;
};

export type GisExtra = {
  terrain: GisTerrain | null;
  boundaries: GisBoundary[];
  weatherNow: GisWeatherNow | null;
  sun: GisSun | null;
};

export type GisFetchResult = {
  place: GisPlace | null;
  nearby: GisNearbyFeature[];
  unavailable: GisUnavailable[];
  extra: GisExtra;
  status: "ok" | "partial" | "failed";
  error: string;
};

const NOMINATIM_HOST = "https://nominatim.openstreetmap.org/reverse";
const OVERPASS_HOST = "https://overpass-api.de/api/interpreter";
const OPEN_METEO_ELEVATION = "https://api.open-meteo.com/v1/elevation";
const OPEN_METEO_FORECAST = "https://api.open-meteo.com/v1/forecast";

const USER_AGENT = "ARCHSPHERE GIS (Hatch Space archsphere)";

async function fetchJson(url: string, timeoutMs = 20000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchOverpass(query: string, timeoutMs = 25000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(OVERPASS_HOST, {
      method: "POST",
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: `data=${encodeURIComponent(query)}`,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = (lat1 * Math.PI) / 180, p2 = (lat2 * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function compassWord(deg: number): string {
  return ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][
    Math.round((((deg % 360) + 360) % 360) / 45) % 8
  ]!;
}

/* ------------------------------------------------------------------ */
/* Authoritative sources that would be needed, per country.            */
/* These name the public authority to ask — they are not data, and    */
/* the panel tells the user to verify the route locally.              */
/* ------------------------------------------------------------------ */

type AuthorityRow = { zoning: string; cadastre: string; flood: string };

const AUTHORITIES: Record<string, AuthorityRow> = {
  NG: {
    zoning: "The state Physical Planning Permit Authority — in Lagos, LASPPPA (Lagos State Physical Planning Permit Authority) — and the approved layout / scheme for the area",
    cadastre: "The state Lands Bureau / state GIS — in Lagos, the Lagos State Lands Bureau — survey plan and Certificate of Occupancy records",
    flood: "Nigeria Hydrological Services Agency (NIHSA) floodplain and flood-risk data",
  },
  GB: {
    zoning: "The local planning authority's Local Plan and planning portal (planning permission record)",
    cadastre: "HM Land Registry title plan for the title",
    flood: "Environment Agency flood map for planning (flood zones)",
  },
  US: {
    zoning: "The city/county planning department's zoning map and ordinance",
    cadastre: "The county recorder / assessor parcel map for the parcel",
    flood: "FEMA Flood Map Service Center — the flood insurance rate map (FIRM) panel for the parcel",
  },
  DE: {
    zoning: "The Bauamt / municipality's Bebauungsplan (binding land-use plan)",
    cadastre: "The Katasteramt — Liegenschaftskataster (official cadastral survey)",
    flood: "The state Hochwassergefahrenkarten (flood hazard maps)",
  },
  FR: {
    zoning: "The mairie — Plan Local d'Urbanisme (PLU) for the commune",
    cadastre: "The cadastre (DGFiP) parcel plan",
    flood: "The Plan de Prévention des Risques d'Inondation (PPRI) for the commune",
  },
  IN: {
    zoning: "The municipal / development authority master plan and zoning for the area",
    cadastre: "The state land records / survey department (e.g. Bhulekh / state revenue records)",
    flood: "Central Water Commission / state flood hazard maps",
  },
  KE: {
    zoning: "The county government physical planning department's plan",
    cadastre: "The Ministry of Lands — Ardhisasa / title registry records",
    flood: "Water Resources Authority flood-risk mapping",
  },
  GH: {
    zoning: "The district assembly / Land Use and Spatial Planning Authority (LUSPA) plan",
    cadastre: "The Lands Commission title and parcel records",
    flood: "Hydrological Services Department flood data",
  },
  ZA: {
    zoning: "The municipal town-planning scheme for the erf",
    cadastre: "The Surveyor-General / Deeds Office cadastral records",
    flood: "The municipal / national flood-line data for the catchment",
  },
  AE: {
    zoning: "The municipality planning department (e.g. Dubai Municipality / DDA) master plan",
    cadastre: "The land department / municipal cadastral records (e.g. Dubai Land Department)",
    flood: "The municipality flood and drainage masterplan data",
  },
  AU: {
    zoning: "The local council planning scheme for the lot",
    cadastre: "The state land titles office (e.g. NSW Land Registry Services) deposited plan",
    flood: "The local council / state flood mapping for the lot",
  },
  CA: {
    zoning: "The municipal zoning by-law and official plan",
    cadastre: "The provincial land titles / registry office parcel record",
    flood: "The provincial / municipal floodplain mapping for the property",
  },
};

export function authorityFor(countryCode: string | null | undefined, country: string): AuthorityRow | null {
  const code = (countryCode ?? "").trim().toUpperCase();
  if (code && AUTHORITIES[code]) return AUTHORITIES[code]!;
  const name = country.trim().toLowerCase();
  const byName: Record<string, string> = {
    nigeria: "NG", "united kingdom": "GB", england: "GB", "united states": "US", usa: "US",
    germany: "DE", france: "FR", india: "IN", kenya: "KE", ghana: "GH",
    "south africa": "ZA", "united arab emirates": "AE", uae: "AE", australia: "AU", canada: "CA",
  };
  const mapped = byName[name];
  return mapped ? AUTHORITIES[mapped]! : null;
}

export function unavailableLayers(jurisdiction: string, country: string, countryCode?: string | null): GisUnavailable[] {
  const place = [jurisdiction, country].filter(Boolean).join(", ") || "this jurisdiction";
  const auth = authorityFor(countryCode, country);
  return [
    {
      layer: "Zoning / planning map",
      neededSource: auth?.zoning ?? `The planning authority's zoning map for ${place}`,
      note: "Setbacks, coverage and height limits in ARCHSPHERE are the values you recorded — they are not read from an authority map.",
    },
    {
      layer: "Land registry / cadastral boundaries",
      neededSource: auth?.cadastre ?? `The national or state land registry for ${place} (e.g. Nigeria: the state GIS / Lands Bureau survey plan)`,
      note: "The plot boundary shown is the rectangle from your recorded dimensions, not a surveyed cadastral parcel.",
    },
    {
      layer: "Satellite / aerial imagery",
      neededSource: "A licensed aerial-imagery provider or the authority orthophoto for this place",
      note: "The live map here is a street map with recorded layers over it. Satellite imagery is not provided, and no image is drawn to imitate it.",
    },
    {
      layer: "Surveyed topographic contours",
      neededSource: "A topographic / level survey, or a national elevation model for this place",
      note: "Terrain context comes from sampled elevation and the slope you recorded; contours on the map canvas are schematic and labelled as such.",
    },
    {
      layer: "Floodplain / flood-risk map",
      neededSource: auth?.flood ?? `The national flood authority's floodplain data for ${place}`,
      note: "Flood risk stays 'unknown' until a flood map or a site assessment is recorded.",
    },
  ];
}

/* ------------------------------------------------------------------ */
/* Nominatim + Overpass                                               */
/* ------------------------------------------------------------------ */

async function reverseGeocode(lat: number, lon: number): Promise<GisPlace | null> {
  const url = `${NOMINATIM_HOST}?format=jsonv2&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`;
  const data = await fetchJson(url);
  if (!isRecord(data) || typeof data.display_name !== "string") return null;
  const address: Record<string, string> = {};
  if (isRecord(data.address)) {
    for (const [k, v] of Object.entries(data.address)) if (typeof v === "string") address[k] = v;
  }
  return {
    displayName: data.display_name,
    address,
    placeType: typeof data.type === "string" ? data.type : "",
    importance: typeof data.importance === "number" ? data.importance : null,
  };
}

async function nearbyFeatures(lat: number, lon: number, radiusM = 500): Promise<GisNearbyFeature[]> {
  const query = `[out:json][timeout:20];(
    way["highway"]["name"](around:${radiusM},${lat},${lon});
    way["building"](around:${radiusM},${lat},${lon});
    way["natural"="water"](around:${radiusM},${lat},${lon});
    way["railway"](around:${radiusM},${lat},${lon});
    node["amenity"](around:${radiusM},${lat},${lon});
    node["shop"](around:${radiusM},${lat},${lon});
  );out tags center 120;`;
  const data = await fetchOverpass(query);
  if (!isRecord(data) || !Array.isArray(data.elements)) return [];
  const out: GisNearbyFeature[] = [];
  for (const el of data.elements) {
    if (!isRecord(el) || !isRecord(el.tags)) continue;
    const tags = el.tags as Record<string, unknown>;
    const lat2 = typeof el.lat === "number" ? el.lat
      : isRecord(el.center) && typeof el.center.lat === "number" ? el.center.lat : null;
    const lon2 = typeof el.lon === "number" ? el.lon
      : isRecord(el.center) && typeof el.center.lon === "number" ? el.center.lon : null;
    if (lat2 == null || lon2 == null) continue;
    const name = typeof tags.name === "string" ? tags.name : "";
    let kind: GisNearbyFeature["kind"] | null = null;
    let detail = "";
    if (typeof tags.highway === "string") { kind = "road"; detail = String(tags.highway); }
    else if (typeof tags.building === "string") { kind = "building"; detail = String(tags.building); }
    else if (tags.natural === "water") { kind = "water"; detail = typeof tags.water === "string" ? tags.water : "water"; }
    else if (typeof tags.railway === "string") { kind = "rail"; detail = String(tags.railway); }
    else if (typeof tags.amenity === "string") { kind = "amenity"; detail = String(tags.amenity); }
    else if (typeof tags.shop === "string") { kind = "shop"; detail = String(tags.shop); }
    if (!kind) continue;
    const b = bearingDeg(lat, lon, lat2, lon2);
    out.push({
      kind,
      name: name || `(unnamed ${detail})`,
      detail,
      distanceM: Math.round(haversineM(lat, lon, lat2, lon2)),
      bearingDeg: Math.round(b),
      direction: compassWord(b),
      lat: lat2,
      lon: lon2,
    });
  }
  // Nearest first, capped so the panel stays readable.
  out.sort((a, b) => a.distanceM - b.distanceM);
  return out.slice(0, 60);
}

/** Administrative boundaries that contain the site (Overpass is_in).
 * is_in returns area objects (relation id + 3 600 000 000); the
 * relation id is recovered from the area id when the boundary polygon
 * is needed. Timezone areas are not administrative and are skipped. */
async function containingBoundaries(lat: number, lon: number): Promise<GisBoundary[]> {
  const query = `[out:json][timeout:20];is_in(${lat},${lon});out tags;`;
  const data = await fetchOverpass(query);
  if (!isRecord(data) || !Array.isArray(data.elements)) return [];
  const areas: { id: number; name: string; adminLevel: number | null; type: string }[] = [];
  for (const el of data.elements) {
    if (!isRecord(el) || el.type !== "area" || typeof el.id !== "number" || !isRecord(el.tags)) continue;
    const tags = el.tags as Record<string, unknown>;
    const name = typeof tags.name === "string" ? tags.name : "";
    if (!name) continue;
    const adminLevel = typeof tags.admin_level === "string" ? Number(tags.admin_level) || null : null;
    const isAdmin = tags.boundary === "administrative" || adminLevel != null;
    if (!isAdmin) continue; // e.g. timezone areas
    areas.push({
      id: el.id,
      name,
      adminLevel,
      type: typeof tags.boundary === "string" ? tags.boundary : "administrative",
    });
  }
  // Most local first (highest admin_level), then by name.
  areas.sort((a, b) => (b.adminLevel ?? 0) - (a.adminLevel ?? 0) || a.name.localeCompare(b.name));
  const out: GisBoundary[] = areas.slice(0, 8).map((a) => ({
    name: a.name, adminLevel: a.adminLevel, type: a.type, areaM2: null, perimeterM: null,
  }));
  // Boundary polygon for the most local area, when Overpass returns geometry.
  const local = areas[0];
  const relationId = local && local.id >= 3600000000 ? local.id - 3600000000 : null;
  if (local && relationId) {
    try {
      const geom = await fetchOverpass(`[out:json][timeout:20];rel(${relationId});out geom;`, 20000);
      const poly = largestOuterPolygon(geom);
      if (poly) {
        const { areaM2, perimeterM } = polygonAreaPerimeter(poly, lat);
        const target = out.find((b) => b.name === local.name && b.adminLevel === local.adminLevel);
        if (target) { target.areaM2 = Math.round(areaM2); target.perimeterM = Math.round(perimeterM); }
      }
    } catch {
      // Geometry is a bonus; the boundary list above still stands.
    }
  }
  return out;
}

type LatLon = { lat: number; lon: number };

function largestOuterPolygon(data: unknown): LatLon[] | null {
  if (!isRecord(data) || !Array.isArray(data.elements)) return null;
  let best: LatLon[] | null = null;
  for (const el of data.elements) {
    if (!isRecord(el) || el.type !== "relation" || !Array.isArray(el.members)) continue;
    for (const member of el.members) {
      if (!isRecord(member) || member.role !== "outer" || !Array.isArray(member.geometry)) continue;
      const pts: LatLon[] = [];
      for (const g of member.geometry) {
        if (isRecord(g) && typeof g.lat === "number" && typeof g.lon === "number") pts.push({ lat: g.lat, lon: g.lon });
      }
      if (pts.length >= 4 && (!best || pts.length > best.length)) best = pts;
    }
  }
  return best;
}

/** Area (m²) and perimeter (m) of a lat/lon polygon, equirectangular about its mean latitude. */
export function polygonAreaPerimeter(poly: LatLon[], refLat: number): { areaM2: number; perimeterM: number } {
  const r = 6371000;
  const cosLat = Math.cos((refLat * Math.PI) / 180);
  const xy = poly.map((p) => [(p.lon * Math.PI) / 180 * r * cosLat, (p.lat * Math.PI) / 180 * r] as const);
  let area = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i]!;
    const [x2, y2] = xy[(i + 1) % xy.length]!;
    area += x1 * y2 - x2 * y1;
  }
  let perimeter = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
    perimeter += haversineM(a.lat, a.lon, b.lat, b.lon);
  }
  return { areaM2: Math.abs(area) / 2, perimeterM: perimeter };
}

/* ------------------------------------------------------------------ */
/* Terrain — Open-Meteo elevation                                     */
/* ------------------------------------------------------------------ */

async function fetchTerrain(lat: number, lon: number): Promise<GisTerrain | null> {
  // Centre + N/E/S/W at 150 m: a real gradient and aspect, not a single point.
  const dLat = 150 / 111320;
  const dLon = 150 / (111320 * Math.cos((lat * Math.PI) / 180));
  const pts: [number, number][] = [
    [lat, lon], [lat + dLat, lon], [lat - dLat, lon], [lat, lon + dLon], [lat, lon - dLon],
  ];
  const url = `${OPEN_METEO_ELEVATION}?latitude=${pts.map((p) => p[0].toFixed(6)).join(",")}&longitude=${pts.map((p) => p[1].toFixed(6)).join(",")}`;
  const data = await fetchJson(url);
  if (!isRecord(data) || !Array.isArray(data.elevation) || data.elevation.length !== 5) return null;
  const vals = (data.elevation as unknown[]).map((v) => (typeof v === "number" ? v : null));
  if (vals.some((v) => v == null)) return null;
  const nums = vals as number[];
  const c = nums[0]!, n = nums[1]!, s = nums[2]!, e = nums[3]!, w = nums[4]!;
  const minM = Math.min(...nums);
  const maxM = Math.max(...nums);
  const range = maxM - minM;
  // Downhill direction from the N/S and E/W differences.
  const dNorth = n - s; // >0 means ground rises to the north
  const dEast = e - w;
  const slopeMag = Math.hypot(dNorth, dEast);
  const gradientPct = range > 0 ? (range / 300) * 100 : 0;
  let aspect: string | null = null;
  if (slopeMag > 0.5) {
    // Downhill vector points away from the rise: (-dEast, -dNorth) in (east, north).
    const downhillBearing = ((Math.atan2(-dEast, -dNorth) * 180) / Math.PI + 360) % 360;
    aspect = compassWord(downhillBearing);
  }
  return {
    elevationM: Math.round(c * 10) / 10, minM: Math.round(minM * 10) / 10, maxM: Math.round(maxM * 10) / 10,
    gradientPct: Math.round(gradientPct * 100) / 100, aspect,
    source: "Open-Meteo elevation (SRTM-derived), 5 samples within 150 m of the site",
  };
}

/* ------------------------------------------------------------------ */
/* Current weather now — Open-Meteo                                   */
/* ------------------------------------------------------------------ */

async function fetchWeatherNow(lat: number, lon: number): Promise<GisWeatherNow | null> {
  const url = `${OPEN_METEO_FORECAST}?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_direction_10m&timezone=auto`;
  const data = await fetchJson(url);
  if (!isRecord(data) || !isRecord(data.current)) return null;
  const cur = data.current as Record<string, unknown>;
  const num = (k: string) => (typeof cur[k] === "number" ? (cur[k] as number) : null);
  const dir = num("wind_direction_10m");
  return {
    temperatureC: num("temperature_2m"),
    windKmh: num("wind_speed_10m"),
    windDirectionDeg: dir,
    windCompass: dir != null ? compassWord(dir) : null,
    precipitationMm: num("precipitation"),
    humidityPct: num("relative_humidity_2m"),
    source: "Open-Meteo current weather at the site coordinates",
  };
}

/* ------------------------------------------------------------------ */
/* Sun times — NOAA declination / equation-of-time approximation.      */
/* Sunrise/sunset use the standard 90.833° zenith (refraction + disc). */
/* Times are formatted in the project timezone when given, else UTC.   */
/* ------------------------------------------------------------------ */

export function sunTimes(lat: number, lon: number, date: Date, timezone?: string | null): GisSun {
  const rad = (d: number) => (d * Math.PI) / 180;
  const deg = (r: number) => (r * 180) / Math.PI;
  const dayOfYear = Math.floor((date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 0)) / 86400000);
  const declination = -23.44 * Math.cos(rad((360 / 365) * (dayOfYear + 10)));
  const b = rad((360 / 365) * (dayOfYear - 81));
  const eqTimeMin = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const solarNoonUtcH = 12 - lon / 15 - eqTimeMin / 60;
  const cosOmega = (Math.cos(rad(90.833)) - Math.sin(rad(lat)) * Math.sin(rad(declination)))
    / (Math.cos(rad(lat)) * Math.cos(rad(declination)));
  const tz = timezone || "UTC";
  const fmt = (utcHours: number): string | null => {
    const ms = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
      + utcHours * 3600000;
    try {
      return new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz,
      }).format(new Date(ms));
    } catch {
      return null;
    }
  };
  if (cosOmega > 1 || cosOmega < -1) {
    // Polar day / polar night: no sunrise or sunset on this date.
    return {
      sunrise: null, sunset: null, solarNoon: fmt(solarNoonUtcH),
      maxAltitudeDeg: Math.round((90 - Math.abs(lat - declination)) * 10) / 10,
      dayLengthMin: cosOmega < -1 ? 1440 : 0, timezone: tz,
    };
  }
  const omegaDeg = deg(Math.acos(cosOmega));
  const halfDayH = omegaDeg / 15;
  return {
    sunrise: fmt(solarNoonUtcH - halfDayH),
    sunset: fmt(solarNoonUtcH + halfDayH),
    solarNoon: fmt(solarNoonUtcH),
    maxAltitudeDeg: Math.round((90 - Math.abs(lat - declination)) * 10) / 10,
    dayLengthMin: Math.round(halfDayH * 2 * 60),
    timezone: tz,
  };
}

/* ------------------------------------------------------------------ */
/* External GeoJSON layer — the plug-in point for a real authority     */
/* feed. Validates the URL really serves a FeatureCollection.          */
/* ------------------------------------------------------------------ */

export type ExternalGeoJsonCheck = {
  featureCount: number;
  bbox: [number, number, number, number] | null;
  propertyKeys: string[];
};

export async function fetchExternalGeoJsonLayer(url: string): Promise<ExternalGeoJsonCheck> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("That is not a valid URL.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("The layer URL must be http(s).");
  }
  let data: unknown;
  try {
    data = await fetchJson(url, 25000);
  } catch {
    throw new Error("That URL did not return a GeoJSON FeatureCollection — check it is a public GeoJSON feed, not a web page or a WMS service.");
  }
  if (!isRecord(data) || data.type !== "FeatureCollection" || !Array.isArray(data.features)) {
    throw new Error("That URL did not return a GeoJSON FeatureCollection — check it is a public GeoJSON feed, not a web page or a WMS service.");
  }
  const features = data.features as unknown[];
  const keys = new Set<string>();
  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  let scanned = 0;
  const walk = (coords: unknown, depth: number) => {
    if (depth > 6 || scanned > 5000) return;
    if (Array.isArray(coords) && coords.length >= 2 && typeof coords[0] === "number" && typeof coords[1] === "number") {
      scanned++;
      const lon = coords[0], lat = coords[1];
      if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
        minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat);
        minLon = Math.min(minLon, lon); maxLon = Math.max(maxLon, lon);
      }
      return;
    }
    if (Array.isArray(coords)) for (const c of coords) walk(c, depth + 1);
  };
  for (const f of features.slice(0, 2000)) {
    if (!isRecord(f)) continue;
    if (isRecord(f.properties)) for (const k of Object.keys(f.properties)) keys.add(k);
    if (isRecord(f.geometry)) walk((f.geometry as Record<string, unknown>).coordinates, 0);
  }
  return {
    featureCount: features.length,
    bbox: minLat === Infinity ? null : [minLon, minLat, maxLon, maxLat],
    propertyKeys: [...keys].slice(0, 20),
  };
}

/**
 * Fetch live GIS for a coordinate pair. Each source is attempted
 * independently: if one fails, the others still land and the status is
 * `partial` with the error recorded — never silent, never invented.
 */
export async function fetchSiteGis(
  lat: number, lon: number, jurisdiction: string, country: string,
  countryCode?: string | null, timezone?: string | null,
): Promise<GisFetchResult> {
  const unavailable = unavailableLayers(jurisdiction, country, countryCode);
  const [placeResult, nearbyResult, terrainResult, boundariesResult, weatherResult] = await Promise.allSettled([
    reverseGeocode(lat, lon),
    nearbyFeatures(lat, lon),
    fetchTerrain(lat, lon),
    containingBoundaries(lat, lon),
    fetchWeatherNow(lat, lon),
  ]);
  const place = placeResult.status === "fulfilled" ? placeResult.value : null;
  const nearby = nearbyResult.status === "fulfilled" ? nearbyResult.value : [];
  const terrain = terrainResult.status === "fulfilled" ? terrainResult.value : null;
  const boundaries = boundariesResult.status === "fulfilled" ? boundariesResult.value : [];
  const weatherNow = weatherResult.status === "fulfilled" ? weatherResult.value : null;
  let sun: GisSun | null = null;
  try {
    sun = sunTimes(lat, lon, new Date(), timezone);
  } catch {
    sun = null;
  }
  const errors: string[] = [];
  if (placeResult.status === "rejected") errors.push(`Place lookup (Nominatim): ${errorText(placeResult.reason)}`);
  if (nearbyResult.status === "rejected") errors.push(`Nearby features (Overpass): ${errorText(nearbyResult.reason)}`);
  if (terrainResult.status === "rejected") errors.push(`Terrain (Open-Meteo elevation): ${errorText(terrainResult.reason)}`);
  if (boundariesResult.status === "rejected") errors.push(`Boundaries (Overpass is_in): ${errorText(boundariesResult.reason)}`);
  if (weatherResult.status === "rejected") errors.push(`Weather now (Open-Meteo): ${errorText(weatherResult.reason)}`);
  const status = errors.length === 0 ? "ok" : place || nearby.length ? "partial" : "failed";
  return {
    place, nearby, unavailable,
    extra: { terrain, boundaries, weatherNow, sun },
    status, error: errors.join(" · "),
  };
}

function errorText(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}
