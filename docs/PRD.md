<!-- Owner: Shared — Anjali (P1 / PRD keeper); Rohan (P2), Vaidick (P3), Vinayak (P4) -->

# Sasta Dawa — Product Requirements Document v1.0

**Same medicine. Lower price. Near you.**

This repository's implementation brief preserves the supplied PRD's requirements,
contracts, assignments and acceptance targets. Team aliases resolve as:
P1 **Anjali**, P2 **Rohan**, P3 **Vaidick**, P4 **Vinayak**.

## 1. Summary

Medicine price, availability and generic-alternative finder with a lightweight
shop billing portal. Demo city: Lucknow. Customers search or scan, review a list,
compare stores and see plans on a map. Every shop purchase and sale updates stock.

Stack: separately deployed Next.js customer and shop applications; FastAPI;
Supabase Postgres, PostGIS, Auth, RLS and Realtime; Gemini free tier; Leaflet and
OpenStreetMap. Use free tiers.

**Core rule: the LLM reads and explains; code and the database decide prices,
stock, availability and rankings. Never invent a store, price or availability.**

## 2. Goals, non-goals and success metrics

Goals: nearby real prices and deals; scan → review → Cheapest / Nearest /
Best-balance plans; stock changes visible within seconds; prescription gating,
no auto-substitution and privacy-first processing.

Non-goals: full accounting/GST filing/ERP, delivery, online payments, overpricing
reports, stock-wrong reporting, marketplace scraping, automatic substitution,
dosage advice and drug-interaction checking.

| Metric                                   | Acceptance target                                |
| ---------------------------------------- | ------------------------------------------------ |
| Search RPC p95                           | <500 ms                                          |
| Optimizer, 8 items × 50 stores           | <1.5 seconds                                     |
| Sale → customer update                   | <5 seconds                                       |
| Prescription items                       | 100% matched or flagged; ≥85% labelled-set top-1 |
| Negative stock after concurrent sales    | 0                                                |
| Prescription images stored by Sasta Dawa | 0                                                |

Targets require measurement with representative data; seed data is not evidence
that these release targets have been met.

## 3. Users and journeys

| User           | Journey                                                                        |
| -------------- | ------------------------------------------------------------------------------ |
| Customer       | Set location → search/scan → review → plans/map → call/directions              |
| Shopkeeper     | Sign up → store setup → import/add stock → sell → prices/deals → expiry alerts |
| Internal admin | Verify shops, manage catalog, inspect freshness                                |

## 4. Scope and ownership

| Feature                                            | Priority | Ownership                                                       |
| -------------------------------------------------- | -------- | --------------------------------------------------------------- |
| Catalog, stores, search, comparisons               | Must     | Anjali data; Rohan UI                                           |
| Blinkit-style home, categories, deals carousel     | Must     | Rohan                                                           |
| Detail, store prices, generic alternatives         | Must     | Anjali data; Rohan UI                                           |
| Closest/cheapest map, Call, Directions             | Must     | Rohan                                                           |
| Prescription/receipt OCR and review                | Must     | Vaidick service; Rohan UI                                       |
| Basket and Cheapest / Nearest / Balanced optimizer | Must     | Vaidick logic; Rohan UI                                         |
| Rx gating                                          | Must     | Vaidick token; Anjali flag; Rohan UI; Vinayak shop verification |
| OTC uses/side effects                              | Must     | Vaidick generation; Rohan UI                                    |
| Duplicate salts and generic trust explainer        | Must     | Vaidick; Rohan                                                  |
| Ledger, purchase, quick-sell, invoice print        | Must     | Vinayak                                                         |
| CSV, price/deal edits, expiry alerts               | Must     | Vinayak                                                         |
| Realtime stock                                     | Must     | Vinayak writes; Anjali platform; Rohan subscribes               |
| Pharmacist trust                                   | Should   | Anjali schema; Vinayak profile; Rohan display                   |
| Strip scan                                         | Should   | Vaidick; Rohan                                                  |
| WhatsApp, offline saved results, refill/savings    | Should   | Rohan                                                           |
| Large text, contrast, Hindi                        | Should   | Rohan                                                           |
| Pickup reservations                                | Should   | Vinayak holds; Vaidick Rx; Rohan UI                             |
| Daily sales/expiry reports                         | Could    | Vinayak                                                         |
| Offline shop, purchase-bill OCR, delivery          | Future   | Future work                                                     |

## 5. Independent working principles

Freeze schema, RPC/API and shared types at M0. One owner per folder/table; changes
to shared interfaces follow §7.8. Development stand-ins are explicitly enabled
and excluded from production bundles. Deploy customer, shop and API separately.
Integrate at planned windows. Gate Should/Could features behind flags.

## 6. Architecture

```text
Customer Next.js (Rohan) ── public RPC / broadcast ─┐
Shop Next.js (Vinayak) ── JWT / write RPC ─────────┼─ Supabase (Anjali)
FastAPI (Vaidick) ── read role / scoped writer ───┘
        └─ Gemini: ephemeral OCR and constrained OTC text
```

Gemini reads image text and generates educational language. Deterministic code
matches salt/strength/form and ranks candidates. The database owns inventory,
prices, deals and distances. The LLM never supplies optimizer offers.

## 7. Frozen contracts

### 7.1 Ownership layout

`packages/contracts`, `db/migrations/catalog`, `db/seed`: Anjali.
`apps/customer`, `packages/ui-tokens`: Rohan.
`services/api`, `db/migrations/intel`: Vaidick.
`apps/shop`, `db/migrations/ledger`: Vinayak.
Root tooling and documentation: shared; Anjali maintains.

### 7.2 Entities

| Owner   | Entity           | Contract fields                                                                                                                                                                                 |
| ------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anjali  | medicines        | id, brand, generic_name, composition[{salt,strength}], salt_key, strength, form, pack_size, manufacturer, rx_required, schedule, mrp, category, barcode, image_url, is_jan_aushadhi, search_tsv |
| Anjali  | stores           | id, owner_id, name, address, city, pincode, phone, hours, geog(Point,4326), pharmacist_name, verified, badges[], source                                                                         |
| Anjali  | store_private    | store_id, licence_no, gstin; never public                                                                                                                                                       |
| Anjali  | reference_prices | id, salt_key, ceiling_price, source, as_of                                                                                                                                                      |
| Vinayak | batches          | id, store_id, medicine_id, batch_no, expiry_date, mrp, purchase_price, selling_price                                                                                                            |
| Vinayak | stock_movements  | id, store_id, batch_id, type, qty, ref_id, created_at, created_by                                                                                                                               |
| Vinayak | invoices         | id, store_id, invoice_no, customer, subtotal, gst_total, discount, total, payment_mode, rx_details, created_at                                                                                  |
| Vinayak | invoice_items    | invoice_id, batch_id, medicine_id, qty, rate, gst_pct, line_total                                                                                                                               |
| Vinayak | deals            | id, store_id, medicine_id?, category?, type, discount_pct, valid_from, valid_to                                                                                                                 |
| Vinayak | reservations     | id, store_id, medicine_id, qty, contact, status, expires_at, created_at                                                                                                                         |
| Vinayak | store_stock      | (store_id,medicine_id) PK, qty, best_price, mrp, nearest_expiry, updated_at                                                                                                                     |
| Vaidick | medicine_info    | medicine_id, uses[], side_effects[], precautions[], source, model, generated_at, reviewed                                                                                                       |

Movement types: purchase, sale, sale_return, purchase_return, adjustment,
expiry_writeoff, reservation_hold, reservation_release. Quantities are signed.
`store_stock` is trigger-maintained; all consumers except the ledger read only.
Public responses expose `in_stock` / `low`, never exact quantity.
Store sources: `shop_signup`, `osm`, `demo`.

### 7.3 Public read RPCs — Anjali

| RPC                   | Inputs                              | Output                                                                      |
| --------------------- | ----------------------------------- | --------------------------------------------------------------------------- |
| search_medicines      | q, lat, lng, radius_km, lim         | medicine identity/composition/strength/form/MRP/Rx + min_price/stores_count |
| medicine_store_prices | medicine_id, lat, lng, radius_km    | store identity, distance, price, MRP, bucket, timestamp, badges, deals      |
| generic_alternatives  | medicine_id, lat, lng, radius_km    | same-salt medicines, min_price, Jan Aushadhi flag, savings_pct              |
| basket_candidates     | medicine_ids[], lat, lng, radius_km | store/medicine price, availability, distance                                |
| nearby_stores         | lat, lng, radius_km                 | public store info, open state, distance, badges                             |
| store_detail          | store_id                            | public profile, no licence/GSTIN                                            |
| deals_near            | lat, lng, radius_km                 | active deals                                                                |
| categories            | none                                | category counts                                                             |

### 7.4 FastAPI — Vaidick

| Method/path                              | Input                                                | Output                                                                    |
| ---------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------- |
| POST /v1/scan/prescription               | multipart image                                      | scan_id, items(raw_text, parsed, match, needs_review), warnings, rx_token |
| POST /v1/scan/strip                      | multipart image                                      | ranked candidates                                                         |
| POST /v1/match                           | texts[]                                              | match objects                                                             |
| POST /v1/basket/check                    | medicine_ids[]                                       | duplicate_salt[], rx_required[]                                           |
| POST /v1/basket/optimize                 | items[{medicine_id,qty}], lat,lng,radius_km,weights? | plans[{plan_id,stores,total,total_distance_km,savings_vs_mrp,missing}]    |
| GET /v1/medicines/{id}/info              | UUID                                                 | uses[], side_effects[], precautions[], disclaimer, source, generated_at   |
| GET /v1/medicines/{id}/generic-explainer | UUID                                                 | why_same[], ask_your_pharmacist[]                                         |
| POST /v1/reservations                    | store_id,medicine_id,qty,contact,rx_token?           | reservation; feature-flagged                                              |
| GET /health                              | none                                                 | health status                                                             |

`parsed`: name, strength, form, dose, frequency, duration; unreadable fields null.
`match`: medicine_id|null, candidates[{medicine_id,brand,score}], confidence.
`rx_token`: short-lived signed coverage list. No image is retained.
OpenAPI and generated TypeScript are committed under `packages/contracts`.

### 7.5 Shop write RPCs — Vinayak

`add_stock(store_id,medicine_id,batch_no,expiry,qty,purchase_price,selling_price,mrp)`;
`add_stock_bulk(rows)`; `create_invoice(store_id,items,payment_mode,customer,discount,rx_details)`;
`adjust_stock`; `set_price`; `create_deal`; `list_expiring(store_id,days)`.
`reserve_item` is accessible only to the scoped backend writer.
Additive starter helpers: `onboard_store`, `release_reservation`,
`confirm_reservation`, `expire_reservations`.

### 7.6 Roles and RLS

Anonymous/customer: public read RPCs only. Shop owners: own-store data only,
mutations through guarded transactional RPCs. Admin: trusted Auth app_metadata
role grants catalog/store administration. API reader: catalog/stock reads.
API writer: medicine_info writes and reservation RPCs, not arbitrary ledger access.

### 7.7 Shared types

Commit FastAPI OpenAPI, generated TypeScript API types and Supabase database
types. Both web applications import shared contracts.

### 7.8 Change process

Open an issue labelled `contract-change`, include the diff, tag affected owners,
and merge after acknowledgement. Additive optional fields are free; breaking
changes require agreement.

## 8. Dependencies and development stand-ins

| Consumer | Dependency                    | Development path                                    |
| -------- | ----------------------------- | --------------------------------------------------- |
| Rohan    | Anjali public RPCs            | development fixture adapter, NEXT_PUBLIC_USE_MOCKS  |
| Rohan    | Vaidick OCR/optimizer/info    | local API; real OCR key or explicit manual fallback |
| Vaidick  | Anjali catalog, Vinayak stock | demo fixture or local seeded Supabase               |
| Vinayak  | Anjali catalog                | local seed and real search RPC                      |
| Anjali   | store_stock shape             | frozen table contract and ledger-derived dev seed   |

Fixtures are synthetic and clearly labelled. Deployed demo stores retain
`source='demo'`. Hosted production builds exclude browser fixtures.

## 9. Workstreams and acceptance ownership

### P1 — Anjali: Data and Platform

| ID    | Assignment / done when                                                            |
| ----- | --------------------------------------------------------------------------------- |
| P1-1  | Supabase environments, PostGIS/trigram/unaccent, clean migration CI               |
| P1-2  | M0 schema/RLS/contracts published and migrated by all                             |
| P1-3  | Licensed catalog import, normalization, salt keys/Rx; ≥2,000 clean entries and QA |
| P1-4  | Reference price ceilings and Jan Aushadhi flags used by alternatives              |
| P1-5  | Lucknow OSM import, cleanup and verified pilot locations                          |
| P1-6  | All public RPCs, GIST/trigram indexes, tests, EXPLAIN and p95 <500ms              |
| P1-7  | Realtime stock/deal config and policy checks, updates <5s                         |
| P1-8  | Labelled dev seed and one-command reset                                           |
| P1-9  | Type generation, OpenAPI, CI and contract-change workflow                         |
| P1-10 | Pharmacist trust schema and badge rules                                           |
| P1-11 | Hosting, backups, monitoring and environment documentation                        |

Kickoff: read §§2,7,8,9; own catalog migrations, seed and contracts. Build schema,
public RPCs, RLS, seeds and tests. Never seed patient data. Mark synthetic stores
as demo. Do not edit other owners' folders.

### P2 — Rohan: Customer App

| ID    | Assignment / done when                                                       |
| ----- | ---------------------------------------------------------------------------- |
| P2-1  | Next App Router, TS, Tailwind/shadcn-style UI, tokens, EN/HI and PWA shell   |
| P2-2  | Typed Supabase/API adapters and dev-only MockAdapter                         |
| P2-3  | Geolocation, denied-permission manual fallback and persistence               |
| P2-4  | Sticky search, categories, deals, scan CTA and popular grid                  |
| P2-5  | Search/category, Rx/price/distance filters, fuzzy search, empty/error states |
| P2-6  | Detail, prices/deals, generics, OTC info, mini-map and Rx labels             |
| P2-7  | Basket quantities, duplicate salts and Rx gating with reasons                |
| P2-8  | Camera/upload/progress, editable mandatory review and strip scan             |
| P2-9  | Plan tabs/map/list sync, timestamps, call/directions at 375px                |
| P2-10 | Public store profile, trust signals/deals; no licence display                |
| P2-11 | Flagged sharing/offline/refill/savings/accessibility features                |
| P2-12 | Realtime subscription and stale-data indicators                              |
| P2-13 | Playwright, performance and Vercel deployment                                |

Kickoff: build customer app and design tokens only. Mobile-first English/Hindi;
use frozen contracts and mocks until live endpoints. Never call an LLM in browser.

### P3 — Vaidick: Intelligence Services

| ID    | Assignment / done when                                                               |
| ----- | ------------------------------------------------------------------------------------ |
| P3-1  | FastAPI config/CORS/rate limits/logs/OpenAPI/Docker/health                           |
| P3-2  | Read-only DB adapter and P1 RPCs                                                     |
| P3-3  | Fuzzy normalization + salt/strength/form confidence, ~100 labelled lines, ≥85% top-1 |
| P3-4  | Gemini structured OCR, no persistence/identifiers, manual fallback                   |
| P3-5  | Strip candidates                                                                     |
| P3-6  | Duplicate salts/Rx and expiring unforgeable tokens                                   |
| P3-7  | Four deterministic plans, Appendix B, properties/performance                         |
| P3-8  | Constrained cached OTC text, reviewed flag and popular precompute                    |
| P3-9  | Generic explainer with pharmacist prompts                                            |
| P3-10 | Flagged reservations with Rx verification                                            |
| P3-11 | Golden evals, unknown refusal, quota/backoff/caching and CI                          |
| P3-12 | Request IDs, latency/error observability                                             |

Kickoff: own API/intel migrations. LLM reads/writes language; DB/code alone
determine matching, prices, stock and ranking. No image storage or dosage advice.

### P4 — Vinayak: Shop Portal and Ledger

| ID    | Assignment / done when                                              |
| ----- | ------------------------------------------------------------------- |
| P4-1  | /shop, signup, profile/map pin/hours/pharmacist onboarding          |
| P4-2  | Ledger schema/triggers/RLS; stock equals signed movements           |
| P4-3  | Atomic FEFO invoice, row locks/no negatives, purchases/adjustments  |
| P4-4  | Catalog picking, batches/purchases, inventory and expiry/low alerts |
| P4-5  | Keyboard/USB barcode quick-sell, cart/discount/payment, 80mm print  |
| P4-6  | Validated CSV dry-run/import/export                                 |
| P4-7  | Price and deal edits visible publicly                               |
| P4-8  | Rx verification details and pharmacist/licence on receipt           |
| P4-9  | Flagged hold/pending/confirm/cancel/expiry release                  |
| P4-10 | Flagged daily sales/expiry reports                                  |
| P4-11 | Hindi labels/help, real-shop pilot and feedback record              |

Kickoff: own shop and ledger only. Append-only movements; derived stock; atomic
FEFO sales cannot go negative. Keyboard-first, large text, Hindi/English.

## 10. Milestones

M0 day 1: schema/contracts/tokens/stand-ins and four-owner sign-off.
M1 days 2–4: isolated catalog/search, mock customer, matching/OCR and ledger sale.
M2 day 5: live integration, shop sale visible in customer app.
M3 days 6–8: Must journeys feature-complete.
M4 days 9–10: optional flags, pilot, bug bash, deployments.

Cut in order: reservations, offline saved results, refill, WhatsApp, strip,
reports, then simplify billing. Never cut review, Rx gating, atomic sale or
updated-time labels.

## 11. Safety, privacy and compliance

Process/discard prescription images; consent before upload; keep confirmed lists
only with opt-in. No dosage, auto-substitution or interaction advice.
Browsing prices is allowed; pickup/purchase requires prescription checking.
Label AI text with source/date/disclaimer. Confirm invoice/GST/scheduled-drug
requirements with a licensed pharmacist/legal professional. Secrets stay in env;
RLS and least privilege protect private data. Label all simulated data.

## 12. Data sourcing

Target 3–5 pilot shops for actual stock/prices. Use licensed public reference and
Jan Aushadhi lists. OSM locations require shop verification. No marketplace
scraping.

## 13. Testing and demo

Anjali: RPC/index/performance/RLS. Rohan: components and Playwright
search/scan/results/offline. Vaidick: matching/OCR goldens, optimizer properties,
unknown/dosage guardrails. Vinayak: concurrent last-unit, stock invariant, CSV.

Three-minute demo: search prices/deals → scan/fix flagged item/review/plans →
shop sale/live customer update → Rx block/generic explainer/freshness.

## 14. Environments

Local Docker Postgres/Supabase with seed; staging; production. Web apps deploy
independently on Vercel, API Docker on Render/Railway, DB on Supabase.
Environment templates enumerate Gemini, Supabase public/server keys, scoped
database URLs, token secret, browser API URL and dev-only mock flag.

## 15. Open decisions

Assume browsing permitted, reservation/purchase gated; ~10 working days;
pilot-quality integrity; 3–5 shops to identify; confirm Gemini quotas and catalog
reuse licence. Real pilot billing requirements need professional confirmation.

## 16. Risks

Stale stock: ledger/timestamps/call. Misread handwriting: mandatory review and
confidence. Contract drift: frozen contracts/generated types. Blocked teammates:
stand-ins/integration windows. AI quotas: cache/backoff/manual entry. Adoption:
simple free Hindi UI/pilot. Billing creep: billing-lite. OSM gaps: verify manually.

## 17. Future

Delivery/riders/tracking/fees, pickup time slots, offline shop sync, purchase-bill
OCR, online payments, pilot-driven billing and multi-city/language expansion.

## Appendix A — Scan response

See `packages/contracts/openapi.yaml`: scan_id, parsed items, confidence-ranked
candidates, null IDs for ambiguity, needs_review, warnings, signed coverage token.
An uncertain “?mox 500” remains unselected until the user reviews it.

## Appendix B — Optimizer

`score = total_price + lam * distance_km + trip_penalty * (stores_count - 1)`;
defaults `lam=8`, `trip_penalty=15`.
Cheapest: cheapest offer per item. Nearest: nearest complete single store.
Balanced: minimum score over one/two stores. Partial: most distinct items then
nearest single store, explicitly list missing. Straight-line PostGIS distances;
road distance is future work.

## Appendix C — Ledger invariants

1. store_stock.qty equals summed movements for the store/medicine.
2. No sale leaves a negative batch.
3. Expired batches never count toward public availability.
4. Of two concurrent last-unit sales, exactly one succeeds.

## Appendix D — LLM rules

OCR: extract only readable medicines as JSON; null unreadable fields; do not
guess; exclude patient identifiers. OTC: supplied composition/metadata only;
common uses/side effects/when to ask a professional; no dosing or unsupported
claims; disclaimer always. Refuse unknown medicines and dosage/diagnosis requests.
