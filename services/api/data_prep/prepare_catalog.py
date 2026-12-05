# Owner: Vaidik (P3 / Task A: normalized brand catalog)
"""Task A: build medicine_normalized.csv from the Indian Medicine Dataset.

Raw file is read-only. The composition parser follows the formats actually
present in the file: 'Salt (500mg)', 'Salt (30mg/5ml)', 'Salt (0.10% w/w)',
'Salt (NA)', multiple salts separated by top-level commas.
"""
import argparse
import json

from common import (OUT, RAW, detect_form, medicine_id, money,
                    normalize, parse_composition, primary_strength, read_csv,
                    salt_key, write_csv)

FIELDS = ["medicine_id", "brand", "composition", "salt_key", "strength", "form",
          "pack_size", "manufacturer", "mrp", "is_jan_aushadhi", "is_discontinued", "source_id"]


def build(rows):
    result, seen = [], set()
    for row in rows:
        composition = parse_composition(row["short_composition1"], row["short_composition2"])
        brand = normalize(row["name"])
        form = detect_form(row["name"], row["pack_size_label"])
        item = {
            "medicine_id": medicine_id("indian-medicine-data", row["id"]),
            "brand": brand,
            "composition": json.dumps(composition, ensure_ascii=False, separators=(",", ":")),
            "salt_key": salt_key(composition),
            "strength": primary_strength(composition),
            "form": form,
            "pack_size": normalize(row["pack_size_label"]),
            "manufacturer": normalize(row["manufacturer_name"]),
            "mrp": money(row["price(₹)"]),
            "is_jan_aushadhi": "false",
            "is_discontinued": "true" if row["Is_discontinued"].strip().lower() == "true" else "false",
            "source_id": row["id"],
        }
        # Mirror P1's importer: one row per (brand, strength, form, pack size).
        key = (item["brand"], item["salt_key"], item["form"], item["pack_size"])
        if key in seen:
            continue
        seen.add(key)
        result.append(item)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", default=RAW / "indian_medicine_data.csv")
    parser.add_argument("--out", default=OUT / "medicine_normalized.csv")
    args = parser.parse_args()
    rows = read_csv(args.raw)
    result = build(rows)
    write_csv(args.out, result, FIELDS)
    parsed = sum(1 for r in result if r["salt_key"].split(":")[0] and r["strength"] and r["form"] != "other")
    print(json.dumps({
        "raw_rows": len(rows), "output_rows": len(result),
        "dropped_duplicates": len(rows) - len(result),
        "rows_with_salt_strength_and_form": parsed,
        "pct_fully_parsed": round(100 * parsed / len(result), 2),
        "rows_without_strength": sum(1 for r in result if not r["strength"]),
        "rows_with_form_other": sum(1 for r in result if r["form"] == "other"),
        "out": str(args.out),
    }, indent=2))


if __name__ == "__main__":
    main()
