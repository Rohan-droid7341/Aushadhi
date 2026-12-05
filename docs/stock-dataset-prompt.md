<!-- Owner: Vaidik (P3 / synthetic stock data) -->

# Fabricating a demo stock dataset — copy-paste prompt

Use this prompt with any LLM (or the OpenRouter model) when you need a
**synthetic, clearly-labelled demo dataset** of medicines, stores, and
per-store stock — e.g. to exercise the scan → match → stock pipeline
(`POST /v1/scan/prescription/stock`) without real inventory.

> Preferred alternative: if `services/api/data_out/medicine_normalized.csv`
> and OSM stores are available, generate offers deterministically with
> `python3 services/api/data_prep/generate_offers.py` instead of an LLM.
> Use the prompt below only when you need a self-contained fixture
> (e.g. `packages/contracts/fixtures/demo.json` shape).

## OSM Lucknow stores with dense stock (scan → stock pipeline)

Use this when stores must be the **real OSM Lucknow pharmacies** from
`services/api/data_out/stores_osm.csv` (289 places: 23 `pharmacy` + 266
`hospital`, all `source=osm`, `verified=false`) and each store stocks
**many** medicines at fabricated prices. Store names/locations are real
OSM map data (unverified); the stock quantities and prices are synthetic
and must stay labelled `source=demo`.

```text
--- PROMPT START ---
You are a data-generation coding assistant. Write and RUN a Python script
(do not hand-write thousands of CSV rows in chat) that fabricates dense
synthetic stock for real OSM stores in Lucknow.

Inputs (files in this repo — join on these IDs, NEVER invent new ones):
- services/api/data_out/stores_osm.csv
  columns: store_id,name,amenity,address,city,pincode,phone,hours,lat,lng,
  source,verified,osm_type,osm_id   (289 rows; 23 amenity=pharmacy)
- services/api/data_out/medicine_normalized.csv
  columns include: medicine_id,brand,generic_name,composition,salt_key,
  strength,form,pack_size,manufacturer,mrp,is_jan_aushadhi,is_discontinued

Parameters:
- SEED = 42 (Python random.Random(42); same seed + inputs = same output)
- CENTER = lat 26.8467, lng 80.9462 (used for distance_km)
- STORES: all amenity=pharmacy rows from stores_osm.csv
  (if fewer than {{10}} pharmacies, also take hospitals with a pharmacy
  name, until {{25}} stores)
- MEDICINES: pick {{150}} eligible medicines — single-salt composition,
  form in {tablet, capsule, syrup}, is_discontinued != true, 5 <= mrp <= 2000;
  shuffle eligible rows with Random(SEED) and take the first 150
  (prefer common generics: paracetamol, amoxicillin, cetirizine, omeprazole,
  diclofenac, metformin, azithromycin, ibuprofen — include them first if
  present in the catalog)
- DENSITY: each store stocks ~80% of the selected medicines
  (minimum 60 rows per store); every selected medicine is stocked by
  at least 60% of stores

For each stocked (store, medicine) pair generate:
- store_price_factor: one per store, uniform(0.92, 1.05), seeded
- price = round(min(mrp, mrp * uniform(0.55, 0.98) * store_price_factor), 2),
  always >= 1.0 and <= mrp
- qty: weighted choice [0:5%, 2:10%, 5:15%, 10:25%, 15:20%, 25:15%, 40:10%]
- availability: qty=0 -> out_of_stock, 1-5 -> low, >5 -> in_stock
- distance_km: haversine(CENTER, store lat/lng), rounded to 4 decimals
  (same value for every row of that store)
- source = "demo"  (stock/prices are fabricated even though stores are OSM)

Output: services/api/data_out/offers_dense.csv with EXACTLY this header:
source,store_id,medicine_id,price,mrp,qty,availability,distance_km
Rows sorted by store_id then medicine_id. Expected row count is roughly
stores x medicines_per_store — print the actual count, do not fake it.

Validation (assert in the script, fix silently and rerun):
- every store_id exists in stores_osm.csv; every medicine_id in the selection
- no duplicate (store_id, medicine_id) pairs
- price <= mrp, qty >= 0, availability matches the qty rule above
- distance_km recomputes from CENTER within 0.01 km
Print a summary: stores used, medicines used, rows written,
% out_of_stock, min/max discount vs mrp.
--- PROMPT END ---
```

If the model cannot run code, use the same rules but generate CSV in
batches of 5 stores at a time, copying `store_id`/`medicine_id` values
exactly from the input files (never invent IDs).

## Master prompt

Copy everything between the markers, fill the `{{...}}` placeholders, and
paste your medicine list after it (optional — the model invents common
generics if you don't):

```text
--- PROMPT START ---
You are generating a SYNTHETIC DEMO dataset for a medicine price/stock app.
This is fabricated test data, never real-world stock, prices, stores, or
people. Label everything as demo. Output VALID JSON ONLY — no markdown,
no prose, no comments.

Parameters:
- CITY: {{Lucknow}}
- CENTER: {{lat 26.8467, lng 80.9462}}
- STORE_COUNT: {{12}}
- MEDICINE_COUNT: {{10}}
- RADIUS_KM: {{10}}
- SEED: {{42}}  (same seed + same parameters must reproduce the same dataset)

Output format (target: {{demo.json | offers.csv}}). If target is demo.json,
output exactly this shape:

{
  "medicines": [ {
    "medicine_id": "10000000-0000-4000-8000-000000000001",
    "brand": "Demo Paracetamol 500",
    "generic_name": "Paracetamol",
    "composition": [ {"salt": "paracetamol", "strength": "500 mg"} ],
    "salt_key": "paracetamol:500mg",
    "strength": "500 mg",
    "form": "tablet",
    "pack_size": "10 tablets",
    "manufacturer": "Demo catalog",
    "category": "Pain relief",
    "mrp": 20.0,
    "rx_required": false,
    "is_jan_aushadhi": false,
    "min_price": 12.0,
    "stores_count": 2
  } ],
  "stores": [ {
    "store_id": "20000000-0000-4000-8000-000000000001",
    "store_name": "Demo Hazratganj Pharmacy",
    "address": "Hazratganj, {{Lucknow}}",
    "phone": "",
    "lat": 26.85, "lng": 80.95,
    "badges": ["Demo store"],
    "source": "demo",
    "pharmacist_name": null,
    "verified": false,
    "is_open": null
  } ],
  "offers": [ {"store": 0, "medicine": 0, "price": 14.0, "qty": 20} ]
}

If target is offers.csv, output CSV with exactly this header:
source,store_id,medicine_id,price,mrp,qty,availability,distance_km

Rules (all targets):
1. IDs: deterministic UUIDs. Medicines: 10000000-0000-4000-8000-{i:012d}
   (i starting at 1). Stores: 20000000-0000-4000-8000-{i:012d}.
   Sort medicines by salt_key, stores by store_name, before numbering.
2. brand must be fictional demo branding: "Demo <GenericName> <strength>"
   (e.g. "Demo Amoxicillin 500"). Never imply a real pharmacy stocks it.
3. salt is lowercase. salt_key joins each salt as "<salt>:<strength>" with
   "|", strength lowercased, spaces removed, mcg/µg normalized to ug
   (e.g. "amoxycillin:500mg|clavulanic acid:125mg").
4. form is one of: tablet, capsule, syrup, injection, cream, drops.
5. mrp > 0, rounded to 2 decimals. rx_required=true for antibiotics and
   anything schedule-H-like; false only for plain OTC (paracetamol,
   cetirizine, ORS, etc.). is_jan_aushadhi=false unless the medicine is a
   known Jan Aushadhi generic.
6. Stores: store_name = "Demo <area> Pharmacy" using real locality names
   of {{Lucknow}}; lat/lng inside RADIUS_KM of CENTER (spread them out,
   do not cluster all at the center). source="demo", verified=false.
7. Offers: offer.price = round(mrp * uniform(0.55, 0.98), 2), always
   <= mrp. qty is an integer from {2, 5, 10, 15, 25, 40}. No duplicate
   (store, medicine) pairs. Each medicine appears in at least 2 stores
   and at most 60% of stores. Each store has at least 1 offer.
   Represent out-of-stock by the ABSENCE of an offer row (for demo.json);
   for offers.csv you may include qty=0 rows marked out_of_stock.
8. Availability (offers.csv): qty=0 -> out_of_stock, 1-5 -> low,
   >5 -> in_stock. distance_km is the haversine distance from CENTER,
   rounded to 4 decimals.
9. For demo.json, after generating offers set each medicine's min_price
   to its cheapest offer price and stores_count to its offer count.
10. No real phone numbers, licence numbers, personal names, or street
    addresses. No dosing instructions anywhere.

Before answering, silently verify: ids unique; offer indices in range;
price <= mrp for every offer; salt_key recomputed matches; every
medicine has >= 2 offers; JSON parses. If any check fails, fix silently.

{{Optional: paste a list of medicines to use (brand/generic, strength,
form, mrp) or leave empty to invent {{MEDICINE_COUNT}} common generics.}}
--- PROMPT END ---
```

## How to use the output

- `demo.json` target → save as a fixture and point the API at it
  (shape matches `packages/contracts/fixtures/demo.json`, which
  `repository.candidates()` reads in demo mode). Validate first:

  ```bash
  python3 -m json.tool your_dataset.json > /dev/null && echo OK
  ```

- `offers.csv` target → save as
  `services/api/data_out/offers_demo.csv` (same schema produced by
  `services/api/data_prep/generate_offers.py`); load it into
  `public.store_stock` / batches for live-DB mode, or feed it to the
  optimizer timing script.

- Either way, smoke-test the pipeline end to end: scan a prescription
  image via `POST /v1/scan/prescription/stock` and confirm matched
  medicines return non-empty `offers` (or `candidate_offers` when the
  match needs review).
