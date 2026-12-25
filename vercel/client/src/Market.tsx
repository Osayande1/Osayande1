import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { fmtDate, money } from "./data";
import { Empty, ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";
import { KpiStrip, SkeletonRows, SummaryStrip } from "./DivisionChrome";
import { SupplierWorkflow } from "./Production";
import { PartnerMarketListings } from "./PartnerHub";

type Market = ApiResponse<typeof api, "getMarketIntelligence">;
type Price = Market["prices"][number];

const SOURCE_LABEL: Record<string, string> = {
  verified_quotation: "Verified supplier quotation",
  supplier_submitted: "Supplier-submitted price",
  estimated_regional: "Estimated regional market price",
  historical: "Historical price",
  unverified: "Unverified information",
};
const selectCls = inputCls;

/**
 * Global Construction Material & Economic Intelligence. Prices are
 * country-, region- and supplier-specific — never one global price.
 * Every figure carries source, date and verification status; history
 * is preserved; stale prices are labelled; estimates are never shown
 * as confirmed quotations. Nothing is seeded: an empty system says so.
 */
export function MarketPage({ onOpenProjectTab, onOpenConnect }: { onOpenProjectTab: (id: number, tab: string) => void; onOpenConnect?: () => void }) {
  const queryClient = useQueryClient();
  const market = useQuery({ queryKey: ["market"], queryFn: () => api.getMarketIntelligence({}) });
  const [materialFilter, setMaterialFilter] = useState("All materials");
  const [countryFilter, setCountryFilter] = useState("All countries");
  const [regionFilter, setRegionFilter] = useState("All states / regions");
  const [cityFilter, setCityFilter] = useState("All cities / markets");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["market"] });

  const data = market.data;
  const prices = useMemo(() => (data?.prices ?? []).filter((p) =>
    (materialFilter === "All materials" || p.material === materialFilter) &&
    (countryFilter === "All countries" || p.country === countryFilter) &&
    (regionFilter === "All states / regions" || p.region === regionFilter) &&
    (cityFilter === "All cities / markets" || p.city === cityFilter) &&
    `${p.material} ${p.productName} ${p.brand} ${p.supplier} ${p.city} ${p.region} ${p.country}`
      .toLowerCase().includes(query.toLowerCase())),
    [data, materialFilter, countryFilter, regionFilter, cityFilter, query]);
  const countries = [...new Set((data?.prices ?? []).map((p) => p.country).filter(Boolean))];
  const regions = [...new Set((data?.prices ?? []).map((p) => p.region).filter(Boolean))];
  const cities = [...new Set((data?.prices ?? []).map((p) => p.city).filter(Boolean))];
  const selectedMaterial = materialFilter !== "All materials" ? materialFilter : prices[0]?.material;
  const materialHistory = (data?.prices ?? [])
    .filter((p) => p.material === selectedMaterial)
    .sort((a, b) => a.priceDate.localeCompare(b.priceDate) || a.id - b.id);
  // A trend across different units or currencies would be arithmetic on
  // unlike things. History and forecast use only observations sharing
  // the latest observation's unit and currency, and say so.
  const latestObs = materialHistory[materialHistory.length - 1];
  const history = latestObs
    ? materialHistory.filter((p) => p.unit === latestObs.unit && p.currency === latestObs.currency)
    : materialHistory;
  const historyScope = latestObs
    ? `${latestObs.currency} per ${latestObs.unit} · ${history.length} of ${materialHistory.length} observations share this unit and currency`
    : "";

  if (market.isPending) return (
    <main className="mx-auto max-w-6xl px-3 py-10 sm:px-4">
      <SkeletonRows rows={6} label="Reading material and economic intelligence" />
    </main>
  );
  if (market.isError || !data)
    return (
      <div className="mx-auto max-w-6xl px-3 py-10 sm:px-4">
        <div className="app-panel px-5 py-8" role="alert">
          <p className="font-bold">Couldn't load market intelligence.</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">The connection or server didn't answer. Recorded prices are unchanged.</p>
          <button type="button" disabled={market.isFetching} onClick={() => void market.refetch()}
            className="mt-4 min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
            {market.isFetching ? "Retrying…" : "Retry"}
          </button>
        </div>
      </div>
    );

  const verified = data.prices.filter((p) => p.verificationStatus === "verified").length;
  const stale = data.prices.filter((p) => p.stale).length;

  return (
    <main className="mx-auto max-w-6xl space-y-3 px-3 pb-8 pt-3 sm:px-4">
      <div className="app-ribbon px-4 py-4">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">Global construction material & economic intelligence</p>
        <h1 className="mt-0.5 page-title">The right price, for the right place, with its source</h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
          A contractor in Lagos gets Nigerian prices; a user in Germany gets German market
          information — never one global price for every country. Every price shows its
          source, date and verification status.
        </p>
        <details className="explain">
          <summary>What each price records, and where it comes from</summary>
          <p className="max-w-3xl pb-1 text-sm leading-relaxed text-[var(--dim)]">
            Product, brand, specification, unit, range, country, region, supplier,
            availability and delivery. Sources: supplier integrations, verified submissions,
            ARCHSPHERE quotations, manufacturer feeds, approved market-data providers,
            verified local surveys and permitted public information.
          </p>
        </details>
      </div>
      <div className="rounded-md border border-[color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[var(--accent)]/[0.07] px-4 py-3" role="status">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">
          Live feed: {data.feed.connected ? "connected" : "not connected"}
        </p>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{data.feed.note}</p>
        {data.feed.feeds.length > 0 && (
          <ul className="mt-2 space-y-1 text-[13px] leading-relaxed text-[var(--dim)]">
            {data.feed.feeds.map((f) => (
              <li key={f.id}>
                <span className="font-bold text-[var(--text)]">{f.name}</span> — {f.status.replace("_", " ")}
                {f.lastRun ? ` · last run ${fmtDate(f.lastRun.finishedAt.slice(0, 10))}: ${f.lastRun.rowsAccepted} accepted, ${f.lastRun.rowsRejected} rejected` : " · never run"}
                {f.lastError ? ` · ${f.lastError}` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>
      <ErrorLine error={error} />

      <SupplierFeedsPanel onChanged={refresh} />

      <KpiStrip items={[
        { label: "Recorded prices", value: String(data.prices.length), note: data.prices.length ? `${new Set(data.prices.map((p) => p.material)).size} materials · ${countries.length} countries` : "Nothing recorded yet — no price is invented" },
        { label: "Verified", value: String(verified), note: "Confirmed quotations only", tone: verified ? "success" : undefined },
        { label: "Stale (>30 days)", value: String(stale), note: stale ? "Request updated prices below" : "All current", tone: stale ? "warning" : undefined },
        { label: "Economic indicators", value: String(data.indicators.length), note: data.indicators.length ? [...new Set(data.indicators.map((i) => i.country))].join(" · ") : "Record inflation, FX, labour…" },
      ]} />
      <SummaryStrip label="Commissions"
        verdict="Materials 1–3% · Equipment rental 2–4% · Professional services 3–5%"
        detail="Quotations and enquiries are free; commission applies only to a recorded transaction, disclosed with its payer" />

      <PartnerMarketListings onOpenConnect={onOpenConnect} />

      <SupplierWorkflow />

      <Panel title="Material prices" sub="Latest first. Verified quotations, supplier-submitted prices, estimated regional prices, historical prices and unverified information are always distinguished — an estimate is never presented as a confirmed live quotation.">
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Material">
            <select aria-label="Material" value={materialFilter} onChange={(e) => setMaterialFilter(e.target.value)} className={selectCls}>
              <option>All materials</option>
              {data.materials.map((m) => <option key={m}>{m}</option>)}
            </select>
          </Field>
          <Field label="Country">
            <select aria-label="Country" value={countryFilter} onChange={(e) => setCountryFilter(e.target.value)} className={selectCls}>
              <option>All countries</option>
              {countries.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="State / region">
            <select aria-label="State or region" value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)} className={selectCls}>
              <option>All states / regions</option>
              {regions.map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
          <Field label="City / local market">
            <select aria-label="City or local market" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} className={selectCls}>
              <option>All cities / markets</option>
              {cities.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Search brand, supplier, city…">
            <input value={query} onChange={(e) => setQuery(e.target.value)} className={inputCls} placeholder="e.g. cement brand or supplier" />
          </Field>
        </div>
        {prices.length === 0 ? (
          <Empty title="No prices recorded for this view">
            ARCHSPHERE does not invent market prices. Record the first real quotation below — supplier,
            specification, location, source and date — and trends, comparisons and BOQ exposure build from there.
          </Empty>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--dim)]">
                  <th className="py-2 pr-3">Material</th><th className="py-2 pr-3">Price</th>
                  <th className="py-2 pr-3">Place & supplier</th><th className="py-2 pr-3">Source & status</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody>
                {prices.map((p) => <PriceRow key={p.id} p={p} refresh={refresh} setError={setError} />)}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title={selectedMaterial ? `${selectedMaterial} — history & movement` : "Price history"}
          sub={`Every observation is kept. A price rise or fall records the new price, effective date and source — the previous price stays in history, never silently overwritten.${historyScope ? ` Trend scope: ${historyScope}; other units/currencies are listed above, never mixed into the trend.` : ""}`}>
          {history.length < 2 ? (
            <Empty title="Not enough history yet">
              Two or more dated observations of the same material draw the trend here, with recent changes
              and supplier differences. Forecasts need at least three points and are always labelled estimates.
            </Empty>
          ) : (
            <>
              <PriceChart history={history} />
              <Forecast history={history} />
            </>
          )}
        </Panel>
        <RecordPrice materials={data.materials} refresh={refresh} />
      </div>

      <Panel title="BOQ & costing exposure" sub="Where recorded market prices touch your projects' bills of quantities. If cement rises, the effect on the estimated budget is flagged here — an approved budget is never silently modified; you review and approve any re-pricing in Build.">
        {data.exposure.length === 0 ? (
          <Empty title="No exposure flagged">
            Record material prices for your project countries and price a BOQ; matching materials will be
            flagged here with the BOQ value at stake.
          </Empty>
        ) : (
          <ul className="mt-3 space-y-2">
            {data.exposure.map((e, i) => (
              <li key={i} className="flex flex-wrap items-center gap-3 rounded-md border border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[var(--accent)]/[0.06] px-3.5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{e.material} — {e.projectName}</p>
                  <p className="text-[13px] leading-relaxed text-[var(--dim)]">
                    {e.boqLines} BOQ line{e.boqLines === 1 ? "" : "s"} worth {money(e.currency, e.boqValue)} ·
                    latest recorded {money(e.priceCurrency, e.latestPrice)}/{e.latestUnit} effective {fmtDate(e.priceDate)}
                    {e.lastConfirmedDate ? `, last confirmed ${fmtDate(e.lastConfirmedDate)}` : ""}
                    {e.stale ? " — STALE (>30 days since confirmation)" : ""} ({SOURCE_LABEL[e.sourceType] ?? e.sourceType}
                    {e.source ? `, source ${e.source}` : ""}, location {e.location}
                    {e.supplier ? `, ${e.supplier}` : ""}{e.supplierLocation ? ` (${e.supplierLocation})` : ""}, verification {e.verificationStatus}).
                    {e.estimatedExpenditure != null
                      ? <> Estimated expenditure for the {e.unitMatchedLines} unit-matched line{e.unitMatchedLines === 1 ? "" : "s"}:{" "}
                          <span className="font-bold text-[var(--text)]">{money(e.currency, e.estimatedExpenditure)}</span>
                          {e.deliveryCharge != null ? ` including recorded delivery ${money(e.currency, e.deliveryCharge)}` : " (no delivery charge recorded)"}
                          {e.costDelta != null ? ` — ${e.costDelta >= 0 ? "+" : ""}${money(e.currency, e.costDelta)} against the current BOQ rates for those lines.` : "."}</>
                      : e.currencyMatches
                        ? <> No BOQ line shares the recorded unit ({e.latestUnit}), so no expenditure estimate is made rather than guessing a conversion.</>
                        : <> No expenditure estimate is made across currencies.</>}
                    {" "}{e.note}
                  </p>
                </div>
                <span className="flex flex-wrap gap-2">
                  {e.currencyMatches && <ProposeRepricing projectId={e.projectId} material={e.material} />}
                  <button type="button" className={ghostBtn} onClick={() => onOpenProjectTab(e.projectId, "build")}>
                    Review in Build
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="grid gap-3 xl:grid-cols-2">
        <PriceAlerts data={data} refresh={refresh} />
        <RegionalComparison data={data} />
      </div>
      <LocalCategories data={data} refresh={refresh} />
      <EconomicDashboard data={data} refresh={refresh} />
      <PriceRequests data={data} refresh={refresh} />
    </main>
  );
}

function PriceRow({ p, refresh, setError }: { p: Price; refresh: () => void; setError: (e: string) => void }) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => api.deleteMaterialPrice({ id: p.id }),
    onSuccess: () => { refresh(); queryClient.invalidateQueries({ queryKey: ["market"] }); },
    onError: (e) => setError(errMsg(e, "Couldn't delete that price.")),
  });
  const request = useMutation({
    mutationFn: () => api.requestPriceUpdate({
      material: p.material, country: p.country, region: p.region, supplier: p.supplier,
      note: `Last recorded ${p.priceDate} (${p.ageDays} days ago) from ${p.source}.`,
    }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't request an update.")),
  });
  const statusCls = p.verificationStatus === "verified" ? "text-[var(--success)]"
    : p.stale || p.verificationStatus === "stale" ? "text-[var(--danger-soft)]" : "text-[var(--accent-soft)]";
  return (
    <tr className="border-b border-[var(--border)] align-top">
      <td className="py-2.5 pr-3">
        <span className="block font-bold">{p.material}</span>
        <span className="block text-xs text-[var(--dim)]">
          {[p.productName, p.brand, p.specification].filter(Boolean).join(" · ") || "Specification not recorded"}
        </span>
      </td>
      <td className="py-2.5 pr-3">
        <span className="block font-mono font-bold">{money(p.currency, p.price)}<span className="text-[var(--dim)]">/{p.unit}</span></span>
        {(p.priceLow != null || p.priceHigh != null) && (
          <span className="block text-xs text-[var(--dim)]">range {p.priceLow != null ? money(p.currency, p.priceLow) : "—"}–{p.priceHigh != null ? money(p.currency, p.priceHigh) : "—"}</span>
        )}
        {p.deliveryCharge != null && <span className="block text-xs text-[var(--dim)]">delivery {money(p.currency, p.deliveryCharge)}{p.deliveryLocation ? ` to ${p.deliveryLocation}` : ""}</span>}
      </td>
      <td className="py-2.5 pr-3 text-[13px]">
        {[p.city, p.region, p.country].filter(Boolean).join(", ") || "Place not recorded"}
        <span className="block text-xs text-[var(--dim)]">
          {[p.supplier ? `${p.supplier}${p.supplierLocation ? ` (${p.supplierLocation})` : ""}` : "", p.availability].filter(Boolean).join(" · ")}
        </span>
      </td>
      <td className="py-2.5 pr-3 text-[13px]">
        <span className={`font-bold ${statusCls}`}>
          {p.stale ? "STALE · " : ""}{SOURCE_LABEL[p.sourceType] ?? p.sourceType}
        </span>
        <span className="block text-xs text-[var(--dim)]">{p.source} · {p.verificationStatus}{p.recordedBy ? ` · recorded by ${p.recordedBy}` : ""}</span>
      </td>
      <td className="py-2.5">
        <span className="block text-[13px]">Effective {fmtDate(p.priceDate)}</span>
        <span className="block text-xs text-[var(--dim)]">
          {p.lastConfirmedDate ? `Confirmed ${fmtDate(p.lastConfirmedDate)} · ` : "Not re-confirmed · "}
          {p.ageDays === 0 ? "today" : `${p.ageDays}d since confirmation`}
        </span>
        <span className="mt-1 flex gap-1">
          {(p.stale || p.verificationStatus !== "verified") && (
            <button type="button" onClick={() => request.mutate()} disabled={request.isPending}
              className="min-h-8 rounded border border-[var(--border)] px-2 text-[11px] font-bold text-[var(--text)]">
              {request.isSuccess ? "Requested" : "Request update"}
            </button>
          )}
          <button type="button" aria-label={`Delete ${p.material} price from ${p.priceDate}`} onClick={() => remove.mutate()}
            className="min-h-8 rounded border border-[var(--border)] px-2 text-[11px] font-bold text-[var(--dim)]">Delete</button>
        </span>
      </td>
    </tr>
  );
}

function PriceChart({ history }: { history: Price[] }) {
  const W = 640, H = 220, pad = 44;
  const prices = history.map((p) => p.price);
  const min = Math.min(...prices), max = Math.max(...prices);
  const span = max - min || max * 0.1 || 1;
  const x = (i: number) => pad + (i / Math.max(1, history.length - 1)) * (W - pad * 2);
  const y = (v: number) => H - 34 - ((v - min + span * 0.15) / (span * 1.3)) * (H - 70);
  const points = history.map((p, i) => `${x(i)},${y(p.price)}`).join(" ");
  const first = history[0]!, last = history[history.length - 1]!;
  const change = first.price ? ((last.price - first.price) / first.price) * 100 : 0;
  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-md bg-[var(--surface)]" role="img"
        aria-label={`${last.material} price history from ${fmtDate(first.priceDate)} to ${fmtDate(last.priceDate)}`}>
        <polyline points={points} fill="none" stroke="var(--accent)" strokeWidth="2.5" />
        {history.map((p, i) => (
          <g key={p.id}>
            <circle cx={x(i)} cy={y(p.price)} r="4" fill={p.verificationStatus === "verified" ? "var(--success)" : "var(--accent)"} />
            <text x={x(i)} y={y(p.price) - 10} textAnchor="middle" fill="var(--text)" fontSize="11" fontFamily="IBM Plex Mono, monospace">
              {p.price.toLocaleString()}
            </text>
            <text x={x(i)} y={H - 12} textAnchor="middle" fill="var(--faint)" fontSize="10" fontFamily="IBM Plex Mono, monospace">
              {p.priceDate.slice(5)}
            </text>
          </g>
        ))}
      </svg>
      <p className="mt-2 text-sm text-[var(--dim)]">
        {money(last.currency, first.price)}/{first.unit} on {fmtDate(first.priceDate)} →{" "}
        <span className="font-bold">{money(last.currency, last.price)}/{last.unit}</span> on {fmtDate(last.priceDate)}{" "}
        (<span className={change > 0 ? "font-bold text-[var(--danger-soft)]" : change < 0 ? "font-bold text-[var(--success)]" : ""}>
          {change > 0 ? "+" : ""}{change.toFixed(1)}%
        </span> across {history.length} recorded observations
        {new Set(history.map((p) => p.supplier).filter(Boolean)).size > 1
          ? `, ${new Set(history.map((p) => p.supplier).filter(Boolean)).size} suppliers` : ""}).
      </p>
    </div>
  );
}

function Forecast({ history }: { history: Price[] }) {
  if (history.length < 3)
    return <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">Forecast unlocks at three dated observations — and will always be labelled an estimate with assumptions and confidence limits, never a guaranteed price.</p>;
  const t0 = new Date(`${history[0]!.priceDate}T00:00:00Z`).getTime();
  const xs = history.map((p) => (new Date(`${p.priceDate}T00:00:00Z`).getTime() - t0) / 86400000);
  const ys = history.map((p) => p.price);
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const denom = xs.reduce((s, x) => s + (x - mx) ** 2, 0) || 1;
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i]! - my), 0) / denom;
  const last = history[history.length - 1]!;
  const in90 = Math.max(0, Math.round(last.price + slope * 90));
  const verifiedShare = history.filter((p) => p.verificationStatus === "verified").length / n;
  return (
    <div className="mt-3 rounded-md border border-dashed border-[var(--border-strong)] px-3.5 py-3">
      <p className="text-xs font-semibold text-[var(--accent-soft)]">Forecast — estimate, not a guaranteed price</p>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
        Trend over {history[0]!.priceDate} → {last.priceDate} ({n} observations) points to roughly{" "}
        <span className="font-bold">{money(last.currency, in90)}/{last.unit}</span> in 90 days if the recorded
        movement continues ({slope >= 0 ? "+" : ""}{money(last.currency, Math.round(slope * 30))}/month).
        Assumptions: linear continuation of recorded prices only — no shortage, currency, import or demand
        effects modelled. Confidence {verifiedShare >= 0.6 ? "medium" : "low"} ({Math.round(verifiedShare * 100)}% of
        observations verified). Currency exposure and import dependency belong in the economic indicators below.
      </p>
    </div>
  );
}

function RecordPrice({ materials, refresh }: { materials: string[]; refresh: () => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({
    material: "Cement", productName: "", brand: "", specification: "", unit: "bag",
    price: "", priceLow: "", priceHigh: "", currency: "NGN", country: "", region: "", city: "",
    supplier: "", supplierLocation: "", availability: "", deliveryLocation: "", deliveryCharge: "",
    source: "", sourceType: "supplier_submitted", verificationStatus: "unverified", priceDate: today,
    lastConfirmedDate: today,
  });
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveMaterialPrice({
      material: f.material, productName: f.productName, brand: f.brand, specification: f.specification,
      unit: f.unit, price: Number(f.price),
      priceLow: f.priceLow ? Number(f.priceLow) : null, priceHigh: f.priceHigh ? Number(f.priceHigh) : null,
      currency: f.currency, country: f.country, countryCode: "", region: f.region, city: f.city,
      supplier: f.supplier, supplierLocation: f.supplierLocation,
      availability: f.availability, deliveryLocation: f.deliveryLocation,
      deliveryCharge: f.deliveryCharge ? Number(f.deliveryCharge) : null,
      source: f.source, sourceType: f.sourceType as "supplier_submitted",
      verificationStatus: f.verificationStatus as "unverified", priceDate: f.priceDate,
      lastConfirmedDate: f.lastConfirmedDate || null,
    }),
    onSuccess: () => { setMsg("Price recorded with its source and date. Previous prices stay in history."); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't record that price.")),
  });
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  return (
    <Panel title="Record a price" sub="From a supplier quotation, a verified submission, a market survey or a manufacturer feed. Source, location and effective date are required — a price without them is not intelligence.">
      <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!(Number(f.price) > 0)) { setError("Enter the price."); return; }
        if (!f.country.trim()) { setError("Name the country this price applies to — prices are location-specific."); return; }
        if (!f.source.trim()) { setError("Name the source of this price."); return; }
        if (!f.priceDate) { setError("Give the effective date of this price."); return; }
        save.mutate();
      }}>
        <Field label="Material">
          <select aria-label="Material" value={f.material} onChange={(e) => set("material", e.target.value)} className={selectCls}>
            {materials.map((m) => <option key={m}>{m}</option>)}
          </select>
        </Field>
        <Field label="Product name"><input value={f.productName} onChange={(e) => set("productName", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.productName} /></Field>
        <Field label="Brand / manufacturer"><input value={f.brand} onChange={(e) => set("brand", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.brand} /></Field>
        <Field label="Specification"><input value={f.specification} onChange={(e) => set("specification", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.specification} placeholder="e.g. 42.5R, 50 kg bag" /></Field>
        <Field label="Price"><input type="number" value={f.price} onChange={(e) => set("price", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.price} /></Field>
        <Field label="Unit"><input value={f.unit} onChange={(e) => set("unit", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.unit} placeholder="bag, tonne, m², length…" /></Field>
        <Field label="Range low (optional)"><input type="number" value={f.priceLow} onChange={(e) => set("priceLow", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.priceLow} /></Field>
        <Field label="Range high (optional)"><input type="number" value={f.priceHigh} onChange={(e) => set("priceHigh", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.priceHigh} /></Field>
        <Field label="Currency"><input value={f.currency} onChange={(e) => set("currency", e.target.value.toUpperCase())} className={inputCls} {...FIELDS.saveMaterialPrice.currency} /></Field>
        <Field label="Country (required)"><input value={f.country} onChange={(e) => set("country", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.country} placeholder="Prices are country-specific" /></Field>
        <Field label="State / region"><input value={f.region} onChange={(e) => set("region", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.region} /></Field>
        <Field label="City / local market"><input value={f.city} onChange={(e) => set("city", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.city} /></Field>
        <Field label="Supplier"><input value={f.supplier} onChange={(e) => set("supplier", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.supplier} /></Field>
        <Field label="Supplier location"><input value={f.supplierLocation} onChange={(e) => set("supplierLocation", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.supplierLocation} placeholder="Where the supplier is" /></Field>
        <Field label="Availability"><input value={f.availability} onChange={(e) => set("availability", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.availability} placeholder="In stock, lead time…" /></Field>
        <Field label="Delivery location"><input value={f.deliveryLocation} onChange={(e) => set("deliveryLocation", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.deliveryLocation} /></Field>
        <Field label="Delivery charge (optional)"><input type="number" value={f.deliveryCharge} onChange={(e) => set("deliveryCharge", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.deliveryCharge} /></Field>
        <Field label="Source (required)"><input value={f.source} onChange={(e) => set("source", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.source} placeholder="e.g. Supplier quotation Q-118, market survey" /></Field>
        <Field label="Effective date (required)"><input type="date" value={f.priceDate} onChange={(e) => set("priceDate", e.target.value)} className={inputCls} {...FIELDS.saveMaterialPrice.priceDate} /></Field>
        <Field label="Last confirmed date"><input type="date" value={f.lastConfirmedDate} onChange={(e) => set("lastConfirmedDate", e.target.value)} className={inputCls} aria-label="Last confirmed date" /></Field>
        <Field label="Source type">
          <select aria-label="Source type" value={f.sourceType} onChange={(e) => set("sourceType", e.target.value)} className={selectCls}>
            {/* Trust control (Phase 1): "Verified supplier quotation" is
                not a claim a direct recorder can make — a verified
                quotation enters only through the supplier-submission
                workflow, where a named verifier checks it. */}
            {Object.entries(SOURCE_LABEL).filter(([k]) => k !== "verified_quotation").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Verification status">
          <select aria-label="Verification status" value={f.verificationStatus} onChange={(e) => set("verificationStatus", e.target.value)} className={selectCls}>
            <option value="pending">Pending confirmation</option>
            <option value="unverified">Unverified</option>
          </select>
        </Field>
        <p className="text-[13px] leading-relaxed text-[var(--dim)] sm:col-span-2">
          A price recorded here starts unverified or pending. Only a named independent verifier can mark
          it verified, through the supplier-submission workflow.
        </p>
        <div className="sm:col-span-2">
          <button type="submit" disabled={save.isPending} className={primaryBtn}>Record price with source</button>
          {msg && <p role="status" className="mt-2 text-sm text-[var(--success)]">{msg}</p>}
          <ErrorLine error={error} />
        </div>
      </form>
    </Panel>
  );
}

function EconomicDashboard({ data, refresh }: { data: Market; refresh: () => void }) {
  const [f, setF] = useState({
    country: "", region: "", city: "", indicator: "Inflation rate", value: "", unit: "%", period: "",
    source: "", sourceDate: new Date().toISOString().slice(0, 10), status: "confirmed", notes: "",
  });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveEconomicIndicator({
      country: f.country, countryCode: "", region: f.region, city: f.city,
      indicator: f.indicator, value: Number(f.value),
      unit: f.unit, period: f.period, source: f.source, sourceDate: f.sourceDate,
      status: f.status as "confirmed", notes: f.notes,
    }),
    onSuccess: () => { setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't record that indicator.")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteEconomicIndicator({ id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't delete that indicator.")),
  });
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  return (
    <Panel title="Economic intelligence dashboard" sub="Inflation, exchange rates, material indices, labour, fuel and transport, duties, interest rates, taxes, import dependency, supply chains and regional demand — per country, with confirmed data distinguished from estimated effects. If a currency moves, imported-material exposure is assessed from these records, never guessed.">
      {data.indicators.length === 0 ? (
        <Empty title="No indicators recorded">
          Record the first sourced figure for your market — for example the current inflation rate or
          exchange rate with its publisher and date. ARCHSPHERE invents no economic statistics.
        </Empty>
      ) : (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {data.indicators.map((i) => (
            <article key={i.id} className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3">
              <p className="text-xs font-semibold text-[var(--accent-soft)]">
                {[i.city, i.region, i.country].filter(Boolean).join(", ").toUpperCase()} · {i.status.toUpperCase()}{i.period ? ` · ${i.period.toUpperCase()}` : ""}
              </p>
              <p className="mt-1 font-bold">{i.indicator}</p>
              <p className="text-2xl font-extrabold tracking-tight">{i.value.toLocaleString()}<span className="text-sm font-semibold text-[var(--dim)]"> {i.unit}</span></p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
                {i.source} · {fmtDate(i.sourceDate)}{i.notes ? ` · ${i.notes}` : ""}
              </p>
              <button type="button" aria-label={`Delete ${i.indicator} for ${i.country}`} onClick={() => remove.mutate(i.id)}
                className="mt-1.5 min-h-8 rounded border border-[var(--border)] px-2 text-[11px] font-bold text-[var(--dim)]">Delete</button>
            </article>
          ))}
        </div>
      )}
      <form className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!f.country.trim()) { setError("Which country is this for?"); return; }
        if (f.value === "" || Number.isNaN(Number(f.value))) { setError("Enter the value."); return; }
        if (!f.source.trim()) { setError("Name the source."); return; }
        save.mutate();
      }}>
        <Field label="Country"><input value={f.country} onChange={(e) => set("country", e.target.value)} className={inputCls} {...FIELDS.saveEconomicIndicator.country} {...FIELDS.saveEconomicIndicator.country} /></Field>
        <Field label="State / region (optional)"><input value={f.region} onChange={(e) => set("region", e.target.value)} className={inputCls} {...FIELDS.saveEconomicIndicator.region} /></Field>
        <Field label="City / local market (optional)"><input value={f.city} onChange={(e) => set("city", e.target.value)} className={inputCls} {...FIELDS.saveEconomicIndicator.city} /></Field>
        <Field label="Indicator">
          <select aria-label="Indicator" value={f.indicator} onChange={(e) => set("indicator", e.target.value)} className={selectCls}>
            {data.indicatorNames.map((n) => <option key={n}>{n}</option>)}
          </select>
        </Field>
        <Field label="Value"><input type="number" value={f.value} onChange={(e) => set("value", e.target.value)} className={inputCls} {...FIELDS.saveEconomicIndicator.value} /></Field>
        <Field label="Unit"><input value={f.unit} onChange={(e) => set("unit", e.target.value)} className={inputCls} {...FIELDS.saveEconomicIndicator.unit} {...FIELDS.saveEconomicIndicator.unit} placeholder="%, NGN/USD, per day…" /></Field>
        <Field label="Period"><input value={f.period} onChange={(e) => set("period", e.target.value)} className={inputCls} {...FIELDS.saveEconomicIndicator.period} placeholder="e.g. Nov 2026, Q4" /></Field>
        <Field label="Source (required)"><input value={f.source} onChange={(e) => set("source", e.target.value)} className={inputCls} {...FIELDS.saveEconomicIndicator.source} {...FIELDS.saveEconomicIndicator.source} /></Field>
        <Field label="Source date"><input type="date" value={f.sourceDate} onChange={(e) => set("sourceDate", e.target.value)} className={inputCls} {...FIELDS.saveEconomicIndicator.sourceDate} /></Field>
        <Field label="Status">
          <select aria-label="Status" value={f.status} onChange={(e) => set("status", e.target.value)} className={selectCls}>
            <option value="confirmed">Confirmed data</option>
            <option value="estimate">Estimated effect</option>
          </select>
        </Field>
        <Field label="Notes"><input value={f.notes} onChange={(e) => set("notes", e.target.value)} className={inputCls} {...FIELDS.saveEconomicIndicator.notes} /></Field>
        <div className="flex items-end">
          <button type="submit" disabled={save.isPending} className={primaryBtn}>Record indicator</button>
        </div>
      </form>
      <ErrorLine error={error} />
    </Panel>
  );
}

function PriceRequests({ data, refresh }: { data: Market; refresh: () => void }) {
  const [error, setError] = useState("");
  const setStatus = useMutation({
    mutationFn: (v: { id: number; status: "open" | "answered" | "closed" }) => api.setPriceRequestStatus(v),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't update that request.")),
  });
  if (!data.requests.length) return null;
  return (
    <Panel title="Price-refresh requests" sub="Stale or unverified prices ask for confirmation here. Answering means recording a fresh sourced price above.">
      <ul className="mt-3 space-y-2">
        {data.requests.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-2.5 text-sm">
            <span className="min-w-0 flex-1">
              <span className="font-bold">{r.material}</span>
              <span className="text-[var(--dim)]"> · {[r.region, r.country, r.supplier].filter(Boolean).join(" · ") || "any supplier"} · {r.status}</span>
              {r.note && <span className="block text-xs text-[var(--dim)]">{r.note}</span>}
            </span>
            {(["answered", "closed"] as const).map((s) => (
              <button key={s} type="button" disabled={r.status === s}
                onClick={() => setStatus.mutate({ id: r.id, status: s })}
                className="min-h-9 rounded-md border border-[var(--border)] px-2.5 text-xs font-bold text-[var(--text)] disabled:opacity-40">
                Mark {s}
              </button>
            ))}
          </li>
        ))}
      </ul>
      <ErrorLine error={error} />
    </Panel>
  );
}

function ProposeRepricing({ projectId, material }: { projectId: number; material: string }) {
  const queryClient = useQueryClient();
  const [msg, setMsg] = useState("");
  const propose = useMutation({
    mutationFn: () => api.proposeMarketRepricing({ projectId, material }),
    onSuccess: (r) => {
      setMsg(r.note);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      queryClient.invalidateQueries({ queryKey: ["market"] });
    },
    onError: (e) => setMsg(errMsg(e, "Couldn't raise the proposal.")),
  });
  return (
    <span className="flex flex-col items-start gap-1">
      <button type="button" disabled={propose.isPending} onClick={() => propose.mutate()} className={ghostBtn}>
        {propose.isPending ? "Raising…" : "Propose re-pricing for approval"}
      </button>
      {msg && <span role="status" className="max-w-xs text-[13px] leading-relaxed text-[var(--dim)]">{msg}</span>}
    </span>
  );
}

function PriceAlerts({ data, refresh }: { data: Market; refresh: () => void }) {
  const [f, setF] = useState({ material: "Cement", country: "", region: "", direction: "any", thresholdPct: "5" });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.savePriceAlert({
      material: f.material, country: f.country, region: f.region,
      direction: f.direction as "any", thresholdPct: Number(f.thresholdPct),
    }),
    onSuccess: () => { setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't create that alert.")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deletePriceAlert({ id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't delete that alert.")),
  });
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  return (
    <Panel title="Price movement alerts"
      sub="Watch a material in a place. An alert fires only on recorded, sourced observations — first to latest in its scope — never on a guessed price.">
      {data.alerts.length === 0 ? (
        <Empty title="No alerts yet">Set a threshold below, for example cement in your state moving 5% either way, and ARCHSPHERE flags it here as soon as recorded prices cross it.</Empty>
      ) : (
        <ul className="mt-3 space-y-2">
          {data.alerts.map((a) => (
            <li key={a.id} className={`rounded-md border px-3.5 py-3 ${a.triggered ? "border-[color-mix(in_srgb,var(--danger)_50%,transparent)] bg-[color-mix(in_srgb,var(--danger)_6%,transparent)]" : "border-[var(--border)] bg-[var(--surface-3)]"}`}>
              <p className="text-sm">
                <span className="font-bold">{a.material}</span>
                <span className="text-[var(--dim)]"> · {[a.region, a.country].filter(Boolean).join(", ") || "anywhere recorded"} · {a.direction === "any" ? "moves" : a.direction === "rise" ? "rises" : "falls"} ≥ {a.thresholdPct}%</span>
                {a.triggered && <span className="ml-2 font-mono text-[11px] font-bold tracking-wide text-[var(--danger-soft)]">Triggered</span>}
              </p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
                {a.movementPct == null
                  ? `${a.observations} recorded observation${a.observations === 1 ? "" : "s"} in scope — two dated prices in the same unit and currency are needed before movement can be measured.`
                  : `${money(a.currency, a.fromPrice ?? 0)}/${a.unit} on ${fmtDate(a.fromDate)} → ${money(a.currency, a.toPrice ?? 0)}/${a.unit} on ${fmtDate(a.toDate)} (${a.movementPct >= 0 ? "+" : ""}${a.movementPct.toFixed(1)}% across ${a.observations} observations).`}
              </p>
              <button type="button" aria-label={`Delete ${a.material} alert`} onClick={() => remove.mutate(a.id)}
                className="mt-1.5 min-h-8 rounded border border-[var(--border)] px-2 text-[11px] font-bold text-[var(--dim)]">Delete alert</button>
            </li>
          ))}
        </ul>
      )}
      <form className="mt-4 grid gap-2 sm:grid-cols-2" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!(Number(f.thresholdPct) > 0)) { setError("Enter a threshold above zero."); return; }
        save.mutate();
      }}>
        <Field label="Material">
          <select aria-label="Alert material" value={f.material} onChange={(e) => set("material", e.target.value)} className={selectCls}>
            {data.materials.map((m) => <option key={m}>{m}</option>)}
          </select>
        </Field>
        <Field label="Direction">
          <select aria-label="Alert direction" value={f.direction} onChange={(e) => set("direction", e.target.value)} className={selectCls}>
            <option value="any">Any movement</option>
            <option value="rise">Rise only</option>
            <option value="fall">Fall only</option>
          </select>
        </Field>
        <Field label="Country (optional)"><input value={f.country} onChange={(e) => set("country", e.target.value)} className={inputCls} {...FIELDS.savePriceAlert.country} /></Field>
        <Field label="State / region (optional)"><input value={f.region} onChange={(e) => set("region", e.target.value)} className={inputCls} {...FIELDS.savePriceAlert.region} /></Field>
        <Field label="Threshold %"><input type="number" step="any" value={f.thresholdPct} onChange={(e) => set("thresholdPct", e.target.value)} className={inputCls} {...FIELDS.savePriceAlert.thresholdPct} /></Field>
        <div className="flex items-end">
          <button type="submit" disabled={save.isPending} className={primaryBtn}>Watch this material</button>
        </div>
      </form>
      <ErrorLine error={error} />
    </Panel>
  );
}

function RegionalComparison({ data }: { data: Market }) {
  const byMaterial = new Map<string, typeof data.regional>();
  for (const row of data.regional) {
    const list = byMaterial.get(row.material) ?? [];
    list.push(row);
    byMaterial.set(row.material, list);
  }
  const comparable = [...byMaterial.entries()].filter(([, rows]) => rows.length > 1);
  return (
    <Panel title="Regional comparison & availability"
      sub="Latest recorded price for the same material in each place, cheapest first, with the availability last reported there. Places with no recorded price are absent — not estimated.">
      {comparable.length === 0 ? (
        <Empty title="Nothing to compare yet">
          Record the same material in two places — two cities, states or countries — and the comparison,
          with availability, appears here.
        </Empty>
      ) : (
        <div className="mt-3 space-y-4">
          {comparable.map(([material, rows]) => (
            <div key={material}>
              <p className="font-bold">{material}</p>
              <ul className="mt-1.5 divide-y divide-[var(--border)]">
                {rows.map((r, i) => (
                  <li key={`${r.place}-${r.unit}-${i}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-sm">
                    <span className="min-w-[150px] flex-1">{r.place}</span>
                    <span className="font-mono font-bold">{money(r.currency, r.latestPrice)}<span className="text-[var(--dim)]">/{r.unit}</span></span>
                    <span className="text-xs text-[var(--dim)]">
                      {fmtDate(r.priceDate)} · {r.observations} obs · {r.verificationStatus}
                      {r.availability ? ` · ${r.availability}` : " · availability not recorded"}
                      {r.supplier ? ` · ${r.supplier}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function LocalCategories({ data, refresh }: { data: Market; refresh: () => void }) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveMaterialCategory({ name: name.trim(), note }),
    onSuccess: () => { setName(""); setNote(""); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't add that category.")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteMaterialCategory({ id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't remove that category.")),
  });
  return (
    <Panel title="Material categories"
      sub="The built-in catalogue covers cement to finishing materials. Add the local product types your market actually trades — they join the price ledger, alerts and search immediately.">
      <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">{data.materials.join(" · ")}</p>
      {data.categories.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {data.categories.map((c) => (
            <li key={c.id} className="inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--accent)_50%,transparent)] py-1 pl-3 pr-1 text-xs font-bold text-[var(--accent-soft)]">
              {c.name}{c.note ? <span className="font-normal text-[var(--dim)]">{c.note}</span> : null}
              <button type="button" aria-label={`Remove category ${c.name}`} onClick={() => remove.mutate(c.id)}
                className="min-h-7 rounded-full px-2 text-[var(--dim)] hover:text-[var(--danger-soft)]">✕</button>
            </li>
          ))}
        </ul>
      )}
      <form className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!name.trim()) { setError("Name the local category."); return; }
        save.mutate();
      }}>
        <Field label="New local category"><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} {...FIELDS.saveMaterialCategory.name} placeholder="e.g. Laterite, Sharp sand (local)" /></Field>
        <Field label="Note (optional)"><input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} {...FIELDS.saveMaterialCategory.note} /></Field>
        <div className="flex items-end">
          <button type="submit" disabled={save.isPending} className={primaryBtn}>Add category</button>
        </div>
      </form>
      <ErrorLine error={error} />
    </Panel>
  );
}

/**
 * Live supplier feeds (item 6). Founder only: register a supplier's
 * public JSON/CSV price list, run it, and watch accepted rows enter the
 * verification queue. A feed is NOT CONNECTED until a run succeeds, and
 * no feed price reaches the ledger without a named verifier.
 */
function SupplierFeedsPanel({ onChanged }: { onChanged: () => void }) {
  const queryClient = useQueryClient();
  const feeds = useQuery({ queryKey: ["supplier-feeds"], queryFn: () => api.getSupplierFeeds({}) });
  const [name, setName] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [endpointUrl, setEndpointUrl] = useState("");
  const [format, setFormat] = useState<"json" | "csv">("json");
  const [mapping, setMapping] = useState({ materialColumn: "", priceColumn: "", currencyColumn: "", currencyFixed: "", dateColumn: "", unitColumn: "", countryFixed: "", countryCodeFixed: "" });
  const [showMapping, setShowMapping] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [runResult, setRunResult] = useState<ApiResponse<typeof api, "runSupplierFeed"> | null>(null);
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["supplier-feeds"] });
    queryClient.invalidateQueries({ queryKey: ["market"] });
    onChanged();
  };
  const save = useMutation({
    mutationFn: () => api.saveSupplierFeed({ id: null, name: name.trim(), supplierName: supplierName.trim(), endpointUrl: endpointUrl.trim(), format, enabled: true, ...mapping }),
    onSuccess: (r) => { setMessage(r.message); setError(""); setName(""); setSupplierName(""); setEndpointUrl(""); setMapping({ materialColumn: "", priceColumn: "", currencyColumn: "", currencyFixed: "", dateColumn: "", unitColumn: "", countryFixed: "", countryCodeFixed: "" }); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't register that feed.")),
  });
  const run = useMutation({
    mutationFn: (id: number) => api.runSupplierFeed({ id }),
    onSuccess: (r) => { setRunResult(r); setMessage(r.message); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That feed run failed.")),
  });
  const del = useMutation({
    mutationFn: (id: number) => api.deleteSupplierFeed({ id }),
    onSuccess: () => { setMessage("Feed deleted. Prices it already submitted stay in the verification queue with their source recorded."); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't delete that feed.")),
  });

  if (feeds.isPending) return null;
  if (feeds.isError || !feeds.data || !feeds.data.isFounder) return null;
  const data = feeds.data;

  return (
    <Panel title="Supplier price feeds" sub="Register a supplier's public price list (JSON or CSV at a URL) and run it. Accepted rows enter the verification queue with the feed as their source — a named verifier still approves each price before it reaches the ledger. No feed is connected until a run succeeds. No API key or secret is ever stored: a list that needs one stays on manual submissions.">
      <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">{data.formatDoc}</p>
      <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!name.trim()) { setError("Name the feed."); return; }
        if (!endpointUrl.trim()) { setError("Paste the feed URL."); return; }
        setError(""); save.mutate();
      }}>
        <Field label="Feed name"><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} {...FIELDS.saveSupplierFeed.name} placeholder="e.g. Dangote Cement price list" /></Field>
        <Field label="Supplier"><input value={supplierName} onChange={(e) => setSupplierName(e.target.value)} className={inputCls} {...FIELDS.saveSupplierFeed.supplierName} placeholder="Who publishes this list" /></Field>
        <Field label="Endpoint URL"><input value={endpointUrl} onChange={(e) => setEndpointUrl(e.target.value)} className={inputCls} {...FIELDS.saveSupplierFeed.endpointUrl} placeholder="https://supplier.example.com/prices.json" /></Field>
        <Field label="Format">
          <select aria-label="Feed format" value={format} onChange={(e) => setFormat(e.target.value as "json" | "csv")} className={selectCls}>
            <option value="json">JSON</option>
            <option value="csv">CSV</option>
          </select>
        </Field>
        <div className="sm:col-span-2">
          <button type="button" className={ghostBtn} onClick={() => {
            const p = data.preset;
            setName(p.name); setSupplierName(p.supplierName); setEndpointUrl(p.endpointUrl);
            setFormat(p.format as "json" | "csv"); setMapping({ ...p.mapping }); setShowMapping(true);
            setMessage(""); setError("");
          }}>
            Use the US DOT benchmark list (verified public list)
          </button>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
            {data.preset.name} — median bid unit prices from official US state DOT bid tabs (CC BY 4.0). Filling the form registers it; run it and a named verifier still approves each price before it reaches the ledger.
          </p>
        </div>
        <div className="sm:col-span-2">
          <button type="button" className={ghostBtn} onClick={() => setShowMapping((v) => !v)} aria-expanded={showMapping}>
            {showMapping ? "Hide column mapping" : "Column mapping — only if the list uses different column names"}
          </button>
          {showMapping && (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <Field label="Material column"><input value={mapping.materialColumn} onChange={(e) => setMapping({ ...mapping, materialColumn: e.target.value })} className={inputCls} {...FIELDS.saveSupplierFeed.materialColumn} placeholder="material" /></Field>
              <Field label="Price column"><input value={mapping.priceColumn} onChange={(e) => setMapping({ ...mapping, priceColumn: e.target.value })} className={inputCls} {...FIELDS.saveSupplierFeed.priceColumn} placeholder="price" /></Field>
              <Field label="Currency column"><input value={mapping.currencyColumn} onChange={(e) => setMapping({ ...mapping, currencyColumn: e.target.value })} className={inputCls} {...FIELDS.saveSupplierFeed.currencyColumn} placeholder="currency — or a fixed currency below" /></Field>
              <Field label="Fixed currency (3 letters)"><input value={mapping.currencyFixed} onChange={(e) => setMapping({ ...mapping, currencyFixed: e.target.value })} className={inputCls} {...FIELDS.saveSupplierFeed.currencyFixed} placeholder="e.g. USD" /></Field>
              <Field label="Date column"><input value={mapping.dateColumn} onChange={(e) => setMapping({ ...mapping, dateColumn: e.target.value })} className={inputCls} {...FIELDS.saveSupplierFeed.dateColumn} placeholder="priceDate" /></Field>
              <Field label="Unit column"><input value={mapping.unitColumn} onChange={(e) => setMapping({ ...mapping, unitColumn: e.target.value })} className={inputCls} {...FIELDS.saveSupplierFeed.unitColumn} placeholder="unit" /></Field>
              <Field label="Fixed country (required if rows omit country)"><input value={mapping.countryFixed} onChange={(e) => setMapping({ ...mapping, countryFixed: e.target.value })} className={inputCls} {...FIELDS.saveSupplierFeed.countryFixed} placeholder="e.g. United States" /></Field>
              <Field label="Fixed country code"><input value={mapping.countryCodeFixed} onChange={(e) => setMapping({ ...mapping, countryCodeFixed: e.target.value })} className={inputCls} {...FIELDS.saveSupplierFeed.countryCodeFixed} placeholder="e.g. US" /></Field>
            </div>
          )}
        </div>
        <div className="sm:col-span-2">
          <button type="submit" disabled={save.isPending} className={primaryBtn}>Register feed</button>
          {message && <p role="status" className="mt-2 text-sm text-[var(--success)]">{message}</p>}
          <ErrorLine error={error} />
        </div>
      </form>
      {data.status.feeds.length === 0 ? (
        <Empty title="No supplier feed registered">Register a supplier's public price list above to connect a live feed. Until then the ledger holds only sourced records — nothing is invented.</Empty>
      ) : (
        <ul className="mt-3 space-y-2">
          {data.status.feeds.map((f) => (
            <li key={f.id} className="rounded-md border border-[var(--border)] px-3 py-2 text-sm">
              <p>
                <span className="font-bold">{f.name}</span>
                {f.supplierName ? ` · ${f.supplierName}` : ""} · {f.format.toUpperCase()} ·{" "}
                <span className="font-mono text-xs">{f.status.replace("_", " ").toUpperCase()}</span>
              </p>
              <p className="mt-0.5 break-all text-[13px] leading-relaxed text-[var(--dim)]">{f.endpointUrl}</p>
              {(f.mapping.materialColumn !== "material" || f.mapping.priceColumn !== "price" || f.mapping.currencyFixed || f.mapping.currencyColumn || f.mapping.dateColumn !== "priceDate" || f.mapping.unitColumn !== "unit" || f.mapping.countryFixed || f.mapping.countryCodeFixed) && (
                <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
                  Columns: {f.mapping.materialColumn} → material · {f.mapping.priceColumn} → price ·{" "}
                  {f.mapping.currencyFixed ? `currency fixed ${f.mapping.currencyFixed}` : f.mapping.currencyColumn ? `${f.mapping.currencyColumn} → currency` : "currency column"} ·{" "}
                  {f.mapping.dateColumn} → date · {f.mapping.unitColumn} → unit
                  {f.mapping.countryFixed ? ` · country ${f.mapping.countryFixed} (${f.mapping.countryCodeFixed})` : ""}
                </p>
              )}
              <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
                {f.lastRun
                  ? `Last run ${fmtDate(f.lastRun.finishedAt.slice(0, 10))}: ${f.lastRun.rowsFetched} fetched, ${f.lastRun.rowsAccepted} accepted, ${f.lastRun.rowsRejected} rejected${f.lastRun.error ? ` — ${f.lastRun.error}` : ""}`
                  : "Never run yet."}
                {f.lastError && !f.lastRun?.error ? ` · ${f.lastError}` : ""}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" disabled={run.isPending} onClick={() => run.mutate(f.id)} className={primaryBtn}>
                  {run.isPending ? "Running…" : "Run now"}
                </button>
                {confirmDeleteId === f.id ? (
                  <>
                    <span className="self-center text-sm font-semibold">
                      Delete feed “{f.name}”? Prices it already submitted stay in the verification queue.
                    </span>
                    <button type="button" disabled={del.isPending}
                      onClick={() => { setConfirmDeleteId(null); del.mutate(f.id); }}
                      className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--danger)_50%,transparent)] px-4 text-sm font-bold text-[var(--danger-soft)] disabled:opacity-60">
                      Yes, delete feed
                    </button>
                    <button type="button" onClick={() => setConfirmDeleteId(null)} className={ghostBtn}>
                      Keep feed
                    </button>
                  </>
                ) : (
                  <button type="button" disabled={del.isPending}
                    onClick={() => setConfirmDeleteId(f.id)} className={ghostBtn}>
                    Delete feed
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {runResult && runResult.rejected.length > 0 && (
        <div className="mt-3 rounded-md border border-[var(--border)] px-3 py-2">
          <p className="text-sm font-bold">Rejected rows ({runResult.rejected.length})</p>
          <ul className="mt-1 space-y-1 text-[13px] leading-relaxed text-[var(--dim)]">
            {runResult.rejected.map((r) => <li key={r.row}>Row {r.row}: {r.reason}</li>)}
          </ul>
        </div>
      )}
      {data.status.runs.length > 0 && (
        <div className="mt-3">
          <p className="text-sm font-bold">Recent runs</p>
          <ul className="mt-1 space-y-1 text-[13px] leading-relaxed text-[var(--dim)]">
            {data.status.runs.slice(0, 5).map((r) => {
              const feed = data.status.feeds.find((f) => f.id === r.feedId);
              return (
                <li key={r.id}>
                  {feed?.name ?? `Feed ${r.feedId}`} · {fmtDate(r.startedAt.slice(0, 10))} · {r.status} · {r.rowsFetched} fetched, {r.rowsAccepted} accepted, {r.rowsRejected} rejected{r.error ? ` — ${r.error}` : ""}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Panel>
  );
}
