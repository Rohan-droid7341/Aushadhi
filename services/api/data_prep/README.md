<!-- Owner: Vaidik (P3 / data-prep pipeline) -->

# Data preparation (P3 / Intelligence Services)

Deterministic data pipeline for Sasta Dawa. The LLM is never used here: every
salt, strength, form, price and ranking is derived from the raw files by code.
Raw files under `data/raw/` are read-only.

## One-command rerun

```bash
python services/api/data_prep/run_all.py --fast   # skips the ~4 min matcher eval
python services/api/data_prep/run_all.py          # full run
```

All steps including Task D run once the substitute dataset is in place (see
below). Run with the project virtualenv (`.venv/bin/python`); the eval and
offers scripts also work from the repo root.

## Raw data (place in `services/api/data/raw/`)

| File                              | How to obtain                                                                                                                                                              |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `indian_medicine_data.csv`        | `curl -L -o services/api/data/raw/indian_medicine_data.csv https://raw.githubusercontent.com/junioralive/Indian-Medicine-Dataset/main/DATA/indian_medicine_data.csv`       |
| `jan_aushadhi_pib.pdf`            | `curl -L -o services/api/data/raw/jan_aushadhi_pib.pdf 'https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/feb/doc202626781701.pdf'`                      |
| `jan_aushadhi_sarkariyojana.html` | `curl -L -A 'Mozilla/5.0' -o services/api/data/raw/jan_aushadhi_sarkariyojana.html 'https://sarkariyojana.com/jan-aushadhi-products-medicines-list-with-price-drug-code/'` |
| `osm_lucknow_pharmacies.json`     | Overpass query for `amenity=pharmacy                                                                                                                                       | hospital`in bbox`26.70,80.80,27.00,81.10` |
| `medicine_details_hf.csv`         | Hugging Face `MattBastar/Medicine_Details` (owner-approved substitute for dataset 3; licence unstated, see LICENSES.md)                                                    |

Licences and flags: [`LICENSES.md`](LICENSES.md).

## Outputs (`services/api/data_out/`)

| Task | File                                                                | Notes                                                                                                    |
| ---- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| A    | `medicine_normalized.csv`                                           | 252,750 rows; composition parsed from `Salt (500mg)`, `Salt (30mg/5ml)`, `Salt (0.10% w/w)`, `Salt (NA)` |
| B    | `jan_aushadhi_map.csv`, `jan_aushadhi_unmatched.csv`                | PIB list joined to the price page on Drug Code; confidence + manual-review list                          |
| C    | `eval/gold_prescription_lines.csv`, `eval/matcher_report.{json,md}` | 100 labelled lines; top-1/top-3/review rate                                                              |
| D    | `medicine_info_seed.csv`                                            | 3,176 of 11,486 salt_keys seeded from HF Medicine_Details; rest `not_available`                          |
| E    | `rx_flags_needed.csv`                                               | 12,018 salt_keys with empty flags for P1; nothing guessed                                                |
| F    | `offers_demo.csv`, `plans_demo.json`                                | 8 items x 50 OSM stores, `source='demo'`                                                                 |
| 4    | `stores_osm.csv`                                                    | 289 OSM stores, `source='osm'`, `verified=false`                                                         |
| G    | `QA_REPORT.md`, `qa/*.csv`                                          | Counts, quality percentages, 20 seeded samples per table                                                 |

## Normalization rules

- `salt_key` uses P1's definition from `db/seed/import_catalog.py`: sorted
  `salt:strength` pairs with whitespace removed, joined by `|`
  (e.g. `paracetamol:500mg`). No contract change is needed.
- Strengths are canonicalised (`mcg`/`µg`/`μg` -> `ug`, `gm` -> `g`) but never
  invented. Missing strengths stay empty.
- `medicine_id` is a deterministic UUIDv5 of the source id, so reruns are stable.
- Duplicate catalog rows are dropped on `(brand, salt_key, form, pack_size)`,
  mirroring P1's importer.
- `is_jan_aushadhi` stays `false` in the brand catalog: flagging Jan Aushadhi
  products needs a merge decision (the generic names have no brand/manufacturer).
  The mapping itself lives in `jan_aushadhi_map.csv`.
- Demo offers prefer OSM pharmacies; if fewer than 50 exist in the bbox, the
  remaining demo "stores" are unverified OSM hospitals used only as map test
  points (all rows labelled `source='demo'`).

## Eval result

100 lines (70 positives, 30 null labels). Top-1 **87.1%** (target 85%: PASS),
top-3 **100%**, review rate 12.9% of positives. Misspellings are the weakest
case (64.7% top-1). Every ambiguous, strength-conflict and form-conflict line
is routed to review. See `matcher_report.json`.

## Constraints

- No dosage advice, interaction checking or auto-substitution.
- No patient data; prescription images are never stored.
- Synthetic data is always labelled `source='demo'`.
- Rx status/schedule is a P1 decision, not inferred here.

## Disk note

The workspace filesystem was at ~100% usage when this pipeline was built
(~343 MB free before the 31 MB catalog). Adding dataset 3 (~250k rows x 42
fields) may need free space first.
