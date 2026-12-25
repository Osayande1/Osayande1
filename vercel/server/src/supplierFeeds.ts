/**
 * Live supplier feed ingestion (item 6).
 *
 * A feed is a supplier-published price list at a public URL — JSON or CSV.
 * This module only fetches and validates: it never writes to the ledger.
 * Accepted rows become supplier submissions (source = the feed name and
 * URL) and still need a named verifier before any price reaches the
 * material-price ledger. Rejected rows are reported with a reason, never
 * silently dropped, and a failed fetch never invents a price.
 *
 * Real public lists rarely use ARCHSPHERE's column names, so a feed may
 * declare a column mapping (migration 0030): which column holds the
 * material, the price, the unit and the price date, and either a currency
 * column or one fixed 3-letter currency (same for country). The mapping
 * only says where to look — every row still needs a positive price, a
 * valid currency and a valid date, or it is rejected with a reason.
 *
 * Feeds are public-URL only: no supplier API key or secret is ever stored
 * (ARCHSPHERE has no secrets store). A supplier whose list needs
 * authentication stays on manual submissions until the founder approves a
 * secrets arrangement.
 */

/** One validated price row from a feed, ready to become a submission. */
export type FeedRow = {
  material: string;
  productName: string;
  brand: string;
  specification: string;
  unit: string;
  price: number;
  currency: string;
  country: string;
  countryCode: string;
  region: string;
  city: string;
  supplier: string;
  availability: string;
  deliveryCharge: number | null;
  priceDate: string;
};

export type FeedRejection = { row: number; reason: string };

export const FEED_FORMAT_DOC =
  "JSON: an array (or {\"prices\": [...]}) of objects with material, price, currency, unit and priceDate (YYYY-MM-DD); " +
  "country (or a fixed country on the feed), and optional productName, brand, specification, countryCode, region, city, supplier, availability, deliveryCharge. " +
  "CSV: a header row with the same column names (material, price, currency, unit, priceDate required). " +
  "If a list uses different column names, set the feed's column mapping (material, price, unit and date columns; a currency column or one fixed 3-letter currency; same for country). " +
  "Every row needs a source date; rows without a valid price, currency or date are rejected with a reason.";

/**
 * Column mapping for one feed (migration 0030). Empty string means "not
 * set". Defaults are the documented format above.
 */
export type FeedColumnMapping = {
  materialColumn: string;
  priceColumn: string;
  currencyColumn: string;
  currencyFixed: string;
  dateColumn: string;
  unitColumn: string;
  countryFixed: string;
  countryCodeFixed: string;
};

export const DEFAULT_FEED_MAPPING: FeedColumnMapping = {
  materialColumn: "material",
  priceColumn: "price",
  currencyColumn: "",
  currencyFixed: "",
  dateColumn: "priceDate",
  unitColumn: "unit",
  countryFixed: "",
  countryCodeFixed: "",
};

const COLUMN_RE = /^[A-Za-z0-9_]+$/;

/** Validate a feed's column mapping. Returns the normalised mapping, or throws with a plain-language reason. */
export function normalizeFeedMapping(input: Partial<FeedColumnMapping>): FeedColumnMapping {
  const m: FeedColumnMapping = {
    materialColumn: (input.materialColumn ?? DEFAULT_FEED_MAPPING.materialColumn).trim() || DEFAULT_FEED_MAPPING.materialColumn,
    priceColumn: (input.priceColumn ?? DEFAULT_FEED_MAPPING.priceColumn).trim() || DEFAULT_FEED_MAPPING.priceColumn,
    currencyColumn: (input.currencyColumn ?? "").trim(),
    currencyFixed: (input.currencyFixed ?? "").trim().toUpperCase(),
    dateColumn: (input.dateColumn ?? DEFAULT_FEED_MAPPING.dateColumn).trim() || DEFAULT_FEED_MAPPING.dateColumn,
    unitColumn: (input.unitColumn ?? DEFAULT_FEED_MAPPING.unitColumn).trim() || DEFAULT_FEED_MAPPING.unitColumn,
    countryFixed: (input.countryFixed ?? "").trim(),
    countryCodeFixed: (input.countryCodeFixed ?? "").trim().toUpperCase(),
  };
  for (const [label, value] of [
    ["material column", m.materialColumn],
    ["price column", m.priceColumn],
    ["currency column", m.currencyColumn],
    ["date column", m.dateColumn],
    ["unit column", m.unitColumn],
  ] as const) {
    if (value && !COLUMN_RE.test(value))
      throw new Error(`The ${label} name may only contain letters, numbers and underscores.`);
  }
  if (m.currencyColumn && m.currencyFixed)
    throw new Error("Set either a currency column or one fixed currency for the feed, not both.");
  if (m.currencyFixed && !/^[A-Z]{3}$/.test(m.currencyFixed))
    throw new Error("A fixed currency must be a 3-letter code, e.g. USD or NGN.");
  if (m.countryCodeFixed && !/^[A-Z]{2,3}$/.test(m.countryCodeFixed))
    throw new Error("A fixed country code must be 2 or 3 letters, e.g. US or NGA.");
  return m;
}

/** A feed row's mapping, read back from a stored feed record. */
export function mappingFromFeed(feed: {
  materialColumn?: string | null; priceColumn?: string | null; currencyColumn?: string | null;
  currencyFixed?: string | null; dateColumn?: string | null; unitColumn?: string | null;
  countryFixed?: string | null; countryCodeFixed?: string | null;
}): FeedColumnMapping {
  return normalizeFeedMapping({
    materialColumn: feed.materialColumn ?? undefined,
    priceColumn: feed.priceColumn ?? undefined,
    currencyColumn: feed.currencyColumn ?? undefined,
    currencyFixed: feed.currencyFixed ?? undefined,
    dateColumn: feed.dateColumn ?? undefined,
    unitColumn: feed.unitColumn ?? undefined,
    countryFixed: feed.countryFixed ?? undefined,
    countryCodeFixed: feed.countryCodeFixed ?? undefined,
  });
}

/**
 * The one real public price list verified end to end in the sandbox on
 * 2026-12-23 (see audits/ACCEPTANCE_ITEMS_6-8_FULL_2026-12-23.md): US
 * state DOT bid-tab unit-price benchmarks — median awarded bid prices per
 * state and pay item (asphalt, concrete, steel, piling, excavation…),
 * 36-month rolling window, published under CC BY 4.0 by VelocityBids from
 * official state DOT bid tabulations, at a stable raw.githubusercontent
 * URL. It is a public benchmark, not a supplier's own list: the median
 * price is labelled as such by the feed name, and `latest_letting_month`
 * is the latest letting month in the window, not a single-day price.
 * Register it from the Market panel with these values; nothing here
 * registers it automatically, and a named verifier still approves each
 * price before it reaches the ledger.
 */
export const US_DOT_BENCHMARK_FEED: {
  name: string; supplierName: string; endpointUrl: string; format: "csv";
  mapping: FeedColumnMapping;
} = {
  name: "US DOT Unit-Price Benchmarks (median bid prices)",
  supplierName: "US State DOT bid tabs, compiled by VelocityBids (CC BY 4.0)",
  endpointUrl:
    "https://raw.githubusercontent.com/deep-velocity/public-bid-benchmarks/main/data/us_dot_unit_price_benchmarks_by_state.csv",
  format: "csv",
  mapping: {
    materialColumn: "item_name",
    priceColumn: "median_usd",
    currencyColumn: "",
    currencyFixed: "USD",
    dateColumn: "latest_letting_month",
    unitColumn: "unit",
    countryFixed: "United States",
    countryCodeFixed: "US",
  },
};

const MAX_FEED_BYTES = 2_000_000;
const FETCH_TIMEOUT_MS = 20_000;

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function asText(v: unknown, max: number): string {
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  if (typeof v !== "string") return "";
  return v.trim().slice(0, max);
}

function asPrice(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[,_\s]/g, "")) : NaN;
  return Number.isFinite(n) && n > 0 && n <= 1e12 ? n : null;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function asDate(v: unknown): string | null {
  if (typeof v !== "string" || !DATE_RE.test(v.trim())) return null;
  const d = new Date(`${v.trim()}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  // A price dated in the future is not a price yet.
  if (v.trim() > new Date().toISOString().slice(0, 10)) return null;
  return v.trim();
}

/** Validate one raw feed object. Returns the row, or the reason it is rejected. */
export function validateFeedRow(raw: unknown, rowNo: number): { row: FeedRow } | { rejection: FeedRejection } {
  if (!isRecord(raw)) return { rejection: { row: rowNo, reason: "Row is not an object." } };
  const material = asText(raw.material ?? raw.product, 80);
  if (!material) return { rejection: { row: rowNo, reason: "Missing material name." } };
  const price = asPrice(raw.price);
  if (price == null)
    return { rejection: { row: rowNo, reason: `Price for "${material}" is missing or not a positive number.` } };
  const currency = asText(raw.currency, 8).toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency))
    return { rejection: { row: rowNo, reason: `Currency for "${material}" is missing or not a 3-letter code.` } };
  const priceDate = asDate(raw.priceDate ?? raw.date);
  if (!priceDate)
    return { rejection: { row: rowNo, reason: `Price date for "${material}" is missing, malformed or in the future (use YYYY-MM-DD).` } };
  if (!asText(raw.country, 100) && !asText(raw.countryCode ?? raw.country_code, 3)
    && !asText(raw.region, 100) && !asText(raw.city, 100))
    return { rejection: { row: rowNo, reason: `Location for "${material}" is missing — add country (or set a fixed country on the feed), region or city. Prices are location-specific.` } };
  const deliveryCharge = raw.deliveryCharge == null || raw.deliveryCharge === ""
    ? null
    : asPrice(raw.deliveryCharge);
  if (raw.deliveryCharge != null && raw.deliveryCharge !== "" && deliveryCharge == null)
    return { rejection: { row: rowNo, reason: `Delivery charge for "${material}" is not a positive number.` } };
  return {
    row: {
      material,
      productName: asText(raw.productName ?? raw.product_name, 160),
      brand: asText(raw.brand, 100),
      specification: asText(raw.specification ?? raw.spec, 200),
      unit: asText(raw.unit, 30) || "item",
      price,
      currency,
      country: asText(raw.country, 100),
      countryCode: asText(raw.countryCode ?? raw.country_code, 3).toUpperCase(),
      region: asText(raw.region, 100),
      city: asText(raw.city, 100),
      supplier: asText(raw.supplier, 160),
      availability: asText(raw.availability, 100),
      deliveryCharge,
      priceDate,
    },
  };
}

/** Read a value from a raw JSON object, exact key first, then case-insensitive. */
function pickValue(raw: Record<string, unknown>, name: string): unknown {
  if (name in raw) return raw[name];
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(raw)) if (k.toLowerCase() === lower) return v;
  return undefined;
}

/** Resolve one raw JSON row through the feed's column mapping. A mapped
 * column is read from that key only — no silent fallback to the default
 * name, so a wrong mapping is reported instead of ignored. (The legacy
 * aliases in validateFeedRow — product for material, date for priceDate —
 * still apply when the mapping is the default.) */
function resolveJsonRow(raw: Record<string, unknown>, m: FeedColumnMapping): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw };
  out.material = pickValue(raw, m.materialColumn);
  out.price = pickValue(raw, m.priceColumn);
  out.unit = pickValue(raw, m.unitColumn);
  out.priceDate = pickValue(raw, m.dateColumn);
  out.currency = m.currencyColumn
    ? pickValue(raw, m.currencyColumn)
    : m.currencyFixed || pickValue(raw, "currency");
  if (m.countryFixed) out.country = m.countryFixed;
  if (m.countryCodeFixed) out.countryCode = m.countryCodeFixed;
  return out;
}

/** Parse a feed body (JSON or CSV) into accepted rows and rejections. */
export function parseFeedBody(
  body: string,
  format: "json" | "csv",
  mapping: FeedColumnMapping = DEFAULT_FEED_MAPPING,
): {
  rows: FeedRow[];
  rejected: FeedRejection[];
} {
  const rows: FeedRow[] = [];
  const rejected: FeedRejection[] = [];
  if (format === "json") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      return { rows, rejected: [{ row: 0, reason: "Body is not valid JSON." }] };
    }
    const list = Array.isArray(parsed)
      ? parsed
      : isRecord(parsed) && Array.isArray(parsed.prices)
        ? parsed.prices
        : isRecord(parsed) && Array.isArray(parsed.items)
          ? parsed.items
          : isRecord(parsed) && Array.isArray(parsed.data)
            ? parsed.data
            : null;
    if (!list) return { rows, rejected: [{ row: 0, reason: "JSON must be an array, or an object with a prices/items/data array." }] };
    list.forEach((raw, i) => {
      const out = validateFeedRow(isRecord(raw) ? resolveJsonRow(raw, mapping) : raw, i + 1);
      if ("row" in out) rows.push(out.row);
      else rejected.push(out.rejection);
    });
    return { rows, rejected };
  }
  // CSV: header row, quoted fields honoured, columns matched by name.
  let records: string[][];
  try {
    records = parseCsv(body);
  } catch (e) {
    return { rows, rejected: [{ row: 0, reason: e instanceof Error ? e.message : "CSV could not be read." }] };
  }
  if (!records.length) return { rows, rejected: [{ row: 0, reason: "CSV is empty." }] };
  const header = records[0]!.map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  const idx = (names: string[]) => {
    for (const n of names) {
      const i = header.indexOf(n.trim().toLowerCase().replace(/[\s-]+/g, "_"));
      if (i >= 0) return i;
    }
    return -1;
  };
  const normName = (n: string) => n.trim().toLowerCase().replace(/[\s-]+/g, "_");
  const withFallbacks = (mapped: string, def: string, fallbacks: string[]) =>
    normName(mapped) === def ? [mapped, ...fallbacks] : [mapped];
  const col = {
    // Legacy aliases (product, price_date, date) apply only when the
    // mapping is the default — a custom column name is read as written,
    // so a wrong mapping fails loudly instead of silently falling back.
    material: idx(withFallbacks(mapping.materialColumn, "material", ["product"])),
    productName: idx(["product_name", "productname"]),
    brand: idx(["brand"]),
    specification: idx(["specification", "spec"]),
    unit: idx(withFallbacks(mapping.unitColumn, "unit", [])),
    price: idx(withFallbacks(mapping.priceColumn, "price", [])),
    // A currency column, or one fixed currency declared on the feed.
    // With neither set, the list's own "currency" column is used.
    currency: mapping.currencyFixed ? -1 : idx(withFallbacks(mapping.currencyColumn || "currency", "currency", [])),
    country: idx(["country"]),
    countryCode: idx(["country_code", "countrycode"]),
    region: idx(["region", "state"]),
    city: idx(["city"]),
    supplier: idx(["supplier"]),
    availability: idx(["availability"]),
    deliveryCharge: idx(["delivery_charge", "deliverycharge"]),
    priceDate: idx(withFallbacks(mapping.dateColumn, "pricedate", ["price_date", "date"])),
  };
  const missing: string[] = [];
  if (col.material < 0) missing.push(`material column "${mapping.materialColumn}"`);
  if (col.price < 0) missing.push(`price column "${mapping.priceColumn}"`);
  if (col.priceDate < 0) missing.push(`date column "${mapping.dateColumn}"`);
  if (!mapping.currencyFixed && col.currency < 0) missing.push("a currency column or a fixed currency");
  if (missing.length)
    return { rows, rejected: [{ row: 0, reason: `CSV header is missing ${missing.join(", ")}. Check the feed's column mapping.` }] };
  for (let r = 1; r < records.length; r++) {
    const cells = records[r]!;
    if (cells.every((c) => !c.trim())) continue; // blank line
    const pick = (i: number) => (i >= 0 ? (cells[i] ?? "") : "");
    const out = validateFeedRow({
      material: pick(col.material),
      productName: pick(col.productName),
      brand: pick(col.brand),
      specification: pick(col.specification),
      unit: pick(col.unit),
      price: pick(col.price),
      currency: mapping.currencyFixed || pick(col.currency),
      country: mapping.countryFixed || pick(col.country),
      countryCode: mapping.countryCodeFixed || pick(col.countryCode),
      region: pick(col.region),
      city: pick(col.city),
      supplier: pick(col.supplier),
      availability: pick(col.availability),
      deliveryCharge: pick(col.deliveryCharge),
      priceDate: pick(col.priceDate),
    }, r + 1);
    if ("row" in out) rows.push(out.row);
    else rejected.push(out.rejection);
  }
  return { rows, rejected };
}

/** Minimal CSV reader: commas, double-quote escaping, CRLF/CR/LF lines. */
export function parseCsv(body: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]!;
    if (quoted) {
      if (ch === '"') {
        if (body[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') { quoted = true; continue; }
    if (ch === ",") { row.push(field); field = ""; continue; }
    if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && body[i + 1] === "\n") i++;
      row.push(field); field = "";
      rows.push(row); row = [];
      continue;
    }
    field += ch;
  }
  if (quoted) throw new Error("CSV has an unterminated quoted field.");
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/**
 * Fetch a feed body. Only http(s) URLs, 20 s timeout, 2 MB cap, 2xx only.
 * A failure throws with a plain-language reason — the caller records it on
 * the run and the feed status, and nothing is invented in its place.
 */
export async function fetchFeedBody(url: string): Promise<string> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("That endpoint URL is not a valid web address.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
    throw new Error("A feed endpoint must be an http(s) URL.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { accept: "application/json, text/csv, text/plain, */*" },
      redirect: "follow",
    });
    if (!response.ok)
      throw new Error(`The feed answered HTTP ${response.status} instead of a price list.`);
    const text = await response.text();
    if (text.length > MAX_FEED_BYTES)
      throw new Error("The feed is larger than the 2 MB limit and was not read.");
    return text;
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError")
      throw new Error("The feed did not answer within 20 seconds.");
    if (e instanceof Error && /fetch failed|network|ENOTFOUND|ECONNREFUSED/i.test(e.message))
      throw new Error("The feed could not be reached. Check the URL and try again.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
