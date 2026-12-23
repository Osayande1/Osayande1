# ARCHSPHERE — Acceptance Report: Items 6, 7, 8 (honestly-not-done list)

**Date:** 2026-12-23 · **Space:** `archsphere`, migration **0028** (was 0026 — renumbered
because a sibling workstream registered 0026/0027 for GIS/MFA the same day; the journal
is sequential, idx 0–27)
**Scope rule honoured:** no rebuild from scratch; working features and data preserved;
no invented prices, suppliers, regulations or conversions; nothing claimed tested
unless actually tested; conceptual never presented as approved; no silent changes to
approved records. **Nothing was pushed to GitHub, deployed to Vercel, or checked live.
No live payment provider was connected and no real key was used or stored.**

Status vocabulary: **Working / Partially working / Not implemented.** Sandbox verification
is a precondition, not confirmation on the founder's phone.

Test evidence: `~/workspace/archsphere-audit/items-6-7-8/` — `run-tests.mjs`
(39 checks), `mock-providers.mjs` (mock Paystack/Flutterwave verify + mock supplier
feeds), `evidence.json` (machine-readable results). Test database only:
`/tmp/archsphere-items678/test.db` — the real `app.db` was never written by this work.

---

## Item 6 — Live supplier feeds: **Partially working**

**What was built**
- Feed ingestion framework: register a supplier's public JSON/CSV price list by URL
  (founder only), fetch with 20 s timeout and 2 MB cap, validate every row, dedupe,
  write accepted rows as **supplier submissions with the feed as their source** —
  never straight into the ledger. A named verifier still approves each price before
  it reaches the material-price ledger (existing trust control, unchanged).
- Rejected rows are listed with reasons; a failed fetch (bad URL, bad JSON, empty
  list, unreachable host) records a failed run and adds no prices.
- Feed status is live in Market Intelligence (`LIVE FEED: CONNECTED / NOT CONNECTED`,
  per-feed last run) and in the integrations catalogue (not_connected →
  partially_working when a feed has a successful run).
- Feeds are public-URL only: **no supplier API key or secret is ever stored**
  (ARCHSPHERE has no secrets store). A URL containing a key/secret/token is refused.
  Authenticated supplier feeds stay roadmap until the founder approves a secrets
  arrangement.

**Test performed (sandbox, 23 Dec 2026 — 11 checks, all passed)**
- Fresh DB, no feeds: `NOT CONNECTED`, market ledger empty. FTP URL and key-in-URL
  refused. JSON feed (5 rows: 3 valid, 2 invalid) → 3 accepted, 2 rejected with
  reasons; feed CONNECTED after the run; second run deduped (0 re-accepted).
- Named verifier approved the feed's Cement price → ledger entry with
  `sourceType: supplier_submitted`, `verificationStatus: verified`, source =
  feed name + URL, price ₦8,500, date 2026-12-20.
- CSV feed → 2 accepted, 1 rejected (bad currency). Empty feed and invalid-JSON
  feed → failed, no prices. Unreachable host → failed with a plain reason.
- Deleting a feed keeps its submissions in the queue with their source recorded.

**What remains honestly blocked**
- **No supplier feed is connected.** No supplier has provided a public price-list URL,
  and none was registered. The framework is ready; connecting a real feed needs the
  founder (or a supplier) to supply a public JSON/CSV price-list URL, then a run and
  a named verifier for the prices. A feed that needs an API key cannot be connected
  until a secrets decision is approved.

**Where to look in the app:** Market (Intelligence) → "Supplier price feeds" panel
(founder only): register a feed, Run now, run history, rejected rows. The LIVE FEED
banner above it shows the live status.

---

## Item 7 — Live payments (Paystack / Flutterwave): **Partially working**

**What was built**
- The checkout flow already existed (publishable-key-only connection, inline
  Paystack/Flutterwave checkout, server-to-server verification, invoice-first
  fallback, live gating on a verified test checkout). This item **tested it end to
  end** and closed the gaps needed to do so honestly:
  - Sandbox-test-only provider API base override (`ARCHSPHERE_PAYSTACK_API_BASE` /
    `ARCHSPHERE_FLUTTERWAVE_API_BASE`, read at call time, never set in production):
    verification can point at a local mock provider during a test run. Unset, every
    verification goes to the real provider.
  - "To go live — what you must provide" panel in Billing → Payments, with the
    exact steps and Paystack's published test card (4084084084084081, CVV 408, any
    future expiry — verified against Paystack's developer docs).

**Test performed (sandbox, 23 Dec 2026 — 13 checks, all passed)**
- Secret key (`sk_test_…`) refused on save. Placeholder `pk_test_…` key saved in
  TEST mode. Professional plan → NGN 15,000 invoice, pending payment.
- Live-mode gating: with a `pk_live_…` key saved **before** any test checkout
  verified, checkout was refused ("test-checkout checklist must pass").
- Full Paystack test flow against the mock provider: start checkout (exact amount,
  1,500,000 kobo, unique reference) → return recorded as awaiting verification
  (explicitly not proof) → server-to-server verify with a placeholder secret key →
  **verified: plan active, invoice paid, receipt RCT-2026-0001**.
- Negative test: mock confirming ₦9,999 against a ₦2,500 invoice → verification
  refused, invoice stayed unpaid, nothing activated.
- Full Flutterwave test flow (placeholder `FLWPUBK_TEST-…` key, 5-seat Team plan,
  NGN 60,000) → verified, plan active, receipt issued.
- Payment status after the test: test checkout verified, live NOT payable online,
  invoice-first. Disconnecting both providers returns to NOT CONNECTED.

**What remains honestly blocked**
- **No live provider is connected and no real key exists.** Going live needs Fatai,
  in his own Paystack/Flutterwave account:
  1. His own Paystack (primary for NGN) or Flutterwave account, business-verified.
  2. His **publishable key only** (`pk_test_…` to test, `pk_live_…` for real money;
     `FLWPUBK_TEST-…` / `FLWPUBK-…`) pasted in Billing → Payments. That is the
     only key ARCHSPHERE ever stores.
  3. A test payment first, with the provider's published test card. Only after a
     test checkout verifies server-to-server does the live key go in.
  4. His **secret key, once, per verification** — pasted into the verify box for
     that one payment, used server-to-server, never stored, logged or shown.
  5. **Never send any key in chat, email or a screenshot.**
- The mock-provider test proves the flow (reference → verify → activate, amount /
  currency / reference matching, failure paths); it does **not** prove the real
  provider's behaviour, which only a real test-key checkout can do.

**Where to look in the app:** Billing → Payments (ConnectProviderPanel): provider
status, test-checkout checklist, "To go live" steps; per-invoice Pay buttons appear
only when a provider is connected in test mode (or live after a verified test).

---

## Item 8 — Regional non-NGN pricing: **Partially working**

**What was built**
- Exchange-rate ledger (`exchange_rates`): every fetch stored with source, source
  date and fetch time; history preserved, never overwritten. Fresh = 24 hours.
- Live fetch from **ExchangeRate-API's free open endpoint** (no key, no account):
  `open.er-api.com/v6/latest/NGN`, fallback `api.exchangerate-api.com/v4/latest/NGN`.
  Frankfurter/ECB was checked and does **not** publish NGN, so it is not a source;
  exchangerate.host no longer returns a usable JSON API.
- `getRegionalPricing`: the NGN catalogue converted per currency **only from a fresh
  rate**, labelled indicative with the rate, its source and its date; a currency with
  no fresh rate reads **"Not yet published"**. Billing stays NGN — no charge is ever
  made in another currency. `refreshExchangeRates` (founder) fetches and stores live.
- Billing → "Regional pricing & currencies" panel now shows the live converter
  (USD, GBP, EUR, GHS, ZAR, KES, XOF, XAF) with the rate note and a founder refresh
  button, keeping the "no regional price list published yet" statement.

**Test performed (sandbox, 23 Dec 2026 — 14 checks, all passed)**
- No rates: nothing published, no conversion invented. Real live fetch stored
  **166 currencies, source ExchangeRate-API, rates of 2026-12-23** (e.g. ₦1 =
  $0.000715). Professional ₦15,000 → **$10.73**, matching the fetched rate exactly.
- Staleness: XAF rows aged 3 days → XAF hidden as not published, fresh USD stayed
  published. Non-NGN payload rejected by the parser. `convertFromNgn` returns null
  with no rate. Refresh preserves history (166 → 332 rows).
- Catalogue unchanged: NGN, 15% annual discount, regional prices not published.

**What remains honestly blocked**
- **No regional price list is published.** Converted figures are indicative only —
  a local price per market (purchasing power, local tax, local payment provider)
  is a commercial decision for the founder, not something a rate can invent. Until
  a regional price is published for a market, billing stays NGN and agreed amounts
  never move with short-term FX.

**Where to look in the app:** Billing → "Regional pricing & currencies": pick a
currency; published ones show indicative monthly/annual prices with the rate note,
unpublished ones say so plainly. Founder: "Refresh exchange rates".

---

## Files changed

| File | Change |
|---|---|
| `drizzle/0028_supplier_feeds_fx_rates.sql` (+ journal idx 27) | `supplier_feeds`, `supplier_feed_runs`, `exchange_rates` tables + indexes. Renumbered from 0026 (collision with a sibling workstream's 0026/0027). |
| `server/src/schema.ts` | The three tables above, with the honesty comments. |
| `server/src/supplierFeeds.ts` (new) | Feed fetch (http(s) only, 20 s, 2 MB cap), JSON/CSV parsing, row validation with rejection reasons. No ledger writes. |
| `server/src/rates.ts` (new) | Live NGN rate fetch (ExchangeRate-API v6, v4 fallback), payload validation, 24 h freshness, `convertFromNgn`. |
| `server/src/payments.ts` | Sandbox-test-only provider API base override (`providerApiBase`); real hosts remain the default. |
| `server/src/actions.ts` | Feed actions (`getSupplierFeeds`, `saveSupplierFeed`, `deleteSupplierFeed`, `runSupplierFeed`), FX actions (`getRegionalPricing`, `refreshExchangeRates`, `listExchangeRates`), live feed status in Market Intelligence / integrations / submissions, three new acceptance rows, roadmap text qualified. |
| `client/src/Market.tsx` | LIVE FEED banner lists feeds + last runs; new founder-only Supplier Feeds panel. |
| `client/src/Billing.tsx` | Regional pricing panel now live from `getRegionalPricing` (currency picker, indicative prices, rate note, founder refresh). |
| `client/src/Payments.tsx` | "To go live — what you must provide" panel (exact steps, Paystack published test card). |
| `~/workspace/archsphere-audit/items-6-7-8/` | `run-tests.mjs`, `mock-providers.mjs`, `evidence.json` (39/39 passed). |

## Verification summary

- `bun run typecheck`: **0 errors** (final run; an earlier run showed 263 errors
  that were a sibling subagent's mid-edit state of the same file, not this work —
  the file parses cleanly now).
- Sandbox test run `bun run-tests.mjs`: **39/39 passed** (F1–F11, P1–P11, X1–X9, A1).
- Real `app.db` was never written by this work (tests used a fresh temp DB).
- No GitHub push, no Vercel deploy, no live provider connection, no real key used
  or stored. All test keys are format-valid placeholders never issued by any provider.

## Notes for the parent agent

- A sibling subagent worked in the same space concurrently (GIS/walls/clash/
  structural = migration 0026, MFA/email/streaming = 0027, plus `gis.ts`,
  `geometry.ts`, `structural.ts`, `mfa.ts`). My migration was renumbered 0026 → 0028
  to avoid the collision; the journal is sequential. Worth confirming the sibling's
  work and mine still merge cleanly at the next typecheck — final run here was 0 errors.
- The acceptance rows added to `runAcceptanceChecks` derive status from live
  records, so in the real database they read `implemented_not_verified` until a feed
  is registered / a test checkout verifies / rates are fetched there. That is the
  honest state; the rows' test text cites this sandbox run.
