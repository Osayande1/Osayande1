import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { PROJECT_TYPE_OPTIONS, STAGES } from "./data";
import {
  COUNTRIES,
  CURRENCIES,
  PROFILE_FIELDS,
  countryByCode,
  countryByName,
  currencyName,
  parseProfileData,
  projectFamily,
  suggestedUnits,
} from "./global";

const FIELDS = actionFields<typeof Actions>();

type Project = NonNullable<ApiResponse<typeof api, "getProject">["project"]>;
type Place = ApiResponse<typeof api, "searchPlaces">["candidates"][number];

const inputCls =
  "mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--accent)]";
const labelCls = "block text-[13px] font-semibold text-[var(--dim)]";
const helpCls = "mt-1 text-[13px] leading-relaxed text-[var(--dim)]";

export function ProjectForm({
  existing,
  initialType,
  prefs,
  onDone,
  onCancel,
}: {
  existing?: Project;
  /** Structure type tapped in the Home/Projects gallery. */
  initialType?: string;
  /** Settings defaults: region country, preferred currency, units. */
  prefs?: { regionCountry: string; displayCurrency: string; units: "metric" | "imperial" };
  onDone: (id: number) => void;
  onCancel: () => void;
}) {
  const existingCountry = countryByCode(existing?.countryCode) ?? countryByName(existing?.country);
  const prefsCountry = !existing && prefs?.regionCountry
    ? countryByName(prefs.regionCountry) : undefined;
  const [name, setName] = useState(existing?.name ?? "");
  const [type, setType] = useState(existing?.type ?? initialType ?? "Residential — single home");
  const [customType, setCustomType] = useState(
    existing && !PROJECT_TYPE_OPTIONS.some((x) => x.value === existing.type) ? existing.type : "",
  );
  const [location, setLocation] = useState(existing?.location ?? "");
  const [countryCode, setCountryCode] = useState(existingCountry?.code ?? prefsCountry?.code ?? (existing?.country ? "CUSTOM" : ""));
  const [customCountry, setCustomCountry] = useState(existingCountry ? "" : existing?.country ?? "");
  const [currency, setCurrency] = useState(existing?.currency ?? prefsCountry?.currency ?? prefs?.displayCurrency ?? "USD");
  const [client, setClient] = useState(existing?.client ?? "");
  const [budget, setBudget] = useState(existing?.budget != null ? String(existing.budget) : "");
  const [plotArea, setPlotArea] = useState(existing?.plotArea != null ? String(existing.plotArea) : "");
  const [floors, setFloors] = useState(existing?.floors != null ? String(existing.floors) : "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [status, setStatus] = useState<"active" | "on_hold" | "complete">(existing?.status ?? "active");
  const [startDate, setStartDate] = useState(existing?.startDate ?? "");
  const [targetDate, setTargetDate] = useState(existing?.targetDate ?? "");
  const [startingStage, setStartingStage] = useState(0);
  const [jurisdiction, setJurisdiction] = useState(existing?.jurisdiction ?? "");
  const [latitude, setLatitude] = useState(existing?.latitude != null ? String(existing.latitude) : "");
  const [longitude, setLongitude] = useState(existing?.longitude != null ? String(existing.longitude) : "");
  const [timezone, setTimezone] = useState(existing?.timezone ?? "");
  const [regulatoryContext, setRegulatoryContext] = useState(existing?.regulatoryContext ?? "");
  const [approvalContext, setApprovalContext] = useState(existing?.approvalContext ?? "");
  const [unitSystem, setUnitSystem] = useState<"metric" | "imperial">(existing?.unitSystem ?? prefs?.units ?? "metric");
  const [coverKind, setCoverKind] = useState(existing?.coverKind ?? "");
  const [profile, setProfile] = useState<Record<string, string>>(() => {
    const parsed = parseProfileData(existing?.profileData);
    return Object.fromEntries(Object.entries(parsed).map(([key, value]) => [key, String(value)]));
  });
  const [placeQuery, setPlaceQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [placeError, setPlaceError] = useState("");
  const [error, setError] = useState("");

  const effectiveType = type === "Other / custom" ? customType.trim() || type : type;
  const family = projectFamily(effectiveType);
  const profileFields = PROFILE_FIELDS[family];
  const selectedCountry = countryByCode(countryCode);
  const country = countryCode === "CUSTOM" ? customCountry.trim() : selectedCountry?.name ?? "";
  const typeGroups = useMemo(() => {
    const groups = new Map<string, typeof PROJECT_TYPE_OPTIONS>();
    for (const option of PROJECT_TYPE_OPTIONS) {
      groups.set(option.group, [...(groups.get(option.group) ?? []), option]);
    }
    return [...groups.entries()];
  }, []);
  const legacyType = existing && !PROJECT_TYPE_OPTIONS.some((x) => x.value === existing.type) ? existing.type : null;

  const chooseCountry = (code: string) => {
    setCountryCode(code);
    const option = countryByCode(code);
    if (option) {
      if (option.currency) setCurrency(option.currency);
      if (!existing) setUnitSystem(suggestedUnits(option.code));
    }
  };

  const search = useMutation({
    mutationFn: () => api.searchPlaces({ query: placeQuery.trim(), countryCode: selectedCountry?.code ?? "" }),
    onSuccess: (result) => {
      setPlaces(result.candidates);
      setPlaceError(result.error || (result.candidates.length ? "" : "No matching place found. Try the nearest city/town, or enter coordinates manually."));
    },
    onError: (e) => setPlaceError(e instanceof Error ? e.message : "Place search is unavailable right now."),
  });

  const pickPlace = (place: Place) => {
    setLocation(place.name);
    if (place.countryCode) {
      setCountryCode(place.countryCode);
      const option = countryByCode(place.countryCode);
      if (option?.currency && !existing) setCurrency(option.currency);
      if (!existing) setUnitSystem(suggestedUnits(place.countryCode));
    } else if (place.country) {
      setCountryCode("CUSTOM");
      setCustomCountry(place.country);
    }
    setJurisdiction([place.admin2, place.admin1].filter(Boolean).join(", ") || jurisdiction);
    setLatitude(String(place.latitude));
    setLongitude(String(place.longitude));
    setTimezone(place.timezone);
    setPlaces([]);
    setPlaceError("");
  };

  const profileData = () => {
    const out: Record<string, string | number> = {};
    for (const field of profileFields) {
      const raw = profile[field.key]?.trim();
      if (!raw) continue;
      out[field.key] = field.kind === "number" ? Number(raw) : raw;
    }
    return JSON.stringify(out);
  };

  const fields = () => ({
    name: name.trim(),
    type: effectiveType,
    location: location.trim(),
    country,
    countryCode: selectedCountry?.code ?? "",
    currency,
    client: client.trim(),
    budget: budget === "" ? null : Number(budget),
    plotArea: plotArea === "" ? null : Number(plotArea),
    floors: floors === "" ? null : Math.round(Number(floors)),
    description: description.trim(),
    status,
    startDate: startDate || null,
    targetDate: targetDate || null,
    jurisdiction: jurisdiction.trim(),
    latitude: latitude === "" ? null : Number(latitude),
    longitude: longitude === "" ? null : Number(longitude),
    timezone: timezone.trim(),
    regulatoryContext: regulatoryContext.trim(),
    approvalContext: approvalContext.trim(),
    profileData: profileData(),
    unitSystem,
    coverKind,
  });

  const save = useMutation({
    mutationFn: async () =>
      existing
        ? (await api.updateProject({ id: existing.id, ...fields() }), { id: existing.id })
        : await api.createProject({ ...fields(), startingStage }),
    onSuccess: ({ id }) => onDone(id),
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't save the project. Check the fields and try again."),
  });

  const areaLabel = family === "bridge" || family === "road" || family === "transport" || family === "infrastructure"
    ? "Corridor / site area m²"
    : family === "landscape" ? "Site area m²" : "Plot / site area m²";
  const floorsLabel = family === "tower" ? "Floors above ground" : family === "bridge" || family === "road" ? "Levels (if applicable)" : "Floors / levels";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) { setError("Give the project a name first."); return; }
        if (type === "Other / custom" && !customType.trim()) { setError("Describe the custom project type, or choose a listed type."); return; }
        if (!country) { setError("Choose the project country — ARCHSPHERE supports every country, plus a custom entry if yours is not listed."); return; }
        if (!location.trim() || latitude === "" || longitude === "" || !timezone.trim()) {
          setError("Every project needs its real location: search the place above and pick the correct result so city, coordinates and timezone are recorded. That exact place drives live weather, climate and feasibility — ARCHSPHERE will not guess it.");
          return;
        }
        if (latitude !== "" && (!(Number(latitude) >= -90 && Number(latitude) <= 90) || !(Number(longitude) >= -180 && Number(longitude) <= 180))) {
          setError("Coordinates are outside the valid latitude/longitude range.");
          return;
        }
        if ((budget !== "" && !(Number(budget) >= 0)) || (plotArea !== "" && !(Number(plotArea) >= 0)) || (floors !== "" && !(Number(floors) >= 1))) {
          setError("Budget, area and floors/levels need to be sensible numbers, or left blank.");
          return;
        }
        for (const field of profileFields) {
          const raw = profile[field.key]?.trim();
          if (field.kind === "number" && raw && !Number.isFinite(Number(raw))) {
            setError(`${field.label} needs to be a number, or left blank until it is known.`);
            return;
          }
        }
        setError("");
        save.mutate();
      }}
    >
      <div className="rounded-lg border border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[var(--accent)]/[0.06] px-4 py-3">
        <p className="text-sm font-bold">Any country. Any project type. This form is the only step.</p>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          Name, country, place and type{initialType && !existing ? ` — ${initialType} is already filled in from the example type you tapped` : ""} —
          and the project is created. Its structure (3D model, material quantities,
          schedule Gantt, BIM explorer, documents &amp; site) is then created
          automatically from its real record and opens straight away. You do not
          build the structure yourself. Each project also carries its own
          jurisdiction, currency, units, coordinates, climate, regulations
          context and approval route.
        </p>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="pf-name" className={labelCls}>Project name</label>
          <input id="pf-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Riverside Bridge · North Tower · Central Hospital" className={inputCls} {...FIELDS.createProject.name} />
        </div>

        <div>
          <label htmlFor="pf-type" className={labelCls}>Project type</label>
          <select id="pf-type" value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
            {legacyType && <option value={legacyType}>{legacyType} (existing type)</option>}
            {typeGroups.map(([group, options]) => (
              <optgroup key={group} label={group}>
                {options.map((option) => <option key={option.value} value={option.value}>{option.value}</option>)}
              </optgroup>
            ))}
          </select>
          <p className={helpCls}>{PROJECT_TYPE_OPTIONS.find((x) => x.value === type)?.summary ?? "The divisions and templates adapt to this type."}</p>
        </div>
        <div>
          <label htmlFor="pf-client" className={labelCls}>Client / owner (optional)</label>
          <input id="pf-client" value={client} onChange={(e) => setClient(e.target.value)} placeholder="Who is it for?" className={inputCls} {...FIELDS.createProject.client} />
        </div>
        {type === "Other / custom" && (
          <div className="sm:col-span-2">
            <label htmlFor="pf-custom-type" className={labelCls}>Custom project type</label>
            <input id="pf-custom-type" value={customType} onChange={(e) => setCustomType(e.target.value)} placeholder="Describe it in your own words — e.g. cable-car station, research campus, flood barrier" className={inputCls} />
          </div>
        )}

        <div>
          <label htmlFor="pf-country" className={labelCls}>Country</label>
          <select id="pf-country" value={countryCode} onChange={(e) => chooseCountry(e.target.value)} className={inputCls}>
            <option value="">Choose any country…</option>
            {COUNTRIES.map((option) => (
              <option key={option.code} value={option.code}>{option.name} ({option.code})</option>
            ))}
            <option value="CUSTOM">Other / not listed</option>
          </select>
          <p className={helpCls}>Choosing a country suggests its currency and measurement convention. You can override both — the project record governs.</p>
        </div>
        <div>
          <label htmlFor="pf-currency" className={labelCls}>Project currency</label>
          <select id="pf-currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputCls}>
            {[...new Set([currency, ...CURRENCIES])].map((code) => (
              <option key={code} value={code}>{code} — {currencyName(code)}</option>
            ))}
          </select>
        </div>
        {countryCode === "CUSTOM" && (
          <div className="sm:col-span-2">
            <label htmlFor="pf-custom-country" className={labelCls}>Country / territory name</label>
            <input id="pf-custom-country" value={customCountry} onChange={(e) => setCustomCountry(e.target.value)} placeholder="Enter it exactly as it should appear on the project" className={inputCls} {...FIELDS.createProject.country} />
          </div>
        )}

        <div className="sm:col-span-2 rounded-lg border border-[var(--border)] bg-[var(--surface-3)] p-4">
          <p className="text-sm font-bold">Location, coordinates &amp; live weather — required</p>
          <p className={helpCls}>
            Search for the project place and pick the correct result. If the exact site is
            not listed, pick the nearest place and correct the coordinates manually — never
            let the app guess.
          </p>
          <details className="explain">
            <summary>Why the exact place matters</summary>
            <p className="pb-1 text-sm leading-relaxed text-[var(--dim)]">
              Country, city/place, coordinates and timezone are recorded, and live
              Open-Meteo weather, forecast, seasons and typical climate load for that exact
              place in the Command Centre and Site, with a plain-language verdict on
              whether the weather is favourable for building there.
            </p>
          </details>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <div className="min-w-0 flex-1">
              <label htmlFor="pf-place-search" className={labelCls}>Search place</label>
              <input
                id="pf-place-search"
                value={placeQuery}
                onChange={(e) => setPlaceQuery(e.target.value)}
                placeholder={selectedCountry ? `City / town in ${selectedCountry.name}` : "City / town anywhere in the world"}
                className={inputCls}
                {...FIELDS.searchPlaces.query}
              />
            </div>
            <button
              type="button"
              disabled={search.isPending || placeQuery.trim().length < 2}
              onClick={() => search.mutate()}
              className="min-h-11 self-end rounded-lg bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
            >
              {search.isPending ? "Searching…" : "Search place"}
            </button>
          </div>
          {placeError && <p role="alert" className="mt-2 text-sm text-[var(--warning-text)]">{placeError}</p>}
          {places.length > 0 && (
            <ul className="mt-3 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
              {places.map((place) => (
                <li key={`${place.latitude}-${place.longitude}-${place.name}`}>
                  <button type="button" onClick={() => pickPlace(place)} className="flex w-full flex-wrap items-center gap-2 px-3 py-3 text-left hover:bg-[var(--surface-3)]">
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
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pf-location" className={labelCls}>Location</label>
              <input id="pf-location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City / area / crossing / corridor" className={inputCls} {...FIELDS.createProject.location} />
            </div>
            <div>
              <label htmlFor="pf-jurisdiction" className={labelCls}>Jurisdiction (state / province / city / authority)</label>
              <input id="pf-jurisdiction" value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)} placeholder="The authority whose codes and approvals apply" className={inputCls} {...FIELDS.createProject.jurisdiction} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="pf-latitude" className={labelCls}>Latitude</label>
                <input id="pf-latitude" inputMode="decimal" step="any" value={latitude} onChange={(e) => setLatitude(e.target.value)} placeholder="e.g. 52.5200" className={inputCls} />
              </div>
              <div>
                <label htmlFor="pf-longitude" className={labelCls}>Longitude</label>
                <input id="pf-longitude" inputMode="decimal" step="any" value={longitude} onChange={(e) => setLongitude(e.target.value)} placeholder="e.g. 13.4050" className={inputCls} />
              </div>
            </div>
            <div>
              <label htmlFor="pf-timezone" className={labelCls}>Timezone</label>
              <input id="pf-timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="e.g. Europe/Berlin" className={inputCls} {...FIELDS.createProject.timezone} />
            </div>
          </div>
        </div>

        <div className="sm:col-span-2 rounded-lg border border-[var(--border)] bg-[var(--surface-3)] p-4">
          <p className="text-sm font-bold">{effectiveType} profile</p>
          <p className={helpCls}>
            The measurable facts that make this project work as its own type — not as a renamed house.
            Leave unknown values blank; ARCHSPHERE will show them as not recorded rather than inventing them.
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {profileFields.map((field) => (
              <div key={field.key}>
                <label htmlFor={`pf-profile-${field.key}`} className={labelCls}>
                  {field.label}{field.unit ? ` (${field.unit})` : ""}
                </label>
                <input
                  id={`pf-profile-${field.key}`}
                  inputMode={field.kind === "number" ? "decimal" : undefined}
                  step={field.kind === "number" ? "any" : undefined}
                  value={profile[field.key] ?? ""}
                  onChange={(e) => setProfile((current) => ({ ...current, [field.key]: e.target.value }))}
                  placeholder={field.placeholder ?? "Not recorded yet"}
                  className={inputCls}
                />
              </div>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="pf-budget" className={labelCls}>Budget ({currency}, optional)</label>
          <input id="pf-budget" inputMode="numeric" step="any" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Project budget in the selected currency" className={inputCls} {...FIELDS.createProject.budget} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="pf-plot" className={labelCls}>{areaLabel}</label>
            <input id="pf-plot" inputMode="decimal" step="any" value={plotArea} onChange={(e) => setPlotArea(e.target.value)} placeholder="Optional" className={inputCls} {...FIELDS.createProject.plotArea} />
          </div>
          <div>
            <label htmlFor="pf-floors" className={labelCls}>{floorsLabel}</label>
            <input id="pf-floors" inputMode="numeric" value={floors} onChange={(e) => setFloors(e.target.value)} placeholder={family === "tower" ? "e.g. 42" : "Optional"} className={inputCls} {...FIELDS.createProject.floors} />
          </div>
        </div>

        <div>
          <label htmlFor="pf-units" className={labelCls}>Measurement system</label>
          <select id="pf-units" value={unitSystem} onChange={(e) => setUnitSystem(e.target.value as typeof unitSystem)} className={inputCls}>
            <option value="metric">Metric (m, m², km)</option>
            <option value="imperial">Imperial (ft, sq ft, miles)</option>
          </select>
          <p className={helpCls}>Confirm the convention in the appointment/contract. Stored model geometry remains in metres internally so switching display convention cannot corrupt it.</p>
        </div>
        <div>
          <label htmlFor="pf-cover" className={labelCls}>Project visual</label>
          <select id="pf-cover" value={coverKind} onChange={(e) => setCoverKind(e.target.value)} className={inputCls}>
            <option value="">Automatic by project type &amp; stage</option>
            <option value="residential">Residential</option>
            <option value="commercial">Commercial / tower</option>
            <option value="bridge">Bridge / civil structure</option>
            <option value="road">Road / infrastructure</option>
            <option value="construction">Construction</option>
            <option value="concept">Concept model</option>
            <option value="twin">Digital twin / operations</option>
          </select>
        </div>

        <div>
          <label htmlFor="pf-regulations" className={labelCls}>Regulations context (verified or to verify)</label>
          <textarea
            id="pf-regulations"
            value={regulatoryContext}
            onChange={(e) => setRegulatoryContext(e.target.value)}
            rows={4}
            placeholder="Planning/building/civil codes, standards, authority and version — only what you have verified, or explicitly mark what must be verified. ARCHSPHERE will not invent regulations."
            className={inputCls}
            {...FIELDS.createProject.regulatoryContext}
          />
        </div>
        <div>
          <label htmlFor="pf-approvals" className={labelCls}>Professional approval context</label>
          <textarea
            id="pf-approvals"
            value={approvalContext}
            onChange={(e) => setApprovalContext(e.target.value)}
            rows={4}
            placeholder="Who designs, checks, approves and certifies; registration/licensing route; authority submissions. Recorded by you — never assumed by the app."
            className={inputCls}
            {...FIELDS.createProject.approvalContext}
          />
        </div>

        <div>
          <label htmlFor="pf-start" className={labelCls}>Start date (optional)</label>
          <input id="pf-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputCls} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="pf-target" className={labelCls}>Target completion</label>
            <input id="pf-target" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="pf-status" className={labelCls}>Status</label>
            <select id="pf-status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={inputCls}>
              <option value="active">Active</option>
              <option value="on_hold">On hold</option>
              <option value="complete">Complete</option>
            </select>
          </div>
        </div>

        {!existing && (
          <div className="sm:col-span-2">
            <label htmlFor="pf-stage" className={labelCls}>Where is the project right now?</label>
            <select id="pf-stage" value={startingStage} onChange={(e) => setStartingStage(Number(e.target.value))} className={inputCls}>
              {STAGES.map((s, i) => (
                <option key={s.name} value={i}>{String(i + 1).padStart(2, "0")} · {s.name} — {s.what}</option>
              ))}
            </select>
            <p className={helpCls}>Earlier stages start marked done; you can change any of them in the workspace.</p>
          </div>
        )}

        <div className="sm:col-span-2">
          <label htmlFor="pf-desc" className={labelCls}>Description (optional)</label>
          <textarea id="pf-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="The brief in a few lines — purpose, constraints, interfaces and anything Intelligence should respect." className={inputCls} {...FIELDS.createProject.description} />
        </div>
      </div>

      {error && <p role="alert" className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="submit" disabled={save.isPending} className="min-h-12 rounded-lg bg-[var(--accent)] px-6 font-semibold text-[var(--on-accent)] disabled:opacity-60">
          {save.isPending ? "Creating…" : existing ? "Save changes" : "Create project & open its structure"}
        </button>
        <button type="button" onClick={onCancel} className="min-h-12 rounded-lg border border-[var(--border)] px-5 font-semibold">
          Cancel
        </button>
      </div>
    </form>
  );
}
