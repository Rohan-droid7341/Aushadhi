# Owner: Vaidik (P3 / Task D: medicine information seeds per salt_key)
"""Task D: seed uses/side effects per salt_key from the usage dataset.

Source chosen by the owner (2026-12-05): Hugging Face
MattBastar/Medicine_Details (`Medicine_Details.csv`, copied to
data/raw/medicine_details_hf.csv). It is the same underlying 1mg-style data as
the "250k Medicines Usage..." file but with uses/side effects already on
separate lines. Licence: **none stated** in the dataset card - flagged in
LICENSES.md; derived output is a local demo seed, do not redistribute.

Rules honoured:
- Only Uses / Side_effects / Composition are read; substitute columns do not
  exist in this file and nothing is taken from them.
- No dosing text is emitted (the source has none in these fields; a guard
  drops any phrase containing dosage phrasing).
- Linkage is by Composition -> salt_key (P1 definition), not by brand, so one
  row covers every brand with that salt combination. Falls back to exact
  brand-name match when composition cannot be parsed.
- uses[]/side_effects[] are aggregated with frequency counts and source ids.
- precautions[] stays empty (no source). Salts with no data are written as
  status='not_available' - never generated.
- Uses/side-effect text in this file is concatenated phrases ("NauseaVomiting"
  style boundaries lost). Phrases are recovered with a corpus-built phrase
  vocabulary (capitalised runs recurring across rows); unrecoverable text is
  kept whole and lowercased, never invented.
"""
import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from common import OUT, RAW, normalize, parse_composition, read_csv, salt_key, write_csv  # noqa: E402

DEFAULT_RAW = RAW / "medicine_details_hf.csv"
FIELDS = ["salt_key", "uses", "side_effects", "precautions", "source", "source_ids",
          "reviewed", "status"]

DOSAGE_RE = re.compile(r"\b(dose|dosage|take|twice daily|once daily|per day|mg daily)\b", re.I)


def cap_phrases(text):
    tokens = re.sub(r"\s+", " ", (text or "").strip()).split()
    out, cur = [], []
    for tok in tokens:
        word = tok.strip(".,;")
        if cur and word[:1].isupper():
            out.append(" ".join(cur))
            cur = [tok]
        else:
            cur.append(tok)
    if cur:
        out.append(" ".join(cur))
    return [p.strip(" .") for p in out if p.strip(" .")]


def build_vocabulary(rows):
    freq = Counter()
    for row in rows:
        for text in (row.get("Uses", ""), row.get("Side_effects", "")):
            for phrase in cap_phrases(text):
                freq[normalize(phrase)] += 1
    return {phrase for phrase, count in freq.items() if count >= 20}


def split_with_vocab(text, vocabulary):
    """Greedy longest-match segmentation over the learned phrase vocabulary."""
    raw = normalize(text)
    if not raw or DOSAGE_RE.search(raw):
        return []
    words = raw.split()
    phrases, i = [], 0
    while i < len(words):
        best = None
        for j in range(len(words), i, -1):
            candidate = " ".join(words[i:j])
            if candidate in vocabulary:
                best = candidate
                break
        if best:
            phrases.append(best)
            i += len(best.split())
        else:
            # Unmatched run: keep it whole so repeated phrases aggregate,
            # instead of fragmenting into single words.
            j = i + 1
            while j < len(words) and " ".join(words[i:j + 1]) not in vocabulary:
                j += 1
            phrases.append(" ".join(words[i:j]))
            i = j
    return [p for p in phrases if p and not DOSAGE_RE.search(p)]


def parse_comp(text):
    """Parse HF composition ('Salt (500mg) + Salt (125mg)') via common helpers."""
    return parse_composition((text or "").replace("+", ","))


def aggregate(rows, catalog):
    brand_to_keys = {}
    catalog_keys = set()
    for row in catalog:
        if row["salt_key"]:
            catalog_keys.add(row["salt_key"])
            brand_to_keys.setdefault(row["brand"], set()).add(row["salt_key"])

    vocabulary = build_vocabulary(rows)
    uses, effects, sources = {}, {}, {}
    matched_by_comp = matched_by_brand = unmatched = 0
    for idx, row in enumerate(rows):
        source_id = f"hf-medicine-details:{idx}"
        comp = parse_comp(row.get("Composition", ""))
        key = salt_key(comp) if comp else ""
        if key in catalog_keys:
            matched_by_comp += 1
        else:
            brand_keys = brand_to_keys.get(normalize(row.get("Medicine Name", "")), set())
            if len(brand_keys) == 1:
                key = next(iter(brand_keys))
                matched_by_brand += 1
            else:
                unmatched += 1
                continue
        for phrase in split_with_vocab(row.get("Uses", ""), vocabulary):
            uses.setdefault(key, Counter())[phrase] += 1
        for phrase in split_with_vocab(row.get("Side_effects", ""), vocabulary):
            effects.setdefault(key, Counter())[phrase] += 1
        sources.setdefault(key, set()).add(source_id)
    return uses, effects, sources, {
        "rows": len(rows), "matched_by_composition": matched_by_comp,
        "matched_by_brand": matched_by_brand, "unmatched_rows": unmatched,
        "phrase_vocabulary": len(vocabulary)}


def counter_json(counter):
    return [{"text": text, "count": count} for text, count in counter.most_common()]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--usage", default=DEFAULT_RAW)
    parser.add_argument("--catalog", default=OUT / "medicine_normalized.csv")
    parser.add_argument("--out", default=OUT / "medicine_info_seed.csv")
    args = parser.parse_args()
    if not Path(args.usage).exists():
        raise SystemExit(f"Dataset 3 is not available: {args.usage}\n"
                         "Supply the Hugging Face Medicine_Details CSV first.")
    catalog = read_csv(args.catalog)
    rows = read_csv(args.usage)
    uses, effects, sources, stats = aggregate(rows, catalog)

    keys = sorted({row["salt_key"] for row in catalog if row["salt_key"]})
    out_rows = []
    for key in keys:
        has_data = key in uses or key in effects
        out_rows.append({
            "salt_key": key,
            "uses": json.dumps(counter_json(uses.get(key, Counter())), separators=(",", ":"), ensure_ascii=False),
            "side_effects": json.dumps(counter_json(effects.get(key, Counter())), separators=(",", ":"), ensure_ascii=False),
            "precautions": "[]",
            "source": "Hugging Face MattBastar/Medicine_Details (no licence stated)" if has_data else "not available",
            "source_ids": json.dumps(sorted(sources.get(key, set())), separators=(",", ":")),
            "reviewed": "false",
            "status": "seeded" if has_data else "not_available",
        })
    write_csv(args.out, out_rows, FIELDS)
    seeded = sum(1 for row in out_rows if row["status"] == "seeded")
    print(json.dumps({**stats, "salt_keys": len(out_rows), "seeded": seeded,
                      "not_available": len(out_rows) - seeded,
                      "pct_catalog_with_info": round(100 * seeded / len(out_rows), 2),
                      "out": str(args.out)}, indent=2))


if __name__ == "__main__":
    main()
