import { COUNTRIES, type CountryOption } from "./countries";
import { isBuildingProject, isLinearProject, parseProfileData, PROFILE_FIELDS, projectFamily, type ProfileData } from "../../server/src/projectTypes";

export { COUNTRIES, parseProfileData, PROFILE_FIELDS, projectFamily, isLinearProject, isBuildingProject };
export type { CountryOption, ProfileData };

export const CURRENCIES = Array.from(
  new Set([...COUNTRIES.map((c) => c.currency).filter(Boolean), "USD", "EUR", "GBP", "CHF", "JPY", "CNY", "AUD", "CAD", "AED", "SAR", "NGN", "GHS", "KES", "ZAR", "INR", "BRL", "MXN", "KRW", "SGD", "HKD", "NZD", "SEK", "NOK", "DKK", "PLN", "TRY", "IDR", "MYR", "PHP", "THB", "VND", "PKR", "BDT", "EGP", "MAD", "XOF", "XAF", "QAR", "KWD"]),
).sort();

const IMPERIAL_SUGGESTION = new Set(["US", "LR", "MM"]);

export function countryByCode(code: string | null | undefined): CountryOption | undefined {
  if (!code) return undefined;
  return COUNTRIES.find((c) => c.code === code.toUpperCase());
}

export function countryByName(name: string | null | undefined): CountryOption | undefined {
  if (!name) return undefined;
  const needle = name.trim().toLowerCase();
  return COUNTRIES.find((c) => c.name.toLowerCase() === needle);
}

/**
 * A starting suggestion only. Project teams confirm the measurement
 * convention in their appointment/contract; ARCHSPHERE never treats this
 * as a legal rule and the user can override it on every project.
 */
export function suggestedUnits(code: string | null | undefined): "metric" | "imperial" {
  return code && IMPERIAL_SUGGESTION.has(code.toUpperCase()) ? "imperial" : "metric";
}

export function currencyName(code: string): string {
  try {
    const names = new Intl.DisplayNames(["en"], { type: "currency" });
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

export function profileHeadline(type: string, raw: string | null | undefined, floors?: number | null): string {
  const family = projectFamily(type);
  const data = parseProfileData(raw);
  const parts: string[] = [];
  const add = (key: string, label: string, unit = "") => {
    const value = data[key];
    if (value !== undefined && value !== "") parts.push(`${label} ${value}${unit}`);
  };
  if (family === "bridge") {
    add("totalLengthM", "Length", " m");
    add("spanCount", "Spans");
    add("longestSpanM", "Longest", " m");
    add("clearanceM", "Clearance", " m");
  } else if (family === "tower") {
    add("heightM", "Height", " m");
    if (floors) parts.push(`${floors} floors`);
    add("cores", "Cores");
    add("lifts", "Lifts");
  } else if (family === "road" || family === "transport" || family === "infrastructure") {
    add("lengthKm", "Length", " km");
    add("lanes", "Lanes");
    add("capacity", "Capacity");
  } else {
    add("grossFloorAreaM2", "GFA", " m²");
    add("units", "Units");
    add("capacity", "Capacity");
    if (floors) parts.push(`${floors} floors`);
  }
  return parts.join(" · ");
}

export function profileRows(type: string, raw: string | null | undefined): { label: string; value: string }[] {
  const data = parseProfileData(raw);
  return PROFILE_FIELDS[projectFamily(type)]
    .filter((field) => data[field.key] !== undefined && data[field.key] !== "")
    .map((field) => ({ label: field.label, value: `${data[field.key]}${field.unit ? ` ${field.unit}` : ""}` }));
}

export function missingProfileLabels(type: string, raw: string | null | undefined): string[] {
  const data = parseProfileData(raw);
  return PROFILE_FIELDS[projectFamily(type)]
    .filter((field) => data[field.key] === undefined || data[field.key] === "")
    .map((field) => field.label);
}
