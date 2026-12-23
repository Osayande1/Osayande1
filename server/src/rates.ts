/**
 * Regional non-NGN pricing (item 8): real exchange rates, honestly dated.
 *
 * The catalogue price is always NGN. A price in another currency is shown
 * only when a fresh rate from a real source exists, and is always labelled
 * indicative, with the rate's source and date — billing stays in NGN and
 * no conversion is ever invented. When no fresh rate exists, the currency
 * is shown as "Not yet published".
 *
 * Rate source: ExchangeRate-API's free open endpoint (no key, no account):
 *   https://open.er-api.com/v6/latest/NGN  (primary)
 *   https://api.exchangerate-api.com/v4/latest/NGN (fallback)
 * Both return ECB-style reference rates with a dated update. Frankfurter
 * (ECB) was checked and does not publish NGN, so it is not a source here.
 * Rates are units of the currency per 1 NGN (e.g. USD 0.000715).
 */

export const RATE_BASE = "NGN";
export const RATE_SOURCE_NAME = "ExchangeRate-API (open.er-api.com)";
export const RATE_SOURCE_URL_V6 = "https://open.er-api.com/v6/latest/NGN";
export const RATE_SOURCE_URL_V4 = "https://api.exchangerate-api.com/v4/latest/NGN";

/** A stored rate counts as fresh for this long after it was fetched. */
export const RATE_FRESH_MS = 24 * 60 * 60 * 1000;

/** Currencies shown in the regional pricing view when a rate exists. */
export const DISPLAY_CURRENCIES = ["USD", "GBP", "EUR", "GHS", "ZAR", "KES", "XOF", "XAF"] as const;
export type DisplayCurrency = (typeof DISPLAY_CURRENCIES)[number];

const FETCH_TIMEOUT_MS = 15_000;

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validate one rate payload. Returns source date + rates, or throws with a
 * plain-language reason. Pure and unit-testable: no invented rate ever
 * comes out of a bad payload.
 */
export function parseRatesResponse(body: unknown): { sourceDate: string; rates: Record<string, number> } {
  if (!isRecord(body)) throw new Error("The rate source returned an unreadable response.");
  const base = typeof body.base_code === "string"
    ? body.base_code
    : typeof body.base === "string" ? body.base : "";
  if (base.toUpperCase() !== RATE_BASE)
    throw new Error(`The rate source did not return ${RATE_BASE}-based rates.`);
  const rawDate = typeof body.time_last_update_utc === "string"
    ? body.time_last_update_utc
    : typeof body.date === "string" ? body.date : "";
  let sourceDate = "";
  if (DATE_RE.test(rawDate)) sourceDate = rawDate;
  else {
    const d = new Date(rawDate);
    if (!Number.isNaN(d.getTime())) sourceDate = d.toISOString().slice(0, 10);
  }
  if (!sourceDate) throw new Error("The rate source returned no usable update date.");
  const rawRates = body.rates;
  if (!isRecord(rawRates)) throw new Error("The rate source returned no rates.");
  const rates: Record<string, number> = {};
  for (const [code, value] of Object.entries(rawRates)) {
    if (!/^[A-Z]{3}$/.test(code)) continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) continue;
    rates[code] = value;
  }
  if (!rates.USD || !rates.GBP || !rates.EUR)
    throw new Error("The rate source returned no usable USD/GBP/EUR rates.");
  return { sourceDate, rates };
}

async function fetchOneRates(url: string): Promise<{ sourceDate: string; rates: Record<string, number> }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { accept: "application/json" } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return parseRatesResponse(await response.json().catch(() => null));
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError")
      throw new Error("The rate source did not answer in time.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** Fetch live NGN rates: v6 first, v4 as fallback. Throws if neither answers. */
export async function fetchLiveRates(): Promise<{
  source: string; sourceDate: string; rates: Record<string, number>;
}> {
  const errors: string[] = [];
  for (const url of [RATE_SOURCE_URL_V6, RATE_SOURCE_URL_V4]) {
    try {
      const parsed = await fetchOneRates(url);
      return { source: RATE_SOURCE_NAME, ...parsed };
    } catch (e) {
      errors.push(`${url}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  throw new Error(
    `No exchange rate could be fetched — the rate source did not answer (${errors.join("; ")}). ` +
    "No conversion is shown until a real rate arrives.",
  );
}

/** A stored rate is fresh for 24 hours after fetch; older means "not published". */
export function isRateFresh(fetchedAt: Date, now: Date = new Date()): boolean {
  return now.getTime() - fetchedAt.getTime() <= RATE_FRESH_MS;
}

/**
 * Convert an NGN amount at a real rate (units of currency per 1 NGN).
 * Returns null when there is no rate — the caller shows "Not yet published".
 */
export function convertFromNgn(amountNgn: number, rate: number | null | undefined): number | null {
  if (rate == null || !Number.isFinite(rate) || rate <= 0) return null;
  return Math.round(amountNgn * rate * 100) / 100;
}

/** Human-readable rate note for the UI: "₦1 = $0.000715 (23 Dec 2026, source)". */
export function rateNote(rate: number, currency: string, sourceDate: string, source: string): string {
  return `₦1 = ${rate} ${currency} · rate of ${sourceDate} from ${source}. Indicative only — you are billed in NGN.`;
}
