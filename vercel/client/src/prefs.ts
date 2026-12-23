/**
 * User settings that shape the whole app: language/region formatting,
 * preferred currency, measurement units and which derived
 * notifications reach the user.
 *
 * One prefs object, three homes that can never disagree:
 *  - a signed-in account (app_users, migration 0033) — the truth,
 *    mirrored onto the device at sign-in;
 *  - this device (localStorage) — the founder's copy, and the
 *    signed-out front door's;
 *  - the module-level format state in data.ts, set from here by App
 *    so every money/date/measurement in the app follows the choice.
 *
 * Notification toggles are enforced on the server for accounts
 * (getDashboard filters the derived feed). For the founder, whose
 * choices live on the device, App applies the same category rule
 * client-side — notificationCategory below mirrors the server's.
 */

export type NotifPrefs = {
  updates: boolean;
  approvals: boolean;
  decisions: boolean;
  mentions: boolean;
  billing: boolean;
};

export type UserPrefs = {
  language: string;
  regionCountry: string;
  displayCurrency: string;
  units: "metric" | "imperial";
  notif: NotifPrefs;
};

export const DEFAULT_PREFS: UserPrefs = {
  language: "en-GB",
  regionCountry: "",
  displayCurrency: "NGN",
  units: "metric",
  notif: { updates: true, approvals: true, decisions: true, mentions: true, billing: true },
};

export const LANGUAGES: { value: string; label: string }[] = [
  { value: "en-GB", label: "English (UK) — 23 Dec 2026" },
  { value: "en-US", label: "English (US) — Dec 23, 2026" },
  { value: "fr-FR", label: "Français — dates et nombres" },
  { value: "es-ES", label: "Español — fechas y números" },
  { value: "pt-PT", label: "Português — datas e números" },
  { value: "ar-EG", label: "العربية — التواريخ والأرقام" },
];

const PREFS_KEY = "archsphere-settings-prefs";

export function loadDevicePrefs(): UserPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserPrefs>;
    return {
      language: typeof parsed.language === "string" ? parsed.language : DEFAULT_PREFS.language,
      regionCountry: typeof parsed.regionCountry === "string" ? parsed.regionCountry : "",
      displayCurrency: typeof parsed.displayCurrency === "string" && parsed.displayCurrency
        ? parsed.displayCurrency : DEFAULT_PREFS.displayCurrency,
      units: parsed.units === "imperial" ? "imperial" : "metric",
      notif: { ...DEFAULT_PREFS.notif, ...(parsed.notif ?? {}) },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveDevicePrefs(prefs: UserPrefs) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* private mode */ }
}

/** Which Settings toggle governs one derived notification. Mirrors
 * notificationCategory in server/src/actions.ts exactly — disjoint
 * sets, so every toggle controls its own notifications. */
export function notificationCategory(kind: string, mine: boolean): keyof NotifPrefs {
  if (kind === "Invoice due") return "billing";
  if (kind === "Approval outstanding" || kind === "Submittal review due") return "approvals";
  if (kind === "Downstream review pending") return "decisions";
  if (mine) return "mentions";
  return "updates";
}

export function filterAttention<T extends { kind: string; mine: boolean }>(
  attention: T[], prefs: UserPrefs,
): T[] {
  return attention.filter((a) => prefs.notif[notificationCategory(a.kind, a.mine)]);
}
